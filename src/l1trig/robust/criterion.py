"""Robustness-study criterion (docs/PROTOCOL_robustness_study.md Section 7): TOST-style equivalence per model, variant, metric.

Reads build/robustness_study/resample/<model>.npz; writes criterion.csv, summary_over_models.csv, jaccard.csv,
forest_dcal.png and forest_controls.png in results/robustness_study.
Run: python -m l1trig.robust.criterion configs/robustness_study_stats.yaml
"""

import argparse
import csv
import json
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml

POINT_COLUMNS = {"rate": "d_rate_khz", "tt_matched": "d_tt_matched_pp", "aa_matched": "d_aa_matched_pp",
                 "pd_a_tt": "pd_a_own_d_tt_pp", "pd_a_aa": "pd_a_own_d_aa_pp",
                 "pd_b_tt": "pd_b_own_d_tt_pp", "pd_b_aa": "pd_b_own_d_aa_pp"}
UNITS = {"rate": "kHz", "tt_matched": "pp", "aa_matched": "pp", "pd_a_tt": "pp", "pd_a_aa": "pp",
         "pd_b_tt": "pp", "pd_b_aa": "pp"}


def sign_test(values):
    """Exact two-sided binomial sign test (zeros dropped)."""
    pos, neg = sum(v > 0 for v in values), sum(v < 0 for v in values)
    n = pos + neg
    if n == 0:
        return pos, neg, 1.0
    k = min(pos, neg)
    p = min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)
    return pos, neg, p


def forest(ax, models, est, lo, hi, sigma, title, normalise=False):
    y = np.arange(len(models))[::-1]
    if normalise:
        est, lo, hi = est / sigma, lo / sigma, hi / sigma
        ax.axvspan(-1, 1, color="grey", alpha=0.25)
        ax.set_xscale("symlog", linthresh=1)
    else:
        for yi, s in zip(y, sigma):
            ax.plot([-s, s], [yi, yi], color="grey", lw=8, alpha=0.35, solid_capstyle="butt")
    # interval and point drawn separately: a skewed resampling distribution can leave the point outside its CI
    ax.hlines(y, lo, hi, color="tab:blue", lw=1.5)
    ax.plot(est, y, "o", ms=3, color="tab:blue")
    ax.axvline(0, color="k", lw=0.5)
    ax.set_yticks(y, models, fontsize=7)
    ax.set_title(title, fontsize=8)
    ax.tick_params(axis="x", labelsize=7)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    vcfg = yaml.safe_load(open(cfg["variants_config"]))
    models = list(vcfg["models"])
    lo_p, hi_p = cfg["ci"]
    res_dir = Path(cfg["results_dir"])
    pe = {(r["model"], r["variant"]): r for r in csv.DictReader(open(cfg["point_estimates"]))}
    data = {m: np.load(Path(cfg["resample_dir"]) / f"{m}.npz") for m in models}
    seeds = {m: json.load(open(Path(cfg["resample_dir"]) / f"{m}.json")) for m in models}

    rows, mismatched_estimates = [], []
    for m in models:
        d = data[m]
        for v in cfg["variants"]:
            for k in cfg["metrics"]:
                est = float(d[f"est__{v}__{k}"])
                if est != float(pe[(m, v)][POINT_COLUMNS[k]]):
                    mismatched_estimates.append((m, v, k))
                dq = d[f"dq__{v}__{k}"]
                lo, hi = (float(np.percentile(dq, p)) for p in (lo_p, hi_p))
                sigma = float(np.std(d[f"sigma_cal__{k}"], ddof=1))
                rows.append({"model": m, "variant": v, "metric": k, "unit": UNITS[k], "estimate": est,
                             "ci_lo": lo, "ci_hi": hi, "sigma_cal": sigma,
                             "pass": bool(lo >= -sigma and hi <= sigma), "B": len(dq)})
    with open(res_dir / "criterion.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

    def passes(m, v):
        return all(r["pass"] for r in rows if r["model"] == m and r["variant"] == v)

    verdict = {v: {m: passes(m, v) for m in models} for v in cfg["variants"]}
    controls = {"null_must_pass": {v: [m for m in models if not verdict[v][m]] for v in cfg["null_controls"]},
                "negative_must_fail": {v: [m for m in models if verdict[v][m]] for v in cfg["negative_controls"]}}
    summary = {"h1_variant": cfg["h1_variant"], "h1_holds": all(verdict[cfg["h1_variant"]].values()),
               "verdict_all_metrics_per_model": verdict, "controls_violations": controls,
               "estimates_differing_from_point_estimates_csv": mismatched_estimates,
               "rng": {m: {"base_seed": s["base_seed"], "model_index": s["model_index"], "streams": s["streams"]}
                       for m, s in seeds.items()},
               "seconds_per_model": {m: s["seconds_total"] for m, s in seeds.items()}}
    (res_dir / "criterion_summary.json").write_text(json.dumps(summary, indent=1))

    # across models: median and worst case with CIs from per-resample median / max over models
    over = []
    for v in cfg["variants"]:
        for k in cfg["metrics"]:
            est = np.array([float(data[m][f"est__{v}__{k}"]) for m in models])
            dq = np.stack([data[m][f"dq__{v}__{k}"] for m in models])  # (models, B)
            med_b, worst_b = np.median(dq, axis=0), np.abs(dq).max(axis=0)
            iw = int(np.argmax(np.abs(est)))
            pos, neg, p = sign_test(est)
            over.append({"variant": v, "metric": k, "unit": UNITS[k], "median": float(np.median(est)),
                         "median_abs": float(np.median(np.abs(est))), "worst_signed": float(est[iw]),
                         "median_ci_lo": float(np.percentile(med_b, lo_p)), "median_ci_hi": float(np.percentile(med_b, hi_p)),
                         "worst_abs": float(abs(est[iw])), "worst_model": models[iw],
                         "worst_abs_ci_lo": float(np.percentile(worst_b, lo_p)), "worst_abs_ci_hi": float(np.percentile(worst_b, hi_p)),
                         "sign_test_pos": pos, "sign_test_neg": neg, "sign_test_p_two_sided": p,
                         "models_passing": sum(verdict_row["pass"] for verdict_row in rows
                                               if verdict_row["variant"] == v and verdict_row["metric"] == k)})
    with open(res_dir / "summary_over_models.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(over[0]))
        w.writeheader()
        w.writerows(over)

    # Jaccard (descriptive): variant vs float at the float cut, against float-vs-float-resampled
    jac = []
    for m in models:
        d = data[m]
        for v in cfg["variants"]:
            row = {"model": m, "variant": v}
            for p in ("bkg", "tt", "aa"):
                jff = d[f"sigma_cal__jff_{p}"]
                row.update({f"jaccard_{p}": float(pe[(m, v)][f"jaccard_{p}"]), f"jff_{p}_mean": float(jff.mean()),
                            f"jff_{p}_p5": float(np.percentile(jff, 5)), f"jff_{p}_p95": float(np.percentile(jff, 95))})
            jac.append(row)
    with open(res_dir / "jaccard.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(jac[0]))
        w.writeheader()
        w.writerows(jac)

    def arrays(v, k):
        sel = [r for r in rows if r["variant"] == v and r["metric"] == k]
        return [np.array([r[c] for r in sel]) for c in ("estimate", "ci_lo", "ci_hi", "sigma_cal")]

    fig, axes = plt.subplots(1, len(cfg["metrics"]), figsize=(18, 4.5))
    for ax, k in zip(axes, cfg["metrics"]):
        forest(ax, models, *arrays(cfg["h1_variant"], k), f"{k} [{UNITS[k]}]")
    fig.suptitle(f"{cfg['h1_variant']} - float: 90 % CI (blue) vs +-sigma_cal (grey) per model; B = {cfg['B']}", fontsize=10)
    fig.tight_layout()
    fig.savefig(res_dir / "forest_dcal.png", dpi=120)

    ctrl = cfg["null_controls"] + cfg["negative_controls"]
    fig, axes = plt.subplots(len(ctrl), len(cfg["metrics"]), figsize=(18, 3.2 * len(ctrl)))
    for i, v in enumerate(ctrl):
        for ax, k in zip(axes[i], cfg["metrics"]):
            forest(ax, models, *arrays(v, k), f"{v}: {k} / sigma_cal", normalise=True)
    fig.suptitle("Controls: (variant - float) / sigma_cal, 90 % CI; grey band = +-1 (equivalence margin)", fontsize=10)
    fig.tight_layout()
    fig.savefig(res_dir / "forest_controls.png", dpi=120)
    print(json.dumps({k: summary[k] for k in ("h1_holds", "controls_violations", "estimates_differing_from_point_estimates_csv")}))
    print("wrote criterion.csv, criterion_summary.json, summary_over_models.csv, jaccard.csv, forest_dcal.png, forest_controls.png")


if __name__ == "__main__":
    main()
