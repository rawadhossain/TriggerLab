# TriggerLab: a fixed-point anomaly-detection L1 trigger, from float model to RTL

## 1. Motivation

The self-driving-trigger study (Emami et al., "Towards a Self-Driving Trigger at the LHC:
Adaptive Response in Real Time", arXiv:2601.08910) runs a CMS-style Level-1
anomaly-detection (AD) trigger with an autoencoder score and adapts its threshold online with a
PD controller; the follow-up (Ding et al., arXiv:2606.23993) learns the controller with
reinforcement learning ("Learning to Trigger: Reinforcement Learning at the Large Hadron
Collider", arXiv:2606.23993). Both use a float autoencoder. A real L1 trigger runs the network in FPGA
fixed-point arithmetic, and the AD threshold sits far in the tail of the score distribution
(about 400x background rejection), exactly where low-precision arithmetic is coarsest. This
project asks whether the trigger keeps its rate and signal efficiency in fixed point, and what
the full trigger (network + score) costs in latency and resources. Data: CMS 2016 Open Data
derived L1 jet samples, Zenodo 10.5281/zenodo.17399948.

## 2. Method

- **Phase 1A.** Retrain the upstream float autoencoder (25 inputs: 8 jets x (eta, phi, pT) +
  NPV; 25 -> 2 -> 25, ReLU; score = per-event MSE) in PyTorch and validate it against
  upstream's precomputed scores.
- **Phase 1B.** Convert it with hls4ml (post-training quantisation), sweep fractional bits per
  tensor group (46 configs), score in a C++ ap_fixed score stage, and pick design points.
- **Phase 2.** Replay upstream's real-data constant menu and PD controller (74 chunks of 20,000
  events) with float and fixed-point scores.
- **Phase 3.** Stream the inputs as a ROOT RNTuple and run network + score + menus in a C++
  RDataFrame engine compiled with the hls4ml firmware.
- **Phase 4.** Emulate ap_fixed with plain int64 arithmetic (CUDA kernel and CPU build).
- **Phase 5.** Put network and score stage into one HLS top (`trigger_top`), add a bit-exact
  tree score stage, C-synthesise every design point, and run Vivado out-of-context synthesis,
  place-and-route and RTL co-simulation on xcku5p-ffvb676-2-e.

Pass rules. Every software phase scores an event as the double value SSE / 25 (the per-event
MSE). Phase 1B (sweep and design points) counts a pass as score > threshold (strict) at the float
cut and at the matched cut. Phases 2 and 3 (replay and C++ engine) use upstream's rule,
score >= cut. Phase 4 only computes scores. Phase 5's trigger_top outputs the SSE and implements
no comparison.

Integer bits. In Phases 1B-6 the integer bits of every tensor were profiled on the evaluation
events, signal samples included (src/l1trig/ae/ranges.py:68-77): those results use
oracle-sized integer bits. Phase 7 tests a recipe whose integer bits are sized on the training
background only.

Design points (types in `results/phase1b/design_points_types.json`): **DP_main** (inputs F=5,
other activations F=2, weights F=8, AP_RND, one guard integer bit; score diff/sq F=4, saturating
18-bit SSE), **DP_main_TRN** (same with truncation), **DP_inF2**, **DP_narrow**, and **wide**
(ap_fixed<32,16> everywhere) as a near-float reference.

## 3. Results

### 3.1 Float model (Phase 1A)

Our float threshold (p99.75 of the real-data background) is 192.823; the Spearman correlation of
our background scores with upstream's is 0.950. Seed spread is large: across five training seeds
the NPV-matched TT pass fraction ranges from 41.93 % to 84.89 % and AA from 6.48 % to 13.90 %.

![score distributions](../results/phase1a/score_distributions.png)

### 3.2 Bit-width sweep and design points (Phase 1B)

With a wide (32,16) network the trigger is effectively float: 1 / 11 / 3 decision flips
(bkg / TT / AA) at the float cut. Weights are the most sensitive group: with 4 fractional bits
on the weights alone there are 1535 / 79231 / 17797 flips, against 19 / 1564 / 281 with 4 on the
activations alone. For the score accumulator the overflow mode matters more than its width: a
saturating SSE with 13 to 32 integer bits gives identical decisions (2 / 216 / 39 flips), while a
wrapping one silently loses high-score events (Phase 2 below).

![sweep](../results/phase1b/sweep.png)

| | Bkg rate at float cut [kHz] | Flips bkg / TT / AA | Matched-rate ΔTT / ΔAA [pp] |
|---|---|---|---|
| float | 100.01 | - | - |
| DP_main | 100.01 | 28 / 1526 / 255 | -0.043 / -0.009 |
| DP_main_TRN | 101.14 | 117 / 8301 / 1416 | -0.313 / -0.072 |
| wide | 99.99 | 1 / 11 / 3 | -0.000 / +0.000 |

### 3.3 Trigger replay (Phase 2)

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
effects are measured paired within one model; the results cover one reference model (n = 1).
A multi-model study with a within-model calibration-noise yardstick is planned in Phase 7
(docs/PROTOCOL_phase7.md).

![rates](../results/phase2/rate_vs_chunk.png)
![cumulative efficiency](../results/phase2/cum_eff.png)

### 3.4 Engines (Phases 3 and 4)

The ROOT RNTuple + RDataFrame engine reproduces the Phase 2 DP_main scores and all per-chunk
cuts, rates and efficiencies exactly. Throughput on this laptop (Intel Core Ultra 9 275HX): C++
One evaluation here means network + score stage for one event; each stream entry holds three
events (background, matched TT, matched AA), so entries/s = evaluations/s / 3. C++ engine:
251,388 evaluations/s (83,796 entries/s) single-threaded and 2,337,445 evaluations/s (779,148
entries/s) with ImplicitMT on a 24-thread pool; the RNTuple is written with about 2 MiB
compressed clusters (76 clusters) so the pool has enough tasks. Python hls4ml + ctypes:
99,226 evaluations/s. The integer emulation (same unit, one evaluation per event) runs
225,180,851 evaluations/s kernel-only on an RTX 5070 Laptop GPU (67,496,813/s including
host-device copies) and 1,316,869/s on one CPU thread.

### 3.5 Hardware (Phase 5)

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

![resources and latency](../results/phase5/resources_latency.png)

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
| ROOT C++ engine vs Python Phase 2 (DP_main scores + per-chunk results) | 3 x 1,662,241 | 0 |
| CUDA and CPU integer emulation vs C++ engine (DP_main) and Python (DP_main_TRN, SSE_wrap14) | 3 x 1,662,241 per variant | 0 |
| hls4ml Vitis backend vs Vivado backend network output (DP_main) | 4,998,652 | 0 |
| HLS trigger_top C-sim vs fixed.h emulation and Phase 1B Python (all points, incl. tree) | 4,998,652 per point | 0 |
| Tree vs sequential trigger_top | 4,998,652 per tree run | 0 |
| RTL co-simulation vs C-sim (DP_main, DP_main tree, DP_main_TRN, DP_narrow) | 2,000 vectors each | 0 |

Co-simulation measured 21 / 10 / 18 / 20 cycles at II = 1 for these four runs, equal to the HLS
estimates. The 2,000 vectors are the 500 highest-scoring background events, 500 saturated-jet
events and 1,000 random events. The Phase 5 event set (4,998,652) is the full unmatched
background + TT + AA set and contains every saturated-jet event (29 / 26,805 / 3,600).

## 4. Limitations

- One model architecture (25 -> 2 -> 25 autoencoder), post-training quantisation only.
- Phases 1B-6 use oracle-sized integer bits, profiled on the evaluation events including the
  signal samples (src/l1trig/ae/ranges.py:68-77); Phase 7 tests sizing on the training
  background only.
- Quantisation effects are measured paired within one model, and all results cover one
  reference model (n = 1); the multi-model study is Phase 7.
- Timing is out-of-context (register-to-register, I/O unconstrained); Fmax comes from WNS at one
  constrained period.
- xcku5p is not a CMS L1 part, and nothing ran on hardware.

## 5. Next steps

- RL / GFPO controllers (Ding et al.) driven by fixed-point scores.
- Quantisation-aware training (QAT) for narrower types.
- Synthesis on a Virtex UltraScale+ part as used by CMS, with I/O-constrained implementation.

## Where each number comes from

| Number(s) | File |
|---|---|
| Float threshold 192.823, seed TT 41.93-84.89 %, AA 6.48-13.90 % | results/phase1a/seed_spread_realdata.json |
| Spearman 0.950 (real-data bkg vs upstream) | results/phase1a/validation.json |
| 46 sweep configs, wide flips 1/11/3, wide rate 99.99 kHz, wide ΔTT/ΔAA, A_wF4 / B_aF4 flips, D_cap flips 2/216/39 | results/phase1b/sweep.csv |
| DP_main / DP_main_TRN rates, flips, matched ΔTT/ΔAA; float rate 100.01 kHz | results/phase1b/design_points.csv |
| Upstream final cum. eff. 84.829/11.628, 87.831/13.156 | results/phase2/sanity_check.json |
| PD mean 81.80 kHz, cum. 83.836/12.541, Δ -0.028/-0.005, -0.254/-0.050, agreement, SSE_wrap14 -11.919, A_wF4 166.0 kHz | results/phase2/replay_summary.csv |
| Kp scan, DP_main within 0.034 pp TT | results/phase2/kp_scan.csv |
| Selected-set overlap at the float cut: 28 of 4156, 0.67 %, Jaccard 0.993 / 0.999 / 0.998 | results/phase7/step1_checks.json |
| C++ engine exactness, 3 x 1,662,241 | results/phase3/check_summary.json |
| 251,388 / 2,337,445 / 99,226 evaluations/s and 83,796 / 779,148 entries/s (1 evaluation = network + score for one event, 3 per stream entry), CPU model, 24 threads | results/phase3/throughput.json |
| Emulation exactness | results/phase4/check_summary.json |
| GPU 225,180,851 and 67,496,813/s, CPU 1,316,869/s | results/phase4/throughput.json |
| 4,998,652 events, saturated 29/26,805/3,600, C-sim mismatches | results/phase5/csim_summary.json |
| HLS latency, II, HLS LUT (for the 2.5-3.3x ratio), csynth 18-23 s | results/phase5/synth_summary.csv |
| Post-synth/post-route LUT/FF/DSP, WNS, Fmax | results/phase5/vivado_summary.csv |
| Network / score module LUT/FF/DSP | results/phase5/vivado_hierarchy.csv |
| Cosim 2,000 vectors, 0 mismatches, 21/10/18/20 cycles, II 1 | results/phase5/cosim_summary.json |
