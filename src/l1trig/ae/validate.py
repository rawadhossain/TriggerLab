"""Compare our float AE scores with upstream's precomputed Trigger_food score02 arrays.

Run: python -m l1trig.ae.validate configs/phase1a_float_ae.yaml
"""

import argparse
import json
from pathlib import Path

import h5py
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import yaml

from l1trig.ae.inputs import count_jets, read_data, read_mc, to_X
from l1trig.ae.model import load_weights, score_numpy


def _match_to_data(data_npvs, sig_ht, sig_score, sig_npvs, sig_njets):
    # Copied verbatim from third_party/Adaptive-ParticlePhysics-Triggers @ db3f0dc,
    # SampleProcessing/derived_info/build_trigger_food.py:162-181. Uses the global numpy RNG.
    order = np.argsort(sig_npvs)
    sig_ht_ = sig_ht[order]
    sig_score_ = sig_score[order]
    sig_npvs_ = sig_npvs[order]
    sig_njets_ = sig_njets[order]

    m_ht, m_sc, m_npv, m_nj = [], [], [], []
    for npv in data_npvs:
        L = np.searchsorted(sig_npvs_, npv, side="left")
        R = np.searchsorted(sig_npvs_, npv, side="right")
        if L >= len(sig_npvs_):
            idx = len(sig_npvs_) - 1
        elif L == R:
            idx = L
        else:
            idx = np.random.randint(L, R)
        m_ht.append(sig_ht_[idx]); m_sc.append(sig_score_[idx])
        m_npv.append(sig_npvs_[idx]); m_nj.append(sig_njets_[idx])
    return np.array(m_ht), np.array(m_sc), np.array(m_npv), np.array(m_nj)


def spearman(a, b):
    """Spearman correlation with average ranks for ties (no scipy needed)."""
    ra = pd.Series(a).rank(method="average").to_numpy()
    rb = pd.Series(b).rank(method="average").to_numpy()
    return float(np.corrcoef(ra, rb)[0, 1])


def _sample(reader, path, weights):
    """Return dict with ht, Npv, njet, score (all float32) as stored in Trigger_food."""
    jets, ht, npv = reader(path)
    return {
        "ht": np.asarray(ht, dtype=np.float32),
        "Npv": np.asarray(npv, dtype=np.float32),
        "njet": count_jets(jets).astype(np.float32),
        "score": score_numpy(to_X(jets, npv), weights),
    }


def _assert_equal(name, ours, theirs):
    if not np.array_equal(ours, theirs):
        raise AssertionError(f"{name}: our reader does not reproduce Trigger_food (lengths {len(ours)} vs {len(theirs)})")


def compare(cfg, bkg, weights_path=None):
    """Return {array: {"ours": scores, "theirs": scores, "paired": bool, "note": str}}.

    weights_path defaults to the reference model results/phase1a/ae_{bkg}.npz.
    """
    vcfg = cfg["validation"][bkg]
    weights = load_weights(weights_path or Path(cfg["out_dir"]) / f"ae_{bkg}.npz")
    reader = read_mc if bkg == "mc" else read_data  # upstream reads all three files with one reader
    out = {}
    with h5py.File(vcfg["trigger_food"], "r") as tf:
        food = {k: tf[k][:] for k in tf.keys()}
    samples = {p: _sample(reader, vcfg[p], weights) for p in ("bkg", "tt", "aa")}

    for key in ("ht", "Npv", "njet"):
        _assert_equal(f"{bkg} bkg_{key}", samples["bkg"][key], food[f"bkg_{key}"])
    out["bkg"] = {"ours": samples["bkg"]["score"], "theirs": food["bkg_score02"], "paired": True, "note": ""}

    if bkg == "mc":
        for p in ("tt", "aa"):
            for key in ("ht", "Npv", "njet"):
                _assert_equal(f"mc {p}_{key}", samples[p][key], food[f"{p}_{key}"])
            out[p] = {"ours": samples[p]["score"], "theirs": food[f"{p}_score02"], "paired": True, "note": ""}
        return out

    # RealData signals were NPV-matched with random draws; replay the draws to pair events
    np.random.seed(cfg["validation"]["match_seed"])
    for p in ("tt", "aa"):
        s = samples[p]
        m_ht, m_sc, m_npv, m_nj = _match_to_data(food["bkg_Npv"], s["ht"], s["score"], s["Npv"], s["njet"])
        replayed = (
            np.array_equal(m_ht.astype(np.float32), food[f"{p}_ht"])
            and np.array_equal(m_npv.astype(np.float32), food[f"{p}_Npv"])
            and np.array_equal(m_nj.astype(np.float32), food[f"{p}_njet"])
        )
        if replayed:
            out[p] = {"ours": m_sc.astype(np.float32), "theirs": food[f"{p}_score02"], "paired": True, "note": "NPV matching replayed exactly"}
        else:
            # same NPV per position as upstream, but the event drawn within each NPV value differs
            out[p] = {"ours": m_sc.astype(np.float32), "theirs": food[f"{p}_score02"], "paired": False,
                      "note": "NPV-matched resample of our scores: identical Npv per position, individual events "
                              "differ (tie order of upstream's unstable argsort and/or RNG state); not paired"}
    return out


def metrics(arrays, q):
    """Spearman, median ratio and signal pass fractions at the q-th background percentile."""
    res = {}
    thr = {who: float(np.percentile(arrays["bkg"][who], q)) for who in ("ours", "theirs")}
    for p, a in arrays.items():
        res[p] = {
            "n_ours": int(len(a["ours"])),
            "n_theirs": int(len(a["theirs"])),
            "paired": a["paired"],
            "note": a["note"],
            "spearman": spearman(a["ours"], a["theirs"]) if a["paired"] else None,
            "median_ours": float(np.median(a["ours"])),
            "median_theirs": float(np.median(a["theirs"])),
            "median_ratio_ours_over_theirs": float(np.median(a["ours"]) / np.median(a["theirs"])),
            # strict '>' as upstream pass_rate_above (scoring.py:116-126)
            "pass_pct_ours": 100.0 * float(np.mean(a["ours"] > thr["ours"])),
            "pass_pct_theirs": 100.0 * float(np.mean(a["theirs"] > thr["theirs"])),
        }
    return {"threshold_percentile": q, "threshold_ours": thr["ours"], "threshold_theirs": thr["theirs"], "arrays": res}


def plot(all_arrays, path):
    fig, axes = plt.subplots(2, 3, figsize=(15, 8))
    for row, (bkg, arrays) in enumerate(all_arrays.items()):
        for col, p in enumerate(("bkg", "tt", "aa")):
            ax = axes[row, col]
            a = arrays[p]
            lo = np.log10(max(min(a["ours"].min(), a["theirs"].min()), 1e-3))
            hi = np.log10(max(a["ours"].max(), a["theirs"].max()))
            bins = np.linspace(lo, hi, 80)
            ax.hist(np.log10(np.maximum(a["theirs"], 1e-3)), bins=bins, histtype="step", density=True, label="upstream score02")
            ax.hist(np.log10(np.maximum(a["ours"], 1e-3)), bins=bins, histtype="step", density=True, label="ours (PyTorch)")
            ax.set_yscale("log")
            ax.set_title(f"Trigger_food_{'MC' if bkg == 'mc' else 'Data'}: {p}")
            ax.set_xlabel("log10(score)")
            ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    q = cfg["validation"]["threshold_percentile"]

    all_arrays, report = {}, {}
    for bkg in ("mc", "realdata"):
        all_arrays[bkg] = compare(cfg, bkg)
        report[bkg] = metrics(all_arrays[bkg], q)
        print(f"\n{bkg}: threshold (p{q} of bkg) ours {report[bkg]['threshold_ours']:.4g}, theirs {report[bkg]['threshold_theirs']:.4g}")
        for p, m in report[bkg]["arrays"].items():
            sp = "n/a" if m["spearman"] is None else f"{m['spearman']:.4f}"
            print(f"  {p:3s} spearman {sp:>7s}  median ours/theirs {m['median_ratio_ours_over_theirs']:.4f}  "
                  f"pass% ours {m['pass_pct_ours']:.3f} theirs {m['pass_pct_theirs']:.3f}  {m['note']}")

    out_dir = Path(cfg["out_dir"])
    (out_dir / "validation.json").write_text(json.dumps(report, indent=1))
    plot(all_arrays, out_dir / "score_distributions.png")
    print(f"\nwrote {out_dir / 'validation.json'} and {out_dir / 'score_distributions.png'}")


if __name__ == "__main__":
    main()
