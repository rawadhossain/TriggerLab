"""Phase 7 addition (D32): bounded wrapping accumulators for DP_cal, reference model only.

  bound       data-free worst-case accumulator bound -> results/robustness_study/boundacc_types.json, boundacc_bound.md
  saturation  exact DP_cal saturation counts (cpp/robust/satcount.cpp) -> results/robustness_study/dpcal_saturation.csv
  compare     DP_cal_boundacc (C-sim) vs DP_cal -> results/robustness_study/boundacc_vs_dpcal.csv
Run: python -m l1trig.robust.boundacc configs/robustness_study_boundacc.yaml <step>
"""

import argparse
import csv
import json
import math
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

import numpy as np
import yaml

from l1trig.cuda.gen_header import parse_type

ARRAYS = ("bkg", "tt", "aa")
ROOT = Path(__file__).resolve().parents[3]
# satcount.cpp site order; the first three of each layer are the accumulator path
SITES = [("enc", "bias_cast"), ("enc", "product_cast"), ("enc", "partial_sum"), ("enc", "result_cast"),
         ("relu", "relu_cast"), ("dec", "bias_cast"), ("dec", "product_cast"), ("dec", "partial_sum"),
         ("dec", "result_cast"), ("relu_1", "relu_cast")]
ACC_PATH = [k for k, (_, s) in enumerate(SITES) if s in ("bias_cast", "product_cast", "partial_sum")]
LAYERS = {"enc": {"n_in": 25, "n_out": 2, "w": "w2.txt", "b": "b2.txt", "x": "x.result"},
          "dec": {"n_in": 2, "n_out": 25, "w": "w4.txt", "b": "b4.txt", "x": "relu.result"}}


def quantise(d, t):
    """ap_fixed(double) for AP_RND/AP_TRN and AP_SAT, as an exact Fraction."""
    W, I, sgn, rnd, sat = parse_type(t)
    assert sat, t
    scale = 2 ** (W - I)
    v = Fraction(d) * scale
    r = math.floor(v + Fraction(1, 2)) if rnd else math.floor(v)
    lo, hi = (-(2 ** (W - 1)), 2 ** (W - 1) - 1) if sgn else (0, 2 ** W - 1)
    return Fraction(min(max(r, lo), hi), scale)


def max_magnitude(t):
    W, I, sgn, _, _ = parse_type(t)
    lsb = Fraction(1, 2 ** (W - I))
    return Fraction(2 ** (I - 1)) if sgn else 2 ** I - lsb  # signed: |most negative|; unsigned: max


def read_weights(path):
    return [float(x) for x in Path(path).read_text().strip().split(",")]


def bound(cfg):
    src = json.load(open(cfg["dpcal_types"]))["ref"]["DP_cal"]
    net, fw = src["network_defines_h"], Path(cfg["dpcal_firmware"])
    out_net, lines, info = dict(net), [], {}
    for name, L in LAYERS.items():
        t_acc = net[f"{name}.accum"]
        W, I, _, _, _ = parse_type(t_acc)
        lsb = Fraction(1, 2 ** (W - I))
        w = [quantise(x, net[f"{name}.weight"]) for x in read_weights(fw / "weights" / L["w"])]
        b = [quantise(x, net[f"{name}.bias"]) for x in read_weights(fw / "weights" / L["b"])]
        x_t = net[L["x"]]
        xmax = max_magnitude(x_t)
        if name == "dec":  # input is a ReLU output: >= 0, so its largest magnitude is the type's maximum
            Wx, Ix, _, _, _ = parse_type(x_t)
            xmax = Fraction(2 ** (Ix - 1)) - Fraction(1, 2 ** (Wx - Ix))
        allowance = (L["n_in"] + 1) * lsb / 2
        per_neuron = [sum(abs(w[i * L["n_out"] + j]) for i in range(L["n_in"])) * xmax + abs(b[j]) + allowance
                      for j in range(L["n_out"])]
        B = max(per_neuron)
        i_bits = math.floor(math.log2(B)) + 2
        assert 2 ** (i_bits - 1) > B
        new_w = i_bits + (W - I)
        assert new_w <= 32, f"{name}: accumulator would need {new_w} bits"  # gate
        t_new = f"ap_fixed<{new_w},{i_bits},AP_RND,AP_WRAP,0>"
        out_net[f"{name}.accum"] = t_new
        info[name] = {"dpcal_accum": t_acc, "boundacc_accum": t_new, "input_type": x_t, "xmax": float(xmax),
                      "lsb_acc": float(lsb), "allowance": float(allowance), "B": float(B),
                      "B_per_neuron": [float(v) for v in per_neuron], "argmax_neuron": per_neuron.index(B),
                      "sum_abs_w_argmax": float(sum(abs(w[i * L["n_out"] + per_neuron.index(B)])
                                                    for i in range(L["n_in"]))),
                      "abs_b_argmax": float(abs(b[per_neuron.index(B)]))}
        print(name, info[name], flush=True)

    def wrap(t):
        return t.replace("AP_SAT", "AP_WRAP")

    wrapall = {k: wrap(v) for k, v in net.items()}
    types = {"ref": {
        "DP_cal_boundacc": {"network_defines_h": out_net, "score": src["score"], "bound": info},
        "DP_cal_wrapall": {"network_defines_h": wrapall,
                           "score": {**src["score"], "input_t": wrap(src["score"]["input_t"]),
                                     "xhat_t": wrap(src["score"]["xhat_t"])},
                           "note": "ablation, not a safe design: every network type AP_WRAP at DP_cal widths"}}}
    res = Path(cfg["robustness_study_results"])
    (res / "boundacc_types.json").write_text(json.dumps(types, indent=1))
    for name, d in info.items():
        lines.append(f"| {name} | {d['input_type']} | {d['xmax']} | {d['sum_abs_w_argmax']} | {d['abs_b_argmax']} | "
                     f"{d['allowance']} | {d['B']} | {d['dpcal_accum']} | {d['boundacc_accum']} |")
    (res / "boundacc_bound.md").write_text(BOUND_MD.format(table="\n".join(lines)))
    print(f"wrote {res / 'boundacc_types.json'}, {res / 'boundacc_bound.md'}")


BOUND_MD = """# DP_cal_boundacc: data-free accumulator bound (reference model)

Generated by `python -m l1trig.robust.boundacc configs/phase7_boundacc.yaml bound` (D32). No event data is used:
only the quantised DP_cal weights and biases (firmware `weights/*.txt`, cast with AP_RND / AP_SAT to the DP_cal
weight and bias types, as `ap_fixed(double)` does) and the input types.

Arithmetic of hls4ml `dense_latency` (generated firmware, see REPORT 3.8): acc = (accum_t)bias; for each input i
in order, mult_i = (accum_t)(x_i * w_i) with the product at full precision; acc = (accum_t)(acc + mult_i), the
sum exact before the assignment; result = (result_t)acc. With AP_RND each cast to accum_t rounds to the
accumulator grid as floor(v + LSB/2), an error in (-LSB/2, +LSB/2]; additions on the grid are exact.

Bound per output neuron j: |acc_j| <= |b_j| + LSB/2 + sum_i (|w_ij| |x_i| + LSB/2)
<= sum_i |w_ij| Xmax + |b_j| + (n_in + 1) LSB/2, where Xmax is the largest magnitude of the layer input type
(enc: x.result, signed, so 2^(I-1); dec: relu.result, a ReLU output >= 0, so its largest value 2^(I-1) - LSB).
The same expression bounds every partial sum (it is a sum of a subset of the same non-negative terms), so
B = max_j of it bounds the bias cast, every rounded product and every partial sum.

Accumulator: DP_cal's fractional bits and AP_RND, AP_WRAP, signed, integer bits I = floor(log2 B) + 2, so the
range is [-2^(I-1), 2^(I-1) - LSB] with 2^(I-1) > B: no cast or partial sum can overflow, so the WRAP mode never
acts and the accumulator equals the exactly rounded sum. (Even if intermediate partial sums wrapped, two's-
complement addition is exact modulo 2^W, so the final value would still be exact whenever the true final sum
fits; B bounds the partial sums too, so here nothing wraps at all.) Where DP_cal's narrower saturating
accumulator never saturates, the two give the same accumulator value, hence the same layer output.

| Layer | Input type | Xmax | sum_i abs(w) (worst neuron) | abs(b) (worst neuron) | Rounding allowance | B | DP_cal accum_t | DP_cal_boundacc accum_t |
|---|---|---|---|---|---|---|---|---|
{table}
"""


def saturation_masks(cfg):
    d = Path(cfg["satcount_dir"])
    return {p: np.fromfile(d / f"mask_{p}.u16", dtype=np.uint16) for p in ARRAYS}


def saturation(cfg):
    """Build and run satcount (Phase 4 fixed.h, unchanged) for ref DP_cal; gate: scores equal DP_cal exactly."""
    d = Path(cfg["satcount_dir"])
    d.mkdir(parents=True, exist_ok=True)
    cfg_path = d / "variants_config.yaml"
    cfg_path.write_text(yaml.safe_dump({"variants": cfg["variants"]}))
    subprocess.run([sys.executable, str(ROOT / "src/l1trig/cuda/gen_header.py"), str(cfg_path), str(d / "variants.h")],
                   check=True)
    exe = d / "satcount"
    subprocess.run(["g++", "-O2", "-std=c++17", f"-I{ROOT / 'cpp/cuda'}", f"-I{d}", str(ROOT / "cpp/robust/satcount.cpp"),
                    "-o", str(exe)], check=True)
    name = next(iter(cfg["variants"]))
    subprocess.run([str(exe), name, cfg["inputs_dir"], str(d)], check=True)
    ref = np.load(cfg["dpcal_scores"])
    gate = {p: int((np.fromfile(d / f"scores_{p}.f64") != ref[f"DP_cal__{p}"]).sum()) for p in ARRAYS}
    print("gate, score mismatches vs DP_cal:", gate, flush=True)
    assert not any(gate.values()), "satcount does not reproduce DP_cal; counters not used"
    masks = saturation_masks(cfg)
    rows = []
    for p in ARRAYS:
        ops = [int(x) for x in (d / f"ops_{p}.txt").read_text().split()]
        for k, (layer, site) in enumerate(SITES):
            rows.append({"sample": p, "layer": layer, "site": site,
                         "group": "accumulator_path" if k in ACC_PATH else site,
                         "saturation_ops": ops[k], "events_affected": int(((masks[p] >> k) & 1).sum()),
                         "n_events": int(len(masks[p]))})
        acc = np.zeros(len(masks[p]), bool)
        for k in ACC_PATH:
            acc |= ((masks[p] >> k) & 1).astype(bool)
        rows.append({"sample": p, "layer": "all", "site": "any accumulator-path saturation (S)",
                     "group": "accumulator_path", "saturation_ops": sum(ops[k] for k in ACC_PATH),
                     "events_affected": int(acc.sum()), "n_events": int(len(acc))})
    out = Path(cfg["robustness_study_results"]) / "dpcal_saturation.csv"
    with open(out, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        if r["saturation_ops"]:
            print(r)
    print(f"wrote {out}")


def compare(cfg):
    """DP_cal_boundacc (trigger_top C-sim, tree) vs DP_cal; gate: score differences only on events in S."""
    from l1trig.robust.compare_oracle import compare_pair
    from l1trig.synth.project import run_name

    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    ms = json.load(open(cfg["models_summary"]))["ref"]
    idx = dict(np.load(cfg["match_indices"]))
    ref = np.load(cfg["dpcal_scores"])
    a = {p: ref[f"DP_cal__{p}"] for p in ARRAYS}
    run = Path(cfg["csim"]["build_dir"]) / run_name("DP_cal_boundacc", 5, True)
    b = {p: np.fromfile(run / f"sse_{p}.f64") / 25 for p in ARRAYS}  # as csim.py: SSE / 25
    masks = saturation_masks(cfg)
    acc_bits = sum(1 << k for k in ACC_PATH)
    rows = compare_pair("ref", a, b, ms["float_cut_m"], ms["Kp_m_rule_b"], rcfg, idx, cfg["threshold_percentile"])
    out_rows = []
    for row in rows:
        p = row["array"]
        D, S = a[p] != b[p], (masks[p] & acc_bits) != 0
        new = {"model": "ref", "array": p, "n_events": row["n_events"], "D_score_diff": int(D.sum()),
               "S_acc_path_saturation": int(S.sum()), "D_and_S": int((D & S).sum()),
               "D_outside_S": int((D & ~S).sum()), "max_abs_score_diff": row["max_abs_score_diff"]}
        new.update({k: v for k, v in row.items() if k.startswith("mismatch_") or k.endswith("_cuts_identical")})
        out_rows.append(new)
        print(new, flush=True)
    out = Path(cfg["robustness_study_results"]) / "boundacc_vs_dpcal.csv"
    with open(out, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(out_rows[0]))
        w.writeheader()
        w.writerows(out_rows)
    print(f"wrote {out}")
    assert all(r["D_outside_S"] == 0 for r in out_rows), "gate failed: score differences outside S"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("step", choices=["bound", "saturation", "compare"])
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    if args.step == "bound":
        bound(cfg)
    elif args.step == "saturation":
        saturation(cfg)
    else:
        compare(cfg)


if __name__ == "__main__":
    main()
