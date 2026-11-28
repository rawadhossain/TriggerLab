import shutil

import numpy as np
import pytest

from l1trig.hls import score

WIDE = {
    "input_t": "ap_fixed<32,16>",
    "xhat_t": "ap_fixed<32,16>",
    "diff_t": "ap_fixed<32,16>",
    "sq_t": "ap_ufixed<48,32,AP_TRN,AP_SAT>",
    "sse_t": "ap_ufixed<48,32,AP_TRN,AP_SAT>",
}


@pytest.fixture(scope="module")
def lib(tmp_path_factory):
    if shutil.which("g++") is None:
        pytest.skip("g++ not found: install conda-forge gxx in the l1trig env")
    pytest.importorskip("hls4ml", reason="hls4ml not installed: needed for its ap_types headers")
    return score.load(score.build(WIDE, tmp_path_factory.mktemp("score")))


def test_sse_matches_numpy_on_dyadic_inputs(lib):
    # multiples of 1/16 are exact in ap_fixed<32,16>, and so are their squares in 16 fractional bits
    rng = np.random.default_rng(0)
    x = rng.integers(-16, 1024 * 16, (10, 25)) / 16.0
    xhat = rng.integers(0, 1200 * 16, (10, 25)) / 16.0
    np.testing.assert_array_equal(score.sse(lib, x, xhat), np.sum((x - xhat) ** 2, axis=1))


def test_sse_saturates_at_type_max(lib):
    # each term 9e8 fits sq_t; the 25-term sum (2.25e10) exceeds ap_ufixed<48,32> max = 2^32 - 2^-16
    x = np.full((1, 25), 30000.0)
    xhat = np.zeros((1, 25))
    assert score.sse(lib, x, xhat)[0] == 2.0**32 - 2.0**-16
