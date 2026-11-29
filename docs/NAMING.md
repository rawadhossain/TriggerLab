# Naming

Single glossary for stage names and design identifiers. The stages were numbered (Phase 0 to 7)
until 2026-11-29; they are now named after what they do. Design identifiers are unchanged
everywhere: code, configs and result files use them as written below.

## Stages

| Stage | Formerly | What it does | Results | Configs |
|---|---|---|---|---|
| data_and_baseline | Phase 0 (0A data, 0B upstream baseline, 0C deferred) | Download and inventory the data; reproduce upstream's PD-controller baseline | `results/data_and_baseline/` | none |
| float_model | Phase 1A | Retrain the float autoencoder, validate against upstream, train seed models, profile ranges | `results/float_model/` | `float_model.yaml` |
| precision_study | Phase 1B | hls4ml fixed-point conversion, bit-width sweep (axes A to E, D_cap), design points | `results/precision_study/` | `precision_study_hls.yaml`, `precision_study_sweep.yaml`, `precision_study_design_points.yaml` |
| adaptive_replay | Phase 2 (2b: optional GFPO baselines, not run) | Replay upstream's constant menu and PD controller with float and fixed-point scores | `results/adaptive_replay/` | `adaptive_replay.yaml` |
| cpp_engine | Phase 3 | ROOT RNTuple stream and C++ RDataFrame engine | `results/cpp_engine/` | `cpp_engine.yaml` |
| integer_emulation | Phase 4 | ap_fixed emulated with integer arithmetic, CUDA kernel and CPU build | `results/integer_emulation/` | `integer_emulation.yaml` |
| hardware_flow | Phase 5 (5A full-trigger synthesis, 5B tree score stage and Vivado chain) | HLS `trigger_top`, Vivado OOC synthesis and place-and-route, RTL co-simulation | `results/hardware_flow/` | `hardware_flow.yaml`, `hardware_flow_smoke.yaml` |
| write_up | Phase 6 | Report and cleanup (SPEC.md plan). No code, configs or results | none | none |
| robustness_study | Phase 7 | Pre-registered test of the recipe across 10 trained models, plus DP_cal hardware and bounded accumulators | `results/robustness_study/` | `robustness_study_*.yaml` (boundacc, dpcal_hw, fixedh, ranges, stats, step1, train, variants) |

"Phases 1B-6" in older text means every fixed-point stage before robustness_study.

Other renamed files:

| Old | New |
|---|---|
| `docs/PROTOCOL_phase7.md` | `docs/PROTOCOL_robustness_study.md` (text unchanged, pre-registration) |
| `src/l1trig/synth/phase5b_chain.sh` | `src/l1trig/synth/hardware_flow_chain.sh` |
| `build/phase7/`, `build/phase7_*.log` | `build/robustness_study/`, `build/robustness_study_*.log` |
| web data `phase7_forest.json`, `phase7_explore.json`, `phase7_summary.json` | `robustness_forest.json`, `robustness_explore.json`, `robustness_summary.json` |

Old names that stay on purpose:

- Result files are frozen, so their contents keep the old paths and keys. Examples: the
  `weights` column of `adaptive_replay/seed_replay.csv`, the `weights` fields of
  `robustness_study/models_summary.json`, keys such as `vs_python_phase1b`,
  `phase3_cpp_engine_evaluations_per_s` and `cut_m_equals_phase2_seed_replay`. The code that
  writes or reads these keys uses the same literals.
- `docs/DECISIONS.md`, `docs/PROTOCOL_robustness_study.md` and `docs/SPEC.md` are records and keep
  their original wording.
- HLS run ids keep their `p5_` prefix (`p5_DP_main_tree_5ns` and so on); they appear in result files.
- Decision labels D1 to D33 refer to entries in `docs/DECISIONS.md`; D27 to D32 cover
  robustness_study, and D33 freezes the science of the whole project.

## Design points

| Identifier | Plain name | Meaning |
|---|---|---|
| float | Float reference | The float32 autoencoder; every effect is measured against it |
| DP_main | Reference design | Inputs 5, activations 2, weights 8 fractional bits, AP_RND, saturating 14-integer-bit SSE |
| DP_main_oracle | Evaluation-sized design | DP_main with integer bits profiled on the evaluation events (signal included); the DP_main of every stage before robustness_study |
| DP_main_TRN | Reference design, truncation | DP_main with AP_TRN instead of AP_RND |
| DP_inF2 | Reference design, 2-bit inputs | DP_main with 2 input fractional bits instead of 5 |
| DP_narrow | Narrow-weight design | DP_main with 6 weight fractional bits instead of 8 |
| DP_cal | Calibrated design | DP_main's fractional bits and rounding; integer bits sized on training background only (+1 guard bit); AP_SAT throughout |
| DP_cal_ref | Calibrated design, reference model | DP_cal of the reference model, as synthesised in robustness_study |
| DP_TRN_cal | Calibrated design, truncation | DP_cal with AP_TRN |
| DP_narrow_cal | Calibrated narrow design | DP_cal with 6 weight fractional bits |
| DP_cal_boundacc | Bounded-accumulator design | DP_cal with wrapping accumulators sized by a data-free worst-case bound; layer outputs still saturate |
| DP_cal_wrapall | All-wrapping ablation | DP_cal with wrapping overflow on every network type; not a safe design |
| wide | Wide control | ap_fixed<32,16> everywhere; effectively float |
| wide40 | Wide control, 40 bits | ap_fixed<40,24>; the near-float control of robustness_study |
| SSE_wrap14 | 14-bit wrapping score control | Wide network; score stage with 4 fractional bits and a 14-integer-bit SSE accumulator that wraps instead of saturating |
| wrap14 | 14-bit wrapping control | robustness_study control: wide40 network, SSE accumulator `ap_ufixed<18,14,AP_TRN,AP_WRAP>` |
| wrap_m | Per-model wrapping control | As wrap14, with the SSE cap set per model to 2^round(log2(3.4 x 25 x float cut)) |

## Sweep axes and config ids

All sweep configs start from `wide`; each axis changes one group of types. Rounding and overflow
are AP_TRN and AP_WRAP unless the id says otherwise. Generated from
`results/precision_study/sweep_configs.json` (46 configs).

| Axis | Plain name | What it varies |
|---|---|---|
| A | Weight and bias precision | Fractional bits of weights and biases |
| B | Activation precision | Fractional bits of inputs, layer outputs and accumulators |
| C | Joint weight and activation precision | Both of the above, plus one rounding comparison |
| D | Score-stage precision | Fractional bits of the score-stage difference and square terms |
| D_cap | Score-accumulator ceiling | Integer bits of the saturating SSE accumulator |
| E | Layer-output integer headroom | Integer bits of the encoder result and its ReLU, with wrapping or saturating overflow |

| Config id | Axis | Plain label |
|---|---|---|
| `wide` | base | Wide control: ap_fixed<32,16> everywhere |
| `A_wF2` | A | Weights and biases with 2 fractional bits; everything else wide |
| `A_wF3` | A | Weights and biases with 3 fractional bits; everything else wide |
| `A_wF4` | A | Weights and biases with 4 fractional bits; everything else wide |
| `A_wF6` | A | Weights and biases with 6 fractional bits; everything else wide |
| `A_wF8` | A | Weights and biases with 8 fractional bits; everything else wide |
| `A_wF10` | A | Weights and biases with 10 fractional bits; everything else wide |
| `A_wF12` | A | Weights and biases with 12 fractional bits; everything else wide |
| `B_aF0` | B | Inputs, layer outputs and accumulators with 0 fractional bits; weights and score stage wide |
| `B_aF1` | B | Inputs, layer outputs and accumulators with 1 fractional bits; weights and score stage wide |
| `B_aF2` | B | Inputs, layer outputs and accumulators with 2 fractional bits; weights and score stage wide |
| `B_aF3` | B | Inputs, layer outputs and accumulators with 3 fractional bits; weights and score stage wide |
| `B_aF4` | B | Inputs, layer outputs and accumulators with 4 fractional bits; weights and score stage wide |
| `B_aF6` | B | Inputs, layer outputs and accumulators with 6 fractional bits; weights and score stage wide |
| `B_aF8` | B | Inputs, layer outputs and accumulators with 8 fractional bits; weights and score stage wide |
| `C_wF4_aF1` | C | Weights 4 and activations 1 fractional bits; score stage wide |
| `C_wF4_aF2` | C | Weights 4 and activations 2 fractional bits; score stage wide |
| `C_wF4_aF4` | C | Weights 4 and activations 4 fractional bits; score stage wide |
| `C_wF4_aF6` | C | Weights 4 and activations 6 fractional bits; score stage wide |
| `C_wF6_aF1` | C | Weights 6 and activations 1 fractional bits; score stage wide |
| `C_wF6_aF2` | C | Weights 6 and activations 2 fractional bits; score stage wide |
| `C_wF6_aF4` | C | Weights 6 and activations 4 fractional bits; score stage wide |
| `C_wF6_aF6` | C | Weights 6 and activations 6 fractional bits; score stage wide |
| `C_wF8_aF1` | C | Weights 8 and activations 1 fractional bits; score stage wide |
| `C_wF8_aF2` | C | Weights 8 and activations 2 fractional bits; score stage wide |
| `C_wF8_aF4` | C | Weights 8 and activations 4 fractional bits; score stage wide |
| `C_wF8_aF6` | C | Weights 8 and activations 6 fractional bits; score stage wide |
| `C_wF10_aF1` | C | Weights 10 and activations 1 fractional bits; score stage wide |
| `C_wF10_aF2` | C | Weights 10 and activations 2 fractional bits; score stage wide |
| `C_wF10_aF4` | C | Weights 10 and activations 4 fractional bits; score stage wide |
| `C_wF10_aF6` | C | Weights 10 and activations 6 fractional bits; score stage wide |
| `C_wF8_aF2_RND` | C | Weights 8 and activations 2 fractional bits; score stage wide; AP_RND instead of AP_TRN |
| `D_F0` | D | Score-stage difference and square terms with 0 fractional bits; saturating SSE with 32 integer bits; network wide |
| `D_F1` | D | Score-stage difference and square terms with 1 fractional bits; saturating SSE with 32 integer bits; network wide |
| `D_F2` | D | Score-stage difference and square terms with 2 fractional bits; saturating SSE with 32 integer bits; network wide |
| `D_F4` | D | Score-stage difference and square terms with 4 fractional bits; saturating SSE with 32 integer bits; network wide |
| `D_F8` | D | Score-stage difference and square terms with 8 fractional bits; saturating SSE with 32 integer bits; network wide |
| `D_cap2^12` | D_cap | Saturating SSE capped at 2^12; score fractional bits 4; network wide |
| `D_cap2^13` | D_cap | Saturating SSE capped at 2^13; score fractional bits 4; network wide |
| `D_cap2^14` | D_cap | Saturating SSE capped at 2^14; score fractional bits 4; network wide |
| `D_cap2^16` | D_cap | Saturating SSE capped at 2^16; score fractional bits 4; network wide |
| `D_cap2^32` | D_cap | Saturating SSE capped at 2^32; score fractional bits 4; network wide |
| `E_minus1_WRAP` | E | Layer outputs (encoder result and its ReLU), one integer bit fewer than profiled, wrapping overflow |
| `E_minus1_SAT` | E | Layer outputs (encoder result and its ReLU), one integer bit fewer than profiled, saturating overflow |
| `E_minus2_WRAP` | E | Layer outputs (encoder result and its ReLU), two integer bits fewer than profiled, wrapping overflow |
| `E_minus2_SAT` | E | Layer outputs (encoder result and its ReLU), two integer bits fewer than profiled, saturating overflow |

## HLS run ids

Run ids name one hardware_flow run: `p5_<design point>[_tree]_<clock>`. `_tree` selects the tree form
of the score stage (otherwise sequential); the clock is the constrained period, with `p` for the
decimal point (`2p778ns` = 2.778 ns). The `p5_` prefix is kept because result files use it.
Runs that appear on the website: `p5_DP_main_5ns`, `p5_DP_main_tree_5ns`, `p5_DP_main_2p778ns`,
`p5_DP_main_tree_2p778ns`, `p5_DP_main_TRN_5ns`, `p5_DP_main_TRN_tree_5ns`, `p5_DP_inF2_5ns`,
`p5_DP_narrow_5ns`, `p5_DP_narrow_tree_5ns`, `p5_wide_5ns`, `p5_DP_cal_ref_tree_5ns`,
`p5_DP_cal_boundacc_tree_5ns`, `p5_DP_cal_wrapall_tree_5ns`.
