"use client";

import { useState } from "react";
import exactness from "@/public/data/exactness.json";

type StepMeta = {
  question: string;
  compared: string;
  why: string;
  scope: "full" | "vectors";
};

// Validation questions keyed by the exported check text (exactness.json).
const META: Record<string, StepMeta> = {
  "Python loop on upstream's score02 vs upstream's saved AD results": {
    question: "Does our trigger replay reproduce the reference study's published results?",
    compared: "Our Python replay loop on precomputed scores vs the upstream study's saved trigger outputs",
    why: "Confirms that our threshold-update and efficiency accounting match the published baseline before testing fixed-point models.",
    scope: "full",
  },
  "ROOT C++ engine vs Python Phase 2 (DP_main scores + per-chunk results)": {
    question: "Does the C++ streaming engine produce the same scores and chunk decisions as Python?",
    compared: "ROOT RDataFrame C++ engine vs Python adaptive replay (DP_main)",
    why: "Ensures that moving to a fast compiled C++ stream does not introduce numerical or boundary-condition drift.",
    scope: "full",
  },
  "CUDA and CPU integer emulation vs C++ engine / Python (DP_main, DP_main_TRN, SSE_wrap14)": {
    question: "Does integer emulation preserve the fixed-point arithmetic?",
    compared: "64-bit integer emulation (CPU and CUDA) vs C++ engine and Python (DP_main, DP_main_TRN, SSE_wrap14)",
    why: "Validates that our fast integer emulator matches ap_fixed rounding and overflow bit for bit.",
    scope: "full",
  },
  "hls4ml Vitis vs Vivado backend network output (DP_main)": {
    question: "Do the Vitis and Vivado HLS backends agree on the network output?",
    compared: "hls4ml Vitis backend vs Vivado backend neural-network outputs (DP_main)",
    why: "Checks that switching HLS backend targets does not alter any quantized layer calculation.",
    scope: "full",
  },
  "HLS trigger_top C-sim vs fixed.h emulation and Phase 1B Python (all points, incl. tree)": {
    question: "Does the synthesized HLS design produce the exact same scores as software?",
    compared: "HLS trigger_top C-simulation vs integer emulation and Python across all design points (including tree form)",
    why: "Confirms the combined network-and-score hardware description matches software scores on every single event.",
    scope: "full",
  },
  "Tree vs sequential trigger_top": {
    question: "Does the parallel adder-tree score stage match the sequential chain?",
    compared: "Tree-form score stage vs sequential 25-step score stage in HLS C-simulation",
    why: "Proves empirically (alongside the algebraic proof) that parallelizing the sum does not change a single output bit.",
    scope: "full",
  },
  "RTL co-simulation vs C-sim (DP_main, DP_main tree, DP_main_TRN, DP_narrow)": {
    question: "Does the generated RTL circuit match HLS C-simulation?",
    compared: "Verilog RTL co-simulation vs HLS C-simulation (DP_main, DP_main tree, DP_main_TRN, DP_narrow)",
    why: "Verifies cycle-accurate hardware behavior on top-score background, saturated-jet, and random test vectors.",
    scope: "vectors",
  },
  "RTL co-simulation vs C-sim (DP_cal, DP_cal_boundacc; reference model)": {
    question: "Does RTL co-simulation confirm the calibrated and bounded-accumulator designs?",
    compared: "Verilog RTL co-simulation vs HLS C-simulation for DP_cal and DP_cal_boundacc (reference model)",
    why: "Confirms that statically bounded wrapping accumulators match DP_cal cycle-for-cycle in generated RTL.",
    scope: "vectors",
  },
};

function metaOf(check: string): StepMeta {
  const m = META[check];
  if (!m) throw new Error(`ExactnessStepper: no metadata for "${check}"`);
  return m;
}

/** Section 5: verification pipeline phrased as validation questions. */
export function ExactnessStepper() {
  const steps = exactness.steps;
  const [cur, setCur] = useState(0);
  const btn =
    "mono inline-flex min-h-11 items-center rounded-lg border border-rule bg-bg px-3 text-[13px] text-text transition-colors duration-150 hover:border-[var(--rule-strong)] md:min-h-9 disabled:opacity-40";

  return (
    <div>
      <ol className="relative flex flex-col gap-2">
        {steps.map((s, i) => {
          const active = i === cur;
          const m = metaOf(s.check);
          const note = "note" in s ? (s as { note?: string }).note : undefined;
          return (
            <li
              key={s.check}
              aria-current={active ? "step" : undefined}
              onClick={() => setCur(i)}
              className={`relative grid cursor-pointer grid-cols-[28px_1fr_auto] gap-x-3 rounded-lg border px-3 py-3 transition-colors duration-200 md:grid-cols-[32px_1fr_190px_120px] md:gap-x-4 md:px-4 ${
                active ? "border-fixed/50 bg-[var(--band)]" : "border-transparent hover:border-rule"
              }`}
            >
              <span className={`mono pt-[2px] text-[12px] ${active ? "text-fixed" : "text-muted"}`}>{String(i + 1).padStart(2, "0")}</span>
              <div className="min-w-0">
                <p className="text-[15px] leading-6 font-medium text-text">{m.question}</p>
                {active && (
                  <div className="mt-1.5 flex flex-col gap-1 text-[13px] leading-5 text-text-2">
                    <span>
                      <strong className="font-medium text-text">Compared:</strong> {m.compared}
                    </span>
                    <span>
                      <strong className="font-medium text-text">Why it matters:</strong> {m.why}
                    </span>
                  </div>
                )}
                <span className="mono mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] leading-4 text-muted md:hidden">
                  <span>{s.events}</span>
                  <span>·</span>
                  <span>{m.scope === "full" ? "Full dataset" : "2,000 selected vectors"}</span>
                </span>
                {note && <span className="mono mt-1 block text-[11.5px] leading-4 text-muted">{note}</span>}
              </div>
              <div className="hidden flex-col pt-[2px] md:flex">
                <span className="mono text-[12.5px] leading-5 text-text-2">{s.events}</span>
                <span className="mono text-[11px] leading-4 text-muted">
                  {m.scope === "full" ? "Full-dataset check" : "Selected RTL vectors"}
                </span>
              </div>
              <span className="mono pt-[2px] text-right text-[13px] leading-5 text-ok">
                {s.mismatches} <span className="text-text-2">mismatches</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex items-center gap-2 px-2 md:px-3">
        <button type="button" className={btn} onClick={() => setCur((c) => Math.max(0, c - 1))} disabled={cur === 0}>
          ← Previous
        </button>
        <button type="button" className={btn} onClick={() => setCur((c) => Math.min(steps.length - 1, c + 1))} disabled={cur === steps.length - 1}>
          Next →
        </button>
        <span className="mono ml-2 text-[12px] text-muted" aria-live="polite">
          step {cur + 1} of {steps.length}
        </span>
      </div>
    </div>
  );
}
