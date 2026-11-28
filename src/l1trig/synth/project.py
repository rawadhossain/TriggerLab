"""Write an hls4ml project for a design point (Vitis backend) into the folder shared with Ubuntu-24.04.

No build() here: C synthesis runs in the Ubuntu-24.04 distro with csynth.sh (D21).
Run: python -m l1trig.synth.project configs/phase5_smoke.yaml
"""

import argparse
import copy
import json
import shutil
from pathlib import Path

import yaml

from l1trig.hls.convert import build_hls_model
from l1trig.hls.design_points import NETWORK_KEYS, design_point, parse_fixed, read_defines
from l1trig.hls.sweep import profiled_bits, weight_ranges


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    dcfg = yaml.safe_load(open(cfg["design_points_config"]))
    scfg = yaml.safe_load(open(dcfg["sweep_config"]))
    base = yaml.safe_load(open(cfg["base_config"]))
    weights = dcfg["models"][cfg["model"]]["weights"]

    bits = {k: v + dcfg["guard_bits"] if k in NETWORK_KEYS else v
            for k, v in profiled_bits(cfg["ranges"], weight_ranges(weights), cfg["model"]).items()}
    net, _ = design_point(scfg["wide"], bits, dcfg["points"][cfg["point"]], dcfg["score_stage"])

    hcfg = copy.deepcopy(base)
    hcfg.update(weights=weights, precision=net, backend=cfg["backend"], part=cfg["part"],
                clock_period=cfg["clock_period"], project_name=cfg["project_name"], output_dir=cfg["output_dir"])
    out = Path(cfg["output_dir"])
    if out.exists():
        shutil.rmtree(out)
    _, hls_model = build_hls_model(hcfg, compile=False)
    hls_model.write()

    # same network types as the Phase 1B design point (Vivado backend)
    expected = json.load(open(cfg["design_points_types"]))[f"{cfg['model']}_{cfg['point']}"]["network_defines_h"]
    got = read_defines(out)
    for k, t in expected.items():
        assert parse_fixed(got[k]) == parse_fixed(t), f"{k}: {got[k]} != {t}"

    # synthesis options in hls4ml's own build_opt.tcl format (VitisBackend.build writes the same)
    opts = "".join(f"    {k:<10} {int(v)}\n" for k, v in cfg["build_opt"].items())
    (out / "build_opt.tcl").write_text("array set opt {\n" + opts + "}\n")
    shutil.copy(Path(__file__).with_name("csynth.sh"), out / "csynth.sh")
    print(f"wrote {out} (part {cfg['part']}, clock {cfg['clock_period']} ns, types match Phase 1B {cfg['point']})")


if __name__ == "__main__":
    main()
