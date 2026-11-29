"use client";

import { useEffect, useRef, useState } from "react";

/** Hero technical illustration: collision stream -> 25->2->25 autoencoder -> anomaly score -> threshold comparison. */
export function HeroPipeline() {
  const [reduced, setReduced] = useState(true);
  const [runKey, setRunKey] = useState(0);
  const pulseRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (runKey === 0 || reduced) return;
    pulseRef.current?.animate(
      [
        { transform: "translate(59px, 84px)", opacity: 0 },
        { transform: "translate(59px, 84px)", opacity: 1, offset: 0.08 },
        { transform: "translate(220px, 84px)", opacity: 1, offset: 0.45 },
        { transform: "translate(368px, 84px)", opacity: 1, offset: 0.72 },
        { transform: "translate(477px, 84px)", opacity: 1, offset: 0.92 },
        { transform: "translate(477px, 84px)", opacity: 0 },
      ],
      { duration: 1500, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
    );
  }, [runKey, reduced]);

  return (
    <div className="rounded-xl border border-rule bg-surface p-5 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <span className="mono text-[12px] text-muted">Level-1 anomaly-detection signal path</span>
        {!reduced ? (
          <button
            type="button"
            onClick={() => setRunKey((k) => k + 1)}
            className="mono inline-flex min-h-11 items-center rounded-md border border-rule bg-bg px-2.5 text-[11.5px] text-text transition-colors hover:border-[var(--rule-strong)] md:min-h-7"
          >
            Trace event
          </button>
        ) : (
          <span className="mono text-[11px] text-muted">Illustration</span>
        )}
      </div>
      <svg
        viewBox="0 0 520 190"
        width="100%"
        role="img"
        aria-label="Diagram: 40 MHz collision events enter a 25-2-25 autoencoder, producing a mean-squared-error anomaly score compared against an adaptive threshold"
        className="block overflow-visible"
      >
        {/* Step 1: Event stream */}
        <rect x="6" y="42" width="106" height="84" rx="8" fill="var(--bg)" stroke="var(--rule-strong)" />
        <text x="59" y="64" textAnchor="middle" className="fill-text text-[12px] font-medium">
          Jet events
        </text>
        <text x="59" y="81" textAnchor="middle" className="fill-text-2 font-mono text-[10.5px]">
          25 features
        </text>
        <text x="59" y="96" textAnchor="middle" className="fill-muted font-mono text-[10px]">
          8 jets + NPV
        </text>
        <text x="59" y="112" textAnchor="middle" className="fill-muted font-mono text-[10px]">
          40 MHz crossings
        </text>

        <line x1="112" y1="84" x2="144" y2="84" stroke="var(--rule-strong)" strokeWidth="1.5" />
        <polygon points="144,80 152,84 144,88" fill="var(--rule-strong)" />

        {/* Step 2: 25 -> 2 -> 25 Autoencoder */}
        <rect x="152" y="24" width="136" height="120" rx="8" fill="var(--bg)" stroke="var(--fixed)" strokeWidth="1.5" />
        <text x="220" y="44" textAnchor="middle" className="fill-fixed font-mono text-[11px]">
          Fixed-point AE
        </text>
        {[58, 72, 86, 100, 114].map((y) => (
          <circle key={`in-${y}`} cx="176" cy={y} r="3" fill="var(--text-2)" />
        ))}
        {[78, 94].map((y) => (
          <circle key={`lat-${y}`} cx="220" cy={y} r="3.5" fill="var(--fixed)" />
        ))}
        {[58, 72, 86, 100, 114].map((y) => (
          <circle key={`out-${y}`} cx="264" cy={y} r="3" fill="var(--text-2)" />
        ))}
        {[58, 72, 86, 100, 114].map((y1) =>
          [78, 94].map((y2) => (
            <line key={`e-${y1}-${y2}`} x1="179" y1={y1} x2="217" y2={y2} stroke="var(--rule-strong)" strokeWidth="0.9" />
          )),
        )}
        {[78, 94].map((y1) =>
          [58, 72, 86, 100, 114].map((y2) => (
            <line key={`d-${y1}-${y2}`} x1="223" y1={y1} x2="261" y2={y2} stroke="var(--rule-strong)" strokeWidth="0.9" />
          )),
        )}
        <text x="220" y="133" textAnchor="middle" className="fill-muted font-mono text-[10px]">
          25 → 2 → 25
        </text>

        <line x1="288" y1="84" x2="318" y2="84" stroke="var(--rule-strong)" strokeWidth="1.5" />
        <polygon points="318,80 326,84 318,88" fill="var(--rule-strong)" />

        {/* Step 3: Anomaly score */}
        <rect x="326" y="42" width="84" height="84" rx="8" fill="var(--bg)" stroke="var(--rule-strong)" />
        <text x="368" y="68" textAnchor="middle" className="fill-text text-[12px] font-medium">
          Score
        </text>
        <text x="368" y="86" textAnchor="middle" className="fill-text-2 font-mono text-[10.5px]">
          SSE / 25
        </text>
        <text x="368" y="103" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
          trigger_top
        </text>
        <text x="368" y="116" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
          outputs SSE
        </text>

        <line x1="410" y1="84" x2="432" y2="84" stroke="var(--rule-strong)" strokeWidth="1.5" />
        <polygon points="432,80 440,84 432,88" fill="var(--rule-strong)" />

        {/* Step 4: Threshold & PD */}
        <rect x="440" y="42" width="74" height="84" rx="8" fill="var(--bg)" stroke="var(--rule-strong)" strokeDasharray="4 3" />
        <text x="477" y="68" textAnchor="middle" className="fill-text text-[12px] font-medium">
          Select
        </text>
        <text x="477" y="86" textAnchor="middle" className="fill-text-2 font-mono text-[10px]">
          score ≥ thr
        </text>
        <text x="477" y="106" textAnchor="middle" className="fill-muted font-mono text-[9.5px]">
          software
        </text>

        {/* Feedback loop */}
        <path d="M 477 126 L 477 166 L 368 166 L 368 134" fill="none" stroke="var(--muted)" strokeWidth="1.2" strokeDasharray="3 3" />
        <text x="422" y="180" textAnchor="middle" className="fill-muted font-mono text-[10px]">
          Software PD controller updates threshold every 20,000 events
        </text>

        {/* Signal pulse */}
        <circle ref={pulseRef} r="5.5" fill="var(--fixed)" style={{ opacity: 0, transform: "translate(59px, 84px)" }} />
      </svg>
    </div>
  );
}
