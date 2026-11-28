import shutil
import subprocess
from pathlib import Path

import pytest

CUDA_DIR = Path(__file__).resolve().parents[1] / "cpp" / "cuda"


def test_emulation_matches_ap_fixed(tmp_path):
    """fixed.h vs real ap_fixed types and hls4ml nnet code: quantize and full one-event scores (no GPU)."""
    gxx = shutil.which("g++")
    if gxx is None:
        pytest.skip("g++ not available")
    try:
        from l1trig.hls.score import ap_types_dir
        ap_types = Path(ap_types_dir())
    except Exception as e:  # hls4ml not installed: nothing to compare against
        pytest.skip(f"hls4ml ap_types not available: {e}")
    templates = ap_types.parent
    if not (templates / "nnet_utils" / "nnet_dense_latency.h").exists():
        pytest.skip(f"hls4ml nnet_utils not found next to {ap_types}")
    exe = tmp_path / "test_fixed"
    subprocess.run([gxx, "-O2", "-std=c++17", "-ffp-contract=off", f"-I{CUDA_DIR}", f"-I{ap_types}", f"-I{templates}",
                    str(CUDA_DIR / "test_fixed_vs_ap.cpp"), "-o", str(exe)], check=True)
    out = subprocess.run([str(exe)], capture_output=True, text=True)
    print(out.stdout)
    assert out.returncode == 0, out.stdout
    assert "total:" in out.stdout and out.stdout.strip().endswith("0 mismatches")
