"""Correctness of the fixed-point chain (hls4ml model + C++ score stage) against the float reference.

Run: python -m l1trig.hls.check_wide configs/precision_study_hls.yaml
"""

import argparse
import json
import time
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights, score_numpy
from l1trig.hls import score
from l1trig.hls.convert import build_hls_model


def float_reconstruction(X, w):
    """Same float32 forward pass as score_numpy, returning xhat."""
    h = np.maximum(X @ w["W1"] + w["b1"], 0)
    return np.maximum(h @ w["W2"] + w["b2"], 0)


def run_array(X, w, hls_model, lib, batch):
    """Returns float score, fixed SSE, abs reconstruction diffs (float32) and timings."""
    n = len(X)
    sse = np.empty(n)
    absdiff = np.empty((n, 25), dtype=np.float32)
    t_pred = t_score = 0.0
    for i in range(0, n, batch):
        xb = X[i : i + batch].astype(np.float64)
        t0 = time.time()
        xhat = hls_model.predict(xb)
        t1 = time.time()
        sse[i : i + batch] = score.sse(lib, xb, xhat)
        t2 = time.time()
        t_pred += t1 - t0
        t_score += t2 - t1
        absdiff[i : i + batch] = np.abs(xhat - float_reconstruction(X[i : i + batch], w))
    return score_numpy(X, w), sse, absdiff, t_pred, t_score


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    ae_cfg = yaml.safe_load(open(cfg["ae_config"]))["validation"]["realdata"]
    w = load_weights(cfg["weights"])
    _, hls_model = build_hls_model(cfg)
    lib = score.load(score.build(cfg["score"], cfg["score"]["build_dir"]))
    print("score stage build:", " ".join(score.build_command(cfg["score"], Path(cfg["score"]["build_dir"]) / "libscore.so")))

    arrays = {}
    jets, ht, npv = read_data(ae_cfg["bkg"])
    with h5py.File(ae_cfg["trigger_food"], "r") as f:
        assert np.array_equal(f["bkg_ht"][:], ht) and np.array_equal(f["bkg_Npv"][:], npv.astype(np.float32))
    arrays["bkg"] = to_X(jets, npv)
    for p in ("tt", "aa"):  # unmatched signal samples, real-data reader as upstream
        jets, _, npv = read_data(ae_cfg[p])
        arrays[p] = to_X(jets, npv)
    del jets

    # timing probe before the full run
    t0 = time.time()
    hls_model.predict(arrays["bkg"][:100000].astype(np.float64))
    probe = time.time() - t0
    total = sum(len(a) for a in arrays.values())
    print(f"predict probe: 100k events in {probe:.1f}s -> ~{probe * total / 1e5:.0f}s for {total} events", flush=True)

    results, per = {}, {}
    for p, X in arrays.items():
        per[p] = run_array(X, w, hls_model, lib, cfg["check"]["batch_size"])
        print(f"{p}: {len(X)} events, predict {per[p][3]:.1f}s, score stage {per[p][4]:.2f}s", flush=True)

    thr = float(np.percentile(per["bkg"][0], cfg["check"]["threshold_percentile"]))
    for p, (fscore, sse, absdiff, t_pred, t_score) in per.items():
        fixed_score = sse / 25
        rel = np.abs(fixed_score - fscore) / fscore
        float_pass = fscore > thr
        fixed_pass = sse > 25 * thr
        flips = np.flatnonzero(float_pass != fixed_pass)
        results[p] = {
            "n_events": int(len(fscore)),
            "recon_max_abs_diff": float(absdiff.max()),
            "recon_p99.99_abs_diff": float(np.percentile(absdiff, 99.99)),
            "score_max_rel_diff": float(rel.max()),
            "score_max_abs_diff": float(np.abs(fixed_score - fscore).max()),
            "float_pass": int(float_pass.sum()),
            "fixed_pass": int(fixed_pass.sum()),
            "n_flips": int(len(flips)),
            "flips": [{"row": int(i), "float_score": float(fscore[i]), "fixed_sse_over_25": float(fixed_score[i]),
                       "float_minus_thr": float(fscore[i] - thr)} for i in flips[:50]],
            "predict_seconds": t_pred,
            "score_stage_seconds": t_score,
            "max_sse": float(sse.max()),
        }
        r = results[p]
        print(f"{p:3s} recon max|d| {r['recon_max_abs_diff']:.3g} p99.99 {r['recon_p99.99_abs_diff']:.3g}  "
              f"score max rel {r['score_max_rel_diff']:.3g}  pass float {r['float_pass']} fixed {r['fixed_pass']}  flips {r['n_flips']}")

    out = {"threshold_float_p99.75_bkg": thr, "precision": cfg["precision"], "score_types": cfg["score"], "arrays": results}
    path = Path("results/precision_study/wide_check.json")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=1))
    print(f"threshold {thr:.6g}; wrote {path}")


if __name__ == "__main__":
    main()
