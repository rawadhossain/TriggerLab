"""What the highest-score background events have in common (reference models).

Run: python -m l1trig.ae.high_scores configs/phase1a_float_ae.yaml
"""

import argparse
import json
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.ae.inputs import count_jets, read_data, read_mc, to_X
from l1trig.ae.model import load_weights, score_numpy

SATURATION_PT = 1023.5  # max jet pT in every raw file (2047 x 0.5 GeV); inventory printed it rounded as 1024


def describe(jets, ht, npv, score, idx):
    """Per-event features for the selected rows; eta/phi shown with upstream's shifts undone."""
    pt = jets[idx, :, 2]
    valid = pt > 0
    eta = np.where(valid, jets[idx, :, 0] - 5, np.nan)
    phi = np.where(valid, jets[idx, :, 1] - np.pi, np.nan)
    events = []
    for k, i in enumerate(idx):
        events.append({
            "row": int(i),
            "score": float(score[i]),
            "npv": float(npv[i]),
            "ht": float(ht[i]),
            "n_jets": int(valid[k].sum()),
            "n_saturated": int((pt[k] == SATURATION_PT).sum()),
            "pt": [float(v) for v in pt[k][valid[k]]],
            "eta": [round(float(v), 4) for v in eta[k][valid[k]]],
            "phi": [round(float(v), 4) for v in phi[k][valid[k]]],
        })
    return events


def summary(events):
    def stats(vals):
        vals = np.asarray(vals, dtype=float)
        return {"min": float(vals.min()), "median": float(np.median(vals)), "max": float(vals.max())} if len(vals) else None

    def counts(vals):
        u, c = np.unique(vals, return_counts=True)
        return {str(k): int(v) for k, v in zip(u, c)}

    lead_eta = [e["eta"][0] for e in events if e["n_jets"]]
    return {
        "n": len(events),
        "score": stats([e["score"] for e in events]),
        "leading_pt": stats([e["pt"][0] for e in events if e["n_jets"]]),
        "n_saturated_counts": counts([e["n_saturated"] for e in events]),
        "n_jets_counts": counts([e["n_jets"] for e in events]),
        "npv": stats([e["npv"] for e in events]),
        "ht": stats([e["ht"] for e in events]),
        "leading_abs_eta": stats(np.abs(lead_eta)),
        "leading_eta_unique": sorted(set(lead_eta))[:20],
        "leading_phi_unique": sorted(set(e["phi"][0] for e in events if e["n_jets"]))[:20],
    }


def print_summary(name, s):
    print(f"\n{name}: n = {s['n']}")
    if not s["n"]:
        return
    for k in ("score", "leading_pt", "npv", "ht", "leading_abs_eta"):
        print(f"  {k:16s} {s[k]}")
    print(f"  {'n_saturated':16s} {s['n_saturated_counts']}")
    print(f"  {'n_jets':16s} {s['n_jets_counts']}")
    print(f"  {'leading eta':16s} {s['leading_eta_unique']}")
    print(f"  {'leading phi':16s} {s['leading_phi_unique']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    out_dir = Path(cfg["out_dir"])
    report = {}

    # MC: MinBias_2, rows aligned with Trigger_food_MC bkg (checked in validate.compare)
    v = cfg["validation"]["mc"]
    jets, ht, npv = read_mc(v["bkg"])
    ours = score_numpy(to_X(jets, npv), load_weights(out_dir / "ae_mc.npz"))
    with h5py.File(v["trigger_food"], "r") as f:
        theirs = f["bkg_score02"][:]
        assert np.array_equal(f["bkg_ht"][:], ht) and np.array_equal(f["bkg_njet"][:], count_jets(jets).astype(np.float32))
    sel_ours = np.flatnonzero(ours > 1e4)
    sel_theirs = np.flatnonzero(theirs > 1e4)
    ev_ours, ev_theirs = describe(jets, ht, npv, ours, sel_ours), describe(jets, ht, npv, theirs, sel_theirs)
    report["mc_bkg_log10_score_gt_4"] = {
        "ours": {"summary": summary(ev_ours), "events": ev_ours},
        "upstream": {"summary": summary(ev_theirs), "events": ev_theirs},
        "overlap": int(len(np.intersect1d(sel_ours, sel_theirs))),
    }
    print_summary("MC bkg (MinBias_2), our score > 1e4", report["mc_bkg_log10_score_gt_4"]["ours"]["summary"])
    print_summary("MC bkg (MinBias_2), upstream score > 1e4", report["mc_bkg_log10_score_gt_4"]["upstream"]["summary"])
    print(f"  overlap: {report['mc_bkg_log10_score_gt_4']['overlap']}")

    # Real data: run 283408, top 100 scores
    v = cfg["validation"]["realdata"]
    jets, ht, npv = read_data(v["bkg"])
    ours = score_numpy(to_X(jets, npv), load_weights(out_dir / "ae_realdata.npz"))
    with h5py.File(v["trigger_food"], "r") as f:
        theirs = f["bkg_score02"][:]
    top_ours = np.argsort(ours)[::-1][:100]
    top_theirs = np.argsort(theirs)[::-1][:100]
    ev_ours, ev_theirs = describe(jets, ht, npv, ours, top_ours), describe(jets, ht, npv, theirs, top_theirs)
    report["realdata_bkg_top100"] = {
        "ours": {"summary": summary(ev_ours), "events": ev_ours},
        "upstream": {"summary": summary(ev_theirs), "events": ev_theirs},
        "overlap": int(len(np.intersect1d(top_ours, top_theirs))),
    }
    print_summary("Real-data bkg (run 283408), our top 100", report["realdata_bkg_top100"]["ours"]["summary"])
    print_summary("Real-data bkg (run 283408), upstream top 100", report["realdata_bkg_top100"]["upstream"]["summary"])
    print(f"  overlap: {report['realdata_bkg_top100']['overlap']}")

    path = out_dir / "high_score_events.json"
    path.write_text(json.dumps(report, indent=1))
    print(f"\nwrote {path}")


if __name__ == "__main__":
    main()
