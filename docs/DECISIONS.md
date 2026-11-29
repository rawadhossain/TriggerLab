# Decision log

Newest at the bottom. Each entry: date, decision, reason, and what it replaces (if anything).
Agents: read this before proposing a change of direction.

Stage names (2026-11-29). The entries below keep the old phase numbers and paths. Current names,
and identifier meanings, are in `docs/NAMING.md`.

| Formerly | Stage |
|---|---|
| Phase 0 (0A, 0B, 0C) | data_and_baseline |
| Phase 1A | float_model |
| Phase 1B | precision_study |
| Phase 2 (2b) | adaptive_replay |
| Phase 3 | cpp_engine |
| Phase 4 | integer_emulation |
| Phase 5 (5A, 5B) | hardware_flow |
| Phase 6 | write_up (no code or results) |
| Phase 7 | robustness_study |

## 2026-11-28

**D1. Research question.** Study fixed-point (FPGA arithmetic) effects on an adaptive
anomaly-detection L1 trigger. Reason: confirmed gap; the upstream paper does no
quantization, hls4ml conversion or bit-exact work.
Replaces: earlier ideas (inference benchmark, JetSet2 flavour tagging, SOFIE probe).

**D2. Dataset.** Zenodo 10.5281/zenodo.17399948 (HF mirror `zixinding/CMS-trigger-l1`).
Reason: real CMS 2016 data plus MC, small (~1.5 GB), recent, used by both upstream repos.
A "CMS 2025 ZeroBias" dataset was suggested elsewhere; no public release was found, so not used.

**D3. Reuse upstream controllers.** Use PD/PID/RL controllers from the two upstream repos.
Do not build new control methods. Reason: already published; our contribution is the
fixed-point side.

**D4. hls4ml C-simulation is the bit-exact reference.** No separate CPU emulator unless
a concrete need appears. Reason: hls4ml C-sim already uses the same fixed-point types.

**D5. ROOT's role.** RDataFrame C++ engine for fast stream replay and sweeps (Phase 3).
No HDF5-to-ROOT conversion done only for show.

**D6. CUDA in scope (Phase 4).** Purpose: fast bit-exact re-scoring for large sweeps.
Not a GPU-vs-FPGA speed comparison.

**D7. Synthesis optional (Phase 5).** Only if the free Vitis HLS edition supports a
suitable part. Numbers reported as estimates.

**D8. No hardware claims.** We never claim the model runs on a real FPGA.

**D9. One rules file.** `AGENTS.md` holds the rules; `CLAUDE.md` imports it.
Reason: Antigravity reads AGENTS.md; Claude Code reads CLAUDE.md, which can import it.

**D10. Environment.** WSL2 Ubuntu, repo under `~`. Laptop is primary; Colab is secondary.
Two conda envs: `l1trig` (ours) and `autotrig` (upstream reproduction).

**D11. Git.** Agents never run write git commands; the human does all git.

**D12. Upstream commits.** Adaptive-ParticlePhysics-Triggers `db3f0dc3ae61a34aa1c7b3b9abb679941eb797e4`;
GFPO_LHC `d1a6513ebc32c2abdec5a490aaef9a1dc024b56a`.

**D13.** Upstream trained models are not published; we retrain the float AE (Phase 1A) and
validate against the precomputed Trigger_food scores.

**D14.** 0B paper check: upstream PD on real data gives +24.6% cumulative AA efficiency for HT
vs fixed menu, consistent with the paper's 'up to 25%' (Fig. 27); the paper's comparison is not
at matched rate.

**D15.** Quantization route: PyTorch -> hls4ml directly, post-training quantization first; QAT
(Brevitas/HGQ) only if PTQ fails at useful widths. Answers the open question.

**D16.** Score stage is a small C++ function with ap_fixed types (hls4ml's bundled headers),
compiled with g++, with a saturating SSE accumulator; score = SSE/25. Phase 1B passes on
score > thr (strict); Phases 2-3 pass on score >= cut (upstream Sing_Trigger).

**D17.** Primary model is ae_realdata.npz (reference seed, lowest val MSE); ae_mc.npz secondary.
Seed spread (results/phase1a/seed_spread_*.json) is the yardstick for quantization effects.

**D18.** 0C deferred: Phase 2 core uses upstream's constant + PD controller (replayable
exactly); GFPO PID/RL baselines are optional Phase 2b.

**D19.** Phase 2 keeps upstream's AD Kp=15 although our score scale is ~0.76x upstream's; float
and fixed use the same controller, so the comparison is fair.

**D20.** Phase 2 core result (real data, 74 chunks, upstream conventions, Kp=15): DP_main vs
float final cumulative efficiency differs by -0.028 / -0.005 pp (TT / AA) under pd_own;
event-level decision agreement >= 0.999; SSE_wrap14 loses 11.919 pp TT under pd_own; A_wF4
with the float cut (const_float) reaches a max chunk rate of 166.0 kHz.

**D21.** Phase 5 synthesis uses AMD Vitis/Vivado 2025.2.1 (free no-licence device tier (the installer offers only the 'Vitis Unified Software
Platform' edition; xcku5p needs no licence); installer
FPGAs_AdaptiveSoCs_Unified_SDI_2025.2.1_0320_0604_Lin64.bin) in a separate WSL distro
Ubuntu-24.04 on F: (Ubuntu 24.04.5 (24.04 LTS; AMD lists 24.04 to 24.04.2 for 2025.2; point
releases share the same base system, glibc 2.39; not verified by AMD)); the main Ubuntu 26.04
env is unchanged. hls4ml
projects are generated here and synthesised there via a shared folder. Target part xcku5p (not
the Virtex UltraScale+ parts CMS uses); results are synthesis estimates and RTL simulation only.

**D22.** ROOT lives in its own conda env l1root (conda-forge root), to keep it apart from
torch/hls4ml. Phase 3 input is RNTuple: the C++ engine reads ROOT's own format, as CMS analysis
code does.

**D23.** Phase 4 CUDA emulates ap_fixed with integer arithmetic (values stored as integers scaled
by 2^F, explicit rounding/overflow). Checked bit-exact against hls4ml C-sim; the same emulation
also runs on CPU so tests need no GPU.

**D24.** Phase 5A synthesises the full trigger as one HLS top, trigger_top: the hls4ml network
(kept as its own module with set_directive_inline -off; inlined, hls4ml's per-layer multiplier
limits forced II=2) plus the score stage (score.cpp arithmetic, own module score_sse). The output
is the SSE in the design point's sse_t; trigger_top implements no comparison (the pass decision
stays outside: score = SSE/25, Phase 1B score > thr, Phases 2-3 score >= cut).
Points: DP_main, DP_inF2, DP_narrow, DP_main_TRN and the Phase 1B wide types at 5 ns, plus DP_main
at 2.778 ns (360 MHz); SSE_wrap14 is C-simulated only. Part xcku5p-ffvb676-2-e. All numbers are
HLS C-synthesis estimates on xcku5p, not CMS hardware (no Vivado synthesis or co-simulation yet).

**D25.** Phase 5B adds a tree form of the score stage (score_sse_tree, selected per run). For
an unsigned saturating sse_t and non-negative squared terms, the sequential sse = sat(round(sse +
sq_i)) equals: round each sq_i to sse_t's grid with sse_t's rounding mode, add all 25 in a wide
unsigned accumulator that cannot overflow, saturate once. Exact because sse is always on its own
grid (so rounding sse + sq = sse + rounding sq) and all terms are >= 0 (the running sum only
grows, so saturating at every step = saturating once). It applies to every Phase 5 point (all
have unsigned SAT sse_t: DP_main, DP_inF2, DP_narrow, DP_main_TRN, wide); runs use it for
DP_main, DP_main_TRN, DP_narrow at 5 ns and DP_main at 2.778 ns. It does not apply as stated to
SSE_wrap14 (WRAP sse_t: the result is the sum mod 2^W, not one final saturation). Verified
bit-exact against the sequential trigger_top, Phase 4 fixed.h and Phase 1B on all 4,998,652
real-data events. Vivado flow: the HLS Verilog of each run, out-of-context synth_design on
xcku5p-ffvb676-2-e with an XDC clock on ap_clk (own Tcl; hls4ml's vsynth targets the network top
and sets no clock); opt/place/route for DP_main, DP_main_tree, wide at 5 ns and DP_main,
DP_main_tree at 2.778 ns. RTL co-simulation (xsim) for DP_main, DP_main_tree, DP_main_TRN,
DP_narrow at 5 ns on 2,000 vectors: the 500 highest float-score background events, 500
saturated-jet events (all 29 background ones, the rest split TT/AA) and 1,000 random events
(seed 20251208). All results are on xcku5p and are estimates from synthesis/implementation and
RTL simulation, not CMS hardware (OOC: register-to-register timing only, I/O not constrained).

**D26.** The Phase 3 RNTuple is written with about 2 MiB compressed clusters
(`python -m l1trig.root.convert configs/phase3_root.yaml --cluster-zipped-mb 2`, 76 clusters;
ROOT's default 128 MiB gave 2), so ImplicitMT on the 24-thread pool gets enough tasks. Phase 3
exactness is unchanged (0 mismatches); throughput in results/phase3/throughput.json.

**D27.** (2026-11-29) Phase 7 tests whether the DP_main recipe (fixed fractional bits, integer
bits profiled per model + 1 guard bit, AP_RND, saturating SSE) changes trigger decisions by less
than each model's calibration noise, for every model; protocol fixed in docs/PROTOCOL_phase7.md
before any new model is trained. 10 models (5 existing + torch seeds 5-9, identical Phase 1A
pipeline, none dropped); variants float, wide (null control), DP_main/DP_main_TRN/DP_narrow
recipes, SSE wrap at 2^14 and at a per-model cap (negative controls); constant menu and PD with
Kp = 15 and Kp_m = 15 cut_m/cut_ref. Yardstick: within-model calibration noise sigma_cal from
1000 background resamples, replacing the seed-spread yardstick of D17 for Phase 7; criterion:
90 % paired-resampling CI of the quantisation effect within +-sigma_cal (TOST style), per model
and metric. Step 1 read-only checks: results/phase7/step1_checks.json.

**D28.** (2026-11-29, before any new model was trained) Phase 7 protocol amendment 1
(docs/PROTOCOL_phase7.md), prompted by results/phase7/step1_checks.json (2a: Phase 1B-6 integer
bits were profiled on the evaluation events incl. signal; 2d: the <32,16> wide network overflows
for seed1). The H1 recipe is DP_cal: DP_main's fractional bits and AP_RND, integer bits profiled
per model on the full training file + 1 fixed guard bit, AP_SAT on every network and score type;
DP_TRN_cal and DP_narrow_cal likewise. Phase 1B DP_main is kept as DP_main_oracle (secondary,
not H1). The wide null control becomes ap_fixed<40,24> (wide40), validated against the Phase 1B
wide outputs for the reference model. Added: rate noise at the fixed float cut and per-variant
saturation/range counts.

**D29.** (2026-11-29) Phase 7 Step 2b. Protocol amendments 2 (constant-menu and PD runs start at
each variant's own calibrated cut, decided after the Step 2a point estimates differed little;
float-start runs secondary) and 3 (sigma_cal resamples background only with signal fixed; the
dQuant CI resamples bkg, TT and AA jointly; conservative combination), both before any resampling.
Result with B = 1000 (results/phase7/criterion.csv): the controls behaved as required (wide40
passed in all 10 models, wrap14 and wrap_m failed in all 10). H1 is not supported: DP_cal passes
all 7 metrics in 7 of 10 models; seed2 fails 6 metrics, seed3 and seed8 fail matched AA. DP_cal
and DP_main_oracle make the same decisions at every threshold checked in all 10 models
(results/phase7/dpcal_vs_oracle.csv, 0 mismatches).

**D30.** (2026-11-29) Phase 7 write-up finalised (REPORT Summary, signed across-model effects,
interpretation of the H1 failures, exploratory seed2 group diagnostic and float-strength table,
limitations, next steps). The project is frozen at this commit apart from typo fixes; the
proposed follow-up (scale-aware precision rule on held-out torch seeds 10-14) is not run.

**D31.** (2026-11-29) DP_cal synthesised for the reference model only, with the Phase 5 flow
(configs/phase7_dpcal_hw.yaml; point_types and the C-sim reference read the Phase 7 types and
scores, nothing else changed): tree score stage, 5 ns, xcku5p-ffvb676-2-e. C-sim equals the Phase 7
DP_cal scores on all 4,998,652 events; RTL co-simulation on the same 2,000 Phase 5 vectors gives 0
mismatches. Results in results/phase7/dpcal_hw.csv. Type widths differ per model, so this is not a
cross-model hardware claim.

**D32.** (2026-11-29, written before any run) Bounded accumulators for DP_cal, reference model only.
Hypothesis: saturating accumulator-path arithmetic in DP_cal (bias cast, product casts, partial
sums, all AP_SAT) prevents parallel accumulation and causes the extra network latency (19 HLS
cycles against 5 for DP_main, D31); statically bounded wrapping accumulators (DP_cal_boundacc:
DP_cal's fractional bits and rounding, AP_WRAP, signed integer bits floor(log2 B) + 2 from a
data-free worst-case bound B) remove it while staying provably overflow-free. Alternatives:
saturation at the layer results / ReLU outputs, or HLS scheduling changes due to the widths.
Gates: exact saturation counts reproduce DP_cal bit for bit; DP_cal_boundacc score differences
only on events with accumulator-path saturation in DP_cal; RTL co-simulation 0 mismatches.
Ablation DP_cal_wrapall (every network type AP_WRAP, DP_cal widths) is not a safe design.
Outcome: supported. Bound B = 22005.7 (enc) and 3939.5 (dec) gives ap_fixed<18,16> and
ap_fixed<15,13> AP_RND AP_WRAP accumulators (results/phase7/boundacc_bound.md). The instrumented
emulation reproduces DP_cal exactly and finds 0 accumulator-path saturations on all 4,998,652 events
(S empty; 5 enc result-cast saturations, score already at the SSE maximum;
results/phase7/dpcal_saturation.csv). DP_cal_boundacc equals DP_cal on every event (D empty, 0
decision mismatches at every threshold; results/phase7/boundacc_vs_dpcal.csv); RTL cosim 0
mismatches. Network 19 -> 6 HLS cycles (DP_main 5, DP_cal_wrapall 5), trigger 24 -> 11 cycles at 5 ns,
4643 LUT / 3565 FF / 80 DSP, WNS 0.757 ns (results/phase7/dpcal_hw.csv). The HLS schedule shows a
26-add serial chain through the saturation selects in DP_cal's enc layer against 7-8 for the others.
Reference model only.

**D33.** (2026-11-29) The scientific implementation, experimental results and conclusions are frozen
at this commit, superseding D30's freeze point; later changes to code, results or conclusions are
typo-only. Presentation material built on top (for example a project website) is outside the freeze
and must not change any result or claim.

## Open questions

- Upstream commit SHAs to pin: answered by D12.
- Which quantization route for Phase 1: answered by D15.
- Whether ROOT goes into `l1trig` or its own env: answered by D22.
- Whether we can rebuild the inputs from original CMS 2016 open data ROOT files (check later).
