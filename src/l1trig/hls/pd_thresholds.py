"""AD-threshold range of upstream's real-data PD run (sets the SSE saturation cap).

Upstream saves rates (E2) but not the cut trajectory, so we replay its AD loop on
Trigger_food_Data bkg_score02 and require the replayed rates to equal the saved E2 exactly.
Run: python -m l1trig.hls.pd_thresholds configs/phase1b_hls.yaml
"""

import argparse
import json
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights, score_numpy


def replay_ad_loop(scores, fixed_cut, start, chunk, kp, target):
    """Upstream singletrigger.py:88-190 (AD part) with PD_controller2; returns applied cuts and rates (%)."""
    cut, cuts, rates = fixed_cut, [], []
    for i in range(start, len(scores), chunk):
        bas = scores[i : i + chunk]
        rate = 100.0 * np.sum(bas >= cut) / len(bas)  # triggers.py Sing_Trigger
        cuts.append(cut)
        rates.append(rate)
        cut = cut + kp * (rate - target)  # controllers.py:22-27, Kd = 0
    return np.array(cuts, dtype=np.float64), np.array(rates)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    pd = cfg["pd_run"]
    saved = np.load(pd["npz"])
    with h5py.File(pd["trigger_food"], "r") as f:
        theirs = f["bkg_score02"][:]

    lo, hi = pd["calib_window"]
    # start from the cut upstream saved and applied; our numpy recomputes it slightly differently (reported)
    fixed_theirs = saved["fixed_AD_cut"][()]
    recomputed = float(np.percentile(theirs[lo:hi], 99.75))
    cuts, rates = replay_ad_loop(theirs, fixed_theirs, pd["start"], pd["chunk_size"], pd["kp"], pd["target_pct"])
    replay_exact = bool(np.array_equal(rates * 400, saved["E2"]))
    if not replay_exact:
        raise AssertionError(f"replayed AD rates differ from saved E2: max diff {np.abs(rates * 400 - saved['E2']).max()}")

    # our reference model's fixed cut, same rule (p99.75 on bkg events [lo:hi])
    ae_cfg = yaml.safe_load(open(cfg["ae_config"]))["validation"]["realdata"]
    jets, _, npv = read_data(ae_cfg["bkg"])
    ours = score_numpy(to_X(jets, npv), load_weights(cfg["weights"]))
    fixed_ours = float(np.percentile(ours[lo:hi], 99.75))
    scale = fixed_ours / float(fixed_theirs)

    out = {
        "source": "reconstructed by replaying upstream's AD PD loop on Trigger_food_Data bkg_score02; "
                  "replayed rates equal the saved E2 exactly",
        "n_chunks": int(len(cuts)),
        "upstream_fixed_cut": float(fixed_theirs),
        "upstream_fixed_cut_recomputed_numpy_2_4": recomputed,
        "upstream_cuts_applied": {"min": float(cuts.min()), "max": float(cuts.max())},
        "upstream_next_cut_unused": float(cuts[-1] + pd["kp"] * (rates[-1] - pd["target_pct"])),
        "our_fixed_cut_same_rule": fixed_ours,
        "rough_rescale_factor_ours_over_upstream": scale,
        "rough_rescaled_cuts": {"min": float(cuts.min() * scale), "max": float(cuts.max() * scale)},
        "rough_rescaled_max_times_25": float(cuts.max() * scale * 25),
        "cuts": cuts.tolist(),
    }
    path = Path("results/phase1b/pd_thresholds.json")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=1))
    print(f"replay matches saved E2 exactly over {len(cuts)} chunks")
    print(f"upstream AD cut: fixed {float(fixed_theirs):.6g}, applied min {cuts.min():.6g}, max {cuts.max():.6g} "
          f"(unused 75th update {out['upstream_next_cut_unused']:.6g} not included)")
    print(f"our fixed cut (p99.75 of bkg[{lo}:{hi}]) {fixed_ours:.6g}; rough rescale x{scale:.4f}: "
          f"min {cuts.min() * scale:.6g}, max {cuts.max() * scale:.6g}, max*25 = {cuts.max() * scale * 25:.6g}")
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
