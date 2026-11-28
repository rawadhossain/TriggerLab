"""Build and call the C++ ap_fixed score stage (score.cpp) through ctypes."""

import ctypes
import subprocess
from pathlib import Path

import numpy as np

SRC = Path(__file__).with_name("score.cpp")


def ap_types_dir():
    """hls4ml's bundled ap_types headers (Vivado templates)."""
    import hls4ml

    return Path(hls4ml.__file__).parent / "templates" / "vivado" / "ap_types"


def build_command(types, out_path):
    """g++ command that compiles score.cpp into a shared library with the given types."""
    defines = [f"-D{name.upper()}={types[name]}" for name in ("input_t", "xhat_t", "diff_t", "sq_t", "sse_t")]
    return ["g++", "-O2", "-std=c++14", "-shared", "-fPIC", f"-I{ap_types_dir()}", *defines, str(SRC), "-o", str(out_path)]


def build(types, out_dir):
    """Compile score.cpp; returns the .so path."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    so = out_dir / "libscore.so"
    subprocess.run(build_command(types, so), check=True)
    return so


def load(so_path):
    lib = ctypes.CDLL(str(so_path))
    ptr = np.ctypeslib.ndpointer(dtype=np.float64, flags="C_CONTIGUOUS")
    lib.score_sse.argtypes = [ptr, ptr, ptr, ctypes.c_int]
    lib.score_sse.restype = None
    return lib


def sse(lib, x, xhat):
    """Fixed-point SSE per event (as double) for x, xhat of shape (N, 25)."""
    x = np.ascontiguousarray(x, dtype=np.float64)
    xhat = np.ascontiguousarray(xhat, dtype=np.float64)
    assert x.shape == xhat.shape and x.shape[1] == 25
    out = np.empty(len(x), dtype=np.float64)
    lib.score_sse(x, xhat, out, len(x))
    return out
