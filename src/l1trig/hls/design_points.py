"""Fixed-point design points (realdata + MC), SSE wrap demo and axis-E |float - fixed| re-rank.

Run: python -m l1trig.hls.design_points configs/precision_study_design_points.yaml
"""

import argparse
import copy
import csv
import json
import re
import time
from pathlib import Path

import numpy as np
import yaml

from l1trig.ae.model import load_weights, score_numpy
from l1trig.hls import score
from l1trig.hls.sweep import (fx, load_events, metrics, network, network_output, profiled_bits, score_lib,
                              weight_ranges, width, worst_events)

OUT_DIR = Path("results/precision_study")
NETWORK_KEYS = ("x", "enc", "relu", "dec", "relu_1", "enc_w", "enc_b", "dec_w", "dec_b")
# hls4ml typedef name in firmware/defines.h -> (layer, precision key)
DEFINES = {"input_t": ("x", "result"), "layer2_t": ("enc", "result"), "layer3_t": ("relu", "result"),
           "layer4_t": ("dec", "result"), "result_t": ("relu_1", "result"),
           "enc_weight_t": ("enc", "weight"), "enc_bias_t": ("enc", "bias"), "enc_accum_t": ("enc", "accum"),
           "dec_weight_t": ("dec", "weight"), "dec_bias_t": ("dec", "bias"), "dec_accum_t": ("dec", "accum")}


def parse_fixed(t):
    """(signed, W, I, quant, overflow) with ap_fixed defaults filled in."""
    m = re.fullmatch(r"ap_(u?)fixed<(\d+),\s*(-?\d+)(?:,\s*(\w+))?(?:,\s*(\w+))?(?:,\s*\d+)?>", t.strip())
    return (m.group(1) == "", int(m.group(2)), int(m.group(3)), m.group(4) or "AP_TRN", m.group(5) or "AP_WRAP")


def read_defines(project_dir):
    text = (Path(project_dir) / "firmware" / "defines.h").read_text()
    types = dict((n, t) for t, n in re.findall(r"typedef\s+(ap_u?fixed<[^>]*>)\s+(\w+);", text))
    return {f"{layer}.{key}": types[name] for name, (layer, key) in DEFINES.items()}


def design_point(wide, bits, p, ss):
    """Network precisions and score-stage types for one design point."""
    net = network(wide, bits, weight_f=p["weight_F"], act_f=p["act_F"], rnd=p["rounding"], input_f=p["input_F"])
    f, rnd, ovf, cap = ss["F"], p["rounding"], ss["overflow"], ss["cap_log2"]
    st = {"diff_t": fx(bits["diff"] + ss["diff_guard_bits"], f, rnd, ovf),
          "sq_t": f"ap_ufixed<{bits['sq'] + f},{bits['sq']},{rnd},{ovf}>",
          "sse_t": f"ap_ufixed<{cap + f},{cap},{rnd},{ovf}>"}
    return net, st


def float_reference(arrays, weights_path, q):
    w = load_weights(weights_path)
    fscore = {p: score_numpy(X, w) for p, X in arrays.items()}
    return fscore, float(np.percentile(fscore["bkg"], q))


def run_scores(arrays, xhat, net, st):
    types = {"input_t": net["x"]["result"], "xhat_t": net["relu_1"]["result"], **st}
    lib = score_lib(types)
    t0 = time.time()
    fixed = {p: score.sse(lib, arrays[p], xhat[p]) / 25 for p in arrays}
    return fixed, types, time.time() - t0


def print_row(name, row):
    print(f"{name:22s} flips {row['bkg_flips']}/{row['tt_flips']}/{row['aa_flips']}  "
          f"bkg {row['bkg_rate_khz_fixed']:.2f} kHz (float {row['bkg_rate_khz_float']:.2f}, matched "
          f"{row['bkg_rate_khz_matched']:.2f})  thr_m {row['thr_fixed_matched']:.3f}  dTT {row['tt_delta_pp']:+.3f}  "
          f"dAA {row['aa_delta_pp']:+.3f}  collapse {row['bkg_collapse']}/{row['tt_collapse']}/{row['aa_collapse']}",
          flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    scfg = yaml.safe_load(open(cfg["sweep_config"]))
    base = yaml.safe_load(open(cfg["base_config"]))
    wide, q, batch = scfg["wide"], cfg["threshold_percentile"], cfg["batch_size"]

    rows, types_out, demo, axis_e = [], {}, {}, {}
    for model, mcfg in cfg["models"].items():
        mbase = copy.deepcopy(base)
        mbase["weights"] = mcfg["weights"]
        mbase["project_name"] = f"ae_{model}"
        wr = weight_ranges(mcfg["weights"])
        if model == "mc":
            (OUT_DIR / "weight_ranges_mc.json").write_text(json.dumps(wr, indent=1))
        profiled = profiled_bits(cfg["ranges"], wr, model)
        bits = {k: v + cfg["guard_bits"] if k in NETWORK_KEYS else v for k, v in profiled.items()}
        print(f"{model}: weight ranges {wr}\n{model}: profiled bits {profiled}\n{model}: guarded bits {bits}", flush=True)

        arrays, lead_pt, n_sat = load_events(mbase, model)
        fscore, thr = float_reference(arrays, mcfg["weights"], q)
        print(f"{model}: float threshold {thr:.6g}; events {sum(len(a) for a in arrays.values())}", flush=True)

        for name in mcfg["points"]:
            t0 = time.time()
            net, st = design_point(wide, bits, cfg["points"][name], cfg["score_stage"])
            tag = f"{model}_{name}"
            xhat, t_compile, t_pred = network_output(mbase, tag, net, arrays, cfg["out_dir"], batch)
            resolved = read_defines(Path(cfg["out_dir"]) / tag)
            for k, t in resolved.items():
                layer, key = k.split(".")
                assert parse_fixed(t) == parse_fixed(net[layer][key]), f"{tag} {k}: defines.h {t} != {net[layer][key]}"
            fixed, types, t_score = run_scores(arrays, xhat, net, st)
            types_out[tag] = {"network_defines_h": resolved, "score_stage": types}
            row = {"model": model, "name": name, "float_threshold": thr}
            row.update(metrics(fscore, fixed, thr, q))
            row["mult_operand_bits_proxy"] = max(width(net["x"]["result"]) + width(net["enc"]["weight"]),
                                                 width(net["relu"]["result"]) + width(net["dec"]["weight"]))
            row.update({"compile_s": round(t_compile, 1), "predict_s": round(t_pred, 1),
                        "score_s": round(t_score, 1), "total_s": round(time.time() - t0, 1)})
            rows.append(row)
            print_row(tag, row)

        if model != "realdata":
            continue
        # SSE wrap demo and axis E use the sweep's cached network outputs (realdata model)
        sweep_cfgs = {c["name"]: c for c in json.load(open(OUT_DIR / "sweep_configs.json"))}
        wide_net = sweep_cfgs["wide"]["network"]
        xhat, _, _ = network_output(mbase, "wide", wide_net, arrays, scfg["sweep_dir"], batch)
        d = cfg["sse_wrap_demo"]
        for cap in d["cap_log2"]:
            f = d["F"]
            st = {"diff_t": fx(profiled["diff"], f), "sq_t": f"ap_ufixed<{profiled['sq'] + f},{profiled['sq']},AP_TRN,AP_SAT>",
                  "sse_t": f"ap_ufixed<{cap + f},{cap},AP_TRN,AP_WRAP>"}
            fixed, types, _ = run_scores(arrays, xhat, wide_net, st)
            row = metrics(fscore, fixed, thr, q)
            demo[f"cap2^{cap}_WRAP"] = {"types": types, "metrics": row, **worst_events(fscore, fixed, lead_pt, n_sat)}
            print_row(f"SSE_cap2^{cap}_WRAP", row)
            print("  fixed > 2x float:", demo[f"cap2^{cap}_WRAP"]["n_fixed_gt_2x_float"], flush=True)
        for name, c in sweep_cfgs.items():
            if c["axis"] != "E":
                continue
            xe, _, _ = network_output(mbase, name, c["network"], arrays, scfg["sweep_dir"], batch)
            fixed, _, _ = run_scores(arrays, xe, c["network"], c["score"])
            axis_e[name] = worst_events(fscore, fixed, lead_pt, n_sat)
            top = axis_e[name]["top_abs_diff"][0]
            print(f"{name}: fixed > 2x float {axis_e[name]['n_fixed_gt_2x_float']}; top |diff| "
                  f"{top['array']} row {top['row']} float {top['float_score']:.6g} fixed {top['fixed_score']:.6g}", flush=True)
        (OUT_DIR / "sse_wrap_demo.json").write_text(json.dumps({"float_threshold": thr, "configs": demo}, indent=1))
        (OUT_DIR / "sweep_axisE_worst.json").write_text(json.dumps(
            {"float_threshold": thr, "ranking": "top 10 over all arrays by |float - fixed| score", "worst": axis_e}, indent=1))
        del arrays, xhat, fscore

    with open(OUT_DIR / "design_points.csv", "w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    (OUT_DIR / "design_points_types.json").write_text(json.dumps(types_out, indent=1))
    print("wrote design_points.csv, design_points_types.json, sse_wrap_demo.json, sweep_axisE_worst.json, "
          "weight_ranges_mc.json")


if __name__ == "__main__":
    main()
