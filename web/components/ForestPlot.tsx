"use client";

import { useEffect, useId, useState } from "react";
import { scaleLinear } from "d3-scale";
import forest from "@/public/data/robustness_forest.json";
import { minus } from "@/lib/data";
import { rounded } from "@/lib/svg";
import { modelName } from "@/lib/names";

type Row = (typeof forest.rows)[number];
const VARIANTS = [
  { key: "DP_cal", label: "Calibrated design", note: "the tested recipe" },
  { key: "wide40", label: "Wide control, 40 bits", note: "expected to pass" },
  { key: "wrap14", label: "14-bit wrapping control", note: "expected to fail" },
] as const;

const METRIC_LABEL: Record<string, string> = {
  rate: "Rate at the float threshold",
  tt_matched: "TT efficiency at matched rate",
  aa_matched: "AA efficiency at matched rate",
  pd_a_tt: "TT, controller with fixed gain",
  pd_a_aa: "AA, controller with fixed gain",
  pd_b_tt: "TT, controller with scaled gain",
  pd_b_aa: "AA, controller with scaled gain",
};

function rowsFor(variant: string, metric: string): Row[] {
  return forest.models.map((m) => {
    const r = forest.rows.find((x) => x.model === m && x.variant === variant && x.metric === metric);
    if (!r) throw new Error(`robustness_forest.json: no row ${m} ${variant} ${metric}`);
    return r;
  });
}

/** Symmetric x range per metric, fixed across variants so switching variant keeps the scale. */
function domainFor(metric: string): number {
  const rows = [...rowsFor("DP_cal", metric), ...rowsFor("wide40", metric)];
  const m = Math.max(...rows.flatMap((r) => [Math.abs(r.ci_lo), Math.abs(r.ci_hi), r.sigma_cal]));
  return m * 1.12;
}

function Cross({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g stroke={color} strokeWidth={2} strokeLinecap="round">
      <line x1={x - 4.5} y1={y - 4.5} x2={x + 4.5} y2={y + 4.5} />
      <line x1={x - 4.5} y1={y + 4.5} x2={x + 4.5} y2={y - 4.5} />
    </g>
  );
}

// Intervals and bands slide to their new values when the measure or design changes: each is drawn
// one unit wide at 0 and placed with a CSS transform, which (unlike SVG geometry) can transition.
const MOVE = { transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)" } as const;
const span = (x0: number, x1: number) => ({ ...MOVE, transform: `translateX(${x0}px) scaleX(${Math.max(0, x1 - x0)})` });

/** Showpiece steps: design, measure and the highlighted model for each scroll step. */
export const FOREST_STEPS: { variant: string; metric: string; model: string }[] = [
  { variant: "DP_cal", metric: "tt_matched", model: "ref" },
  { variant: "wide40", metric: "tt_matched", model: "ref" },
  { variant: "wrap14", metric: "tt_matched", model: "ref" },
  { variant: "DP_cal", metric: "tt_matched", model: "seed2" },
  { variant: "DP_cal", metric: "aa_matched", model: "seed3" },
];

function Chart({
  width,
  variant,
  metric,
  unit,
  activeModel,
  onSelectModel,
}: {
  width: number;
  variant: string;
  metric: string;
  unit: string;
  activeModel: string;
  onSelectModel: (m: string) => void;
}) {
  const narrow = width < 480;
  const labelW = narrow ? 64 : 80;
  const verdictW = narrow ? 40 : 48;
  const rowH = narrow ? 28 : 32;
  const top = 8;
  const rows = rowsFor(variant, metric);
  const d = domainFor(metric);
  const x = rounded(scaleLinear().domain([-d, d]).range([labelW, width - verdictW - 12]));
  const [lo, hi] = x.domain();
  const height = top + rows.length * rowH + 40;
  const clip = (v: number) => Math.min(hi, Math.max(lo, v));
  const ticks = x.ticks(narrow ? 4 : 6);
  const decimals = unit === "kHz" ? 2 : 3;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" aria-hidden className="block overflow-visible">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={top} y2={top + rows.length * rowH} stroke={t === 0 ? "var(--rule-strong)" : "var(--rule)"} />
          <text x={x(t)} y={top + rows.length * rowH + 18} textAnchor="middle" className="fill-muted font-mono text-[12px]">
            {minus(String(t))}
          </text>
        </g>
      ))}
      <text x={x(0)} y={top + rows.length * rowH + 36} textAnchor="middle" className="fill-muted font-mono text-[12px]">
        {`fixed point minus float [${unit}]`}
      </text>
      {rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const color = r.pass ? "var(--fixed)" : "var(--warn)";
        const outLo = r.ci_lo < lo;
        const outHi = r.ci_hi > hi;
        const estOut = r.estimate < lo || r.estimate > hi;
        const ex = x(clip(r.estimate));
        const isSel = r.model === activeModel;
        return (
          <g
            key={r.model}
            className="cursor-pointer"
            onMouseEnter={() => onSelectModel(r.model)}
            onClick={() => onSelectModel(r.model)}
          >
            {isSel && <rect x={0} y={cy - rowH / 2 + 1} width={width} height={rowH - 2} rx={4} fill="var(--bg)" opacity={0.75} />}
            <rect x={0} width={1} style={span(x(clip(-r.sigma_cal)), x(clip(r.sigma_cal)))} y={cy - 9} height={18} fill="var(--band)" />
            {/* Band edges carry the margin at full contrast; the fill alone is too faint against the surface. */}
            {[-r.sigma_cal, r.sigma_cal].filter((v) => v >= lo && v <= hi).map((v) => (
              <line key={v} x1={x(v)} x2={x(v)} y1={cy - 9} y2={cy + 9} stroke="var(--muted)" strokeWidth={1} />
            ))}
            <text x={4} y={cy} dy="0.32em" className={`text-[12px] ${isSel ? "fill-text font-medium" : "fill-text-2"}`}>
              {r.model === "ref" ? "Ref." : `Model ${r.model.slice(4)}`}
            </text>
            <line x1={0} x2={1} style={span(x(clip(r.ci_lo)), x(clip(r.ci_hi)))} y1={cy} y2={cy} stroke={color} strokeWidth={2} />
            {!outLo && <line x1={x(r.ci_lo)} x2={x(r.ci_lo)} y1={cy - 4} y2={cy + 4} stroke={color} strokeWidth={1.5} />}
            {!outHi && <line x1={x(r.ci_hi)} x2={x(r.ci_hi)} y1={cy - 4} y2={cy + 4} stroke={color} strokeWidth={1.5} />}
            {(outLo || outHi) && (
              <path
                d={outLo ? `M${x(lo) + 6},${cy - 5} L${x(lo)},${cy} L${x(lo) + 6},${cy + 5}` : `M${x(hi) - 6},${cy - 5} L${x(hi)},${cy} L${x(hi) - 6},${cy + 5}`}
                fill="none"
                stroke={color}
                strokeWidth={1.5}
              />
            )}
            <g style={{ ...MOVE, transform: `translateX(${ex}px)` }}>
              {r.pass ? <rect x={-4} y={cy - 4} width={8} height={8} fill={color} /> : <Cross x={0} y={cy} color={color} />}
            </g>
            {estOut && (
              <text
                x={r.estimate < lo ? x(lo) + 12 : x(hi) - 12}
                y={cy - 8}
                textAnchor={r.estimate < lo ? "start" : "end"}
                className="fill-text-2 font-mono text-[12px]"
              >
                {minus(r.estimate.toFixed(decimals))}
              </text>
            )}
            <text x={width - verdictW + 4} y={cy} dy="0.32em" textAnchor="start" className="font-mono text-[12px]" fill={r.pass ? "var(--text-2)" : "var(--warn)"}>
              {r.pass ? "pass" : "fails"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Section 9: per-model 90 % CI of the paired effect against that model's ±sigma_cal. */
export function ForestPlot({ step }: { step?: number }) {
  const s = step === undefined ? undefined : FOREST_STEPS[step];
  const [metric, setMetric] = useState(s?.metric ?? forest.metrics[1].key);
  const [variant, setVariant] = useState<string>(s?.variant ?? "DP_cal");
  const [activeModel, setActiveModel] = useState<string>(s?.model ?? "seed2");
  useEffect(() => {
    if (!s) return;
    setMetric(s.metric);
    setVariant(s.variant);
    setActiveModel(s.model);
  }, [s]);
  const id = useId();
  const m = forest.metrics.find((x) => x.key === metric)!;
  const v = VARIANTS.find((x) => x.key === variant)!;
  const passing = (forest.models_passing as Record<string, number>)[variant];
  const rows = rowsFor(variant, metric);
  const activeRow = rows.find((r) => r.model === activeModel) ?? rows[0];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <label className="flex flex-col gap-1 text-[13px] text-text-2" htmlFor={`${id}-metric`}>
          Measure
          <select
            id={`${id}-metric`}
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="mono h-11 rounded-xl border border-rule bg-bg px-2 text-[13px] text-text transition-colors duration-150 hover:border-[var(--rule-strong)] md:h-9"
          >
            {forest.metrics.map((x) => (
              <option key={x.key} value={x.key}>
                {METRIC_LABEL[x.key] ?? x.label} [{x.unit}]
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1">
          <span id={`${id}-variant-label`} className="text-[13px] text-text-2">
            Design
          </span>
          <div role="radiogroup" aria-labelledby={`${id}-variant-label`} className="flex flex-wrap items-center gap-1 rounded-xl border border-rule p-[3px]">
            {VARIANTS.map((x) => (
              <label
                key={x.key}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[6px] px-3 text-[13px] whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.98] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--fixed)] md:min-h-8 ${
                  variant === x.key ? "bg-[var(--band)] text-text" : "text-text-2 hover:text-text"
                }`}
              >
                <input type="radio" name={`${id}-variant`} value={x.key} checked={variant === x.key} onChange={() => setVariant(x.key)} className="sr-only" />
                {x.label}
              </label>
            ))}
          </div>
        </div>
      </div>
      <p className="mb-4 min-h-[44px] text-[14px] leading-[22px] text-text" aria-live="polite">
        <span className="mr-1.5 text-muted">Notice</span>
        {METRIC_LABEL[metric]}, {v.label.toLowerCase()} ({v.note}): {rows.filter((r) => r.pass).length} of {forest.models.length} models pass. Across all
        seven measures it passes in {passing} of {forest.models.length}.
      </p>
      <div className="md:hidden">
        <Chart width={340} variant={variant} metric={metric} unit={m.unit} activeModel={activeModel} onSelectModel={setActiveModel} />
      </div>
      <div className="hidden md:block">
        <Chart width={860} variant={variant} metric={metric} unit={m.unit} activeModel={activeModel} onSelectModel={setActiveModel} />
      </div>
      {activeRow && (
        <p className="mt-3 min-h-[58px] rounded-xl border border-rule bg-bg px-3 py-2 text-[13px] leading-5 text-text-2" aria-live="polite">
          <span className="font-medium text-text">{modelName(activeRow.model)}</span>
          <span className="mono ml-1 text-[12px] text-muted">{activeRow.model}</span>: paired shift{" "}
          <span className="mono text-text">{minus(activeRow.estimate.toFixed(3))} {m.unit}</span>, 90 % interval{" "}
          <span className="mono text-text">
            [{minus(activeRow.ci_lo.toFixed(3))}, {minus(activeRow.ci_hi.toFixed(3))}]
          </span>{" "}
          against a band of <span className="mono text-text">±{activeRow.sigma_cal.toFixed(3)} {m.unit}</span>, so it{" "}
          <span className={activeRow.pass ? "font-medium text-fixed" : "font-medium text-warn"}>{activeRow.pass ? "passes" : "fails"}</span>.
        </p>
      )}
      <div className="mono mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] leading-4 text-muted">
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-3 w-6 border-x border-muted bg-[var(--band)]" /> calibration band of that model
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-[2px] w-6 bg-text-2" /> 90 % confidence interval
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-2 w-2 bg-fixed" /> pass
        </span>
        <span className="flex items-center gap-2 text-warn">
          <span aria-hidden>✕</span> fails
        </span>
      </div>
      <div className="sr-only">
        <table>
        <caption>
          {v.label}, {m.label} [{m.unit}]: estimate, 90 % confidence interval and calibration band per model
        </caption>
        <thead>
          <tr>
            <th>model</th>
            <th>estimate</th>
            <th>CI low</th>
            <th>CI high</th>
            <th>calibration band</th>
            <th>verdict</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.model}>
              <td>{r.model}</td>
              <td>{r.estimate}</td>
              <td>{r.ci_lo}</td>
              <td>{r.ci_hi}</td>
              <td>{r.sigma_cal}</td>
              <td>{r.pass ? "pass" : "fails"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
