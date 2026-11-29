"""Bit-width sweep of the reference real-data AE (hls4ml C-sim + C++ score stage) vs the float score.

Run: python -m l1trig.hls.sweep configs/precision_study_sweep.yaml
"""

import argparse
import copy
import csv
import hashlib
import json
import re
import time
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.ae.inputs import read_data, read_mc, to_X
from l1trig.ae.model import load_weights, score_numpy
from l1trig.hls import score
from l1trig.hls.convert import build_hls_model

SATURATION_PT = 1023.5
OUT_DIR = Path("results/precision_study")


def int_bits(m):
    """Signed integer bits incl. sign so that 2^(I-1) > m (same rule as ranges.json)."""
    return int(np.floor(np.log2(m))) + 2


def fx(i, f, rnd="AP_TRN", ovf="AP_WRAP"):
    return f"ap_fixed<{i + f},{i},{rnd},{ovf}>"


def width(t):
    return int(re.match(r"ap_u?fixed<(\d+)", t).group(1))


def frac(t):
    w, i = map(int, re.match(r"ap_u?fixed<(\d+),(-?\d+)", t).groups())
    return w - i


def weight_ranges(weights_path):
    w = load_weights(weights_path)
    out = {}
    for layer, (wk, bk) in {"enc": ("W1", "b1"), "dec": ("W2", "b2")}.items():
        mw, mb = float(np.abs(w[wk]).max()), float(np.abs(w[bk]).max())
        out[layer] = {"max_abs_weight": mw, "weight_int_bits": int_bits(mw), "max_abs_bias": mb, "bias_int_bits": int_bits(mb)}
    return out


def profiled_bits(ranges_path, wr, group):
    """Integer bits per tensor from ranges.json group ("realdata" or "mc") and weight ranges wr."""
    g = json.load(open(ranges_path))[group]["groups"]
    b = {
        "x": g["input"]["int_bits"], "enc": g["layer1_preact"]["int_bits"], "relu": g["layer1_relu"]["int_bits"],
        "dec": g["layer2_preact"]["int_bits"], "relu_1": g["output"]["int_bits"],
        "enc_w": wr["enc"]["weight_int_bits"], "enc_b": wr["enc"]["bias_int_bits"],
        "dec_w": wr["dec"]["weight_int_bits"], "dec_b": wr["dec"]["bias_int_bits"],
        # score stage: |diff| max = sqrt(max squared error); sq is unsigned
        "diff": int_bits(np.sqrt(g["sq_error"]["max_abs"])),
        "sq": int(np.ceil(np.log2(g["sq_error"]["max_abs"]))),
    }
    return b


def network(wide, bits, weight_f=None, act_f=None, rnd="AP_TRN", input_f=None):
    """Per-layer precisions; None means wide for that group. input_f defaults to act_f."""
    def w(key, f):
        return wide if f is None else fx(bits[key], f, rnd)

    def a(i, f):
        return wide if f is None else fx(i, f, rnd)

    return {
        "x": {"result": a(bits["x"], act_f if input_f is None else input_f)},
        "enc": {"weight": w("enc_w", weight_f), "bias": w("enc_b", weight_f),
                "accum": a(bits["enc"] + 1, act_f), "result": a(bits["enc"], act_f)},
        "relu": {"result": a(bits["relu"], act_f)},
        "dec": {"weight": w("dec_w", weight_f), "bias": w("dec_b", weight_f),
                "accum": a(bits["dec"] + 1, act_f), "result": a(bits["dec"], act_f)},
        "relu_1": {"result": a(bits["relu_1"], act_f)},
    }


def grid(cfg, bits):
    """List of (axis, name, x-value, network precisions, score-stage diff/sq/sse types)."""
    wide, sw, ax = cfg["wide"], cfg["score_wide"], cfg["axes"]
    rows = [("base", "wide", None, network(wide, bits), sw)]
    for f in ax["A"]["weight_F"]:
        rows.append(("A", f"A_wF{f}", f, network(wide, bits, weight_f=f), sw))
    for f in ax["B"]["act_F"]:
        rows.append(("B", f"B_aF{f}", f, network(wide, bits, act_f=f), sw))
    for fw in ax["C"]["weight_F"]:
        for fa in ax["C"]["act_F"]:
            rows.append(("C", f"C_wF{fw}_aF{fa}", None, network(wide, bits, weight_f=fw, act_f=fa), sw))
    v = ax["C"]["rounding_variant"]
    rows.append(("C", f"C_wF{v['weight_F']}_aF{v['act_F']}_RND", None,
                 network(wide, bits, weight_f=v["weight_F"], act_f=v["act_F"], rnd=v["rounding"]), sw))
    d = ax["D"]

    def score_types(f, cap):
        return {"diff_t": fx(bits["diff"], f), "sq_t": f"ap_ufixed<{bits['sq'] + f},{bits['sq']},AP_TRN,AP_SAT>",
                "sse_t": f"ap_ufixed<{cap + f},{cap},AP_TRN,AP_SAT>"}

    for f in d["F"]:
        rows.append(("D", f"D_F{f}", f, network(wide, bits), score_types(f, d["wide_cap_log2"])))
    for cap in d["cap_log2"] + [d["wide_cap_log2"]]:
        rows.append(("D_cap", f"D_cap2^{cap}", cap, network(wide, bits), score_types(d["F_for_caps"], cap)))
    e = ax["E"]
    for minus in e["int_bits_minus"]:
        for ovf in e["overflow"]:
            net = network(wide, bits)
            net["enc"]["result"] = fx(bits["enc"] - minus, e["frac_bits"], ovf=ovf)
            net["relu"]["result"] = fx(bits["relu"] - minus, e["frac_bits"], ovf=ovf)
            rows.append(("E", f"E_minus{minus}_{ovf[3:]}", minus, net, sw))
    return rows


def load_events(base, group="realdata"):
    """Trigger_food bkg of the group (aligned) + unmatched TT_1, HToAATo4B, read with the group's reader."""
    v = yaml.safe_load(open(base["ae_config"]))["validation"][group]
    reader = read_mc if group == "mc" else read_data
    arrays, lead_pt, n_sat = {}, {}, {}
    for p in ("bkg", "tt", "aa"):
        jets, ht, npv = reader(v[p])
        if p == "bkg":
            with h5py.File(v["trigger_food"], "r") as f:
                assert np.array_equal(f["bkg_ht"][:], ht) and np.array_equal(f["bkg_Npv"][:], npv.astype(np.float32))
        arrays[p] = to_X(jets, npv)
        lead_pt[p] = jets[:, 0, 2].copy()
        n_sat[p] = (jets[:, :, 2] == SATURATION_PT).sum(axis=1)
    return arrays, lead_pt, n_sat


def network_output(base, name, precision, arrays, sweep_dir, batch):
    """xhat per array, cached as int32 = xhat * 2^F_out (exact); returns (xhat dict, compile s, predict s)."""
    cache = Path(sweep_dir) / "cache" / f"{name}.npz"
    f_out = frac(precision["relu_1"]["result"])
    if cache.exists():
        with np.load(cache) as c:
            return {p: c[p].astype(np.float64) / 2.0**f_out for p in arrays}, 0.0, 0.0
    cfg = copy.deepcopy(base)
    cfg["precision"] = precision
    cfg["output_dir"] = str(Path(sweep_dir) / name)
    t0 = time.time()
    _, hls_model = build_hls_model(cfg)
    t_compile = time.time() - t0
    out, t_pred = {}, 0.0
    for p, X in arrays.items():
        xhat = np.empty(X.shape)
        for i in range(0, len(X), batch):
            t0 = time.time()
            xhat[i : i + batch] = hls_model.predict(X[i : i + batch].astype(np.float64))
            t_pred += time.time() - t0
        out[p] = xhat
    ints = {p: np.round(x * 2.0**f_out) for p, x in out.items()}
    for p in out:
        assert np.all(np.abs(ints[p]) < 2**31) and np.array_equal(ints[p] / 2.0**f_out, out[p]), f"cache not exact for {name}/{p}"
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.savez(cache, **{p: v.astype(np.int32) for p, v in ints.items()})
    return out, t_compile, t_pred


def score_lib(types):
    key = hashlib.md5(json.dumps(types, sort_keys=True).encode()).hexdigest()[:10]
    return score.load(score.build(types, Path("build/hls/score") / key))


def metrics(fscore, fixed, thr, q):
    """One row of metrics; fscore/fixed are dicts of per-array float score and fixed SSE/25."""
    row = {}
    thr_fixed = float(np.percentile(fixed["bkg"], q))
    row["thr_fixed_matched"] = thr_fixed
    for p in ("bkg", "tt", "aa"):
        fp, xp = fscore[p] > thr, fixed[p] > thr  # fixed rule SSE > 25*thr is the same as SSE/25 > thr
        flips = fp != xp
        row[f"{p}_flips"] = int(flips.sum())
        row[f"{p}_flip_max_dist"] = float(np.abs(fscore[p][flips] - thr).max()) if flips.any() else ""
        row[f"{p}_collapse"] = int((fixed[p] <= 0.5 * fscore[p]).sum())
        if p == "bkg":
            row["bkg_rate_khz_fixed"] = 400 * 100 * float(xp.mean())
            row["bkg_rate_khz_float"] = 400 * 100 * float(fp.mean())
            row["bkg_rate_khz_matched"] = 400 * 100 * float((fixed[p] > thr_fixed).mean())
        else:
            matched = 100 * float((fixed[p] > thr_fixed).mean())
            ref = 100 * float(fp.mean())
            row[f"{p}_pass_matched"] = matched
            row[f"{p}_delta_pp"] = matched - ref
    return row


def worst_events(fscore, fixed, lead_pt, n_sat, n=10):
    """Top n events over all arrays by |float - fixed| score, plus counts of fixed > 2 x float."""
    cand = []
    for p in fscore:
        d = np.abs(fscore[p] - fixed[p])
        for i in np.argsort(d)[::-1][:n]:
            cand.append((float(d[i]), p, int(i)))
    cand.sort(reverse=True)
    top = [{"array": p, "row": i, "float_score": float(fscore[p][i]), "fixed_score": float(fixed[p][i]),
            "leading_jet_pt": float(lead_pt[p][i]), "n_saturated_jets": int(n_sat[p][i])} for _, p, i in cand[:n]]
    return {"top_abs_diff": top, "n_fixed_gt_2x_float": {p: int((fixed[p] > 2 * fscore[p]).sum()) for p in fscore}}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    base = yaml.safe_load(open(cfg["base_config"]))
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    wr = weight_ranges(base["weights"])
    (OUT_DIR / "weight_ranges.json").write_text(json.dumps(wr, indent=1))
    print("weight ranges:", wr, flush=True)
    bits = profiled_bits(cfg["ranges"], wr, "realdata")
    print("profiled integer bits:", bits, flush=True)
    rows = grid(cfg, bits)
    (OUT_DIR / "sweep_configs.json").write_text(json.dumps(
        [{"axis": a, "name": n, "x": x, "network": net, "score": st} for a, n, x, net, st in rows], indent=1))

    arrays, lead_pt, n_sat = load_events(base)
    w = load_weights(base["weights"])
    fscore = {p: score_numpy(X, w) for p, X in arrays.items()}
    q = cfg["threshold_percentile"]
    thr = float(np.percentile(fscore["bkg"], q))
    print(f"float threshold {thr:.6g}; events {sum(len(a) for a in arrays.values())}", flush=True)

    results, worst = [], {}
    for axis, name, x, net, st in rows:
        t0 = time.time()
        xhat, t_compile, t_pred = network_output(base, name if axis not in ("D", "D_cap") else "wide", net,
                                                 arrays, cfg["sweep_dir"], cfg["batch_size"])
        types = {"input_t": net["x"]["result"], "xhat_t": net["relu_1"]["result"], **st}
        lib = score_lib(types)
        t1 = time.time()
        fixed = {p: score.sse(lib, arrays[p], xhat[p]) / 25 for p in arrays}
        t_score = time.time() - t1
        row = {"axis": axis, "name": name, "x": x if x is not None else ""}
        row.update(metrics(fscore, fixed, thr, q))
        row["mult_operand_bits_proxy"] = max(width(net["x"]["result"]) + width(net["enc"]["weight"]),
                                             width(net["relu"]["result"]) + width(net["dec"]["weight"]))
        row.update({"compile_s": round(t_compile, 1), "predict_s": round(t_pred, 1),
                    "score_s": round(t_score, 1), "total_s": round(time.time() - t0, 1)})
        results.append(row)
        print(f"{name:20s} flips {row['bkg_flips']}/{row['tt_flips']}/{row['aa_flips']}  "
              f"bkg {row['bkg_rate_khz_fixed']:.2f} kHz  dTT {row['tt_delta_pp']:+.3f}  dAA {row['aa_delta_pp']:+.3f}  "
              f"collapse {row['bkg_collapse']}/{row['tt_collapse']}/{row['aa_collapse']}  {row['total_s']}s", flush=True)
        if axis == "E":
            worst[name] = worst_events(fscore, fixed, lead_pt, n_sat)

    with open(OUT_DIR / "sweep.csv", "w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(results[0].keys()))
        writer.writeheader()
        writer.writerows(results)
    (OUT_DIR / "sweep_axisE_worst.json").write_text(json.dumps({"float_threshold": thr, "worst": worst}, indent=1))
    print(f"wrote {OUT_DIR / 'sweep.csv'}, sweep_configs.json, weight_ranges.json, sweep_axisE_worst.json")


if __name__ == "__main__":
    main()
