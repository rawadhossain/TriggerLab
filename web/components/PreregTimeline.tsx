import forest from "@/public/data/robustness_forest.json";

/** Order of the pre-registered steps of the robustness study (docs/PROTOCOL_robustness_study.md). */
const STEPS = [
  { what: "Protocol fixed", detail: "hypothesis, models, measures, pass rule", ref: "before training" },
  { what: "Read-only checks", detail: "found the earlier integer bits were sized on evaluation collisions", ref: "before training" },
  { what: "Amendment 1", detail: "the tested recipe becomes the calibrated design, sized on training data", ref: "before training" },
  { what: "Five more models trained", detail: "new random seeds; none dropped", ref: "training" },
  { what: "Amendments 2 and 3", detail: "start cut and resampling scheme", ref: "before resampling" },
  { what: "Resampling", detail: `${forest.resamples} resamples per model and measure`, ref: "after training" },
  { what: "Verdict", detail: "the hypothesis is not supported", ref: "after resampling", warn: true },
];

export function PreregTimeline() {
  return (
    <ol className="grid gap-0 md:grid-cols-7" aria-label="Order of the pre-registered steps">
      {STEPS.map((s, i) => (
        <li key={s.what} className="relative flex gap-3 pb-5 md:flex-col md:gap-2 md:pb-0 md:pr-3">
          <span aria-hidden className="relative flex flex-col items-center md:flex-row">
            <span className={`z-10 mt-[7px] block h-[9px] w-[9px] shrink-0 rounded-full md:mt-0 ${s.warn ? "bg-warn" : "border-[1.5px] border-text-2 bg-surface"}`} />
            {i < STEPS.length - 1 && <span className="absolute top-[16px] bottom-[-14px] w-px bg-[var(--rule-strong)] md:static md:ml-1 md:h-px md:w-full" />}
          </span>
          <span className="flex flex-col gap-1">
            <span className={`text-[14px] leading-5 ${s.warn ? "text-warn" : "text-text"}`}>{s.what}</span>
            <span className="text-[13px] leading-[18px] text-text-2">{s.detail}</span>
            <span className="text-[12px] leading-4 text-muted">{s.ref}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
