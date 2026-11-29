# TriggerLab: fixed-point anomaly-detection trigger from float model to RTL

At the LHC, the Level-1 (L1) trigger filters 40 MHz of proton-proton collisions on FPGAs using fixed-point arithmetic. Recent self-driving trigger studies score each collision with a floating-point autoencoder and tune the pass threshold online with a proportional-derivative (PD) controller or reinforcement learning. Because the anomaly cut keeps only about 0.25% of background collisions (roughly 400x rejection), tiny rounding errors or integer overflows in the extreme tail decide which events survive.

This report tracks what happens when that trigger moves from 32-bit float into `ap_fixed` FPGA arithmetic on CMS 2016 Open Data (`Zenodo 10.5281/zenodo.17399948`). It covers precision sweeps, online PD replay, bit-exact software/hardware cross-checks across five implementations, Vivado synthesis and routing on `xcku5p-ffvb676-2-e`, a pre-registered 10-model robustness test, and a bounded-accumulator fix that cuts network latency by more than half.

<p align="center">
  <img src="assets/diagram-architecture.png" alt="TriggerLab pipeline and zero-mismatch verification chain" width="900" />
</p>

## Executive summary

Paired against float on the reference model, `DP_main` keeps the background rate at the float cut (`192.823`) at `100.01 kHz`, matching float. Matched-rate signal changes are `-0.043 pp` (TT) and `-0.009 pp` (AA). Under the PD controller, final cumulative differences are `-0.028 pp` (TT) and `-0.005 pp` (AA), and `28` of `4,156` selected background events flip at the float cut.

Wrapping accumulators fail silently. A 14-bit wrapping SSE accumulator (`SSE_wrap14`, score ceiling `655.36`) wraps high-score events down to low values. Under PD rate control, TT efficiency drops by `11.919 pp` while the mean background rate stays at `82.32 kHz` (against `81.80 kHz` in float), hiding the failure from rate monitors.

Rewriting the 25-term saturating SSE chain as a bit-exact tree cuts `DP_main` latency at `5 ns` (`II = 1`) from `21` cycles (`105 ns`) to `10` cycles (`50 ns`) with identical bits on all `4,998,652` events. Across software and hardware verification, Python, the ROOT C++ `RDataFrame` engine, CPU/CUDA `int64` emulation, and HLS C-simulation match across all `4,998,652` events (`3 x 1,662,241`), and RTL co-simulation matches C-simulation on `2,000` selected vectors per tested run.

Across 10 retrained models, the training-sized recipe `DP_cal` passes equivalence within calibration uncertainty in `7` of `10` models, so the pre-registered hypothesis `H1` (all 10 pass all 7 metrics) is not supported: `seed2` fails 6 of 7 metrics (`-0.248 pp` matched TT), and `seed3` and `seed8` miss matched AA by `0.004 pp` and `0.002 pp`. On the reference model, replacing saturating network accumulators with data-free worst-case bounded wrapping accumulators (`DP_cal_boundacc`) cuts `DP_cal` from `24` cycles (`120 ns`) to `11` cycles (`55 ns`) while producing bit-identical scores across all `4,998,652` events.

<p align="center">
  <img src="assets/diagram-hardware-and-overflow.png" alt="Wrapping failure mode and hardware latency comparison" width="900" />
</p>

## 1. Method and pass conventions

The trigger uses a `25 -> 2 -> 25` PyTorch autoencoder with ReLU activations trained on real-data background (`Trigger_food_Data`, 8 jets x `(eta, phi, pT)` plus `NPV`) and evaluated on unmatched background, `TT`, and `HToAATo4B` (`AA`) samples (`4,998,652` events total, containing `29 / 26,805 / 3,600` saturated-jet events). Each event's anomaly score is its mean squared reconstruction error, `SSE / 25`.

The study moves through seven stages:

| Stage | What happens |
|---|---|
| `float_model` | Train the PyTorch autoencoder, validate against upstream precomputed scores, and measure training-seed variance across five seeds |
| `precision_study` | Quantise post-training with `hls4ml`, sweep 46 fractional bit-width configs per tensor group, score with a C++ `ap_fixed` SSE stage, and define design points (`DP_main` with `AP_RND`, `DP_main_TRN` with `AP_TRN`, `DP_inF2`, `DP_narrow`, and `wide` at `ap_fixed<32,16>`) |
| `adaptive_replay` | Replay upstream's constant menu and 74-chunk PD rate controller (`20,000` events/chunk, `Kp = 15`) with float and fixed-point scores |
| `cpp_engine` | Stream inputs from a ROOT `RNTuple` through `RDataFrame` compiled directly against `hls4ml` firmware |
| `integer_emulation` | Emulate `ap_fixed` bit-for-bit using plain `int64` arithmetic on CPU and CUDA GPU (`score_cpu`, `score_gpu`) |
| `hardware_flow` | Combine network and score stage into one HLS top (`trigger_top`), build both sequential and tree SSE stages, run Vitis HLS 2025.2.1 synthesis, Vivado out-of-context synthesis and routing on `xcku5p-ffvb676-2-e`, and RTL co-simulation |
| `robustness_study` | Fix a TOST-style equivalence protocol before training five new seeds (`seed5..seed9`), test training-background-calibrated integer sizing (`DP_cal`) against oracle sizing (`DP_main_oracle`), and evaluate bounded wrapping accumulators (`DP_cal_boundacc`) on the reference model |

Every software comparison computes `SSE / 25` as `double`. The precision sweep uses strict `score > threshold`; the PD replay and ROOT C++ engine match upstream's `score >= cut`. `trigger_top` in HLS outputs raw `sse_t` without a threshold comparator, and the PD controller remains software-only.

Earlier stages (`DP_main`, `DP_main_TRN`, `wide`) sized integer bits by profiling evaluation events including signals (`src/l1trig/ae/ranges.py:68-77`). The robustness study checked whether that oracle sizing changed any physics decision by comparing `DP_cal` (sized on training background alone) against `DP_main_oracle` across all 10 models. They produced zero decision differences at any tested cut.

## 2. Float baseline and bit-width sweep

On the reference float model, the `p99.75` background cut is `192.823`, and background scores correlate with upstream's precomputed scores at Spearman `0.950`. Across five training seeds on the same split, NPV-matched pass rates span `41.93%` to `84.89%` for `TT` and `6.48%` to `13.90%` for `AA`, showing substantial sensitivity to training initialization even before quantisation.

![Float score distributions](../results/float_model/score_distributions.png)

Sweeping 46 `hls4ml` configurations shows where precision matters most. With `ap_fixed<32,16>` everywhere (`wide`), the fixed-point trigger matches float almost identically: `1 / 11 / 3` decision flips (`bkg / TT / AA`) and `99.99 kHz` rate at the float cut.

Weights are the tightest bottleneck. Dropping weight fractional bits alone to 4 (`A_wF4`) causes `1,535 / 79,231 / 17,797` flips, whereas dropping activations alone to 4 fractional bits causes `19 / 1,564 / 281` flips. For the score stage, overflow mode matters more than accumulator width: a saturating SSE accumulator gives identical decisions (`2 / 216 / 39` flips) anywhere from 13 to 32 integer bits, while a wrapping accumulator silently drops high-score signals.

![Bit-width sweep](../results/precision_study/sweep.png)

| Design | Bkg rate at float cut [kHz] | Flips (bkg / TT / AA) | Matched-rate dTT / dAA [pp] |
|---|---:|---:|---:|
| `float` | `100.01` | - | - |
| `DP_main` | `100.01` | `28 / 1,526 / 255` | `-0.043 / -0.009` |
| `DP_main_TRN` | `101.14` | `117 / 8,301 / 1,416` | `-0.313 / -0.072` |
| `wide` | `99.99` | `1 / 11 / 3` | `-0.000 / +0.000` |

## 3. Online PD replay and silent failure

Replaying upstream's loop on saved `score02` values reproduces every upstream array with zero differences (`84.829% / 11.628%` fixed menu, `87.831% / 13.156%` PD, TT / AA). On our reference float model, the PD controller averages `81.80 kHz` and finishes at `83.836%` (TT) and `12.541%` (AA).

Paired against float:

- `DP_main` differs by `-0.028 pp` (TT) and `-0.005 pp` (AA) at the end of the 74-chunk replay, with event-level agreement of `0.99999 / 0.99935 / 0.99976` (`bkg / TT / AA`) and Jaccard selection overlap `0.993 / 0.999 / 0.998`. Across a `Kp` scan from `15` to `50`, `DP_main` stays within `0.034 pp` TT of float.
- `DP_main_TRN` shifts cumulative efficiency by `-0.254 pp` (TT) and `-0.050 pp` (AA).
- `SSE_wrap14` drops TT efficiency by `11.919 pp` under the PD controller while holding a normal background rate (`82.32 kHz` mean vs `81.80 kHz` float). Because the PD controller only sees background rate, nothing in rate monitoring flags the loss.
- `A_wF4` (4 fractional weight bits) spikes up to `166.0 kHz` in a single chunk when run at the static float cut.

![PD replay rate per chunk](../results/adaptive_replay/rate_vs_chunk.png)

![PD replay cumulative efficiency](../results/adaptive_replay/cum_eff.png)

## 4. Verification chain and engine throughput

Every downstream path reproduces the `DP_main` fixed-point scores without a single discrepancy:

| Verification link | Scope | Mismatches |
|---|---|---:|
| Python replay vs upstream `score02` | `74` chunks (`10` arrays) | `0` |
| ROOT C++ engine vs Python replay | `3 x 1,662,241` events | `0` |
| CPU / CUDA `int64` emulation vs C++ / Python | `3 x 1,662,241` events per variant | `0` |
| `hls4ml` Vitis backend vs Vivado backend | `4,998,652` events (`DP_main`) | `0` |
| HLS `trigger_top` C-sim vs `fixed.h` and Python | `4,998,652` events per point (incl. tree) | `0` |
| Tree `trigger_top` vs sequential `trigger_top` | `4,998,652` events per tree run | `0` |
| RTL co-simulation vs C-simulation (6 runs) | `2,000` vectors each (`500` top bkg, `500` sat-jet, `1,000` random) | `0` |

Measured throughput on this laptop (Intel Core Ultra 9 275HX, RTX 5070 Laptop GPU), where one evaluation runs the network and score stage on one event (`3` events per ROOT stream entry):

| Engine | Evaluations / s | Notes |
|---|---:|---|
| Python `hls4ml` + `ctypes` | `99,226` | Reference Python bridge |
| ROOT `RDataFrame` C++ (1 thread) | `251,388` | `83,796` entries/s |
| ROOT `RDataFrame` C++ (24 threads, `ImplicitMT`) | `2,337,445` | `779,148` entries/s across 76 ~2 MiB clusters |
| CPU `int64` emulation (`score_cpu`, 1 thread) | `1,316,869` | Integer emulation, not FPGA |
| CUDA `int64` emulation (`score_gpu`, kernel-only) | `225,180,851` | `67,496,813` evals/s including host-device copies |

## 5. FPGA synthesis, routing, and the tree score stage

In the sequential score stage, `sse_k = Q(sse_{k-1} + sq_k)` runs as a 25-step serial dependency chain, taking `14` of `DP_main`'s `21` clock cycles at `5 ns`. Because every squared residual `sq_k >= 0` is unsigned and `sse` rounds on its own grid before saturating monotonically to `[0, max]`, rounding each `sq_k` individually, summing in an overflow-free accumulator (5 extra integer bits for 25 terms plus 1 rounding carry bit), and saturating once at the end produces the exact same bits: `sse_25 = sat(r_1 + ... + r_25)`.

That tree score stage cuts `DP_main` latency from `21` cycles (`105 ns`) to `10` cycles (`50 ns`) at `II = 1`, reduces score-stage LUTs from `2,234` to `1,876` (FFs `2,517 -> 2,030`), and improves post-route `Fmax` from `227.2 MHz` to `248.9 MHz`. (The algebraic equivalence requires saturation and fails for wrapping accumulators like `SSE_wrap14`.)

| Run (5 ns unless noted, `II = 1`) | HLS latency | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---:|---:|---:|
| `DP_main` sequential | `21 cyc / 105 ns` | `4,816 / 4,220 / 80` | `0.599 ns / 227.2 MHz` |
| `DP_main` tree | `10 cyc / 50 ns` | `4,454 / 3,722 / 80` | `0.982 ns / 248.9 MHz` |
| `DP_main_TRN` seq / tree | `18 / 7 cyc` | `4,054 / 3,482 / 78` ; `4,008 / 3,050 / 78` | synth only |
| `DP_narrow` seq / tree | `20 / 9 cyc` | `5,138 / 3,959 / 47` ; `4,778 / 3,461 / 47` | synth only |
| `wide` (sequential) | `15 cyc / 75 ns` | `22,769 / 7,687 / 102` | `0.446 ns / 219.6 MHz` |
| `DP_main` @ `2.778 ns` sequential | `40 cyc / 111 ns` | `4,571 / 6,549 / 80` | `0.357 ns / 413.1 MHz` |
| `DP_main` @ `2.778 ns` tree | `19 cyc / 52.8 ns` | `4,388 / 5,854 / 80` | `0.188 ns / 386.1 MHz` |

Note that HLS LUT estimates overstate Vivado post-synthesis LUTs by `2.5-3.3x` on the `DP_*` designs (about `1.0x` on `wide`); all resource numbers above are from Vivado. Co-simulation confirmed cycle counts (`21 / 10 / 18 / 20` cycles at `II = 1`) on all four runs.

![Hardware resources and latency](../results/hardware_flow/resources_latency.png)

## 6. Ten-model robustness study

To test whether the recipe generalizes beyond the reference seed, we fixed the evaluation protocol (`docs/PROTOCOL_robustness_study.md`) before training five additional seeds (`seed5..seed9`, alongside the five existing models, with none dropped). `DP_cal` applies `DP_main`'s fractional bits and `AP_RND`, sets integer bits per model from training background plus 1 guard bit, and enables `AP_SAT` on all tensors.

Seven paired metrics (variant minus float) were evaluated per model via 1,000 paired bootstrap resamples against a 1,000-resample background calibration margin `sigma_cal`: rate at the float cut, matched-rate `dTT` and `dAA`, and PD final cumulative `dTT` and `dAA` under fixed gain (`Kp = 15`) and cut-scaled gain (`Kp_m = 15 * cut_m / cut_ref`). A check passes if the 90% confidence interval falls strictly inside `+-sigma_cal`.

Controls behaved as expected: `wide40` passed all 70 model-metric checks (`10/10` models), while `wrap14` and per-model `wrap_m` failed in all 10 models.

The pre-registered hypothesis `H1` is not supported. `DP_cal` passed all 7 metrics in `7 of 10` models (`ref`, `seed1`, `seed4`, `seed5`, `seed6`, `seed7`, `seed9`). `DP_narrow_cal` passed `6/10`, `DP_TRN_cal` passed `2/10`, and `DP_main_oracle` passed `7/10` (the exact same 7 models as `DP_cal`, with zero decision mismatches against `DP_cal` at any threshold). Among the failing runs, `seed2` failed 6 of 7 metrics (matched `dTT = -0.248 pp`, 90% CI `[-0.293, -0.233]`, `sigma_cal = 0.120`), and `seed3` and `seed8` missed only matched `dAA` narrowly (`-0.026 pp`, CI `[-0.032, -0.015]` vs `0.028`; `-0.018 pp`, CI `[-0.027, -0.012]` vs `0.025`).

| Metric (`DP_cal` minus float) | Median signed (90% interval) | Median absolute | Worst absolute effect (90% CI), sign, model |
|---|---:|---:|---|
| Rate at float cut [kHz] | `+0.072 (+0.048 to +0.168)` | `0.084` | `0.794 (0.553 to 1.108)`, positive, `seed7` |
| Matched `dTT` [pp] | `+0.023 (+0.006 to +0.027)` | `0.050` | `0.248 (0.233 to 0.293)`, negative, `seed2` |
| Matched `dAA` [pp] | `-0.000 (-0.004 to +0.004)` | `0.009` | `0.036 (0.031 to 0.045)`, negative, `seed2` |
| PD (a) `dTT` [pp] | `+0.013 (-0.006 to +0.030)` | `0.061` | `0.336 (0.254 to 0.401)`, negative, `seed2` |
| PD (a) `dAA` [pp] | `+0.000 (-0.008 to +0.004)` | `0.013` | `0.051 (0.033 to 0.067)`, negative, `seed2` |
| PD (b) `dTT` [pp] | `+0.022 (-0.006 to +0.031)` | `0.071` | `0.342 (0.219 to 0.403)`, negative, `seed2` |
| PD (b) `dAA` [pp] | `+0.004 (-0.009 to +0.005)` | `0.011` | `0.047 (0.030 to 0.063)`, negative, `seed2` |

Background Jaccard overlap (`DP_cal` vs float) ranges from `0.984` to `0.9995`, inside the float-vs-float resampled 5th-95th percentile range (`~0.97` to `0.999`) in every model.

![DP_cal forest plot across 10 models](../results/robustness_study/forest_dcal.png)

![Control variants forest plot across 10 models](../results/robustness_study/forest_controls.png)

### Exploratory diagnostics

Models with lower float thresholds show larger fixed-point shifts: Spearman correlation over the 10 models between float cut and `1 - Jaccard(bkg)` is `-0.988` (`p = 0.0001`), with `|rate shift|` `-0.669` (`p = 0.037`), and with `|matched dTT|` `-0.527` (`p = 0.12`). However, float cut also correlates with smaller-latent activity (`-0.733`, `p = 0.021`), so scale and latent usage cannot be separated in these 10 runs.

Widening one tensor group at a time on `seed2` (`DP_cal` base: `54` bkg flips, matched `dTT -0.248 pp`, `dAA -0.036 pp`) confirms weights and biases drive the deficit: only widening weights + biases brings `seed2` inside its calibration margins (`dTT = -0.047 pp`, `dAA = -0.010 pp`), matching `seed7` diagnostics. Across all 10 models, the three failing models (`seed2`, `seed3`, `seed8`) are also the three weakest float models in TT efficiency (`50.04%`, `57.57%`, `62.97%`), while `seed7` (`65.27%`) passes.

## 7. Bounded accumulators for the reference model

Synthesising `DP_cal` on the reference model (`tree`, `5 ns`) jumps total latency to `24` cycles (`120 ns`) and network LUTs to `4,361` (vs `10` cycles / `50 ns` and `2,080` network LUTs for `DP_main`). Because `DP_cal` has narrower or equal bit widths compared to `DP_main`, the culprit is `AP_SAT` inside every step of `hls4ml`'s `dense_latency` accumulator chain: the HLS verbose schedule confirms a serial 26-add dependency chain with saturation selects between every addition (`pipeline depth = 14`), preventing tree reassociation.

Instead of saturating mid-sum, we computed data-free worst-case bounds from the quantised weights and input type limits (`B = max_j (sum |w| * Xmax + |b| + (n_in + 1) * LSB/2)`): `22,005.7` for encoder (`ap_fixed<18,16>`) and `3,939.5` for decoder (`ap_fixed<15,13>`), using `AP_WRAP` on the accumulator while keeping `AP_SAT` on inputs and layer-result casts (`DP_cal_boundacc`).

An instrumented `int64` emulation across all `4,998,652` events recorded `0` saturations anywhere on the accumulator path (`5` encoder result saturations on `4 TT + 1 AA` events already pinned at the SSE ceiling `10485.7575`). On `DP_cal_boundacc`, HLS reassociates the encoder adds (depth `8`, pipeline depth `3`), bringing the full trigger down to `11` cycles (`55 ns`) with bit-identical scores on all `4,998,652` events and `0` mismatches across `2,000` RTL co-simulation vectors.

| Tree, 5 ns (reference model) | Network HLS cycles | Total latency | Post-synth LUT / FF / DSP | Network LUT | Post-route WNS / Fmax |
|---|---:|---:|---:|---:|---:|
| `DP_main` | `5` | `10 cyc / 50 ns` | `4,454 / 3,722 / 80` | `2,080` | `0.982 ns / 248.9 MHz` |
| `DP_cal` | `19` | `24 cyc / 120 ns` | `7,013 / 5,631 / 80` | `4,361` | `1.254 ns / 267.0 MHz` |
| `DP_cal_boundacc` | `6` | `11 cyc / 55 ns` | `4,643 / 3,565 / 80` | `2,147` | `0.757 ns / 235.7 MHz` |
| `DP_cal_wrapall` (ablation, unsafe) | `5` | `10 cyc / 50 ns` | `4,427 / 3,482 / 80` | `1,932` | synth only |

## 8. Limitations and next steps

- One architecture (`25 -> 2 -> 25` autoencoder) with post-training quantisation only; quantisation-aware training (QAT) is left for future work.
- The 10 robustness models vary only by PyTorch random seed on the same data split, and `sigma_cal` is treated as a fixed margin from data.
- PD resampling preserves chunk order and run conditions.
- `DP_cal` and `DP_cal_boundacc` hardware runs cover the reference model only; other seeds have different integer widths.
- Synthesis and Vivado timing target `xcku5p-ffvb676-2-e` out-of-context (no I/O constraints, no physical FPGA run); CMS deploys its anomaly-detection trigger networks on Xilinx Virtex-7 FPGAs (arXiv:2411.19506, section 2.2).
- Future work: test a scale-aware weight precision rule on held-out seeds `10..14`, separate score scale from latent usage, build `DP_cal_boundacc` across the remaining 9 models, and evaluate fixed-point RL controllers on a Virtex UltraScale+ target.

## Source index

Every number in this write-up traces directly to the committed result artifacts listed in [docs/REPORT.md](REPORT.md#where-each-number-comes-from):

- Float model & validation: `results/float_model/` (`validation.json`, `seed_spread_realdata.json`, `ranges.json`)
- Precision sweep & design points: `results/precision_study/` (`sweep.csv`, `design_points.csv`, `design_points_types.json`)
- PD replay & kp scan: `results/adaptive_replay/` (`sanity_check.json`, `replay_summary.csv`, `kp_scan.csv`)
- Engine parity & throughput: `results/cpp_engine/`, `results/integer_emulation/` (`check_summary.json`, `throughput.json`)
- HLS & Vivado hardware flow: `results/hardware_flow/` (`csim_summary.json`, `synth_summary.csv`, `vivado_summary.csv`, `vivado_hierarchy.csv`, `cosim_summary.json`)
- Ten-model robustness & bounded accumulators: `results/robustness_study/` (`criterion.csv`, `criterion_summary.json`, `summary_over_models.csv`, `dpcal_vs_oracle.csv`, `dpcal_hw.csv`, `dpcal_saturation.csv`, `boundacc_bound.md`, `boundacc_vs_dpcal.csv`, `add_depth.txt`, `exploratory_*.csv`)
