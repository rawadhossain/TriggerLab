"""Dump the Phase 3 RNTuple inputs (bkg, matched TT, matched AA) as flat float32 files (l1root env).

Run: python -m l1trig.cuda.dump_inputs configs/integer_emulation.yaml
"""

import argparse
from pathlib import Path

import numpy as np
import ROOT
import yaml

ARRAYS = ("bkg", "tt", "aa")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    df = ROOT.RDataFrame(cfg["ntuple_name"], cfg["stream_file"])
    names = ["entry"]
    for p in ARRAYS:
        for i in range(25):
            df = df.Define(f"{p}_{i:02d}", f"{p}_x[{i}]")
            names.append(f"{p}_{i:02d}")
    cols = df.AsNumpy(names)
    assert np.array_equal(cols["entry"], np.arange(len(cols["entry"]))), "RNTuple not in entry order"
    out = Path(cfg["inputs_dir"])
    out.mkdir(parents=True, exist_ok=True)
    for p in ARRAYS:
        x = np.stack([cols[f"{p}_{i:02d}"] for i in range(25)], axis=1).astype(np.float32, copy=False)
        assert x.dtype == np.float32
        np.ascontiguousarray(x).tofile(out / f"inputs_{p}.f32")
        print(f"wrote {out / f'inputs_{p}.f32'}: {x.shape}")


if __name__ == "__main__":
    main()
