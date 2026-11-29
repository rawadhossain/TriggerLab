"""DP_cal vs DP_main_oracle: score differences and decision mismatches at every threshold the protocol uses.

Run: python -m l1trig.robust.compare_oracle configs/robustness_study_stats.yaml
"""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import yaml

from l1trig.control.replay import replay_ad_loop

ARRAYS = ("bkg", "tt", "aa")


def chunk_cut_per_event(cuts, n, start, chunk):
    return np.repeat(cuts, chunk)[: n - start]


def compare_pair(name, a, b, fc, kp_b, rcfg, idx, q):
    """Score and decision differences between two variants' scores a, b (dicts bkg/tt/aa) of one model."""
    start, chunk = rcfg["start"], rcfg["chunk_size"]
    rows = []
    matched_cut = {"cal": np.percentile(a["bkg"], q), "oracle": np.percentile(b["bkg"], q)}
    # replays (own start; const, PD rule a, PD rule b): per-chunk cuts of each variant
    runs = {}
    for tag, v in (("cal", a), ("oracle", b)):
        sig = {p: v[p][idx[p]] for p in ("tt", "aa")}
        own = float(np.percentile(v["bkg"][slice(*rcfg["calib_window"])], q))
        runs[tag] = {menu: replay_ad_loop(v["bkg"], own, start, chunk, kp, rcfg["target_pct"], rcfg["kd"], sig)["cuts"]
                     for menu, kp in (("const", 0), ("pd_a", rcfg["kp"]), ("pd_b", kp_b))}
    for p in ARRAYS:
        d = a[p] != b[p]
        row = {"model": name, "array": p, "n_events": int(len(a[p])), "n_score_diff": int(d.sum()),
               "max_abs_score_diff": float(np.abs(a[p] - b[p]).max()),
               "min_score_differing_dp_cal": float(a[p][d].min()) if d.any() else "",
               "min_score_differing_oracle": float(b[p][d].min()) if d.any() else "",
               "float_cut_m": fc,
               "mismatch_float_cut": int(((a[p] > fc) != (b[p] > fc)).sum()),
               "mismatch_own_matched_cut": int(((a[p] > matched_cut["cal"]) != (b[p] > matched_cut["oracle"])).sum())}
        # replay positions: bkg chunk events, or the position-aligned matched signal events
        va = a[p] if p == "bkg" else a[p][idx[p]]
        vb = b[p] if p == "bkg" else b[p][idx[p]]
        for menu in ("const", "pd_a", "pd_b"):
            ca, cb = runs["cal"][menu], runs["oracle"][menu]
            n = len(va)
            da = va[start:] >= chunk_cut_per_event(ca, n, start, chunk)
            db = vb[start:] >= chunk_cut_per_event(cb, n, start, chunk)
            row[f"mismatch_{menu}_chunks"] = int((da != db).sum())
            row[f"{menu}_cuts_identical"] = bool(np.array_equal(ca, cb))
        rows.append(row)
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    vcfg = yaml.safe_load(open(cfg["variants_config"]))
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    ms = json.load(open(cfg["models_summary"]))
    idx = dict(np.load(cfg["match_indices"]))
    q = cfg["threshold_percentile"]
    rows = []
    for name in vcfg["models"]:
        s = np.load(Path(cfg["scores_dir"]) / f"{name}.npz")
        a = {p: s[f"DP_cal__{p}"] for p in ARRAYS}
        b = {p: s[f"DP_main_oracle__{p}"] for p in ARRAYS}
        fc = ms[name]["float_cut_m"]
        for row in compare_pair(name, a, b, fc, ms[name]["Kp_m_rule_b"], rcfg, idx, q):
            rows.append(row)
            print(row, flush=True)
    out = Path(cfg["results_dir"]) / "dpcal_vs_oracle.csv"
    with open(out, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    total = sum(r[k] for r in rows for k in r if k.startswith("mismatch_"))
    print(f"total decision mismatches over all models, arrays and thresholds: {total}; wrote {out}")


if __name__ == "__main__":
    main()
