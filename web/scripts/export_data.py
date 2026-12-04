"""Export compact JSON for the TriggerLab website from repository outputs.

Reads results/ (and one build/ file, flagged in the manifest), writes only to web/public/data/.
Every number shown on the site comes from here. Checks fail loudly if a derived value does not
reproduce the committed number it stands for.

Run from the repo root: conda run -n l1trig python web/scripts/export_data.py
"""

import csv
import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

import numpy as np
import yaml

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "web" / "public" / "data"
SCRIPT = "web/scripts/export_data.py"
GITHUB = "https://github.com/rawadhossain/TriggerLab"
# Whitespace is collapsed so line wrapping in the report does not break a phrase.
REPORT = " ".join((REPO / "docs" / "REPORT.md").read_text().split())

MANIFEST = {}


# ---------- small helpers ----------

def git(*args):
    return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True)


def committed(path):
    return git("ls-files", "--error-unmatch", path).returncode == 0


def sha256(path):
    h = hashlib.sha256()
    with open(REPO / path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def num(s):
    """CSV cell to int, float, bool or None."""
    if s in ("", None):
        return None
    if s in ("True", "False"):
        return s == "True"
    try:
        return int(s)
    except ValueError:
        pass
    try:
        return float(s)
    except ValueError:
        return s


def read_csv(path):
    with open(REPO / path, newline="") as f:
        return [{k: num(v) for k, v in row.items()} for row in csv.DictReader(f)]


def read_json(path):
    return json.loads((REPO / path).read_text())


def rnd(x, n):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    return round(float(x), n)


def expect(label, got, want, tol=0.0):
    """Fail with a labelled message if got differs from want by more than tol."""
    if isinstance(want, (int, float)) and not isinstance(want, bool):
        ok = abs(got - want) <= tol
    else:
        ok = got == want
    if not ok:
        raise ValueError(f"check failed: {label}: got {got!r}, expected {want!r} (tol {tol})")


def write(name, data, sources, producer=None):
    """Write web/public/data/<name> deterministically and record its sources in the manifest."""
    OUT.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False)
    (OUT / name).write_text(text + "\n")
    entry = {"sources": [{"path": p, "sha256": sha256(p), "committed": committed(p),
                          "url": f"{GITHUB}/blob/{HEAD}/{p}" if committed(p) else None} for p in sources],
             "bytes": len(text) + 1,
             "output_sha256": hashlib.sha256((text + "\n").encode()).hexdigest()}
    if producer:
        entry["producer"] = producer
    MANIFEST[name] = entry


def row(rows, **match):
    hits = [r for r in rows if all(r[k] == v for k, v in match.items())]
    if len(hits) != 1:
        raise ValueError(f"expected one row for {match}, found {len(hits)}")
    return hits[0]


HEAD = git("rev-parse", "HEAD").stdout.strip()


# ---------- headline numbers (every number in the narrative copy) ----------

HEADLINE = {}


def headline(key, value, display, unit, source, phrase=None):
    """One number cited in the copy. phrase, when given, must appear verbatim (whitespace collapsed) in docs/REPORT.md."""
    if phrase is not None and " ".join(phrase.split()) not in REPORT:
        raise ValueError(f"check failed: headline {key}: phrase {phrase!r} not found in docs/REPORT.md")
    HEADLINE[key] = {"value": value, "display": display, "unit": unit, "source": source,
                     "report_phrase": phrase}


# ---------- section 2: score distributions for the threshold slider ----------

def score_hist():
    """Survival counts (score > edge, strict) on a log grid plus the exact float-cut anchor.

    Source is build-only (build/robustness_study/scores/ref.npz, reference model float scores); the checks
    tie it to committed numbers in results/precision_study/design_points.csv and results/hardware_flow/csim_summary.json.
    """
    src = "build/robustness_study/scores/ref.npz"
    dp_csv = "results/precision_study/design_points.csv"
    z = np.load(REPO / src)
    s = {k: z[f"float__{k}"] for k in ("bkg", "tt", "aa")}
    dp = row(read_csv(dp_csv), model="realdata", name="DP_main")
    cut = dp["float_threshold"]
    csim = read_json("results/hardware_flow/csim_summary.json")["events"]
    for k in s:
        expect(f"ref.npz float__{k} event count = csim_summary events.{k}", len(s[k]), csim[k]["events"])
    expect("ref.npz float bkg p99.75 = design_points float_threshold", float(np.percentile(s["bkg"], 99.75)), cut, 1e-3)

    n_bkg = int((s["bkg"] > cut).sum())
    rate = 40000.0 * n_bkg / len(s["bkg"])
    expect("rate at float cut [kHz] = design_points bkg_rate_khz_float", rate, dp["bkg_rate_khz_float"], 1e-9)
    tt = 100.0 * (s["tt"] > cut).mean()
    aa = 100.0 * (s["aa"] > cut).mean()
    expect("TT pass % at float cut = DP_main tt_pass_matched - tt_delta_pp", tt, dp["tt_pass_matched"] - dp["tt_delta_pp"], 1e-9)
    expect("AA pass % at float cut = DP_main aa_pass_matched - aa_delta_pp", aa, dp["aa_pass_matched"] - dp["aa_delta_pp"], 1e-9)

    # 80 edges per decade from 1 to 1e5, rounded to 4 significant digits; counts use the rounded edges,
    # so every value the slider can show is an exact count at the edge it displays.
    edges = sorted({float(f"{e:.4g}") for e in np.logspace(0, 5, 401)} | {cut})
    e = np.array(edges)
    survival = {k: [int(v) for v in len(a) - np.searchsorted(np.sort(a), e, side="right")] for k, a in s.items()}
    i = edges.index(cut)
    expect("survival bkg at anchor = n_bkg", survival["bkg"][i], n_bkg)

    # density histogram for drawing only (60 log bins)
    bins = np.logspace(0, 5, 61)
    hist = {k: [int(v) for v in np.histogram(np.clip(a, 1, 1e5), bins=bins)[0]] for k, a in s.items()}

    write("score_hist.json", {
        "sample": "precision-study unmatched evaluation set: real-data background (Run 283408), TT, HToAATo4B",
        "rule": "pass = score > cut (strict, precision-study rule); static cut, not the PD replay",
        "model": "reference float autoencoder (float model)",
        "n": {k: len(a) for k, a in s.items()},
        "edges": edges, "survival": survival, "anchor_index": i, "float_cut": cut,
        "hist_bins": [float(f"{b:.4g}") for b in bins], "hist": hist,
        "rate_khz_per_event": 40000.0 / len(s["bkg"]),
    }, [src, dp_csv, "results/hardware_flow/csim_summary.json"], producer={
        "command": "python -m l1trig.robust.run_variants configs/robustness_study_variants.yaml",
        "code": "src/l1trig/robust/run_variants.py",
        "config": "configs/robustness_study_variants.yaml",
        "weights": "results/float_model/ae_realdata.npz",
        "inputs": "data/raw/ (Zenodo 10.5281/zenodo.17399948, not in git)",
        "arrays": ["float__bkg", "float__tt", "float__aa"],
        "regenerate_at_commit": HEAD,
        "note": "build-only source; the derived survival table is the committed export. "
                "regenerate_at_commit is the commit this export was made at, not the commit that produced ref.npz",
    })
    headline("slider_float_tt_pass_pct", rnd(tt, 4), f"{tt:.2f}", "%", dp_csv + " (derived: tt_pass_matched - tt_delta_pp)")
    headline("slider_float_aa_pass_pct", rnd(aa, 4), f"{aa:.2f}", "%", dp_csv + " (derived: aa_pass_matched - aa_delta_pp)")


# ---------- section 5: PD replay chunk by chunk ----------

def replay():
    src, summ_csv = "results/adaptive_replay/replay_chunks.npz", "results/adaptive_replay/replay_summary.csv"
    z = np.load(REPO / src)
    summ = read_csv(summ_csv)
    out = {}
    for v in ("float", "DP_main", "SSE_wrap14"):
        p = f"{v}__pd_own__"
        rate = z[p + "rates"] * 400  # percent of 40 MHz -> kHz, as src/l1trig/control/plot.py
        sr = row(summ, variant=v, menu="pd_own")
        expect(f"{v} pd_own chunks", len(rate), 74)
        expect(f"{v} pd_own mean rate_khz = replay_summary rate_mean_khz", float(rate.mean()), sr["rate_mean_khz"], 1e-9)
        expect(f"{v} pd_own final cum_tt = replay_summary cum_tt", float(z[p + "cum_tt"][-1]), sr["cum_tt"], 1e-9)
        expect(f"{v} pd_own final cum_aa = replay_summary cum_aa", float(z[p + "cum_aa"][-1]), sr["cum_aa"], 1e-9)
        out[v] = {"rate_khz": [rnd(x, 3) for x in rate], "cut": [rnd(x, 4) for x in z[p + "cuts"]],
                  "cum_tt": [rnd(x, 4) for x in z[p + "cum_tt"]], "cum_aa": [rnd(x, 4) for x in z[p + "cum_aa"]],
                  "rate_mean_khz": rnd(sr["rate_mean_khz"], 4), "d_cum_tt_pp": rnd(sr["d_cum_tt_pp"], 4),
                  "d_cum_aa_pp": rnd(sr["d_cum_aa_pp"], 4)}
    f, w = z["float__pd_own__cuts"], z["SSE_wrap14__pd_own__cuts"]
    n_moved = int((np.abs(w - f) > 0.01 * np.abs(f)).sum())
    expect("SSE_wrap14 pd_own chunks with cut differing >1% from float = n_chunks_cut_diff_gt_1pct",
           n_moved, row(summ, variant="SSE_wrap14", menu="pd_own")["n_chunks_cut_diff_gt_1pct"])
    expect("SSE_wrap14 pd_own d_cum_tt_pp (rounded) = -11.919", rnd(out["SSE_wrap14"]["d_cum_tt_pp"], 3), -11.919)
    write("replay.json", {"chunks": len(out["float"]["rate_khz"]), "events_per_chunk": yaml.safe_load((REPO / "configs/adaptive_replay.yaml").read_text())["chunk_size"], "menu": "pd_own (PD controller, Kp = 15, own start cut)",
                          "series": out, "wrap14_chunks_cut_moved_gt_1pct": n_moved}, [src, summ_csv])

    fl, dm, wr = (row(summ, variant=v, menu="pd_own") for v in ("float", "DP_main", "SSE_wrap14"))
    headline("float_pd_rate_mean_khz", rnd(fl["rate_mean_khz"], 4), f"{fl['rate_mean_khz']:.2f}", "kHz", summ_csv, "81.80 kHz")
    n_chunks = len(z["float__pd_own__rates"])
    headline("replay_chunks", n_chunks, str(n_chunks), "chunks", src, f"{n_chunks} chunks of 20,000")
    chunk = yaml.safe_load((REPO / "configs/adaptive_replay.yaml").read_text())["chunk_size"]
    headline("replay_events_per_chunk", chunk, f"{chunk:,}", "events", "configs/adaptive_replay.yaml",
             f"{n_chunks} chunks of {chunk:,}")
    headline("wrap14_cut_moved_chunks", n_moved, str(n_moved), "chunks", summ_csv + " (n_chunks_cut_diff_gt_1pct)")
    headline("wrap14_pd_rate_mean_khz", rnd(wr["rate_mean_khz"], 4), f"{wr['rate_mean_khz']:.2f}", "kHz", summ_csv,
             f"mean {wr['rate_mean_khz']:.2f} kHz against {fl['rate_mean_khz']:.2f} kHz for float")
    headline("wrap14_pd_loss_tt_pp", rnd(-wr["d_cum_tt_pp"], 4), f"{-wr['d_cum_tt_pp']:.3f}", "pp", summ_csv,
             f"loses {-wr['d_cum_tt_pp']:.3f} pp TT under the\n  PD controller")
    headline("float_pd_cum_tt_pct", rnd(fl["cum_tt"], 4), f"{fl['cum_tt']:.3f}", "%", summ_csv,
             f"{fl['cum_tt']:.3f} / {fl['cum_aa']:.3f} % cumulative TT / AA")
    headline("float_pd_cum_aa_pct", rnd(fl["cum_aa"], 4), f"{fl['cum_aa']:.3f}", "%", summ_csv)
    headline("dp_main_pd_dtt_pp", rnd(dm["d_cum_tt_pp"], 4), f"{dm['d_cum_tt_pp']:.3f}", "pp", summ_csv,
             f"dTT / dAA {dm['d_cum_tt_pp']:.3f} / {dm['d_cum_aa_pp']:.3f} pp")
    headline("dp_main_pd_daa_pp", rnd(dm["d_cum_aa_pp"], 4), f"{dm['d_cum_aa_pp']:.3f}", "pp", summ_csv)


def wrap_examples():
    """Real events whose score wraps under a wrapping SSE of 18 bits with 14 integer bits (precision-study demo, wide network)."""
    src = "results/precision_study/sse_wrap_demo.json"
    c = read_json(src)["configs"]["cap2^14_WRAP"]
    expect("sse_wrap_demo cap2^14_WRAP tt_delta_pp (rounded) = -11.907", rnd(c["metrics"]["tt_delta_pp"], 3), -11.907)
    write("wrap_examples.json", {
        "context": "precision-study demo at the matched cut, wide network + wrapping SSE of 18 bits with 14 integer bits; not the PD replay",
        "sse_t": c["types"]["sse_t"], "tt_delta_pp_matched": rnd(c["metrics"]["tt_delta_pp"], 4),
        "events": [{"sample": e["array"], "float_score": rnd(e["float_score"], 3), "fixed_score": rnd(e["fixed_score"], 3),
                    "leading_jet_pt": rnd(e["leading_jet_pt"], 2), "n_saturated_jets": e["n_saturated_jets"]}
                   for e in c["top_abs_diff"]],
    }, [src])


# ---------- sections 6 and hero: design points and hardware ----------

def design_points():
    src = "results/precision_study/design_points.csv"
    dp = row(read_csv(src), model="realdata", name="DP_main")
    headline("float_cut", rnd(dp["float_threshold"], 4), f"{dp['float_threshold']:.3f}", "", src, "192.823")
    headline("float_rate_khz_float_cut", rnd(dp["bkg_rate_khz_float"], 4), f"{dp['bkg_rate_khz_float']:.2f}", "kHz", src,
             f"Background rate at the float cut {dp['bkg_rate_khz_fixed']:.2f} kHz")
    headline("dp_main_matched_dtt_pp", rnd(dp["tt_delta_pp"], 4), f"{dp['tt_delta_pp']:.3f}", "pp", src,
             f"matched-rate dTT / dAA {dp['tt_delta_pp']:.3f} / {dp['aa_delta_pp']:.3f} pp")
    headline("dp_main_matched_daa_pp", rnd(dp["aa_delta_pp"], 4), f"{dp['aa_delta_pp']:.3f}", "pp", src)

    s1 = read_json("results/robustness_study/step1_checks.json")["f_selected_set_overlap"]["bkg"]
    s1src = "results/robustness_study/step1_checks.json"
    expect("bkg flips = dropped + added", s1["flips"], s1["lost"] + s1["gained"])
    headline("dp_main_bkg_changed", s1["flips"], str(s1["flips"]), "events", s1src, f"({s1['flips']} decisions change")
    headline("float_bkg_selected", s1["n_selected_float"], str(s1["n_selected_float"]), "events", s1src,
             f"float selects {s1['n_selected_float']} background events")
    headline("dp_main_bkg_dropped", s1["lost"], str(s1["lost"]), "events", s1src, f"drops {s1['lost']} of them")
    headline("dp_main_bkg_added", s1["gained"], str(s1["gained"]), "events", s1src, f"adds {s1['gained']} others")


def hardware():
    synth_csv, viv_csv, hier_csv = "results/hardware_flow/synth_summary.csv", "results/hardware_flow/vivado_summary.csv", "results/hardware_flow/vivado_hierarchy.csv"
    cosim_json = "results/hardware_flow/cosim_summary.json"
    synth, viv, hier = read_csv(synth_csv), read_csv(viv_csv), read_csv(hier_csv)
    cosim = read_json(cosim_json)
    seq, tree = row(synth, run="p5_DP_main_5ns"), row(synth, run="p5_DP_main_tree_5ns")
    expect("DP_main sequential 5 ns latency cycles", seq["latency_cycles"], 21)
    expect("DP_main tree 5 ns latency cycles", tree["latency_cycles"], 10)
    expect("DP_main sequential score stage cycles", seq["score_latency_cycles"], 14)
    expect("DP_main tree score stage cycles", tree["score_latency_cycles"], 3)
    runs = []
    for s in synth:
        v = row(viv, run=s["run"])
        runs.append({"run": s["run"], "point": s["point"], "score_stage": s["score_stage"], "clock_ns": s["clock_ns"],
                     "latency_cycles": s["latency_cycles"], "latency_ns": s["latency_ns"], "ii": s["ii"],
                     "network_cycles": s["network_latency_cycles"], "score_cycles": s["score_latency_cycles"],
                     "hls_lut": s["LUT"], "synth_lut": v["synth_LUT"], "synth_ff": v["synth_FF"], "synth_dsp": v["synth_DSP"],
                     "route_wns_ns": v["route_WNS_ns"], "route_fmax_mhz": v["route_fmax_mhz"]})
    write("hardware.json", {
        "part": "xcku5p-ffvb676-2-e", "note": "HLS C synthesis + Vivado out-of-context; estimates, not hardware",
        "runs": runs, "modules": hier,
        "cosim": {r: {"vectors": c["rtl_values"], "mismatches": c["rtl_vs_csim_mismatches"],
                      "latency": int(c["cosim_report"]["latency_max"]), "ii": int(c["cosim_report"]["ii_max"])}
                  for r, c in cosim["runs"].items()},
        "cosim_selection": cosim["selection"],
    }, [synth_csv, viv_csv, hier_csv, cosim_json])

    headline("seq_latency_cycles", seq["latency_cycles"], str(seq["latency_cycles"]), "cycles", synth_csv, "21 cycles (105 ns) to 10 cycles (50 ns)")
    headline("seq_latency_ns", seq["latency_ns"], f"{seq['latency_ns']:.0f}", "ns", synth_csv)
    headline("tree_latency_cycles", tree["latency_cycles"], str(tree["latency_cycles"]), "cycles", synth_csv)
    headline("tree_latency_ns", tree["latency_ns"], f"{tree['latency_ns']:.0f}", "ns", synth_csv)
    headline("seq_score_cycles", seq["score_latency_cycles"], str(seq["score_latency_cycles"]), "cycles", synth_csv, "(14 of 21 cycles)")
    headline("tree_score_cycles", tree["score_latency_cycles"], str(tree["score_latency_cycles"]), "cycles", synth_csv, "cuts the score stage to 3 cycles")
    headline("cosim_vectors", cosim["vectors"], f"{cosim['vectors']:,}", "vectors", cosim_json, "2,000 selected vectors per run")
    clock = tree["clock_ns"]
    headline("clock_ns", clock, f"{clock:g}", "ns", synth_csv, f"{seq['latency_cycles']} cycles ({seq['latency_ns']:g} ns) to {tree['latency_cycles']} cycles")
    headline("tree_ii", tree["ii"], str(tree["ii"]), "", synth_csv, f"II = {tree['ii']}")


def boundacc():
    hw_csv, vs_csv, sat_csv = "results/robustness_study/dpcal_hw.csv", "results/robustness_study/boundacc_vs_dpcal.csv", "results/robustness_study/dpcal_saturation.csv"
    types_json, depth_txt = "results/robustness_study/boundacc_types.json", "results/robustness_study/add_depth.txt"
    hw, vs, sat = read_csv(hw_csv), read_csv(vs_csv), read_csv(sat_csv)
    bound = read_json(types_json)["ref"]["DP_cal_boundacc"]["bound"]
    cal, ba = row(hw, point="DP_cal_ref"), row(hw, point="DP_cal_boundacc")
    expect("DP_cal (ref) latency cycles", cal["latency_cycles"], 24)
    expect("DP_cal_boundacc latency cycles", ba["latency_cycles"], 11)
    n_events = sum(r["n_events"] for r in vs)
    d_total = sum(r["D_score_diff"] for r in vs)
    s_total = sum(r["S_acc_path_saturation"] for r in vs)
    dec_mm = sum(r[k] for r in vs for k in ("mismatch_float_cut", "mismatch_own_matched_cut", "mismatch_const_chunks",
                                            "mismatch_pd_a_chunks", "mismatch_pd_b_chunks"))
    expect("boundacc vs DP_cal events", n_events, 4998652)
    expect("boundacc vs DP_cal events with score difference (D)", d_total, 0)
    expect("boundacc vs DP_cal decision mismatches", dec_mm, 0)
    acc_sat = sum(r["saturation_ops"] for r in sat if r["group"] == "accumulator_path")
    expect("DP_cal accumulator-path saturations", acc_sat, 0)
    depth = {}
    for line in (REPO / depth_txt).read_text().splitlines():
        m = re.match(r"(\S+) (enc|dec) \(config\d\): adds (\d+), max add-chain depth (\d+), FSM states (\d+)", line)
        if m:
            depth.setdefault(m[1], {})[m[2]] = {"adds": int(m[3]), "depth": int(m[4]), "fsm_states": int(m[5])}
    expect("DP_cal enc add-chain depth", depth["p5_DP_cal_ref_tree_5ns"]["enc"]["depth"], 26)
    write("boundacc.json", {
        "scope": "reference model only",
        "runs": [{k: r[k] for k in ("point", "latency_cycles", "latency_ns", "ii", "network_latency_cycles", "synth_LUT",
                                    "synth_FF", "synth_DSP", "route_WNS_ns", "route_fmax_mhz", "cosim_vectors",
                                    "cosim_rtl_vs_csim_mismatches", "note")} for r in hw],
        "bound": {l: {k: bound[l][k] for k in ("B", "xmax", "allowance", "dpcal_accum", "boundacc_accum", "input_type")}
                  for l in ("enc", "dec")},
        "equality": {"events": n_events, "events_with_score_difference": d_total,
                     "events_with_acc_path_saturation": s_total, "decision_mismatches": dec_mm},
        "saturation": sat, "add_depth": depth,
    }, [hw_csv, vs_csv, sat_csv, types_json, depth_txt])

    headline("dpcal_latency_cycles", cal["latency_cycles"], str(cal["latency_cycles"]), "cycles", hw_csv, "24 against\n  10 cycles")
    headline("dpcal_latency_ns", cal["latency_ns"], f"{cal['latency_ns']:.0f}", "ns", hw_csv, "24 cyc / 120 ns")
    headline("boundacc_latency_cycles", ba["latency_cycles"], str(ba["latency_cycles"]), "cycles", hw_csv, "11\n  cycles (55 ns)")
    headline("boundacc_latency_ns", ba["latency_ns"], f"{ba['latency_ns']:.0f}", "ns", hw_csv)
    bound_phrase = f"Worst-case accumulator bound, encoder / decoder | - | - | {bound['enc']['B']:.1f} / {bound['dec']['B']:.1f}"
    headline("bound_enc", rnd(bound["enc"]["B"], 4), f"{bound['enc']['B']:.1f}", "", types_json, bound_phrase)
    headline("bound_dec", rnd(bound["dec"]["B"], 4), f"{bound['dec']['B']:.1f}", "", types_json, bound_phrase)
    headline("n_events_all", n_events, f"{n_events:,}", "events", vs_csv, "all 4,998,652 events")
    dm = row(hw, point="DP_main")
    headline("dpcal_network_cycles", cal["network_latency_cycles"], str(cal["network_latency_cycles"]), "cycles", hw_csv,
             f"Network HLS cycles | {dm['network_latency_cycles']} | {cal['network_latency_cycles']} | {ba['network_latency_cycles']}")
    headline("dp_main_network_cycles", dm["network_latency_cycles"], str(dm["network_latency_cycles"]), "cycles", hw_csv)
    headline("boundacc_network_cycles", ba["network_latency_cycles"], str(ba["network_latency_cycles"]), "cycles", hw_csv,
             f"Network HLS cycles | {dm['network_latency_cycles']} | {cal['network_latency_cycles']} | {ba['network_latency_cycles']}")
    d_cal = depth["p5_DP_cal_ref_tree_5ns"]["enc"]["depth"]
    d_ba = depth["p5_DP_cal_boundacc_tree_5ns"]["enc"]["depth"]
    d_dm = depth["p5_DP_main_tree_5ns"]["enc"]["depth"]
    depth_phrase = f"Longest add chain in the encoder (HLS schedule) | {d_dm} | {d_cal} | {d_ba}"
    headline("dpcal_add_depth", d_cal, str(d_cal), "adds", depth_txt, depth_phrase)
    headline("boundacc_add_depth", d_ba, str(d_ba), "adds", depth_txt, depth_phrase)
    headline("boundacc_cosim_vectors", ba["cosim_vectors"], f"{ba['cosim_vectors']:,}", "vectors", hw_csv)
    headline("boundacc_cosim_mismatches", ba["cosim_rtl_vs_csim_mismatches"], str(ba["cosim_rtl_vs_csim_mismatches"]), "", hw_csv)


# ---------- exactness chain ----------

def exactness():
    sanity = read_json("results/adaptive_replay/sanity_check.json")
    p3 = read_json("results/cpp_engine/check_summary.json")
    p4 = read_json("results/integer_emulation/check_summary.json")
    csim = read_json("results/hardware_flow/csim_summary.json")
    cosim = read_json("results/hardware_flow/cosim_summary.json")
    hw = read_csv("results/robustness_study/dpcal_hw.csv")

    def tally(d):
        """Sum n and mismatches over nested {n, mismatches|mismatching_events} leaves."""
        n = mm = 0
        if isinstance(d, dict):
            if "n" in d and ("mismatches" in d or "mismatching_events" in d):
                return d["n"], d.get("mismatches", d.get("mismatching_events"))
            for v in d.values():
                a, b = tally(v)
                n, mm = n + a, mm + b
        return n, mm

    p3n, p3m = tally(p3["engine_runs"]["threads_arg_1"]["scores"])
    p4n, p4m = tally(p4)
    nvv, nvm = tally(csim["network_vitis_vs_vivado"])
    tops = csim["trigger_top"]
    ccn, ccm = tally({r: {k: v for k, v in t.items() if k in ("vs_python_phase1b", "vs_fixed_h")} for r, t in tops.items()})
    trn, trm = tally({r: t["vs_sequential_trigger_top"] for r, t in tops.items() if "vs_sequential_trigger_top" in t})
    cos = cosim["runs"]
    steps = [
        {"id": "replay", "check": "Replay of the original study's threshold control on its saved scores vs its saved results", "events": f"{sanity['n_chunks']} chunks",
         "mismatches": sum(not v for v in sanity["exact"].values()), "source": "results/adaptive_replay/sanity_check.json"},
        {"id": "cpp", "check": "ROOT C++ engine vs Python adaptive replay (DP_main scores + per-chunk results)", "events": "3 x 1,662,241",
         "n": p3n, "mismatches": p3m, "source": "results/cpp_engine/check_summary.json"},
        {"id": "emulation", "check": "CUDA and CPU integer emulation vs C++ engine / Python (DP_main, DP_main_TRN, SSE_wrap14)",
         "events": "3 x 1,662,241 per variant", "n": p4n, "mismatches": p4m, "source": "results/integer_emulation/check_summary.json",
         "note": "emulation, not FPGA"},
        {"id": "backends", "check": "hls4ml Vitis vs Vivado backend network output (DP_main)", "events": "4,998,652", "n": nvv, "mismatches": nvm,
         "source": "results/hardware_flow/csim_summary.json"},
        {"id": "csim", "check": "HLS trigger_top C-sim vs fixed.h emulation and precision-study Python (all points, incl. tree)",
         "events": "4,998,652 per point", "n": ccn, "mismatches": ccm, "source": "results/hardware_flow/csim_summary.json"},
        {"id": "tree", "check": "Tree vs sequential trigger_top", "events": "4,998,652 per tree run", "n": trn, "mismatches": trm,
         "source": "results/hardware_flow/csim_summary.json"},
        {"id": "rtl", "check": "RTL co-simulation vs C-sim (DP_main, DP_main tree, DP_main_TRN, DP_narrow)", "events": "2,000 vectors each",
         "n": sum(c["rtl_values"] for c in cos.values()), "mismatches": sum(c["rtl_vs_csim_mismatches"] for c in cos.values()),
         "source": "results/hardware_flow/cosim_summary.json", "note": "selected vectors, not every event"},
        {"id": "rtl_cal", "check": "RTL co-simulation vs C-sim (DP_cal, DP_cal_boundacc; reference model)", "events": "2,000 vectors each",
         "n": sum(r["cosim_vectors"] for r in hw if r["cosim_vectors"] and r["point"] != "DP_main"),
         "mismatches": sum(r["cosim_rtl_vs_csim_mismatches"] for r in hw if r["cosim_vectors"] and r["point"] != "DP_main"),
         "source": "results/robustness_study/dpcal_hw.csv", "note": "selected vectors, not every event"},
    ]
    for s in steps:
        expect(f"exactness mismatches: {s['check']}", s["mismatches"], 0)
    expect("exactness: ROOT engine scores n", p3n, 3 * 1662241)
    expect("exactness: emulation n (3 variants x 2 devices x 3 x 1,662,241)", p4n, 3 * 2 * 3 * 1662241)
    expect("exactness: Vitis vs Vivado n", nvv, 4998652)
    write("exactness.json", {"steps": steps, "saturated_jet_events": {k: v["with_saturated_jet"] for k, v in csim["events"].items()},
                             "cosim_selection": cosim["selection"]},
          ["results/adaptive_replay/sanity_check.json", "results/cpp_engine/check_summary.json", "results/integer_emulation/check_summary.json",
           "results/hardware_flow/csim_summary.json", "results/hardware_flow/cosim_summary.json", "results/robustness_study/dpcal_hw.csv"])
    tree_step = next(st for st in steps if st["id"] == "tree")
    headline("tree_vs_seq_mismatches", tree_step["mismatches"], str(tree_step["mismatches"]), "", "results/hardware_flow/csim_summary.json")
    headline("stream_events", p3["engine_runs"]["threads_arg_1"]["scores"]["bkg"]["n"], f'{p3["engine_runs"]["threads_arg_1"]["scores"]["bkg"]["n"]:,}', "events", "results/cpp_engine/check_summary.json", "3 x 1,662,241")


# ---------- robustness study ----------

def robustness():
    crit_csv, summ_json, over_csv = "results/robustness_study/criterion.csv", "results/robustness_study/criterion_summary.json", "results/robustness_study/summary_over_models.csv"
    crit, summ, over = read_csv(crit_csv), read_json(summ_json), read_csv(over_csv)
    verdict = summ["verdict_all_metrics_per_model"]
    passing = {v: sum(m.values()) for v, m in verdict.items()}
    failing = sorted(m for m, ok in verdict["DP_cal"].items() if not ok)
    expect("robustness study h1_holds", summ["h1_holds"], False)
    expect("DP_cal models passing", passing["DP_cal"], 7)
    expect("DP_cal failing models", failing, ["seed2", "seed3", "seed8"])
    expect("wide40 models passing", passing["wide40"], 10)
    expect("wrap14 models passing", passing["wrap14"], 0)
    expect("wrap_m models passing", passing["wrap_m"], 0)
    seed2_fails = sum(1 for r in crit if r["model"] == "seed2" and r["variant"] == "DP_cal" and not r["pass"])
    expect("seed2 DP_cal failing metrics", seed2_fails, 6)
    models = sorted({r["model"] for r in crit}, key=lambda m: (m != "ref", m))
    write("robustness_forest.json", {
        "criterion": "pass if the 90 % CI of the paired effect lies inside +-sigma_cal (TOST-style)",
        "models": models, "variants": sorted({r["variant"] for r in crit}),
        "metrics": [{"key": "rate", "label": "Rate at float cut", "unit": "kHz"},
                    {"key": "tt_matched", "label": "Matched-rate dTT", "unit": "pp"},
                    {"key": "aa_matched", "label": "Matched-rate dAA", "unit": "pp"},
                    {"key": "pd_a_tt", "label": "PD (a) dTT", "unit": "pp"},
                    {"key": "pd_a_aa", "label": "PD (a) dAA", "unit": "pp"},
                    {"key": "pd_b_tt", "label": "PD (b) dTT", "unit": "pp"},
                    {"key": "pd_b_aa", "label": "PD (b) dAA", "unit": "pp"}],
        "rows": [{"model": r["model"], "variant": r["variant"], "metric": r["metric"], "estimate": rnd(r["estimate"], 5),
                  "ci_lo": rnd(r["ci_lo"], 5), "ci_hi": rnd(r["ci_hi"], 5), "sigma_cal": rnd(r["sigma_cal"], 5),
                  "pass": r["pass"]} for r in crit],
        "verdict": verdict, "models_passing": passing, "h1_variant": summ["h1_variant"], "h1_holds": summ["h1_holds"],
        "resamples": crit[0]["B"],
    }, [crit_csv, summ_json])
    write("robustness_summary.json", {"rows": [{k: (rnd(v, 5) if isinstance(v, float) else v) for k, v in r.items()}
                                           for r in over if r["variant"] == "DP_cal"]}, [over_csv])

    s2 = row(crit, model="seed2", variant="DP_cal", metric="tt_matched")
    headline("p7_dpcal_passing", passing["DP_cal"], str(passing["DP_cal"]), "models", summ_json, "in 7 of 10 models")
    headline("p7_models", len(models), str(len(models)), "models", summ_json)
    headline("p7_seed2_failing_metrics", seed2_fails, str(seed2_fails), "metrics", crit_csv, "seed2 fails 6 of 7 metrics")
    headline("p7_seed2_tt_matched_pp", rnd(s2["estimate"], 5), f"{s2['estimate']:.3f}", "pp", crit_csv,
             f"seed2 | {seed2_fails} of 7 | matched dTT | {s2['estimate']:.3f} | [{s2['ci_lo']:.3f}, {s2['ci_hi']:.3f}] | {s2['sigma_cal']:.3f}")
    headline("p7_seed2_tt_ci_lo", rnd(s2["ci_lo"], 5), f"{s2['ci_lo']:.3f}", "pp", crit_csv)
    headline("p7_seed2_tt_ci_hi", rnd(s2["ci_hi"], 5), f"{s2['ci_hi']:.3f}", "pp", crit_csv)
    headline("p7_seed2_tt_sigma_cal", rnd(s2["sigma_cal"], 5), f"{s2['sigma_cal']:.3f}", "pp", crit_csv)
    for m in ("seed3", "seed8"):
        r = row(crit, model=m, variant="DP_cal", metric="aa_matched")
        headline(f"p7_{m}_aa_matched_pp", rnd(r["estimate"], 5), f"{r['estimate']:.3f}", "pp", crit_csv,
                 f"{m} | matched dAA only | matched dAA | {r['estimate']:.3f} | [{r['ci_lo']:.3f}, {r['ci_hi']:.3f}] | {r['sigma_cal']:.3f}")
        headline(f"p7_{m}_aa_sigma_cal", rnd(r["sigma_cal"], 5), f"{r['sigma_cal']:.3f}", "pp", crit_csv)
    headline("p7_resamples", crit[0]["B"], str(crit[0]["B"]), "resamples", crit_csv, f"{crit[0]['B']} background-only resamples")
    headline("p7_wide40_passing", passing["wide40"], str(passing["wide40"]), "models", summ_json,
             f"40-bit wide control passed all metrics in all {passing['wide40']} models")


def robustness_explore():
    fs_csv, sc_json, gr_csv, jac_csv = ("results/robustness_study/exploratory_float_strength.csv", "results/robustness_study/exploratory_scale.json",
                                        "results/robustness_study/exploratory_groups.csv", "results/robustness_study/jaccard.csv")
    sc = read_json(sc_json)
    corr = {v: {m: {"spearman": rnd(c["spearman"], 4), "perm_p": rnd(c["perm_p"], 4)} for m, c in ms.items()}
            for v, ms in sc["correlations"].items()}
    write("robustness_explore.json", {
        "label": "exploratory, not part of H1; post hoc",
        "float_strength": [{k: (rnd(v, 4) if isinstance(v, float) else v) for k, v in r.items()} for r in read_csv(fs_csv)],
        "correlations": corr, "correlation_note": sc["note"],
        "confound": {k: rnd(v, 4) for k, v in sc["confound_float_cut_vs_min_latent_activity"].items()},
        "groups": [{k: (rnd(v, 4) if isinstance(v, float) else v) for k, v in r.items()} for r in read_csv(gr_csv)],
        "jaccard_dpcal": [{k: rnd(r[k], 5) if isinstance(r[k], float) else r[k] for k in ("model", "jaccard_bkg", "jff_bkg_p5", "jff_bkg_p95")}
                          for r in read_csv(jac_csv) if r["variant"] == "DP_cal"],
    }, [fs_csv, sc_json, gr_csv, jac_csv])


# ---------- deep dives: sweep and engines ----------

def sweep():
    src = "results/precision_study/sweep.csv"
    rows = read_csv(src)
    wide = row(rows, name="wide")
    expect("sweep wide flips bkg/tt/aa", (wide["bkg_flips"], wide["tt_flips"], wide["aa_flips"]), (1, 11, 3))
    a4 = row(rows, name="A_wF4")
    expect("sweep A_wF4 flips bkg/tt/aa", (a4["bkg_flips"], a4["tt_flips"], a4["aa_flips"]), (1535, 79231, 17797))
    b4 = row(rows, name="B_aF4")
    expect("sweep B_aF4 flips bkg/tt/aa", (b4["bkg_flips"], b4["tt_flips"], b4["aa_flips"]), (19, 1564, 281))
    for cap in (13, 14, 16, 32):
        r = row(rows, name=f"D_cap2^{cap}")
        expect(f"sweep D_cap2^{cap} flips", (r["bkg_flips"], r["tt_flips"], r["aa_flips"]), (2, 216, 39))
    keep = ("axis", "name", "x", "bkg_flips", "tt_flips", "aa_flips", "bkg_rate_khz_fixed", "tt_delta_pp", "aa_delta_pp")
    out = []
    for r in rows:
        d = {k: (rnd(r[k], 4) if isinstance(r[k], float) else r[k]) for k in keep}
        m = re.match(r"C_wF(\d+)_aF(\d+)(_RND)?$", r["name"])
        if m:
            d["wF"], d["aF"], d["rounding"] = int(m[1]), int(m[2]), "RND" if m[3] else "TRN"
        out.append(d)
    expect("sweep configs", len(rows), 46)
    write("sweep.json", {"configs": out, "rule": "flips at the float cut, score > cut (precision study)"}, [src])
    headline("sweep_configs", len(rows), str(len(rows)), "configs", src, "46 configs")


def engines():
    p3, p4 = "results/cpp_engine/throughput.json", "results/integer_emulation/throughput.json"
    a, b = read_json(p3), read_json(p4)
    rows = [
        {"engine": "Python hls4ml + ctypes", "evaluations_per_s": a["python_hls4ml_predict_plus_ctypes_score"]["inferences_per_s"]},
        {"engine": "ROOT C++ engine, 1 thread", "evaluations_per_s": a["cpp_engine"]["threads_arg_1"]["inferences_per_s"]},
        {"engine": "ROOT C++ engine, ImplicitMT 24 threads", "evaluations_per_s": a["cpp_engine"]["threads_arg_0"]["inferences_per_s"]},
        {"engine": "Integer emulation, 1 CPU thread", "evaluations_per_s": b["cpu_emulation_single_thread"]["DP_main"]["evaluations_per_s"]},
        {"engine": "Integer emulation, GPU incl. copies", "evaluations_per_s": b["gpu"]["DP_main"]["end_to_end_evaluations_per_s"]},
        {"engine": "Integer emulation, GPU kernel only", "evaluations_per_s": b["gpu"]["DP_main"]["kernel_evaluations_per_s"]},
    ]
    # REPORT mixes rounding (2,337,444.6 -> 2,337,445) and truncation (67,496,813.5 -> 67,496,813);
    # the site shows REPORT's string, so take whichever of the two appears there.
    for r in rows:
        v = r["evaluations_per_s"]
        r["evaluations_per_s"] = rnd(v, 1)
        for rule, shown in (("round", f"{round(v):,}"), ("floor", f"{math.floor(v):,}")):
            if shown in REPORT:
                r["display"], r["display_rule"] = shown, rule
                break
        else:
            raise ValueError(f"check failed: engines {r['engine']}: neither rounded nor truncated {v} in docs/REPORT.md")
    write("engines.json", {"unit": "one evaluation = network + score stage for one event (DP_main)",
                           "machine": {"cpu": a["cpu"], "gpu": b["gpu"]["DP_main"]["gpu"]},
                           "note": "measured on one laptop; emulation paths are not FPGA", "rows": rows}, [p3, p4])


def types():
    """ap_fixed types named on the site (bit explorer defaults, type chips)."""
    dp_json, wrap_json, ba_json = "results/precision_study/design_points_types.json", "results/precision_study/sse_wrap_demo.json", "results/robustness_study/boundacc_types.json"
    dp = read_json(dp_json)
    ba = read_json(ba_json)["ref"]["DP_cal_boundacc"]["bound"]
    write("types.json", {
        "DP_main": dp["realdata_DP_main"], "DP_main_TRN": dp["realdata_DP_main_TRN"],
        "SSE_wrap14_sse_t": read_json(wrap_json)["configs"]["cap2^14_WRAP"]["types"]["sse_t"],
        "accumulators_ref": {l: {"DP_cal": ba[l]["dpcal_accum"], "DP_cal_boundacc": ba[l]["boundacc_accum"]} for l in ("enc", "dec")},
    }, [dp_json, wrap_json, ba_json])


def upstream():
    src = "results/adaptive_replay/sanity_check.json"
    f = read_json(src)["final"]
    headline("upstream_fixed_tt", rnd(f["E3"], 4), f"{f['E3']:.3f}", "%", src, f"{f['E3']:.3f} / {f['E5']:.3f} % fixed menu")
    headline("upstream_pd_tt", rnd(f["E4"], 4), f"{f['E4']:.3f}", "%", src, f"{f['E4']:.3f} / {f['E6']:.3f} % PD")


# ---------- further numbers cited in the site copy ----------

def extra_headlines():
    cfg = "configs/precision_study_design_points.yaml"
    q = yaml.safe_load((REPO / cfg).read_text())["threshold_percentile"]
    expect("threshold percentile", q, 99.75)
    headline("cut_percentile", q, f"{q:g}", "", cfg, f"p{q:g}")
    tail = round(100 - q, 4)
    headline("tail_pass_pct", tail, f"{tail:g}", "%", cfg + " (derived: 100 - threshold_percentile)", f"about {tail:g} %")

    vsrc = "results/float_model/validation.json"
    sp = read_json(vsrc)["realdata"]["arrays"]["bkg"]["spearman"]
    headline("float_spearman_upstream", rnd(sp, 4), f"{sp:.3f}", "", vsrc, f"with upstream's | {sp:.3f}")
    ssrc = "results/float_model/seed_spread_realdata.json"
    tts = [s["tt_pass_pct"] for s in read_json(ssrc)["seeds"]]
    headline("seed_tt_min", rnd(min(tts), 4), f"{min(tts):.2f}", "%", ssrc, f"{min(tts):.2f} % to {max(tts):.2f} %")
    headline("seed_tt_max", rnd(max(tts), 4), f"{max(tts):.2f}", "%", ssrc)

    src = "results/precision_study/sweep.csv"
    rows = read_csv(src)
    w, a4, b4, d14 = (row(rows, name=n) for n in ("wide", "A_wF4", "B_aF4", "D_cap2^14"))
    headline("wide_flips_bkg", w["bkg_flips"], str(w["bkg_flips"]), "events", src,
             f"32-bit wide control | {w['bkg_flips']} / {w['tt_flips']} / {w['aa_flips']}")
    headline("wide_flips_tt", w["tt_flips"], str(w["tt_flips"]), "events", src)
    headline("wide_flips_aa", w["aa_flips"], str(w["aa_flips"]), "events", src)
    headline("a_wf4_flips_bkg", a4["bkg_flips"], str(a4["bkg_flips"]), "events", src,
             f"Weights alone at 4 fractional bits (A_wF4) | {a4['bkg_flips']} / {a4['tt_flips']} / {a4['aa_flips']}")
    headline("b_af4_flips_bkg", b4["bkg_flips"], str(b4["bkg_flips"]), "events", src,
             f"Activations alone at 4 fractional bits (B_aF4) | {b4['bkg_flips']} / {b4['tt_flips']} / {b4['aa_flips']}")
    headline("dcap_flips_bkg", d14["bkg_flips"], str(d14["bkg_flips"]), "events", src,
             f"Saturating SSE with 13 to 32 integer bits | {d14['bkg_flips']} / {d14['tt_flips']} / {d14['aa_flips']}")
    headline("dcap_flips_tt", d14["tt_flips"], str(d14["tt_flips"]), "events", src)
    headline("dcap_flips_aa", d14["aa_flips"], str(d14["aa_flips"]), "events", src)

    # Like-for-like overflow-mode pair: D_cap2^14 (saturating) vs cap2^14_WRAP (wrapping), same widths.
    wsrc = "results/precision_study/sse_wrap_demo.json"
    w14 = read_json(wsrc)["configs"]["cap2^14_WRAP"]
    csrc = "results/precision_study/sweep_configs.json"
    dcfg = [c for c in read_json(csrc) if c["name"] == "D_cap2^14"]
    expect("one D_cap2^14 config", len(dcfg), 1)
    dt, wt14 = dcfg[0]["score"], w14["types"]
    expect("same diff_t / sq_t", (dt["diff_t"], dt["sq_t"]), (wt14["diff_t"], wt14["sq_t"]))
    expect("same network width", {v for g in dcfg[0]["network"].values() for v in g.values()}, {wt14["input_t"], wt14["xhat_t"]})
    expect("sse_t differs only in overflow mode", (dt["sse_t"], wt14["sse_t"]),
           ("ap_ufixed<18,14,AP_TRN,AP_SAT>", "ap_ufixed<18,14,AP_TRN,AP_WRAP>"))
    m = w14["metrics"]
    headline("wrap14_sweep_flips_bkg", m["bkg_flips"], str(m["bkg_flips"]), "events", wsrc,
             f"{m['bkg_flips']} / {m['tt_flips']} / {m['aa_flips']}")
    headline("wrap14_sweep_flips_tt", m["tt_flips"], f"{m['tt_flips']:,}", "events", wsrc)
    headline("wrap14_sweep_flips_aa", m["aa_flips"], f"{m['aa_flips']:,}", "events", wsrc)
    headline("wrap14_sweep_matched_dtt_pp", rnd(m["tt_delta_pp"], 4), f"{m['tt_delta_pp']:.3f}", "pp", wsrc,
             f"ΔTT of {m['tt_delta_pp']:.3f} pp")

    ksrc = "results/adaptive_replay/kp_scan.csv"
    kmax = max(abs(r["d_cum_tt_pp"]) for r in read_csv(ksrc) if r["variant"] == "DP_main" and r["menu"] == "pd_own")
    # REPORT states this as an upper bound ("within 0.034 pp"): the largest |dTT| rounded up.
    bound = math.ceil(kmax * 1000) / 1000
    headline("kp_scan_max_dtt_pp", bound, f"{bound:.3f}", "pp", ksrc + " (largest |dTT| over Kp, rounded up)", f"Kp scan from 15 to 50 | Within {bound:.3f} pp TT of float")

    tsrc = "results/precision_study/sse_wrap_demo.json"
    wt = parse_fixed(read_json(tsrc)["configs"]["cap2^14_WRAP"]["types"]["sse_t"])
    expect("SSE_wrap14 sse_t wraps", wt["overflow"], "AP_WRAP")
    ceil = 2 ** wt["int_bits"] / 25
    headline("wrap14_score_ceiling", ceil, f"{ceil:g}", "", tsrc + " (derived: 2^integer bits of sse_t / 25)")

    csrc = "results/hardware_flow/csim_summary.json"
    ev = read_json(csrc)["events"]
    sat = [ev[k]["with_saturated_jet"] for k in ("bkg", "tt", "aa")]
    headline("sat_jets_bkg", sat[0], f"{sat[0]:,}", "events", csrc, f"({sat[0]:,} / {sat[1]:,} / {sat[2]:,})")
    headline("sat_jets_tt", sat[1], f"{sat[1]:,}", "events", csrc)
    headline("sat_jets_aa", sat[2], f"{sat[2]:,}", "events", csrc)
    cosrc = "results/hardware_flow/cosim_summary.json"
    sel = read_json(cosrc)["selection"]
    headline("cosim_sel_top_bkg", sel["top_bkg_score"], f"{sel['top_bkg_score']:,}", "events", cosrc,
             f"are the {sel['top_bkg_score']} highest-scoring background events")
    headline("cosim_sel_saturated", sel["saturated_jet"], f"{sel['saturated_jet']:,}", "events", cosrc, f"{sel['saturated_jet']} saturated-jet")
    headline("cosim_sel_random", sel["random"], f"{sel['random']:,}", "events", cosrc, f"{sel['random']:,} random events")

    viv_csv, syn_csv = "results/hardware_flow/vivado_summary.csv", "results/hardware_flow/synth_summary.csv"
    viv = read_csv(viv_csv)
    seq, tree = row(viv, run="p5_DP_main_5ns"), row(viv, run="p5_DP_main_tree_5ns")
    headline("seq_lut", seq["synth_LUT"], str(seq["synth_LUT"]), "LUT", viv_csv, f"{seq['synth_LUT']} / {seq['synth_FF']} / {seq['synth_DSP']}")
    headline("tree_lut", tree["synth_LUT"], str(tree["synth_LUT"]), "LUT", viv_csv, f"{tree['synth_LUT']} / {tree['synth_FF']} / {tree['synth_DSP']}")
    ratios = [s["LUT"] / row(viv, run=s["run"])["synth_LUT"] for s in read_csv(syn_csv) if s["point"].startswith("DP_")]
    lo, hi = min(ratios), max(ratios)
    headline("hls_lut_overstate", [rnd(lo, 3), rnd(hi, 3)], f"{lo:.1f} to {hi:.1f}", "x", f"{syn_csv} and {viv_csv} (HLS LUT / post-synthesis LUT, design points)",
             f"{lo:.1f}-{hi:.1f}x")

    gsrc = "results/integer_emulation/throughput.json"
    g = read_json(gsrc)["gpu"]["DP_main"]
    k, e = g["kernel_evaluations_per_s"], g["end_to_end_evaluations_per_s"]
    headline("gpu_kernel_evals_per_s", k, f"{round(k):,}", "evaluations/s", gsrc, f"GPU kernel only | {round(k):,}")
    # REPORT truncates this one (67,496,813.5 -> 67,496,813), as engines() does.
    headline("gpu_e2e_evals_per_s", e, f"{int(e):,}", "evaluations/s", gsrc, f"GPU with host-device copies | {int(e):,}")

    rsrc = "results/robustness_study/criterion_summary.json"
    v = read_json(rsrc)["verdict_all_metrics_per_model"]
    wrap_fail = sum(1 for m in v["wrap14"] if not v["wrap14"][m] and not v["wrap_m"][m])
    headline("p7_wrap_failing", wrap_fail, str(wrap_fail), "models", rsrc, f"both wrapping-sum controls failed in all {wrap_fail}")
    passing = {n: sum(v[n].values()) for n in ("DP_narrow_cal", "DP_TRN_cal", "DP_main_oracle")}
    headline("p7_narrow_passing", passing["DP_narrow_cal"], str(passing["DP_narrow_cal"]), "models", rsrc,
             f"Training-sized narrow design | {passing['DP_narrow_cal']} of 10 | | Training-sized design, truncation | {passing['DP_TRN_cal']} of 10 | | Evaluation-sized design | {passing['DP_main_oracle']} of 10")
    headline("p7_trn_passing", passing["DP_TRN_cal"], str(passing["DP_TRN_cal"]), "models", rsrc)
    headline("p7_oracle_passing", passing["DP_main_oracle"], str(passing["DP_main_oracle"]), "models", rsrc)

    osrc = "results/robustness_study/dpcal_vs_oracle.csv"
    orows = read_csv(osrc)
    ot = parse_fixed(read_json("results/precision_study/design_points_types.json")["realdata_DP_main"]["score_stage"]["sse_t"])
    oceil = 2 ** ot["int_bits"] / 25
    expect("DP_main sse_t saturates", ot["overflow"], "AP_SAT")
    lsb = 2.0 ** -(ot["width"] - ot["int_bits"]) / 25
    for r in orows:
        expect(f"oracle decisions {r['model']} {r['array']}", (r["mismatch_float_cut"], r["mismatch_own_matched_cut"]), (0, 0))
        if r["n_score_diff"]:
            expect(f"oracle score differences start at the ceiling ({r['model']} {r['array']})",
                   r["min_score_differing_oracle"] >= oceil - lsb, True)
    headline("oracle_diff_threshold", oceil, f"{oceil:g}", "", osrc + " (ceiling of the DP_main sse_t / 25)", f"at or above {oceil:g}")


def parse_fixed(t):
    """ap_[u]fixed<W,I,Q,O> -> width, integer bits, overflow mode (default AP_WRAP)."""
    m = re.match(r"ap_u?fixed<(\d+),\s*(-?\d+)(?:,\s*(AP_\w+))?(?:,\s*(AP_\w+))?", t)
    if not m:
        raise ValueError(f"cannot parse type {t!r}")
    return {"width": int(m[1]), "int_bits": int(m[2]), "overflow": m[4] or "AP_WRAP"}


# ---------- hero: a seeded sample of real collision scores for the illustration ----------

def hero_sample():
    """Real per-collision float scores, sampled with a fixed seed. Signal is over-represented on purpose
    (the page labels this an illustration); the three wrapped collisions are real ones from the static
    precision-study comparison whose wrapped score falls below the float threshold."""
    src = "build/robustness_study/scores/ref.npz"
    dp = row(read_csv("results/precision_study/design_points.csv"), model="realdata", name="DP_main")
    cut = dp["float_threshold"]
    z = np.load(REPO / src)
    rng = np.random.default_rng(20251208)
    counts = {"bkg": 330, "tt": 35, "aa": 35}
    dots = []
    for k, n in counts.items():
        a = z[f"float__{k}"]
        for v in rng.choice(a, size=n, replace=False):
            dots.append({"s": k, "score": rnd(float(v), 3)})
    order = rng.permutation(len(dots))
    dots = [dots[i] for i in order]
    demo = read_json("results/precision_study/sse_wrap_demo.json")["configs"]["cap2^14_WRAP"]
    wt = parse_fixed(demo["types"]["sse_t"])
    expect("hero: wrapping type wraps", wt["overflow"], "AP_WRAP")
    ceiling = 2 ** wt["int_bits"] / 25
    wrapped = [{"sample": e["array"], "float_score": rnd(e["float_score"], 3), "fixed_score": rnd(e["fixed_score"], 3)}
               for e in demo["top_abs_diff"] if e["fixed_score"] < cut][:3]
    expect("hero: three wrapped collisions below the float threshold", len(wrapped), 3)
    write("hero_sample.json", {
        "note": "Illustration data: real float scores sampled with seed 20251208; signal over-represented",
        "float_cut": rnd(cut, 4), "wrap_ceiling": ceiling, "counts": counts, "dots": dots, "wrapped": wrapped,
    }, [src, "results/precision_study/design_points.csv", "results/precision_study/sse_wrap_demo.json"])


def main():
    dirty = git("status", "--porcelain", "--", "results").stdout.strip()
    if dirty:
        raise ValueError(f"results/ has uncommitted changes; commit or revert before exporting:\n{dirty}")
    score_hist()
    replay()
    wrap_examples()
    design_points()
    hardware()
    boundacc()
    exactness()
    robustness()
    robustness_explore()
    sweep()
    engines()
    types()
    upstream()
    extra_headlines()
    hero_sample()
    write("headline.json", HEADLINE, sorted({h["source"].split(" ")[0] for h in HEADLINE.values()}))
    manifest = {"git_commit": HEAD, "generator": SCRIPT, "repository": GITHUB, "files": MANIFEST}
    (OUT / "manifest.json").write_text(json.dumps(manifest, sort_keys=True, indent=1) + "\n")
    for name, e in sorted(MANIFEST.items()):
        flag = "" if all(s["committed"] for s in e["sources"]) else "  [build-only source]"
        print(f"{name:24s} {e['bytes']:>8,d} B{flag}")
    print(f"manifest.json; {len(HEADLINE)} headline numbers; commit {HEAD[:10]}")


if __name__ == "__main__":
    main()
