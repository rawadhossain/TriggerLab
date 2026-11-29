"use client";

import { useState } from "react";

const STEPS = [
  {
    n: "01",
    title: "Particle collisions",
    short: "40 MHz crossings",
    detail: "Proton bunches cross every 25 ns (40 MHz). Most crossings produce ordinary background jets, while rare crossings may contain top-quark pairs (TT) or Higgs-to-pseudoscalar decays (AA).",
    highlight: "collisions",
  },
  {
    n: "02",
    title: "Event features",
    short: "25 compact inputs",
    detail: "Each event is summarised as 25 numbers: up to 8 jets described by (eta, phi, pT) plus NPV (the number of primary vertices, a feature related to pileup).",
    highlight: "features",
  },
  {
    n: "03",
    title: "Autoencoder",
    short: "25 → 2 → 25 network",
    detail: "A small neural network trained on background events compresses the 25 inputs down to 2 latent units and tries to reconstruct the original 25 numbers.",
    highlight: "ae",
  },
  {
    n: "04",
    title: "Anomaly score",
    short: "Reconstruction error",
    detail: "The sum of squared differences (SSE) between input and output—divided by 25 to give the mean squared error—measures how unusual the event looks.",
    highlight: "score",
  },
  {
    n: "05",
    title: "Threshold decision",
    short: "Upper tail (p99.75)",
    detail: "In software, events above the threshold (called a cut in particle physics) pass. Because the reference threshold sits at p99.75 of the background distribution, small rounding or overflow shifts decide which few events survive.",
    highlight: "decision",
  },
  {
    n: "06",
    title: "Adaptive control",
    short: "Software PD loop",
    detail: "Every 20,000 events, a software Proportional-Derivative (PD) controller adjusts the threshold to hold the background output rate steady as beam conditions vary.",
    highlight: "pd",
  },
] as const;

export function TriggerPipeline() {
  const [active, setActive] = useState(0);
  const cur = STEPS[active];

  return (
    <div className="my-6 rounded-xl border border-rule bg-surface p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="mono text-[12px] text-muted">Interactive event path (select a stage)</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActive((i) => Math.max(0, i - 1))}
            disabled={active === 0}
            className="mono inline-flex min-h-11 items-center rounded-lg border border-rule bg-bg px-3 text-[12px] text-text transition-colors hover:border-[var(--rule-strong)] disabled:opacity-40 md:min-h-8"
          >
            ← Prev
          </button>
          <button
            type="button"
            onClick={() => setActive((i) => Math.min(STEPS.length - 1, i + 1))}
            disabled={active === STEPS.length - 1}
            className="mono inline-flex min-h-11 items-center rounded-lg border border-rule bg-bg px-3 text-[12px] text-text transition-colors hover:border-[var(--rule-strong)] disabled:opacity-40 md:min-h-8"
          >
            Next →
          </button>
        </div>
      </div>

      {/* 6-step grid */}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {STEPS.map((s, i) => {
          const isAct = i === active;
          return (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-current={isAct ? "step" : undefined}
                className={`flex h-full w-full flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors duration-150 ${
                  isAct ? "border-fixed bg-[var(--band)]" : "border-rule bg-bg hover:border-[var(--rule-strong)]"
                }`}
              >
                <span className={`mono text-[11px] ${isAct ? "text-fixed" : "text-muted"}`}>{s.n}</span>
                <span className="text-[13.5px] leading-[19px] font-medium text-text">{s.title}</span>
                <span className="mono text-[11px] leading-4 text-text-2">{s.short}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Active stage explanation + mini AE bottleneck visual */}
      <div className="mt-4 grid gap-4 border-t border-rule pt-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
        <div>
          <p className="mono mb-1 text-[12px] text-fixed">
            Stage {cur.n} · {cur.title}
          </p>
          <p className="text-[15px] leading-[23px] text-text">{cur.detail}</p>
        </div>
        <div className="rounded-lg border border-rule bg-bg p-2.5" aria-hidden>
          <svg viewBox="0 0 260 88" width="100%" className="block">
            <text x="26" y="14" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
              25 in
            </text>
            <text x="114" y="14" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
              2 latent
            </text>
            <text x="202" y="14" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
              25 out
            </text>
            {[28, 40, 52, 64, 76].map((y) => (
              <circle
                key={`i-${y}`}
                cx="26"
                cy={y}
                r="3.2"
                fill={cur.highlight === "features" ? "var(--fixed)" : "var(--text-2)"}
                opacity={cur.highlight === "features" || cur.highlight === "ae" ? 1 : 0.45}
              />
            ))}
            {[44, 60].map((y) => (
              <circle
                key={`l-${y}`}
                cx="114"
                cy={y}
                r="4"
                fill={cur.highlight === "ae" ? "var(--fixed)" : "var(--text-2)"}
                opacity={cur.highlight === "ae" ? 1 : 0.45}
              />
            ))}
            {[28, 40, 52, 64, 76].map((y) => (
              <circle
                key={`o-${y}`}
                cx="202"
                cy={y}
                r="3.2"
                fill={cur.highlight === "score" || cur.highlight === "ae" ? "var(--fixed)" : "var(--text-2)"}
                opacity={cur.highlight === "score" || cur.highlight === "ae" ? 1 : 0.45}
              />
            ))}
            {[28, 40, 52, 64, 76].map((y1) =>
              [44, 60].map((y2) => (
                <line
                  key={`a-${y1}-${y2}`}
                  x1="29"
                  y1={y1}
                  x2="110"
                  y2={y2}
                  stroke={cur.highlight === "ae" ? "var(--fixed)" : "var(--rule-strong)"}
                  strokeWidth="0.9"
                  opacity={cur.highlight === "ae" ? 0.8 : 0.4}
                />
              )),
            )}
            {[44, 60].map((y1) =>
              [28, 40, 52, 64, 76].map((y2) => (
                <line
                  key={`b-${y1}-${y2}`}
                  x1="118"
                  y1={y1}
                  x2="199"
                  y2={y2}
                  stroke={cur.highlight === "ae" ? "var(--fixed)" : "var(--rule-strong)"}
                  strokeWidth="0.9"
                  opacity={cur.highlight === "ae" ? 0.8 : 0.4}
                />
              )),
            )}
            <rect
              x="220"
              y="36"
              width="34"
              height="32"
              rx="5"
              fill="var(--surface)"
              stroke={cur.highlight === "score" || cur.highlight === "decision" || cur.highlight === "pd" ? "var(--fixed)" : "var(--rule-strong)"}
              strokeWidth="1.2"
            />
            <text x="237" y="55" textAnchor="middle" className="fill-text font-mono text-[9.5px]">
              {cur.highlight === "pd" ? "PD" : cur.highlight === "decision" ? "≥thr" : "SSE"}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
