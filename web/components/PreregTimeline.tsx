import forest from "@/public/data/robustness_forest.json";

/** Section 9: order of the pre-registered steps (docs/PROTOCOL_robustness_study.md, DECISIONS D27-D29). */
const STEPS = [
  { what: "Protocol fixed", detail: "hypothesis, models, metrics, criterion", ref: "D27" },
  { what: "Read-only checks", detail: "integer bits were sized on evaluation events", ref: "Step 1" },
  { what: "Amendment 1", detail: "tested recipe becomes DP_cal, sized on training data", ref: "before training" },
  { what: "Five more models trained", detail: "new PyTorch seed variants; none dropped", ref: "D27" },
  { what: "Amendments 2 and 3", detail: "start cut and resampling scheme", ref: "before resampling" },
  { what: "Resampling", detail: `B = ${forest.resamples} per model and metric`, ref: "D29" },
  { what: "Verdict", detail: "H1 not supported", ref: "D29", warn: true },
];

export function PreregTimeline() {
  return (
    <ol className="grid gap-0 md:grid-cols-7" aria-label="Order of the pre-registered Phase 7 steps">
      {STEPS.map((s, i) => (
        <li key={s.what} className="relative flex gap-3 pb-5 md:flex-col md:gap-2 md:pb-0 md:pr-3">
          <span aria-hidden className="relative flex flex-col items-center md:flex-row">
            <span className={`z-10 mt-[7px] block h-[9px] w-[9px] shrink-0 rounded-full md:mt-0 ${s.warn ? "bg-warn" : "border-[1.5px] border-text-2 bg-surface"}`} />
            {i < STEPS.length - 1 && <span className="absolute top-[16px] bottom-[-14px] w-px bg-[var(--rule-strong)] md:static md:ml-1 md:h-px md:w-full" />}
          </span>
          <span className="flex flex-col gap-1">
            <span className={`text-[14px] leading-5 ${s.warn ? "text-warn" : "text-text"}`}>{s.what}</span>
            <span className="text-[13px] leading-[18px] text-text-2">{s.detail}</span>
            <span className="mono text-[11px] leading-4 text-muted">{s.ref}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
