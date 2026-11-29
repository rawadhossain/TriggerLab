"""Max |value| per tensor for the existing models, separately on training, background stream, TT and AA.

Run: python -m l1trig.robust.range_breakdown configs/robustness_study_ranges.yaml
"""

import argparse
import json
from pathlib import Path

import yaml

from l1trig.ae.inputs import read_data, to_X
from l1trig.ae.model import load_weights
from l1trig.hls.sweep import load_events
from l1trig.robust.step1_checks import max_abs_forward


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    p1a = yaml.safe_load(open(cfg["float_model_config"]))
    arrays, _, _ = load_events(yaml.safe_load(open(cfg["base_config"])), cfg["model"])
    jets, _, npv = read_data(p1a["train_files"][cfg["model"]])
    datasets = {"train": to_X(jets, npv), "bkg_stream": arrays["bkg"], "tt": arrays["tt"], "aa": arrays["aa"]}
    out = {"note": "float32 forward pass; max |value| per tensor; 'largest_source' = dataset with the largest "
                   "value; 'exceeds_train' = datasets whose max exceeds the training max",
           "n_events": {k: int(len(v)) for k, v in datasets.items()}, "models": {}}
    for name, path in cfg["models"].items():
        w = load_weights(path)
        m = {ds: max_abs_forward(X, w, cfg["batch_size"]) for ds, X in datasets.items()}
        per_tensor = {}
        for t in m["train"]:
            vals = {ds: m[ds][t] for ds in datasets}
            per_tensor[t] = {**vals, "largest_source": max(vals, key=vals.get),
                             "exceeds_train": [ds for ds in datasets if ds != "train" and vals[ds] > vals["train"]],
                             "over_wide32_limit": [ds for ds in datasets if vals[ds] >= cfg["wide32_limit"]]}
        out["models"][name] = per_tensor
        print(name, {t: v["largest_source"] for t, v in per_tensor.items()}, flush=True)
    Path(cfg["out"]).write_text(json.dumps(out, indent=1))
    print(f"wrote {cfg['out']}")


if __name__ == "__main__":
    main()
