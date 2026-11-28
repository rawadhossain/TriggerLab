"""Seed spread: training and validation numbers for the reference model and the extra torch seeds.

Run (after training the extra seeds with train.py --torch-seed N):
    python -m l1trig.ae.seeds configs/phase1a_float_ae.yaml --bkg realdata
"""

import argparse
import json
from pathlib import Path

import yaml

from l1trig.ae.validate import compare, metrics


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("--bkg", choices=["mc", "realdata"], required=True)
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    out_dir = Path(cfg["out_dir"])
    q = cfg["validation"]["threshold_percentile"]

    rows = []
    for seed in [cfg["seed"]] + cfg["extra_torch_seeds"][args.bkg]:
        tag = args.bkg if seed == cfg["seed"] else f"{args.bkg}_seed{seed}"
        hist = json.loads((out_dir / f"history_{tag}.json").read_text())
        m = metrics(compare(cfg, args.bkg, out_dir / f"ae_{tag}.npz"), q)
        rows.append({
            "torch_seed": seed,
            "reference": seed == cfg["seed"],
            "best_val_loss": hist["best_val_loss"],
            "epochs_run": hist["epochs_run"],
            "best_epoch": hist["best_epoch"],
            "latent_active_fraction_val": hist["latent_active_fraction_val"],
            "threshold": m["threshold_ours"],
            "tt_pass_pct": m["arrays"]["tt"]["pass_pct_ours"],
            "aa_pass_pct": m["arrays"]["aa"]["pass_pct_ours"],
            "upstream_threshold": m["threshold_theirs"],
            "upstream_tt_pass_pct": m["arrays"]["tt"]["pass_pct_theirs"],
            "upstream_aa_pass_pct": m["arrays"]["aa"]["pass_pct_theirs"],
        })
        r = rows[-1]
        print(f"seed {seed:>9} {'(ref)' if r['reference'] else '     '} val {r['best_val_loss']:.4f}  "
              f"epochs {r['epochs_run']}/{r['best_epoch']}  latent {[round(a, 3) for a in r['latent_active_fraction_val']]}  "
              f"thr {r['threshold']:.4g}  TT {r['tt_pass_pct']:.3f}%  AA {r['aa_pass_pct']:.3f}%", flush=True)

    path = out_dir / f"seed_spread_{args.bkg}.json"
    path.write_text(json.dumps({"bkg": args.bkg, "threshold_percentile": q, "seeds": rows}, indent=1))
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
