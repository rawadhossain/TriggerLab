"use client";

import { useState } from "react";
import exactness from "@/public/data/exactness.json";

const SHORT = [
  "Our Python loop vs upstream's saved results",
  "ROOT C++ engine vs Python replay",
  "CUDA and CPU integer emulation vs engine and Python",
  "hls4ml Vitis vs Vivado backend, network output",
  "HLS trigger_top C-simulation vs emulation and Python",
  "Tree vs sequential score stage",
  "RTL co-simulation vs C-simulation",
  "RTL co-simulation, DP_cal and DP_cal_boundacc",
];

/** Section 5: the exactness chain, one comparison per step. All steps stay visible as a list. */
export function ExactnessStepper() {
  const steps = exactness.steps;
  const [cur, setCur] = useState(0);
  const btn =
    "mono inline-flex h-9 items-center rounded-lg border border-rule bg-bg px-3 text-[13px] text-text transition-colors duration-150 hover:border-[var(--rule-strong)] disabled:opacity-40";
  return (
    <div>
      <ol className="relative">
        {steps.map((s, i) => {
          const active = i === cur;
          const note = "note" in s ? (s as { note?: string }).note : undefined;
          return (
            <li
              key={s.check}
              aria-current={active ? "step" : undefined}
              onClick={() => setCur(i)}
              className={`relative grid cursor-pointer grid-cols-[28px_1fr_auto] gap-x-3 rounded-lg px-2 py-3 transition-colors duration-200 md:grid-cols-[32px_1fr_220px_120px] md:gap-x-4 md:px-3 ${
                active ? "bg-[var(--band)]" : ""
              }`}
            >
              <span className={`mono pt-[2px] text-[12px] ${active ? "text-fixed" : "text-muted"}`}>{String(i + 1).padStart(2, "0")}</span>
              <span className="text-[15px] leading-6">
                {SHORT[i]}
                {active && <span className="block pt-1 text-[13px] leading-5 text-text-2">{s.check}</span>}
                {note && <span className="mono block pt-1 text-[12px] leading-4 text-muted">{note}</span>}
                <span className="mono mt-1 block text-[12px] leading-4 text-text-2 md:hidden">{s.events}</span>
              </span>
              <span className="mono hidden pt-[3px] text-[13px] leading-5 text-text-2 md:block">{s.events}</span>
              <span className="mono pt-[3px] text-right text-[13px] leading-5 text-text">
                {s.mismatches} <span className="text-muted">mismatches</span>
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
