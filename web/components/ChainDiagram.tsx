"use client";

import { useState, type ReactNode } from "react";
import exactness from "@/public/data/exactness.json";
import { Num } from "./Num";

type Link = { checks: string[]; count: ReactNode; question: string; answer: ReactNode };

// Node 0 is the original study's saved results: a reproduction check, drawn apart from the five implementations.
const NODES = ["Original study's results", "Python", "C++ engine", "Integer emulation", "HLS C-simulation", "RTL co-simulation"];

const LINKS: Link[] = [
  {
    checks: ["replay"],
    count: (
      <>
        <Num k="replay_chunks" /> chunks
      </>
    ),
    question: "Do I reproduce the original study?",
    answer: (
      <>
        I re-ran its threshold-control loop on its saved scores, and all <Num k="replay_chunks" /> chunks match exactly.
      </>
    ),
  },
  {
    checks: ["cpp"],
    count: (
      <>
        3 x <Num k="stream_events" />
      </>
    ),
    question: "Does the C++ engine agree with Python?",
    answer: "The ROOT streaming engine gives the reference design's scores and every chunk's threshold, rate and efficiency exactly as Python does.",
  },
  {
    checks: ["emulation"],
    count: (
      <>
        3 x <Num k="stream_events" /> per design
      </>
    ),
    question: "Does plain integer arithmetic reproduce the fixed-point types?",
    answer: "My integer emulation on CPU and GPU matches the C++ engine for the reference design and Python for the truncation and wrapping variants.",
  },
  {
    checks: ["backends", "csim", "tree"],
    count: (
      <>
        <Num k="n_events_all" /> per design
      </>
    ),
    question: "Does the synthesisable trigger match software?",
    answer:
      "The HLS C-simulation of network and score matches the integer emulation and Python for every design; both HLS backends build the same network, and the tree form matches the chain.",
  },
  {
    checks: ["rtl", "rtl_cal"],
    count: (
      <>
        <Num k="cosim_vectors" /> vectors per run
      </>
    ),
    question: "Does the generated circuit match the C-simulation?",
    answer: (
      <>
        RTL co-simulation of five designs, in six runs, matches the C-simulation on selected vectors: the <Num k="cosim_sel_top_bkg" /> highest-scoring background
        collisions, <Num k="cosim_sel_saturated" /> with saturated jets and <Num k="cosim_sel_random" /> random ones.
      </>
    ),
  },
];

// Every exported check is covered by exactly one link, and every check reports zero mismatches.
{
  const covered = LINKS.flatMap((l) => l.checks);
  for (const s of exactness.steps) {
    if (!covered.includes(s.id)) throw new Error(`ChainDiagram: exported check "${s.id}" has no link`);
    if (s.mismatches !== 0) throw new Error(`ChainDiagram: check "${s.id}" reports ${s.mismatches} mismatches`);
  }
  if (covered.length !== exactness.steps.length) throw new Error("ChainDiagram: links and exported checks differ");
}

function Badge() {
  return <span className="inline-flex items-center rounded-full border border-fixed/40 px-2 text-[12px] leading-5 whitespace-nowrap text-fixed">0 mismatches</span>;
}

/** The comparison chain: each link between two implementations, with its count and result. */
export function ChainDiagram() {
  const [sel, setSel] = useState(0);
  const l = LINKS[sel];
  return (
    <div>
      <ol className="mx-auto flex max-w-[540px] flex-col xl:max-w-none xl:flex-row xl:items-stretch">
        {NODES.map((n, i) => (
          <li key={n} className={`flex flex-col xl:min-w-0 xl:flex-row xl:items-center ${i < LINKS.length ? "xl:flex-1" : ""}`}>
            <span
              className={`flex min-h-11 items-center justify-center rounded-xl border px-3 py-2 text-center text-[14px] leading-5 xl:w-[94px] xl:shrink-0 ${
                i === 0 ? "border-dashed border-[var(--rule-strong)] text-text-2" : "border-rule bg-surface font-medium text-text"
              }`}
            >
              {i === 0 && <span className="sr-only">Reproduction check, not an implementation: </span>}
              {n}
            </span>
            {i < LINKS.length && (
              <button
                type="button"
                onClick={() => setSel(i)}
                onFocus={() => setSel(i)}
                aria-pressed={sel === i}
                aria-label={`${LINKS[i].question} ${n} against ${NODES[i + 1]}`}
                className={`group relative my-1 flex min-h-11 items-center gap-3 self-center rounded-xl px-3 py-2 text-left transition-[background-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] xl:mx-0.5 xl:my-0 xl:min-w-0 xl:flex-1 xl:flex-col xl:gap-1 xl:px-1 xl:text-center ${
                  sel === i ? "bg-[var(--band)] ring-1 ring-fixed/35" : "hover:bg-[var(--band)]/60"
                }`}
              >
                <span aria-hidden className={`block h-6 w-px transition-colors duration-150 xl:h-px xl:w-full ${sel === i ? "bg-fixed" : "bg-[var(--rule-strong)] group-hover:bg-fixed/60"}`} />
                <span className="flex flex-col gap-1 xl:max-w-full xl:items-center">
                  <span className="num text-[12px] leading-4 text-text-2 xl:max-w-full xl:whitespace-normal! xl:text-balance">{LINKS[i].count}</span>
                  <Badge />
                </span>
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-6 rounded-xl border border-rule p-4" aria-live="polite">
        <p className="h4 text-text">{l.question}</p>
        <p className="mt-1 text-[15px] leading-6 text-text-2">{l.answer}</p>
      </div>
    </div>
  );
}
