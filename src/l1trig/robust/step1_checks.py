"""Phase 7 Step 1: read-only checks before any new model is trained (D27, docs/PROTOCOL_robustness_study.md).

Reads existing code, results and caches; writes only results/robustness_study/step1_checks.json and a fresh
hls4ml build under build/robustness_study/repro (check e).
Run: python -m l1trig.robust.step1_checks configs/robustness_study_step1.yaml
"""

import argparse
import csv
import json
import math
import time
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights, score_numpy
from l1trig.control.replay import MENUS, replay_ad_loop, run_menus
from l1trig.hls.design_points import run_scores
from l1trig.hls.sweep import load_events, metrics, network_output
from l1trig.synth.project import point_types

ARRAYS = ("bkg", "tt", "aa")


def ref(path, line, must_contain):
    """file:line reference whose text is checked to contain the given snippet."""
    text = Path(path).read_text().splitlines()[line - 1]
    assert must_contain in text, f"{path}:{line} no longer contains {must_contain!r}: {text!r}"
    return f"{path}:{line}: {text.strip()}"


def check_a(cfg):
    p1a = yaml.safe_load(open(cfg["float_model_config"]))
    return {
        "finding": "ranges.py profiles the integer bits on the EVALUATION files (cfg['validation']: the "
                   "Trigger_food data background stream + TT_1 + HToAATo4B), not on the training file; the "
                   "Phase 1B-5 integer bits (sweep.profiled_bits reads ranges.json) therefore saw the "
                   "evaluation stream. Not fixed in Step 1.",
        "uses_evaluation_data": True,
        "profiled_files_realdata": [p1a["validation"]["realdata"][k] for k in ("bkg", "tt", "aa")],
        "training_file_realdata": p1a["train_files"]["realdata"],
        "refs": [ref("src/l1trig/ae/ranges.py", 68, 'for bkg, reader in (("mc", read_mc), ("realdata", read_data))'),
                 ref("src/l1trig/ae/ranges.py", 69, 'v = cfg["validation"][bkg]'),
                 ref("src/l1trig/ae/ranges.py", 70, 'files = [v["bkg"], v["tt"], v["aa"]]'),
                 ref("src/l1trig/ae/ranges.py", 77, "res = profile(X, load_weights("),
                 ref("src/l1trig/hls/sweep.py", 57, 'g = json.load(open(ranges_path))[group]["groups"]')],
    }


def check_b(cfg):
    p1a = yaml.safe_load(open(cfg["float_model_config"]))
    return {
        "finding": "Models differ only in the torch seed (weight initialisation and batch shuffling). The data "
                   "split (np seed + split_random_state) is the same for every model.",
        "same_split_for_all": True,
        "split_seed": p1a["seed"], "split_random_state": p1a["split_random_state"], "test_size": p1a["test_size"],
        "extra_torch_seeds_realdata": p1a["extra_torch_seeds"]["realdata"],
        "refs": [ref("src/l1trig/ae/train.py", 29, "torch_seed only changes init and batch shuffling"),
                 ref("src/l1trig/ae/train.py", 33, "torch.manual_seed(torch_seed)"),
                 ref("src/l1trig/ae/train.py", 41, 'split_indices(len(X), cfg["seed"], cfg["split_random_state"]'),
                 ref("src/l1trig/ae/train.py", 47, "torch.Generator().manual_seed(torch_seed)"),
                 ref("src/l1trig/ae/train.py", 56, "torch.randperm(len(X_tr), generator=gen)")],
    }


def check_c(cfg, fscores):
    q = cfg["threshold_percentile"]
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    # Match on file name: seed_replay.csv stores the weights paths from before the stage rename (docs/NAMING.md).
    seed_rows = {(Path(r["weights"]).name, r["menu"]): r for r in csv.DictReader(open(cfg["adaptive_replay_seed_replay"]))}
    out = {"refs": [ref("src/l1trig/control/replay.py", 53, "cut = cut + kp * err + kd * (err - pre)"),
                    ref("src/l1trig/control/replay.py", 134, 'own = float(np.percentile(bkg[slice(*cfg["calib_window"])]'),
                    ref("third_party/Adaptive-ParticlePhysics-Triggers/controllers.py", 22, "Kp = 15"),
                    ref("third_party/Adaptive-ParticlePhysics-Triggers/controllers.py", 27, "newcut_ = cut_ + Kp * error")],
           "finding": "PD update is cut += Kp * (rate% - target%) [+ Kd term, Kd=0], with cut in absolute score "
                      "units (SSE/25 of the model) and rate in percent: Kp is not scale-free across models.",
           "definitions": {"float_cut_m": f"p{q} of model m's float background score (Phase 1B threshold)",
                           "cut_m": f"PD/const start cut = p{q} of float bkg[{rcfg['calib_window'][0]}:"
                                    f"{rcfg['calib_window'][1]}] (Phase 2 const_own)",
                           "Kp_m (rule b)": "15 * cut_m / cut_ref",
                           "wrap_cap_m": f"2^round(log2({cfg['wrap_cap_factor']} * 25 * float_cut_m)) in SSE units"},
           "models": {}}
    cut_ref = float(np.percentile(fscores["ref"]["bkg"][slice(*rcfg["calib_window"])], q))
    for name, s in fscores.items():
        float_cut = float(np.percentile(s["bkg"], q))
        cut_m = float(np.percentile(s["bkg"][slice(*rcfg["calib_window"])], q))
        target = cfg["wrap_cap_factor"] * 25 * float_cut
        log2_nearest = round(math.log2(target))
        lin_nearest = min((math.floor(math.log2(target)), math.ceil(math.log2(target))), key=lambda k: abs(2 ** k - target))
        saved = seed_rows[(Path(cfg["models"][name]).name, "const_own")]["start_cut"]
        out["models"][name] = {"float_cut_m": float_cut, "cut_m": cut_m, "cut_m_equals_phase2_seed_replay": cut_m == float(saved),
                               "Kp_m_rule_b": cfg["kp_ref"] * cut_m / cut_ref, "wrap_target_sse": target,
                               "wrap_cap_log2": log2_nearest, "wrap_cap_sse": 2 ** log2_nearest,
                               "linear_nearest_log2_differs": lin_nearest != log2_nearest}
    out["cut_ref"] = cut_ref
    return out


def max_abs_forward(X, w, batch):
    """Max |value| per tensor in the float32 forward pass (the wide fixed types hold the same values)."""
    m = {k: 0.0 for k in ("input", "enc_preact", "enc_relu", "dec_preact", "output", "diff", "sq", "sse")}
    for i in range(0, len(X), batch):
        x = X[i: i + batch]
        h_pre = x @ w["W1"] + w["b1"]
        h = np.maximum(h_pre, 0)
        o_pre = h @ w["W2"] + w["b2"]
        xhat = np.maximum(o_pre, 0)
        d = x - xhat
        sq = d * d
        for k, v in (("input", x), ("enc_preact", h_pre), ("enc_relu", h), ("dec_preact", o_pre), ("output", xhat),
                     ("diff", d), ("sq", sq), ("sse", sq.sum(axis=1, dtype=np.float32))):
            m[k] = max(m[k], float(np.abs(v).max()))
    return m


def check_d(cfg, weights, arrays, batch):
    p1a = yaml.safe_load(open(cfg["float_model_config"]))
    jets, _, npv = read_data(p1a["train_files"]["realdata"])
    X_train = to_X(jets, npv)
    X_eval = np.concatenate([arrays[p] for p in ARRAYS])
    lim = cfg["wide_limits"]
    limits = {k: lim["unsigned_48_32"] if k in ("sq", "sse") else lim["signed_32_16"]
              for k in ("input", "enc_preact", "enc_relu", "dec_preact", "output", "diff", "sq", "sse")}
    out = {"limits": {"ap_fixed<32,16> (network, diff)": lim["signed_32_16"], "ap_ufixed<48,32> (sq, SSE)": lim["unsigned_48_32"]},
           "note": "float32 forward pass on the full training file and on all evaluation events (bkg + TT + AA); "
                   "flag = max |value| >= limit / 2", "n_train": int(len(X_train)), "n_eval": int(len(X_eval)),
           "models": {}, "flags": []}
    for name, w in weights.items():
        res = {}
        for ds, X in (("train", X_train), ("eval", X_eval)):
            m = max_abs_forward(X, w, batch)
            res[ds] = {k: {"max_abs": v, "fraction_of_limit": v / limits[k]} for k, v in m.items()}
            out["flags"] += [f"{name} {ds} {k}: {v:.6g} >= half of {limits[k]:.6g}" for k, v in m.items() if v >= limits[k] / 2]
        out["models"][name] = res
    return out


def check_e(cfg, base, arrays, fscore_ref):
    """Reference model: float and DP_main through the existing functions == cached Phase 1B/2 values."""
    q = cfg["threshold_percentile"]
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    pcfg = {"design_points_config": cfg["design_points_config"], "ranges": cfg["ranges"], "model": cfg["model"]}
    net, score = point_types(pcfg, "DP_main")
    batch = cfg["batch_size"]
    t0 = time.time()
    fresh, _, _ = network_output(base, "realdata_DP_main", net, arrays, cfg["repro_dir"], batch)  # new hls4ml build
    t_fresh = time.time() - t0
    cached, _, _ = network_output(base, "realdata_DP_main", net, arrays, cfg["precision_study_dp_cache_dir"], batch)
    st = {k: score[k] for k in ("diff_t", "sq_t", "sse_t")}
    fixed, _, _ = run_scores(arrays, fresh, net, st)

    dp_row = next(r for r in csv.DictReader(open(cfg["precision_study_design_points_csv"]))
                  if r["model"] == cfg["model"] and r["name"] == "DP_main")
    thr = float(np.percentile(fscore_ref["bkg"], q))
    row = metrics(fscore_ref, fixed, thr, q)
    metric_diffs = {k: (v, float(dp_row[k])) for k, v in row.items() if k in dp_row and dp_row[k] != ""
                    and float(dp_row[k]) != v}

    idx = dict(np.load(cfg["match_indices"]))
    chunks = np.load(cfg["adaptive_replay_chunks"])
    replay_diffs = []
    fruns, _ = run_menus(rcfg, fscore_ref, idx)
    druns, _ = run_menus(rcfg, fixed, idx, float(fruns["const_own"]["cuts"][0]))
    for variant, runs in (("float", fruns), ("DP_main", druns)):
        for menu in MENUS:
            got = {"cuts": runs[menu]["cuts"], "rates": runs[menu]["rates"],
                   "cum_tt": runs[menu]["cum"]["tt"], "cum_aa": runs[menu]["cum"]["aa"]}
            replay_diffs += [f"{variant}/{menu}/{k}" for k, v in got.items()
                             if not np.array_equal(v, chunks[f"{variant}__{menu}__{k}"])]
    engine = {p: np.fromfile(f"build/root/engine_scores_{p}_t1.bin") for p in ARRAYS}
    matched = {"bkg": fixed["bkg"], "tt": fixed["tt"][idx["tt"]], "aa": fixed["aa"][idx["aa"]]}
    return {
        "network_output_fresh_vs_phase1b_cache_equal": all(np.array_equal(fresh[p], cached[p]) for p in ARRAYS),
        "float_threshold": thr, "float_threshold_equals_design_points_csv": thr == float(dp_row["float_threshold"]),
        "dp_main_metrics_row_mismatches": metric_diffs,
        "phase2_replay_arrays_mismatching": replay_diffs,
        "dp_main_scores_equal_phase3_engine": all(np.array_equal(matched[p], engine[p]) for p in ARRAYS),
        "fresh_hls4ml_build_s": round(t_fresh, 1),
        "all_equal": (not metric_diffs and not replay_diffs and thr == float(dp_row["float_threshold"])
                      and all(np.array_equal(fresh[p], cached[p]) for p in ARRAYS)
                      and all(np.array_equal(matched[p], engine[p]) for p in ARRAYS)),
    }, fixed


def check_f(fscore, fixed, thr):
    """Selected sets at the float cut (Phase 1B rule score > thr), DP_main vs float."""
    out = {"rule": "score > float_cut (Phase 1B, strict); score = SSE/25", "float_cut": thr}
    for p in ARRAYS:
        a, b = fscore[p] > thr, fixed[p] > thr
        inter, union, flips = int((a & b).sum()), int((a | b).sum()), int((a ^ b).sum())
        out[p] = {"n_events": int(len(a)), "n_selected_float": int(a.sum()), "n_selected_dp_main": int(b.sum()),
                  "flips": flips, "lost": int((a & ~b).sum()), "gained": int((~a & b).sum()),
                  "fraction_of_float_selected_changed": flips / int(a.sum()), "jaccard": inter / union}
    return out


def check_g(cfg, fscore, fixed, idx):
    """Training cost from Phase 1A histories, Phase 1B cost, and timed resampling prototypes."""
    t = cfg["timing"]
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    train_s = {name: sum(e["seconds"] for e in json.load(open(p))["history"]) for name, p in cfg["histories"].items()}
    dp = list(csv.DictReader(open(cfg["precision_study_design_points_csv"])))
    rng = np.random.default_rng(0)
    variants = [fscore if i % 2 == 0 else fixed for i in range(t["n_variants"])]  # stand-ins with real sizes
    q = cfg["threshold_percentile"]
    n_bkg = len(fscore["bkg"])

    # static: resample bkg, recompute each variant's cut, efficiencies on the original signal events
    t0 = time.time()
    for _ in range(t["reps"]):
        ib = rng.integers(n_bkg, size=n_bkg)
        for v in variants:
            cut = np.percentile(v["bkg"][ib], q)
            _ = [(v[p] > cut).mean() for p in ("tt", "aa")]
    static_s = (time.time() - t0) / t["reps"]

    # PD: within-chunk paired resampling in chunk order (bkg, TT, AA jointly), both Kp rules
    start, chunk = rcfg["start"], rcfg["chunk_size"]
    sig = [{p: v[p][idx[p]] if p != "bkg" else v[p] for p in ARRAYS} for v in variants]
    t0 = time.time()
    for _ in range(t["reps"]):
        ib = np.arange(n_bkg)
        for i in range(0, n_bkg, chunk):
            n = min(chunk, n_bkg - i)
            ib[i: i + n] = i + rng.integers(n, size=n)
        for v in sig:
            b = {p: v[p][ib] for p in ARRAYS}
            cut0 = float(np.percentile(b["bkg"][slice(*rcfg["calib_window"])], q))
            for kp in (rcfg["kp"], rcfg["kp"] * 1.1):
                replay_ad_loop(b["bkg"], cut0, start, chunk, kp, rcfg["target_pct"], rcfg["kd"],
                               {"tt": b["tt"], "aa": b["aa"]})
    pd_s = (time.time() - t0) / t["reps"]

    per_model_resampling_h = t["B"] * (static_s + pd_s) / 3600
    total_resampling_h = per_model_resampling_h * t["n_models"]
    network_s = float(np.mean([float(r["total_s"]) for r in dp if r["model"] == "realdata"]))
    out = {
        "training_seconds_per_model_phase1a": train_s,
        "phase1b_seconds_per_network_variant": network_s,
        "network_variants_per_model": 4,
        "timed_one_static_resample_all_variants_s": static_s,
        "timed_one_pd_resample_all_variants_both_rules_s": pd_s,
        "B": t["B"], "n_models": t["n_models"], "n_variants": t["n_variants"],
        "resampling_hours_per_model": per_model_resampling_h, "resampling_hours_total": total_resampling_h,
        "training_hours_new_models_estimate": 5 * float(np.mean(list(train_s.values()))) / 3600,
        "phase1b_hours_all_models_estimate": t["n_models"] * 4 * network_s / 3600,
    }
    out["within_budget"] = total_resampling_h <= t["budget_hours"]
    if not out["within_budget"]:
        out["proposal"] = ("reduce B so total resampling fits the budget; B >= 400 keeps the 5th/95th percentile "
                           "of a 90% CI on about 20 resamples per tail")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    base = yaml.safe_load(open(cfg["base_config"]))
    q = cfg["threshold_percentile"]

    res = {"a_ranges_profile_data": check_a(cfg), "b_seed_differences": check_b(cfg)}
    arrays, _, _ = load_events(base, cfg["model"])
    weights = {n: load_weights(p) for n, p in cfg["models"].items()}
    fscores = {n: {p: score_numpy(arrays[p], w) for p in ARRAYS} for n, w in weights.items()}
    print("scores ready", flush=True)
    res["c_pd_units_and_per_model_scales"] = check_c(cfg, fscores)
    print("c done", flush=True)
    res["d_wide_range"] = check_d(cfg, weights, arrays, cfg["batch_size"])
    print("d done; flags:", res["d_wide_range"]["flags"], flush=True)
    res["e_reference_reproduction"], fixed = check_e(cfg, base, arrays, fscores["ref"])
    print("e done:", res["e_reference_reproduction"]["all_equal"], flush=True)
    thr = float(np.percentile(fscores["ref"]["bkg"], q))
    res["f_selected_set_overlap"] = check_f(fscores["ref"], fixed, thr)
    print("f done", flush=True)
    res["g_cost"] = check_g(cfg, fscores["ref"], fixed, dict(np.load(cfg["match_indices"])))
    print("g done", flush=True)
    out = Path(cfg["out"])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, indent=1))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
