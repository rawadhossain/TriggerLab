# Robustness study protocol: is the DP_main quantisation recipe robust across models?

Fixed on 2026-11-29, before any new model is trained (D27). Changes after this date are added
as dated amendments below, never edited in place.

## 1. Hypothesis

- **H1.** The DP_main recipe (fixed fractional bits as in configs/precision_study_design_points.yaml;
  integer bits profiled per model + 1 guard bit; AP_RND; saturating SSE) changes trigger
  decisions by less than each model's calibration noise, for every model.
- **H0.** For at least one model and metric, the quantisation effect is not shown to be smaller
  than that model's calibration noise.

## 2. Models

The 5 existing real-data models (reference torch seed 20251208, seeds 1-4) plus torch seeds 5, 6,
7, 8, 9, trained with the identical float_model pipeline (configs/float_model.yaml: same
training file, same data split, only the torch seed changes). Every model is included; none is
dropped for any reason, including poor float performance.

## 3. Variants per model

| Variant | Role |
|---|---|
| float | reference |
| wide (ap_fixed<32,16> network, precision_study wide score stage) | null control: should be equivalent |
| DP_main, DP_main_TRN, DP_narrow recipes | tested recipes |
| SSE wrap at 2^14 (fixed) | negative control |
| SSE wrap at the per-model cap | negative control, scaled to the model |

Definitions (per model m):
- float_cut_m = p99.75 of model m's float background score (the precision_study threshold).
- cut_m = PD and constant-menu start cut = p99.75 of the float background score in events
  [200000:240000] of the Trigger_food data stream (adaptive_replay const_own).
- Per-model wrap cap (SSE units) = 2^round(log2(3.4 x 25 x float_cut_m)), i.e. the power of 2
  nearest in log scale; for the reference model this gives 2^14.
- Integer bits are profiled per model with the precision_study rule (signed, floor(log2 max|x|) + 2) plus
  1 guard bit; fractional bits, rounding and overflow modes are the recipe's.

## 4. Controllers

- Constant menu at cut_m.
- PD controller (upstream rule, Kd = 0, target 0.25 %, chunks of 20,000 from event 200,000),
  started at cut_m, with two gain rules, both fixed in advance:
  - (a) absolute Kp = 15 for every model (reference rule, upstream's value);
  - (b) Kp_m = 15 x cut_m / cut_ref (cut_ref = the reference model's cut), because the PD update
    cut += Kp x (rate % - 0.25) is in absolute score units.
- No per-model tuning of anything.

## 5. Metrics (paired, within model)

All quantised-minus-float differences are computed on the same events for the same model.
- Background rate at the float cut (precision_study rule: score > float_cut_m, score = SSE/25).
- ΔTT, ΔAA at matched rate: pass fraction at the variant's own p99.75 cut minus float's.
- PD: Δ(final cumulative efficiency) TT and AA under rule (a) and rule (b), and for the constant
  menu (replay rule: score >= cut).
- Jaccard index of the selected sets (variant vs float at the float cut), compared with the
  float-vs-float-resampled Jaccard (float selection at the original cut vs at a cut recalibrated
  on a resampled background).
- Per-NPV-bin and per-chunk deltas (descriptive).

## 6. Statistics

- **sigma_cal (static), per model and metric:** standard deviation over 1000 background
  resamples (with replacement, same size) of: float efficiency at the cut recalibrated on the
  resample minus float efficiency at the original cut, on the original signal events.
- **dQuant CI (static):** 1000 paired resamples drawn jointly over bkg, TT and AA; in each, both
  matched cuts (float and variant) are recomputed on the resampled background; 90 % percentile
  interval of the variant-minus-float difference.
- **PD:** within-chunk paired resampling in chunk order (each 20,000-event chunk resampled with
  replacement within itself; bkg, TT, AA jointly; same indices for float and variant); the start
  cut is recomputed from the resampled 40k calibration window; then the full replay. 1000
  resamples. sigma_cal(PD) from float-only resampling (SD of float final cumulative efficiency
  over resamples). This captures within-chunk sampling noise and start-cut noise; it does not
  capture uncertainty in the temporal evolution of the run (chunk order and run conditions are
  fixed).
- If the measured cost (results/robustness_study/step1_checks.json, 2g) exceeds the budget, a smaller B is
  set before Step 2 by a dated amendment, with its justification.

## 7. Criterion

TOST-style equivalence: for each model, variant and metric, the recipe is "equivalent within
calibration uncertainty at the 5 % level" if the 90 % CI of dQuant lies entirely within
[-sigma_cal, +sigma_cal] of that model and metric. Never write "no effect" or "identical".
H1 is accepted for the recipe only if this holds for every model on the pre-specified metrics
(rate at float cut, ΔTT and ΔAA at matched rate, PD Δ under rule (a) and rule (b)).

## 8. Across models

- Report every model individually; then the median and the worst case over models, each with
  its CI.
- A sign test over models is supplementary only and is not used for the conclusion.
- Conclusions are scoped to this recipe, this architecture (25 -> 2 -> 25 autoencoder,
  post-training quantisation) and these 10 training runs.

## 9. Validation checks (before results are interpreted)

- Step 1 read-only checks (results/robustness_study/step1_checks.json): integer-bit profiling data,
  seed differences, PD units and per-model scales, wide-type range, reference reproduction,
  selected-set overlap, cost.
- For every model: float scores reproduce through the existing functions; the wide variant must
  pass the criterion (null control) and the wrap variants are expected to fail it (negative
  controls). If the wide control fails, or the wrap controls pass, the analysis is reported as
  failing validation for that model, with the reason.
- The reference model must reproduce the precision_study and adaptive_replay numbers exactly.

## 10. Outputs (results/robustness_study/)

- step1_checks.json (this step).
- Per model: float and variant scores summaries, static and PD resampling results, criterion
  outcome per variant and metric.
- One summary table over models (individual, median, worst case with CIs) and one figure of
  dQuant CIs against ±sigma_cal per model.

## Amendments

### Amendment 1 (2026-11-29, before any new model is trained)

Reason: results/robustness_study/step1_checks.json showed (2a) that the integer bits of every earlier fixed-point stage were
profiled on the evaluation events, signal samples included (src/l1trig/ae/ranges.py:68-77), and
(2d) that the ap_fixed<32,16> wide network overflows for seed1 on evaluation events (decoder
pre-activation 34060.9 > 32768).

a. The main tested recipe is **DP_cal**: DP_main's fractional bits and AP_RND; integer bits
   profiled per model on the full training file only (data_Run_2016_283876, all events) with the
   precision_study rule + 1 guard bit; overflow mode AP_SAT on every network type (inputs, weights,
   biases, accumulators, layer results, ReLU outputs) and every score type. **DP_TRN_cal** and
   **DP_narrow_cal**: same sizing and AP_SAT, with DP_main_TRN's and DP_narrow's own fractional
   bits and rounding. The guard bit is fixed at 1 and is not changed after seeing evaluation
   data.
b. DP_main as in the earlier fixed-point stages (integer bits from the evaluation events, precision_study overflow modes)
   is kept as the secondary variant **DP_main_oracle**, for continuity with the baseline; it is
   not the H1 recipe. For the new models its integer bits are profiled the same way (that
   model's evaluation events).
c. H1 now refers to DP_cal. DP_TRN_cal and DP_narrow_cal are reported the same way, but H1 is
   about DP_cal.
d. The wide null control becomes **wide40**: ap_fixed<40,24> on every network type (same 16
   fractional bits) with the precision_study wide score stage. Validation: for the reference model its
   outputs must equal the precision_study ap_fixed<32,16> wide outputs exactly; if not, stop.
e. Rate metric: sigma_cal(rate) = SD over background resamples of the float background rate at
   the fixed float cut; dQuant(rate) = variant rate minus float rate at the float cut, paired.
f. New descriptive metric: per model, variant and array (bkg, TT, AA), the number of events where
   any tensor saturates (DP_*_cal) or exceeds its type range (DP_main_oracle, wide40).
g. Definitions needed to apply (a): weights and biases are sized from the model's own weights
   (precision_study weight_ranges) + 1 guard; accumulator = layer result + 1 integer bit (precision_study
   rule); score stage: diff with the signed rule floor(log2 max|x|) + 2, sq and SSE with the
   unsigned rule floor(log2 max) + 1 (equal to the precision_study ceil(log2 max) except at exact
   powers of 2), each + 1 guard, all from the training file; score fractional bits F = 4 as in
   the DP_main recipe.
h. The SSE wrap negative controls use the wide40 network, the precision_study wide diff and sq types,
   and sse_t = ap_ufixed<cap + 4, cap, AP_TRN, AP_WRAP> with cap = 14 (fixed) or the per-model
   cap of Section 3.
i. The saturation / range counts of (f) are computed from the float forward pass against each
   tensor's type range: approximate within one rounding step of a boundary, and partial
   accumulator sums are not checked (only the final layer sums).

### Amendment 2 (2026-11-29, before any resampling)

The constant-menu and PD runs start at the variant's own calibrated cut (p99.75 of the variant's
scores in background events [200000:240000]), as in adaptive_replay, because a deployed fixed-point
trigger is calibrated on its own scores. Runs started at the float model's cut_m are reported as
secondary. This was decided after seeing the Step 2a point estimates
(results/robustness_study/point_estimates.csv, columns *_own and *_float), in which the two choices
differed little. H1, the metrics and the margins are unchanged.

### Amendment 3 (2026-11-29, before any resampling; documentation only)

The two resampling procedures of Section 6 differ on purpose; H1 and the margins are unchanged.
sigma_cal is the equivalence margin and measures background-calibration uncertainty, so it
resamples the background only and keeps the original signal events fixed (resampling the signal
as well would widen the margin and make the test easier to pass). The dQuant CI is the estimation
uncertainty of the paired quantisation effect, so it resamples background, TT and AA jointly with
the same indices for float and variant (which signal events flip is part of that uncertainty).
Using signal-fixed margins with signal-resampled CIs is the conservative combination.
