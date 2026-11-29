"use client";

import { useId, useState } from "react";
import forest from "@/public/data/robustness_forest.json";
import { minus } from "@/lib/data";
import { designName, modelName } from "@/lib/names";

const VARIANTS = [
  { key: "DP_cal", label: "Calibrated design · DP_cal" },
  { key: "DP_TRN_cal", label: "Calibrated design, truncation · DP_TRN_cal" },
  { key: "DP_narrow_cal", label: "Calibrated narrow design · DP_narrow_cal" },
  { key: "DP_main_oracle", label: "Evaluation-sized design · DP_main_oracle" },
  { key: "wide40", label: "Wide control, 40 bits · wide40" },
  { key: "wrap14", label: "14-bit wrapping control · wrap14" },
  { key: "wrap_m", label: "Per-model wrapping control · wrap_m" },
];
const METRIC_LABEL: Record<string, string> = {
  rate: "Rate at float threshold",
  tt_matched: "TT efficiency at matched rate",
  aa_matched: "AA efficiency at matched rate",
  pd_a_tt: "TT, controller with fixed gain",
  pd_a_aa: "AA, controller with fixed gain",
  pd_b_tt: "TT, controller with scaled gain",
  pd_b_aa: "AA, controller with scaled gain",
};

const METRIC = Object.fromEntries(forest.metrics.map((m) => [m.key, m]));

/** /robustness: every model and metric for one variant, as stored in criterion.csv. */
export function CriterionTable() {
  const [variant, setVariant] = useState("DP_cal");
  const [model, setModel] = useState("all");
  const id = useId();
  const rows = forest.rows.filter((r) => r.variant === variant && (model === "all" || r.model === model));
  const passing = (forest.models_passing as Record<string, number>)[variant];
  const d = (v: number, unit: string) => minus(v.toFixed(unit === "kHz" ? 3 : 3));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="flex w-full max-w-full flex-col gap-1 text-[13px] text-text-2 sm:w-auto" htmlFor={`${id}-v`}>
          Design
          <select id={`${id}-v`} value={variant} onChange={(e) => setVariant(e.target.value)} className="h-11 w-full max-w-full rounded-xl border border-rule bg-bg px-2 text-[13px] text-text md:h-9">
            {VARIANTS.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-text-2" htmlFor={`${id}-m`}>
          Model
          <select id={`${id}-m`} value={model} onChange={(e) => setModel(e.target.value)} className="h-11 rounded-xl border border-rule bg-bg px-2 text-[13px] text-text transition-colors duration-150 hover:border-[var(--rule-strong)] md:h-9">
            <option value="all">All models</option>
            {forest.models.map((m) => (
              <option key={m} value={m}>
                {modelName(m)}
              </option>
            ))}
          </select>
        </label>
        <p className="pb-2 text-[14px] leading-5 text-text-2">
          Passes all seven measures in{" "}
          <span className="mono text-text">
            {passing} of {forest.models.length}
          </span>{" "}
          models.
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-rule">
        <table className="w-full border-collapse text-[13px] leading-5">
          <caption className="sr-only">
            {designName(variant)}: paired difference against float, 90 % confidence interval and calibration band for each model and measure
          </caption>
          <thead>
            <tr className="border-b border-rule text-text-2">
              <th scope="col" className="px-3 py-2 text-left font-normal">Model</th>
              <th scope="col" className="px-3 py-2 text-left font-normal">Measure [unit]</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">Shift vs float</th>
              <th scope="col" className="hidden px-3 py-2 text-right font-normal sm:table-cell">90 % interval</th>
              <th scope="col" className="hidden px-3 py-2 text-right font-normal sm:table-cell">Band (±)</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const u = METRIC[r.metric].unit;
              return (
                <tr key={`${r.model}-${r.metric}`} className="border-b border-rule last:border-b-0">
                  <td className="px-3 py-2 text-text-2 sm:whitespace-nowrap">
                    {modelName(r.model)} <span className="mono block text-[12px] text-muted sm:inline">{r.model}</span>
                  </td>
                  <td className="px-3 py-2">
                    {METRIC_LABEL[r.metric] ?? METRIC[r.metric].label} <span className="whitespace-nowrap text-muted">[{u}]</span>
                  </td>
                  <td className="mono px-3 py-2 text-right">{d(r.estimate, u)}</td>
                  <td className="mono hidden px-3 py-2 text-right text-text-2 sm:table-cell">
                    [{d(r.ci_lo, u)}, {d(r.ci_hi, u)}]
                  </td>
                  <td className="mono hidden px-3 py-2 text-right text-text-2 sm:table-cell">{d(r.sigma_cal, u)}</td>
                  <td className={`mono px-3 py-2 text-right ${r.pass ? "text-text-2" : "text-warn"}`}>{r.pass ? "pass" : "fails"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
