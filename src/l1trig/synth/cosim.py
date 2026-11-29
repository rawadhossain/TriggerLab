"""Phase 5B RTL co-simulation: pick the input vectors and expected SSEs, then summarise the results.

  python -m l1trig.synth.cosim configs/hardware_flow.yaml prepare   # vectors + g++ C-sim expected SSE
  (Ubuntu-24.04) bash /mnt/f/triggerlab_hls/scripts/cosim.sh <run> ...
  python -m l1trig.synth.cosim configs/hardware_flow.yaml summary   # results/hardware_flow/cosim_summary.json
"""

import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.model import load_weights, score_numpy
from l1trig.hls.sweep import load_events
from l1trig.synth.csim import build_tb
from l1trig.synth.project import run_name
from l1trig.synth.report import summarise

ARRAYS = ("bkg", "tt", "aa")


def select_vectors(cfg, base):
    """500 highest-scoring bkg events, 500 saturated-jet events (all bkg ones, rest TT/AA), 1,000 random."""
    c = cfg["cosim"]
    rng = np.random.default_rng(c["seed"])
    arrays, _, n_sat = load_events(base, cfg["model"])
    dcfg = yaml.safe_load(open(cfg["design_points_config"]))
    fbkg = score_numpy(arrays["bkg"], load_weights(dcfg["models"][cfg["model"]]["weights"]))
    chosen = [("bkg", int(i), "top_bkg_score") for i in np.argsort(fbkg)[::-1][: c["n_top_bkg"]]]
    sat_bkg = [("bkg", int(i), "saturated_jet") for i in np.flatnonzero(n_sat["bkg"] > 0)]
    rest = c["n_saturated"] - len(sat_bkg)
    sat = sat_bkg
    for p, k in (("tt", rest - rest // 2), ("aa", rest // 2)):
        idx = rng.choice(np.flatnonzero(n_sat[p] > 0), size=k, replace=False)
        sat += [(p, int(i), "saturated_jet") for i in np.sort(idx)]
    taken = {(p, i) for p, i, _ in chosen + sat}
    offsets = np.cumsum([0] + [len(arrays[p]) for p in ARRAYS])
    rand = []
    while len(rand) < c["n_random"]:
        g = int(rng.integers(offsets[-1]))
        k = int(np.searchsorted(offsets, g, side="right") - 1)
        key = (ARRAYS[k], g - int(offsets[k]))
        if key not in taken:
            taken.add(key)
            rand.append((*key, "random"))
    sel = chosen + sat + rand
    x = np.stack([arrays[p][i] for p, i, _ in sel]).astype(np.float32)
    return sel, x, n_sat


def prepare(cfg, base):
    c = cfg["cosim"]
    work = Path(c["build_dir"])
    work.mkdir(parents=True, exist_ok=True)
    sel, x, n_sat = select_vectors(cfg, base)
    x.tofile(work / "cosim_vectors.f32")
    manifest = [{"array": p, "row": i, "reason": r, "n_saturated": int(n_sat[p][i])} for p, i, r in sel]
    (work / "cosim_vectors.json").write_text(json.dumps(manifest))
    print(f"{len(sel)} vectors: " + ", ".join(f"{r} {sum(m['reason'] == r for m in manifest)}"
                                              for r in ("top_bkg_score", "saturated_jet", "random")))
    for r in c["runs"]:
        name = run_name(r["point"], r["clock"], r.get("tree", False))
        out = work / name
        out.mkdir(exist_ok=True)
        build_tb(Path(cfg["shared_dir"]) / name, out / "trigger_tb")
        subprocess.run([str(out / "trigger_tb"), str(work / "cosim_vectors.f32"), str(out / "cosim_expected.f64")],
                       check=True, capture_output=True)
        shared = Path(cfg["shared_dir"]) / name / "cosim"
        shared.mkdir(parents=True, exist_ok=True)
        shutil.copy(work / "cosim_vectors.f32", shared)
        shutil.copy(out / "cosim_expected.f64", shared)
        print(f"{name}: expected SSE from g++ C-sim written", flush=True)


def parse_cosim_rpt(path):
    """Verilog row of Vitis HLS <top>_cosim.rpt: status, latency min/avg/max, II min/avg/max."""
    for line in Path(path).read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if cells and cells[0] == "Verilog":
            keys = ["rtl", "status", "latency_min", "latency_avg", "latency_max", "ii_min", "ii_avg", "ii_max",
                    "total_execute_time"]
            return dict(zip(keys, cells))
    return None


def summary(cfg):
    c = cfg["cosim"]
    work = Path(c["build_dir"])
    manifest = json.loads((work / "cosim_vectors.json").read_text())
    out = {"vectors": len(manifest), "selection": {r: sum(m["reason"] == r for m in manifest)
                                                   for r in ("top_bkg_score", "saturated_jet", "random")},
           "seed": c["seed"], "runs": {}}
    for r in c["runs"]:
        name = run_name(r["point"], r["clock"], r.get("tree", False))
        d = Path(cfg["shared_dir"]) / name / "cosim"
        expected = np.fromfile(d / "cosim_expected.f64")
        got = np.fromfile(d / "cosim_got.f64") if (d / "cosim_got.f64").exists() else np.array([])
        log = (d / "cosim_run.log").read_text()
        tb_lines = re.findall(r"COSIM_TB vectors \d+ mismatches \d+", log)
        rpt = next(iter(d.glob("*cosim.rpt")), None)
        # cosim_prj re-runs csynth with the same files and settings: it must give the run's design
        same = None
        if (d / "cosim_csynth.xml").exists():
            a, b = summarise(d / "cosim_csynth.xml"), summarise(Path(cfg["shared_dir"]) / name / "reports" / "csynth.xml")
            same = all(a[k] == b[k] for k in ("latency_cycles", "interval_cycles", "estimated_clock_ns", "resources"))
        res = {"run": json.loads((d / "run.json").read_text()), "cosim_csynth_same_as_run": same,
               "rtl_vs_csim_mismatches": int((got != expected).sum()) if len(got) == len(expected) else None,
               "rtl_values": int(len(got)), "testbench": tb_lines, "cosim_report": parse_cosim_rpt(rpt) if rpt else None}
        out["runs"][name] = res
        print(name, json.dumps(res))
    path = Path(cfg["results_dir"]) / "cosim_summary.json"
    path.write_text(json.dumps(out, indent=1))
    print(f"wrote {path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("step", choices=["prepare", "summary"])
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    if args.step == "prepare":
        prepare(cfg, yaml.safe_load(open(cfg["base_config"])))
    else:
        summary(cfg)


if __name__ == "__main__":
    main()
