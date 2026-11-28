import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

HEADER_DIR = Path(__file__).resolve().parents[1] / "cpp" / "engine"
MAIN = r"""
#include <cstdio>
#include <vector>
#include "replay.h"
int main() {
    double q; std::size_t n;
    while (std::scanf("%lf %zu", &q, &n) == 2) {
        std::vector<double> v(n);
        for (auto &x : v) std::scanf("%lf", &x);
        std::printf("%a\n", percentile_linear(v, q));
    }
}
"""


@pytest.fixture(scope="module")
def exe(tmp_path_factory):
    # replay.h needs only the standard library, so no ROOT is required here
    gxx = shutil.which("g++")
    if gxx is None:
        pytest.skip("g++ not available")
    d = tmp_path_factory.mktemp("pct")
    (d / "main.cpp").write_text(MAIN)
    subprocess.run([gxx, "-O2", "-std=c++17", "-ffp-contract=off", f"-I{HEADER_DIR}", str(d / "main.cpp"),
                    "-o", str(d / "pct")], check=True)
    return d / "pct"


def test_percentile_matches_numpy(exe):
    rng = np.random.default_rng(1)
    cases = [np.array([3.0]), np.array([1.0, 2.0, 2.0, 2.0, 5.0]), np.array([7.0, 7.0, 7.0, 7.0]),
             np.array([0.1, 0.2, 0.3, 0.7, 1.1, 1.1, 9.9]), rng.exponential(200.0, 40000)]
    qs = [0.0, 25.0, 50.0, 99.75, 100.0]
    inp, expected = [], []
    for v in cases:
        for q in qs:
            inp.append(f"{q.hex()} {len(v)} " + " ".join(x.hex() for x in v))
            expected.append(np.percentile(v, q))
    # hex floats (float.hex / scanf / %a) carry doubles exactly through text
    out = subprocess.run([str(exe)], input="\n".join(inp), capture_output=True, text=True, check=True).stdout.split()
    got = [float.fromhex(s) for s in out]
    assert got == [float(e) for e in expected]
