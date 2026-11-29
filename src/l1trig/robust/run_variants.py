"""Phase 7 Step 2a: every variant for every model through the hls4ml C-sim path, reference validation,
point estimates (no resampling). docs/PROTOCOL_robustness_study.md, amendment 1.

Run: python -m l1trig.robust.run_variants configs/robustness_study_variants.yaml
"""

import argparse
import copy
import csv
import json
import shutil
import sys
import time
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights, score_numpy
from l1trig.control.replay import MENUS, replay_ad_loop, run_menus
from l1trig.hls.convert import build_hls_model
from l1trig.hls.design_points import NETWORK_KEYS, read_defines, run_scores
from l1trig.hls.sweep import load_events, metrics, network_output, profiled_bits, weight_ranges
from l1trig.robust.variants import model_types, out_of_range_counts, total_int_bits, wrap_types

ARRAYS = ("bkg", "tt", "aa")
NETWORK_VARIANTS = ("wide40", "DP_cal", "DP_TRN_cal", "DP_narrow_cal", "DP_main_oracle")


def predict(cfg, base, weights_path, net, out_dir, arrays):
    """hls4ml C-sim network output (Vivado backend, as Phase 1B), no disk cache."""
    hcfg = copy.deepcopy(base)
    hcfg.update(weights=weights_path, precision=net, output_dir=str(out_dir))
    if out_dir.exists():
        shutil.rmtree(out_dir)
    t0 = time.time()
    _, model = build_hls_model(hcfg)
    b = cfg["batch_size"]
    xhat = {p: np.concatenate([model.predict(X[i: i + b].astype(np.float64)) for i in range(0, len(X), b)])
            for p, X in arrays.items()}
    return xhat, time.time() - t0


MENU_NAMES = ("const_own", "pd_a_own", "pd_b_own", "const_float", "pd_a_float", "pd_b_float")


def replays(rcfg, s, idx, kp_b, cut_m):
    """Final cumulative TT/AA for the constant menu and PD rule (a) Kp=15 / rule (b) Kp_m, each started at
    the variant's own calibrated cut ("own", Phase 2 convention) and at the float model's cut_m ("float")."""
    sig = {p: s[p][idx[p]] for p in ("tt", "aa")}
    own = float(np.percentile(s["bkg"][slice(*rcfg["calib_window"])], rcfg["percentile"]))
    out = {}
    for start_name, start_cut in (("own", own), ("float", cut_m)):
        for menu, kp in (("const", 0), ("pd_a", rcfg["kp"]), ("pd_b", kp_b)):
            r = replay_ad_loop(s["bkg"], start_cut, rcfg["start"], rcfg["chunk_size"], kp, rcfg["target_pct"],
                               rcfg["kd"], sig)
            out[f"{menu}_{start_name}"] = {"cum_tt": float(r["cum"]["tt"][-1]), "cum_aa": float(r["cum"]["aa"][-1]),
                                           "rate_mean_khz": float((r["rates"] * 400).mean())}
    return out, own


def jaccard(a, b):
    return float((a & b).sum() / (a | b).sum())


def validate_reference(cfg, base, arrays, fscore, scores, nets, wr):
    """Reference model: DP_main_oracle == Phase 1B/2 exactly; wide40 == Phase 1B <32,16> wide exactly."""
    rc = cfg["reference_checks"]
    q = cfg["threshold_percentile"]
    res = {}
    # oracle integer bits from this run's profile == Phase 1B ranges.json
    oracle_bits = profiled_bits(rc["ranges"], wr, cfg["model"])
    ours = profiled_bits(Path(cfg["build_dir"]) / "ranges_ref.json", wr, cfg["model"])
    res["oracle_bits_equal_ranges_json"] = oracle_bits == ours
    # network output and scores vs Phase 1B cache, design_points.csv row and Phase 2 replay
    cached, _, _ = network_output(base, "realdata_DP_main", nets["DP_main_oracle"][0], arrays,
                                  rc["precision_study_dp_cache_dir"], cfg["batch_size"])
    res["oracle_xhat_equal_phase1b_cache"] = all(np.array_equal(nets["_xhat_DP_main_oracle"][p], cached[p]) for p in ARRAYS)
    thr = float(np.percentile(fscore["bkg"], q))
    row = metrics(fscore, scores["DP_main_oracle"], thr, q)
    dp_row = next(r for r in csv.DictReader(open(rc["design_points_csv"])) if r["model"] == cfg["model"] and r["name"] == "DP_main")
    res["oracle_metrics_mismatches"] = {k: (v, dp_row[k]) for k, v in row.items() if k in dp_row and dp_row[k] != ""
                                        and float(dp_row[k]) != v}
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    idx = dict(np.load(cfg["match_indices"]))
    chunks = np.load(rc["replay_chunks"])
    fr, _ = run_menus(rcfg, fscore, idx)
    dr, _ = run_menus(rcfg, scores["DP_main_oracle"], idx, float(fr["const_own"]["cuts"][0]))
    bad = []
    for v, runs in (("float", fr), ("DP_main", dr)):
        for menu in MENUS:
            got = {"cuts": runs[menu]["cuts"], "rates": runs[menu]["rates"], "cum_tt": runs[menu]["cum"]["tt"],
                   "cum_aa": runs[menu]["cum"]["aa"]}
            bad += [f"{v}/{menu}/{k}" for k, a in got.items() if not np.array_equal(a, chunks[f"{v}__{menu}__{k}"])]
    res["phase2_replay_mismatches"] = bad
    # wide40 vs Phase 1B wide (<32,16>)
    wide = next(c for c in json.load(open(rc["sweep_configs"])) if c["name"] == "wide")
    x32, _, _ = network_output(base, "wide", wide["network"], arrays, rc["precision_study_sweep_dir"], cfg["batch_size"])
    s32, _, _ = run_scores(arrays, x32, wide["network"], wide["score"])
    res["wide40_xhat_equal_phase1b_wide"] = all(np.array_equal(nets["_xhat_wide40"][p], x32[p]) for p in ARRAYS)
    res["wide40_scores_equal_phase1b_wide"] = all(np.array_equal(scores["wide40"][p], s32[p]) for p in ARRAYS)
    res["pass"] = (res["oracle_bits_equal_ranges_json"] and res["oracle_xhat_equal_phase1b_cache"]
                   and not res["oracle_metrics_mismatches"] and not bad
                   and res["wide40_xhat_equal_phase1b_wide"] and res["wide40_scores_equal_phase1b_wide"])
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    base = yaml.safe_load(open(cfg["base_config"]))
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    p1a = yaml.safe_load(open(cfg["float_model_config"]))
    q = cfg["threshold_percentile"]
    res_dir, scores_dir = Path(cfg["results_dir"]), Path(cfg["scores_dir"])
    res_dir.mkdir(parents=True, exist_ok=True)
    scores_dir.mkdir(parents=True, exist_ok=True)

    arrays, _, _ = load_events(base, cfg["model"])
    jets, _, npv = read_data(p1a["train_files"][cfg["model"]])
    X_train = to_X(jets, npv)
    X_eval = np.concatenate([arrays[p] for p in ARRAYS])
    idx = dict(np.load(cfg["match_indices"]))
    cut_ref = float(np.percentile(score_numpy(arrays["bkg"], load_weights(cfg["models"]["ref"]))
                                  [slice(*rcfg["calib_window"])], q))

    rows, types_out, models_out, validation = [], {}, {}, None
    for name, wpath in cfg["models"].items():
        t_model = time.time()
        w = load_weights(wpath)
        wr = weight_ranges(wpath)
        types, m_train, m_eval = model_types(cfg, w, wr, X_train, X_eval, name)
        fscore = {p: score_numpy(arrays[p], w) for p in ARRAYS}
        float_cut = float(np.percentile(fscore["bkg"], q))
        cut_m = float(np.percentile(fscore["bkg"][slice(*rcfg["calib_window"])], q))
        kp_b = cfg["kp_ref"] * cut_m / cut_ref
        cap_m = round(np.log2(cfg["wrap_cap_factor"] * 25 * float_cut))
        types["wrap14"] = wrap_types(cfg, cfg["fixed_wrap_cap_log2"])
        types["wrap_m"] = wrap_types(cfg, cap_m)

        scores, nets, build_s = {"float": fscore}, {}, {}
        for variant in NETWORK_VARIANTS:
            net, st = types[variant]
            xhat, build_s[variant] = predict(cfg, base, wpath, net, Path(cfg["build_dir"]) / f"{name}_{variant}", arrays)
            # the generated types must be the requested ones
            defines = read_defines(Path(cfg["build_dir"]) / f"{name}_{variant}")
            scores[variant], tinfo, _ = run_scores(arrays, xhat, net, st)
            types_out.setdefault(name, {})[variant] = {"network_defines_h": defines, "score": tinfo,
                                                       "total_int_bits": total_int_bits(net, st)}
            if variant == "wide40":
                for wv in ("wrap14", "wrap_m"):
                    wnet, wst = types[wv]
                    scores[wv], winfo, _ = run_scores(arrays, xhat, wnet, wst)
                    types_out[name][wv] = {"network_defines_h": defines, "score": winfo,
                                           "total_int_bits": total_int_bits(wnet, wst)}
            if name == "ref" and variant in ("wide40", "DP_main_oracle"):
                nets[f"_xhat_{variant}"] = xhat
            del xhat
            print(f"{name} {variant}: {build_s[variant]:.0f} s", flush=True)

        if name == "ref":
            nets["DP_main_oracle"] = types["DP_main_oracle"]
            validation = validate_reference(cfg, base, arrays, fscore, scores, nets, wr)
            (res_dir / "validation.json").write_text(json.dumps(validation, indent=1, default=str))
            print("reference validation:", validation, flush=True)
            if not validation["pass"]:
                print("STOP: reference validation failed")
                sys.exit(1)
            nets.clear()

        np.savez(scores_dir / f"{name}.npz", **{f"{v}__{p}": s[p] for v, s in scores.items() for p in ARRAYS})
        frep, own_f = replays(rcfg, fscore, idx, kp_b, cut_m)
        hist = json.load(open(cfg["histories"][name]))
        models_out[name] = {"weights": wpath, "training_s": sum(e["seconds"] for e in hist["history"]),
                            "epochs_run": hist["epochs_run"], "best_val_loss": hist["best_val_loss"],
                            "latent_active_fraction_val": hist["latent_active_fraction_val"],
                            "float_cut_m": float_cut, "cut_m": cut_m, "Kp_m_rule_b": kp_b, "wrap_cap_log2_m": cap_m,
                            "max_abs_train": m_train, "max_abs_eval": m_eval}
        for variant, s in scores.items():
            m = metrics(fscore, s, float_cut, q)
            rep, own = replays(rcfg, s, idx, kp_b, cut_m) if variant != "float" else (frep, own_f)
            row = {"model": name, "variant": variant, "float_cut": float_cut, "own_cut_calib": own,
                   "kp_rule_b": kp_b, "rate_khz_float": m["bkg_rate_khz_float"], "rate_khz": m["bkg_rate_khz_fixed"],
                   "d_rate_khz": m["bkg_rate_khz_fixed"] - m["bkg_rate_khz_float"],
                   "d_tt_matched_pp": m["tt_delta_pp"], "d_aa_matched_pp": m["aa_delta_pp"]}
            for p in ARRAYS:
                row[f"flips_{p}"] = m[f"{p}_flips"]
                row[f"jaccard_{p}"] = jaccard(fscore[p] > float_cut, s[p] > float_cut)
            for menu in MENU_NAMES:
                row[f"{menu}_cum_tt"], row[f"{menu}_cum_aa"] = rep[menu]["cum_tt"], rep[menu]["cum_aa"]
                row[f"{menu}_d_tt_pp"] = rep[menu]["cum_tt"] - frep[menu]["cum_tt"]
                row[f"{menu}_d_aa_pp"] = rep[menu]["cum_aa"] - frep[menu]["cum_aa"]
            if variant != "float":
                net, st = types[variant]
                for p in ARRAYS:
                    row[f"out_of_range_{p}"] = out_of_range_counts(arrays[p], w, net, st, cfg["batch_size"])
                row["total_int_bits"] = types_out[name][variant]["total_int_bits"]
            rows.append(row)
        print(f"{name}: done in {time.time() - t_model:.0f} s", flush=True)
        del scores

    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(res_dir / "point_estimates.csv", "w", newline="") as fh:
        wtr = csv.DictWriter(fh, fieldnames=keys)
        wtr.writeheader()
        wtr.writerows(rows)
    (res_dir / "variant_types.json").write_text(json.dumps(types_out, indent=1))
    (res_dir / "models_summary.json").write_text(json.dumps(models_out, indent=1))
    print(f"wrote {res_dir}/point_estimates.csv, variant_types.json, models_summary.json, validation.json")


if __name__ == "__main__":
    main()
