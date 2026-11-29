"""Phase 5A C-simulation equality checks (before any synthesis).

3a: hls4ml Vitis-backend network output == Phase 1B Vivado-backend output (DP_main), all events.
3b: trigger_top SSE (g++ C-sim of the HLS sources) == Phase 4 fixed.h CPU emulation, and
    == Phase 1B Python score (cached network + ctypes score stage), all events; tree runs (D25)
    also == the sequential trigger_top of the same point.
Run: python -m l1trig.synth.csim configs/hardware_flow.yaml
"""

import argparse
import copy
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import yaml

from l1trig.hls.convert import build_hls_model
from l1trig.hls.design_points import run_scores
from l1trig.hls.sweep import load_events, network_output
from l1trig.synth.project import HERE, point_types, run_name

ARRAYS = ("bkg", "tt", "aa")


def compare(got, ref, lead_pt, n_sat, n=5):
    bad = np.flatnonzero(got != ref)
    return {"n": int(len(got)), "mismatches": int(len(bad)),
            "first": [{"row": int(i), "got": float(got[i]), "ref": float(ref[i]), "lead_pt": float(lead_pt[i]),
                       "n_saturated": int(n_sat[i])} for i in bad[:n]]}


def check_network(cfg, base, arrays, lead_pt, n_sat):
    """3a: compile the Vitis-backend network (g++) and compare with the Phase 1B cache, exactly."""
    c = cfg["csim"]
    point = c["network_check_point"]
    net, _ = point_types(cfg, point)
    dcfg = yaml.safe_load(open(cfg["design_points_config"]))
    hcfg = copy.deepcopy(base)
    hcfg.update(weights=dcfg["models"][cfg["model"]]["weights"], precision=net, backend=cfg["backend"],
                part=cfg["part"], clock_period=5, project_name=cfg["project_name"],
                output_dir=str(Path(c["build_dir"]) / f"vitis_network_{point}"))
    _, model = build_hls_model(hcfg)
    vivado, _, _ = network_output(base, f"realdata_{point}", net, arrays,
                                  Path(c["precision_study_cache_dirs"]["design_points"]), c["batch_size"])
    out = {}
    for p in ARRAYS:
        X = arrays[p]
        vitis = np.concatenate([model.predict(X[i: i + c["batch_size"]].astype(np.float64))
                                for i in range(0, len(X), c["batch_size"])])
        rows = np.flatnonzero((vitis != vivado[p]).any(axis=1))
        out[p] = {"n": int(len(X)), "mismatching_events": int(len(rows)),
                  "first": [{"row": int(i), "lead_pt": float(lead_pt[p][i])} for i in rows[:5]]}
    return out


def build_tb(project, exe):
    fw = project / "firmware"
    cmd = ["g++", "-O2", "-std=c++17", f"-I{fw}", f"-I{fw / 'ap_types'}", f'-DWEIGHTS_DIR="{fw / "weights"}"',
           str(fw / "ae_realdata.cpp"), str(fw / "trigger_top.cpp"), str(HERE / "trigger_tb.cpp"), "-o", str(exe)]
    subprocess.run(cmd, check=True)


def python_reference(cfg, base, point, arrays):
    """Phase 1B: cached hls4ml (Vivado backend) network output + ctypes score stage, SSE / 25."""
    c = cfg["csim"]
    if point in cfg.get("variant_points", {}):  # Phase 7: the saved DP_cal scores of that model
        v = cfg["variant_points"][point]
        saved = np.load(Path(v["scores_dir"]) / f"{v['model']}.npz")
        return {p: saved[f"{v.get('scores_variant', v['variant'])}__{p}"] for p in ARRAYS}
    net, score = point_types(cfg, point)
    if point in yaml.safe_load(open(cfg["design_points_config"]))["points"]:
        xhat, _, _ = network_output(base, f"realdata_{point}", net, arrays,
                                    Path(c["precision_study_cache_dirs"]["design_points"]), c["batch_size"])
    else:  # wide and SSE_wrap14 use the sweep's wide network
        xhat, _, _ = network_output(base, "wide", net, arrays, Path(c["precision_study_cache_dirs"]["sweep"]),
                                    c["batch_size"])
    st = {k: score[k] for k in ("diff_t", "sq_t", "sse_t")}
    fixed, _, _ = run_scores(arrays, xhat, net, st)
    return fixed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    c = cfg["csim"]
    work = Path(c["build_dir"])
    (work / "inputs").mkdir(parents=True, exist_ok=True)
    base = yaml.safe_load(open(cfg["base_config"]))

    arrays, lead_pt, n_sat = load_events(base, cfg["model"])
    for p in ARRAYS:
        arrays[p].astype(np.float32).tofile(work / "inputs" / f"inputs_{p}.f32")
    coverage = {p: {"events": int(len(arrays[p])), "with_saturated_jet": int((n_sat[p] > 0).sum())} for p in ARRAYS}
    print("events:", coverage, flush=True)

    summary = {"events": coverage, "network_vitis_vs_vivado": check_network(cfg, base, arrays, lead_pt, n_sat)}
    print("3a network:", {p: v["mismatching_events"] for p, v in summary["network_vitis_vs_vivado"].items()}, flush=True)

    summary["trigger_top"] = {}
    for r in cfg["runs"] + cfg["csim_only"]:
        tree = r.get("tree", False)
        name = run_name(r["point"], r["clock"], tree)
        out = work / name
        out.mkdir(parents=True, exist_ok=True)
        build_tb(Path(cfg["shared_dir"]) / name, out / "trigger_tb")
        sse25 = {}
        for p in ARRAYS:
            subprocess.run([str(out / "trigger_tb"), str(work / "inputs" / f"inputs_{p}.f32"), str(out / f"sse_{p}.f64")],
                           check=True, capture_output=True)
            # compare SSE / 25 as the references store it; SSE is on a 2^-F grid (F <= 16), so /25 is injective
            sse25[p] = np.fromfile(out / f"sse_{p}.f64") / 25
        res = {"vs_python_phase1b": {}}
        ref = python_reference(cfg, base, r["point"], arrays)
        for p in ARRAYS:
            res["vs_python_phase1b"][p] = compare(sse25[p], ref[p], lead_pt[p], n_sat[p])
        if tree:  # D25: the tree score stage must equal the sequential trigger_top on every event
            seq = work / run_name(r["point"], r["clock"])
            res["vs_sequential_trigger_top"] = {p: compare(sse25[p], np.fromfile(seq / f"sse_{p}.f64") / 25,
                                                           lead_pt[p], n_sat[p]) for p in ARRAYS}
        if r["point"] in c["fixed_h_points"]:
            fdir = work / "fixed_h"
            fdir.mkdir(exist_ok=True)
            subprocess.run([c["fixed_h_exe"], r["point"], str(work / "inputs"), str(fdir)], check=True,
                           capture_output=True)
            res["vs_fixed_h"] = {p: compare(sse25[p], np.fromfile(fdir / f"scores_{r['point']}_{p}_cpu.bin"),
                                            lead_pt[p], n_sat[p]) for p in ARRAYS}
        summary["trigger_top"][name] = res
        counts = {k: {p: v[p]["mismatches"] for p in ARRAYS} for k, v in res.items()}
        print(f"3b {name}: {counts}", flush=True)

    res_dir = Path(cfg["results_dir"])
    res_dir.mkdir(parents=True, exist_ok=True)
    (res_dir / "csim_summary.json").write_text(json.dumps(summary, indent=1))
    bad = sum(v["mismatching_events"] for v in summary["network_vitis_vs_vivado"].values())
    bad += sum(v[p]["mismatches"] for r in summary["trigger_top"].values() for v in r.values() for p in ARRAYS)
    print(f"total mismatches: {bad}; wrote {res_dir / 'csim_summary.json'}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
