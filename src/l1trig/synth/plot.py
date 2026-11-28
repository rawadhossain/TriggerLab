"""LUT and latency per Phase 5 run: HLS estimate vs Vivado post-synthesis, sequential vs tree side by side.

Run: python -m l1trig.synth.plot configs/phase5_synth.yaml
"""

import argparse
import csv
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
    # latency in ns: cycles x clock; post-synth uses the slower of the target and the achieved period
    lat_hls = [float(hls[n]["latency_ns"]) for n in runs]
    lat_viv = [int(hls[n]["latency_cycles"]) * max(float(hls[n]["clock_ns"]),
                                                  float(hls[n]["clock_ns"]) - float(viv[n]["synth_WNS_ns"]))
               for n in runs]

    fig, axes = plt.subplots(2, 1, figsize=(14, 8), sharex=True)
    for ax, a, b, ylabel in ((axes[0], lut_hls, lut_viv, "LUT"), (axes[1], lat_hls, lat_viv, "latency [ns]")):
        ax.bar(x - w / 2, a, w, label="HLS estimate (C synthesis)")
        ax.bar(x + w / 2, b, w, label="Vivado post-synthesis (OOC)")
        ax.set_ylabel(ylabel)
        ax.legend(fontsize=8)
    axes[1].set_xticks(x, labels, fontsize=7)
    fig.suptitle("Phase 5 trigger_top on xcku5p-ffvb676-2-e: estimates from synthesis, not hardware")
    fig.tight_layout()
    fig.savefig(res / "resources_latency.png", dpi=120)
    print(f"wrote {res / 'resources_latency.png'}")


if __name__ == "__main__":
    main()
