"use client";

// /sweep: decision flips at the float cut for the Phase 1B bit-width sweep (sweep.json).
import { useId, useState } from "react";
import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import sweep from "@/public/data/sweep.json";

type Metric = "bkg_flips" | "tt_flips" | "aa_flips";
type Config = (typeof sweep.configs)[number] & { wF?: number; aF?: number; rounding?: string };
const CONFIGS = sweep.configs as Config[];
const METRICS: { key: Metric; label: string }[] = [
  { key: "bkg_flips", label: "Background flips" },
  { key: "tt_flips", label: "TT flips" },
  { key: "aa_flips", label: "HToAATo4B flips" },
];
const WIDE = CONFIGS.find((c) => c.name === "wide");
if (!WIDE) throw new Error("sweep.json: no wide config");

const n = (v: number) => v.toLocaleString("en-US");

function Heatmap({ metric }: { metric: Metric }) {
  const cells = CONFIGS.filter((c) => c.axis === "C" && c.rounding === "TRN");
  const rnd = CONFIGS.find((c) => c.axis === "C" && c.rounding === "RND");
  const [selected, setSelected] = useState<string>(cells[0]?.name ?? "");
  const wFs = [...new Set(cells.map((c) => c.wF!))].sort((a, b) => a - b);
  const aFs = [...new Set(cells.map((c) => c.aF!))].sort((a, b) => a - b);
  const vals = cells.map((c) => c[metric]);
  const lo = Math.log(Math.min(...vals));
  const hi = Math.log(Math.max(...vals));
  // 8 % to 60 % of the accent over the surface keeps --text readable on every cell in both themes.
  const mix = (v: number) => 8 + 52 * ((Math.log(v) - lo) / (hi - lo || 1));
  const activeCell = cells.find((c) => c.name === selected) ?? cells[0];

  const cell = (c: Config | undefined) => {
    if (!c) throw new Error("sweep.json: missing axis C cell");
    const isAct = c.name === activeCell?.name;
    return (
      <td key={c.name} className="p-0">
        <button
          type="button"
          onClick={() => setSelected(c.name)}
          onMouseEnter={() => setSelected(c.name)}
          onFocus={() => setSelected(c.name)}
          aria-pressed={isAct}
          aria-label={`Weight ${c.wF} fractional bits, activation ${c.aF} fractional bits: ${n(c[metric])} ${METRICS.find((m) => m.key === metric)!.label}`}
          className={`mono flex h-14 w-full items-center justify-center border text-[13px] text-text transition-colors md:h-16 md:text-[14px] ${
            isAct ? "border-fixed ring-1 ring-fixed" : "border-surface"
          }`}
          style={{ background: `color-mix(in srgb, var(--fixed) ${mix(c[metric]).toFixed(1)}%, var(--surface))` }}
        >
          {n(c[metric])}
        </button>
      </td>
    );
  };
  return (
    <div>
      <table className="w-full table-fixed border-collapse" aria-label={`Joint weight and activation precision grid (Axis C): ${METRICS.find((m) => m.key === metric)!.label}, truncation`}>
        <thead>
          <tr>
            <th scope="col" className="w-[78px] pb-2 text-left text-[12px] font-normal text-muted md:w-[104px]">
              <span className="mono">wF \ aF</span>
            </th>
            {aFs.map((a) => (
              <th key={a} scope="col" className="mono pb-2 text-[12px] font-normal text-muted">
                {a} {a === 1 ? "bit" : "bits"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {wFs.map((w) => (
            <tr key={w}>
              <th scope="row" className="mono pr-2 text-left text-[12px] font-normal text-muted">
                {w} bits
              </th>
              {aFs.map((a) => cell(cells.find((c) => c.wF === w && c.aF === a)))}
            </tr>
          ))}
        </tbody>
      </table>
      {activeCell && (
        <div className="mt-4 rounded-lg border border-rule bg-bg px-4 py-3 text-[13px] leading-5 text-text-2" aria-live="polite">
          <span className="font-medium text-text">
            Weight precision {activeCell.wF} fractional bits × Activation precision {activeCell.aF} fractional bits
          </span>{" "}
          (<span className="mono text-[12px] text-muted">{activeCell.name}</span>):{" "}
          <span className="mono text-text">{n(activeCell[metric])}</span> decision flips (against{" "}
          <span className="mono text-text">{n(WIDE![metric])}</span> in the high-precision reference); background rate{" "}
          <span className="mono text-text">{activeCell.bkg_rate_khz_fixed.toFixed(2)} kHz</span>.
        </div>
      )}
      {rnd && (
        <p className="mt-3 text-[13px] leading-5 text-text-2">
          Switching from truncation (<span className="mono">AP_TRN</span>) to round-to-nearest (<span className="mono">AP_RND</span>) at{" "}
          <span className="mono">wF = {rnd.wF}</span>, <span className="mono">aF = {rnd.aF}</span> changes flips from{" "}
          <span className="mono text-text">{n(cells.find((c) => c.wF === rnd.wF && c.aF === rnd.aF)![metric])}</span> to{" "}
          <span className="mono text-text">{n(rnd[metric])}</span>.
        </p>
      )}
    </div>
  );
}

const AXES: { axis: string; title: string; xLabel: string }[] = [
  { axis: "A", title: "Axis A — Weight and bias precision (fractional bits)", xLabel: "weight fractional bits (wF)" },
  { axis: "B", title: "Axis B — Activation precision (fractional bits)", xLabel: "activation fractional bits (aF)" },
  { axis: "D", title: "Axis D — Score-stage precision (fractional bits)", xLabel: "score fractional bits (F)" },
  { axis: "D_cap", title: "Axis D_cap — Saturating SSE ceiling (integer bits)", xLabel: "SSE integer bits (cap = 2^bits)" },
];

function SmallChart({ axis, metric, w }: { axis: string; metric: Metric; w: number }) {
  const pts = CONFIGS.filter((c) => c.axis === axis).map((c) => ({ x: Number(c.x), y: c[metric] }));
  const ml = 44;
  const mr = 12;
  const top = 12;
  const ph = 120;
  const h = top + ph + 34;
  const x = scaleLinear().domain([Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))]).range([ml, w - mr]);
  const all = [...pts.map((p) => p.y), WIDE![metric]];
  const y = scaleLog().domain([Math.min(...all), Math.max(...all)]).nice().range([top + ph, top]);
  const d = line<{ x: number; y: number }>().x((p) => x(p.x)).y((p) => y(p.y))(pts) ?? "";
  const yTicks = y.ticks().filter((t) => Number.isInteger(Math.log10(t)));
  const wy = y(WIDE![metric]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block overflow-visible">
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={ml} x2={w - mr} y1={y(t)} y2={y(t)} stroke="var(--rule)" />
          <text x={ml - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted font-mono text-[10px]">
            {t >= 1000 ? `1e${Math.log10(t)}` : t}
          </text>
        </g>
      ))}
      <line x1={ml} x2={w - mr} y1={wy} y2={wy} stroke="var(--float)" strokeDasharray="4 3" />
      <text x={ml + 4} y={wy - 5} className="fill-text-2 font-mono text-[10px]">
        wide
      </text>
      <path d={d} fill="none" stroke="var(--fixed)" strokeWidth={1.75} strokeDasharray="5 3" />
      {pts.map((p) => (
        <rect key={p.x} x={x(p.x) - 3} y={y(p.y) - 3} width={6} height={6} fill="var(--fixed)" />
      ))}
      {pts.map((p) => (
        <text key={`t${p.x}`} x={x(p.x)} y={top + ph + 16} textAnchor="middle" className="fill-muted font-mono text-[10px]">
          {p.x}
        </text>
      ))}
      <text x={w - mr} y={top + ph + 30} textAnchor="end" className="fill-muted font-mono text-[10px]">
        {AXES.find((a) => a.axis === axis)!.xLabel}
      </text>
    </svg>
  );
}

export function SweepExplorer({ part }: { part: "heatmap" | "axes" }) {
  const [metric, setMetric] = useState<Metric>("bkg_flips");
  const id = useId();
  const selector = (
    <label className="mb-5 flex w-fit flex-col gap-1 text-[13px] text-text-2" htmlFor={`${id}-m`}>
      Metric
      <select id={`${id}-m`} value={metric} onChange={(e) => setMetric(e.target.value as Metric)} className="mono h-11 rounded-lg border border-rule bg-bg px-2 text-[13px] text-text md:h-9">
        {METRICS.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
  if (part === "heatmap") {
    return (
      <div>
        {selector}
        <Heatmap metric={metric} />
      </div>
    );
  }
  return (
    <div>
      {selector}
      <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
        {AXES.map((a) => (
          <div key={a.axis}>
            <p className="mb-2 text-[14px] leading-5 text-text">{a.title}</p>
            <SmallChart axis={a.axis} metric={metric} w={400} />
            <div className="sr-only">
              <table>
              <caption>
                {a.title}: {METRICS.find((m) => m.key === metric)!.label}
              </caption>
              <thead>
                <tr>
                  <th>config</th>
                  <th>bits</th>
                  <th>flips</th>
                </tr>
              </thead>
              <tbody>
                {CONFIGS.filter((c) => c.axis === a.axis).map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td>{c.x}</td>
                    <td>{c[metric]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
