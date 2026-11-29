"use client";

import { useState } from "react";
import { scaleLinear } from "d3-scale";
import explore from "@/public/data/robustness_explore.json";
import { rounded } from "@/lib/svg";
import { modelName } from "@/lib/names";

/** /robustness: DP_cal-versus-float background Jaccard against the float-versus-float-resampled 5th-95th percentile range. */
function Chart({ w, active, onSelect }: { w: number; active: string; onSelect: (m: string) => void }) {
  const rows = explore.jaccard_dpcal;
  const labelW = 80;
  const rowH = 28;
  const top = 8;
  const h = top + rows.length * rowH + 36;
  const lo = Math.min(...rows.map((r) => Math.min(r.jff_bkg_p5, r.jaccard_bkg)));
  const x = rounded(scaleLinear().domain([lo, 1]).nice().range([labelW, w - 12]));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block overflow-visible">
      {x.ticks(5).map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={top} y2={top + rows.length * rowH} stroke="var(--rule)" />
          <text x={x(t)} y={top + rows.length * rowH + 16} textAnchor="middle" className="fill-muted font-mono text-[12px]">
            {t}
          </text>
        </g>
      ))}
      <text x={w - 12} y={top + rows.length * rowH + 32} textAnchor="end" className="fill-muted font-mono text-[12px]">
        Jaccard index, selected background events
      </text>
      {rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const isSel = r.model === active;
        return (
          <g key={r.model} className="cursor-pointer" onMouseEnter={() => onSelect(r.model)} onClick={() => onSelect(r.model)}>
            {isSel && <rect x={0} y={cy - rowH / 2 + 1} width={w} height={rowH - 2} rx={4} fill="var(--bg)" opacity={0.75} />}
            <text x={4} y={cy} dy="0.32em" className={`text-[12px] ${isSel ? "fill-text font-medium" : "fill-text-2"}`}>
              {r.model === "ref" ? "Reference" : modelName(r.model)}
            </text>
            <rect x={x(r.jff_bkg_p5)} y={cy - 7} width={x(r.jff_bkg_p95) - x(r.jff_bkg_p5)} height={14} fill="var(--band)" />
            <line x1={x(r.jff_bkg_p5)} x2={x(r.jff_bkg_p5)} y1={cy - 7} y2={cy + 7} stroke="var(--muted)" />
            <line x1={x(r.jff_bkg_p95)} x2={x(r.jff_bkg_p95)} y1={cy - 7} y2={cy + 7} stroke="var(--muted)" />
            <rect x={x(r.jaccard_bkg) - 4} y={cy - 4} width={8} height={8} fill="var(--fixed)" />
          </g>
        );
      })}
    </svg>
  );
}

export function JaccardChart() {
  const [active, setActive] = useState(explore.jaccard_dpcal[0]?.model ?? "ref");
  const cur = explore.jaccard_dpcal.find((r) => r.model === active) ?? explore.jaccard_dpcal[0];
  return (
    <div>
      <div className="md:hidden">
        <Chart w={340} active={active} onSelect={setActive} />
      </div>
      <div className="hidden md:block">
        <Chart w={760} active={active} onSelect={setActive} />
      </div>
      {cur && (
        <p className="mt-3 rounded-lg border border-rule bg-bg px-3 py-2 text-[13px] leading-5 text-text-2" aria-live="polite">
          <span className="font-medium text-text">{modelName(cur.model)}</span> <span className="mono text-[12px] text-muted">{cur.model}</span>: calibrated design vs float background
          Jaccard overlap <span className="mono text-text">{cur.jaccard_bkg.toFixed(4)}</span> (float-vs-resampled 5th to 95th percentile range{" "}
          <span className="mono text-text">
            {cur.jff_bkg_p5.toFixed(4)} to {cur.jff_bkg_p95.toFixed(4)}
          </span>
          ). <span className="text-muted">(Hover or tap any row to inspect.)</span>
        </p>
      )}
      <div className="mono mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] leading-4 text-muted" aria-hidden>
        <span className="flex items-center gap-2">
          <span className="block h-3 w-6 border-x border-muted bg-[var(--band)]" /> float vs float-resampled, 5th to 95th percentile
        </span>
        <span className="flex items-center gap-2">
          <span className="block h-2 w-2 bg-fixed" /> DP_cal vs float
        </span>
      </div>
      <div className="sr-only">
        <table>
          <caption>Background Jaccard index of DP_cal against float, and the float-versus-float-resampled range</caption>
          <thead>
            <tr>
              <th>model</th>
              <th>DP_cal vs float</th>
              <th>5th percentile</th>
              <th>95th percentile</th>
            </tr>
          </thead>
          <tbody>
            {explore.jaccard_dpcal.map((r) => (
              <tr key={r.model}>
                <td>{r.model}</td>
                <td>{r.jaccard_bkg}</td>
                <td>{r.jff_bkg_p5}</td>
                <td>{r.jff_bkg_p95}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
