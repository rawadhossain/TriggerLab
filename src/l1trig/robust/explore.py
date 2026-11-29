"""Exploratory diagnostics for the robustness study (not part of H1; docs/PROTOCOL_robustness_study.md).

(a) Spearman over the 10 models: float_cut_m vs |dTT matched|, |rate shift|, 1 - Jaccard(bkg), for DP_cal and
    DP_TRN_cal, plus latent activity. (b) per-tensor-group diagnostic: from DP_cal, one group made wide at a time
    (seed7, seed1, seed2). (c) DP_cal NPV-binned and per-chunk deltas. (d) per-model float strength vs DP_cal verdict.
Run: python -m l1trig.robust.explore configs/robustness_study_stats.yaml
"""

import argparse
import copy
import csv
import json
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights
from l1trig.ae.validate import spearman
from l1trig.control.replay import replay_ad_loop
from l1trig.hls.design_points import run_scores
from l1trig.hls.sweep import load_events, metrics, weight_ranges
from l1trig.robust.run_variants import predict
from l1trig.robust.step1_checks import max_abs_forward
from l1trig.robust.variants import cal_types

ARRAYS = ("bkg", "tt", "aa")
GROUPS = {"input": [("x", "result")],
          "weights_biases": [("enc", "weight"), ("enc", "bias"), ("dec", "weight"), ("dec", "bias")],
          "results_accumulators": [("enc", "accum"), ("enc", "result"), ("relu", "result"), ("dec", "accum"),
                                   ("dec", "result"), ("relu_1", "result")],
          "score": None}


def perm_p(x, y, n_perm, rng):
    """Two-sided permutation p-value of the Spearman correlation."""
    r0 = spearman(x, y)
    hits = sum(abs(spearman(x, rng.permutation(y))) >= abs(r0) - 1e-12 for _ in range(n_perm))
    return r0, (hits + 1) / (n_perm + 1)


def part_a(cfg, res_dir):
    pe = list(csv.DictReader(open(cfg["point_estimates"])))
    ms = json.load(open(cfg["models_summary"]))
    models = list(ms)
    fc = [ms[m]["float_cut_m"] for m in models]
    rng = np.random.default_rng(cfg["base_seed"])
    out = {"note": "EXPLORATORY, not part of H1; Spearman over 10 models, permutation p (10,000 permutations)",
           "latent_active_fraction_val": {m: ms[m]["latent_active_fraction_val"] for m in models},
           "float_cut_m": dict(zip(models, fc)), "correlations": {}}
    for v in ("DP_cal", "DP_TRN_cal"):
        r = {x["model"]: x for x in pe if x["variant"] == v}
        ys = {"abs_d_tt_matched": [abs(float(r[m]["d_tt_matched_pp"])) for m in models],
              "abs_rate_shift": [abs(float(r[m]["d_rate_khz"])) for m in models],
              "one_minus_jaccard_bkg": [1 - float(r[m]["jaccard_bkg"]) for m in models]}
        out["correlations"][v] = {}
        for k, y in ys.items():
            rho, p = perm_p(fc, np.array(y), 10000, rng)
            out["correlations"][v][k] = {"spearman": rho, "perm_p": p, "values": dict(zip(models, y))}
    minlat = [min(ms[m]["latent_active_fraction_val"]) for m in models]
    rho, p = perm_p(fc, np.array(minlat), 10000, rng)
    out["confound_float_cut_vs_min_latent_activity"] = {"spearman": rho, "perm_p": p}
    order = sorted(models, key=lambda m: ms[m]["float_cut_m"])
    out["models_by_float_cut"] = [{"model": m, "float_cut_m": ms[m]["float_cut_m"],
                                   "latent_active": ms[m]["latent_active_fraction_val"]} for m in order]
    (res_dir / "exploratory_scale.json").write_text(json.dumps(out, indent=1))
    print("a:", {v: {k: round(c["spearman"], 3) for k, c in d.items()} for v, d in out["correlations"].items()},
          "confound rho", round(rho, 3), flush=True)


def part_b(cfg, vcfg, base, arrays, X_train, res_dir):
    dcfg = yaml.safe_load(open(vcfg["design_points_config"]))
    scfg = yaml.safe_load(open(vcfg["sweep_config"]))
    q = cfg["threshold_percentile"]
    rows = []
    for name in cfg["explore"]["group_models"]:
        wpath = vcfg["models"][name]
        w = load_weights(wpath)
        net0, st0 = cal_types(max_abs_forward(X_train, w, vcfg["batch_size"]), weight_ranges(wpath),
                              dcfg["points"]["DP_main"], dcfg["score_stage"]["F"], vcfg["guard_bits"])
        f = np.load(Path(cfg["scores_dir"]) / f"{name}.npz")
        fscore = {p: f[f"float__{p}"] for p in ARRAYS}
        fc = float(np.percentile(fscore["bkg"], q))
        for group in ["none (DP_cal)"] + list(GROUPS):
            net, st = copy.deepcopy(net0), dict(st0)
            if group == "score":
                st = {k: scfg["score_wide"][k] for k in ("diff_t", "sq_t", "sse_t")}
            elif group != "none (DP_cal)":
                for layer, key in GROUPS[group]:
                    net[layer][key] = vcfg["wide40"]
            if group == "none (DP_cal)":
                fixed = {p: f[f"DP_cal__{p}"] for p in ARRAYS}
            else:
                xhat, _ = predict(vcfg, base, wpath, net, Path(vcfg["build_dir"]) / f"explore_{name}_{group}", arrays)
                fixed, _, _ = run_scores(arrays, xhat, net, st)
                del xhat
            m = metrics(fscore, fixed, fc, q)
            a, b = fscore["bkg"] > fc, fixed["bkg"] > fc
            rows.append({"model": name, "group_made_wide": group, "flips_bkg": m["bkg_flips"],
                         "jaccard_bkg": float((a & b).sum() / (a | b).sum()), "d_tt_matched_pp": m["tt_delta_pp"],
                         "d_rate_khz": m["bkg_rate_khz_fixed"] - m["bkg_rate_khz_float"],
                         "d_aa_matched_pp": m["aa_delta_pp"]})
            print("b:", rows[-1], flush=True)
    with open(res_dir / "exploratory_groups.csv", "w", newline="") as fh:
        wtr = csv.DictWriter(fh, fieldnames=list(rows[0]))
        wtr.writeheader()
        wtr.writerows(rows)


def part_c(cfg, vcfg, arrays, res_dir):
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    ms = json.load(open(cfg["models_summary"]))
    idx = dict(np.load(cfg["match_indices"]))
    q = cfg["threshold_percentile"]
    npv = {p: arrays[p][:, 24] for p in ARRAYS}
    edges = np.unique(np.quantile(npv["bkg"], np.linspace(0, 1, cfg["explore"]["npv_bins"] + 1)))
    npv_rows, chunk_rows = [], []
    for name in vcfg["models"]:
        s = np.load(Path(cfg["scores_dir"]) / f"{name}.npz")
        f = {p: s[f"float__{p}"] for p in ARRAYS}
        v = {p: s[f"DP_cal__{p}"] for p in ARRAYS}
        fc = ms[name]["float_cut_m"]
        for p in ARRAYS:
            b = np.clip(np.searchsorted(edges, npv[p], side="right") - 1, 0, len(edges) - 2)
            for i in range(len(edges) - 1):
                sel = b == i
                npv_rows.append({"model": name, "array": p, "npv_lo": float(edges[i]), "npv_hi": float(edges[i + 1]),
                                 "n": int(sel.sum()),
                                 "d_pass_pp_at_float_cut": 100 * float((v[p][sel] > fc).mean()) - 100 * float((f[p][sel] > fc).mean())})
        runs = {}
        for tag, sc in (("float", f), ("DP_cal", v)):
            sig = {p: sc[p][idx[p]] for p in ("tt", "aa")}
            own = float(np.percentile(sc["bkg"][slice(*rcfg["calib_window"])], q))
            runs[tag] = replay_ad_loop(sc["bkg"], own, rcfg["start"], rcfg["chunk_size"], rcfg["kp"], rcfg["target_pct"],
                                       rcfg["kd"], sig)
        for c in range(len(runs["float"]["rates"])):
            chunk_rows.append({"model": name, "chunk": c,
                               "d_rate_khz": 400 * (runs["DP_cal"]["rates"][c] - runs["float"]["rates"][c]),
                               "d_eff_tt_pp": runs["DP_cal"]["eff"]["tt"][c] - runs["float"]["eff"]["tt"][c],
                               "d_eff_aa_pp": runs["DP_cal"]["eff"]["aa"][c] - runs["float"]["eff"]["aa"][c],
                               "d_cut": runs["DP_cal"]["cuts"][c] - runs["float"]["cuts"][c]})
    for fname, rows in (("exploratory_npv_bins.csv", npv_rows), ("exploratory_chunks.csv", chunk_rows)):
        with open(res_dir / fname, "w", newline="") as fh:
            wtr = csv.DictWriter(fh, fieldnames=list(rows[0]))
            wtr.writeheader()
            wtr.writerows(rows)
    print("c: wrote exploratory_npv_bins.csv, exploratory_chunks.csv", flush=True)


def part_d(cfg, res_dir):
    """Per model: float strength (PD rule a, own start), float cut, latent activity, DP_cal verdict."""
    pe = {r["model"]: r for r in csv.DictReader(open(cfg["point_estimates"])) if r["variant"] == "float"}
    ms = json.load(open(cfg["models_summary"]))
    verdict = json.load(open(Path(cfg["results_dir"]) / "criterion_summary.json"))["verdict_all_metrics_per_model"]
    rows = [{"model": m, "float_pd_a_cum_tt": float(pe[m]["pd_a_own_cum_tt"]),
             "float_pd_a_cum_aa": float(pe[m]["pd_a_own_cum_aa"]), "float_cut_m": ms[m]["float_cut_m"],
             "latent0_active": ms[m]["latent_active_fraction_val"][0],
             "latent1_active": ms[m]["latent_active_fraction_val"][1],
             "dp_cal_passes_all_metrics": verdict[cfg["h1_variant"]][m]} for m in ms]
    with open(res_dir / "exploratory_float_strength.csv", "w", newline="") as fh:
        wtr = csv.DictWriter(fh, fieldnames=list(rows[0]))
        wtr.writeheader()
        wtr.writerows(rows)
    print("d: wrote exploratory_float_strength.csv", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    vcfg = yaml.safe_load(open(cfg["variants_config"]))
    base = yaml.safe_load(open(vcfg["base_config"]))
    p1a = yaml.safe_load(open(vcfg["float_model_config"]))
    res_dir = Path(cfg["results_dir"])
    part_a(cfg, res_dir)
    part_d(cfg, res_dir)
    arrays, _, _ = load_events(base, vcfg["model"])
    part_c(cfg, vcfg, arrays, res_dir)
    jets, _, npv = read_data(p1a["train_files"][vcfg["model"]])
    part_b(cfg, vcfg, base, arrays, to_X(jets, npv), res_dir)


if __name__ == "__main__":
    main()
