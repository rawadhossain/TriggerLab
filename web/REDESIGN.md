# TriggerLab website: redesign proposal

Copy lives in `web/CONTENT.md`; this file covers what the site looks like and how it moves. It keeps
the content, the order of the argument and the data pipeline. It replaces the layout, the heading
system, the figure style and the hero. Mode: Read, with three showpiece figures.

## 1. Visual concept

The site is a lab logbook with a logic-analyzer capture taped into it. Paper-white pages, dark ink,
hairline rules and a quiet grid carry the text; the only things drawn with colour are the measurements,
and each colour means one thing: graphite is float, blue is fixed point, orange is the failure mode.
The hero shows the trigger doing its job, a stream of collisions scored and mostly discarded, so the
problem is visible before any sentence is read. Three figures carry the argument (the silent failure,
the tree, the ten models); they stay pinned while the text steps through them, the way an engineer
walks a colleague through a scope trace. Everything else stays still and readable.

## 2. What looks weak now

Checked on the current build at 1440 and 390 px, light and dark, with the exported data.

### Known defects, with causes

1. **Dev overlay shows "1 Issue" on every page.** It is a React hydration mismatch in SVG `d`
   attributes. `components/ThresholdExplorer.tsx` (lines 88-113) concatenates full-precision floats
   from `scaleLog()` into path strings. The server (Node's V8) computes `88.7888626827006`, the browser
   (Chromium's V8) `88.78886268270061`, a last-bit difference from `Math.log`, so the strings differ and
   React reports one issue. On a fresh load in my run only the home page reported it; seeing it on
   every page fits the dev overlay keeping a session's issues across client-side navigation from the
   home page, which I did not verify. Fix: round every coordinate before it enters a string
   (`Math.round(v * 100) / 100`; 0.01 px is invisible) in every path builder, not just this one
   (`ReplayChart`, `SweepExplorer`, `ForestPlot`, `JaccardChart`, `ThroughputChart`, `ChunkPlayer`,
   `ChainTree`), so a future chart on another page cannot bring it back.
   Two other errors appear right now and are not this issue. The pages import `robustness_*.json`,
   which exist only after the re-export that follows the rename commit. While that build error is open,
   the dev overlay's modal sets `overflow: hidden` on `<body>`, which React reports as a second
   hydration difference.
2. **Bit explorer value collides with "Saturated".** The readout is four equal columns inside a 512 px
   figure, with the stored value set at 24 px. At W = 18 the value `16383.9375` ends about 13 px before
   "saturated"; any wider type runs into it, and "Range 0 to 16383.9375" already wraps. Fix: the stored
   value gets its own full-width row; outcome, step and range sit in a row below in 13 px labels with
   tabular figures.
3. **Integer-bits field is misaligned.** The form row has five columns; the label "Integer bits I"
   wraps to two lines at 1440 px, pushing its input about 30 px below its neighbours, and the preset select
   truncates to "DP_main scor". Fix: two rows (preset and value on the first; width, integer bits,
   rounding, overflow on the second), labels on one line, inputs aligned with `align-items: end`, preset
   names in plain words ("Reference score accumulator", "14-bit wrapping accumulator").
4. **"wide" overlaps the axis in the sweep charts.** The reference label is drawn on the dashed
   baseline at the left edge, on top of the tick area; on the score-accumulator ceiling chart it also sits on
   the data point at 13. Fix: label the reference line at its right end, above the line, in the muted
   colour; reserve 16 px above the x-axis.
5. **Stat figures wrap.** "105 → 50" breaks into two lines in a 145 px column of the four-up strip
   (`StatStrip`). Fix: values never wrap (`white-space: nowrap`), the strip goes to two columns below
   720 px, and the change is shown as two numbers with units on one line ("105 ns" over "50 ns", with
   the label "before" and "after"), so no arrow glyph is needed.
6. **Hardware tables are cramped.** They sit in the 580 px sticky column: every header wraps to three or
   four lines and "4816 / 4220 / 80" splits across lines. Fix: tables leave the sticky layout and run
   full width under the showpiece; LUT, FF and DSP get their own columns with the unit in the header;
   numbers right-aligned in tabular figures; on phones the table scrolls horizontally inside its frame
   with the first column fixed.
7. **Inline code is larger than body text.** `.prose code` is 0.88 em of 18 px, about 15.8 px, but IBM
   Plex Mono has a larger x-height than Plex Sans, so it reads bigger, and identifiers appear in almost
   every sentence. Fix: 0.82 em, `color: var(--text-2)`, and most identifiers replaced by plain names
   (CONTENT.md, Conventions).
8. **Heading styles are inconsistent.** There are at least six: hero h1 serif 46/52, chapter h2 serif
   34/40 with a mono eyebrow (`ActHeader`), MDX h2 serif 32/38 (`.prose h2`), in-chapter h3 set inline
   as serif 22 medium in three MDX files, deep-dive h1 serif 42/48 (`PageIntro`), and chart titles in
   sans 14 with an em dash ("Axis A — ..."). Fix: the scale in Section 4.2, applied through components
   only, with no inline heading classes in MDX.
9. **Provenance caption names a gitignored build path.** Figure 1 lists
   `build/robustness_study/scores/ref.npz` as a source, rendered as "(not in git; sha256 in manifest)".
   Fix: the caption's Source link lists only committed files; the build artefact is described in the
   source popover as "Score histogram exported from the reference model; build file not in git, SHA-256
   recorded in the manifest". Note: right now every source line shows "not in git" because the renamed
   result folders are uncommitted. That clears after the commit; the `ref.npz` entry does not.

### Other weaknesses

10. The hero asks a hype question ("an AI trigger ... at the speed of the LHC") next to a box-and-arrow
    pipeline; nothing on the first screen shows what a trigger does.
11. Monospace is everywhere: eyebrows, labels, captions, notes, chart text. Mono should mark code and
    data values only.
12. Every figure caption ends with a long source line ("derived from ... (not in git; sha256 in
    manifest) @ 7fd2d95"), often two or three times. It is provenance, so it belongs behind one "Source"
    link.
13. Chart annotation text in the replay figure is 9 to 10 px ("background rate [kHz]", the end labels
    "SSE_wrap14, wraps"); minimum is 12 px on desktop, 11 px on phones.
14. The float series colour `#8a8984` is 3.36:1 on the light background but is also used for label
    text.
15. The exactness stepper lists all eight checks, but what each one compared and why it matters shows
    only for the active row. Rows are `<li onClick>`, not buttons, so keyboard users can reach them only
    through Previous and Next. The new version is an open list with every answer visible.
16. The sticky reading column is 420 px against a 580 px figure, too narrow for text with identifiers
    and too narrow for tables.
17. The four finding cards are identical boxes of dense text with no number standing out.

## 3. Hero concept: the stream

**Goal.** Within ten seconds a visitor sees that the trigger scores every collision, almost all fall
below a line, a few pass, and that a wrapping accumulator quietly drops high scorers.

**Composition (desktop, 1440 x 900).** Left 5 columns: headline, subhead, two actions, vertically
centred against the visual. Right 7 columns: the stream, full height of the first screen, on the page
background with no card around it.

- Collisions enter from the left edge as small dots, pass through a drawn network (three columns of
  nodes, 25, 2 and 25, thin strokes) and leave it at a height equal to their score on a log axis.
- A horizontal threshold line crosses the right half at the float threshold, labelled "threshold".
  Dots above it keep moving right to a "kept" margin; dots below fade out within 200 px.
- Bottom-right counter in tabular figures: "Background kept: {tail_pass_pct} %" (from the data, not
  from the animation's sample).
- Background dots are small graphite discs; signal dots (TT, AA) are larger blue rings, so they differ
  in shape and size as well as colour.
- A segmented control under the visual: "Score accumulator: saturating | wrapping, 14-bit". In wrapping mode a
  dashed line appears at the accumulator's limit ({wrap14_score_ceiling}); dots that would land above it drop
  to low scores and are drawn as orange crosses. Three real wrapped collisions from
  `wrap_examples.json`, chosen among those whose wrapped score falls below the float threshold, appear
  as labelled markers with their float and wrapped scores.

**Data.** Dot scores are sampled from `score_hist.json`: inverse-CDF sampling over the survival table,
with a fixed seed, so the pass fractions at the threshold match the measured ones in expectation. The
wrapped positions apply the 14-bit modulo to the sampled scores, which approximates the real accumulator. A
caption line under the visual says exactly this:

> Illustration. Scores are sampled from the measured distributions; signal is shown far more often than
> in real data, and the wrapped positions are approximate. The three labelled collisions and their
> wrapped scores are real.

**Build.** Canvas 2D for the dots (at most 400 live, about 1 ms per frame), SVG for the network,
axis, threshold and labels. The first paint is a static SVG frame rendered on the server from a sample
the export script writes (`hero_sample.json`, seeded), so the server and client HTML are identical and
nothing hydrates differently; the canvas fades in over it after mount. The stream pauses when the hero
leaves the viewport (IntersectionObserver) or the tab is hidden, and has a visible Pause button
(required for motion that runs longer than 5 s, WCAG 2.2.2).

**Phones (390 px).** Text first, then the stream at 4:3 under the actions; 150 dots; the network
drawing shrinks to three short columns.

**Social image.** The static frame, wrapping mode off, with the headline, exported at 1200 x 630 during
the build.

## 4. Layout system

### 4.1 Grid

| Width | Columns | Margin | Gutter | Content max |
|---|---|---|---|---|
| >= 1280 | 12 | 32 | 24 | 1200 |
| 1024 to 1279 | 12 | 32 | 24 | fluid |
| 768 to 1023 | 8 | 24 | 20 | fluid |
| < 768 | 4 | 16 | 16 | fluid |

- Reading column: columns 3 to 9 at 12 columns (about 640 px, 66 to 72 characters).
- Figures: columns 2 to 11 by default, 1 to 12 for wide charts and tables.
- Spacing on a 4 px grid. Chapter gap 128 px desktop, 80 px phone. Inside a chapter: heading to text
  24, paragraph gap 16, text to figure 40, figure to Details 16.

### 4.2 Heading scale

One family per role. Newsreader for the two largest levels only; IBM Plex Sans for everything else.

| Level | Use | Family, weight | Desktop | Phone |
|---|---|---|---|---|
| h1 | Page title, hero | Newsreader 400, -0.015 em | 48/56 | 34/40 |
| h2 | Chapter | Newsreader 400 | 32/40 | 26/32 |
| h3 | Subsection, card title | Plex Sans 500 | 20/28 | 18/26 |
| h4 | Figure title, Details summary | Plex Sans 500 | 16/24 | 16/24 |
| Body | Text | Plex Sans 400 | 18/30 | 17/28 |
| Caption | Captions, notes | Plex Sans 400 | 14/22 | 14/22 |
| Label | Axis, table head | Plex Sans 400 | 13/20 | 12/18 |
| Data | Numbers in figures and tables | Plex Mono 400, tabular | 13/20 | 12/18 |

No eyebrows, no uppercase tracked labels, sentence case everywhere. Headings come only from components
(`Chapter`, `Section`, `Figure`), never from inline classes in MDX.

### 4.3 Showpieces: sticky figure, scrolling steps

For the silent failure, the tree and the ten models.

- At >= 1024 px: steps in columns 1 to 4, figure in columns 5 to 12. The figure is `position: sticky`,
  `top: 96px`, height at most `100vh - 128px`. Each step is a block of at most 60 words with at least
  70vh between step tops, so one step is in focus at a time.
- A step becomes active when its top crosses 55 % of the viewport (scrollama `offset: 0.55`). The figure
  moves to that step's state; its "What to notice" line updates.
- Step blocks are real text in the document, so the argument reads without scrolling effects. Each step
  also has a keyboard path: the figure carries Previous and Next buttons that scroll to the step.
- Below 1024 px: no sticky. Each step's text is followed by the figure in that state, rendered as a
  static figure. Same components, `step` prop fixed.
- Tables and Details that belong to a showpiece come after it, full width, outside the sticky region.

### 4.4 Figures and captions

Every figure has the same parts in the same order:

1. The figure itself, on the page background, separated from text by a hairline above.
2. Caption: "Figure N." in 13 px muted, then the title sentence in Plex Sans 500 14 px, then one or two
   caption sentences in 14/22 `--text-2`, max 64 characters per line.
3. "What to notice" line: 14/22, `--text`, preceded by the word "Notice" in muted. It is an
   `aria-live="polite"` region.
4. A "Source" text link at the end of the caption. It opens a popover listing each source file, the
   commit, and the SHA-256 for build-only files.
5. "Illustration" as plain muted text at the caption's start for figures that are not data.

Charts: muted grid, 12 px labels minimum, direct labels at line ends instead of legends where they fit,
one accent per chart.

### 4.5 Type chip

The chip shows an ap_fixed type as bits. It stays readable at 390 px.

- Cells 16 x 22 px, Plex Mono 12 px, 2 px gap; a 4 px gap marks the binary point.
- Integer cells filled with `--band`, fraction cells outlined; the difference is fill against outline,
  not colour alone.
- The overflow mode follows as a word, "saturates" or "wraps", in 13 px text; the rounding mode as
  "rounds to nearest" or "truncates". No one-letter tags.
- Above 20 bits the cells group in fours with a 6 px gap, and on phones the chip breaks after the
  binary point.
- The full type string (`ap_ufixed<18,14,AP_RND,AP_SAT>`) is in the chip's accessible name and in a
  tooltip, not shown by default.

## 5. Palette and type

### 5.1 Palette

Keep the logbook world from `web/DESIGN.md`. Change five tokens that fail 4.5:1 where they are used
as text, and add one rule: no text smaller than 18 px on `--band`, except `--text` and `--text-2`.

Light theme (background `#fbfaf7`, surface `#ffffff`, band `#e2e9f1`):

| Token | Now | Proposed | On background | On surface | On band |
|---|---|---|---|---|---|
| text | #1a1a1a | keep | 16.67 | 17.40 | 14.22 |
| text-2 | #4a4a48 | keep | 8.51 | 8.88 | 7.26 |
| muted | #6b6a66 | #5f5e5a | 6.22 | 6.49 | 5.30 |
| float | #8a8984 | #6f6e69 | 4.89 | 5.11 | 4.17 |
| fixed | #0067a3 | keep | 5.80 | 6.05 | 4.95 |
| warn | #b84f00 | #a64500 | 5.79 | 6.05 | 4.94 |
| ok | #1f7a53 | #1a6b48 | 6.21 | 6.48 | 5.30 |

Dark theme (background `#121315`, surface `#191a1d`, band `#25334a`):

| Token | Now | Proposed | On background | On surface | On band |
|---|---|---|---|---|---|
| text | #ecebe7 | keep | 15.58 | 14.59 | 10.66 |
| text-2 | #b4b2ac | keep | 8.77 | 8.21 | 6.00 |
| muted | #8f8d87 | #a3a19b | 7.20 | 6.74 | 4.92 |
| float | #7d7c78 | #9a9893 | 6.45 | 6.04 | 4.41 |
| fixed | #56b4e9 | keep | 8.06 | 7.54 | 5.51 |
| warn | #f0884a | keep | 7.37 | 6.90 | 5.04 |
| ok | #52c48c | keep | 8.53 | 7.98 | 5.83 |

Ratios are WCAG 2 contrast ratios computed from the hex values. `float` on band stays below 4.5 in both
themes, which the band rule covers.

Colour never carries meaning alone:

| Series | Colour | Second channel |
|---|---|---|
| Float | float (graphite) | solid line, circle markers |
| Fixed point, reference | fixed (blue) | solid line, square markers |
| Wrapping control | warn (orange) | dotted line, cross markers |
| Pass / fail | ok / warn | the words "passes" / "fails", filled against hollow markers |
| Kept / dropped (hero) | text / muted | position above or below the threshold, kept dots keep moving |

### 5.2 Type

Keep IBM Plex Sans and IBM Plex Mono. Plex was drawn for engineering documentation, has true tabular
figures and a mono with the same proportions, and the site already loads both. Keep Newsreader, but only
for h1 and h2: it gives the logbook voice, and the inconsistency came from using it at four other sizes
and two weights. Weights in use: 400 and 500 only.

## 6. Motion

One easing curve, `cubic-bezier(0.22, 1, 0.36, 1)`, for every state change; linear only for the hero
stream. Only `transform` and `opacity` animate, plus SVG attributes inside charts. Nothing animates
width, height or layout.

| Element | What moves | Why | Duration | Reduced motion |
|---|---|---|---|---|
| Hero stream | Dots travel left to right; kept dots continue, dropped dots fade | Shows selection in the tail | 2.4 s per dot crossing; toggle transition 400 ms | Static SVG frame; the toggle switches between two static frames |
| Showpiece step change | Figure elements move to the next state (lines draw on, panels reveal, intervals regroup) | Ties one sentence to one change | 320 ms | Instant switch |
| Tree regrouping | 25 term nodes move from chain to pairs to tree via `transform` | Shows that only the grouping changes | 480 ms, 12 ms stagger | Instant switch |
| Silent failure playback | Chunk index advances; both lines extend | Shows the gap opening over time | 74 chunks at 12 per second, Play and Pause | Final state shown; slider still works |
| Forest plot metric change | Interval bars slide to new values | Keeps rows comparable across metrics | 240 ms, 15 ms stagger | Instant |
| Number readouts | Value tweens to the new number (existing `useTween`) | Shows direction of change | 150 ms | Instant (existing) |
| Glossary and source popovers | Fade in, 4 px rise from the trigger | Shows where it came from | 120 ms in, 80 ms out | Fade only, 0 ms rise |
| Details panels | Chevron rotates; content appears | Open state | 150 ms chevron; content instant | Instant |
| Page load | Chapter text and figures appear without animation | Reading starts at once | none | none |

No looping motion except the hero stream, which pauses offscreen and has a Pause button. No hover
scaling, no parallax, no smooth-scroll override.

## 7. Libraries

Sizes are minified and gzipped, measured on 2026-11-29 with esbuild 0.28 (`--bundle --minify`, React
external) and `gzip -9`, importing the APIs this site would use. They are upper bounds for these
imports; a Next.js production build may tree-shake slightly differently.

| Library | Imports measured | gzip | Verdict |
|---|---|---|---|
| scrollama 3.2.0 | default | 2.5 kB | **Pick** |
| @floating-ui/react-dom | useFloating, autoUpdate, offset, flip, shift, arrow | 8.1 kB | **Pick** |
| Motion 14.14 (`motion/react`, LazyMotion + `m`) | m, LazyMotion, domAnimation, useScroll, useTransform, useReducedMotion | 38.6 kB | Not now |
| Motion 14.14 (`motion/react`, full) | motion, AnimatePresence, useScroll, useTransform, animate | 63.5 kB | No |
| GSAP 3.15 + ScrollTrigger | gsap, ScrollTrigger | 46.4 kB | No |
| Lenis 1.3 | default | 6.3 kB | No |
| visx 4.0 (shape + scale) | LinePath, AreaClosed, Bar, scaleLog, scaleLinear | 17.9 kB | No |
| lottie-web 5.13 (light player) | default | 48.9 kB | No |
| Rive (`@rive-app/react-canvas` 4.41) | useRive | 101.9 kB JS + 977 kB wasm | No |

**Picks (two, 10.6 kB together):**

1. **scrollama.** It enables the scroll-driven steps of the three showpieces: step enter and exit,
   offset control and progress, built on IntersectionObserver. It replaces what GSAP ScrollTrigger would
   do for this site, and a hand-written observer hook that would need the same edge cases (resize,
   steps taller than the viewport, scrolling backwards).
2. **@floating-ui/react-dom.** It positions the glossary popovers, the Source popovers and the chart
   tooltips so they flip and shift to stay on screen at 390 px. It replaces hand-placed tooltip
   positioning in the chart components, and it does not depend on browser support for CSS anchor
   positioning.

**Why not the others.**

- Motion: the transitions here are a few state changes per figure, all on `transform`, `opacity` and SVG
  attributes. The Web Animations API and the existing `useTween` cover them at 0 kB. Revisit only if the
  tree regrouping needs spring interruption that WAAPI cannot express.
- GSAP ScrollTrigger: its pinning duplicates CSS `position: sticky`, and its imperative timelines would
  sit beside React state instead of following it. scrollama does the part this site needs at a
  twentieth of the size.
- Lenis: it takes over native scrolling. That fights the sticky layout, keyboard and assistive
  scrolling, and adds motion nobody asked for.
- visx: the site already uses d3-scale and d3-shape directly with hand-written SVG; visx would add React
  wrappers around the same maths.
- Lottie and Rive: both play animations authored in another tool, so a figure could no longer be driven
  by exported data, and Rive adds about 1 MB of WebAssembly.

## 8. Order of work and checks

1. Fix the hydration mismatch (rounding in all path builders) and the token changes; these touch every
   page and are independent of the redesign.
2. Typography and grid: heading components, the scale, inline code, Figure and caption component with
   the Source popover.
3. Copy from CONTENT.md, chapter by chapter, with the new headline keys added to the export.
4. Showpieces with scrollama, one at a time: silent failure, tree, ten models.
5. Hero stream and its static frame; social image.
6. Deep-dive pages, redirects from `/sweep/` and `/engines/`.

Before calling it done: screenshots at 390, 768 and 1440 px in light and dark for every page; no
horizontal scroll at 390 px; no console errors or hydration warnings in `next dev`; reduced-motion
pass with the OS setting on; keyboard-only pass through every popover, step and control; contrast
spot checks of every text colour on every surface it sits on; and Impeccable's detector over the changed
files once the UI work is finished.
