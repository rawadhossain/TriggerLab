# TriggerLab website: content blueprint

This file holds the final copy for the redesigned site and the rules that produced it. The visual
and interaction design is in `web/REDESIGN.md`. Science, numbers and claims follow `docs/REPORT.md`;
where the two disagree, REPORT wins and this file is wrong.

## 0. Conventions

**Numbers.** Every result number is a `{key}` placeholder that resolves through
`web/public/data/headline.json`, rendered by `<Num k="key" />`. Keys that do not exist yet are marked
**new** and listed in Appendix A with their source file and the REPORT value they must reproduce. Plain
digits in the copy are fixed facts of the setup, not results: the 40 MHz crossing rate, the 25 input
features, the 25 -> 2 -> 25 layer sizes, the ten models, the seven measures and the four comparison
paths.

**Identifiers.** Prose uses the plain names from `docs/NAMING.md`. An invented identifier appears only
as a small secondary label after the plain name, written here as `name [id]`. Example:
`reference design [DP_main]` renders as "reference design" followed by `DP_main` in 12 px mono, muted.
The ten models are "the reference model" and "model 1" to "model 9", with secondary labels `ref` and
`seed1` to `seed9`; their seed names never appear alone in prose.

**Terms.** `^term^` marks the first use of a glossary term on a page. It renders as a popover trigger
(Section 7). Later uses are plain text.

**Voice.** First person for work I did ("I built", "I checked"), neutral for facts. Paragraphs of at most
three sentences, about 90 visible words per section, the rest in Details. No phase names, decision IDs,
file paths or repo jargon in prose. Source paths appear only inside "Source" links.

**What to notice.** Each interactive figure has one line under its caption that updates with the
figure's state. It is an `aria-live="polite"` region. Templates below use `{state}` for values the
component computes from exported data and `{key}` for headline keys.

---

## 1. The 30-second path

### Hero headline (pick one)

1. What changes when a particle-physics trigger computes with fewer bits
2. Moving an anomaly-detection trigger from floating point into FPGA arithmetic, and checking every bit
3. Fixed-point arithmetic in an LHC anomaly trigger: what holds, and what fails without warning

Chosen: option 3.

### Subhead

> At the LHC, the first trigger stage runs on FPGAs, chips that compute with a fixed number of bits per
> value instead of floating point. I took an anomaly-detection trigger built on CMS open data, moved its
> neural network and score into FPGA fixed-point arithmetic, and measured what happens to the background
> rate, the signal efficiency and the hardware latency.

Primary action: "Read the findings" (scrolls to the finding cards). Secondary action: "Source code"
(GitHub). Nothing else in the hero.

### What I built and checked (four items)

1. **Retrained the model.** I retrained the float autoencoder on CMS 2016 open data and re-ran the
   original study's threshold control on its saved scores, matching its results exactly.
2. **Converted it to fixed point.** I converted the network with hls4ml and swept {sweep_configs}
   bit-width settings to choose the designs I study.
3. **Computed every score four ways.** Python, a ROOT C++ engine, integer emulation on CPU and GPU, and
   an HLS C-simulation produce identical scores, with 0 mismatches.
4. **Synthesised the trigger.** I synthesised the network and score together for an AMD FPGA and checked
   the generated circuit in RTL co-simulation. These are tool estimates; nothing ran on hardware.

(Rendered as four short columns; the bold leads are their titles.)

### Finding cards

Four cards of equal size and weight. Each has a headline, one sentence, one number and a "why it
matters" line. The number sits on its own line in tabular figures and never wraps.

**Card 1: A wrapping accumulator loses signal while the rate looks normal**
- Sentence: With a 14-bit score accumulator that wraps on overflow, high scores roll over to low ones, and the
  rate controller compensates, so the background rate stays at {wrap14_pd_rate_mean_khz} kHz against
  {float_pd_rate_mean_khz} kHz for float.
- Number: {wrap14_pd_loss_tt_pp} pp of top-quark signal efficiency lost
- Why it matters: Watching the trigger rate would not reveal it, so the overflow behaviour has to be
  checked directly.
- Links to: The silent failure.

**Card 2: Same scores, less than half the latency**
- Sentence: Adding the 25 score terms as a tree instead of a chain gives bit-identical scores and
  shortens the reference design's estimated trigger latency.
- Number: {seq_latency_ns} ns to {tree_latency_ns} ns
- Why it matters: The chained score stage alone took {seq_score_cycles} of the {seq_latency_cycles}
  cycles; the tree removes most of that without changing any decision.
- Links to: Faster with the same bits.

**Card 3: Every implementation computes the same bits**
- Sentence: Python, a C++ engine, integer emulation and HLS C-simulation agree on every score they share;
  the generated circuit agrees on {cosim_vectors} selected test vectors per run.
- Number: 0 mismatches
- Why it matters: A bug in any one implementation would show up as a disagreement with the others.
- Links to: Can the numbers be trusted.

**Card 4: Ten retrained models, three failures**
- Sentence: The calibrated design is equivalent to float within calibration uncertainty in
  {p7_dpcal_passing} of {p7_models} models, so my pre-registered hypothesis that all ten pass is not
  supported.
- Number: {p7_dpcal_passing} of {p7_models}
- Why it matters: A pass on one model does not guarantee the others.
- Links to: Does it hold in ten retrained models.

### How this relates to the real CMS system (box)

Placed directly after the finding cards. Same width as the reading column, hairline border, no colour
fill.

> **How this relates to the real CMS system**
>
> CMS runs its own autoencoder-based anomaly-detection trigger, AXOL1TL, in the Level-1 Global Trigger.
> A 2025 CMS conference contribution describes it as integrated there since 2024 [1], and a 2024 CMS
> paper reports 2024 data recorded through its trigger seeds [2]. The Global Trigger decides for
> each 40 MHz bunch crossing within a fixed 50 ns latency [2].
>
> This site is an independent study on CMS open data and does not use the CMS algorithm or its
> firmware. The CMS version runs only the encoder and scores the latent vector [2], while mine runs the
> full encoder and decoder and scores the reconstruction error. My latency figures are synthesis
> estimates for a different FPGA without input or output paths, so I do not compare them with the 50 ns
> budget.
>
> [1] S. Giorgetti for CMS, AXOL1TL talk, Fast Machine Learning for Science 2025,
> https://indico.cern.ch/event/1496673/contributions/6637931
> [2] A. Gandrakota for the CMS Collaboration, "Real-time Anomaly Detection at the L1 Trigger of CMS
> Experiment", arXiv:2411.19506 (CMS CR-2024/328), https://arxiv.org/abs/2411.19506

Verification notes (not shown on the site):
- "integrated into the Global Trigger (GT) of the CMS Level-1 Trigger (L1T) system since 2024" is
  quoted from [1].
- [2] says the deployment ran "in the CMS experiment Global Trigger (GT) test crate FPGAs during LHC
  Run 3", whose output "is not used to trigger the readout of CMS". It also describes events
  "triggered through the nominal seed" and a rate time series from "data-taking in June 2024". The box
  therefore says "data recorded through its trigger seeds", not "it triggers CMS readout".
- The 50 ns figure is the Global Trigger's decision latency ("within a 50 ns latency"), not a stated
  AXOL1TL inference latency. Neither source states a clock-cycle count.
- "Only the encoder is used for real-time inference, and the anomaly score is approximated by the sum
  of squared means of the latent vector" is from [2], Section 2.2.
- I found no cms.cern news page that states the year; the two CMS-authored sources above are the
  citations.

---

## 2. The page, chapter by chapter

Navigation labels and chapter titles are the same strings. No "Act N" eyebrows, no numbering in
headings.

### 2.1 The problem in 60 seconds

**Question it answers.** What does an anomaly trigger decide, and why is its threshold so sensitive?

**Copy.**

> At the LHC, proton bunches cross 40 million times a second, far more often than the detector can be
> read out. A ^Level-1 trigger^, a hardware filter, decides within a fixed time which collisions to keep.
> An ^anomaly-detection^ trigger scores each collision with an ^autoencoder^, a neural network trained to
> rebuild ordinary collisions, so unusual collisions rebuild poorly and score high.
>
> The ^threshold^ sits at the {cut_percentile}th percentile of the score of ordinary collisions, the
> ^background^, so only {tail_pass_pct} % of them pass. That far out in the tail, a small change in one
> score decides whether a collision is kept.

**Figure 1.** Threshold explorer (existing `ThresholdExplorer`, restyled).
Caption: "Figure 1. How the threshold splits collisions. Score distributions for ordinary collisions and
two signal samples, top-quark pairs (TT) and an exotic Higgs decay to four b quarks (AA), from the float
model. Collisions to the right of the line pass."

**What to notice (template).**
- At the float threshold: "At the float model's threshold, {float_cut}, {state.rate} kHz of background
  passes, with {state.tt} % of TT and {state.aa} % of AA."
- Moved lower: "A lower threshold lets in more signal, and more background with it: {state.rate} kHz."
- Moved higher: "A higher threshold keeps the rate down to {state.rate} kHz but drops signal:
  {state.tt} % of TT."

**Details: the model and how the threshold is set**

> Each collision enters the network as 25 numbers: up to eight jets, each described by its direction
> (η, φ) and transverse momentum, plus the number of primary vertices, which tracks pileup. The network
> narrows them to 2 values and expands back to 25 (25 -> 2 -> 25, ReLU). The score is the mean squared
> difference between input and output.
>
> I retrained the original study's model; its background scores have a rank correlation of
> {float_spearman_upstream} with the original's. Training seed matters a lot: across five seeds, the TT
> pass fraction ranges from {seed_tt_min} % to {seed_tt_max} %.
>
> The rate is the pass fraction scaled to the 40 MHz crossing rate. In this figure a collision passes
> when its score is strictly above a fixed threshold. The adaptive replay in the next chapters uses the
> original study's rule, score at or above a threshold that moves every chunk, so its numbers differ
> from this readout.

### 2.2 Why precision matters

**Question it answers.** What changes when the network and score run in fixed point?

**Copy.**

> An FPGA stores each number in a fixed number of bits, some for the integer part and some for the
> fraction. Fewer bits make smaller and faster logic, but every value is rounded, and a sum that
> outgrows its integer bits must either ^saturate^ (stop at the largest value) or ^wrap^ (drop the high
> bits and restart near zero).
>
> I swept {sweep_configs} bit-width settings, mostly changing one group of numbers at a time, and the
> weights mattered most. For my reference design, the trigger keeps float's background rate of
> {float_rate_khz_float_cut} kHz, and {dp_main_bkg_changed} of the {float_bkg_selected} background
> collisions it selects differ from float's.

**Figure 2.** Bit explorer (existing `BitExplorer`, rebuilt layout, see REDESIGN). Labelled
"Illustration".
Caption: "Figure 2. How one value is stored. Choose a width, integer bits, rounding and overflow mode,
and type a value. Presets load the score accumulator of the reference design [DP_main] and of the 14-bit
wrapping score control [SSE_wrap14]."

**What to notice (template).**
- In range: "{state.value} is stored as {state.stored}, the nearest step of {state.step}."
- Saturated: "{state.value} is above the largest value, so it is stored as {state.max}."
- Wrapped: "{state.value} is above the largest value, so the high bits are dropped and it is stored as
  {state.stored}, near zero."

**Figure 3.** Sweep summary, a compact version of the single-group sweep with a link to the precision
page. Caption: "Figure 3. Which numbers need bits. Decision changes against float as one group of
numbers loses fractional bits, with everything else kept wide."
What to notice: "With 4 fractional bits on the weights alone, {a_wf4_flips_bkg} background decisions
change; with 4 on the activations alone, {b_af4_flips_bkg} change."

**Details: the reference design and what the sweep showed**

> The reference design [DP_main] keeps 5 fractional bits on the inputs, 2 on the other activations (the
> values passed between layers) and 8 on the weights, rounds to the nearest step, and adds the score in an 18-bit saturating accumulator. At a
> rate matched to float's, its signal efficiency differs from float by {dp_main_matched_dtt_pp} pp for TT
> and {dp_main_matched_daa_pp} pp for AA.
>
> With the network kept wide, the trigger is effectively float: {wide_flips_bkg}, {wide_flips_tt} and
> {wide_flips_aa} decisions change for background, TT and AA. A saturating score accumulator with 13 to 32
> integer bits gives identical decisions ({dcap_flips_bkg}, {dcap_flips_tt}, {dcap_flips_aa}), while a
> wrapping one loses high-score collisions, as the next chapter shows.
>
> In every stage before the ten-model study, the integer bits were sized on the evaluation collisions,
> signal included. The ten-model study sized them on training background only and got the same
> decisions in all ten models.

### 2.3 The silent failure

**Question it answers.** Can a fixed-point error hide from normal rate monitoring?

**Copy.**

> The study I built on, by Emami et al., proposes a ^PD controller^, a feedback loop that moves the
> threshold every chunk of {replay_events_per_chunk} collisions to hold the background rate steady. I replayed it over {replay_chunks} chunks with a score
> ^accumulator^, the register that adds up the 25 squared errors, that wraps at 14 bits.
>
> High-scoring collisions wrapped to low scores and were dropped. The controller lowered the threshold to
> make up the rate, so the rate looked normal: {wrap14_pd_rate_mean_khz} kHz on average against
> {float_pd_rate_mean_khz} kHz for float. Over the same chunks, {wrap14_pd_loss_tt_pp} percentage points
> of TT signal efficiency were lost.

**Figure 4 (showpiece, sticky with scroll steps).** Replay of the PD-controlled run (existing
`ChunkPlayer` data). Caption: "Figure 4. A failure the rate does not show. Background rate (top) and
cumulative TT efficiency (bottom) over {replay_chunks} chunks of {replay_events_per_chunk} collisions,
float against the 14-bit wrapping score control [SSE_wrap14]."

Scroll steps and their "what to notice" lines:
1. Float alone. "Float holds the rate near its target; by the last chunk it has kept
   {float_pd_cum_tt_pct} % of TT."
2. Add the wrapping run, rate panel only. "The wrapping run's rate stays in the same normal range as
   float's."
3. Reveal the efficiency panel. "It shows the gap: the wrapping run ends
   {wrap14_pd_loss_tt_pp} pp below float."
4. Add the reference design. "The reference design [DP_main] stays within {dp_main_pd_dtt_pp} pp of
   float."

While playing manually (chunk slider): "Chunk {state.i}: rate {state.rate_float} kHz for float and
{state.rate_wrap} kHz for the wrapping run; cumulative TT {state.tt_float} % and {state.tt_wrap} %."

**Figure 5.** A real wrapped collision (existing `WrappedEvent`). Caption: "Figure 5. One collision,
two scores. A real collision from the static comparison, with the wide network and the 14-bit wrapping
accumulator: its float score is far above the threshold, and the wrapping accumulator stores a much lower score."
What to notice: "Float score {state.float}; after wrapping {state.fixed}; float threshold
{float_cut}."

**Details: why the controller hides it**

> The wrapping accumulator [SSE_wrap14] holds sums up to 2^14 and wraps above that, which corresponds to a
> score of {wrap14_score_ceiling}. Collisions above it roll over to low scores. To keep the rate, the
> controller moves the threshold by more than 1 % from float's in {wrap14_cut_moved_chunks} of
> {replay_chunks} chunks.

>
> My replay of the original study reproduces its saved results exactly: {upstream_fixed_tt} % TT for the
> fixed threshold and {upstream_pd_tt} % with the controller. With my float model, the controller keeps
> {float_pd_cum_tt_pct} % of TT and {float_pd_cum_aa_pct} % of AA. The reference design differs from
> float by {dp_main_pd_dtt_pp} pp (TT) and {dp_main_pd_daa_pp} pp (AA), and stays within
> {kp_scan_max_dtt_pp} pp of float for TT at every controller gain from 15 to 50.
>
> These are paired comparisons within one model. The ten-model study comes later.

### 2.4 Can the numbers be trusted

**Question it answers.** Do all implementations compute the same bits?

**Copy.**

> Any one implementation could hide its own bug, so I computed the same fixed-point scores in four
> ways and compared them bit by bit, then checked the generated circuit against them.
>
> Every comparison gives 0 mismatches. The software paths and the ^HLS^ C-simulation cover every
> collision in their test sets; the ^RTL co-simulation^, which simulates the generated circuit cycle by
> cycle, covers {cosim_vectors} selected test vectors per run.

**Workflow (step by step).** Rendered as four numbered steps in a row on desktop, a vertical list on
phones, one sentence each:

1. **Train.** I retrained the original study's float autoencoder on CMS 2016 open data and checked it
   against the study's saved scores.
2. **Convert.** hls4ml turned the trained network into fixed-point C++, and I chose designs from a
   sweep of {sweep_configs} bit-width settings.
3. **Run four ways.** The same fixed-point scores come from Python, a ROOT C++ streaming engine, integer
   emulation on CPU and GPU, and an HLS C-simulation of the whole trigger.
4. **Compare bit by bit.** Every pair of paths must agree on every score, and the generated circuit is
   then checked against them in RTL co-simulation.

Under the steps, one line: "The hardware design outputs only the summed squared error; the threshold
comparison and the controller stay in software."

**Figure 6.** The eight checks (existing `ExactnessStepper`, rewritten as an open list, not a stepper).
Each row: question, one-sentence answer, count, result. Result text is always
"0 mismatches, identical scores" except where the compared quantity is not a score (check 1).

1. **Do I reproduce the original study?** I re-ran its threshold-control loop on its saved scores, and
   all {replay_chunks} chunks match exactly.
   Count: {replay_chunks} chunks. Result: 0 mismatches, all 10 saved result arrays identical.
2. **Does the C++ engine agree with Python?** The ROOT streaming engine gives the reference design's
   scores and every chunk's threshold, rate and efficiency exactly as Python does.
   Count: 3 x {stream_events} collisions. Result: 0 mismatches, identical scores.
3. **Does plain integer arithmetic reproduce the fixed-point types?** My integer emulation on CPU and
   GPU matches the C++ engine for the reference design and Python for the truncating and wrapping
   variants.
   Count: 3 x {stream_events} collisions per design. Result: 0 mismatches, identical scores.
4. **Do the two HLS backends build the same network?** hls4ml's Vitis and Vivado backends give the same
   network output for the reference design.
   Count: {n_events_all} collisions. Result: 0 mismatches, identical outputs.
5. **Does the synthesisable trigger match software?** The HLS C-simulation of network and score matches
   the integer emulation and Python for every design, tree forms included.
   Count: {n_events_all} collisions per design. Result: 0 mismatches, identical scores.
6. **Does the tree form match the chain?** The tree form of the score accumulator gives the same score
   as the 25-step chain.
   Count: {n_events_all} collisions per tree run. Result: 0 mismatches, identical scores.
7. **Does the generated circuit match the C-simulation?** RTL co-simulation of four designs (reference,
   reference with tree, reference with truncation, narrow-weight) matches the C-simulation.
   Count: {cosim_vectors} selected vectors per run: the {cosim_sel_top_bkg} highest-scoring background
   collisions, {cosim_sel_saturated} with saturated jets, {cosim_sel_random} random. Result: 0
   mismatches, identical scores.
8. **Does the circuit match for the calibrated and bounded-accumulator designs?** RTL co-simulation of
   both, on the reference model, matches the C-simulation.
   Count: {cosim_vectors} selected vectors per run, the same selection. Result: 0 mismatches, identical
   scores.

**What to notice** (static, under the list): "Checks 1 to 6 cover whole datasets; checks 7 and 8 cover
selected vectors, because simulating the circuit cycle by cycle is slow."

**Details: what each dataset is**

> The streaming checks use {stream_events} entries, each holding one background, one TT and one AA
> collision matched in pileup. The hardware checks use the full unmatched set of {n_events_all}
> collisions, which contains every collision with a saturated jet ({sat_jets_bkg} background,
> {sat_jets_tt} TT, {sat_jets_aa} AA).
>
> The co-simulation also measured the latency of the four runs in check 7, and it equalled the HLS
> estimates. Nothing here ran on a physical FPGA.

### 2.5 Faster with the same bits

**Question it answers.** Can the score stage be made faster without changing any output bit?

**Copy.**

> The score adds 25 squared errors. Added one after another, with rounding and saturation at every step,
> they form a chain of {seq_score_cycles} clock cycles.
>
> Each squared term is non-negative and the running sum is unsigned and saturating, so I could round each
> term first, add the terms in a tree, and saturate once at the end with exactly the same result. For the
> reference design at a {clock_ns} ns clock, the estimated trigger latency drops from
> {seq_latency_cycles} cycles ({seq_latency_ns} ns) to {tree_latency_cycles} cycles
> ({tree_latency_ns} ns), and the design still accepts a new collision every cycle.

**Figure 7 (showpiece, sticky with scroll steps).** Chain to tree (existing `ChainTree`, extended).
Labelled "Illustration" for the diagram; cycle counts are data. Caption: "Figure 7. From a chain to a
tree. The 25 additions of the score stage, regrouped. Cycle counts are from HLS synthesis of the
reference design."

Scroll steps and their "what to notice" lines:
1. The chain. "Each addition waits for the one before it: {seq_score_cycles} cycles for the score
   stage."
2. Round first. "Rounding each term before adding gives the same sum, because the running sum is always
   on its own grid of steps."
3. The tree. "Pairs, then pairs of pairs: the score stage takes {tree_score_cycles} cycles."
4. Saturate once. "The terms only grow, so once the sum hits the ceiling it stays there; saturating once
   at the end equals saturating at every step."
5. The exception. "A wrapping accumulator breaks this: its result is the sum modulo 2^W, and regrouping
   changes it."

**Stat strip** (below the figure; each value on one line, see REDESIGN):
- Trigger latency: {seq_latency_ns} ns to {tree_latency_ns} ns (reference design, {clock_ns} ns clock)
- Score stage: {seq_score_cycles} to {tree_score_cycles} cycles
- New collision every: {tree_ii} cycle
- Tree against chain: {tree_vs_seq_mismatches} mismatches

**Figure 8.** Hardware estimates table (existing `TreeHardwareTable`, full width, LUT, FF and DSP in
separate columns). Caption: "Figure 8. Synthesis estimates for the chain and the tree. Out-of-context
estimates for the whole trigger on an AMD xcku5p FPGA: HLS latency, logic after synthesis, and timing
margin after place and route."
What to notice: "After synthesis, the tree uses {tree_lut} lookup tables against {seq_lut} for the
chain."

**Details: why the tree gives the same bits** (text follows REPORT Section 3.6; KaTeX)

> The score stage computes sse_k = Q(sse_{k-1} + sq_k) for k = 1 to 25, where Q rounds to the grid of
> the sse type (truncation: floor(v); round to nearest: floor(v + 1/2)) and then saturates to
> [0, max]. Every sq_k is at least 0, because the sq type is unsigned, and sse is unsigned and
> saturating.
>
> First, sse_{k-1} is always on its own grid, so for any grid integer n, truncation gives
> floor(n + v) = n + floor(v) and rounding to nearest gives floor(n + v + 1/2) = n + floor(v + 1/2).
> Rounding the sum equals adding the rounded term, so sse_k = sat(sse_{k-1} + r_k) with
> r_k = round(sq_k) >= 0.
>
> Second, with every r_k at least 0, the unsaturated partial sums only grow. Once a partial sum reaches
> max, every later step stays at max, so saturating at every step equals saturating once at the end:
> sse_25 = sat(r_1 + ... + r_25).
>
> The tree computes this right-hand side in an accumulator wide enough never to
> overflow (5 extra integer bits for 25 terms, 1 more for a rounding carry). It does not hold for a
> wrapping sse type such as the 14-bit wrapping score control, whose result is the sum modulo 2^W.
>
> These are estimates from HLS and Vivado out-of-context runs on an AMD xcku5p (a Kintex UltraScale+
> part, not a CMS Level-1 part); timing covers register-to-register paths only.

### 2.6 Handling overflow safely

**Question it answers.** What does saturation inside the network cost, and can I avoid that cost
without changing any result?

**Copy.**

> Saturation is the safe way to handle overflow, but inside every addition it costs time. For the
> reference model, the calibrated design, which sizes integer bits on training data only, needs
> {dpcal_latency_cycles} cycles, and the extra cycles are in the saturating accumulators inside the network.
>
> I computed the largest sum each layer can ever reach from its quantised weights and its input types,
> with no further event data, and gave the accumulators enough bits to hold it. Because they can never
> overflow, they can wrap, which removes the saturation check after each addition; saturation stays at
> the layer outputs. On the reference model, the trigger drops to
> {boundacc_latency_cycles} cycles ({boundacc_latency_ns} ns), with scores identical to the calibrated
> design on all {n_events_all} collisions.

**Figure 9.** Cost of saturating accumulators (existing `BoundaccTable`, full width) plus the two type chips.
Caption: "Figure 9. Saturating accumulators against bounded accumulators, reference model only. Synthesis estimates
with the tree score stage at a 5 ns clock, next to the reference design and an all-wrapping version that
is not safe to use."
What to notice: "Inside the network, the bounded design takes {boundacc_network_cycles} cycles against
{dpcal_network_cycles} for the calibrated design and {dp_main_network_cycles} for the reference
design."

**Details: what the bound guarantees, and what it does not**

> The bound is B = max over neurons of (sum |w| Xmax + |b| + (n_in + 1) LSB/2), from the quantised
> weights and the layer input types. It gives {bound_enc} for the encoder and {bound_dec} for the
> decoder. The layer input types are themselves sized on training background, so the bound uses no event
> data beyond that.
>
> I counted saturations in the calibrated design with an instrumented copy of the integer emulation:
> none occurred on the accumulator path in any sample. This is a design result for the reference model, not
> evidence from collisions that saturated the calibrated design's accumulators.
>
> The HLS schedule shows the cause. In the calibrated design each addition waits for the saturation of
> the one before, a dependent chain of {dpcal_add_depth} additions; the bounded design's longest chain
> is {boundacc_add_depth}.
>
> RTL co-simulation on {boundacc_cosim_vectors} selected vectors gives {boundacc_cosim_mismatches}
> mismatches. Sizing accumulators by worst-case bit growth is a standard technique;
> what is measured here is its effect in this trigger.

### 2.7 Does it hold in ten retrained models

**Question it answers.** Does the fixed-point recipe hold for other models trained the same way, or did
one model happen to work?

**Copy.**

> One model passing could be luck. Before training five new models, I fixed the test in writing: ten
> models from the same pipeline, differing only in random seed, with seven trigger measures each,
> compared with the same model in float.
>
> A measure passes when its 90 % ^confidence interval^ lies inside that model's ^calibration
> uncertainty^, the spread float itself shows when recalibrated on resampled background. The calibrated
> design [DP_cal] is equivalent to float within calibration uncertainty in {p7_dpcal_passing} of
> {p7_models} models. My pre-registered hypothesis, that it passes in all ten, is not supported.

**Figure 10 (showpiece, sticky with scroll steps).** Forest plot (existing `ForestPlot`). Caption:
"Figure 10. Seven measures in ten models. Each row is one model's paired difference against float with
its 90 % confidence interval; the band is that model's calibration uncertainty. A measure passes when
the whole interval sits inside the band."

Scroll steps and their "what to notice" lines:
1. One model, seven measures. "For the reference model all seven intervals sit inside their bands."
2. All ten models, one measure. "Matched TT efficiency: {state.n_pass} of 10 models pass."
3. The controls. "The wide control, 40 bits [wide40], passes in all {p7_wide40_passing} models; both
   wrapping controls fail in all {p7_wrap_failing}."
4. The failures. "Model 2 [seed2] fails {p7_seed2_failing_metrics} of 7 measures: matched TT moves by
   {p7_seed2_tt_matched_pp} pp, interval {p7_seed2_tt_ci_lo} to {p7_seed2_tt_ci_hi}, against a band of
   plus or minus {p7_seed2_tt_sigma_cal}. Models 3 and 8 fail matched AA only, narrowly."

When the visitor changes the metric or design: "{state.metric}, {state.design}: {state.n_pass} of 10
models pass."

**Figure 11.** Pre-registration timeline (existing `PreregTimeline`). Caption: "Figure 11. What was fixed
before training. The test, its amendments and their dates, in the order they were written."

**Details: the seven measures and the failures**

> The seven measures are the rate at the float threshold, the TT and AA efficiency at matched rate, and
> the final cumulative TT and AA efficiency under two controller settings: a fixed gain of 15, and a gain
> scaled by each model's threshold. The band comes from {p7_resamples} background-only resamples; each
> interval comes from {p7_resamples} paired resamples of background and signal.
>
> Model 2 fails clearly. Models 3 and 8 fail matched AA ({p7_seed3_aa_matched_pp} and
> {p7_seed8_aa_matched_pp} pp, against bands of {p7_seed3_aa_sigma_cal} and {p7_seed8_aa_sigma_cal} pp),
> by margins that a set of 70 checks can produce even for effects near the band. The calibrated narrow
> design passes in {p7_narrow_passing} models, the calibrated design with truncation in {p7_trn_passing}, and
> the evaluation-sized design [DP_main_oracle] in {p7_oracle_passing}, the same models as the calibrated
> design.
>
> Sizing integer bits on training data changes no decision: the calibrated and evaluation-sized designs
> make the same decision at every threshold checked, in all ten models. Their scores differ only above
> {oracle_diff_threshold}, which is above every model's float threshold.
>
> Exploratory, post hoc: models with a lower float threshold show larger effects, but threshold and the
> activity of the smaller latent unit are correlated, and ten models cannot separate the two. Details on
> the robustness page.

### 2.8 What this does not show

**Question it answers.** Where do these results stop?

Rendered as cards at the same size and type weight as the finding cards, two per row on desktop. Title
plus one or two sentences each.

1. **Nothing ran on hardware.** The hardware numbers are HLS, Vivado synthesis and place-and-route
   estimates, and RTL co-simulation.
2. **A different FPGA.** The xcku5p is a Kintex UltraScale+ part; CMS Level-1 trigger boards use
   Virtex-family FPGAs.
3. **Inner paths only.** Timing is out-of-context: register-to-register paths, with chip inputs and
   outputs unconstrained. The maximum clock is computed from the timing margin at one clock period.
4. **The decision stays in software.** The hardware design outputs the summed squared error; the
   threshold comparison and the controller are not in it.
5. **Selected vectors for the circuit.** C-simulation covers every collision; RTL co-simulation covers
   {cosim_vectors} selected vectors per run.
6. **One architecture.** One 25 -> 2 -> 25 autoencoder, quantised after training only.
7. **Evaluation-sized bits before the ten-model study.** Those stages sized integer bits on the
   evaluation collisions, signal included; the ten-model study showed that sizing on training background
   gives the same decisions.
8. **Ten models from one pipeline.** They differ only in random seed and share the data split, so the
   result is scoped to this recipe, this architecture and these ten training runs.
9. **Fixed running conditions.** The controller resampling keeps the chunk order and run conditions
   fixed, and the calibration band is estimated from data, then treated as fixed.
10. **Hardware numbers for one design.** They are for the reference design; the calibrated design was
    synthesised for the reference model only, and its cost differs per model.
11. **HLS overestimates logic.** For the four chosen designs, HLS lookup-table estimates are
    {hls_lut_overstate} times Vivado's count; the tables quote Vivado.
12. **Not the CMS algorithm.** This is an independent study on open data; see the box near the top.

### 2.9 For the curious

**Question it answers.** Where are the numbers, the code and the background?

**Copy.**

> Three pages hold everything the main page summarises: every bit-width setting, the speed of each
> implementation with the full hardware tables, and every check from the ten-model study. The report
> gives each number with the file it comes from.

Links (cards, three across): Precision study (/precision/), Speed and hardware (/speed/), Ten-model
study (/robustness/). Below them: Glossary, Reproduce, Credits, About.

---

## 3. Workflow

See 2.4. The same four steps appear in the README's architecture diagram; the site uses only the step
list, no flow chart.

## 4. Exactness checks

See 2.4, Figure 6. Deviation from the brief: check 1 compares saved results (thresholds, rates and
efficiencies per chunk), not scores, so its result reads "all 10 saved result arrays identical"; check 4
compares network outputs, so it reads "identical outputs".

---

## 5. Deep-dive pages

Old URLs redirect: `/sweep/` to `/precision/`, `/engines/` to `/speed/`. `/robustness/` keeps its URL.
The static export cannot send HTTP redirects, so each old path gets a small page with
`<meta http-equiv="refresh">` and a canonical link.

### 5.1 /precision

- Title: "Which numbers need how many bits"
- Browser title: "Precision study · TriggerLab"
- Description: "Bit-width sweep of an anomaly-detection trigger: which parts of the network and score
  need precision, and what overflow does."
- Intro:

  > I kept the whole trigger at high precision, ap_fixed<32,16>, and reduced one group of numbers at a
  > time, {sweep_configs} settings in all. For each setting I counted decision flips: collisions whose
  > keep-or-drop decision at the float threshold differs from float's. The designs on the main page come
  > from this sweep.

- Sections: "Joint weight and activation precision" (heat map, axis C), "One group at a time" (axes A,
  B, D and the score-accumulator ceiling), "Layer-output integer headroom" (axis E), "The designs I chose"
  (table of the five design points).

Plain labels for every id shown. Axes:

| Axis | Plain label |
|---|---|
| A | Weight and bias precision |
| B | Activation precision |
| C | Joint weight and activation precision |
| D | Score-stage precision |
| D_cap | Score-accumulator ceiling |
| E | Layer-output integer headroom |

Design points shown on this page:

| Id | Plain label |
|---|---|
| DP_main | Reference design |
| DP_main_TRN | Reference design, truncation |
| DP_inF2 | Reference design, 2-bit inputs |
| DP_narrow | Narrow-weight design |
| wide | Wide control |

Every sweep config id (46, from `docs/NAMING.md`):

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

### 5.2 /speed

- Title: "How fast each implementation runs, and what the hardware costs"
- Browser title: "Speed and hardware · TriggerLab"
- Description: "Software throughput of four bit-exact implementations and FPGA synthesis estimates for the
  chain and tree score stages."
- Intro:

  > One evaluation runs the 25 -> 2 -> 25 network and the score for one collision in the reference
  > design. These are software measurements on one laptop, so they compare implementations with each
  > other; they are not FPGA throughput. The second half gives every synthesis run I made.

- Sections: "Six ways to compute the same scores" (throughput chart), "Why the GPU kernel is faster than
  the GPU end to end" (copy below), "Every synthesis run" (full table from REPORT Section 3.5, then the
  module breakdown).
- Copy for the GPU section:

  > The network is tiny, so moving collisions between CPU and GPU memory takes longer than the
  > arithmetic. Counting the copies, the GPU reaches {gpu_e2e_evals_per_s} evaluations per second; the
  > kernel alone reaches {gpu_kernel_evals_per_s}.

Plain labels for the ids shown:

| Id | Plain label |
|---|---|
| Python hls4ml + ctypes | Python with the hls4ml network |
| ROOT C++ engine, 1 thread | C++ engine, one thread |
| ROOT C++ engine, ImplicitMT 24 threads | C++ engine, 24 threads |
| Integer emulation, 1 CPU thread | Integer emulation, one CPU thread |
| Integer emulation, GPU incl. copies | Integer emulation on GPU, with memory copies |
| Integer emulation, GPU kernel only | Integer emulation on GPU, kernel only |
| p5_DP_main_5ns | Reference design, chain, 5 ns clock |
| p5_DP_main_tree_5ns | Reference design, tree, 5 ns clock |
| p5_DP_main_2p778ns | Reference design, chain, 2.778 ns clock |
| p5_DP_main_tree_2p778ns | Reference design, tree, 2.778 ns clock |
| p5_DP_main_TRN_5ns | Reference design, truncation, chain |
| p5_DP_main_TRN_tree_5ns | Reference design, truncation, tree |
| p5_DP_inF2_5ns | Reference design, 2-bit inputs, chain |
| p5_DP_narrow_5ns | Narrow-weight design, chain |
| p5_DP_narrow_tree_5ns | Narrow-weight design, tree |
| p5_wide_5ns | Wide control, chain |
| p5_DP_cal_ref_tree_5ns | Calibrated design, reference model, tree |
| p5_DP_cal_boundacc_tree_5ns | Bounded-accumulator design, reference model, tree |
| p5_DP_cal_wrapall_tree_5ns | All-wrapping ablation, not a safe design |

### 5.3 /robustness

- Title: "Ten retrained models: every check"
- Browser title: "Ten-model study · TriggerLab"
- Description: "A pre-registered test of a fixed-point recipe across ten retrained autoencoders, with
  every check and the exploratory follow-up."
- Intro:

  > I trained ten models with the same pipeline, differing only in random seed, and fixed the test before
  > training the last five. The hypothesis was that the calibrated design passes all seven measures in
  > every model. It passes in {p7_dpcal_passing} of {p7_models}, so the hypothesis is not supported. This
  > page shows all 70 checks per design, then exploratory analysis that was not part of the test.

- Sections: "Every check", "Do fixed point and float keep the same collisions", and, each under an
  "Exploratory, post hoc, not part of the hypothesis" label: "Float strength per model", "Threshold
  scale and latent use", "Which group of numbers drives the failures".

Plain labels for the ids shown:

| Id | Plain label |
|---|---|
| DP_cal | Calibrated design |
| DP_TRN_cal | Calibrated design, truncation |
| DP_narrow_cal | Calibrated narrow design |
| DP_main_oracle | Evaluation-sized design |
| wide40 | Wide control, 40 bits |
| wrap14 | 14-bit wrapping control |
| wrap_m | Per-model wrapping control |
| ref | Reference model |
| seed1 to seed9 | Model 1 to model 9 |
| PD(a) | Controller with fixed gain |
| PD(b) | Controller with gain scaled to the model |
| dTT, dAA | Change in TT, AA efficiency |

Note for the data layer: `wrap14` and `SSE_wrap14` are different controls (the first uses the 40-bit
wide network and a wide score stage, the second the 32-bit wide network and a 4-fractional-bit score
stage). Their labels and glossary summaries must stay distinct.

---

## 6. Page titles, descriptions, social preview

| Page | `<title>` | Meta description |
|---|---|---|
| Home | TriggerLab | An anomaly-detection trigger on CMS open data, moved from floating point into FPGA fixed-point arithmetic and checked bit by bit. |
| /precision | Precision study · TriggerLab | (5.1) |
| /speed | Speed and hardware · TriggerLab | (5.2) |
| /robustness | Ten-model study · TriggerLab | (5.3) |

Social preview (Open Graph and Twitter card):
- og:title: "What changes when a particle-physics trigger computes with fewer bits"
- og:description: "An open-data study of an LHC anomaly-detection trigger moved into FPGA fixed-point
  arithmetic, with every implementation checked bit by bit and the hardware latency estimated."
- og:image: a 1200 x 630 still of the hero (see REDESIGN), with the headline set in the site's type. No
  logos.

---

## 7. Glossary and term popovers

### Popover plan

- The first use of a glossary term on each page is a `<button>` styled as a dotted underline. Click,
  tap, Enter or Space opens a popover with the plain definition and a link to the full glossary entry.
  Escape or a click outside closes it, and focus returns to the term.
- Hover opens it after 300 ms on pointer devices; hover alone never hides content that focus needs.
- Only first uses get a trigger, so a paragraph never has more than two.
- The popover is positioned with Floating UI (REDESIGN, Libraries) so it flips and stays on screen at
  390 px.
- The popover content is in the HTML (not fetched), so it works without JavaScript as a footnote link to
  the glossary section, and prints as a footnote.
- One source of truth: `web/lib/terminology.ts` holds the definitions; the glossary section and the
  popovers read from it.

### Terms (29)

| Term | Definition |
|---|---|
| Level-1 trigger | The first, hardware filter of a collider experiment. It decides within a fixed time, for every bunch crossing, whether to keep the collision. |
| Bunch crossing | One meeting of two proton bunches at the LHC; there are 40 million per second. |
| Background | Ordinary collisions, the vast majority, which the trigger should mostly reject. |
| Signal | Rare collisions worth keeping. This study uses top-quark pairs (TT) and an exotic Higgs decay to four b quarks (AA). |
| Anomaly detection | Flagging collisions that look unlike ordinary ones, without describing in advance what to look for. |
| Autoencoder | A neural network trained to reproduce its input through a narrow middle layer. Inputs unlike the training data come out with larger errors. |
| Latent units | The values in the network's narrow middle layer; here there are two. |
| Score | How badly the network reproduces a collision: the mean of the 25 squared differences between input and output. |
| Summed squared error | The sum of those 25 squared differences. The hardware outputs this; the score is it divided by 25. |
| Accumulator | The register that adds up a running sum, such as the 25 squared errors of the score or the products inside a network layer. |
| Threshold | The score above which a collision passes. Physicists call it a cut. |
| Background rate | How many background collisions per second pass, in kHz, scaled from the 40 MHz crossing rate. |
| Signal efficiency | The fraction of signal collisions that pass. |
| Percentage point (pp) | The difference between two percentages: 84 % minus 83 % is 1 pp. |
| PD controller | A feedback loop that moves the threshold every chunk of collisions to hold the background rate near a target. |
| Floating point | The usual computer number format, with a movable binary point and wide range. |
| Fixed point | A number format with a set number of integer bits and fraction bits, cheap and fast in hardware. |
| ap_fixed and ap_ufixed | The fixed-point types of AMD's HLS tools. ap_fixed<W,I> has W bits in total, I of them for the integer part; ap_ufixed is the unsigned version. |
| Rounding | Mapping a value onto the nearest step of the grid (round to nearest) or the step below it (truncation). |
| Saturation | On overflow, storing the largest value the type can hold. |
| Wrapping | On overflow, dropping the high bits, so the value restarts near zero. |
| Post-training quantisation | Converting a trained float network to fixed point without retraining it. |
| hls4ml | An open-source tool that turns trained neural networks into FPGA designs through high-level synthesis. |
| HLS and C-simulation | High-level synthesis builds a circuit from C++; C-simulation runs that C++ on a computer to check the results. |
| RTL co-simulation | Simulating the generated circuit cycle by cycle and comparing its output with the C-simulation. |
| Latency and initiation interval | Latency is the time from input to output. The initiation interval is how many cycles pass before the next input can enter; 1 means a new collision every cycle. |
| Calibration uncertainty | The standard deviation of float's own result when its threshold is recalibrated on resampled background, with the signal kept fixed. A fixed-point result whose 90 % interval lies inside plus or minus this band counts as equivalent to float under this test. |
| Confidence interval | Here, the 90 % percentile interval of the paired fixed-minus-float difference over {p7_resamples} resamples of the collisions. |
| Pre-registration | Writing down the test and its pass rule before seeing the data it is applied to. |

(29 rows; "Latent units" and "Summed squared error" can be dropped if the list must stay near 25.)

---

## 8. Limitations, Reproduce, Credits, footer

### Limitations

Section 2.8 is the limitations section. Its cards use the same component as the finding cards: same
size, same type weight, same position in the grid. No warning colour.

### Reproduce

> Every number on this site is read from the committed result files by one export script, which checks
> each value against its source file and against the text of the report. These commands rebuild the core
> results; the README lists every step.

```bash
conda env create -f env/environment.yml
conda activate l1trig && pip install -e .
python -m l1trig.data.download && python -m l1trig.data.inventory
python -m l1trig.ae.train configs/float_model.yaml --bkg realdata
python -m l1trig.hls.design_points configs/precision_study_design_points.yaml
python -m l1trig.control.replay configs/adaptive_replay.yaml
python web/scripts/export_data.py
```

Implementer note, not site copy: the `l1trig.data` package is currently untracked in git (it matches the root `.gitignore` rule
`data/`), so the second command fails from a fresh clone until that is fixed.

### Credits

- Data: CMS 2016 Open Data derived Level-1 jet samples, Zenodo
  [10.5281/zenodo.17399948](https://doi.org/10.5281/zenodo.17399948), CC BY 4.0.
- The study I built on: Emami et al., "Towards a Self-Driving Trigger at the LHC: Adaptive Response in
  Real Time", [arXiv:2601.08910](https://arxiv.org/abs/2601.08910), and its code,
  Adaptive-ParticlePhysics-Triggers (commit `db3f0dc`).
- Follow-up with learned controllers: Ding et al., "Learning to Trigger: Reinforcement Learning at the
  Large Hadron Collider", [arXiv:2606.23993](https://arxiv.org/abs/2606.23993).
- CMS context: A. Gandrakota for the CMS Collaboration, "Real-time Anomaly Detection at the L1 Trigger
  of CMS Experiment", [arXiv:2411.19506](https://arxiv.org/abs/2411.19506).
- Tools: PyTorch; hls4ml 1.3.1; ROOT 6.40 (RNTuple, RDataFrame); CUDA 13.1; AMD Vitis HLS and Vivado
  2025.2.1; Next.js, d3-scale, d3-shape and KaTeX for this site.
- Type: IBM Plex Sans and IBM Plex Mono (SIL Open Font License), Newsreader (SIL Open Font License).

No logos of CERN, CMS or any other organisation appear anywhere on the site.

### Footer

> TriggerLab · An independent study on CMS 2016 Open Data · Source code · Report · Data exported at
> {commit}

`{commit}` links to the manifest at that commit (existing behaviour).

---

## 9. About the author

Placed after Credits, before the footer. Plain block, no photo unless one is supplied.

> Rawad Hossain. Third-year Computer Science and Engineering student at the Islamic University of
> Technology, Dhaka. I contributed to Kubernetes SIG projects as an LFX mentee, and I built TriggerLab to
> learn how ML runs inside real-time hardware.
>
> GitHub https://github.com/rawadhossain · LinkedIn https://linkedin.com/in/rawadhossain · Email rawad.hossain00@gmail.com

---

## 10. Terminology changes and contradictions

### Old text to new text

| Where | Old text | New text |
|---|---|---|
| Home hero (`app/page.tsx`) | Can an AI trigger make the right decision at the speed of the LHC? | What changes when a particle-physics trigger computes with fewer bits |
| Home hero eyebrow | TriggerLab · FPGA fixed-point study of a Level-1 anomaly trigger | (removed; the headline carries it) |
| Home section eyebrows | Act 1 · Problem & tail sensitivity, Act 2 · Precision & overflow, Act 3 · Architecture & verification, Act 4 · Low-latency hardware design, Act 5 · Multi-model evaluation, Act 6 · Boundaries, glossary & reproducibility | (removed) |
| Home chapter titles | Why tail thresholds make triggers sensitive to precision / When fixed-point arithmetic fails silently / Proving every path computes the exact same bits / Cutting hardware latency without changing a single bit / Does the fixed-point design hold across ten trained models? / Scope, terminology, and reproduction | The problem in 60 seconds / Why precision matters / The silent failure / Can the numbers be trusted / Faster with the same bits / Handling overflow safely / Does it hold in ten retrained models / What this does not show / For the curious |
| Finding card labels | Finding 1 · Silent failure, Finding 2 · Low-latency score, Finding 3 · Bit-exact chain, Finding 4 · Model robustness | (removed; card headlines in Section 1) |
| TOC | 1. Thresholds in the tail ... 6. Scope, glossary & code | The nine chapter titles, unnumbered |
| `content/fixed.mdx` caption | Real wrapped event from the static Phase 1B demonstration | One collision, two scores ... from the static comparison |
| `content/limitations.mdx` | Earlier design studies (Phases 1B–6) used evaluation-sized integer bits (`DP_main_oracle`) ... The multi-model robustness study (Phase 7) verified ... | Evaluation-sized bits before the ten-model study (card 7 in 2.8) |
| `content/reproduce.mdx` | the repository README lists every phase | the README lists every step |
| `content/robustness.mdx` | the reference model `ref` plus nine additional seed variants, `seed1`–`seed9` | the reference model and models 1 to 9 [seed1 to seed9] |
| `content/robustness.mdx` | failures ... falsify H1 | the hypothesis is not supported |
| `content/silent-failure.mdx` | our reference fixed-point design (`DP_main`, with round-to-nearest and a saturating 18-bit score accumulator) | my reference design [DP_main] |
| `content/exactness.mdx` | Verification across software and hardware-design paths | Can the numbers be trusted |
| ExactnessStepper | Does our trigger replay reproduce the reference study's published results? ... Our Python replay loop on precomputed scores vs the upstream study's saved trigger outputs | Do I reproduce the original study? I re-ran its threshold-control loop on its saved scores, and all {replay_chunks} chunks match exactly. |
| ExactnessStepper keys (from `exactness.json`) | Python loop on upstream's score02 ..., ROOT C++ engine vs Python Phase 2 ..., HLS trigger_top C-sim vs fixed.h emulation and Phase 1B Python ... | Keep as internal keys only; never rendered. Rename in `export_data.py` to stage names when convenient. |
| `/sweep/` eyebrow | Deep dive · Precision study (internal Phase 1B) | (removed) |
| `/sweep/` copy | Internally these experiments are grouped into axes A–E (plus D_cap) | (removed; axis plain labels in 5.1) |
| `/sweep/` section and caption | Axis C, Axes A, B, D, and D_cap, Axis E | Joint weight and activation precision; One group at a time; Layer-output integer headroom |
| `/sweep/` chart titles | Axis A — Weight and bias precision (fractional bits) | Weight and bias precision · fractional bits |
| `/engines/` eyebrow | Deep dive · Software evaluation (internal Phases 3 & 4) | (removed) |
| `/engines/` title | How fast can we verify millions of collision events? | How fast each implementation runs, and what the hardware costs |
| `/robustness/` eyebrow and intro | Deep dive · Multi-model robustness study (internal Phase 7); internally called "Phase 7", a project milestone rather than a standard physics term | (removed) |
| `/robustness/` title | Does the fixed-point design hold across different training runs? | Ten retrained models: every check |
| `lib/terminology.ts` DP_main_oracle | used in Phases 1B–6 as an oracle-sizing check | the reference design as used in every stage before the ten-model study, integer bits sized on the evaluation collisions |
| `lib/terminology.ts` wrap14 | Negative control whose 14-bit SSE score accumulator wraps (same text as SSE_wrap14) | 40-bit wide network with a wrapping 2^14 score accumulator; distinct from SSE_wrap14 |
| `export_data.py` metadata in `score_hist.json` | reference float autoencoder (Phase 1A); pass = score > cut (strict, Phase 1B rule); Phase 1B unmatched evaluation set | reference float model; pass = score above the threshold (strict); full unmatched evaluation set |
| `export_data.py` metadata in `wrap_examples.json` | Phase 1B demo at the matched cut | static comparison at the matched threshold |
| Prose everywhere | upstream, the upstream study, our Python loop | the original study, the original study's code, my replay |
| Prose everywhere | ref, seed2 (alone) | the reference model, model 2 [seed2] |
| Prose everywhere | design points (DP), DP_main, DP_cal (as names) | reference design [DP_main], calibrated design [DP_cal] |

### Where the old copy contradicted REPORT

1. Home finding card 3 said "Zero mismatches across Python, ROOT C++, integer emulation, and HLS
   C-simulation on all 4,998,652 events". REPORT Section 3.7: the C++ engine and integer emulation
   checks run on 3 x 1,662,241 matched entries, and the replay check on 74 chunks; only the HLS checks
   use the 4,998,652-collision set.
2. Home finding card 2 gave the bounded-accumulator result (24 to 11 cycles) without "reference model
   only", which REPORT states every time.
3. `content/boundacc.mdx` said the bound uses no event data, omitting REPORT's qualification that the
   layer input types themselves are sized on training background.
4. `content/robustness.mdx` said the failures "falsify H1"; REPORT says "H1 is not supported".
5. (Checked, not a contradiction.) The old copy defines sigma_cal as a standard deviation over 1000
   background-only resamples; REPORT only says "from 1000 background-only resamples", and the
   protocol (Section 6 and amendment 1e) gives the standard-deviation definition. The new copy follows
   the protocol.
6. `content/tree.mdx` called the tree "5-level"; REPORT does not state the tree depth.
7. `content/exactness.mdx` said all software replays cover "the full datasets (up to 4,998,652
   events)"; the first check covers the original study's 74 saved chunks.
8. The home hero asked whether the trigger decides "at the speed of the LHC"; REPORT makes no in-situ
   speed claim (estimates, out-of-context, not hardware).
9. `lib/terminology.ts` gave `wrap14` and `SSE_wrap14` the same name and summary; REPORT and
   `docs/NAMING.md` describe two different constructions.
10. Figure 1's source list cites `build/robustness_study/scores/ref.npz`, a gitignored build file.

---

## Appendix A. Headline keys to add

Each new key goes into `web/scripts/export_data.py` with its source file and, where REPORT states the
value, a `report_phrase` check. The value column is for checking only.

| Key | REPORT value | Source |
|---|---|---|
| cut_percentile | 99.75 | configs/precision_study_design_points.yaml (`threshold_percentile`) |
| tail_pass_pct | 0.25 | derived: 100 minus cut_percentile |
| float_spearman_upstream | 0.950 | results/float_model/validation.json |
| seed_tt_min / seed_tt_max | 41.93 / 84.89 | results/float_model/seed_spread_realdata.json |
| wide_flips_bkg / _tt / _aa | 1 / 11 / 3 | results/precision_study/sweep.csv |
| a_wf4_flips_bkg | 1535 | results/precision_study/sweep.csv |
| b_af4_flips_bkg | 19 | results/precision_study/sweep.csv |
| dcap_flips_bkg / _tt / _aa | 2 / 216 / 39 | results/precision_study/sweep.csv |
| kp_scan_max_dtt_pp | 0.034 | results/adaptive_replay/kp_scan.csv |
| wrap14_score_ceiling | 655.36 | derived from the SSE_wrap14 sse type in results/precision_study/sse_wrap_demo.json (2^14 / 25) |
| sat_jets_bkg / _tt / _aa | 29 / 26,805 / 3,600 | results/hardware_flow/csim_summary.json |
| cosim_sel_top_bkg / cosim_sel_saturated / cosim_sel_random | 500 / 500 / 1,000 | results/hardware_flow/cosim_summary.json (already exported as `exactness.json` `cosim_selection`) |
| seq_lut / tree_lut | 4816 / 4454 | results/hardware_flow/vivado_summary.csv |
| hls_lut_overstate | 2.5-3.3 | results/hardware_flow/synth_summary.csv with vivado_summary.csv |
| gpu_kernel_evals_per_s / gpu_e2e_evals_per_s | 225,180,851 / 67,496,813 | results/integer_emulation/throughput.json |
| p7_wrap_failing | 10 | results/robustness_study/criterion_summary.json |
| p7_narrow_passing / p7_trn_passing / p7_oracle_passing | 6 / 2 / 7 | results/robustness_study/criterion_summary.json |
| oracle_diff_threshold | 655.36 | results/robustness_study/dpcal_vs_oracle.csv |

Existing keys whose source label still shows a phase path (`results/phase7/...`) update automatically
on the next export.
