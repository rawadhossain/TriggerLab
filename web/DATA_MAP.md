# TriggerLab website: data map

Every number, chart and table on the site comes from a JSON file in `web/public/data/`.
`web/scripts/export_data.py` writes all of them from repository outputs; nothing is typed by hand.
`web/public/data/manifest.json` records, for each JSON file, every source path, its sha256, whether git
tracks it, and the git commit the export ran at.

Run from the repo root, with `results/` committed: `conda run -n l1trig python web/scripts/export_data.py`.
The script stops with a labelled message if a derived value fails to reproduce its committed number or if
a headline phrase is missing from `docs/REPORT.md`. Two runs at the same commit give identical output.

Copy uses numbers only through `<Num k="key" />` (headline.json) or by reading an exported JSON file.
**Build-only** marks the one source that lives in the gitignored `build/` directory.

## Home page

| Section | What is shown | Source file(s) | Output JSON / keys |
|---|---|---|---|
| Hero | Stream of collisions over a log score axis, threshold, wrapping toggle (illustration) | **build/robustness_study/scores/ref.npz** (build-only); results/precision_study/design_points.csv; results/precision_study/sse_wrap_demo.json | hero_sample.json (400 real scores, seed 20251208, signal over-represented; three real wrapped collisions); headline `tail_pass_pct` |
| Social image | Static hero frame with the headline, 1200 x 630 | same as the hero | `public/og.png`, captured by `npm run og` from `/og/` |
| Findings | Wrap loss, tree latency, zero mismatches, models passing | results/adaptive_replay/replay_summary.csv; results/hardware_flow/synth_summary.csv; results/hardware_flow/cosim_summary.json; results/robustness_study/criterion_summary.json | `wrap14_pd_loss_tt_pp`, `wrap14_pd_rate_mean_khz`, `float_pd_rate_mean_khz`, `tree_latency_ns`, `seq_latency_ns`, `cosim_vectors`, `p7_dpcal_passing`, `p7_models` |
| CMS box | Text with citations (arXiv:2411.19506, FastML 2025 talk) | external sources, cited in the box | none |
| The problem in 60 seconds | Threshold explorer: score distributions, slider readout of rate and TT/AA pass | **build/robustness_study/scores/ref.npz**; results/precision_study/design_points.csv | score_hist.json; `float_cut`, `float_rate_khz_float_cut`, `slider_float_*`, `cut_percentile`, `tail_pass_pct`, `float_spearman_upstream`, `seed_tt_*` |
| Why precision matters | Bit explorer (illustration, computed in the browser); presets are real types | results/precision_study/design_points_types.json; results/precision_study/sse_wrap_demo.json | types.json; `dp_main_bkg_changed`, `float_bkg_selected`, `sweep_configs`, Details: `wide_flips_*`, `a_wf4_flips_bkg`, `b_af4_flips_bkg`, `dcap_flips_*`, `dp_main_matched_*` |
| The silent failure | Showpiece: per-chunk rate and cumulative TT, float vs the wrapping control, reference design at step 4; one real wrapped collision at step 3 | results/adaptive_replay/replay_chunks.npz; results/adaptive_replay/replay_summary.csv; results/precision_study/sse_wrap_demo.json | replay.json; wrap_examples.json `events[0]`; `replay_*`, `wrap14_*`, `dp_main_pd_*`, `upstream_*`, `kp_scan_max_dtt_pp`, `wrap14_score_ceiling` |
| Can the numbers be trusted | Comparison chain: five links, each with its count and 0 mismatches | results/adaptive_replay/sanity_check.json; results/cpp_engine/check_summary.json; results/integer_emulation/check_summary.json; results/hardware_flow/csim_summary.json; results/hardware_flow/cosim_summary.json; results/robustness_study/dpcal_hw.csv | exactness.json (steps by `id`); `stream_events`, `n_events_all`, `cosim_*`, `sat_jets_*` |
| Faster with the same bits | Showpiece: chain to tree (illustration); stat strip | results/hardware_flow/synth_summary.csv; results/hardware_flow/csim_summary.json | `tree_latency_ns`, `seq_latency_ns`, `tree_score_cycles`, `seq_score_cycles`, `tree_ii`, `tree_vs_seq_mismatches`, `clock_ns` |
| Handling overflow safely | Stat strip and two type chips | results/robustness_study/dpcal_hw.csv; results/robustness_study/boundacc_types.json; results/robustness_study/boundacc_vs_dpcal.csv; results/robustness_study/add_depth.txt | boundacc.json, types.json; `boundacc_*`, `dpcal_*`, `bound_enc`, `bound_dec`, `n_events_all` |
| Does it hold in ten retrained models | Showpiece: forest plot, one measure in ten models, five steps | results/robustness_study/criterion.csv; results/robustness_study/criterion_summary.json; results/robustness_study/dpcal_vs_oracle.csv | robustness_forest.json; `p7_*`, `oracle_diff_threshold` |
| What this does not show | Five cards and the full list | docs/REPORT.md section 4; README.md "Claims boundary" | `cosim_vectors`, `hls_lut_overstate` |
| For the curious | Links, glossary, reproduce, credits, about | lib/terminology.ts; README.md | `sweep_configs`, `p7_resamples` |

## Deep-dive pages

| Page | What is shown | Source file(s) | Output JSON |
|---|---|---|---|
| /precision | Joint weight and activation heat map; single-group charts; layer-output headroom table; design table; every sweep setting with its plain label | results/precision_study/sweep.csv | sweep.json |
| /speed | Throughput of six paths; chain and tree table; bounded-accumulator table; every synthesis run; resources by module grouped by run | results/cpp_engine/throughput.json; results/integer_emulation/throughput.json; results/hardware_flow/{synth,vivado}_summary.csv; results/hardware_flow/vivado_hierarchy.csv; results/robustness_study/dpcal_hw.csv | engines.json, hardware.json, boundacc.json; `gpu_*_evals_per_s` |
| /robustness | Pre-registration timeline; every check with design and model filters; Jaccard overlap; exploratory tables, each labelled "exploratory, post hoc" | docs/PROTOCOL_robustness_study.md; results/robustness_study/criterion.csv; results/robustness_study/jaccard.csv; results/robustness_study/exploratory_*.{csv,json} | robustness_forest.json, robustness_explore.json |
| /sweep, /engines | Redirect pages to /precision and /speed | none | none |

## Notes

1. **One build-only source**, `build/robustness_study/scores/ref.npz`, feeds `score_hist.json` and
   `hero_sample.json`. The export ties it to committed numbers (event counts, the float threshold, the rate
   and the TT and AA pass fractions at the threshold) and the manifest records its sha256 and the command
   that produces it. Source popovers show it as "Build file, not in git" with that hash.
2. **REPORT prints throughput with two rounding rules** (2,337,444.6 as 2,337,445; 67,496,813.5 as
   67,496,813). The export keeps the raw value and the display string REPORT uses.
3. **The slider and the replay use different samples and rules.** The slider uses the precision study's
   unmatched evaluation set, score > threshold, a static threshold. The replay uses the pileup-matched
   stream, score >= threshold, a threshold moved by the controller.
4. **The static wrap comparison and the replay are different measurements** (-11.907 pp at the matched
   threshold against -11.919 pp under the controller). The site shows the static one only as the single
   wrapped collision in the silent-failure showpiece.
5. **`kp_scan_max_dtt_pp`** is the largest |dTT| over controller gains, rounded up, because REPORT states
   it as an upper bound ("within 0.034 pp").
6. **The hero sample is an illustration.** Its scores are real, but the mix of background and signal is
   not, and the wrapped positions of sampled dots are approximate; the page says so. No headline number is
   computed from it.
