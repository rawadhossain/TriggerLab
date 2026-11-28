"""Float autoencoder (upstream build_autoencoder_data, models.py:50-64) and its numpy score."""

import numpy as np
import torch
from torch import nn


class AE(nn.Module):
    """25 -> Dense(latent, ReLU) -> Dense(25, ReLU), Keras-style init (glorot uniform, zero bias)."""

    def __init__(self, n_in=25, latent=2):
        super().__init__()
        self.enc = nn.Linear(n_in, latent)
        self.dec = nn.Linear(latent, n_in)
        for layer in (self.enc, self.dec):
            nn.init.xavier_uniform_(layer.weight)
            nn.init.zeros_(layer.bias)

    def latent(self, x):
        return torch.relu(self.enc(x))

    def forward(self, x):
        return torch.relu(self.dec(self.latent(x)))


def export_weights(model, path):
    """Save weights as npz with x @ W convention: W1 (25, latent), b1, W2 (latent, 25), b2."""
    np.savez(
        path,
        W1=model.enc.weight.detach().numpy().T.copy(),
        b1=model.enc.bias.detach().numpy().copy(),
        W2=model.dec.weight.detach().numpy().T.copy(),
        b2=model.dec.bias.detach().numpy().copy(),
    )


def load_weights(path):
    with np.load(path) as w:
        return {k: w[k].astype(np.float32) for k in ("W1", "b1", "W2", "b2")}


def score_numpy(X, w):
    """Per-event MSE between X (N, 25) and its reconstruction, float32 (upstream score02)."""
    X = np.asarray(X, dtype=np.float32)
    h = np.maximum(X @ w["W1"] + w["b1"], 0)
    xhat = np.maximum(h @ w["W2"] + w["b2"], 0)
    return np.mean((X - xhat) ** 2, axis=1, dtype=np.float32)
