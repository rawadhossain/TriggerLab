// Two stacked panels over the PD replay (replay.json): background rate and cumulative TT
// efficiency per chunk, float vs SSE_wrap14 (DP_main optional). Pure SVG, renders on the server.
import { line } from "d3-shape";
import { scaleLinear } from "d3-scale";
import replay from "@/public/data/replay.json";
import { h, minus } from "@/lib/data";
import { rounded } from "@/lib/svg";

type Key = "float" | "SSE_wrap14" | "DP_main";
type Series = (typeof replay.series)["float"];
const S = replay.series as Record<Key, Series>;
export const N_CHUNKS = S.float.rate_khz.length;

const STYLE: Record<Key, { stroke: string; width: number; dash?: string; label: string }> = {
  float: { stroke: "var(--float)", width: 1, label: "float" },
  DP_main: { stroke: "var(--fixed)", width: 2, dash: "5 3", label: "reference design" },
  SSE_wrap14: { stroke: "var(--warn)", width: 2.25, dash: "0.5 4", label: "wrapping" },
};

function Marker({ k, x, y }: { k: Key; x: number; y: number }) {
  const c = STYLE[k].stroke;
  if (k === "float") return <circle cx={x} cy={y} r={3.5} fill={c} />;
  if (k === "DP_main") return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} fill={c} />;
  return (
    <g stroke={c} strokeWidth={2} strokeLinecap="round">
      <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} />
      <line x1={x - 4} y1={y + 4} x2={x + 4} y2={y - 4} />
    </g>
  );
}

/** Spread label positions so no two are closer than gap, keeping their order. */
function dodge(ys: number[], gap: number): number[] {
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array(ys.length);
  let prev = -Infinity;
  for (const [y, i] of order) {
    const v = Math.max(y, prev + gap);
    out[i] = v;
    prev = v;
  }
  return out;
}

export function ReplayChart({
  width,
  count = N_CHUNKS,
  showDpMain = false,
  showWrap = true,
  showEff = true,
  compact = false,
  idPrefix,
}: {
  width: number;
  count?: number;
  showDpMain?: boolean;
  showWrap?: boolean;
  showEff?: boolean;
  compact?: boolean;
  idPrefix: string;
}) {
  const keys: Key[] = (["float", "DP_main", "SSE_wrap14"] as Key[]).filter((k) => k === "float" || (k === "DP_main" ? showDpMain : showWrap));
  // Axes come from all three series, so revealing a line never rescales the chart.
  const allKeys: Key[] = ["float", "DP_main", "SSE_wrap14"];
  const narrow = width < 480;
  const ml = narrow ? 36 : 44;
  const mr = narrow ? 92 : 132;
  const panelH = compact ? (narrow ? 96 : 104) : narrow ? 132 : 168;
  const top1 = 28;
  const gap = compact ? 44 : 52;
  const top2 = top1 + panelH + gap;
  const height = top2 + panelH + 36;
  const n = Math.max(1, Math.min(count, N_CHUNKS));

  const x = rounded(scaleLinear().domain([0, N_CHUNKS - 1]).range([ml, width - mr]));
  const allRates = allKeys.flatMap((k) => S[k].rate_khz);
  const allTT = allKeys.flatMap((k) => S[k].cum_tt);
  const yRate = rounded(
    scaleLinear()
      .domain([Math.min(...allRates), Math.max(...allRates)])
      .nice(4)
      .range([top1 + panelH, top1]),
  );
  const yTT = rounded(
    scaleLinear()
      .domain([Math.min(...allTT), Math.max(...allTT)])
      .nice(4)
      .range([top2 + panelH, top2]),
  );

  const path = (vals: number[], y: (v: number) => number) =>
    line<number>()
      .x((_, i) => x(i))
      .y((v) => y(v))(vals.slice(0, n)) ?? "";

  const xTicks = [1, 20, 40, 60].filter((t) => t <= N_CHUNKS);
  const last = n - 1;

  const panel = (yScale: typeof yRate, top: number, title: string, field: "rate_khz" | "cum_tt", visible = true) => {
    const ends = keys.map((k) => yScale(S[k][field][last]));
    const labelY = dodge(ends, 15);
    return (
      <g style={{ opacity: visible ? 1 : 0.12, transition: "opacity 320ms var(--ease-out)" }}>
        <text x={ml - (narrow ? 30 : 36)} y={top - 14} className="fill-muted font-mono text-[12px]">
          {title}
        </text>
        {yScale.ticks(4).map((t) => (
          <g key={t}>
            <line x1={ml} x2={width - mr + 8} y1={yScale(t)} y2={yScale(t)} stroke="var(--rule)" />
            <text x={ml - 8} y={yScale(t)} dy="0.32em" textAnchor="end" className="fill-muted font-mono text-[12px]">
              {t}
            </text>
          </g>
        ))}
        {keys.map((k) => (
          <path
            key={k}
            d={path(S[k][field], yScale)}
            fill="none"
            stroke={STYLE[k].stroke}
            strokeWidth={STYLE[k].width}
            strokeDasharray={STYLE[k].dash}
            strokeOpacity={k === "float" ? 0.8 : 1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {keys.map((k, i) => (
          <g key={k}>
            <Marker k={k} x={x(last)} y={ends[i]} />
            <text
              x={x(last) + 10}
              y={labelY[i]}
              dy="0.32em"
              className="font-mono text-[12px]"
              fill={k === "float" ? "var(--text-2)" : STYLE[k].stroke}
            >
              {narrow && k === "DP_main" ? "reference" : STYLE[k].label}
            </text>
          </g>
        ))}
      </g>
    );
  };

  const gapLabel = minus(`-${h("wrap14_pd_loss_tt_pp").display} pp`);
  const showGap = n === N_CHUNKS;
  const yF = yTT(S.float.cum_tt[last]);
  const yW = yTT(S.SSE_wrap14.cum_tt[last]);
  const bx = x(last) - 14;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="img"
      aria-labelledby={`${idPrefix}-title`}
      className="block overflow-visible"
    >
      <title id={`${idPrefix}-title`}>
        {`Background rate and cumulative TT efficiency over ${N_CHUNKS} chunks, float against SSE_wrap14 under the PD controller. The rate of both stays in the same range (mean ${
          h("float_pd_rate_mean_khz").display
        } and ${h("wrap14_pd_rate_mean_khz").display} kHz); cumulative TT ends ${h("wrap14_pd_loss_tt_pp").display} pp lower with SSE_wrap14.`}
      </title>
      {panel(yRate, top1, "background rate [kHz]", "rate_khz")}
      {panel(yTT, top2, "cumulative TT efficiency [%]", "cum_tt", showEff)}
      {showGap && showWrap && showEff && (
        <g>
          <line x1={bx} x2={bx} y1={yF + 6} y2={yW - 6} stroke="var(--text-2)" strokeWidth={1} />
          <line x1={bx - 4} x2={bx + 4} y1={yF + 6} y2={yF + 6} stroke="var(--text-2)" />
          <line x1={bx - 4} x2={bx + 4} y1={yW - 6} y2={yW - 6} stroke="var(--text-2)" />
          <text x={bx - 8} y={(yF + yW) / 2} dy="0.32em" textAnchor="end" className="fill-text font-mono text-[12px]">
            {gapLabel}
          </text>
        </g>
      )}
      {xTicks.map((t) => (
        <text key={t} x={x(t - 1)} y={top2 + panelH + 20} textAnchor="middle" className="fill-muted font-mono text-[12px]">
          {t}
        </text>
      ))}
      <text x={width - mr + 8} y={top2 + panelH + 20} textAnchor="end" className="fill-muted font-mono text-[12px]">
        chunk
      </text>
    </svg>
  );
}

/** Narrow and wide renderings; CSS shows the one that fits, so text stays legible on phones. */
export function ResponsiveReplay(props: { count?: number; showDpMain?: boolean; showWrap?: boolean; showEff?: boolean; compact?: boolean; idPrefix: string; wideWidth?: number }) {
  const { wideWidth = 880, idPrefix, ...rest } = props;
  return (
    <>
      <div className="md:hidden">
        <ReplayChart width={360} idPrefix={`${idPrefix}-n`} {...rest} />
      </div>
      <div className="hidden md:block">
        <ReplayChart width={wideWidth} idPrefix={`${idPrefix}-w`} {...rest} />
      </div>
    </>
  );
}

export { S as replaySeries };
