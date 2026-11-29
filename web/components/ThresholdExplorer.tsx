"use client";

// Section 2: a threshold slider over the real score distributions (score_hist.json). The slider
// moves over the exported survival-table edges only, so every readout is an exact count.
import { useEffect, useRef, useState } from "react";
import { scaleLog } from "d3-scale";
import hist from "@/public/data/score_hist.json";
import { h, minus } from "@/lib/data";
import { exp10, rounded } from "@/lib/svg";

type Sample = "bkg" | "tt" | "aa";
const EDGES = hist.edges;
const SURV = hist.survival as Record<Sample, number[]>;
const N = hist.n as Record<Sample, number>;
const ANCHOR = hist.anchor_index;

function readout(i: number) {
  return {
    rate: SURV.bkg[i] * hist.rate_khz_per_event,
    tt: (100 * SURV.tt[i]) / N.tt,
    aa: (100 * SURV.aa[i]) / N.aa,
  };
}

// The readout at the float cut must reproduce the headline numbers the copy cites.
{
  const r = readout(ANCHOR);
  const checks: [string, string, string][] = [
    ["float_rate_khz_float_cut", r.rate.toFixed(2), h("float_rate_khz_float_cut").display],
    ["slider_float_tt_pass_pct", r.tt.toFixed(2), h("slider_float_tt_pass_pct").display],
    ["slider_float_aa_pass_pct", r.aa.toFixed(2), h("slider_float_aa_pass_pct").display],
  ];
  for (const [k, got, want] of checks) {
    if (got !== want) throw new Error(`ThresholdExplorer: readout at the float cut gives ${got} for ${k}, headline says ${want}`);
  }
}

function cutLabel(i: number): string {
  return i === ANCHOR ? h("float_cut").display : String(EDGES[i]);
}

/** Tween a displayed number for 150 ms; jumps straight to the value under reduced motion. */
function useTween(target: number, reduced: boolean): number {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduced) {
      from.current = target;
      setV(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 150);
      const e = 1 - Math.pow(1 - k, 3);
      const val = a + (target - a) * e;
      from.current = val;
      setV(k < 1 ? val : target);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return v;
}

const SAMPLE_STYLE: Record<Sample, { label: string; stroke: string; dash?: string; fill?: string }> = {
  bkg: { label: "background", stroke: "var(--text-2)", fill: "var(--text-2)" },
  tt: { label: "TT", stroke: "var(--text)" },
  aa: { label: "AA", stroke: "var(--text)", dash: "5 3" },
};

function Histogram({ width, index }: { width: number; index: number }) {
  const narrow = width < 480;
  const ml = narrow ? 40 : 48;
  const mr = narrow ? 12 : 16;
  const top = 24;
  const ph = narrow ? 170 : 220;
  const height = top + ph + 40;
  const x = rounded(scaleLog().domain([1, 1e5]).range([ml, width - mr]));
  const frac = (k: Sample) => hist.hist[k as keyof typeof hist.hist].map((c) => c / N[k]);
  const allPos = (["bkg", "tt", "aa"] as Sample[]).flatMap((k) => frac(k)).filter((v) => v > 0);
  const y = rounded(scaleLog().domain([Math.min(...allPos), 1]).range([top + ph, top]).clamp(true));
  const bins = hist.hist_bins;

  // Step path per sample; empty bins break the line (log scale has no zero).
  const stepPath = (k: Sample) => {
    const f = frac(k);
    let d = "";
    let open = false;
    f.forEach((v, j) => {
      if (v <= 0) {
        open = false;
        return;
      }
      const x0 = x(bins[j]);
      const x1 = x(bins[j + 1]);
      const yy = y(v);
      d += open ? `L${x0},${yy}L${x1},${yy}` : `M${x0},${yy}L${x1},${yy}`;
      open = true;
    });
    return d;
  };
  const bkgArea = () => {
    const f = frac("bkg");
    let d = "";
    f.forEach((v, j) => {
      if (v <= 0) return;
      d += `M${x(bins[j])},${top + ph}V${y(v)}H${x(bins[j + 1])}V${top + ph}Z`;
    });
    return d;
  };

  const cx = x(EDGES[index]);
  const ticks = [1, 10, 100, 1000, 10000, 100000];
  const yTicks = [1e-6, 1e-4, 1e-2, 1].filter((t) => t >= y.domain()[0]);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" aria-hidden className="block overflow-visible">
      <text x={ml - (narrow ? 34 : 42)} y={top - 10} className="fill-muted font-mono text-[12px]">
        fraction of events per bin (log scale)
      </text>
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={ml} x2={width - mr} y1={y(t)} y2={y(t)} stroke="var(--rule)" />
          <text x={ml - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted font-mono text-[12px]">
            {t === 1 ? "1" : `1e${exp10(t)}`.replace("-", "−")}
          </text>
        </g>
      ))}
      <rect x={cx} y={top} width={Math.max(0, width - mr - cx)} height={ph} fill="var(--band)" opacity={0.7} />
      <path d={bkgArea()} fill="var(--text-2)" opacity={0.18} />
      {(["bkg", "tt", "aa"] as Sample[]).map((k) => (
        <path key={k} d={stepPath(k)} fill="none" stroke={SAMPLE_STYLE[k].stroke} strokeWidth={k === "bkg" ? 1.25 : 1.5} strokeDasharray={SAMPLE_STYLE[k].dash} />
      ))}
      <line x1={cx} x2={cx} y1={top - 4} y2={top + ph} stroke="var(--fixed)" strokeWidth={2} />
      <text x={cx + 6} y={top + 10} className="fill-fixed font-mono text-[12px]">
        threshold
      </text>
      {ticks.map((t) => (
        <text key={t} x={x(t)} y={top + ph + 18} textAnchor="middle" className="fill-muted font-mono text-[12px]">
          {t >= 1000 ? `1e${exp10(t)}` : t}
        </text>
      ))}
      <text x={width - mr} y={top + ph + 34} textAnchor="end" className="fill-muted font-mono text-[12px]">
        anomaly score (log scale)
      </text>
    </svg>
  );
}

export function ThresholdExplorer() {
  const [index, setIndex] = useState(ANCHOR);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
  }, []);
  const r = readout(index);
  const rate = useTween(r.rate, reduced);
  const tt = useTween(r.tt, reduced);
  const aa = useTween(r.aa, reduced);
  const atAnchor = index === ANCHOR;
  const valueText = `threshold ${cutLabel(index)}: background rate ${r.rate.toFixed(2)} kHz, TT ${r.tt.toFixed(2)} %, AA ${r.aa.toFixed(2)} %`;

  const stat = (label: string, value: string, unit: string) => (
    <div className="flex flex-col gap-1 border-t border-rule pt-3">
      <span className="text-[13px] leading-5 text-text-2">{label}</span>
      <span className="mono text-[24px] leading-8 text-text md:text-[28px]">
        {value}
        <span className="ml-1 text-[13px] text-muted">{unit}</span>
      </span>
    </div>
  );

  return (
    <div>
      <div className="md:hidden">
        <Histogram width={360} index={index} />
      </div>
      <div className="hidden md:block">
        <Histogram width={880} index={index} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px] leading-5 text-text-2" aria-hidden>
        <span className="flex items-center gap-2">
          <span className="block h-3 w-5 bg-text-2/20 outline outline-1 outline-text-2/60" /> background
        </span>
        <span className="flex items-center gap-2">
          <span className="block h-[1.5px] w-5 bg-text" /> TT
        </span>
        <span className="flex items-center gap-2">
          <span className="block h-0 w-5 border-t-[1.5px] border-dashed border-text" /> AA
        </span>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="flex min-w-[220px] flex-1 items-center gap-3">
          <span className="text-[13px] text-text-2">Threshold</span>
          <input
            type="range"
            min={0}
            max={EDGES.length - 1}
            step={1}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Home") {
                e.preventDefault();
                setIndex(ANCHOR);
              }
            }}
            aria-valuetext={valueText}
            aria-label="Anomaly-score threshold"
            className="h-11 w-full accent-[var(--fixed)] md:h-8"
          />
        </label>
        <span className="mono w-[88px] text-right text-[14px] text-text">{minus(cutLabel(index))}</span>
        <button
          type="button"
          onClick={() => setIndex(ANCHOR)}
          disabled={atAnchor}
          className="mono inline-flex min-h-11 items-center rounded-xl border border-rule bg-bg px-3 text-[13px] text-text transition-[border-color,background-color,transform] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:border-[var(--rule-strong)] enabled:hover:bg-[var(--band)]/40 enabled:active:translate-y-0 enabled:active:scale-[0.98] disabled:opacity-40 md:min-h-9"
        >
          Float threshold
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-live="polite" aria-atomic="true">
        <span className="sr-only">{valueText}</span>
        {stat("Background rate", rate.toFixed(2), "kHz")}
        {stat("TT pass", tt.toFixed(2), "%")}
        {stat("AA pass", aa.toFixed(2), "%")}
      </div>
      <p className="mt-4 text-[14px] leading-[22px] text-text" aria-live="polite">
        <span className="mr-1.5 text-muted">Notice</span>
        {atAnchor
          ? `At the float model's threshold, ${h("float_cut").display}, ${r.rate.toFixed(2)} kHz of background passes, with ${r.tt.toFixed(2)} % of TT and ${r.aa.toFixed(2)} % of AA.`
          : index < ANCHOR
            ? `A lower threshold lets in more signal, and more background with it: ${r.rate.toFixed(2)} kHz.`
            : `A higher threshold keeps the rate down to ${r.rate.toFixed(2)} kHz but drops signal: ${r.tt.toFixed(2)} % of TT.`}
      </p>

      <div className="sr-only">
        <table>
        <caption>Fraction of events per score bin, by sample</caption>
        <thead>
          <tr>
            <th>bin from</th>
            <th>bin to</th>
            <th>background</th>
            <th>TT</th>
            <th>HToAATo4B</th>
          </tr>
        </thead>
        <tbody>
          {hist.hist.bkg.map((_, j) => (
            <tr key={j}>
              <td>{hist.hist_bins[j]}</td>
              <td>{hist.hist_bins[j + 1]}</td>
              <td>{hist.hist.bkg[j]}</td>
              <td>{hist.hist.tt[j]}</td>
              <td>{hist.hist.aa[j]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
