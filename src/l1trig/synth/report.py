"""Summarise the HLS C-synthesis report copied back from Ubuntu-24.04 into results/hardware_flow.

Run: python -m l1trig.synth.report configs/hardware_flow_smoke.yaml   (smoke: smoke_csynth.*)
     python -m l1trig.synth.report configs/hardware_flow.yaml   (Phase 5A/B: synth_summary.csv,
                                                                vivado_summary.csv)
"""

import argparse
import csv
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


def module(xml_path, name):
    """Latency, II and resources of one sub-module (e.g. score_sse) from csynth.xml, or None."""
    for m in ET.parse(xml_path).getroot().iter("Module"):
        if m.findtext("Name") == name:
            lat = m.find("PerformanceEstimates/SummaryOfOverallLatency")
            res = m.find("AreaEstimates/Resources")
            return {"latency_cycles": int(lat.findtext("Worst-caseLatency")),
                    "ii": lat.findtext("PipelineInitiationInterval"),
                    **{r: int(res.findtext(r)) for r in RESOURCES}}
    return None


def to_ns(text):
    """'25.000 ns' or '0.105 us' -> ns."""
    value, unit = text.split()
    return round(float(value) * {"ns": 1, "us": 1e3, "ms": 1e6}[unit], 3)


def summary_csv(cfg):
    """One row per synthesised (point, clock) -> results/hardware_flow/synth_summary.csv."""
    from l1trig.synth.project import run_name

    csim = json.load(open(Path(cfg["results_dir"]) / "csim_summary.json"))["trigger_top"]
    rows = []
    for r in cfg["runs"]:
        tree = r.get("tree", False)
        name = run_name(r["point"], r["clock"], tree)
        reports = Path(cfg["shared_dir"]) / name / "reports"
        top = summarise(reports / "csynth.xml")
        score = module(reports / "csynth.xml", "score_sse_tree" if tree else "score_sse")
        netw = module(reports / "csynth.xml", cfg["project_name"])
        mism = sum(v[p]["mismatches"] for v in csim[name].values() for p in ("bkg", "tt", "aa"))
        row = {"run": name, "point": r["point"], "score_stage": "tree" if tree else "sequential", "clock_ns": r["clock"],
               "latency_cycles": top["latency_cycles"][1],
               "latency_ns": to_ns(top["latency_ns"][1]), "ii": top["interval_cycles"][1],
               "estimated_clock_ns": top["estimated_clock_ns"],
               # HLS slack: target - uncertainty - estimated (matches the report's Slack column)
               "slack_ns": round(top["target_clock_ns"] - top["clock_uncertainty_ns"] - top["estimated_clock_ns"], 3),
               **{r_: top["resources"][r_]["used"] for r_ in ("DSP", "LUT", "FF", "BRAM_18K")},
               "network_latency_cycles": netw["latency_cycles"] if netw else "",
               **{f"network_{r_}": netw[r_] if netw else "" for r_ in ("DSP", "LUT", "FF")},
               "score_latency_cycles": score["latency_cycles"] if score else "",
               **{f"score_{r_}": score[r_] if score else "" for r_ in ("DSP", "LUT", "FF")},
               "csim_mismatches": mism, "csynth_wall_s": json.load(open(reports / "run.json"))["wall_s"]}
        rows.append(row)
        print(row)
    path = Path(cfg["results_dir"]) / "synth_summary.csv"
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {path}")


def util(rpt):
    """LUT, FF, DSP, BRAM tiles from a Vivado report_utilization file (first matching row of each)."""
    out = {}
    rows = {"LUT": "CLB LUTs", "FF": "CLB Registers", "DSP": "DSPs", "BRAM_tile": "Block RAM Tile"}
    for line in Path(rpt).read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        for key, label in rows.items():
            if key not in out and len(cells) > 1 and cells[0].rstrip("*").strip() == label:
                out[key] = int(float(cells[1]))
    return out


def timing(rpt):
    """WNS and TNS (ns) from the Design Timing Summary of report_timing_summary."""
    lines = Path(rpt).read_text().splitlines()
    i = next(k for k, line in enumerate(lines) if line.strip().startswith("WNS(ns)"))
    values = lines[i + 2].split()
    return {"WNS": float(values[0]), "TNS": float(values[1])}


def hier_util(rpt):
    """Per-instance LUT/FF/DSP from report_utilization -hierarchical: top, network (ae_realdata), score stage."""
    lines = [l for l in Path(rpt).read_text().splitlines() if l.startswith("|")]
    start = next(i for i, l in enumerate(lines) if l.strip("| ").startswith("Instance"))
    header = [c.strip() for c in lines[start].strip("|").split("|")]
    lines = lines[start:]
    col = {k: header.index(k) for k in ("Total LUTs", "FFs", "DSP Blocks")}
    out = {}
    for line in lines[1:]:
        cells = [c.strip() for c in line.strip("|").split("|")]
        inst = cells[0]
        part = ("top" if inst == "trigger_top" else "network" if inst.startswith("grp_ae_realdata")
                else "score" if inst.startswith("grp_score_sse") else None)
        if part and part not in out:
            out[part] = {"instance": inst, **{k: int(cells[i]) for k, i in col.items()}}
    return out


def vivado_hier_csv(cfg):
    """Network vs score-stage post-synthesis utilisation for runs with a vivado_hier/ report."""
    from l1trig.synth.project import run_name

    rows = []
    for r in cfg["runs"]:
        name = run_name(r["point"], r["clock"], r.get("tree", False))
        rpt = Path(cfg["shared_dir"]) / name / "vivado_hier" / "post_synth_util_hier.rpt"
        if not rpt.exists():
            continue
        for part, v in hier_util(rpt).items():
            rows.append({"run": name, "part": part, "instance": v["instance"], "LUT": v["Total LUTs"], "FF": v["FFs"],
                         "DSP": v["DSP Blocks"]})
    path = Path(cfg["results_dir"]) / "vivado_hierarchy.csv"
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    for row in rows:
        print(row)
    print(f"wrote {path}")


def vivado_csv(cfg):
    """Post-synthesis (and post-route where run) numbers -> results/hardware_flow/vivado_summary.csv."""
    from l1trig.synth.project import run_name

    rows = []
    for r in cfg["runs"]:
        tree = r.get("tree", False)
        name = run_name(r["point"], r["clock"], tree)
        d = Path(cfg["shared_dir"]) / name / "vivado"
        run = json.load(open(d / "run.json"))
        row = {"run": name, "point": r["point"], "score_stage": "tree" if tree else "sequential", "clock_ns": r["clock"],
               "vivado_exit": run["exit_code"], "vivado_wall_s": run["wall_s"]}
        su, st = util(d / "post_synth_util.rpt"), timing(d / "post_synth_timing.rpt")
        row.update({f"synth_{k}": v for k, v in su.items()})
        row.update({"synth_WNS_ns": st["WNS"], "synth_TNS_ns": st["TNS"]})
        if (d / "post_route_timing.rpt").exists():
            ru, rt = util(d / "post_route_util.rpt"), timing(d / "post_route_timing.rpt")
            routed = "routing errors.......... :           0" in (d / "post_route_status.rpt").read_text()
            row.update({f"route_{k}": v for k, v in ru.items()})
            row.update({"route_WNS_ns": rt["WNS"], "route_TNS_ns": rt["TNS"], "route_no_errors": routed,
                        "route_fmax_mhz": round(1000 / (r["clock"] - rt["WNS"]), 1)})
        rows.append(row)
        print(row)
    keys = list(dict.fromkeys(k for row in rows for k in row))
    path = Path(cfg["results_dir"]) / "vivado_summary.csv"
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=keys)
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    if "runs" in cfg:
        summary_csv(cfg)
        if "vivado" in cfg:
            vivado_csv(cfg)
            vivado_hier_csv(cfg)
        return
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
