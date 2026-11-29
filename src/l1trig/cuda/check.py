"""Check the integer emulation (GPU and CPU) bit-exact and collect throughput (l1trig env).

DP_main against the ROOT C++ engine; DP_main_TRN and SSE_wrap14 against the Python adaptive replay scores.
Run: python -m l1trig.cuda.check configs/integer_emulation.yaml
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import yaml

from l1trig.control.replay import variant_scores
from l1trig.hls.sweep import load_events

ARRAYS = ("bkg", "tt", "aa")


def compare(got, ref, n=5):
    if len(got) != len(ref):
        return {"n": int(len(got)), "mismatches": -1, "first": ["length differs"]}
    bad = np.flatnonzero(got != ref)
    return {"n": int(len(got)), "mismatches": int(len(bad)),
            "first": [{"index": int(i), "emulation": float(got[i]), "reference": float(ref[i])} for i in bad[:n]]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    out_dir, res_dir = Path(cfg["out_dir"]), Path(cfg["results_dir"])
    res_dir.mkdir(parents=True, exist_ok=True)

    arrays, _, _ = load_events(yaml.safe_load(open(rcfg["base_config"])), "realdata")
    idx = dict(np.load(cfg["indices_file"]))
    # the dumped GPU inputs must match the adaptive replay inputs on the matched indices
    for p in ARRAYS:
        x = np.fromfile(Path(cfg["inputs_dir"]) / f"inputs_{p}.f32", dtype=np.float32).reshape(-1, 25)
        assert np.array_equal(x, arrays[p] if p == "bkg" else arrays[p][idx[p]]), f"dumped inputs differ: {p}"

    refs = {"DP_main": {p: np.fromfile(cfg["engine_scores"].format(array=p)) for p in ARRAYS}}
    others = [v for v in cfg["variants"] if v != "DP_main"]
    py = variant_scores(dict(rcfg, variants=others), arrays)
    for v in others:
        refs[v] = {"bkg": py[v]["bkg"], "tt": py[v]["tt"][idx["tt"]], "aa": py[v]["aa"][idx["aa"]]}
    ref_source = {v: "ROOT C++ engine (hls4ml C-sim firmware)" if v == "DP_main" else "Python adaptive replay variant_scores"
                  for v in cfg["variants"]}

    summary, ok = {}, True
    for v in cfg["variants"]:
        summary[v] = {"reference": ref_source[v]}
        for dev in ("gpu", "cpu"):
            for p in ARRAYS:
                r = compare(np.fromfile(out_dir / f"scores_{v}_{p}_{dev}.bin"), refs[v][p])
                summary[v][f"{dev}_{p}"] = r
                ok &= r["mismatches"] == 0
        print(f"{v:12s} vs {ref_source[v]}: mismatches "
              f"{ {k: r['mismatches'] for k, r in summary[v].items() if k != 'reference'} }", flush=True)
    summary["all_exact"] = bool(ok)
    (res_dir / "check_summary.json").write_text(json.dumps(summary, indent=1))
    if not ok:
        print("mismatch: see results/integer_emulation/check_summary.json")
        sys.exit(1)

    gpu = {v: json.load(open(out_dir / f"timing_{v}_gpu.json")) for v in cfg["variants"]}
    cpu = {v: json.load(open(out_dir / f"timing_{v}_cpu.json")) for v in cfg["variants"]}
    p3 = json.load(open(cfg["cpp_engine_throughput"]))
    throughput = {
        "note": "this laptop only; one evaluation = network + score stage for one event; "
                "3 x 1,662,241 evaluations (bkg, matched TT, matched AA) per pass",
        "gpu": gpu, "cpu_emulation_single_thread": cpu,
        "phase3_cpp_engine_evaluations_per_s": {k: v["inferences_per_s"] for k, v in p3["cpp_engine"].items()},
        "phase3_python_evaluations_per_s": p3["python_hls4ml_predict_plus_ctypes_score"]["inferences_per_s"],
        "cpu": p3["cpu"]}
    (res_dir / "throughput.json").write_text(json.dumps(throughput, indent=1))
    print(f"all exact: {ok}; wrote {res_dir}/check_summary.json, throughput.json")


if __name__ == "__main__":
    main()
