"""Autoencoder inputs, copied from upstream readers and vectorized.

Source: third_party/Adaptive-ParticlePhysics-Triggers @ db3f0dc,
SampleProcessing/ae/data.py and SampleProcessing/ae/experiment_testae.py.
Exactness against upstream is checked in l1trig.ae.validate (asserts against Trigger_food).
"""

import h5py
import hdf5plugin  # noqa: F401  blosc filter for the event files
import numpy as np


def _read_jets(f):
    """(N, 8, 3) float32 with [eta + 5, phi + pi, pT] as in data.py:241-244."""
    cols = []
    for j in range(8):
        cols.append(np.stack([f[f"j{j}Eta"][:] + 5, f[f"j{j}Phi"][:] + np.pi, f[f"j{j}Pt"][:]], axis=1))
    return np.stack(cols, axis=1).astype(np.float32)


def _sort_by_pt_desc(jets):
    # upstream sorts each 8-jet row with argsort (insertion sort for n=8, i.e. stable) then reverses
    order = np.argsort(jets[:, :, 2], axis=1, kind="stable")[:, ::-1]
    return np.take_along_axis(jets, order[:, :, None], axis=1)


def _mask_zero_pt(jets):
    zero = jets[:, :, 2] == 0
    jets[:, :, 0][zero] = -1
    jets[:, :, 1][zero] = -1


def read_mc(path):
    """Vectorized process_h5_file_MC (data.py:312-376). Returns jets, ht, npv."""
    with h5py.File(path, "r") as f:
        jets = _read_jets(f)
        npv = f["PV_npvsGood_smr1"][:]
        ht = f["ht"][:]
    keep = npv != 0
    jets, npv, ht = jets[keep], npv[keep], ht[keep]
    jets = _sort_by_pt_desc(jets)
    _mask_zero_pt(jets)
    return jets[1:], ht[1:], npv[1:]  # upstream drops the first event (data.py:366-368)


def read_data(path):
    """Vectorized process_h5_file_Data (data.py:212-308). Returns jets, ht, npv.

    HT is recomputed from jets with pT > 20 and |eta| < 2.5; failing jets are zeroed.
    """
    with h5py.File(path, "r") as f:
        jets = _read_jets(f)
        npv = f["PV_npvsGood"][:]
    jets = _sort_by_pt_desc(jets)
    pt = jets[:, :, 2]
    good = (pt > 20) & (np.abs(jets[:, :, 0] - np.float32(5)) < 2.5)
    ht = np.where(good, pt, np.float32(0)).sum(axis=1, dtype=np.float32)
    jets[:, :, 2][~good] = 0
    jets[:, :, 0][~good] = -1
    jets[:, :, 1][~good] = -1
    keep = npv > 0
    jets, ht, npv = jets[keep], ht[keep], npv[keep]
    _mask_zero_pt(jets)
    return jets[1:], ht[1:], npv[1:]  # upstream drops the first event (data.py:292-294)


def to_X(jets, npv):
    """(N, 25) float32: 8 jets x [eta, phi, pT] flattened, then NPV (experiment_testae.py:52-62)."""
    return np.concatenate([jets.reshape(len(jets), -1), np.asarray(npv).reshape(-1, 1)], axis=1).astype(np.float32)


def count_jets(jets):
    """Jets with pT > 0, as upstream count_njets (scoring.py:48-50)."""
    return (jets[:, :, 2] > 0).sum(axis=1)


def split_indices(n, seed, random_state, test_size):
    """Upstream split: np.random.seed + shuffle (experiment_testae.py:136), then
    sklearn train_test_split(test_size, random_state) (experiment_testae.py:143),
    re-implemented in numpy (checked against sklearn 1.6.1). Returns (train_idx, test_idx).
    """
    np.random.seed(seed)
    shuffled = np.arange(n)
    np.random.shuffle(shuffled)
    perm = np.random.RandomState(random_state).permutation(n)
    n_test = int(np.ceil(test_size * n))
    return shuffled[perm[n_test:]], shuffled[perm[:n_test]]
