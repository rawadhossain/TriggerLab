"""Convert the float AE to an hls4ml model with per-layer precisions from the config, and compile it.

Run: python -m l1trig.hls.convert configs/precision_study_hls.yaml
"""

import argparse
import re
from pathlib import Path

import hls4ml
import torch
import yaml

from l1trig.ae.model import AE, load_weights


def load_torch_ae(weights_path):
    """AE with weights from our npz (x @ W convention, so torch weight = W.T)."""
    w = load_weights(weights_path)
    model = AE(latent=w["W1"].shape[1])
    with torch.no_grad():
        model.enc.weight.copy_(torch.from_numpy(w["W1"].T))
        model.enc.bias.copy_(torch.from_numpy(w["b1"]))
        model.dec.weight.copy_(torch.from_numpy(w["W2"].T))
        model.dec.bias.copy_(torch.from_numpy(w["b2"]))
    return model.eval()


def build_hls_model(cfg, compile=True):
    """hls4ml model from cfg; part and clock_period are passed only when the config sets them."""
    model = load_torch_ae(cfg["weights"])
    hls_cfg = hls4ml.utils.config_from_pytorch_model(
        model, input_shape=(25,), granularity="name", backend=cfg["backend"],
        default_precision="ap_fixed<32,16>", default_reuse_factor=cfg["reuse_factor"],
    )
    hls_cfg["Model"]["Strategy"] = cfg["strategy"]
    for layer, precisions in cfg["precision"].items():
        if layer not in hls_cfg["LayerName"]:
            raise KeyError(f"layer '{layer}' from config not in hls4ml model: {list(hls_cfg['LayerName'])}")
        hls_cfg["LayerName"][layer]["Precision"].update(precisions)
    target = {k: cfg[k] for k in ("part", "clock_period") if k in cfg}
    hls_model = hls4ml.converters.convert_from_pytorch_model(
        model, output_dir=cfg["output_dir"], project_name=cfg["project_name"],
        backend=cfg["backend"], io_type=cfg["io_type"], hls_config=hls_cfg, **target,
    )
    if compile:
        hls_model.compile()
    return model, hls_model


def precision_report(hls_model, output_dir):
    """Types actually used by every layer, plus typedefs from the generated defines.h."""
    layers = {}
    for layer in hls_model.get_layers():
        types = {name: str(v.precision) for name, v in layer.get_layer_precision().items()}
        layers[layer.name] = {"class": layer.class_name, "types": types}
    defines = Path(output_dir) / "firmware" / "defines.h"
    typedefs = re.findall(r"typedef\s+(.+?)\s+(\w+);", defines.read_text())
    return {"layers": layers, "defines_h": {name: t for t, name in typedefs}}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    _, hls_model = build_hls_model(cfg)
    rep = precision_report(hls_model, cfg["output_dir"])
    for name, info in rep["layers"].items():
        print(f"{name:8s} {info['class']:12s} {info['types']}")
    print("defines.h:", rep["defines_h"])


if __name__ == "__main__":
    main()
