import numpy as np
import torch

from l1trig.ae.model import AE, export_weights, load_weights, score_numpy


def test_numpy_score_matches_torch_forward(tmp_path):
    torch.manual_seed(0)
    model = AE()
    # move biases off zero so the ReLUs are exercised on both sides
    with torch.no_grad():
        model.enc.bias.uniform_(-5, 5)
        model.dec.bias.uniform_(-5, 5)

    rng = np.random.default_rng(1)
    n = 20
    jets = np.stack([rng.uniform(0, 10, (n, 8)), rng.uniform(3, 9.4, (n, 8)), rng.choice(np.arange(0, 1024.5, 0.5), (n, 8))], axis=2)
    jets[:, 4:, :2] = -1  # masked jets as upstream stores them
    jets[:, 4:, 2] = 0
    X = np.concatenate([jets.reshape(n, -1), rng.integers(1, 60, (n, 1))], axis=1).astype(np.float32)

    path = tmp_path / "w.npz"
    export_weights(model, path)
    ours = score_numpy(X, load_weights(path))

    with torch.no_grad():
        xt = torch.from_numpy(X)
        ref = torch.mean((model(xt) - xt) ** 2, dim=1).numpy()

    assert ours.dtype == np.float32
    np.testing.assert_allclose(ours, ref, rtol=1e-5)
