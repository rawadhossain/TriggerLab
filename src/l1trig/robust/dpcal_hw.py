"""DP_cal hardware for the reference model only (D31) next to the Phase 5 DP_main tree 5 ns run.

Reads the Phase 5-style summaries written by the l1trig.synth flow with configs/phase7_dpcal_hw.yaml
(build/phase7/dpcal_hw) and results/phase5; writes results/phase7/dpcal_hw.csv.
Run: python -m l1trig.robust.dpcal_hw configs/phase7_dpcal_hw.yaml
"""

import argparse
import csv
import json
from pathlib import Path

import yaml


def row(summary_dir, name):
    d = Path(summary_dir)
    syn = next(r for r in csv.DictReader(open(d / "synth_summary.csv")) if r["run"] == name)
    viv = next(r for r in csv.DictReader(open(d / "vivado_summary.csv")) if r["run"] == name)
    cos = json.load(open(d / "cosim_summary.json"))["runs"][name]
    return {"run": name, "point": syn["point"], "score_stage": syn["score_stage"], "clock_ns": syn["clock_ns"],
            "latency_cycles": syn["latency_cycles"], "latency_ns": syn["latency_ns"], "ii": syn["ii"],
            "synth_LUT": viv["synth_LUT"], "synth_FF": viv["synth_FF"], "synth_DSP": viv["synth_DSP"],
            "route_WNS_ns": viv["route_WNS_ns"], "route_fmax_mhz": viv["route_fmax_mhz"],
            "route_no_errors": viv["route_no_errors"], "csim_mismatches": syn["csim_mismatches"],
            "cosim_vectors": cos["rtl_values"], "cosim_rtl_vs_csim_mismatches": cos["rtl_vs_csim_mismatches"],
            "cosim_latency": cos["cosim_report"]["latency_max"], "cosim_ii": cos["cosim_report"]["ii_max"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    rows = [row(cfg["results_dir"], "p5_DP_cal_ref_tree_5ns"), row("results/phase5", "p5_DP_main_tree_5ns")]
    with open("results/phase7/dpcal_hw.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(r)


if __name__ == "__main__":
    main()
