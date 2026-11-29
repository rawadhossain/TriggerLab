# TriggerLab website: design (W0)

Status: design and data plan. No UI code exists yet. Numbers in the copy drafts appear as
`{key}` placeholders. Each key resolves to an entry in `web/public/data/headline.json`, and
`web/DATA_MAP.md` gives its source. The values in brackets after a key are today's exported
values, shown for reading only.

## 1. Audience and takeaways

Readers:
- a CERN openlab or Summer Student reviewer, who has 2-3 minutes;
- an FPGA or software engineer;
- a physicist.

None of them has seen the code.

After 2-3 minutes a visitor should know three things:

1. **Fixed point can be made to match float, but one wrong overflow mode fails silently.** The
   reference design point matches float closely. A wrapping 14-bit score accumulator loses
   {wrap14_pd_loss_tt_pp} pp of TT efficiency, while the PD-controlled rate stays normal.
2. **The exactness chain is complete, and its weak link is stated.** Python, the C++ engine,
   integer emulation, HLS C-simulation and RTL co-simulation agree with 0 mismatches. RTL covers
   2,000 selected vectors per run, and nothing ran on hardware.
3. **Robustness was pre-registered, and the hypothesis failed.** The recipe is equivalent to
   float within calibration uncertainty in {p7_dpcal_passing} of {p7_models} models, so H1 is
   not supported.

## 2. Direction

Derived with the unslop method (direction before any pixels; credit: unslop by Damir Sokolovsky,
CC BY 4.0).

- **Product.** An interactive write-up of one finished study: does an anomaly-detection L1
  trigger keep its rate and signal efficiency in FPGA fixed point. Written for reviewers,
  engineers and physicists.
- **Character.** Exact, candid, unhurried. Candid matters most: the negative results get the
  same visual weight as the positive ones.
- **World.** The lab logbook and the timing diagram: off-white paper, dark ink, hairline rules,
  thin traces on a grid, bits drawn as cells. In dark mode, ink on a dark bench, not neon.
- **Moments.** Only two places get rich color and motion:
  1. the chunk player in Section 6, where the rate holds while efficiency peels away;
  2. the chain-to-tree diagram in Section 7.

  Everything else is quiet.
- **Signature.** The *type chip*. Wherever an ap_fixed type is named, it is drawn as a small mono
  cell row: integer bits | fraction bits, with the overflow mode as a one-letter tag (S or W).
  An example is `ap_ufixed<18,14,AP_RND,AP_SAT>` → 14 | 4 · S. This is the one signature detail;
  nothing else repeats as decoration.

Template check: replace "TriggerLab" with any other product name and the page no longer makes
sense. It is built from this study's own figures, types and claims.

## 3. Information architecture and order

One narrative page with a sticky, quiet table of contents. The TOC sits in the left margin at
1280 px and wider. Below that it becomes a top "Contents" disclosure. Three deep-dive pages sit
beside the narrative page.

Proposed order. **Change from the brief: Exactness moves before the findings.** The silent
failure, the tree and the bounded accumulators each rest on scores being bit-exact across the
paths. The reader should see that chain once, briefly, before being asked to trust three
findings built on it. The hero cards still give the findings in the first screen, so nobody has
to wait for them.

1. Hero
2. The L1 trigger in 60 seconds
3. Float vs fixed point
4. Architecture
5. Exactness chain *(moved up)*
6. Finding: the silent failure *(showpiece)*
7. Finding: the tree score stage
8. Finding: bounded accumulators
9. Robustness across 10 models (Phase 7)
10. Limitations and claims boundary
11. Reproduce, credits, references

Deep dives:
- `/sweep`: bit-width sweep;
- `/engines`: engines and throughput;
- `/phase7`: Phase 7 in full.

## 4. Section plan

Copy drafts are the default visible text, about 40-70 words each. "Details" means a collapsed
panel (native `<details>`). Figure numbers are assigned in page order at build time.

### 1. Hero

- **Purpose.** The question, the three answers, and what this is not, in one screen.
- **Copy.**
  - Title (serif): *Does an anomaly-detection trigger survive fixed-point arithmetic?*
  - Dek: "A CMS-style Level-1 trigger scores events with an autoencoder. This study ran the same
    autoencoder in FPGA fixed point, on CMS 2016 Open Data derived L1 jet samples, and checked
    rate, signal efficiency and hardware cost."
  - Three FindingCards:
    - Silent failure: "{wrap14_pd_loss_tt_pp} pp TT lost while the rate stays normal (mean
      {wrap14_pd_rate_mean_khz} against {float_pd_rate_mean_khz} kHz)".
    - Tree score stage: "{seq_latency_cycles} → {tree_latency_cycles} cycles
      ({seq_latency_ns} → {tree_latency_ns} ns), bit-exact (DP_main, 5 ns, xcku5p estimates)".
    - Ten models: "Equivalent to float within calibration uncertainty in {p7_dpcal_passing} of
      {p7_models} models; H1 not supported".
  - Each card links to its section.
  - Not-line (muted, one line): "Synthesis, implementation and RTL simulation only. Nothing ran
    on FPGA hardware. Not affiliated with CERN or CMS."
- **Interaction.** Cards are links. No buttons.
- **Animation.** None. The first screen is static: no entrance motion, no background.

### 2. The L1 trigger in 60 seconds

- **Purpose.** Explain the rate/efficiency trade-off and the threshold before any fixed-point
  talk.
- **Copy.** "Collisions arrive at 40 MHz. The anomaly trigger lets through only about 0.25 % of
  background events, so its cut sits far in the tail: here at score {float_cut}, where
  {float_rate_khz_float_cut} kHz of background passes. Move the cut and watch rate and signal
  efficiency trade." ("about 0.25 %" is REPORT section 1's wording.)
- **Interaction.** ThresholdSlider over the real score distributions (Fig.: background, TT, AA;
  log score axis).
  - Readout (StatStrip): background rate [kHz], TT pass [%], AA pass [%].
  - The slider snaps only to exported survival-table edges plus the exact float-cut anchor. Every
    value shown is an exact count, never interpolated.
  - Keyboard: arrows step one edge. Home jumps to the float cut.
  - At the anchor the readout shows {float_rate_khz_float_cut} kHz, {slider_float_tt_pass_pct} %
    and {slider_float_aa_pass_pct} %.
- **Caption (must say).** "Phase 1B unmatched evaluation set (real-data background, TT,
  HToAATo4B); pass = score > cut (strict); static cut, not the PD replay."
- **Note line under the caption.** "The PD replay figures later on (e.g.
  {float_pd_cum_tt_pct} % cumulative TT) use the NPV-matched stream, the rule score ≥ cut and a
  moving cut, so they differ from this readout."
- **Details: how we know.** The float cut is p99.75 of the background score. The slider values
  reproduce `design_points.csv`. The source is a build artifact, verified by the export script
  (see the manifest).
- **Animation.** None besides a 150 ms tween of the readout numbers. Reduced motion: no tween.

### 3. Float vs fixed point

- **Purpose.** Make wrap vs saturate tangible before the failure is shown.
- **Copy.** "An FPGA stores each number in a fixed number of bits: some for the integer part,
  some for the fraction. When a value outgrows its integer bits, the hardware either saturates
  (clamps at the largest value) or wraps (keeps only the low bits, so the value wraps around the
  range). Try it."
- **Interaction.** BitExplorer (**labelled "Illustration, computed in your browser"**).
  - Inputs: total width W, integer bits I, rounding (TRN / RND), overflow (WRAP / SAT), and a
    value.
  - Shows the bit cells, the represented value, the step size 2^-(W-I), and the max.
  - Defaults are DP_main's score accumulator `sse_t` from types.json.
  - One preset is "SSE_wrap14" (`ap_ufixed<18,14,AP_TRN,AP_WRAP>`).
- **Moment link.** Below the explorer, one real event from wrap_examples.json, caption "Phase 1B
  demo, wide network + 14-bit wrapping SSE": float score 93743.0 → wrapped score 26.18.
- **Animation.** A NumberLine shows a value rising past max. Under SAT it stops at max. Under
  WRAP it wraps around the range: for the unsigned score accumulator it restarts near zero, and
  for a signed type it reappears at the negative minimum. The explorer shows both. 1.2 s, played
  once on button press. Reduced motion: two static
  number lines, before and after.

### 4. Architecture

- **Purpose.** Show the whole workflow and which paths are emulation and which are FPGA flow.
- **Copy.** "One float autoencoder, quantised once with hls4ml, then run four ways: a Python
  replay with the PD controller, a ROOT RNTuple C++ engine, CUDA/CPU integer emulation, and the
  FPGA flow (HLS, Vivado, RTL co-simulation). A robustness study retrains ten models."
- **Interaction.** Static SVG diagram, the same nodes and edges as the README Mermaid.
  - Hovering or focusing a node shows its phase and code module.
  - The CUDA/CPU node carries the label "emulation, not FPGA".
  - Phase 7 branches from 1A with a dashed edge.
- **Animation.** None.

### 5. Exactness chain

- **Purpose.** Earn trust once.
- **Copy.** "Each path must give the same score, bit for bit. Every step below compares two
  implementations of the same computation, and every count of mismatches is zero. RTL co-simulation is the weak link:
  {cosim_vectors} selected vectors per run, not every event."
- **Interaction.** ExactnessStepper: 8 steps from exactness.json.
  - Each step shows the check, the events as REPORT words them ("3 x 1,662,241", "4,998,652
    per point", "2,000 vectors each"), and the mismatches: 0.
  - Next/previous buttons; arrow keys; all steps visible as a list without JS.
- **Animation.** The current step highlights; 200 ms. Reduced motion: no transition.

### 6. Finding: the silent failure (showpiece)

- **Purpose.** The study's most useful warning.
- **Copy.** "With a 14-bit wrapping score accumulator, high-score events wrap to low scores.
  Under the PD controller the rate stays normal, mean {wrap14_pd_rate_mean_khz} kHz against
  {float_pd_rate_mean_khz} kHz for float, so rate monitoring would not reveal it. Cumulative TT
  efficiency ends {wrap14_pd_loss_tt_pp} pp lower."
- **Interaction.** ChunkPlayer over replay.json: 74 chunks of 20,000 events.
  - Two stacked panels share the chunk axis. The top panel shows background rate (kHz), float
    and SSE_wrap14. The bottom panel shows cumulative TT efficiency (%).
  - Controls: Play/Pause, Step, a scrubber, and a DP_main toggle (off by default).
  - The 100 kHz-scale rate panel and the efficiency panel are annotated at the final chunk with
    the two numbers.
- **Details (one line, required).** "The controller holds the rate by moving the cut (the wrap
  run's cut differs by more than 1 % from float's in 49 of 74 chunks); signal efficiency is what
  pays."
- **Details: how we know.**
  - The replay reproduces upstream's saved results exactly: {upstream_fixed_tt} % fixed menu
    and {upstream_pd_tt} % PD TT, with AA alongside.
  - The reference design point DP_main, on the same replay: dTT / dAA {dp_main_pd_dtt_pp} /
    {dp_main_pd_daa_pp} pp.
  - At the float cut: rate {float_rate_khz_float_cut} kHz, matched-rate dTT / dAA
    {dp_main_matched_dtt_pp} / {dp_main_matched_daa_pp} pp, and {dp_main_bkg_changed} of
    {float_bkg_selected} selected background events change.
- **Animation.** Playback reveals chunks left to right, about 120 ms per chunk (about 9 s in
  total). It explains the mechanism: the wrap run's rate stays in the normal range while the
  efficiency gap opens.
  - Reduced motion: no autoplay. The full series is drawn and the scrubber is still available.
- **Wording rules.** Never "rates overlap". The rate "stays normal" (REPORT's words).

### 7. Finding: the tree score stage

- **Purpose.** A bit-exact restructuring with a real latency gain.
- **Copy.** "The score sums 25 squared differences. Done in sequence, with saturation at every
  step, it is a 25-step chain. Because every term is non-negative and the sum is always on its
  own grid, rounding then saturating once at the end gives the same bits. As a tree, the trigger
  goes from {seq_latency_cycles} to {tree_latency_cycles} cycles (DP_main, 5 ns)."
- **Formulas (KaTeX, in Details: why it is exact).**
  - $\mathrm{sse}_k = Q(\mathrm{sse}_{k-1} + \mathrm{sq}_k)$
  - $\mathrm{sse}_{25} = \mathrm{sat}(r_1 + \dots + r_{25})$, $r_k = \mathrm{round}(\mathrm{sq}_k) \ge 0$
  - The panel ends with REPORT 3.6's caveat: the identity does not hold for a wrapping sse type.
- **Interaction.** ChainToTree plus StatStrip.
  - StatStrip: latency {seq_latency_ns} → {tree_latency_ns} ns, score stage {seq_score_cycles} →
    {tree_score_cycles} cycles, LUT/FF/DSP from hardware.json.
  - A small table: 5 ns and 2.778 ns, WNS, Fmax.
  - Caption: "xcku5p, HLS + Vivado out-of-context; estimates, not hardware".
- **Animation.** 25 adder nodes in a chain collapse into a tree of depth 5, over 1.2 s, once,
  on button press. The diagram is **labelled as an illustration**. The cycle counts beside it
  come from data.
  - Reduced motion: the chain and the tree are shown side by side, static.

### 8. Finding: bounded accumulators (reference model only)

- **Purpose.** The measured cost of saturating accumulators, and a data-free fix.
- **Copy.** "Saturating every partial sum serialises the network's additions: DP_cal takes
  {dpcal_latency_cycles} cycles. A worst-case bound computed from the quantised weights and the layer input
  types, using no event data ({bound_enc} for enc), sizes wrapping accumulators that cannot
  overflow. The trigger takes
  {boundacc_latency_cycles} cycles ({boundacc_latency_ns} ns), with scores bit-identical to
  DP_cal on all {n_events_all} events. Reference model only."
- **Details (required lines).**
  - "No accumulator-path saturation occurred in the tested data; this is a design result, not
    evidence from saturated events."
  - Add-chain depth 26 vs 8 (add_depth.txt).
  - The bound formula in KaTeX:
    $B = \max_j \sum_i |w_{ij}| X_{\max} + |b_j| + (n_{\mathrm{in}}+1)\,\mathrm{LSB}/2$
- **Interaction.** A StatStrip for DP_main, DP_cal and DP_cal_boundacc: cycles, ns, network
  HLS cycles, LUT/FF/DSP, Fmax. Type chips show the accumulators (types.json).
- **Animation.** None.

### 9. Robustness across 10 models (Phase 7)

- **Purpose.** State the pre-registered test and its negative verdict plainly.
- **Copy.** "Before training five more models (ten in all), we fixed the test: each model's quantisation
  effect must sit inside its own calibration noise on all seven metrics. **H1 is not
  supported.** The recipe is equivalent to float within calibration uncertainty in
  {p7_dpcal_passing} of {p7_models} models; seed2 fails clearly, and seed3 and seed8 fail one
  metric narrowly."
- **Interaction.**
  - PreregTimeline: the order of the protocol, step 1, amendment 1, training, step 2a,
    amendments 2-3, resampling, verdict. All dated 2026-11-29; the timeline shows order, not
    times.
  - ForestPlot: a metric selector with 7 options and a variant selector (DP_cal default; the
    controls wide40 and wrap14 available).
  - In the ForestPlot, each row is a model. It shows the point estimate, the 90 % CI bar, and
    its own ±sigma_cal band.
  - Pass/fail is shown by marker shape plus a text column: "pass" or "fails".
  - The wrap controls' CIs run off scale; they are clipped with an arrow and the value as text.
- **Details.** The seed2 numbers ({p7_seed2_tt_matched_pp} pp, CI and sigma_cal from
  criterion.csv), the controls' outcome, and the margin caveat (sigma_cal estimated from data
  and treated as fixed).
- **Exploratory pointer.** One line linking to `/phase7`: "The pattern that lower-score-scale
  models show larger effects is exploratory and confounded with latent usage."
- **Animation.** Switching metric tweens CI bars over 300 ms. Reduced motion: instant.

### 10. Limitations and claims boundary

- **Purpose.** Prominent, not a footnote. Same visual weight as a finding.
- **Copy.** A short list quoted from REPORT section 4 and the README claims boundary:
  - synthesis, implementation and RTL simulation only;
  - xcku5p is not a CMS part;
  - nothing ran on hardware;
  - the PD controller is software only;
  - co-simulation covers 2,000 selected vectors;
  - one architecture, PTQ only;
  - Phase 1B-6 integer bits are oracle-sized (Phase 7 showed the same decisions);
  - Phase 7 is scoped to 10 seeds of one pipeline.
- **Interaction / animation.** None.

### 11. Reproduce, credits, references

- **Contents.**
  - The README build commands in a copyable block. Real commands, not a fake terminal.
  - Data: Zenodo 10.5281/zenodo.17399948, CC BY 4.0 attribution.
  - Upstream repositories and the commits from D12.
  - Emami et al., arXiv:2601.08910; Ding et al., arXiv:2606.23993.
  - "Not affiliated with CERN or the CMS Collaboration; no CERN or CMS logos are used."
  - The commit hash of the data export, from manifest.json.

### Deep-dive pages

- **`/sweep`.**
  - Heatmap of axis C (weight F × activation F), metric selectable (bkg / TT / AA flips), in a
    sequential single-hue scale. Each cell also prints its number.
  - Small line charts for axes A, B and D/D_cap.
  - Axis E (4 points) as a table, not a chart.
- **`/engines`.** Throughput on a log scale (horizontal bars, labelled values). Caption:
  "one laptop; emulation paths are not FPGA".
- **`/phase7`.**
  - The full criterion table.
  - The float-strength table.
  - The exploratory correlations, each labelled "exploratory, post hoc".
  - The seed2/seed7/seed1 group diagnostics.
  - The Jaccard vs float-vs-float range.

## 5. Visual system

### Colour tokens

Basis: the Okabe-Ito palette (designed for colour-vision deficiency), with blue for fixed point
and vermilion for failures; float is a neutral grey. Contrast ratios were computed with the WCAG
2.x formula against the page background (`bg`) and the figure surface; they were not estimated.

| Token | Light | Dark | Use | Contrast light (bg / surface) | Contrast dark (bg / surface) |
|---|---|---|---|---|---|
| `bg` | #fbfaf7 | #121315 | page | - | - |
| `surface` | #ffffff | #191a1d | figures, details panels | - | - |
| `text` | #1a1a1a | #ecebe7 | body, headings | 16.67 / 17.40 | 15.58 / 14.59 |
| `text-2` | #4a4a48 | #b4b2ac | dek, captions | 8.51 / 8.88 | 8.77 / 8.21 |
| `muted` | #6b6a66 | #8f8d87 | axis labels, meta, source links | 5.19 / 5.41 | 5.60 / 5.24 |
| `float` | #8a8984 | #7d7c78 | float series (graphics only, never body text) | 3.36 / 3.50 | 4.45 / 4.16 |
| `fixed` | #0067a3 | #56b4e9 | fixed-point series; the one accent (links, focus ring) | 5.80 / 6.05 | 8.06 / 7.54 |
| `warn` | #b84f00 | #f0884a | failures only: wrap, H1 failures | 4.84 / 5.05 | 7.37 / 6.90 |
| `band` | #e9eef3 | #1d2733 | ±sigma_cal bands, CI backgrounds | fill | fill |
| `rule` | `text` at 10 % | `text` at 10 % | hairlines, gridlines | - | - |

Notes:
- Graphics meet WCAG 1.4.11 (at least 3:1 against the background).
- Text roles meet 4.5:1.
- `fixed` and `warn` are both used as link and label text and pass 4.5:1.
- Series against each other: fixed:float is 1.73 (light) and 1.81 (dark); fixed:warn is only
  1.20 / 1.09. So **meaning is never carried by colour alone**:

| Role | Line | Marker | Text cue |
|---|---|---|---|
| float | solid 1.5 px | ● circle | direct label "float" |
| fixed | dashed 4-2, 2 px | ■ square | direct label with the type chip |
| warn | dotted 1-2, 2 px | ✕ cross | the word "fails" or "wraps" next to it |

Every chart labels its series directly at the line ends. Legends are used only when direct
labels collide.

### Type

Fonts are self-hosted through `next/font/google` (files bundled at build; no runtime requests to
Google). All three are OFL.

- Headings: **Newsreader** (serif), 400/500.
- Body: **IBM Plex Sans** 400/500.
- Numbers, types and code: **IBM Plex Mono** 400, with `font-variant-numeric: tabular-nums`
  everywhere numbers align.

| Role | Size / line height (desktop) | Mobile | Weight |
|---|---|---|---|
| Hero title | 52 / 56 | 36 / 42 | Newsreader 400, tracking -0.02em |
| Section title (h2) | 32 / 38 | 26 / 32 | Newsreader 400 |
| Sub-head (h3) | 22 / 28 | 20 / 26 | Newsreader 500 |
| Body | 18 / 30 | 17 / 28 | Plex Sans 400 |
| Dek | 20 / 30 | 18 / 28 | Plex Sans 400, `text-2` |
| Caption | 14 / 20 | 14 / 20 | Plex Sans 400, `text-2` |
| Figure label, axis, meta | 12 / 16 | 12 / 16 | Plex Mono 400, `muted` |
| Stat figure | 32 / 36 | 28 / 32 | Plex Mono 400, tabular |

Rules:
- Sentence case everywhere; no uppercase tracked labels.
- No italics for emphasis; weights only 400 and 500.
- Minus signs in numbers are rendered as U+2212 at display time, while the data keeps ASCII.

### Spacing and layout

- 4 px grid. Scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- Reading column: 680 px (about 66 characters at 18 px).
- Figures break wider:
  - "wide" figures are 960 px;
  - "full" figures are 1200 px, used only for the chunk player and the forest plot.
- Side gutter: 16 px on phones, 32 px from 768 px.
- Sticky TOC: a 200 px left margin column from 1280 px.
- Vertical rhythm:
  - 96 px between sections (64 on mobile);
  - 32 px from the figure to its caption block;
  - 16 px between paragraphs.

### Figures and captions

- `Figure N.` in mono `muted`, then a caption sentence in `text-2`, at most 2 lines.
- The caption then ends with a source line, for example `Source: results/phase2/replay_chunks.npz
  @ d8fc2bf`.
  - The source path links to GitHub at the commit pinned in manifest.json.
- **Build-only rule.** When a figure's source is build-only (only the score distributions), the
  source line reads "Source: derived from build/phase7/scores/ref.npz (not in git; sha256 in
  manifest)".
  - It links the committed `score_hist.json` and `web/scripts/export_data.py` instead.
- Illustrations (bit explorer, chain-to-tree drawing) carry the tag "Illustration" in place of a
  source line.
- Figures sit on `surface` with a hairline (`rule`), 12 px radius, and 24 px padding (16 on
  mobile). No shadows.

### Charts

These rules apply to Observable Plot charts, wrapped as React components.

- **Axes and grid.**
  - Mono 12 px axis labels in `muted`, with units in brackets: "rate [kHz]".
  - Horizontal gridlines only, as `rule` hairlines; no chart frame.
  - Log axes say "log scale" in the axis label.
- **Series and annotation.**
  - Direct labels at line ends.
  - Annotations: a 1 px `muted` leader line plus 13 px text, placed in empty space and never on
    data.
- **Uncertainty.**
  - CIs are a 2 px horizontal bar with 6 px end ticks.
  - ±sigma_cal is a `band` fill behind each row.
  - The zero line is a 1 px `text` at 40 %.
- **Number formats.**
  - Numbers in tooltips and readouts use the same format as the copy (from headline.json display
    strings when one exists).
  - Otherwise the format is fixed per metric: kHz 2 decimals, pp 3 decimals, % 2 decimals.
- **Accessible data.**
  - Every chart has a text alternative: a one-sentence `aria-label` summary plus a visually
    hidden data table generated from the same JSON.
  - Charts are focusable. Arrow keys move a crosshair where there is one.

### Motion

- **Easing and durations.**
  - One easing curve: `cubic-bezier(0.22, 1, 0.36, 1)`.
  - 150 ms for feedback (number tweens, hover), 300 ms for state changes, 1.2 s for the two
    explanatory animations, and about 120 ms per chunk in the player.
- **What moves.**
  - Only opacity, transform, colour and SVG attributes are animated; layout properties are not.
  - No entrance animations on scroll and no autoplay, except the chunk player, which plays only
    when the user presses Play.
- **`prefers-reduced-motion: reduce`.**
  - Every animation has a static equivalent (listed per section).
  - Tweens become instant.

### Accessibility and performance

- Keyboard reachable: TOC, sliders, steppers, player, selectors, and the native `<details>`
  panels.
- Focus ring: 2 px `fixed`, with a 2 px offset.
- Light and dark mode:
  - follow `prefers-color-scheme`, with a manual toggle (`data-theme` on `<html>`);
  - tokens are redefined for dark under both selectors.
- **Static first.** All prose and tables are static HTML.
  - Charts hydrate as client components, loaded lazily below the fold (`next/dynamic`, no SSR
    for Plot).
  - The total JSON is about 0.13 MB; the forest JSON (72 KB) is loaded only with section 9.
- Lighthouse targets: Performance ≥ 95 on mobile, and Accessibility, Best Practices and SEO all
  100.

## 6. Components

| Component | Purpose | Data |
|---|---|---|
| `Num` | Renders a headline number by key; the only way numbers enter MDX copy | headline.json |
| `TypeChip` | The signature: integer \| fraction bit cells + S/W tag | types.json or literal type string |
| `Figure` | Numbered figure wrapper; width = column / wide / full | - |
| `Caption` | Caption text + `SourceLink` (or "Illustration") | manifest.json |
| `SourceLink` | GitHub link at the pinned commit; build-only variant | manifest.json |
| `Details` | Styled native `<details>` for "how we know" | - |
| `FindingCard` | Hero card: one claim, one or two `Num`, link | headline.json |
| `StatStrip` | Row of 3-4 labelled figures, no decoration | headline.json, hardware.json, boundacc.json |
| `ThresholdSlider` | Section 2 slider + readout over survival table | score_hist.json |
| `ScoreHistogram` | Section 2 distributions (Plot) | score_hist.json |
| `BitExplorer` | Section 3 illustration | types.json (defaults) |
| `NumberLine` | Wrap vs saturate animation | computed |
| `ArchitectureDiagram` | Section 4 SVG | static |
| `ExactnessStepper` | Section 5 | exactness.json |
| `ChunkPlayer` | Section 6 showpiece (Plot + playback state) | replay.json |
| `ChainToTree` | Section 7 animation (D3 for the node transition) | static geometry |
| `HardwareTable` | Sections 7-8 tables | hardware.json, boundacc.json |
| `PreregTimeline` | Section 9 | static (from PROTOCOL/DECISIONS) |
| `ForestPlot` | Section 9 (Plot) | phase7_forest.json |
| `SweepHeatmap` | `/sweep` | sweep.json |
| `ThroughputChart` | `/engines` | engines.json |
| `Toc` | Sticky TOC with current-section highlight | headings |

## 7. Stack and versions

Versions were checked against the npm registry and nodejs.org on 2026-11-29. They are pinned
exactly in `package.json` at W1 and confirmed at install.

- **Node: 26.13.1 LTS ("Lithium")**, the current Active LTS.
  - Install inside WSL with nvm; the Windows Node on `/mnt/d` is not used.
  - Running Windows tooling against a `~/` WSL path breaks file watchers and is slow.
  - Record the version in `web/.nvmrc`.
- `next` 16.4.6 (needs node ≥ 20.9). App Router, `output: 'export'`, `images.unoptimized`.
  Fully static, which Vercel serves as-is.
- `react` / `react-dom` 19.3.1.
- `typescript` 7.0.2.
  - **To verify at W1**: TypeScript 7 is the native compiler. If `next build`'s type check
    does not support it yet, pin the latest 5.x instead. Do not work around it.
- `tailwindcss` 4.3.5 + `@tailwindcss/postcss` 4.3.5. Tokens are defined as CSS variables, which
  Tailwind reads through `@theme`.
- `@next/mdx` 16.4.6 + `@mdx-js/loader` 3.1.1, for prose in MDX.
- `remark-math` 6.0.0 + `rehype-katex` 7.0.1 + `katex` 0.19.1.
  - Formulas render at build time. Only the KaTeX CSS and fonts ship; no KaTeX JS runs on the
    client.
- `@observablehq/plot` 0.6.19, for every scientific chart.
- `d3` 7.9.2. Plot already depends on it.
  - Import only the submodules needed for ChainToTree and ChunkPlayer timing (`d3-hierarchy`,
    `d3-transition`, `d3-ease`), not the whole bundle.
- `motion` 14.14.0, used only for the NumberLine and the readout tweens. If those turn out
  simple enough for CSS transitions, it is dropped at W1.
- `vitest` 5.1.2 (node ^22.12 or ≥ 26), for the consistency test only.

Nothing else is added without asking.

## 8. Consistency test plan (deliverable D)

**Goal.** The build fails if any number in the site copy differs from the exported data or from
REPORT's wording.

1. **One entry point for numbers.**
   - MDX copy never contains a result number as text. It uses `<Num k="wrap14_pd_loss_tt_pp" />`.
   - `Num` renders `headline.json[k].display`, the string formatted once in Python at export
     time. This avoids JS/Python rounding differences on ties, e.g. 67,496,813.5.
2. **The test** `web/tests/consistency.test.ts` (vitest; it runs in `npm test`, and `npm run
   build` is `npm test && next build`) has four checks:
   - **(a) Keys resolve.** Parse every `.mdx`/`.tsx` under `web/`, collect all `Num k=` keys, and
     fail on any key missing from headline.json.
   - **(b) No bare result numbers.** Strip code blocks, KaTeX, `TypeChip` strings and link URLs,
     then fail on any digit sequence that is not on an allowlist.
     - Allowlist: years, arXiv IDs, the DOI, section and figure numbers, "40 MHz", "25 -> 2 ->
       25", and the phase numbers 0-7.
     - The allowlist lives in the test file, so every addition is reviewed.
   - **(c) REPORT wording.** For every headline entry with a `report_phrase`, check that the
     phrase still occurs in `docs/REPORT.md`.
     - The export script already enforces this. The test repeats it so a REPORT typo fix is
       caught on the site side too.
   - **(d) Manifest freshness.** Recompute the sha256 of each committed source in manifest.json
     and fail if one changed: the data is then stale, so rerun the export.
     - Build-only sources are skipped, since they are absent on Vercel.
     - Also recompute each exported JSON's sha256 and compare it with the manifest's
       `output_sha256`. This catches a hand-edited JSON, including `score_hist.json`, whose
       source cannot be rechecked.
3. **Wording lint** (same test file). Fail on banned phrases in MDX:
   - "no effect", "identical" (except "bit-identical" and "identical decisions" in sections 8
     and 9), "rates overlap";
   - "revolutionary", "cutting-edge";
   - "runs on FPGA", "on hardware" when not preceded by "not" or "nothing ran".
4. **Rationale.** The export script checks data against results/. The test checks copy against
   the data and REPORT. Together they close the loop without anyone typing a number.

## 9. What we will not do

- No gradient heroes, particle or WebGL backgrounds, glassmorphism, glows, or neon borders.
- No fake terminals, no typing effects, no emoji, no "New" badges, and no stock "AI brain" or
  circuit art.
- No CERN or CMS logos, wordmarks or colours that imitate them. No implication of affiliation.
- No hype words, no exclamation marks, no unverifiable claims ("10x faster").
- No scroll-jacking, parallax, entrance animations on every block, or autoplaying motion.
- No number typed into copy. No chart drawn from a hand-made array. No rounding done in the
  browser for headline numbers.
- No claim stronger than REPORT. In particular:
  - never "runs on an FPGA";
  - never "equivalent" without "within calibration uncertainty in 7 of 10 models";
  - never "no effect".
- No interpolation in the threshold slider. No smoothing of the replay series.
- No analytics or third-party scripts. Fonts are self-hosted.
- No section that exists only to fill space. No "About me" or portfolio framing.
