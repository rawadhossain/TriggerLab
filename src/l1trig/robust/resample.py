"""Phase 7 resampling for one model (docs/PROTOCOL_robustness_study.md Section 6, amendments 1-3).

sigma_cal (static): background-only resamples, float, original signal events (the margin).
dQuant (static): joint resamples of bkg, TT, AA, same indices for float and every variant.
PD: within-chunk resampling of positions in chunk order (bkg and the position-aligned matched
TT/AA), start cut from each variant's resampled calibration window, rules (a) Kp=15 and (b) Kp_m.
Run: python -m l1trig.robust.resample configs/robustness_study_stats.yaml <model>
"""

import argparse
import json
import time
from pathlib import Path

import numpy as np
import yaml

from l1trig.control.replay import replay_ad_loop

ARRAYS = ("bkg", "tt", "aa")


def pct(x, q):
    return float(np.percentile(x, q))


def static_estimate(f, v, ib, it, ia, fc, q):
    """(rate, tt_matched, aa_matched) variant - float on the given indices (Phase 1B rules)."""
    fb, vb = f["bkg"][ib], v["bkg"][ib]
    # same expression order as sweep.metrics, so the original-event estimates equal Step 2a bit for bit
    rate = 400 * 100 * float((vb > fc).mean()) - 400 * 100 * float((fb > fc).mean())
    cf, cv = pct(fb, q), pct(vb, q)
    tt = 100 * float((v["tt"][it] > cv).mean()) - 100 * float((f["tt"][it] > cf).mean())
    aa = 100 * float((v["aa"][ia] > cv).mean()) - 100 * float((f["aa"][ia] > cf).mean())
    return rate, tt, aa


def pd_final(s, pos, rcfg, q, kps):
    """Final cumulative TT/AA [%] for each Kp, own start cut from the resampled calibration window."""
    b = s["bkg"][pos]
    sig = {"tt": s["tt_m"][pos], "aa": s["aa_m"][pos]}
    cut0 = pct(b[slice(*rcfg["calib_window"])], q)
    out = []
    for kp in kps:
        r = replay_ad_loop(b, cut0, rcfg["start"], rcfg["chunk_size"], kp, rcfg["target_pct"], rcfg["kd"], sig)
        out.append((float(r["cum"]["tt"][-1]), float(r["cum"]["aa"][-1])))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("config")
    ap.add_argument("model")
    ap.add_argument("--B", type=int, default=None, help="override B (timing tests only)")
    ap.add_argument("--out-dir", default=None, help="override resample_dir (timing tests only)")
    args = ap.parse_args()
    cfg = yaml.safe_load(open(args.config))
    vcfg = yaml.safe_load(open(cfg["variants_config"]))
    rcfg = yaml.safe_load(open(cfg["replay_config"]))
    ms = json.load(open(cfg["models_summary"]))[args.model]
    q, B = cfg["threshold_percentile"], args.B or cfg["B"]
    mi = list(vcfg["models"]).index(args.model)
    idx = dict(np.load(cfg["match_indices"]))
    raw = np.load(Path(cfg["scores_dir"]) / f"{args.model}.npz")
    names = ["float"] + cfg["variants"]
    s = {v: {p: raw[f"{v}__{p}"] for p in ARRAYS} for v in names}
    for v in names:
        s[v]["tt_m"], s[v]["aa_m"] = s[v]["tt"][idx["tt"]], s[v]["aa"][idx["aa"]]
    f = s["float"]
    fc = ms["float_cut_m"]
    kps = (rcfg["kp"], ms["Kp_m_rule_b"])
    n = {p: len(f[p]) for p in ARRAYS}
    out = {}
    t0 = time.time()

    # sigma_cal (static): background-only resamples of the float model, original signal events
    rng = np.random.default_rng([cfg["base_seed"], mi, cfg["streams"]["sigma_cal"]])
    cut0 = {"orig": pct(f["bkg"], q)}
    sel0 = {p: f[p] > cut0["orig"] for p in ARRAYS}
    eff0 = {p: 100 * float(sel0[p].mean()) for p in ("tt", "aa")}
    cal = {"rate": [], "tt_matched": [], "aa_matched": [], "jff_bkg": [], "jff_tt": [], "jff_aa": []}
    for _ in range(B):
        fb = f["bkg"][rng.integers(n["bkg"], size=n["bkg"])]
        cal["rate"].append(400 * 100 * float((fb > fc).mean()))
        c = pct(fb, q)
        for p in ("tt", "aa"):
            cal[f"{p}_matched"].append(100 * float((f[p] > c).mean()) - eff0[p])
        for p in ARRAYS:
            sel = f[p] > c
            cal[f"jff_{p}"].append(float((sel & sel0[p]).sum() / (sel | sel0[p]).sum()))
    out.update({f"sigma_cal__{k}": np.array(v) for k, v in cal.items()})

    # point estimates on the original events
    ident = {p: np.arange(n[p]) for p in ARRAYS}
    pos0 = np.arange(n["bkg"])
    pd_f0 = pd_final(f, pos0, rcfg, q, kps)
    for v in cfg["variants"]:
        r, tt, aa = static_estimate(f, s[v], ident["bkg"], ident["tt"], ident["aa"], fc, q)
        pd_v0 = pd_final(s[v], pos0, rcfg, q, kps)
        est = {"rate": r, "tt_matched": tt, "aa_matched": aa,
               "pd_a_tt": pd_v0[0][0] - pd_f0[0][0], "pd_a_aa": pd_v0[0][1] - pd_f0[0][1],
               "pd_b_tt": pd_v0[1][0] - pd_f0[1][0], "pd_b_aa": pd_v0[1][1] - pd_f0[1][1]}
        out.update({f"est__{v}__{k}": np.array(val) for k, val in est.items()})

    # dQuant (static): joint resamples, same indices for float and every variant
    rng = np.random.default_rng([cfg["base_seed"], mi, cfg["streams"]["static"]])
    stat = {v: {"rate": [], "tt_matched": [], "aa_matched": []} for v in cfg["variants"]}
    for _ in range(B):
        ib, it, ia = (rng.integers(n[p], size=n[p]) for p in ARRAYS)
        for v in cfg["variants"]:
            r, tt, aa = static_estimate(f, s[v], ib, it, ia, fc, q)
            stat[v]["rate"].append(r)
            stat[v]["tt_matched"].append(tt)
            stat[v]["aa_matched"].append(aa)
    t_static = time.time() - t0

    # PD: within-chunk paired resampling in chunk order
    rng = np.random.default_rng([cfg["base_seed"], mi, cfg["streams"]["pd"]])
    chunk = rcfg["chunk_size"]
    pd = {v: {k: [] for k in ("pd_a_tt", "pd_a_aa", "pd_b_tt", "pd_b_aa")} for v in cfg["variants"]}
    pd_float = {k: [] for k in ("pd_a_tt", "pd_a_aa", "pd_b_tt", "pd_b_aa")}
    for _ in range(B):
        pos = np.arange(n["bkg"])
        for i in range(0, n["bkg"], chunk):
            m = min(chunk, n["bkg"] - i)
            pos[i: i + m] = i + rng.integers(m, size=m)
        ff = pd_final(f, pos, rcfg, q, kps)
        for j, rule in enumerate(("pd_a", "pd_b")):
            pd_float[f"{rule}_tt"].append(ff[j][0])
            pd_float[f"{rule}_aa"].append(ff[j][1])
        for v in cfg["variants"]:
            vv = pd_final(s[v], pos, rcfg, q, kps)
            for j, rule in enumerate(("pd_a", "pd_b")):
                pd[v][f"{rule}_tt"].append(vv[j][0] - ff[j][0])
                pd[v][f"{rule}_aa"].append(vv[j][1] - ff[j][1])
    out.update({f"sigma_cal__{k}": np.array(v) for k, v in pd_float.items()})  # SD taken in criterion.py
    for v in cfg["variants"]:
        out.update({f"dq__{v}__{k}": np.array(val) for k, val in {**stat[v], **pd[v]}.items()})

    d = Path(args.out_dir or cfg["resample_dir"])
    d.mkdir(parents=True, exist_ok=True)
    np.savez(d / f"{args.model}.npz", **out)
    meta = {"model": args.model, "model_index": mi, "B": B, "base_seed": cfg["base_seed"], "streams": cfg["streams"],
            "seconds_static": t_static, "seconds_total": time.time() - t0}
    (d / f"{args.model}.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta), flush=True)


if __name__ == "__main__":
    main()
