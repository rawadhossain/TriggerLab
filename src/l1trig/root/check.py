"""Check the ROOT C++ engine against the Python adaptive replay (exact) and time the Python path (l1trig env).

Run: python -m l1trig.root.check configs/cpp_engine.yaml
"""

import argparse
import copy
import csv
import json
import platform
import sys
import time
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.control.matching import match_indices
from l1trig.control.replay import variant_scores
from l1trig.hls import score
from l1trig.hls.convert import build_hls_model
from l1trig.hls.design_points import NETWORK_KEYS, design_point, run_scores
from l1trig.hls.sweep import load_events, profiled_bits, weight_ranges

ARRAYS = ("bkg", "tt", "aa")
CHUNK_KEYS = {"cut": "cuts", "rate_pct": "rates", "cum_tt": "cum_tt", "cum_aa": "cum_aa"}


def first_mismatches(a, b, n=5):
    bad = np.flatnonzero(a != b)
    return int(len(bad)), [{"index": int(i), "engine": float(a[i]), "python": float(b[i])} for i in bad[:n]]


def engine_chunks(path):
    out = {}
    for r in csv.DictReader(open(path)):
        for col in CHUNK_KEYS:
            out.setdefault(r["menu"], {}).setdefault(col, []).append(float(r[col]))
    return {m: {k: np.array(v) for k, v in cols.items()} for m, cols in out.items()}


def python_timing(rcfg, arrays, idx, out_dir, batch):
    """hls4ml predict (compile excluded) + ctypes score stage on the same 3 x n inputs as the engine."""
    base = yaml.safe_load(open(rcfg["base_config"]))
    scfg = yaml.safe_load(open(rcfg["sweep_config"]))
    dcfg = yaml.safe_load(open(rcfg["design_points_config"]))
    bits = {k: v + dcfg["guard_bits"] if k in NETWORK_KEYS else v
            for k, v in profiled_bits(rcfg["ranges"], weight_ranges(rcfg["weights"]), "realdata").items()}
    net, st = design_point(scfg["wide"], bits, dcfg["points"]["DP_main"], dcfg["score_stage"])
    hcfg = copy.deepcopy(base)
    hcfg.update(precision=net, output_dir=str(out_dir), project_name="ae_realdata")
    _, model = build_hls_model(hcfg)
    inputs = {"bkg": arrays["bkg"], "tt": arrays["tt"][idx["tt"]], "aa": arrays["aa"][idx["aa"]]}
    t0 = time.time()
    xhat = {}
    for p, X in inputs.items():
        xhat[p] = np.concatenate([model.predict(X[i : i + batch].astype(np.float64)) for i in range(0, len(X), batch)])
    t_pred = time.time() - t0
    fixed, _, t_score = run_scores(inputs, xhat, net, st)
    n = len(inputs["bkg"])
    return {"entries": n, "predict_s": t_pred, "score_s": t_score, "total_s": t_pred + t_score,
            "entries_per_s": n / (t_pred + t_score), "inferences_per_s": 3 * n / (t_pred + t_score)}, fixed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    res_dir, eng_dir = Path(cfg["results_dir"]), Path(cfg["engine_out_dir"])
    res_dir.mkdir(parents=True, exist_ok=True)

    base = yaml.safe_load(open(rcfg["base_config"]))
    arrays, _, _ = load_events(base, "realdata")
    with h5py.File(rcfg["trigger_food"], "r") as f:
        data_npvs = f["bkg_Npv"][:]
    np.random.seed(rcfg["match_seed"])
    idx = {p: match_indices(data_npvs, arrays[p][:, 24]) for p in ("tt", "aa")}
    saved = np.load(cfg["indices_file"])
    indices_equal = all(np.array_equal(idx[p], saved[p]) for p in ("tt", "aa"))

    dp = variant_scores(dict(rcfg, variants=["DP_main"]), arrays)["DP_main"]
    py = {"bkg": dp["bkg"], "tt": dp["tt"][idx["tt"]], "aa": dp["aa"][idx["aa"]]}
    chunks = np.load(cfg["replay_chunks"])

    summary = {"indices_equal_to_conversion": indices_equal, "engine_runs": {}}
    ok = indices_equal
    for t in cfg["engine_threads"]:
        run = {"scores": {}, "chunks": {}}
        for p in ARRAYS:
            eng = np.fromfile(eng_dir / f"engine_scores_{p}_t{t}.bin", dtype="<f8")
            n_bad, first = first_mismatches(eng, py[p]) if len(eng) == len(py[p]) else (-1, ["length differs"])
            run["scores"][p] = {"n": int(len(eng)), "mismatches": n_bad, "first": first}
            ok &= n_bad == 0
        ec = engine_chunks(eng_dir / f"engine_chunks_t{t}.csv")
        for menu in cfg["menus"]:
            for col, key in CHUNK_KEYS.items():
                ref = chunks[f"DP_main__{menu}__{key}"]
                got = ec[menu][col]
                n_bad, first = first_mismatches(got, ref) if len(got) == len(ref) else (-1, ["length differs"])
                run["chunks"][f"{menu}/{key}"] = {"n": int(len(ref)), "mismatches": n_bad, "first": first}
                ok &= n_bad == 0
        summary["engine_runs"][f"threads_arg_{t}"] = run
        bad = {k: v["mismatches"] for k, v in {**run["scores"], **run["chunks"]}.items() if v["mismatches"]}
        print(f"engine threads arg {t}: score mismatches "
              f"{ {p: run['scores'][p]['mismatches'] for p in ARRAYS} }, chunk mismatches {bad or 0}", flush=True)
    summary["all_exact"] = bool(ok)
    (res_dir / "check_summary.json").write_text(json.dumps(summary, indent=1))
    print(f"indices equal to conversion: {indices_equal}; all exact: {ok}", flush=True)
    if not ok:
        print("mismatch: see results/cpp_engine/check_summary.json")
        sys.exit(1)

    py_t, fixed = python_timing(rcfg, arrays, idx, cfg["py_timing_dir"], rcfg["batch_size"])
    assert all(np.array_equal(fixed[p], py[p]) for p in ARRAYS)  # same scores on the timing run
    cpu = next(line.split(":", 1)[1].strip() for line in open("/proc/cpuinfo") if line.startswith("model name"))
    engine = {f"threads_arg_{t}": json.load(open(eng_dir / f"engine_timing_t{t}.json")) for t in cfg["engine_threads"]}
    throughput = {"note": "this laptop only; entry = bkg + matched TT + matched AA event, 3 network+score evaluations",
                  "cpu": cpu, "logical_cpus": __import__("os").cpu_count(), "platform": platform.platform(),
                  "cpp_engine": engine, "python_hls4ml_predict_plus_ctypes_score": py_t}
    (res_dir / "throughput.json").write_text(json.dumps(throughput, indent=1))
    print(json.dumps(throughput, indent=1))


if __name__ == "__main__":
    main()
