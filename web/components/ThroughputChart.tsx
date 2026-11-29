import { scaleLog } from "d3-scale";
import engines from "@/public/data/engines.json";
import { exp10, rounded } from "@/lib/svg";
import { ENGINE_NAMES } from "@/lib/names";

const DISPLAY_ENGINE = ENGINE_NAMES;

/** /engines: evaluations per second on a log scale, labelled with REPORT's display strings. */
function Bars({ w }: { w: number }) {
  const narrow = w < 480;
  const rows = engines.rows;
  const labelW = narrow ? 0 : 285;
  const rowH = narrow ? 54 : 42;
  const top = 8;
  const h = top + rows.length * rowH + 34;
  const max = Math.max(...rows.map((r) => r.evaluations_per_s));
  const x = rounded(scaleLog().domain([1e4, 10 ** Math.ceil(Math.log10(max))]).range([labelW, w - (narrow ? 8 : 16)]));
  const ticks = x.ticks().filter((t) => Math.abs(Math.log10(t) - exp10(t)) < 1e-9);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block overflow-visible">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={top} y2={top + rows.length * rowH} stroke="var(--rule)" />
          <text x={x(t)} y={top + rows.length * rowH + 16} textAnchor="middle" className="fill-muted font-mono text-[12px]">
            {`1e${exp10(t)}`}
          </text>
        </g>
      ))}
      <text x={w - 8} y={top + rows.length * rowH + 30} textAnchor="end" className="fill-muted font-mono text-[12px]">
        evaluations per second (log scale)
      </text>
      {rows.map((r, i) => {
        const emu = r.engine.startsWith("Integer emulation");
        const y = top + i * rowH;
        const barY = narrow ? y + 22 : y + 11;
        const bw = x(r.evaluations_per_s) - x.range()[0];
        const label = DISPLAY_ENGINE[r.engine] ?? r.engine;
        return (
          <g key={r.engine}>
            <text x={narrow ? 0 : labelW - 12} y={narrow ? y + 12 : y + 21} dy="0.32em" textAnchor={narrow ? "start" : "end"} className="fill-text-2 text-[12px]">
              {label}
            </text>
            <rect x={x.range()[0]} y={barY} width={bw} height={narrow ? 14 : 18} fill={emu ? "none" : "var(--float)"} stroke={emu ? "var(--fixed)" : "none"} strokeWidth={1.5} strokeDasharray={emu ? "4 2" : undefined} opacity={emu ? 1 : 0.55} />
            {/* On phones the value sits at the right end of the name line, so the longest bar cannot push it off the edge. */}
            <text x={narrow ? w - 8 : x.range()[0] + bw + 6} y={narrow ? y + 12 : barY + 9} dy="0.32em" textAnchor={narrow ? "end" : "start"} className="fill-text font-mono text-[12px]">
              {r.display}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ThroughputChart() {
  return (
    <div>
      <div className="md:hidden">
        <Bars w={340} />
      </div>
      <div className="hidden md:block">
        <Bars w={860} />
      </div>
      <div className="mono mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] leading-4 text-muted" aria-hidden>
        <span className="flex items-center gap-2">
          <span className="block h-3 w-6 bg-float/55" /> Python and ROOT C++ engine (hls4ml firmware)
        </span>
        <span className="flex items-center gap-2">
          <span className="block h-3 w-6 border-[1.5px] border-dashed border-fixed" /> integer emulation, not FPGA
        </span>
      </div>
      <div className="sr-only">
        <table>
        <caption>Evaluations per second by engine</caption>
        <thead>
          <tr>
            <th>engine</th>
            <th>evaluations per second</th>
          </tr>
        </thead>
        <tbody>
          {engines.rows.map((r) => (
            <tr key={r.engine}>
              <td>{r.engine}</td>
              <td>{r.display}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
