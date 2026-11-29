import type { ReactNode } from "react";
import exactness from "@/public/data/exactness.json";
import { Num } from "./Num";

type Check = { id: string; question: string; answer: ReactNode; count: ReactNode; result: string };

const vectors = (
  <>
    <Num k="cosim_vectors" /> selected vectors per run: the <Num k="cosim_sel_top_bkg" /> highest-scoring background collisions, <Num k="cosim_sel_saturated" /> with
    saturated jets, <Num k="cosim_sel_random" /> random
  </>
);

const CHECKS: Check[] = [
  {
    id: "replay",
    question: "Do I reproduce the original study?",
    answer: (
      <>
        I re-ran its threshold-control loop on its saved scores, and all <Num k="replay_chunks" /> chunks match exactly.
      </>
    ),
    count: (
      <>
        <Num k="replay_chunks" /> chunks
      </>
    ),
    result: "0 mismatches, all saved result arrays identical",
  },
  {
    id: "cpp",
    question: "Does the C++ engine agree with Python?",
    answer: "The ROOT streaming engine gives the reference design's scores and every chunk's threshold, rate and efficiency exactly as Python does.",
    count: (
      <>
        3 x <Num k="stream_events" /> collisions
      </>
    ),
    result: "0 mismatches, identical scores",
  },
  {
    id: "emulation",
    question: "Does plain integer arithmetic reproduce the fixed-point types?",
    answer: "My integer emulation on CPU and GPU matches the C++ engine for the reference design and Python for the truncation and wrapping variants.",
    count: (
      <>
        3 x <Num k="stream_events" /> collisions per design
      </>
    ),
    result: "0 mismatches, identical scores",
  },
  {
    id: "backends",
    question: "Do the two HLS backends build the same network?",
    answer: "hls4ml's Vitis and Vivado backends give the same network output for the reference design.",
    count: (
      <>
        <Num k="n_events_all" /> collisions
      </>
    ),
    result: "0 mismatches, identical outputs",
  },
  {
    id: "csim",
    question: "Does the synthesisable trigger match software?",
    answer: "The HLS C-simulation of network and score matches the integer emulation and Python for every design, tree forms included.",
    count: (
      <>
        <Num k="n_events_all" /> collisions per design
      </>
    ),
    result: "0 mismatches, identical scores",
  },
  {
    id: "tree",
    question: "Does the tree form match the chain?",
    answer: "The tree form of the score accumulator gives the same score as the 25-step chain.",
    count: (
      <>
        <Num k="n_events_all" /> collisions per tree run
      </>
    ),
    result: "0 mismatches, identical scores",
  },
  {
    id: "rtl",
    question: "Does the generated circuit match the C-simulation?",
    answer: "RTL co-simulation of four designs (reference, reference with tree, reference with truncation, narrow-weight) matches the C-simulation.",
    count: vectors,
    result: "0 mismatches, identical scores",
  },
  {
    id: "rtl_cal",
    question: "Does the circuit match for the calibrated and bounded-accumulator designs?",
    answer: "RTL co-simulation of both, on the reference model, matches the C-simulation.",
    count: (
      <>
        <Num k="cosim_vectors" /> selected vectors per run, the same selection
      </>
    ),
    result: "0 mismatches, identical scores",
  },
];

// Every exported check must have copy here and must report zero mismatches.
for (const s of exactness.steps) {
  if (!CHECKS.some((c) => c.id === s.id)) throw new Error(`ExactnessList: no copy for exported check "${s.id}"`);
  if (s.mismatches !== 0) throw new Error(`ExactnessList: check "${s.id}" reports ${s.mismatches} mismatches`);
}
if (CHECKS.length !== exactness.steps.length) throw new Error("ExactnessList: copy and exported checks differ in number");

/** The eight comparisons as an open list: question, answer, what was compared, result. */
export function ExactnessList() {
  return (
    <ol className="flex flex-col">
      {CHECKS.map((c, i) => (
        <li key={c.id} className="grid gap-x-6 gap-y-1 border-t border-rule py-4 md:grid-cols-[32px_minmax(0,1fr)_minmax(0,260px)]">
          <span className="num mono text-[13px] leading-6 text-muted">{i + 1}</span>
          <div className="min-w-0">
            <p className="h4 text-text">{c.question}</p>
            <p className="text-[15px] leading-6 text-text-2">{c.answer}</p>
          </div>
          <div className="min-w-0 text-[14px] leading-[22px] md:text-right">
            <p className="text-text-2">{c.count}</p>
            <p className="font-medium text-text">{c.result}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
