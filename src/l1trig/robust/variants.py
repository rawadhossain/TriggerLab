"""Robustness-study variant types (docs/PROTOCOL_robustness_study.md, amendment 1): DP_*_cal, DP_main_oracle, wide40, wraps."""

import json
import math
import re
from pathlib import Path

import numpy as np
import yaml

from l1trig.hls.design_points import NETWORK_KEYS, design_point
from l1trig.hls.sweep import fx, int_bits, profiled_bits
from l1trig.robust.step1_checks import max_abs_forward

LAYERS = ("x", "enc", "relu", "dec", "relu_1")


def unsigned_bits(m):
    """Unsigned integer bits so that 2^I > m (ceil(log2 m), except at exact powers of 2)."""
    return int(math.floor(math.log2(m))) + 1


def cal_types(maxes, wr, point, score_f, guard):
    """Network precisions and score types for a *_cal recipe: training-file maxima + guard, AP_SAT everywhere."""
    rnd = point["rounding"]
    bits = {"x": int_bits(maxes["input"]), "enc": int_bits(maxes["enc_preact"]), "relu": int_bits(maxes["enc_relu"]),
            "dec": int_bits(maxes["dec_preact"]), "relu_1": int_bits(maxes["output"]),
            "enc_w": wr["enc"]["weight_int_bits"], "enc_b": wr["enc"]["bias_int_bits"],
            "dec_w": wr["dec"]["weight_int_bits"], "dec_b": wr["dec"]["bias_int_bits"]}
    bits = {k: v + guard for k, v in bits.items()}
    a, w, i = point["act_F"], point["weight_F"], point["input_F"]
    sat = "AP_SAT"
    net = {"x": {"result": fx(bits["x"], i, rnd, sat)},
           "enc": {"weight": fx(bits["enc_w"], w, rnd, sat), "bias": fx(bits["enc_b"], w, rnd, sat),
                   "accum": fx(bits["enc"] + 1, a, rnd, sat), "result": fx(bits["enc"], a, rnd, sat)},
           "relu": {"result": fx(bits["relu"], a, rnd, sat)},
           "dec": {"weight": fx(bits["dec_w"], w, rnd, sat), "bias": fx(bits["dec_b"], w, rnd, sat),
                   "accum": fx(bits["dec"] + 1, a, rnd, sat), "result": fx(bits["dec"], a, rnd, sat)},
           "relu_1": {"result": fx(bits["relu_1"], a, rnd, sat)}}
    i_sq, i_sse = unsigned_bits(maxes["sq"]) + guard, unsigned_bits(maxes["sse"]) + guard
    score = {"diff_t": fx(int_bits(maxes["diff"]) + guard, score_f, rnd, sat),
             "sq_t": f"ap_ufixed<{i_sq + score_f},{i_sq},{rnd},{sat}>",
             "sse_t": f"ap_ufixed<{i_sse + score_f},{i_sse},{rnd},{sat}>"}
    return net, score


def oracle_types(maxes_eval, wr, dcfg, scfg, ranges_path, guard):
    """DP_main path, with integer bits from this model's evaluation events (ranges.json format)."""
    groups = {"input": maxes_eval["input"], "layer1_preact": maxes_eval["enc_preact"],
              "layer1_relu": maxes_eval["enc_relu"], "layer2_preact": maxes_eval["dec_preact"],
              "output": maxes_eval["output"]}
    profile = {k: {"max_abs": v, "int_bits": int_bits(v)} for k, v in groups.items()}
    profile["sq_error"] = {"max_abs": maxes_eval["sq"], "int_bits": int_bits(maxes_eval["sq"])}
    Path(ranges_path).parent.mkdir(parents=True, exist_ok=True)
    Path(ranges_path).write_text(json.dumps({"realdata": {"groups": profile}}))
    bits = {k: v + guard if k in NETWORK_KEYS else v for k, v in profiled_bits(ranges_path, wr, "realdata").items()}
    return design_point(scfg["wide"], bits, dcfg["points"]["DP_main"], dcfg["score_stage"])


def wide_net(t):
    return {"x": {"result": t}, "enc": {"weight": t, "bias": t, "accum": t, "result": t}, "relu": {"result": t},
            "dec": {"weight": t, "bias": t, "accum": t, "result": t}, "relu_1": {"result": t}}


def type_range(t):
    """(min, max) representable value of an ap_fixed / ap_ufixed type string."""
    m = re.fullmatch(r"ap_(u?)fixed<(\d+),\s*(-?\d+).*>", t.strip())
    signed, w, i = m.group(1) == "", int(m.group(2)), int(m.group(3))
    lsb = 2.0 ** -(w - i)
    return (-(2.0 ** (i - 1)), 2.0 ** (i - 1) - lsb) if signed else (0.0, 2.0 ** i - lsb)


def total_int_bits(net, score):
    """Sum of integer bits over the 11 network type entries and the 3 score types (diff, sq, sse)."""
    types = [net[layer][key] for layer in LAYERS for key in net[layer]] + [score[k] for k in ("diff_t", "sq_t", "sse_t")]
    return sum(int(re.fullmatch(r"ap_u?fixed<\d+,\s*(-?\d+).*>", t.strip()).group(1)) for t in types)


def out_of_range_counts(X, w, net, score, batch):
    """Events with any tensor outside its type range (float forward pass; amendment 1 (i))."""
    checks = {"x": [net["x"]["result"]], "enc_preact": [net["enc"]["accum"], net["enc"]["result"]],
              "enc_relu": [net["relu"]["result"]], "dec_preact": [net["dec"]["accum"], net["dec"]["result"]],
              "output": [net["relu_1"]["result"]], "diff": [score["diff_t"]], "sq": [score["sq_t"]],
              "sse": [score["sse_t"]]}
    ranges = {k: [type_range(t) for t in ts] for k, ts in checks.items()}
    n = 0
    for s in range(0, len(X), batch):
        x = X[s: s + batch]
        h_pre = x @ w["W1"] + w["b1"]
        h = np.maximum(h_pre, 0)
        o_pre = h @ w["W2"] + w["b2"]
        xhat = np.maximum(o_pre, 0)
        d = x - xhat
        sq = d * d
        vals = {"x": x, "enc_preact": h_pre, "enc_relu": h, "dec_preact": o_pre, "output": xhat, "diff": d, "sq": sq,
                "sse": sq.sum(axis=1, dtype=np.float32)[:, None]}
        bad = np.zeros(len(x), dtype=bool)
        for k, v in vals.items():
            for lo, hi in ranges[k]:
                bad |= ((v < lo) | (v > hi)).reshape(len(x), -1).any(axis=1)
        n += int(bad.sum())
    return n


def model_types(cfg, w, wr, X_train, X_eval, name):
    """All robustness-study variant types for one model: {variant: (network precisions, score types)}."""
    dcfg = yaml.safe_load(open(cfg["design_points_config"]))
    scfg = yaml.safe_load(open(cfg["sweep_config"]))
    guard, batch = cfg["guard_bits"], cfg["batch_size"]
    m_train = max_abs_forward(X_train, w, batch)
    m_eval = max_abs_forward(X_eval, w, batch)
    out = {}
    for variant, point in cfg["cal_recipes"].items():
        out[variant] = cal_types(m_train, wr, dcfg["points"][point], dcfg["score_stage"]["F"], guard)
    out["DP_main_oracle"] = oracle_types(m_eval, wr, dcfg, scfg, Path(cfg["build_dir"]) / f"ranges_{name}.json", guard)
    w40 = wide_net(cfg["wide40"])
    sw = scfg["score_wide"]
    out["wide40"] = (w40, dict(sw))
    return out, m_train, m_eval


def wrap_types(cfg, cap):
    scfg = yaml.safe_load(open(cfg["sweep_config"]))
    sw = scfg["score_wide"]
    return wide_net(cfg["wide40"]), {"diff_t": sw["diff_t"], "sq_t": sw["sq_t"],
                                     "sse_t": f"ap_ufixed<{cap + 4},{cap},AP_TRN,AP_WRAP>"}
