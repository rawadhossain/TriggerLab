"""Write the real-data stream (bkg + NPV-matched TT/AA model inputs) as one RNTuple (l1root env).

Run: python -m l1trig.root.convert configs/phase3_root.yaml
"""

import argparse
from pathlib import Path

import h5py
import numpy as np
import ROOT
import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.control.matching import match_indices

ARRAYS = ("bkg", "tt", "aa")


def load_inputs(cfg):
    """to_X inputs for Trigger_food_Data bkg (aligned, asserted) and unmatched TT_1 / HToAATo4B."""
    v = yaml.safe_load(open(cfg["ae_config"]))["validation"]["realdata"]
    with h5py.File(cfg["trigger_food"], "r") as f:
        food_ht, food_npv = f["bkg_ht"][:], f["bkg_Npv"][:]
    X = {}
    for p in ARRAYS:
        jets, ht, npv = read_data(v[p])
        if p == "bkg":
            assert np.array_equal(food_ht, ht) and np.array_equal(food_npv, npv.astype(np.float32))
        X[p] = to_X(jets, npv)
    assert len(X["bkg"]) == cfg["n_bkg"], len(X["bkg"])
    return X, food_npv


def columns(X, idx):
    """Flat numpy columns per RNTuple entry: entry, matched indices and 3 x 25 float32 inputs."""
    rows = {"bkg": X["bkg"], "tt": X["tt"][idx["tt"]], "aa": X["aa"][idx["aa"]]}
    cols = {"entry": np.arange(len(X["bkg"]), dtype=np.uint64),
            "tt_index": idx["tt"].astype(np.int64), "aa_index": idx["aa"].astype(np.int64)}
    for p, a in rows.items():
        for i in range(25):
            cols[f"{p}_x{i:02d}"] = np.ascontiguousarray(a[:, i])
    return cols


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("--cluster-zipped-mb", type=float, default=None,
                    help="approximate compressed RNTuple cluster size in MiB (default: ROOT's, 128 MiB); smaller "
                         "clusters give ImplicitMT more tasks")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))

    X, data_npvs = load_inputs(cfg)
    np.random.seed(cfg["match_seed"])  # same draws as l1trig.control.replay.main
    idx = {p: match_indices(data_npvs, X[p][:, 24]) for p in ("tt", "aa")}  # column 24 is NPV
    out = Path(cfg["stream_file"])
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez(cfg["indices_file"], **idx)

    cols = columns(X, idx)
    df = ROOT.RDF.FromNumpy(cols)
    for p in ARRAYS:
        df = df.Define(f"{p}_x", "std::array<float, 25>{" + ", ".join(f"{p}_x{i:02d}" for i in range(25)) + "}")
    opts = ROOT.RDF.RSnapshotOptions()
    opts.fOutputFormat = ROOT.RDF.ESnapshotOutputFormat.kRNTuple
    if args.cluster_zipped_mb is not None:
        opts.fApproxZippedClusterSize = int(args.cluster_zipped_mb * 1024 * 1024)
    df.Snapshot(cfg["ntuple_name"], str(out), ["entry", "tt_index", "aa_index", "bkg_x", "tt_x", "aa_x"], opts)
    n_clusters = ROOT.ROOT.RNTupleReader.Open(cfg["ntuple_name"], str(out)).GetDescriptor().GetNClusters()
    print(f"wrote {out} with RDataFrame Snapshot to RNTuple (ROOT {ROOT.gROOT.GetVersion()}), {n_clusters} clusters",
          flush=True)

    # read back and require identical arrays
    back = ROOT.RDataFrame(cfg["ntuple_name"], str(out))
    names = ["entry", "tt_index", "aa_index"]
    for p in ARRAYS:
        for i in range(25):
            back = back.Define(f"r_{p}_x{i:02d}", f"{p}_x[{i}]")
            names.append(f"r_{p}_x{i:02d}")
    got = back.AsNumpy(names)
    for k in ("entry", "tt_index", "aa_index"):
        assert np.array_equal(got[k], cols[k]), k
    for p in ARRAYS:
        for i in range(25):
            a, b = got[f"r_{p}_x{i:02d}"], cols[f"{p}_x{i:02d}"]
            assert a.dtype == np.float32 and np.array_equal(a, b), f"{p}_x{i:02d}"
    print(f"read-back identical: {len(cols['entry'])} entries, entry/tt_index/aa_index and 75 float32 inputs")


if __name__ == "__main__":
    main()
