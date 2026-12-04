# TriggerLab: an anomaly-detection trigger in FPGA fixed point

## Summary

I took a small anomaly-detection trigger, moved it from floating point to the fixed-point arithmetic an FPGA uses, and measured which keep-or-drop decisions change and what the circuit costs. The model is a 25 -> 2 -> 25 autoencoder trained on CMS 2016 Open Data. I measure signal efficiency on two simulated signals: top-quark pairs (TT) and an exotic Higgs decay to four b quarks (AA). dTT and dAA are the change in TT and AA efficiency against float, in percentage points (pp). A matched-rate comparison sets each design's cut so that its background rate equals float's. The PD controller is a proportional-derivative controller that moves the cut chunk by chunk to hold the background rate.

| Finding | Numbers | Section |
|---|---|---|
| On the reference model, the reference design stays close to float. | Background rate at the float cut 100.01 kHz, the same as float; matched-rate dTT / dAA -0.043 / -0.009 pp; under the PD controller, final cumulative dTT / dAA -0.028 / -0.005 pp. At the float cut, float selects 4156 background events, and the reference design drops 14 of them and adds 14 others (28 decisions change). | 3.2, 3.3 |
| A wrapping score sum fails without changing the rate. | The wrapping-sum control loses 11.919 pp TT under the PD controller, while its background rate stays normal (mean 82.32 kHz against 81.80 kHz for float). | 3.3 |
| Adding the score terms as a tree is exact and faster. | Reference design at 5 ns: from 21 cycles (105 ns) to 10 cycles (50 ns), II = 1 (a new event every clock cycle), on xcku5p. Estimates, not hardware. | 3.5 |
| Every implementation agrees on the events checked. | 0 mismatches from Python to RTL co-simulation. The C++ engine and integer emulation checks use 3 x 1,662,241 matched events, HLS C-simulation covers all 4,998,652 events, and RTL co-simulation covers 2,000 selected vectors per run (top-score background, saturated-jet and random events). | 3.4 |
| The recipe holds in 7 of 10 trained models, so my pre-registered hypothesis is not supported. | The training-sized design passes in 7 of 10 models; seed2 fails 6 of 7 metrics, and seed3 and seed8 fail matched AA narrowly. Sizing on training or on evaluation events gives the same decisions at every threshold checked; the scores differ only at or above 655.36. | 3.6 |
| Saturating network accumulators cost latency; bounded wrapping ones are exact and faster (reference model only). | Saturating accumulators cost the training-sized design 24 against 10 cycles. Accumulators bounded from the weights and input types bring it to 11 cycles (55 ns), bit-identical to the training-sized design on all 4,998,652 events. | 3.7 |

## 1. Why

The Level-1 trigger at the LHC decides on FPGAs, within a fixed time, which of the 40 MHz of proton-proton collisions to keep. An anomaly-detection trigger keeps collisions that an autoencoder rebuilds badly. Its cut sits far in the tail of the score distribution: only about 0.25 % of background events pass, roughly 400x rejection. So a small rounding shift or an overflow decides which few events survive.

Two recent studies run such a trigger and adapt its cut online. Emami et al. ("Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time", arXiv:2601.08910) use a proportional-derivative (PD) controller. Ding et al. ("Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", arXiv:2606.23993) learn the controller with reinforcement learning. Both score collisions with a float autoencoder. A real Level-1 trigger runs the network in FPGA fixed point.

I asked two questions. Does the trigger keep its rate and signal efficiency in fixed point? And what does the full trigger, network plus score, cost in latency and resources? The data are the CMS 2016 Open Data derived L1 jet samples (Zenodo 10.5281/zenodo.17399948).

## 2. Method

### 2.1 Pipeline

| Stage | What I did |
|---|---|
| Float model | Retrained the upstream float autoencoder in PyTorch: 25 inputs (8 jets x (eta, phi, pT) plus the number of primary vertices, NPV), 25 -> 2 -> 25, ReLU. Trained on real-data background (`Trigger_food_Data`); validated against upstream's precomputed scores. |
| Precision study | Converted it with hls4ml after training, swept fractional bits per tensor group over 46 configs, scored in a C++ `ap_fixed` score stage, and picked design points. |
| Adaptive replay | Replayed upstream's real-data constant menu and PD controller, 74 chunks of 20,000 events, with float and fixed-point scores. |
| C++ engine | Streamed the inputs as a ROOT RNTuple through a C++ RDataFrame engine compiled with the hls4ml firmware. |
| Integer emulation | Emulated `ap_fixed` with plain int64 arithmetic, as a CUDA kernel and a CPU build. |
| Hardware flow | Put the network and score stage into one HLS top (`trigger_top`) with a sequential or a tree score stage, then ran Vitis HLS 2025.2.1 C-synthesis, Vivado 2025.2.1 out-of-context synthesis, place and route, and RTL co-simulation on xcku5p-ffvb676-2-e. |
| Robustness study | Tested the recipe on ten trained models under a protocol fixed in advance (Section 2.4). |

The evaluation set is the full unmatched background, TT and AA (`HToAATo4B`) samples: 4,998,652 events. An event's score is SSE / 25, where SSE is the sum of the 25 squared reconstruction errors.

### 2.2 Designs

I use plain names in this report. The code names appear in the result files.

| Name | Code name | What it is |
|---|---|---|
| Reference design | DP_main | Fractional bits: inputs 5, other activations 2, weights 8; rounds to nearest (AP_RND); one guard integer bit; score difference and square terms with 4 fractional bits; saturating SSE of 18 bits, 14 of them integer |
| Reference design, truncation | DP_main_TRN | The reference design with truncation |
| Reference design, 2-bit inputs | DP_inF2 | 2 input fractional bits instead of 5 |
| Narrow-weight design | DP_narrow | 6 weight fractional bits instead of 8 |
| 32-bit wide control | wide | `ap_fixed<32,16>` everywhere; near float |
| Wrapping-sum control | SSE_wrap14 | 32-bit wide network with a wrapping SSE `ap_ufixed<18,14,AP_TRN,AP_WRAP>`: 18 bits, 14 of them integer; score ceiling 655.36 |
| Training-sized design | DP_cal | The reference design's fractional bits and rounding; integer bits sized per model on its training background plus 1 guard bit; saturation on every type |
| Training-sized narrow design | DP_narrow_cal | The narrow-weight design, sized the same way |
| Training-sized design, truncation | DP_TRN_cal | The truncating design, sized the same way |
| Evaluation-sized design | DP_main_oracle | The reference design's recipe with integer bits profiled on each model's evaluation events |
| 40-bit wide control | wide40 | `ap_fixed<40,24>` network; null control |
| Wrapping-sum controls | wrap14, wrap_m | The 40-bit wide network with a wrapping SSE capped at 2^14 (wrap14) or at a per-model cap (wrap_m); negative controls |
| Bounded-accumulator design | DP_cal_boundacc | The training-sized design with wrapping network accumulators sized by a worst-case bound |
| All-wrapping ablation | DP_cal_wrapall | Every accumulator wraps; not a safe design |

### 2.3 Scores, pass rules and integer bits

Every software stage scores an event as the double value SSE / 25, the per-event mean squared error. The precision study counts a pass as score > threshold (strict), at the float cut and at the matched cut. The adaptive replay and the C++ engine use upstream's rule, score >= cut. The integer emulation only computes scores. The hardware flow's `trigger_top` outputs the SSE and implements no comparison.

In every fixed-point stage before the robustness study, I profiled the integer bits of every tensor on the evaluation events, signal samples included (`src/l1trig/ae/ranges.py:68-77`). Those results use evaluation-sized integer bits. Section 3.6 shows that sizing on the training background only gives the same decisions.

### 2.4 How I tested other models

Before training any new model, I fixed the test in [PROTOCOL_robustness_study.md](PROTOCOL_robustness_study.md). Amendments 1-3 are dated before the steps they affect. I used ten models: the five I already had and five new ones trained with torch seeds 5-9 through the same float pipeline. I dropped none.

The design under test is the training-sized design. Each model gets seven metrics, each paired against the same model in float:

| Metric | Measured as |
|---|---|
| Rate at the float cut | background rate change [kHz] |
| Matched dTT, matched dAA | signal efficiency change at a cut matched to float's rate [pp] |
| PD (a) dTT, PD (a) dAA | final cumulative efficiency change under the PD controller with gain Kp = 15 [pp] |
| PD (b) dTT, PD (b) dAA | the same with the gain scaled to the model's cut, Kp_m = 15 cut_m/cut_ref, where cut_m is the model's float cut and cut_ref the reference model's [pp] |

The pass rule is a TOST-style equivalence check. The margin sigma_cal comes from 1000 background-only resamples and is then treated as fixed. The 90 % CI of each effect is a bootstrap percentile interval from 1000 joint paired resamples, resampled within chunks for PD. A model-metric check passes if its CI lies inside +-sigma_cal. Put plainly, a metric passes when the change from fixed point, including its uncertainty, is smaller than the uncertainty that comes from calibrating the cut on background. My pre-registered hypothesis, H1, was that the training-sized design passes all seven metrics in all ten models: 70 checks.

## 3. Results

### 3.1 Float model

How close is my float model to upstream's, and how much does the training seed matter?

| Quantity | Value |
|---|---|
| Float cut, p99.75 of the real-data background | 192.823 |
| Spearman correlation of my background scores with upstream's | 0.950 |
| NPV-matched TT pass fraction over five training seeds | 41.93 % to 84.89 % |
| NPV-matched AA pass fraction over five training seeds | 6.48 % to 13.90 % |

![score distributions](../results/float_model/score_distributions.png)

My model ranks background events much like upstream's. The training seed alone moves signal efficiency a lot, before any quantisation, so I compare every fixed-point design with its own float model.

### 3.2 Which bits matter?

Which tensor groups need the most bits, and does the score sum's width or its overflow mode matter more? Flips are events whose decision at the float cut differs from float's.

| Setting (rest of the trigger wide) | Flips bkg / TT / AA |
|---|---|
| 32-bit wide control | 1 / 11 / 3 |
| Weights alone at 4 fractional bits (A_wF4) | 1535 / 79231 / 17797 |
| Activations alone at 4 fractional bits (B_aF4) | 19 / 1564 / 281 |
| Saturating SSE with 13 to 32 integer bits | 2 / 216 / 39 |
| Wrapping SSE, 18 bits with 14 integer bits (cap2^14_WRAP) | 89 / 272460 / 14860 |

![sweep](../results/precision_study/sweep.png)

| Design | Bkg rate at float cut [kHz] | Flips bkg / TT / AA | Matched-rate dTT / dAA [pp] |
|---|---|---|---|
| float | 100.01 | - | - |
| Reference design | 100.01 | 28 / 1526 / 255 | -0.043 / -0.009 |
| Reference design, truncation | 101.14 | 117 / 8301 / 1416 | -0.313 / -0.072 |
| 32-bit wide control | 99.99 | 1 / 11 / 3 | -0.000 / +0.000 |

With a wide network the trigger is effectively float. The weights are the most sensitive group. For the score sum, the overflow mode matters more than the width: with the same network and the same 18-bit sum with 14 integer bits (D_cap2^14 against cap2^14_WRAP), changing only saturation to wrapping raises the flips as shown and gives a matched-rate ΔTT of -11.907 pp (`results/precision_study/sse_wrap_demo.json`).

### 3.3 The trigger under rate control

What happens when the PD controller moves the cut chunk by chunk?

| Run | Result |
|---|---|
| My replay of upstream's loop against upstream's saved results | Equal: 84.829 / 11.628 % fixed menu and 87.831 / 13.156 % PD, final cumulative TT / AA |
| Float, PD controller | Mean rate 81.80 kHz; 83.836 / 12.541 % cumulative TT / AA |
| Reference design against float, PD | dTT / dAA -0.028 / -0.005 pp; decision agreement 0.99999 / 0.99935 / 0.99976 and selection Jaccard index (shared kept events over all kept events; 1 means the same set) 0.993 / 0.999 / 0.998 (bkg / TT / AA) |
| Reference design, Kp scan from 15 to 50 | Within 0.034 pp TT of float at every Kp |
| Reference design, truncation, against float, PD | -0.254 / -0.050 pp |
| Wrapping-sum control against float, PD | Loses 11.919 pp TT under the PD controller; mean rate 82.32 kHz against 81.80 kHz for float |
| Weights at 4 fractional bits, at the float cut | Reaches 166.0 kHz in one chunk |

![rates](../results/adaptive_replay/rate_vs_chunk.png)
![cumulative efficiency](../results/adaptive_replay/cum_eff.png)

The wrapping sum turns very high scores into low ones, and the controller sees only the background rate, so rate monitoring would not reveal the efficiency loss. These effects are measured paired within one model; Section 3.6 covers ten.

### 3.4 Do all implementations agree?

Do the Python, C++, emulated and hardware versions compute the same scores?

| Check | Events | Mismatches |
|---|---|---|
| My Python loop on upstream's score02 against upstream's saved results | 74 chunks | 0 (all 10 arrays equal) |
| ROOT C++ engine against the Python adaptive replay (reference design scores and per-chunk results) | 3 x 1,662,241 | 0 |
| CUDA and CPU integer emulation against the C++ engine (reference design) and Python (truncation, wrapping-sum control) | 3 x 1,662,241 per variant | 0 |
| hls4ml Vitis backend against Vivado backend network output (reference design) | 4,998,652 | 0 |
| HLS `trigger_top` C-simulation against the `fixed.h` emulation and the precision study's Python (all points, tree included) | 4,998,652 per point | 0 |
| Tree against sequential `trigger_top` | 4,998,652 per tree run | 0 |
| RTL co-simulation against C-simulation: the four hardware-flow runs, plus the training-sized and bounded-accumulator designs (Section 3.7) | 2,000 vectors per run, 6 runs | 0 |

The 2,000 vectors are the 500 highest-scoring background events, 500 saturated-jet events and 1,000 random events. The full event set contains every saturated-jet event (29 / 26,805 / 3,600). For the four hardware-flow runs, co-simulation measured 21 / 10 / 18 / 20 cycles at II = 1, equal to the HLS estimates.

I measured throughput on one laptop (Intel Core Ultra 9 275HX, RTX 5070 Laptop GPU). One evaluation is the network and score stage for one event. Each ROOT stream entry holds three events (background, matched TT, matched AA), so entries/s = evaluations/s / 3.

| Engine | Evaluations/s | Notes |
|---|---|---|
| Python hls4ml + ctypes | 99,226 | |
| ROOT C++ engine, 1 thread | 251,388 | 83,796 entries/s |
| ROOT C++ engine, ImplicitMT, 24 threads | 2,337,445 | 779,148 entries/s; RNTuple written in 76 compressed clusters of about 2 MiB so the pool has enough tasks |
| Integer emulation, 1 CPU thread | 1,316,869 | |
| Integer emulation, GPU kernel only | 225,180,851 | |
| Integer emulation, GPU with host-device copies | 67,496,813 | |

The emulation numbers are software throughput, not FPGA throughput.

### 3.5 Hardware cost and the tree score stage

What does the full trigger cost, and can the score stage be faster without changing a bit? `trigger_top` is the hls4ml network, kept as its own module, plus the score stage. It outputs the SSE in the design's sse type; the cut stays outside, in software. All runs reach II = 1.

| Run (5 ns unless noted) | HLS latency | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---|---|---|
| Reference design, sequential | 21 cyc / 105 ns | 4816 / 4220 / 80 | 0.599 ns / 227.2 MHz |
| Reference design, tree | 10 cyc / 50 ns | 4454 / 3722 / 80 | 0.982 ns / 248.9 MHz |
| Reference design, truncation, sequential / tree | 18 / 7 cyc | 4054 / 3482 / 78 ; 4008 / 3050 / 78 | synth only |
| Narrow-weight design, sequential / tree | 20 / 9 cyc | 5138 / 3959 / 47 ; 4778 / 3461 / 47 | synth only |
| 32-bit wide control | 15 cyc / 75 ns | 22769 / 7687 / 102 | 0.446 ns / 219.6 MHz |
| Reference design @ 2.778 ns, sequential | 40 cyc / 111 ns | 4571 / 6549 / 80 | 0.357 ns / 413.1 MHz |
| Reference design @ 2.778 ns, tree | 19 cyc / 52.8 ns | 4388 / 5854 / 80 | 0.188 ns / 386.1 MHz |

| Module, reference design at 5 ns, post-synthesis | LUT / FF / DSP |
|---|---|
| Network | 2081 / 888 / 55 |
| Sequential score stage | 2234 / 2517 / 25 |
| Tree score stage | 1876 / 2030 / 25 |

![resources and latency](../results/hardware_flow/resources_latency.png)

The sequential saturating SSE is a chain of 25 additions and takes most of the latency (14 of 21 cycles). Saturating once at the end gives the same bits as saturating after every addition, because every term is non-negative and rounding the running sum equals rounding each term, so the tree form cuts the score stage to 3 cycles. This does not hold for a wrapping sum. HLS LUT estimates overstate Vivado's count by 2.5-3.3x for the design points; for the 32-bit wide control the two roughly match (about 1.0x). All resource numbers above are from Vivado.

### 3.6 Does the recipe hold for other trained models?

Everything above comes from one trained model. Here I apply the test of Section 2.4 to ten.

**Controls.** The 40-bit wide control is the null control and should pass. The two wrapping-sum controls are negative controls and should fail. The 40-bit wide control passed all metrics in all 10 models, and both wrapping-sum controls failed in all 10.

**Verdict.** **H1 is not supported.** The training-sized design is equivalent to float within calibration uncertainty, at the 5 % level, on all seven metrics in 7 of 10 models.

| Design | Models passing all seven metrics |
|---|---|
| Training-sized design | 7 of 10: ref, seed1, seed4, seed5, seed6, seed7, seed9 |
| Training-sized narrow design | 6 of 10 |
| Training-sized design, truncation | 2 of 10 |
| Evaluation-sized design | 7 of 10, the same models as the training-sized design |

| Failing model | Metrics failed | Worst metric | Effect [pp] | 90 % CI [pp] | sigma_cal [pp] |
|---|---|---|---|---|---|
| seed2 | 6 of 7 | matched dTT | -0.248 | [-0.293, -0.233] | 0.120 |
| seed3 | matched dAA only | matched dAA | -0.026 | [-0.032, -0.015] | 0.028 |
| seed8 | matched dAA only | matched dAA | -0.018 | [-0.027, -0.012] | 0.025 |

seed2 fails 6 of 7 metrics, and its matched dTT interval lies far outside its margin. seed3 and seed8 fail narrowly: their intervals end 0.004 and 0.002 pp beyond margins of about 0.025 pp. H1 needs all 70 checks to pass, so an effect sitting close to its margin can make it fail. The margin comes from recalibrating on the full 1.66M-event background, which is stricter (a smaller sigma_cal) than an operational calibration on 40,000 events would be.

**Effect sizes over the ten models** (signed = variant minus float):

| Metric | Median of signed effects | Median of absolute effects | Worst case: \|effect\| (interval), sign, model |
|---|---|---|---|
| Rate at float cut [kHz] | +0.072 (0.048 to 0.168) | 0.084 | 0.794 (0.553 to 1.108), positive, seed7 |
| Matched dTT [pp] | +0.023 (0.006 to 0.027) | 0.050 | 0.248 (0.233 to 0.293), negative, seed2 |
| Matched dAA [pp] | -0.000 (-0.004 to 0.004) | 0.009 | 0.036 (0.031 to 0.045), negative, seed2 |
| PD (a) dTT [pp] | +0.013 (-0.006 to 0.030) | 0.061 | 0.336 (0.254 to 0.401), negative, seed2 |
| PD (a) dAA [pp] | +0.000 (-0.008 to 0.004) | 0.013 | 0.051 (0.033 to 0.067), negative, seed2 |
| PD (b) dTT [pp] | +0.022 (-0.006 to 0.031) | 0.071 | 0.342 (0.219 to 0.403), negative, seed2 |
| PD (b) dAA [pp] | +0.004 (-0.009 to 0.005) | 0.011 | 0.047 (0.030 to 0.063), negative, seed2 |

Intervals are 90 % intervals of the median (signed) and of the largest absolute effect over the ten models. They come from event resampling only, conditional on these ten training runs, so they leave out run-to-run variation.

The effects stay small. The worst matched TT effect is -0.248 pp, and the largest TT effect is -0.342 pp under PD rule (b); both are in seed2. Every rate shift (largest 0.794 kHz) is below that model's sigma_cal for rate (1.48 to 1.56 kHz). As a descriptive check, the background Jaccard index of the training-sized and float selections (0.984 to 0.9995) lies inside the float-versus-float-resampled range (5th-95th percentile about 0.97 to 0.999) in every model.

![training-sized design, per-model intervals](../results/robustness_study/forest_dcal.png)
![controls](../results/robustness_study/forest_controls.png)

**Did sizing on the evaluation events change any decision?** The evaluation-sized design repeats the sizing I used before this study, so I compared its decisions with the training-sized design's in all ten models and all three samples:

| Cut | Decision mismatches |
|---|---|
| Float cut | 0 |
| Each variant's own matched cut | 0 |
| Every per-chunk cut of the constant menu and both PD rules | 0 |

The per-chunk cut sequences are also equal. The scores differ only for events at or above 655.36, where the evaluation-sized 2^14 SSE saturates, and that is above every model's float cut. So for this recipe, the evaluation-sized integer bits of the earlier stages did not change any decision.

**Exploratory, not part of H1.** I looked for a pattern in which models fail. These observations are post hoc:

| Observation over the ten models (training-sized design) | Value |
|---|---|
| Spearman, float cut vs 1 - Jaccard(bkg) | -0.988 (permutation p 0.0001) |
| Spearman, float cut vs \|rate shift\| | -0.669 (p 0.037) |
| Spearman, float cut vs \|matched dTT\| | -0.527 (p 0.12) |
| Spearman, float cut vs activity of the smaller latent | -0.733 (p 0.021) |
| Float TT of the three failing models | 50.04, 57.57, 62.97 % (the three weakest in float) |

Models with a lower float cut show larger effects, but the float cut is confounded with latent usage, and with ten models I cannot separate the two. The three failing models are also the three weakest in float TT, but seed7, the fourth weakest, passes. Widening one tensor group at a time in seed7 and seed2 points to weight quantisation as the main driver in both (`results/robustness_study/exploratory_groups.csv`).

### 3.7 Bounded accumulators (reference model only)

Why is the training-sized design slower in hardware, and can that be fixed without changing a score? I ran the hardware flow, unchanged except for reading the types, on the reference model's training-sized types (tree score stage, 5 ns, xcku5p-ffvb676-2-e).

| Tree, 5 ns | Network HLS cycles | Total latency | Post-synth LUT / FF / DSP | Network LUT (Vivado) | Post-route WNS / Fmax |
|---|---|---|---|---|---|
| Reference design | 5 | 10 cyc / 50 ns | 4454 / 3722 / 80 | 2080 | 0.982 ns / 248.9 MHz |
| Training-sized design | 19 | 24 cyc / 120 ns | 7013 / 5631 / 80 | 4361 | 1.254 ns / 267.0 MHz |
| Bounded-accumulator design | 6 | 11 cyc / 55 ns | 4643 / 3565 / 80 | 2147 | 0.757 ns / 235.7 MHz |
| All-wrapping ablation (not a safe design) | 5 | 10 cyc / 50 ns | 4427 / 3482 / 80 | 1932 | synthesis only |

C-simulation of the training-sized design reproduced the robustness study's scores bit for bit on all 4,998,652 events, the tree equalled the sequential form, and RTL co-simulation on the same 2,000 vectors gave 0 mismatches. The extra latency is in the network. Its types are as wide as the reference design's or up to 2 bits narrower, but they saturate where the reference design's wrap, so the cost points to the saturation logic rather than to wider types. Type widths differ per model, so this is not a cross-model hardware claim.

To test that, I built the bounded-accumulator design. A worst-case bound computed from the quantised weights and the layer input types, using no event data, sizes wrapping accumulators that cannot overflow; saturation stays at the layer-result casts. (The input types themselves are sized on training background.) Its C-simulation equals the training-sized design on every event, with 0 decision mismatches at the float cut, the matched cut and every per-chunk cut of the constant menu and both PD rules. RTL co-simulation on the same 2,000 vectors gave 0 mismatches.

| Evidence | Reference design | Training-sized design | Bounded-accumulator design |
|---|---|---|---|
| Network HLS cycles | 5 | 19 | 6 |
| Longest add chain in the encoder (HLS schedule) | 7 | 26 | 8 |
| Worst-case accumulator bound, encoder / decoder | - | - | 22005.7 / 3939.5 |

The accumulator-path hypothesis is supported: with bounded wrapping accumulators the trigger returns to 11 cycles (55 ns), with scores and decisions bit-identical to the training-sized design. Sizing accumulators by worst-case bit growth is a standard technique. The result here is the measured cost of saturating accumulators in this trigger (14 extra cycles) and a bit-exact, data-free alternative, for the reference model only. It is a design result, not evidence from events that saturated: an instrumented emulation counted no accumulator-path saturation in the tested data. The bound, the saturation counts and the HLS schedule reports are in `results/robustness_study/` (`boundacc_bound.md`, `dpcal_saturation.csv`, `sched/`).

## 4. Limitations

- One model architecture (25 -> 2 -> 25 autoencoder), quantised after training only.
- The stages before the robustness study use evaluation-sized integer bits, profiled on the evaluation events including the signal samples (`src/l1trig/ae/ranges.py:68-77`). The robustness study showed that sizing on the training background only gives the same decisions in all 10 models.
- The robustness study's conclusions are scoped to the training-sized recipe, this architecture and 10 training runs of one pipeline. The equivalence criterion passed in 7 of 10 models, so H1 is not supported.
- The ten models differ only in torch seed (initialisation and batch order). They share the data split and the training pipeline.
- The PD resampling keeps chunk order and run conditions fixed, so it excludes uncertainty from changing run conditions.
- sigma_cal is estimated from data and then treated as a fixed margin.
- The hardware-flow numbers are for the reference design. The training-sized design was synthesised for the reference model only (Section 3.7), and its integer bits, and so its cost, differ per model.
- Timing is out-of-context (register-to-register, I/O unconstrained). Fmax comes from WNS at one constrained period.
- xcku5p is not a CMS Level-1 part, and nothing ran on hardware. A 2024 CMS paper reports that the CMS anomaly-detection networks were deployed on Xilinx Virtex-7 FPGAs (arXiv:2411.19506, section 2.2). Separately, only AXOL1TL was tested in the Run 3 Global Trigger test crate (arXiv:2411.19506, abstract).

## 5. Next steps

- A scale-aware precision rule, chosen from the seed2 and seed7 diagnostics before any new training (proposed, not run). It would be tested with the robustness protocol on held-out torch seeds 10-14 only, never on the 10 models that showed the pattern. The rule's tensor group and form must be fixed in a protocol amendment before training, and the test must address the latent-usage confound, for example by reporting latent activity per model or by adding models with controlled latent use.
- Separating score scale from latent usage.
- The bounded-accumulator design for the other nine models. The bound and the saturation and equality checks are per model; only the reference model was built (11 cycles against 24 for the training-sized design, Section 3.7).
- RL / GFPO controllers (Ding et al.) driven by fixed-point scores.
- Quantisation-aware training (QAT) for narrower types.
- Synthesis on a larger Virtex UltraScale+ part, with I/O-constrained implementation.

Every number comes from the committed files in `results/`.
