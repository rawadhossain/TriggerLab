"""Per Phase 5 run: LUT (HLS estimate vs Vivado post-synthesis) and latency (HLS estimate vs RTL
co-simulation), each point's sequential and tree runs side by side.

Run: python -m l1trig.synth.plot configs/hardware_flow.yaml
"""

import argparse
import csv
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    res = Path(cfg["results_dir"])
    hls = {r["run"]: r for r in csv.DictReader(open(res / "synth_summary.csv"))}
    viv = {r["run"]: r for r in csv.DictReader(open(res / "vivado_summary.csv"))}
    # order: each point/clock with its sequential run next to its tree run
    runs = sorted(hls, key=lambda n: (hls[n]["point"], float(hls[n]["clock_ns"]), hls[n]["score_stage"]))
    labels = [f"{hls[n]['point']}\n{hls[n]['clock_ns']} ns\n{hls[n]['score_stage']}" for n in runs]
    x = np.arange(len(runs))
    w = 0.38

    lut_hls = [float(hls[n]["LUT"]) for n in runs]
    lut_viv = [float(viv[n]["synth_LUT"]) for n in runs]
    # latency in ns = cycles x target clock; Vivado does not change the cycle count, so the second
    # bar is the latency RTL co-simulation measured (only where a cosim was run)
    cosim = json.load(open(res / "cosim_summary.json"))["runs"]
    lat_hls = [float(hls[n]["latency_ns"]) for n in runs]
    lat_cos = [int(cosim[n]["cosim_report"]["latency_max"]) * float(hls[n]["clock_ns"]) if n in cosim else np.nan
               for n in runs]

    fig, axes = plt.subplots(2, 1, figsize=(14, 8), sharex=True)
    axes[0].bar(x - w / 2, lut_hls, w, label="HLS estimate (C synthesis)")
    axes[0].bar(x + w / 2, lut_viv, w, label="Vivado post-synthesis (OOC)")
    axes[0].set_ylabel("LUT")
    axes[0].legend(fontsize=8)
    axes[1].bar(x - w / 2, lat_hls, w, label="HLS estimate")
    axes[1].bar(x + w / 2, lat_cos, w, color="tab:green", label="RTL co-simulation (measured)")
    for xi, v in zip(x, lat_cos):
        if np.isnan(v):
            axes[1].text(xi + w / 2, 2, "no cosim", rotation=90, ha="center", va="bottom", fontsize=7)
    axes[1].set_ylabel("latency [ns] (cycles x clock)")
    axes[1].legend(fontsize=8)
    axes[1].set_xticks(x, labels, fontsize=7)
    fig.suptitle("Phase 5 trigger_top on xcku5p-ffvb676-2-e: estimates from synthesis, not hardware")
    fig.tight_layout()
    fig.savefig(res / "resources_latency.png", dpi=120)
    print(f"wrote {res / 'resources_latency.png'}")


if __name__ == "__main__":
    main()
