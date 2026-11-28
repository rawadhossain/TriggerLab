"""Value ranges through the float AE, to size fixed-point types (reference models).

Run: python -m l1trig.ae.ranges configs/phase1a_float_ae.yaml
"""

import argparse
import json
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.inputs import read_data, read_mc, to_X
from l1trig.ae.model import load_weights

PCT = 99.99


def int_bits(m):
    """Signed integer bits (incl. sign) so that 2^(I-1) > m, i.e. ap_fixed<W, I> holds |x| <= m."""
    return int(np.floor(np.log2(m))) + 2 if m > 0 else 1


def stats(a):
    """Per-column min, max, p99.99 and integer bits for a (N, k) or (N,) array."""
    a = a.reshape(len(a), -1)
    lo, hi = a.min(axis=0), a.max(axis=0)
    p = np.percentile(a, PCT, axis=0)
    cols = []
    for j in range(a.shape[1]):
        m = max(abs(float(lo[j])), abs(float(hi[j])))
        cols.append({
            "min": float(lo[j]), "max": float(hi[j]), f"p{PCT}": float(p[j]),
            "int_bits_max": int_bits(m), f"int_bits_p{PCT}": int_bits(abs(float(p[j]))),
        })
    m_all = max(max(abs(c["min"]), abs(c["max"])) for c in cols)
    return {"max_abs": m_all, "int_bits": int_bits(m_all), "columns": cols}


def profile(X, w):
    """Forward pass in float32 as score_numpy, keeping every intermediate."""
    out = {"input": stats(X)}
    h_pre = X @ w["W1"] + w["b1"]
    out["layer1_preact"] = stats(h_pre)
    h = np.maximum(h_pre, 0)
    out["layer1_relu"] = stats(h)
    o_pre = h @ w["W2"] + w["b2"]
    out["layer2_preact"] = stats(o_pre)
    xhat = np.maximum(o_pre, 0)
    del o_pre
    out["output"] = stats(xhat)
    sq = (X - xhat) ** 2
    del xhat
    out["sq_error"] = stats(sq)
    out["sum_sq_error"] = stats(sq.sum(axis=1, dtype=np.float32))
    out["score_mean"] = stats(sq.mean(axis=1, dtype=np.float32))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    out_dir = Path(cfg["out_dir"])
    report = {"percentile": PCT, "int_bits_rule": "signed, incl. sign bit: floor(log2(max|x|)) + 2"}

    for bkg, reader in (("mc", read_mc), ("realdata", read_data)):
        v = cfg["validation"][bkg]
        files = [v["bkg"], v["tt"], v["aa"]]
        parts = []
        for p in files:
            jets, _, npv = reader(p)
            parts.append(to_X(jets, npv))
        X = np.concatenate(parts)
        del parts
        res = profile(X, load_weights(out_dir / f"ae_{bkg}.npz"))
        report[bkg] = {"files": files, "n_events": int(len(X)), "groups": res}
        del X
        print(f"\n{bkg} model on {len(report[bkg]['files'])} files, {report[bkg]['n_events']} events")
        print(f"  {'quantity':16s} {'min':>12s} {'max':>12s} {'max p99.99':>12s} {'int bits':>8s} {'bits p99.99':>11s}")
        for g, s in res.items():
            cols = s["columns"]
            mn = min(c["min"] for c in cols)
            mx = max(c["max"] for c in cols)
            pmax = max(abs(c[f"p{PCT}"]) for c in cols)
            print(f"  {g:16s} {mn:12.7g} {mx:12.7g} {pmax:12.7g} {s['int_bits']:8d} {int_bits(pmax):11d}")

    path = out_dir / "ranges.json"
    path.write_text(json.dumps(report, indent=1))
    print(f"\nwrote {path}")


if __name__ == "__main__":
    main()
