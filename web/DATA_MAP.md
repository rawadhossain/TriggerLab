# TriggerLab website: data map

Every number, chart and table on the site comes from one of the JSON files in `web/public/data/`.
`web/scripts/export_data.py` writes all of them from repository outputs, and nothing is typed by hand.
`web/public/data/manifest.json` records, for each JSON file, every source path, its sha256, whether
git tracks it, and the git commit (`d8fc2bf` at the time of writing).

Run: `conda run -n l1trig python web/scripts/export_data.py` from the repo root. The script stops
with a labelled message if any derived value fails to reproduce its committed number, or if a
headline phrase is missing from `docs/REPORT.md`. Two runs produce byte-identical output.

**Committed** means the source is tracked in git. **Build-only** means it exists only in the
gitignored `build/`. There is exactly one build-only source, and it is flagged in the table.

Section numbers follow the order in DESIGN.md: Exactness comes before the findings.

| # | Section | What is shown | Source file(s) | Derivation | Output JSON | Source status |
|---|---|---|---|---|---|---|
| 1 | Hero | Card "silent failure": 11.919 pp TT lost; mean rate 82.32 against 81.80 kHz | results/adaptive_replay/replay_summary.csv | rows variant=SSE_wrap14 and float, menu=pd_own; -d_cum_tt_pp, rate_mean_khz | headline.json `wrap14_pd_loss_tt_pp`, `wrap14_pd_rate_mean_khz`, `float_pd_rate_mean_khz` | committed |
| 1b | Hero | Figure 1: static silent-failure chart (rate and cumulative TT per chunk, float vs SSE_wrap14, PD) | results/adaptive_replay/replay_chunks.npz | same series as row 16, drawn compactly; links to Section 6 | replay.json; headline.json `wrap14_pd_loss_tt_pp` | committed |
| 2 | Hero | Card "tree score stage": 21 cycles (105 ns) to 10 (50 ns), II = 1 | results/hardware_flow/synth_summary.csv | rows run=p5_DP_main_5ns, p5_DP_main_tree_5ns; latency_cycles, latency_ns, ii | headline.json `seq_latency_*`, `tree_latency_*`; hardware.json | committed |
| 3 | Hero | Card "robustness": 7 of 10 models; H1 not supported | results/robustness_study/criterion_summary.json | verdict_all_metrics_per_model.DP_cal, counted; h1_holds | headline.json `p7_dpcal_passing`, `p7_models`; robustness_forest.json | committed |
| 4 | 6 Silent failure, Details | Reference-model numbers: rate 100.01 kHz; matched dTT/dAA -0.043/-0.009 pp; PD dTT/dAA -0.028/-0.005 pp | results/precision_study/design_points.csv; results/adaptive_replay/replay_summary.csv | DP_main realdata row: bkg_rate_khz_fixed, tt_delta_pp, aa_delta_pp; DP_main pd_own row: d_cum_tt_pp, d_cum_aa_pp | headline.json `float_rate_khz_float_cut`, `dp_main_matched_*`, `dp_main_pd_*` | committed |
| 5 | 2 L1 trigger | Score distributions of background, TT and AA (log x axis) | **build/robustness_study/scores/ref.npz** (arrays float__bkg, float__tt, float__aa) | 60 log bins from 1 to 1e5, counts; scores outside the range are clipped into the end bins (drawing only) | score_hist.json `hist`, `hist_bins` | **build-only**. Derived committed export; regenerate with `python -m l1trig.robust.run_variants configs/robustness_study_variants.yaml` (recorded in the manifest `producer`) |
| 6 | 2 L1 trigger | Slider readout: background rate [kHz], TT and AA pass [%] at the chosen cut | **build/robustness_study/scores/ref.npz** | Exact counts of score > edge (strict, Phase 1B rule) at 402 edges per sample: 401 log-spaced (80 per decade from 1 to 1e5, rounded to 4 significant digits) plus the exact float cut. Near the cut the steps are about 3 % (188.4, 192.823, 193.9). Rate = count × 40000 / 1,662,241 kHz. The slider snaps to these edges; no interpolation. | score_hist.json `edges`, `survival`, `anchor_index`, `rate_khz_per_event` | **build-only**. Verified in the script: N per sample = csim_summary events; p99.75 = float_threshold; rate at the anchor = bkg_rate_khz_float; TT and AA at the anchor = design_points (next rows) |
| 7 | 2 L1 trigger | Anchor: float cut 192.823 (p99.75), rate 100.01 kHz | results/precision_study/design_points.csv | DP_main realdata row: float_threshold, bkg_rate_khz_float | headline.json `float_cut`, `float_rate_khz_float_cut` | committed |
| 8 | 2 L1 trigger | TT 84.75 % and AA 12.97 % pass at the float cut | results/precision_study/design_points.csv | tt_pass_matched - tt_delta_pp and aa_pass_matched - aa_delta_pp (DP_main row) = float pass fractions; also equal to the survival table at the anchor | headline.json `slider_float_tt_pass_pct`, `slider_float_aa_pass_pct` | committed (derived; REPORT does not state these two values in words) |
| 9 | 2 L1 trigger | "40 MHz" input rate | src/l1trig/control/plot.py:33 (× 400 converts % of 40 MHz to kHz) | constant used by the project's own rate conversion | score_hist.json `rate_khz_per_event` | committed |
| 10 | 3 Float vs fixed | ap_fixed explorer (width, integer bits, rounding, overflow; wrap vs saturate) | none: computed in the browser | **Illustration**, labelled as such | none | n/a |
| 11 | 3 Float vs fixed | Explorer defaults and type chips (DP_main types, SSE_wrap14 sse_t) | results/precision_study/design_points_types.json; results/precision_study/sse_wrap_demo.json | realdata_DP_main network and score types; cap2^14_WRAP sse_t | types.json | committed |
| 12 | 3 Float vs fixed | Real wrapped events (e.g. float score 93743.0 to 26.18 under a 14-bit wrapping SSE) | results/precision_study/sse_wrap_demo.json | configs.cap2^14_WRAP.top_abs_diff (10 events); tt_delta_pp -11.907 is the **Phase 1B matched-cut** value, not the PD -11.919 | wrap_examples.json | committed |
| 13 | 4 Architecture | Workflow diagram | README.md (Mermaid) | Same nodes and edges, redrawn as SVG; text labels only, no numbers | none | committed |
| 14 | 5 Exactness | Stepper: 8 steps with events and mismatches (all 0) | results/adaptive_replay/sanity_check.json; results/cpp_engine/check_summary.json; results/integer_emulation/check_summary.json; results/hardware_flow/csim_summary.json; results/hardware_flow/cosim_summary.json; results/robustness_study/dpcal_hw.csv | mismatches summed per step; the displayed "events" text is REPORT 3.7's wording ("3 x 1,662,241", "4,998,652 per point", "2,000 vectors each"). The `n` field is the total number of comparisons (several points or references per step) and is **not** for display. | exactness.json `steps` | committed |
| 15 | 5 Exactness | Co-simulation vector selection 500 / 500 / 1,000; saturated-jet events 29 / 26,805 / 3,600 | results/hardware_flow/cosim_summary.json; results/hardware_flow/csim_summary.json | selection; events.*.with_saturated_jet | exactness.json `cosim_selection`, `saturated_jet_events` | committed |
| 16 | 6 Silent failure | Chunk player: per-chunk background rate (kHz) and cumulative TT efficiency, float vs SSE_wrap14 (DP_main optional) | results/adaptive_replay/replay_chunks.npz | keys `<variant>__pd_own__{rates,cuts,cum_tt,cum_aa}`; rates × 400 → kHz. Checks: mean and final values equal replay_summary.csv | replay.json `series` | committed |
| 17 | 6 Silent failure | Detail panel: the cut moves more than 1 % from float's in 49 of 74 chunks | results/adaptive_replay/replay_chunks.npz; results/adaptive_replay/replay_summary.csv | \|cut_wrap - cut_float\| > 0.01 \|cut_float\|, counted; equals n_chunks_cut_diff_gt_1pct | replay.json `wrap14_chunks_cut_moved_gt_1pct` | committed |
| 18 | 6 Silent failure | Final cumulative float TT/AA 83.836 / 12.541 % | results/adaptive_replay/replay_summary.csv | float pd_own: cum_tt, cum_aa | headline.json `float_pd_cum_*` | committed |
| 19 | 7 Tree | Latency and resources, sequential vs tree (5 ns and 2.778 ns) | results/hardware_flow/synth_summary.csv; results/hardware_flow/vivado_summary.csv | per run: latency_cycles/ns, ii, network and score cycles; synth LUT/FF/DSP, route WNS, Fmax | hardware.json `runs` | committed |
| 20 | 7 Tree | Score stage 14 → 3 cycles; module LUT/FF/DSP (network 2081 / 888 / 55; score 2234 vs 1876 LUT) | results/hardware_flow/synth_summary.csv; results/hardware_flow/vivado_hierarchy.csv | score_latency_cycles; hierarchy rows | hardware.json `runs`, `modules`; headline.json `seq_score_cycles`, `tree_score_cycles` | committed |
| 21 | 7 Tree | Co-simulation latency equals the HLS estimate (21 / 10 / 18 / 20 cycles, II 1, 0 mismatches) | results/hardware_flow/cosim_summary.json | runs.*.cosim_report latency_max, ii_max; rtl_vs_csim_mismatches | hardware.json `cosim` | committed |
| 22 | 7 Tree | Exactness formulas (round-then-add; saturate once) | docs/REPORT.md 3.6 | text, typeset with KaTeX | none | committed |
| 23 | 8 Bounded accumulators | DP_cal 24 cyc / 120 ns → DP_cal_boundacc 11 cyc / 55 ns; DP_main 10 / 50; network HLS cycles 19 / 6 / 5; LUT/FF/DSP; WNS, Fmax | results/robustness_study/dpcal_hw.csv | one row per point | boundacc.json `runs`; headline.json `dpcal_latency_*`, `boundacc_latency_*` | committed |
| 24 | 8 Bounded accumulators | Data-free bound B = 22005.7 (enc), 3939.5 (dec); accumulator types | results/robustness_study/boundacc_types.json (same values as boundacc_bound.md) | ref.DP_cal_boundacc.bound | boundacc.json `bound`; types.json | committed |
| 25 | 8 Bounded accumulators | Bit-identical on all 4,998,652 events; 0 decision mismatches; 0 accumulator-path saturations | results/robustness_study/boundacc_vs_dpcal.csv; results/robustness_study/dpcal_saturation.csv | sums over samples of D_score_diff, S_acc_path_saturation, mismatch_* columns; saturation_ops where group = accumulator_path | boundacc.json `equality`, `saturation` | committed |
| 26 | 8 Bounded accumulators | Add-chain depth 26 (DP_cal enc) vs 7 / 8 / 7 | results/robustness_study/add_depth.txt | parsed lines | boundacc.json `add_depth` | committed |
| 27 | 8 Bounded accumulators | ~~Network LUT (Vivado) 4361 / 2147 / 1932~~ | build/robustness_study/dpcal_hw/vivado_hierarchy.csv; build/robustness_study/boundacc/vivado_hierarchy.csv | n/a | **dropped** | **build-only**. Recommendation: drop it; network HLS cycles (row 23) already carry the point |
| 28 | 9 Phase 7 | Forest plot: per model, the 90 % CI of the paired effect against ±sigma_cal; choose metric (7) and variant (DP_cal default; wide40, wrap14, wrap_m, DP_TRN_cal, DP_narrow_cal, DP_main_oracle) | results/robustness_study/criterion.csv; results/robustness_study/criterion_summary.json | all 490 rows (7 variants × 10 models × 7 metrics): estimate, ci_lo, ci_hi, sigma_cal, pass; per-model verdicts; models passing per variant | robustness_forest.json | committed |
| 29 | 9 Phase 7 | Verdict: H1 not supported; 7 of 10; seed2 fails 6 of 7 (matched dTT -0.248 pp, CI [-0.293, -0.233], sigma_cal 0.120); seed3 and seed8 fail matched AA narrowly; controls behaved as required | results/robustness_study/criterion.csv; results/robustness_study/criterion_summary.json | rows model=seed2 variant=DP_cal; verdict counts | headline.json `p7_*`; robustness_forest.json | committed |
| 30 | 9 Phase 7 | Across-model median and worst case per metric | results/robustness_study/summary_over_models.csv | rows variant = DP_cal | robustness_summary.json | committed |
| 31 | 9 Phase 7 | Pre-registration timeline (protocol → step 1 → amendment 1 → training → step 2a → amendments 2, 3 → resampling → verdict) | docs/PROTOCOL_robustness_study.md; docs/DECISIONS.md D27-D29 | order of the dated entries (all dated 2026-11-29; the timeline shows order, not hours) | none (text) | committed |
| 32 | 10 Limitations | Claims boundary and limitations | docs/REPORT.md section 4; README.md "Claims boundary" | quoted, not paraphrased | none | committed |
| 33 | 11 Reproduce | Commands | README.md "Build and run" | quoted | none | committed |
| 34 | 11 Credits | Dataset DOI, licence, upstream papers and commits | README.md; docs/DECISIONS.md D2, D12 | text | none | committed |
| 35 | Deep dive: sweep | Heatmap of flips over weight F × activation F (axis C, 16 cells + RND point); line charts for axes A, B, D, D_cap; table for axis E (4 points) | results/precision_study/sweep.csv | per config: bkg/tt/aa flips, bkg_rate_khz_fixed, tt/aa_delta_pp; wF and aF parsed from name C_wF<n>_aF<m>. Checks: wide 1/11/3, A_wF4 1535/79231/17797, B_aF4 19/1564/281, D_cap 13-32 2/216/39 | sweep.json | committed |
| 36 | Deep dive: engines | Throughput, log scale: Python 99,226; C++ 251,388 and 2,337,445; CPU emulation 1,316,869; GPU 67,496,813 and 225,180,851 evaluations/s | results/cpp_engine/throughput.json; results/integer_emulation/throughput.json | DP_main values; display string is REPORT's (see note 2) | engines.json | committed |
| 37 | Deep dive: Phase 7 | Float strength per model, latent activity, Spearman correlations (exploratory), seed2/seed7/seed1 group diagnostics, Jaccard vs float-vs-float range | results/robustness_study/exploratory_float_strength.csv; results/robustness_study/exploratory_scale.json; results/robustness_study/exploratory_groups.csv; results/robustness_study/jaccard.csv | rows as stored, rounded to 4-5 decimals; every block labelled "exploratory, not part of H1" | robustness_explore.json | committed |
| 38 | 6 Silent failure, Details | Upstream reproduction 84.829 / 11.628 % (fixed menu) and 87.831 / 13.156 % (PD) | results/adaptive_replay/sanity_check.json | final.E3/E5, E4/E6 | headline.json `upstream_*` | committed |

## Notes

1. **One build-only source**, `build/robustness_study/scores/ref.npz`, feeds rows 5-6. It is kept because:
   - the script derives a small committed export (`score_hist.json`, 11 KB);
   - four checks tie that export to committed numbers;
   - the manifest records the producing command, code, config, weights and commit.

   Row 27, also build-only, is dropped.
2. **REPORT throughput strings use two rounding rules**:
   - 2,337,444.6 is printed as 2,337,445 (rounded).
   - 67,496,813.5 is printed as 67,496,813 (truncated).

   The export keeps the raw value and stores whichever display string REPORT uses, with `display_rule`. REPORT is frozen, so it is not changed.
3. **The slider (rows 5-8) and the PD replay (rows 16-18) use different samples and rules**:
   - Slider: Phase 1B unmatched evaluation set, score > cut, static cut.
   - Replay: NPV-matched stream, score >= cut, PD-controlled cut.

   Captions say so, so a visitor does not see 84.75 % and 83.836 % as a contradiction.
4. **Phase 1B demo vs PD replay**: -11.907 pp (row 12) and -11.919 pp (row 16) are different measurements. They never appear in the same sentence without their context.

## W2 additions

- **Section numbers in the table above** are those of W0. The site now orders the sections as: 2 trigger, 3 fixed point, 4 workflow, 5 exactness, 6 silent failure, 7 tree, 8 bounded accumulators, 9 Phase 7.
- **New headline keys:**
  - `clock_ns` and `tree_ii`, from results/hardware_flow/synth_summary.csv;
  - `tree_vs_seq_mismatches`, from results/hardware_flow/csim_summary.json, looked up by the step name "Tree vs sequential trigger_top";
  - `boundacc_cosim_vectors` and `boundacc_cosim_mismatches`, from results/robustness_study/dpcal_hw.csv;
  - `replay_chunks` and `replay_events_per_chunk`, from replay_chunks.npz and configs/adaptive_replay.yaml;
  - `wrap14_cut_moved_chunks`, the 49 chunks.
  - Phase 7 keys: `p7_seed2_tt_ci_lo`, `p7_seed2_tt_ci_hi`, `p7_seed2_tt_sigma_cal`, `p7_seed3_aa_matched_pp`, `p7_seed8_aa_matched_pp`, their sigma_cal, `p7_resamples` and `p7_wide40_passing`, all from criterion.csv and criterion_summary.json.
  - Network cycles and add-chain depths, from dpcal_hw.csv and add_depth.txt.
  - Each key is checked against a REPORT phrase where REPORT states the number.
- **robustness_explore.json `confound`:** Spearman between the float cut and the smaller latent's activity, −0.733 (p 0.021). Source: results/robustness_study/exploratory_scale.json, `confound_float_cut_vs_min_latent_activity`.
- **§3 WrappedEvent** shows `wrap_examples.json` `events[0]`: the largest score change in the Phase 1B demo, and `tt_delta_pp_matched`. It never appears next to the PD value.
- **/sweep:**
  - The axis C heatmap reads sweep.json configs with axis C. Truncation unless named `_RND`; verified against results/precision_study/sweep_configs.json.
  - Small charts for axes A, B, D and D_cap; a table for axis E.
- **/engines:** engines.json `display` strings.
- **/robustness/:**
  - The criterion table from robustness_forest.json (all 490 rows).
  - Float strength, correlations, groups and Jaccard from robustness_explore.json, each labelled exploratory where REPORT labels it.
