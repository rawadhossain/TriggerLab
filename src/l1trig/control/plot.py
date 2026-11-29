"""Rate and cumulative-efficiency plots of the adaptive PD replay (reads results/adaptive_replay/replay_chunks.npz).

Run: python -m l1trig.control.plot configs/adaptive_replay.yaml
"""

import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml

from l1trig.control.replay import MENUS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    out_dir = Path(cfg["out_dir"])
    d = np.load(out_dir / "replay_chunks.npz")
    variants = cfg["plot_variants"]
    lo, hi = cfg["rate_band_khz"]

    fig, axes = plt.subplots(1, len(MENUS), figsize=(16, 4.5), sharey=True)
    for ax, menu in zip(axes, MENUS):
        ax.axhspan(lo, hi, color="grey", alpha=0.15, label=f"{lo}-{hi} kHz")
        for v in variants:
            khz = d[f"{v}__{menu}__rates"] * 400
            ax.plot(np.arange(len(khz)), khz, lw=1, label=v)
        ax.set_title(menu)
        ax.set_xlabel("chunk (20k events)")
    axes[0].set_ylabel("background rate [kHz]")
    axes[0].legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(out_dir / "rate_vs_chunk.png", dpi=120)

    fig, axes = plt.subplots(2, 2, figsize=(12, 8), sharex=True)
    for row, p in enumerate(("tt", "aa")):
        for col, menu in enumerate(("const_own", "pd_own")):
            ax = axes[row, col]
            for v in variants:
                ax.plot(d[f"{v}__{menu}__cum_{p}"], lw=1, label=v)
            ax.set_title(f"{p.upper()}, {menu}")
            ax.set_ylabel("cumulative efficiency [%]")
    for ax in axes[1]:
        ax.set_xlabel("chunk (20k events)")
    axes[0, 0].legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(out_dir / "cum_eff.png", dpi=120)
    print(f"wrote {out_dir}/rate_vs_chunk.png, cum_eff.png")


if __name__ == "__main__":
    main()
