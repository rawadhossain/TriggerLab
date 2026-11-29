"""Inventory of the raw HDF5 files: keys, shapes, dtypes, compression and per-column stats."""

import json
from pathlib import Path

import h5py
import hdf5plugin  # noqa: F401  registers blosc etc. so compressed datasets can be read
import numpy as np

RAW_DIR = Path("data/raw")
OUT = Path("results/data_and_baseline/data_inventory.json")


def _filters(dset):
    """HDF5 filter pipeline as [(id, name)]; h5py reports third-party filters as 'unknown'."""
    plist = dset.id.get_create_plist()
    out = []
    for i in range(plist.get_nfilters()):
        fid, _, _, name = plist.get_filter(i)
        out.append([int(fid), name.decode(errors="replace")])
    return out


def _column_stats(col):
    """Stats over finite values; NaN and inf are counted separately."""
    col = np.asarray(col)
    if not np.issubdtype(col.dtype, np.number):
        return {}
    as_float = col.astype(np.float64)
    finite = as_float[np.isfinite(as_float)]
    return {
        "min": float(finite.min()) if finite.size else None,
        "max": float(finite.max()) if finite.size else None,
        "mean": float(finite.mean()) if finite.size else None,
        "n_nan": int(np.isnan(as_float).sum()),
        "n_inf": int(np.isinf(as_float).sum()),
    }


def inventory_file(path):
    """Return a dict describing every dataset in one HDF5 file."""
    datasets = {}

    def visit(name, obj):
        if not isinstance(obj, h5py.Dataset):
            return
        data = obj[()]
        entry = {
            "shape": list(obj.shape),
            "dtype": str(obj.dtype),
            "compression": obj.compression,
            "filters": _filters(obj),
            "chunks": list(obj.chunks) if obj.chunks else None,
            "first_rows": np.asarray(data[:3]).tolist() if data.ndim else data.tolist(),
        }
        if data.ndim <= 1:
            entry["stats"] = _column_stats(data.reshape(-1))
        else:
            # 2-D or more: one stats entry per column of the flattened trailing axes
            flat = data.reshape(data.shape[0], -1)
            entry["stats"] = [_column_stats(flat[:, j]) for j in range(flat.shape[1])]
        datasets[name] = entry

    with h5py.File(path, "r") as f:
        f.visititems(visit)
    return {"file": Path(path).name, "size_bytes": Path(path).stat().st_size, "datasets": datasets}


def _fmt(v):
    return "None" if v is None else str(v)


def _summary(inv):
    lines = [f"{inv['file']}  ({inv['size_bytes'] / 1e6:.1f} MB, {len(inv['datasets'])} datasets)"]
    for name, d in inv["datasets"].items():
        s = d["stats"]
        if isinstance(s, dict) and s:
            lines.append(
                f"  {name:<20} {str(tuple(d['shape'])):<12} {d['dtype']:<8} "
                f"min={_fmt(s['min'])} max={_fmt(s['max'])} mean={_fmt(s['mean'])} "
                f"nan={s['n_nan']} inf={s['n_inf']}"
            )
        else:
            lines.append(f"  {name:<20} {str(tuple(d['shape'])):<12} {d['dtype']}")
    return "\n".join(lines)


def main():
    files = sorted(RAW_DIR.glob("*.h5"))
    if not files:
        raise FileNotFoundError(f"no .h5 files in {RAW_DIR}; run python -m l1trig.data.download first")
    result = [inventory_file(p) for p in files]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=1))
    for inv in result:
        print(_summary(inv))
        print()
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
