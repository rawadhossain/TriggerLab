"""Summarise the HLS C-synthesis report copied back from Ubuntu-24.04 into results/phase5.

Run: python -m l1trig.synth.report configs/phase5_smoke.yaml
"""

import argparse
import json
import xml.etree.ElementTree as ET
from pathlib import Path

import yaml

RESOURCES = ("BRAM_18K", "DSP", "FF", "LUT", "URAM")


def summarise(xml_path):
    """Top-level latency, interval, clock and resource estimates from Vitis HLS csynth.xml."""
    root = ET.parse(xml_path).getroot()
    perf = root.find("PerformanceEstimates")
    lat = perf.find("SummaryOfOverallLatency")
    used = root.find("AreaEstimates/Resources")
    avail = root.find("AreaEstimates/AvailableResources")
    info = root.find("UserAssignments")
    return {
        "part": root.findtext("UserAssignments/Part"),
        "target_clock_ns": float(info.findtext("TargetClockPeriod")),
        "clock_uncertainty_ns": float(info.findtext("ClockUncertainty")),
        "estimated_clock_ns": float(perf.findtext("SummaryOfTimingAnalysis/EstimatedClockPeriod")),
        "latency_cycles": [int(lat.findtext("Best-caseLatency")), int(lat.findtext("Worst-caseLatency"))],
        "latency_ns": [lat.findtext("Best-caseRealTimeLatency"), lat.findtext("Worst-caseRealTimeLatency")],
        "interval_cycles": [int(lat.findtext("Interval-min")), int(lat.findtext("Interval-max"))],
        "resources": {r: {"used": int(used.findtext(r)), "available": int(avail.findtext(r)),
                          "percent": 100 * int(used.findtext(r)) / int(avail.findtext(r))} for r in RESOURCES},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    reports = Path(cfg["output_dir"]) / "reports"
    out = summarise(reports / "csynth.xml")
    out["run"] = json.load(open(reports / "run.json"))
    out["note"] = "C-synthesis estimates only (no Vivado synthesis, no cosim); xcku5p, not a CMS L1 part (D21)"
    res_dir = Path(cfg["results_dir"])
    res_dir.mkdir(parents=True, exist_ok=True)
    (res_dir / "smoke_csynth.json").write_text(json.dumps(out, indent=1))
    (res_dir / "smoke_csynth.rpt").write_text((reports / "csynth.rpt").read_text())
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
