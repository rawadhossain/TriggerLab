# TriggerLab: a fixed-point anomaly-detection L1 trigger, from float model to RTL

## Summary

- **Question.** Does a CMS-style anomaly-detection L1 trigger (25 -> 2 -> 25 autoencoder) keep its
  background rate and signal efficiency when the network and score run in FPGA fixed point, and
  what does the full trigger cost in hardware?
- **Reference model, DP_main (paired against float).** Background rate at the float cut 100.01 kHz
  (same as float); matched-rate dTT / dAA -0.043 / -0.009 pp; PD-controller final cumulative
  dTT / dAA -0.028 / -0.005 pp; 28 of 4156 selected background events change at the float cut.
- **Silent failure.** A wrapping 14-bit score accumulator (SSE_wrap14) loses 11.919 pp TT under the
  PD controller: high-score events wrap to low scores instead of saturating. The PD-controlled
  background rate stays normal (mean 82.32 kHz against 81.80 kHz for float), so rate monitoring
  would not reveal the efficiency loss.
- **Tree score stage.** A bit-exact tree form of the saturating score stage cuts the DP_main trigger
  latency at 5 ns from 21 cycles (105 ns) to 10 cycles (50 ns), II = 1, on xcku5p (estimates, not
  hardware).
- **Exactness chain.** Python -> ROOT C++ engine -> CUDA/CPU integer emulation -> HLS C-simulation
  -> RTL co-simulation agree with 0 mismatches at every step (Section 3.7). The steps up to HLS
  C-simulation cover all events; RTL co-simulation covers 2,000 selected vectors per run
  (top-score background, saturated-jet and random events).
- **Robustness over 10 models (the robustness study, formerly Phase 7).** The training-sized recipe DP_cal is equivalent to float
  within calibration uncertainty in 7 of 10 models; the pre-registered H1 (all 10) is not
  supported (seed2 fails 6 of 7 metrics; seed3 and seed8 fail matched AA narrowly). Training-sized
  (DP_cal) and oracle-sized (DP_main_oracle) types make identical decisions at every threshold
  checked, although their scores differ at and above 655.36. The pattern that lower-score-scale
  models show larger effects is exploratory and confounded with latent usage.
- **Bounded accumulators (reference model only).** Saturating accumulators cost DP_cal 24 against
  10 cycles. Statically bounded wrapping accumulators (a worst-case bound computed from the
  quantised weights and the layer input types, using no event data; the input types themselves are
  sized on training background), with saturation kept at the layer-result casts, bring it to 11
  cycles (55 ns), bit-identical to DP_cal on all 4,998,652 events.

## 1. Motivation

The self-driving-trigger study (Emami et al., "Towards a Self-Driving Trigger at the LHC:
Adaptive Response in Real Time", arXiv:2601.08910) runs a CMS-style Level-1
anomaly-detection (AD) trigger with an autoencoder score and adapts its threshold online with a
PD controller; the follow-up (Ding et al., "Learning to Trigger: Reinforcement Learning at the
Large Hadron Collider", arXiv:2606.23993) learns the controller with reinforcement learning.
Both use a float autoencoder. A real L1 trigger runs the network in FPGA
fixed-point arithmetic, and the AD threshold sits far in the tail of the score distribution,
where only about 0.25 % of background events pass (about 400x background rejection), so small
rounding shifts and any overflow decide which few events survive. This
project asks whether the trigger keeps its rate and signal efficiency in fixed point, and what
the full trigger (network + score) costs in latency and resources. Data: CMS 2016 Open Data
derived L1 jet samples, Zenodo 10.5281/zenodo.17399948.

## 2. Method

- **The float model (formerly Phase 1A).** Retrain the upstream float autoencoder (25 inputs: 8 jets x (eta, phi, pT) +
  NPV; 25 -> 2 -> 25, ReLU; score = per-event MSE) in PyTorch and validate it against
  upstream's precomputed scores.
- **The precision study (formerly Phase 1B).** Convert it with hls4ml (post-training quantisation), sweep fractional bits per
  tensor group (46 configs), score in a C++ ap_fixed score stage, and pick design points.
- **The adaptive replay (formerly Phase 2).** Replay upstream's real-data constant menu and PD controller (74 chunks of 20,000
  events) with float and fixed-point scores.
- **The C++ engine (formerly Phase 3).** Stream the inputs as a ROOT RNTuple and run network + score + menus in a C++
  RDataFrame engine compiled with the hls4ml firmware.
- **The integer emulation (formerly Phase 4).** Emulate ap_fixed with plain int64 arithmetic (CUDA kernel and CPU build).
- **The hardware flow (formerly Phase 5).** Put network and score stage into one HLS top (`trigger_top`), add a bit-exact
  tree score stage, C-synthesise every design point, and run Vivado out-of-context synthesis,
  place-and-route and RTL co-simulation on xcku5p-ffvb676-2-e.

Pass rules. Every software stage scores an event as the double value SSE / 25 (the per-event
MSE). The precision study (sweep and design points) counts a pass as score > threshold (strict) at the float
cut and at the matched cut. The adaptive replay and the C++ engine use upstream's rule,
score >= cut. The integer emulation only computes scores. The hardware flow's trigger_top outputs the SSE and implements
no comparison.

Integer bits. In every fixed-point stage before the robustness study (formerly Phases 1B-6) the integer bits of every tensor were profiled on the evaluation
events, signal samples included (src/l1trig/ae/ranges.py:68-77): those results use
oracle-sized integer bits. The robustness study tested a recipe sized on the training background only
(DP_cal); it gives the same decisions as the oracle sizing in all 10 models at every threshold
checked (Section 3.8), so the oracle sizing did not change any decision.

Design points (types in `results/precision_study/design_points_types.json`): **DP_main** (inputs F=5,
other activations F=2, weights F=8, AP_RND, one guard integer bit; score diff/sq F=4, saturating
18-bit SSE), **DP_main_TRN** (same with truncation), **DP_inF2**, **DP_narrow**, and **wide**
(ap_fixed<32,16> everywhere) as a near-float reference.

## 3. Results

### 3.1 Float model

Our float threshold (p99.75 of the real-data background) is 192.823; the Spearman correlation of
our background scores with upstream's is 0.950. Seed spread is large: across five training seeds
the NPV-matched TT pass fraction ranges from 41.93 % to 84.89 % and AA from 6.48 % to 13.90 %.

![score distributions](../results/float_model/score_distributions.png)

### 3.2 Bit-width sweep and design points (precision study)

With a wide (32,16) network the trigger is effectively float: 1 / 11 / 3 decision flips
(bkg / TT / AA) at the float cut. Weights are the most sensitive group: with 4 fractional bits
on the weights alone there are 1535 / 79231 / 17797 flips, against 19 / 1564 / 281 with 4 on the
activations alone. For the score accumulator the overflow mode matters more than its width: a
saturating SSE with 13 to 32 integer bits gives identical decisions (2 / 216 / 39 flips), while a
wrapping one silently loses high-score events (the adaptive replay below).

![sweep](../results/precision_study/sweep.png)

| | Bkg rate at float cut [kHz] | Flips bkg / TT / AA | Matched-rate ΔTT / ΔAA [pp] |
|---|---|---|---|
| float | 100.01 | - | - |
| DP_main | 100.01 | 28 / 1526 / 255 | -0.043 / -0.009 |
| DP_main_TRN | 101.14 | 117 / 8301 / 1416 | -0.313 / -0.072 |
| wide | 99.99 | 1 / 11 / 3 | -0.000 / +0.000 |

### 3.3 Trigger replay (adaptive replay)

Our replay of upstream's loop reproduces upstream's saved AD results exactly (final cumulative
efficiencies 84.829 / 11.628 % fixed menu and 87.831 / 13.156 % PD, TT / AA). With our float
model the PD controller averages 81.80 kHz and reaches 83.836 / 12.541 % cumulative TT / AA.
DP_main differs from float by -0.028 / -0.005 pp under the PD controller, with event-level
decision agreement 0.99999 / 0.99935 / 0.99976 (bkg / TT / AA). Measured on the selected sets at
the float cut, 28 of the 4156 selected background events change (0.67 %); the Jaccard index of
the DP_main and float selections is 0.993 / 0.999 / 0.998 (bkg / TT / AA). DP_main_TRN differs by
-0.254 / -0.050 pp. Failure modes are visible: SSE_wrap14 (wrapping 14-bit SSE) loses
11.919 pp TT under PD, and A_wF4 (4 weight fraction bits) run at the float cut reaches 166.0 kHz
in a chunk. A Kp scan (15-50) keeps DP_main within 0.034 pp TT of float at every Kp. These quantisation
effects are measured paired within one model; the multi-model study is Section 3.8.

![rates](../results/adaptive_replay/rate_vs_chunk.png)
![cumulative efficiency](../results/adaptive_replay/cum_eff.png)

### 3.4 Engines (C++ engine and integer emulation)

The ROOT RNTuple + RDataFrame engine reproduces the adaptive replay's DP_main scores and all per-chunk
cuts, rates and efficiencies exactly. Throughput is measured on this laptop (Intel Core Ultra 9
275HX). One evaluation here means network + score stage for one event; each stream entry holds three
events (background, matched TT, matched AA), so entries/s = evaluations/s / 3. C++ engine:
251,388 evaluations/s (83,796 entries/s) single-threaded and 2,337,445 evaluations/s (779,148
entries/s) with ImplicitMT on a 24-thread pool; the RNTuple is written with about 2 MiB
compressed clusters (76 clusters) so the pool has enough tasks. Python hls4ml + ctypes:
99,226 evaluations/s. The integer emulation (same unit, one evaluation per event) runs
225,180,851 evaluations/s kernel-only on an RTX 5070 Laptop GPU (67,496,813/s including
host-device copies) and 1,316,869/s on one CPU thread.

### 3.5 Hardware (hardware flow)

`trigger_top` = hls4ml network (kept as its own module) + score stage. It outputs the SSE in
the design point's sse_t and implements no comparison; the pass decision stays outside the HLS
top (in the replay and engine: SSE / 25 >= cut, see Section 2). All runs reach II = 1.

| Run (5 ns unless noted) | HLS latency | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---|---|---|
| DP_main sequential | 21 cyc / 105 ns | 4816 / 4220 / 80 | 0.599 ns / 227.2 MHz |
| DP_main tree | 10 cyc / 50 ns | 4454 / 3722 / 80 | 0.982 ns / 248.9 MHz |
| DP_main_TRN sequential / tree | 18 / 7 cyc | 4054 / 3482 / 78 ; 4008 / 3050 / 78 | synth only |
| DP_narrow sequential / tree | 20 / 9 cyc | 5138 / 3959 / 47 ; 4778 / 3461 / 47 | synth only |
| wide | 15 cyc / 75 ns | 22769 / 7687 / 102 | 0.446 ns / 219.6 MHz |
| DP_main @ 2.778 ns sequential | 40 cyc / 111 ns | 4571 / 6549 / 80 | 0.357 ns / 413.1 MHz |
| DP_main @ 2.778 ns tree | 19 cyc / 52.8 ns | 4388 / 5854 / 80 | 0.188 ns / 386.1 MHz |

Post-synthesis by module (DP_main, 5 ns): network 2081 LUT / 888 FF / 55 DSP; sequential score
2234 / 2517 / 25; tree score 1876 / 2030 / 25. The sequential saturating SSE is a 25-step chain
(14 of 21 cycles); the tree form cuts the score stage to 3 cycles. HLS LUT estimates overstate
Vivado's count by 2.5-3.3x for the DP points.

![resources and latency](../results/hardware_flow/resources_latency.png)

### 3.6 Why the tree score stage is exact

The score stage computes sse_k = Q(sse_{k-1} + sq_k) for k = 1..25, where Q rounds to the sse
type's grid (TRN: floor; RND: floor(v + 1/2)) and then saturates to [0, max]. All sq_k >= 0
(unsigned sq type) and sse is unsigned and saturating. (1) sse_{k-1} is always on its own grid,
so for TRN floor(n + v) = n + floor(v) and for RND floor(n + v + 1/2) = n + floor(v + 1/2) for
any grid integer n: rounding the sum equals adding the rounded term, so
sse_k = sat(sse_{k-1} + r_k) with r_k = round(sq_k) >= 0. (2) With all r_k >= 0, the unsaturated
partial sums only grow; once a partial sum reaches max, every later step stays at max, so
saturating at every step equals saturating once at the end: sse_25 = sat(r_1 + ... + r_25).
The tree computes exactly the right-hand side in an accumulator wide enough (5 extra integer
bits for 25 terms, 1 for a rounding carry) never to overflow. It does not hold for a wrapping
sse type (SSE_wrap14), whose result is the sum modulo 2^W.

### 3.7 Exactness chain

| Check | Events | Mismatches |
|---|---|---|
| Our Python loop on upstream's score02 vs upstream's saved AD results | 74 chunks | 0 (all 10 arrays equal) |
| ROOT C++ engine vs the Python adaptive replay (DP_main scores + per-chunk results) | 3 x 1,662,241 | 0 |
| CUDA and CPU integer emulation vs C++ engine (DP_main) and Python (DP_main_TRN, SSE_wrap14) | 3 x 1,662,241 per variant | 0 |
| hls4ml Vitis backend vs Vivado backend network output (DP_main) | 4,998,652 | 0 |
| HLS trigger_top C-sim vs fixed.h emulation and the precision study's Python (all points, incl. tree) | 4,998,652 per point | 0 |
| Tree vs sequential trigger_top | 4,998,652 per tree run | 0 |
| RTL co-simulation vs C-sim (DP_main, DP_main tree, DP_main_TRN, DP_narrow) | 2,000 vectors each | 0 |

Co-simulation measured 21 / 10 / 18 / 20 cycles at II = 1 for these four runs, equal to the HLS
estimates. The 2,000 vectors are the 500 highest-scoring background events, 500 saturated-jet
events and 1,000 random events. The hardware flow's event set (4,998,652) is the full unmatched
background + TT + AA set and contains every saturated-jet event (29 / 26,805 / 3,600).

### 3.8 Robustness across models (robustness study)

Protocol (docs/PROTOCOL_robustness_study.md, fixed before training; amendments 1-3 dated before the
relevant steps). Ten models: the 5 existing ones and torch seeds 5-9 trained with the identical
float model pipeline, none dropped. Tested recipe DP_cal: DP_main's fractional bits and rounding,
integer bits profiled per model on the training file + 1 guard bit, saturation on every type.
Controls: wide40 (null) and SSE wrap at 2^14 and at a per-model cap (negative). Seven metrics
per model, all paired against float: rate at the float cut, matched-rate dTT and dAA, and the
PD-controller final cumulative dTT and dAA under rule (a) Kp = 15 and rule (b) Kp_m = 15
cut_m/cut_ref. Margin sigma_cal from 1000 background-only resamples; 90 % CI of the effect from
1000 joint paired resamples (within-chunk for PD). This is a TOST-style equivalence assessment:
CI-inside-margin equivalence, with bootstrap percentile intervals and a margin sigma_cal that is
estimated from data and treated as fixed; a model-metric check passes if the 90 % CI lies inside
+-sigma_cal. H1: DP_cal passes every metric in every model.

Controls. wide40 passed all metrics in all 10 models; wrap14 and wrap_m failed in all 10.

Verdict. **H1 is not supported.** DP_cal is equivalent to float within calibration uncertainty at
the 5 % level on all seven metrics in 7 of 10 models (ref, seed1, seed4, seed5, seed6, seed7,
seed9). It fails in seed2 (6 of 7 metrics; matched dTT -0.248 pp, 90 % CI [-0.293, -0.233],
sigma_cal 0.120), seed3 (matched dAA -0.026 pp, CI [-0.032, -0.015], sigma_cal 0.028) and seed8
(matched dAA -0.018 pp, CI [-0.027, -0.012], sigma_cal 0.025). The other recipes pass in fewer
models: DP_narrow_cal 6, DP_TRN_cal 2, and DP_main_oracle 7 (the same models as DP_cal).

Over models (DP_cal; signed = variant minus float):

| Metric | Median of signed effects | Median of absolute effects | Worst case: \|effect\| (interval), sign, model |
|---|---|---|---|
| Rate at float cut [kHz] | +0.072 (0.048 to 0.168) | 0.084 | 0.794 (0.553 to 1.108), positive, seed7 |
| Matched dTT [pp] | +0.023 (0.006 to 0.027) | 0.050 | 0.248 (0.233 to 0.293), negative, seed2 |
| Matched dAA [pp] | -0.000 (-0.004 to 0.004) | 0.009 | 0.036 (0.031 to 0.045), negative, seed2 |
| PD (a) dTT [pp] | +0.013 (-0.006 to 0.030) | 0.061 | 0.336 (0.254 to 0.401), negative, seed2 |
| PD (a) dAA [pp] | +0.000 (-0.008 to 0.004) | 0.013 | 0.051 (0.033 to 0.067), negative, seed2 |
| PD (b) dTT [pp] | +0.022 (-0.006 to 0.031) | 0.071 | 0.342 (0.219 to 0.403), negative, seed2 |
| PD (b) dAA [pp] | +0.004 (-0.009 to 0.005) | 0.011 | 0.047 (0.030 to 0.063), negative, seed2 |

Intervals in brackets are 90 % intervals of the median (signed) and of the largest absolute effect
over the 10 models (positive, since it is an absolute value); they are event-resampling only, conditional on these 10 training runs (does not
include run-to-run variation).

Interpretation. (i) H1 required all 70 model-metric checks to pass. seed2 fails clearly: 6 of 7
metrics, and its matched dTT CI [-0.293, -0.233] lies far outside +-0.120.
seed3 and seed8 fail only matched AA, and narrowly: margins of about 0.025 pp (0.028 and 0.025),
with CI lower ends 0.004 and 0.002 pp beyond them; a conjunction of 70 checks can produce such
failures even for effects near the margin. (ii) The static margin uses recalibration on the full
1.66M-event background, which is stricter (smaller sigma_cal) than an operational calibration on
40,000 events would be. (iii) The absolute effects stay small: the worst is -0.25 pp matched TT
(seed2), and every rate shift (largest 0.794 kHz) is below sigma_cal(rate) (1.48 to 1.56 kHz).

DP_cal versus oracle sizing. DP_cal and DP_main_oracle give 0 decision mismatches at the float
cut, at each variant's own matched cut, and at every per-chunk cut of the constant menu and both
PD rules, in all 10 models and all three samples; their per-chunk cut sequences are equal. Their
scores differ only for events at or above 655.36, where the oracle's 2^14 SSE saturates, which
is above every model's float cut. So the evaluation-sized integer bits of the stages before the robustness study did not
change any decision for this recipe.

DP_cal hardware, reference model only. The hardware flow, unchanged apart from reading the types
from results/robustness_study/variant_types.json, was run on the reference model's DP_cal types (tree score
stage, 5 ns, xcku5p-ffvb676-2-e). First, trigger_top C-simulation reproduced the robustness study's DP_cal
scores bit for bit on all 4,998,652 events, and the tree equalled the sequential form. RTL
co-simulation on the same 2,000 hardware-flow vectors gave 0 mismatches.

| Tree, 5 ns | HLS latency, II | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---|---|---|
| DP_cal (ref) | 24 cyc / 120 ns, 1 | 7013 / 5631 / 80 | 1.254 ns / 267.0 MHz |
| DP_main (hardware flow) | 10 cyc / 50 ns, 1 | 4454 / 3722 / 80 | 0.982 ns / 248.9 MHz |

The extra latency is in the network module: 19 HLS cycles against 5 for DP_main, and 4361 against
2080 post-synthesis LUTs (score stage 3 cycles in both). The network types of DP_cal are as wide
as DP_main's or up to 2 bits narrower, but saturate (AP_SAT, amendment 1) where DP_main's wrap,
so the extra cost points to the saturation logic rather than to wider types; the next paragraph
tests this. Type widths differ per model, so this is not a cross-model hardware claim.

Bounded accumulators (reference model only). In the generated firmware, hls4ml's dense_latency
casts the bias and every full-precision product to accum_t (AP_RND: floor(v + LSB/2), ties toward
+inf), adds on accum_t's grid (exact before overflow handling, here AP_SAT) in input order, and casts
the sum to the result type (nnet_dense_latency.h:42-66, nnet_mult.h:70-73, ap_fixed_base.h:367-380 and
657-765). A data-free worst-case bound, B = max over neurons of sum |w| Xmax + |b| + (n_in + 1) LSB/2
from the quantised weights and the input types, bounds every partial sum: 22005.7 for enc and 3939.5
for dec, giving wrapping accumulators ap_fixed<18,16> and ap_fixed<15,13> (AP_RND, AP_WRAP;
DP_cal: <15,13> and <16,14>, AP_SAT) that cannot overflow (results/robustness_study/boundacc_bound.md). This is
DP_cal_boundacc; all other types stay as in DP_cal. An instrumented copy of the integer emulation
code, which reproduces the DP_cal scores bit for bit on all 4,998,652 events, counts 0
saturations on the accumulator path (bias, product and partial-sum casts) in every sample, so the
set S of events with accumulator-path saturation is empty; the only saturations are 5 enc result casts
(4 TT and 1 AA events, all with the score already at the SSE maximum 10485.7575; ReLU casts 0;
results/robustness_study/dpcal_saturation.csv). DP_cal_boundacc's trigger_top C-simulation equals DP_cal on
every event (D, events with any score difference, is empty, so D is a subset of S), with 0 decision
mismatches at the float cut, the matched cut and every per-chunk cut of the constant menu and both PD
rules (results/robustness_study/boundacc_vs_dpcal.csv). RTL co-simulation on the same 2,000 vectors: 0
mismatches.

| Tree, 5 ns | Network HLS cycles | Total latency | Post-synth LUT / FF / DSP | Network LUT (Vivado) | Post-route WNS / Fmax |
|---|---|---|---|---|---|
| DP_main | 5 | 10 cyc / 50 ns | 4454 / 3722 / 80 | 2080 | 0.982 ns / 248.9 MHz |
| DP_cal | 19 | 24 cyc / 120 ns | 7013 / 5631 / 80 | 4361 | 1.254 ns / 267.0 MHz |
| DP_cal_boundacc | 6 | 11 cyc / 55 ns | 4643 / 3565 / 80 | 2147 | 0.757 ns / 235.7 MHz |
| DP_cal_wrapall (ablation, not a safe design) | 5 | 10 cyc / 50 ns | 4427 / 3482 / 80 | 1932 | synthesis only |

Schedule evidence (HLS verbose schedule reports of the dense modules, committed unchanged as
results/robustness_study/sched/<run>/dense_latency_*_config2_s.verbose.sched.rpt (enc) and *_config4_s (dec);
line numbers below refer to the enc files).
Direct: the pipeline depth (line 73) is 2 for DP_main, 14 for DP_cal, 3 for DP_cal_boundacc and 2 for
DP_cal_wrapall. Direct: in DP_cal, each accumulation add (e.g. line 284, add_ln58) is followed by the
saturation selects on its result (lines 295-297) and the next add takes the selected value as an
operand (line 315, add_ln58_50 = add %select_ln58_2, ...). Derived from the same reports (longest
dependency path of add operations over the operation operands, `python -m l1trig.robust.add_depth
results/robustness_study/sched`, output in results/robustness_study/add_depth.txt): 26
adds for DP_cal (25 products plus the bias, a serial chain) against 7 (DP_main), 8 (DP_cal_boundacc)
and 7 (DP_cal_wrapall), which include the adds inside the constant multiplications. That these short
paths are tree-like reassociations is inference: the reports show reordered operands (e.g.
DP_cal_boundacc lines 426-428) but no explicit tree structure. The dec layer has 2 inputs and a short
path (depth 4) in all four. Inference: the one remaining network cycle of DP_cal_boundacc over
DP_main and DP_cal_wrapall comes from the saturating casts it keeps (inputs, layer results).

The bounded accumulator preserves the full quantised sum within the statically established input
and weight bounds, leaving saturation to the layer-result cast. This is a reference-model design
result, not evidence from events that saturated DP_cal's accumulators: no accumulator-path saturation
occurred in the tested data.

Verdict: the accumulator-path hypothesis is supported. With statically bounded wrapping accumulators
the network returns to 6 HLS cycles (DP_main 5) and the trigger to 11 cycles (55 ns), with scores and
decisions bit-identical to DP_cal on all events. Sizing accumulators by worst-case bit growth is a
standard technique; the result here is the measured cost of saturating accumulators in this trigger
(14 extra cycles) and a bit-exact, data-free alternative, for the reference model only.

Selected sets (descriptive). The DP_cal-versus-float background Jaccard (0.984 to 0.9995) lies
inside the float-versus-float-resampled range in every model (5th-95th percentile about 0.97 to
0.999).

Exploratory (not part of H1). Models with a lower float cut show larger DP_cal effects: Spearman
correlation over the 10 models between the float cut and 1 - Jaccard(bkg) is -0.988
(permutation p 0.0001), with |rate shift| -0.669 (p 0.037) and with |matched dTT| -0.527
(p 0.12); for DP_TRN_cal the three correlations are -0.903 to -0.927 (p <= 0.004). This is
confounded with latent usage: the float cut correlates with the smaller latent's activity at
-0.733 (p 0.021); the four lowest-cut models (seed7, seed2, seed8, seed3) have both latents at
least 0.879 active, while seed1 and seed5 (high cut) have one latent at 0.603 and 0.662. With 10
models the two cannot be separated. In seed7, making the weights and biases wide reduces the
DP_cal background flips from 67 to 39, matched dTT from 0.116 to 0.017 pp and the rate shift from
0.794 to 0.120 kHz; widening the layer results and accumulators reduces flips to 44; widening the
input or the score stage does not reduce them, so weight quantisation is the main driver there.
In seed2 the TT deficit is uniform across NPV quintiles (-0.207 to -0.241 pp); per-chunk rate
differences under PD rule (a) are at most 6 kHz except one chunk each in seed7 and seed8
(17.85 kHz).

Exploratory: seed2 group diagnostic (same method as seed7 and seed1; from DP_cal, one tensor group
made wide at a time). "in" / "out" says only whether the point estimate lies inside seed2's
existing sigma_cal (rate 1.564 kHz, matched TT 0.120 pp, matched AA 0.024 pp); it is not a
pass/fail test (no resampling).

| Group made wide | Bkg flips | Jaccard bkg | Rate shift [kHz] | Matched dTT [pp] | Matched dAA [pp] |
|---|---|---|---|---|---|
| none (DP_cal) | 54 | 0.9871 | +0.337 (in) | -0.248 (out) | -0.036 (out) |
| input | 52 | 0.9876 | +0.144 (in) | -0.235 (out) | -0.032 (out) |
| weights + biases | 52 | 0.9876 | -0.193 (in) | -0.047 (in) | -0.010 (in) |
| layer results / accumulators | 53 | 0.9874 | +0.602 (in) | -0.212 (out) | -0.025 (out) |
| score stage | 51 | 0.9878 | +0.217 (in) | -0.233 (out) | -0.032 (out) |

Only widening the weights and biases brings seed2's matched dTT and dAA inside its margins; the
background flips hardly change in any row, so in seed2 weight quantisation acts mainly on the
signal efficiency at the matched cut. As in seed7, weights are the main driver.

Exploratory: float strength per model (post hoc). Float PD rule (a) final cumulative efficiency,
own start.

| Model | Float cum. TT [%] | Float cum. AA [%] | Float cut | Latent activity | DP_cal all 7 metrics |
|---|---|---|---|---|---|
| ref | 83.84 | 12.54 | 192.8 | 1.000 / 0.839 | pass |
| seed1 | 77.70 | 12.60 | 471.4 | 0.936 / 0.603 | pass |
| seed2 | 50.04 | 8.06 | 126.2 | 1.000 / 1.000 | fail |
| seed3 | 57.57 | 8.61 | 131.5 | 0.879 / 1.000 | fail |
| seed4 | 78.82 | 12.61 | 352.9 | 0.807 / 1.000 | pass |
| seed5 | 79.59 | 12.70 | 361.8 | 1.000 / 0.662 | pass |
| seed6 | 86.39 | 12.63 | 206.3 | 0.822 / 0.935 | pass |
| seed7 | 65.27 | 8.68 | 103.2 | 0.977 / 0.982 | pass |
| seed8 | 62.97 | 7.97 | 129.7 | 0.884 / 1.000 | fail |
| seed9 | 80.21 | 12.71 | 390.4 | 0.927 / 0.993 | pass |

As a post-hoc observation, the three failing models are also the three weakest in float TT (50.04,
57.57, 62.97 %) and three of the four weakest in float AA; seed7 is the fourth weak model in float
and passes.

![DP_cal forest](../results/robustness_study/forest_dcal.png)
![controls](../results/robustness_study/forest_controls.png)

## 4. Limitations

- One model architecture (25 -> 2 -> 25 autoencoder), post-training quantisation only.
- The stages before the robustness study use oracle-sized integer bits, profiled on the evaluation events including the
  signal samples (src/l1trig/ae/ranges.py:68-77); the robustness study showed that sizing on the training
  background only gives the same decisions in all 10 models.
- The robustness study's conclusions are scoped to the DP_cal recipe, this architecture and 10 training runs of
  one pipeline; the equivalence criterion passed in 7 of 10 models, so H1 is not supported.
- The robustness study's models differ only in torch seed (initialisation and batch order); they share the data
  split and the training pipeline.
- The PD resampling keeps chunk order and run conditions fixed, so it excludes uncertainty from
  changing run conditions.
- sigma_cal is estimated from data and then treated as a fixed margin.
- The hardware flow numbers are for DP_main; DP_cal was synthesised for the reference model
  only (Section 3.8), and its integer bits, so its cost, differ per model.
- Timing is out-of-context (register-to-register, I/O unconstrained); Fmax comes from WNS at one
  constrained period.
- xcku5p is not a CMS L1 part, and nothing ran on hardware.

## 5. Next steps

- Proposed follow-up test (not run): a scale-aware precision rule, chosen from the seed2 and seed7
  diagnostics before any new training, tested with the robustness study protocol on held-out torch seeds
  10-14 only, never on the 10 models that showed the pattern. The rule's tensor group and form must
  be fixed in a protocol amendment before training, and the test must address the latent-usage
  confound (for example by reporting latent activity per model, or by adding models with
  controlled latent use).
- Separating score scale from latent usage.
- Bounded wrapping accumulators (DP_cal_boundacc) for the other nine models: the bound and the
  saturation and equality checks are per model; only the reference model was built (11 cycles
  against 24 for DP_cal, Section 3.8).
- RL / GFPO controllers (Ding et al.) driven by fixed-point scores.
- Quantisation-aware training (QAT) for narrower types.
- Synthesis on a Virtex UltraScale+ part as used by CMS, with I/O-constrained implementation.

## Where each number comes from

| Number(s) | File |
|---|---|
| Float threshold 192.823, seed TT 41.93-84.89 %, AA 6.48-13.90 % | results/float_model/seed_spread_realdata.json |
| Spearman 0.950 (real-data bkg vs upstream) | results/float_model/validation.json |
| 46 sweep configs, wide flips 1/11/3, wide rate 99.99 kHz, wide ΔTT/ΔAA, A_wF4 / B_aF4 flips, D_cap flips 2/216/39 | results/precision_study/sweep.csv |
| DP_main / DP_main_TRN rates, flips, matched ΔTT/ΔAA; float rate 100.01 kHz | results/precision_study/design_points.csv |
| Upstream final cum. eff. 84.829/11.628, 87.831/13.156 | results/adaptive_replay/sanity_check.json |
| PD mean 81.80 kHz, cum. 83.836/12.541, Δ -0.028/-0.005, -0.254/-0.050, agreement, SSE_wrap14 -11.919, A_wF4 166.0 kHz | results/adaptive_replay/replay_summary.csv |
| Kp scan, DP_main within 0.034 pp TT | results/adaptive_replay/kp_scan.csv |
| Selected-set overlap at the float cut: 28 of 4156, 0.67 %, Jaccard 0.993 / 0.999 / 0.998 | results/robustness_study/step1_checks.json |
| C++ engine exactness, 3 x 1,662,241 | results/cpp_engine/check_summary.json |
| 251,388 / 2,337,445 / 99,226 evaluations/s and 83,796 / 779,148 entries/s (1 evaluation = network + score for one event, 3 per stream entry), CPU model, 24 threads | results/cpp_engine/throughput.json |
| Emulation exactness | results/integer_emulation/check_summary.json |
| GPU 225,180,851 and 67,496,813/s, CPU 1,316,869/s | results/integer_emulation/throughput.json |
| 4,998,652 events, saturated 29/26,805/3,600, C-sim mismatches | results/hardware_flow/csim_summary.json |
| HLS latency, II, HLS LUT (for the 2.5-3.3x ratio), csynth 18-23 s | results/hardware_flow/synth_summary.csv |
| Post-synth/post-route LUT/FF/DSP, WNS, Fmax | results/hardware_flow/vivado_summary.csv |
| Network / score module LUT/FF/DSP | results/hardware_flow/vivado_hierarchy.csv |
| Cosim 2,000 vectors, 0 mismatches, 21/10/18/20 cycles, II 1 | results/hardware_flow/cosim_summary.json |
| Robustness study per-model CIs, sigma_cal, pass/fail; models passing per recipe; controls | results/robustness_study/criterion.csv, results/robustness_study/criterion_summary.json |
| Robustness study signed and absolute medians, signed worst cases, across-model intervals | results/robustness_study/summary_over_models.csv |
| DP_cal vs DP_main_oracle: 0 decision mismatches, differences at >= 655.36 | results/robustness_study/dpcal_vs_oracle.csv |
| DP_cal (ref) hardware next to DP_main tree 5 ns | results/robustness_study/dpcal_hw.csv |
| DP_cal (ref) C-sim equality, network / score module split | build/robustness_study/dpcal_hw/csim_summary.json, synth_summary.csv, vivado_hierarchy.csv |
| DP_cal_boundacc bound and types | results/robustness_study/boundacc_bound.md, results/robustness_study/boundacc_types.json |
| DP_cal saturation counts (S) | results/robustness_study/dpcal_saturation.csv |
| DP_cal_boundacc vs DP_cal (D, decision mismatches) | results/robustness_study/boundacc_vs_dpcal.csv |
| DP_cal_boundacc / wrapall hardware, network cycles | results/robustness_study/dpcal_hw.csv; network LUT: build/robustness_study/boundacc/vivado_hierarchy.csv |
| Schedule evidence (pipeline depth, chain) | results/robustness_study/sched/<run>/*.verbose.sched.rpt |
| Add-chain depths 26 / 7 / 8 / 7 (enc), 4 (dec) | results/robustness_study/add_depth.txt (src/l1trig/robust/add_depth.py) |
| Jaccard vs float-vs-float resampled | results/robustness_study/jaccard.csv |
| Spearman correlations, latent activity | results/robustness_study/exploratory_scale.json |
| Group diagnostic (seed7, seed1, seed2) | results/robustness_study/exploratory_groups.csv |
| Float strength per model vs DP_cal verdict | results/robustness_study/exploratory_float_strength.csv |
| NPV-binned and per-chunk deltas | results/robustness_study/exploratory_npv_bins.csv, results/robustness_study/exploratory_chunks.csv |
