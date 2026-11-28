"""Train the float AE on one background type, following upstream experiment_testae.py.

Run: python -m l1trig.ae.train configs/phase1a_float_ae.yaml --bkg realdata
"""

import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch
import yaml

from l1trig.ae.inputs import read_data, read_mc, split_indices, to_X
from l1trig.ae.model import AE, export_weights


def mse(model, X, batch=65536):
    with torch.no_grad():
        total = 0.0
        for i in range(0, len(X), batch):
            xb = X[i : i + batch]
            total += torch.sum(torch.mean((model(xb) - xb) ** 2, dim=1)).item()
    return total / len(X)


def train(cfg, bkg, torch_seed=None):
    """torch_seed only changes init and batch shuffling; the data split always uses cfg['seed']."""
    reference = torch_seed is None or torch_seed == cfg["seed"]
    torch_seed = cfg["seed"] if torch_seed is None else torch_seed
    tag = bkg if reference else f"{bkg}_seed{torch_seed}"
    torch.manual_seed(torch_seed)
    torch.set_num_threads(cfg["torch_threads"])
    out_dir = Path(cfg["out_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    reader = read_mc if bkg == "mc" else read_data
    jets, _, npv = reader(cfg["train_files"][bkg])
    X = to_X(jets, npv)
    tr, te = split_indices(len(X), cfg["seed"], cfg["split_random_state"], cfg["test_size"])
    X_tr, X_te = torch.from_numpy(X[tr]), torch.from_numpy(X[te])
    print(f"{bkg}: {len(X)} events, train {len(X_tr)}, validation {len(X_te)}", flush=True)

    model = AE(latent=cfg["latent_dim"])
    opt = torch.optim.Adamax(model.parameters(), lr=cfg["lr"], betas=(0.9, 0.999), eps=cfg["eps"])
    gen = torch.Generator().manual_seed(torch_seed)
    bs = cfg["batch_size"]
    weights_path = out_dir / f"ae_{tag}.npz"

    # Keras EarlyStopping(monitor=val_loss, patience, restore_best_weights=True), min_delta=0
    best, best_state, wait, history = np.inf, None, 0, []
    for epoch in range(1, cfg["max_epochs"] + 1):
        t0 = time.time()
        model.train()
        perm = torch.randperm(len(X_tr), generator=gen)
        loss_sum = 0.0
        for i in range(0, len(X_tr), bs):
            xb = X_tr[perm[i : i + bs]]
            loss = torch.mean((model(xb) - xb) ** 2)
            opt.zero_grad()
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(xb)
        model.eval()
        val = mse(model, X_te)
        history.append({"epoch": epoch, "loss": loss_sum / len(X_tr), "val_loss": val, "seconds": time.time() - t0})
        print(f"epoch {epoch} loss {loss_sum / len(X_tr):.4f} val_loss {val:.4f} ({time.time() - t0:.0f}s)", flush=True)
        if val < best:
            best, wait = val, 0
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
            export_weights(model, weights_path)
        else:
            wait += 1
            if wait >= cfg["patience"]:
                break

    model.load_state_dict(best_state)
    with torch.no_grad():
        active = (model.latent(X_te) > 0).float().mean(dim=0).tolist()
    summary = {
        "bkg": bkg,
        "torch_seed": torch_seed,
        "train_file": cfg["train_files"][bkg],
        "n_events": len(X),
        "n_train": len(X_tr),
        "n_val": len(X_te),
        "epochs_run": len(history),
        "best_epoch": int(np.argmin([h["val_loss"] for h in history])) + 1,
        "best_val_loss": best,
        "latent_active_fraction_val": active,
        "history": history,
    }
    (out_dir / f"history_{tag}.json").write_text(json.dumps(summary, indent=1))
    print(f"best val_loss {best:.4f} at epoch {summary['best_epoch']}; latent active fractions {active}")
    print(f"wrote {weights_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("--bkg", choices=["mc", "realdata"], required=True)
    ap.add_argument("--torch-seed", type=int, default=None, help="default: config seed (reference model)")
    args = ap.parse_args()
    train(yaml.safe_load(open(args.config)), args.bkg, args.torch_seed)


if __name__ == "__main__":
    main()
