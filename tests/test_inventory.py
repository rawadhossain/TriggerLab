import h5py
import numpy as np

from l1trig.data.inventory import inventory_file


def test_inventory_counts_nan_inf_and_shapes(tmp_path):
    path = tmp_path / "tiny.h5"
    with h5py.File(path, "w") as f:
        f["x"] = np.array([1.0, np.nan, 3.0, np.inf, -2.0], dtype=np.float32)
        f["n"] = np.array([[1, 2], [3, 4], [5, 6]], dtype=np.int32)

    inv = inventory_file(path)
    x, n = inv["datasets"]["x"], inv["datasets"]["n"]

    assert x["shape"] == [5]
    assert x["stats"]["n_nan"] == 1
    assert x["stats"]["n_inf"] == 1
    # stats are over finite values only
    assert x["stats"]["min"] == -2.0
    assert x["stats"]["max"] == 3.0
    assert np.isclose(x["stats"]["mean"], 2.0 / 3.0)

    assert n["shape"] == [3, 2]
    assert n["dtype"] == "int32"
    assert [c["max"] for c in n["stats"]] == [5.0, 6.0]
    assert n["first_rows"] == [[1, 2], [3, 4], [5, 6]]
