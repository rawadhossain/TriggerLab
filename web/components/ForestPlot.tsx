"use client";

import { useId, useState } from "react";
import { scaleLinear } from "d3-scale";
import forest from "@/public/data/phase7_forest.json";
import { minus } from "@/lib/data";

type Row = (typeof forest.rows)[number];
const VARIANTS = [
  { key: "DP_cal", label: "DP_cal", note: "tested recipe" },
  { key: "wide40", label: "wide40", note: "null control, expected to pass" },
  { key: "wrap14", label: "wrap14", note: "negative control, expected to fail" },
] as const;

function rowsFor(variant: string, metric: string): Row[] {
  return forest.models.map((m) => {
    const r = forest.rows.find((x) => x.model === m && x.variant === variant && x.metric === metric);
    if (!r) throw new Error(`phase7_forest.json: no row ${m} ${variant} ${metric}`);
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

function Chart({ width, variant, metric, unit }: { width: number; variant: string; metric: string; unit: string }) {
  const narrow = width < 480;
  const labelW = narrow ? 50 : 72;
  const verdictW = narrow ? 44 : 72;
  const rowH = narrow ? 28 : 32;
  const top = 8;
  const rows = rowsFor(variant, metric);
  const d = domainFor(metric);
  const x = scaleLinear().domain([-d, d]).range([labelW, width - verdictW - 8]).nice();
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
          <text x={x(t)} y={top + rows.length * rowH + 18} textAnchor="middle" className="fill-muted font-mono text-[11px]">
            {minus(String(t))}
          </text>
        </g>
      ))}
      <text x={x(0)} y={top + rows.length * rowH + 36} textAnchor="middle" className="fill-muted font-mono text-[11px]">
        {`${variant} − float [${unit}]`}
      </text>
      {rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const color = r.pass ? "var(--fixed)" : "var(--warn)";
        const outLo = r.ci_lo < lo;
        const outHi = r.ci_hi > hi;
        const estOut = r.estimate < lo || r.estimate > hi;
        const ex = x(clip(r.estimate));
        return (
          <g key={r.model}>
            <rect x={x(clip(-r.sigma_cal))} y={cy - 9} width={x(clip(r.sigma_cal)) - x(clip(-r.sigma_cal))} height={18} fill="var(--band)" rx={2} />
            <text x={0} y={cy} dy="0.32em" className="fill-text-2 font-mono text-[12px]">
              {r.model}
            </text>
            <line x1={x(clip(r.ci_lo))} x2={x(clip(r.ci_hi))} y1={cy} y2={cy} stroke={color} strokeWidth={2} />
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
            {r.pass ? <rect x={ex - 4} y={cy - 4} width={8} height={8} fill={color} /> : <Cross x={ex} y={cy} color={color} />}
            {estOut && (
              <text
                x={r.estimate < lo ? x(lo) + 12 : x(hi) - 12}
                y={cy - 8}
                textAnchor={r.estimate < lo ? "start" : "end"}
                className="fill-text-2 font-mono text-[10px]"
              >
                {minus(r.estimate.toFixed(decimals))}
              </text>
            )}
            <text x={width} y={cy} dy="0.32em" textAnchor="end" className="font-mono text-[12px]" fill={r.pass ? "var(--text-2)" : "var(--warn)"}>
              {r.pass ? "pass" : "fails"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Section 9: per-model 90 % CI of the paired effect against that model's ±sigma_cal. */
export function ForestPlot() {
  const [metric, setMetric] = useState(forest.metrics[1].key);
  const [variant, setVariant] = useState<string>("DP_cal");
  const id = useId();
  const m = forest.metrics.find((x) => x.key === metric)!;
  const v = VARIANTS.find((x) => x.key === variant)!;
  const passing = (forest.models_passing as Record<string, number>)[variant];
  const rows = rowsFor(variant, metric);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <label className="flex flex-col gap-1 text-[13px] text-text-2" htmlFor={`${id}-metric`}>
          Metric
          <select
            id={`${id}-metric`}
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="mono h-9 rounded-lg border border-rule bg-bg px-2 text-[13px] text-text"
          >
            {forest.metrics.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label} [{x.unit}]
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1">
          <span id={`${id}-variant-label`} className="text-[13px] text-text-2">
            Variant
          </span>
          <div role="radiogroup" aria-labelledby={`${id}-variant-label`} className="flex h-9 items-center rounded-lg border border-rule p-[3px]">
            {VARIANTS.map((x) => (
              <label
                key={x.key}
                className={`mono cursor-pointer rounded-[6px] px-3 py-[4px] text-[13px] transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--fixed)] ${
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
      <p className="mb-4 text-[14px] leading-5 text-text-2">
        <span className="mono text-text">{v.label}</span> ({v.note}): passes all seven metrics in{" "}
        <span className="mono text-text">
          {passing} of {forest.models.length}
        </span>{" "}
        models.
      </p>
      <div className="md:hidden">
        <Chart width={340} variant={variant} metric={metric} unit={m.unit} />
      </div>
      <div className="hidden md:block">
        <Chart width={860} variant={variant} metric={metric} unit={m.unit} />
      </div>
      <div className="mono mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] leading-4 text-muted">
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-3 w-6 rounded-[2px] bg-[var(--band)]" /> ±sigma_cal of that model
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-[2px] w-6 bg-text-2" /> 90 % CI
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="block h-2 w-2 bg-fixed" /> pass
        </span>
        <span className="flex items-center gap-2 text-warn">
          <span aria-hidden>✕</span> fails
        </span>
      </div>
      <table className="sr-only">
        <caption>
          {v.label}, {m.label} [{m.unit}]: estimate, 90 % CI and sigma_cal per model
        </caption>
        <thead>
          <tr>
            <th>model</th>
            <th>estimate</th>
            <th>CI low</th>
            <th>CI high</th>
            <th>sigma_cal</th>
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
  );
}
