"""NPV matching of signal events to the data background stream (numpy only, usable in l1root)."""

import numpy as np


def match_indices(data_npvs, sig_npvs):
    """Indices into the unmatched signal array chosen by upstream's _match_to_data
    (build_trigger_food.py:162-181, copied in l1trig.ae.validate), same RNG calls in the same order."""
    order = np.argsort(sig_npvs)
    s = sig_npvs[order]
    idx = np.empty(len(data_npvs), dtype=np.int64)
    for j, npv in enumerate(data_npvs):
        L = np.searchsorted(s, npv, side="left")
        R = np.searchsorted(s, npv, side="right")
        if L >= len(s):
            k = len(s) - 1
        elif L == R:
            k = L
        else:
            k = np.random.randint(L, R)
        idx[j] = order[k]
    return idx
