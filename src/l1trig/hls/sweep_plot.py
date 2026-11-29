"""Plot matched-rate efficiency deltas and flips vs fractional bits (axes A, B, D) from sweep.csv.

Run: python -m l1trig.hls.sweep_plot configs/precision_study_sweep.yaml
"""

import argparse
import csv
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml

PANELS = {"A": "A: weights+biases F", "B": "B: inputs+results+accum F", "D": "D: score diff/sq F"}


def seed_band(path):
    """Min..max over all seeds (reference included) of TT/AA pass % minus the reference."""
    seeds = json.load(open(path))["seeds"]
    ref = next(s for s in seeds if s["reference"])
    band = {}
    for p in ("tt", "aa"):
        d = [s[f"{p}_pass_pct"] - ref[f"{p}_pass_pct"] for s in seeds]
        band[p] = (min(d), max(d))
    return band


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    rows = list(csv.DictReader(open("results/precision_study/sweep.csv")))
    band = seed_band(cfg["seed_spread"])

    fig = plt.figure(figsize=(15, 8))
    gs = fig.add_gridspec(2, 3, height_ratios=[2, 1])
    for col, (axis, label) in enumerate(PANELS.items()):
        sel = sorted((r for r in rows if r["axis"] == axis), key=lambda r: float(r["x"]))
        f = [float(r["x"]) for r in sel]
        ax = fig.add_subplot(gs[0, col])
        for p, color in (("tt", "tab:orange"), ("aa", "tab:green")):
            ax.axhspan(*band[p], color=color, alpha=0.15, label=f"{p.upper()} seed spread (vs ref)")
            ax.plot(f, [float(r[f"{p}_delta_pp"]) for r in sel], "o-", color=color, label=f"{p.upper()} matched-rate delta")
        ax.axhline(0, color="grey", lw=0.8)
        ax.set_title(label)
        ax.set_xlabel("fractional bits F")
        ax.set_ylabel("pass % (fixed, matched) - float  [pp]")
        ax.legend(fontsize=7)

        axf = fig.add_subplot(gs[1, col])
        total = [sum(int(r[f"{p}_flips"]) for p in ("bkg", "tt", "aa")) for r in sel]
        axf.plot(f, total, "s-", color="tab:blue")
        axf.set_yscale("symlog", linthresh=1)
        axf.set_xlabel("fractional bits F")
        axf.set_ylabel("flips vs float (all arrays)")
    fig.suptitle("Bit-width sweep, reference real-data AE (seed band is NPV-matched TT/AA; sweep uses unmatched samples)")
    fig.tight_layout()
    fig.savefig("results/precision_study/sweep.png", dpi=120)
    print("wrote results/precision_study/sweep.png")


if __name__ == "__main__":
    main()
