"""Replay upstream's real-data AD trigger (constant menu + PD controller) with float and fixed scores.

Run: python -m l1trig.control.replay configs/phase2_replay.yaml
"""

import argparse
import csv
import json
from pathlib import Path

import h5py
import numpy as np
import yaml

from l1trig.ae.model import load_weights, score_numpy
from l1trig.hls.design_points import NETWORK_KEYS, design_point, run_scores
from l1trig.hls.sweep import load_events, network_output, profiled_bits, weight_ranges

MENUS = ("const_own", "const_float", "pd_own")


def pass_pct(values, cut):
    """Percent of values >= cut, as upstream Sing_Trigger (triggers.py:6-20)."""
    if len(values) == 0:
        return 0.0
    return 100.0 * np.sum(values >= cut) / len(values)


def replay_ad_loop(bkg, start_cut, start, chunk, kp, target, kd=0.0, signals=None):
    """Upstream's AD loop (singletrigger.py:88-190) with PD_controller2 (controllers.py:17-28).

    kp=0 gives the constant menu. signals: {name: array aligned with bkg}; each chunk uses the
    same index slice. Returns cuts and rates (%) per chunk, and per signal the per-chunk
    efficiency (%) and the running-mean cumulative efficiency, computed with upstream's expression.
    """
    signals = signals or {}
    cut, pre = start_cut, 0.0
    cuts, rates = [], []
    eff = {k: [] for k in signals}
    cum = {k: [0.0] for k in signals}  # upstream starts from a 0.0 sentinel
    for i in range(start, len(bkg), chunk):
        sl = slice(i, min(i + chunk, len(bkg)))
        rate = pass_pct(bkg[sl], cut)
        cuts.append(cut)
        rates.append(rate)
        for k, s in signals.items():
            r = pass_pct(s[sl], cut)
            eff[k].append(r)
            n = len(cum[k])
            cum[k].append(((n - 1) * cum[k][-1] + r) / n)
        err = rate - target
        cut = cut + kp * err + kd * (err - pre)
        pre = err
    return {"cuts": np.array(cuts, dtype=np.float64), "rates": np.array(rates),
            "eff": {k: np.array(v) for k, v in eff.items()}, "cum": {k: np.array(v[1:]) for k, v in cum.items()}}


def match_indices(data_npvs, sig_npvs):
    """Indices into the unmatched signal array chosen by upstream's _match_to_data
    (build_trigger_food.py:162-181, copied in l1trig.ae.validate), same RNG calls in the same order."""
    order = np.argsort(sig_npvs)
    s = sig_npvs[order]
    idx = np.empty(len(data_npvs), dtype=np.int64)
    for j, npv in enumerate(data_npvs):
        L = np.searchsorted(s, npv, side="left")
        R = np.searchsorted(s, npv, side="right")
        if L >= len(s):
            k = len(s) - 1
        elif L == R:
            k = L
        else:
            k = np.random.randint(L, R)
        idx[j] = order[k]
    return idx


def per_event_decisions(scores, cuts, start, chunk):
    """Pass/fail of every evaluated event (from start) with the cut applied to its chunk."""
    n = len(scores) - start
    cut_per_event = np.repeat(cuts, chunk)[:n]
    return scores[start:] >= cut_per_event


def sanity_check(cfg):
    """Our loop on upstream's own score02 arrays must reproduce the saved AD results exactly."""
    saved = np.load(cfg["upstream_npz"])
    with h5py.File(cfg["trigger_food"], "r") as f:
        bkg, tt, aa = f["bkg_score02"][:], f["tt_score02"][:], f["aa_score02"][:]
    fixed = saved["fixed_AD_cut"][()]
    run = {menu: replay_ad_loop(bkg, fixed, cfg["start"], cfg["chunk_size"], kp, cfg["target_pct"], cfg["kd"],
                                {"tt": tt, "aa": aa})
           for menu, kp in (("const", 0), ("pd", cfg["kp"]))}
    checks = {
        "E1": run["const"]["rates"] * 400, "E2": run["pd"]["rates"] * 400,
        "E3": run["const"]["cum"]["tt"], "E4": run["pd"]["cum"]["tt"],
        "E5": run["const"]["cum"]["aa"], "E6": run["pd"]["cum"]["aa"],
        "L_E3": run["const"]["eff"]["tt"], "L_E4": run["pd"]["eff"]["tt"],
        "L_E5": run["const"]["eff"]["aa"], "L_E6": run["pd"]["eff"]["aa"],
    }
    exact = {k: bool(np.array_equal(v, saved[k])) for k, v in checks.items()}
    out = {"exact": exact, "fixed_AD_cut": float(fixed), "n_chunks": len(run["pd"]["cuts"]),
           "final": {k: float(checks[k][-1]) for k in ("E3", "E4", "E5", "E6")},
           "saved_final": {k: float(saved[k][-1]) for k in ("E3", "E4", "E5", "E6")}}
    if not all(exact.values()):
        raise AssertionError(f"replay does not reproduce upstream's saved AD results: {out}")
    return out


def variant_scores(cfg, arrays):
    """{variant: {array: score}} with fixed score = SSE / 25 from cached network outputs."""
    base = yaml.safe_load(open(cfg["base_config"]))
    scfg = yaml.safe_load(open(cfg["sweep_config"]))
    dcfg = yaml.safe_load(open(cfg["design_points_config"]))
    dtypes = json.load(open(cfg["design_points_types"]))
    sweep_cfgs = {c["name"]: c for c in json.load(open(cfg["sweep_configs"]))}
    demo = json.load(open(cfg["sse_wrap_demo"]))["configs"]
    batch = cfg["batch_size"]

    wr = weight_ranges(cfg["weights"])
    bits = {k: v + dcfg["guard_bits"] if k in NETWORK_KEYS else v
            for k, v in profiled_bits(cfg["ranges"], wr, "realdata").items()}
    out = {}
    for name in cfg["variants"]:
        if name == "float":
            w = load_weights(cfg["weights"])
            out[name] = {p: score_numpy(X, w) for p, X in arrays.items()}
            continue
        if name.startswith("DP_"):
            net, st = design_point(scfg["wide"], bits, dcfg["points"][name], dcfg["score_stage"])
            xhat, _, _ = network_output(base, f"realdata_{name}", net, arrays, dcfg["out_dir"], batch)
            expected = dtypes[f"realdata_{name}"]["score_stage"]
        elif name == "SSE_wrap14":
            net = sweep_cfgs["wide"]["network"]
            expected = demo["cap2^14_WRAP"]["types"]
            st = {k: expected[k] for k in ("diff_t", "sq_t", "sse_t")}
            xhat, _, _ = network_output(base, "wide", net, arrays, scfg["sweep_dir"], batch)
        else:
            net, st = sweep_cfgs[name]["network"], sweep_cfgs[name]["score"]
            expected = {"input_t": net["x"]["result"], "xhat_t": net["relu_1"]["result"], **st}
            xhat, _, _ = network_output(base, name, net, arrays, scfg["sweep_dir"], batch)
        fixed, types, _ = run_scores(arrays, xhat, net, st)
        assert types == expected, f"{name}: score types {types} != {expected}"
        out[name] = fixed
        print(f"{name}: scores ready ({types['sse_t']})", flush=True)
    return out


def run_menus(cfg, scores, idx, float_const_cut=None):
    """Replays of one variant for every menu; float_const_cut=None means the variant is float."""
    bkg = scores["bkg"]
    signals = {p: scores[p][idx[p]] for p in ("tt", "aa")}
    own = float(np.percentile(bkg[slice(*cfg["calib_window"])], cfg["percentile"]))
    start_cuts = {"const_own": own, "const_float": own if float_const_cut is None else float_const_cut,
                  "pd_own": own}
    runs = {}
    for menu in MENUS:
        kp = cfg["kp"] if menu == "pd_own" else 0
        runs[menu] = replay_ad_loop(bkg, start_cuts[menu], cfg["start"], cfg["chunk_size"], kp,
                                    cfg["target_pct"], cfg["kd"], signals)
    return runs, signals


def summary_row(cfg, variant, menu, run, scores, signals, ref=None):
    """One row of replay_summary.csv; ref = (float run, float scores, float signals) for fixed variants."""
    start, chunk = cfg["start"], cfg["chunk_size"]
    khz = run["rates"] * 400
    lo, hi = cfg["rate_band_khz"]
    dec = {"bkg": per_event_decisions(scores["bkg"], run["cuts"], start, chunk)}
    dec.update({p: per_event_decisions(signals[p], run["cuts"], start, chunk) for p in ("tt", "aa")})
    row = {"variant": variant, "menu": menu, "start_cut": float(run["cuts"][0]),
           "rate_mean_khz": float(khz.mean()), "rate_std_khz": float(khz.std()),
           "rate_min_khz": float(khz.min()), "rate_max_khz": float(khz.max()),
           "frac_chunks_in_band": float(((khz >= lo) & (khz <= hi)).mean()),
           "integrated_rate_khz": 400 * 100 * float(dec["bkg"].mean()),
           "cum_tt": float(run["cum"]["tt"][-1]), "cum_aa": float(run["cum"]["aa"][-1])}
    if ref is None:
        row.update({"d_cum_tt_pp": 0.0, "d_cum_aa_pp": 0.0})
        return row
    frun, fscores, fsignals = ref
    row["d_cum_tt_pp"] = row["cum_tt"] - float(frun["cum"]["tt"][-1])
    row["d_cum_aa_pp"] = row["cum_aa"] - float(frun["cum"]["aa"][-1])
    fdec = {"bkg": per_event_decisions(fscores["bkg"], frun["cuts"], start, chunk)}
    fdec.update({p: per_event_decisions(fsignals[p], frun["cuts"], start, chunk) for p in ("tt", "aa")})
    for p in ("bkg", "tt", "aa"):
        row[f"agree_{p}"] = float((dec[p] == fdec[p]).mean())
    row["n_chunks_cut_diff_gt_1pct"] = int((np.abs(run["cuts"] - frun["cuts"]) > 0.01 * np.abs(frun["cuts"])).sum())
    return row


def kp_scan(cfg, scores, idx):
    """pd_own rows for each (variant, Kp), with the difference from float at the same Kp."""
    sc, rows, ref = cfg["kp_scan"], [], {}
    for v in sc["variants"]:
        s = scores[v]
        signals = {p: s[p][idx[p]] for p in ("tt", "aa")}
        own = float(np.percentile(s["bkg"][slice(*cfg["calib_window"])], cfg["percentile"]))
        for kp in sc["kp"]:
            run = replay_ad_loop(s["bkg"], own, cfg["start"], cfg["chunk_size"], kp, cfg["target_pct"], cfg["kd"],
                                 signals)
            row = summary_row(cfg, v, "pd_own", run, s, signals)
            row["kp"] = kp
            if v == "float":
                ref[kp] = row
            row["d_cum_tt_pp"] = row["cum_tt"] - ref[kp]["cum_tt"]
            row["d_cum_aa_pp"] = row["cum_aa"] - ref[kp]["cum_aa"]
            rows.append(row)
            print(f"kp scan {v:12s} Kp {kp:3d}  rate {row['rate_mean_khz']:.2f}+-{row['rate_std_khz']:.2f}  "
                  f"band {row['frac_chunks_in_band']:.3f}  int {row['integrated_rate_khz']:.2f}  "
                  f"TT {row['cum_tt']:.3f} ({row['d_cum_tt_pp']:+.3f})  AA {row['cum_aa']:.3f} ({row['d_cum_aa_pp']:+.3f})",
                  flush=True)
    return rows


def write_csv(path, rows):
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=keys)
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    out_dir = Path(cfg["out_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    sanity = sanity_check(cfg)
    (out_dir / "sanity_check.json").write_text(json.dumps(sanity, indent=1))
    print(f"sanity check exact over {sanity['n_chunks']} chunks: final {sanity['final']}", flush=True)

    base = yaml.safe_load(open(cfg["base_config"]))
    arrays, _, _ = load_events(base, "realdata")
    with h5py.File(cfg["trigger_food"], "r") as f:
        data_npvs = f["bkg_Npv"][:]
    np.random.seed(cfg["match_seed"])
    idx = {p: match_indices(data_npvs, arrays[p][:, 24]) for p in ("tt", "aa")}  # column 24 is NPV
    for p in ("tt", "aa"):  # upstream takes the next-higher NPV when there is no exact match
        print(f"{p}: matched NPV equals data NPV for {np.mean(arrays[p][idx[p], 24] == data_npvs):.6f} of events",
              flush=True)

    scores = variant_scores(cfg, arrays)
    for v in ("float", "DP_main"):
        assert len(scores[v]["bkg"]) == cfg["n_bkg"], f"{v} bkg length {len(scores[v]['bkg'])}"

    rows, chunks = [], {}
    fruns, fsig = run_menus(cfg, scores["float"], idx)
    float_cut = float(fruns["const_own"]["cuts"][0])
    for v in cfg["variants"]:
        runs, sig = (fruns, fsig) if v == "float" else run_menus(cfg, scores[v], idx, float_cut)
        for menu, run in runs.items():
            ref = None if v == "float" else (fruns[menu], scores["float"], fsig)
            rows.append(summary_row(cfg, v, menu, run, scores[v], sig, ref))
            r = rows[-1]
            print(f"{v:12s} {menu:11s} cut0 {r['start_cut']:.4g}  rate {r['rate_mean_khz']:.2f}+-{r['rate_std_khz']:.2f} "
                  f"[{r['rate_min_khz']:.0f},{r['rate_max_khz']:.0f}]  band {r['frac_chunks_in_band']:.3f}  "
                  f"int {r['integrated_rate_khz']:.2f}  TT {r['cum_tt']:.3f} ({r['d_cum_tt_pp']:+.3f})  "
                  f"AA {r['cum_aa']:.3f} ({r['d_cum_aa_pp']:+.3f})", flush=True)
            for key in ("cuts", "rates"):
                chunks[f"{v}__{menu}__{key}"] = run[key]
            for p in ("tt", "aa"):
                chunks[f"{v}__{menu}__cum_{p}"] = run["cum"][p]
    write_csv(out_dir / "replay_summary.csv", rows)
    np.savez(out_dir / "replay_chunks.npz", **chunks)
    write_csv(out_dir / "kp_scan.csv", kp_scan(cfg, scores, idx))

    seed_rows = []
    for path in [cfg["weights"]] + cfg["seed_weights"]:
        w = load_weights(path)
        s = {p: score_numpy(X, w) for p, X in arrays.items()}
        runs, _ = run_menus(cfg, s, idx)
        for menu in ("const_own", "pd_own"):
            run = runs[menu]
            seed_rows.append({"weights": path, "reference": path == cfg["weights"], "menu": menu,
                              "start_cut": float(run["cuts"][0]), "rate_mean_khz": float((run["rates"] * 400).mean()),
                              "cum_tt": float(run["cum"]["tt"][-1]), "cum_aa": float(run["cum"]["aa"][-1])})
            print(f"{Path(path).stem:22s} {menu:9s} cut0 {seed_rows[-1]['start_cut']:.4g} "
                  f"rate {seed_rows[-1]['rate_mean_khz']:.2f}  TT {seed_rows[-1]['cum_tt']:.3f}  "
                  f"AA {seed_rows[-1]['cum_aa']:.3f}", flush=True)
    write_csv(out_dir / "seed_replay.csv", seed_rows)
    print(f"wrote {out_dir}/sanity_check.json, replay_summary.csv, replay_chunks.npz, seed_replay.csv")


if __name__ == "__main__":
    main()
