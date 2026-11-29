"use client";

// Section 3 illustrations, computed in the browser. Nothing here is a result: no headline data
// is read, and the only inputs from the repository are the preset type strings (types.json).
import { useEffect, useRef, useState } from "react";
import types from "@/public/data/types.json";
import { parseType } from "./TypeChip";

type Rounding = "AP_TRN" | "AP_RND";
type Overflow = "AP_WRAP" | "AP_SAT";
type Cfg = { width: number; intBits: number; signed: boolean; rounding: Rounding; overflow: Overflow };

const PRESETS: { key: string; label: string; type: string }[] = [
  { key: "dp_main", label: "Reference score accumulator", type: types.DP_main.score_stage.sse_t },
  { key: "wrap14", label: "14-bit wrapping accumulator", type: types.SSE_wrap14_sse_t },
];

function cfgOf(t: string): Cfg {
  const p = parseType(t);
  return { width: p.width, intBits: p.intBits, signed: p.signed, rounding: p.rounding as Rounding, overflow: p.overflow as Overflow };
}

/** Quantise v to the type: round to the grid, then saturate or wrap. Integer maths in BigInt. */
export function quantise(v: number, c: Cfg) {
  const frac = c.width - c.intBits;
  const scaled = v * 2 ** frac;
  const q = BigInt(Math.floor(c.rounding === "AP_RND" ? scaled + 0.5 : scaled));
  const W = BigInt(c.width);
  const lo = c.signed ? -(1n << (W - 1n)) : 0n;
  const hi = c.signed ? (1n << (W - 1n)) - 1n : (1n << W) - 1n;
  let out = q;
  let status: "in range" | "saturated" | "wrapped" = "in range";
  if (q < lo || q > hi) {
    if (c.overflow === "AP_SAT") {
      out = q < lo ? lo : hi;
      status = "saturated";
    } else {
      const m = 1n << W;
      out = (((q - lo) % m) + m) % m + lo;
      status = "wrapped";
    }
  }
  const bits = ((out % (1n << W)) + (1n << W)) % (1n << W);
  const bitStr = bits.toString(2).padStart(c.width, "0");
  const step = 2 ** -frac;
  return { value: Number(out) * step, status, bitStr, step, max: Number(hi) * step, min: Number(lo) * step };
}

function fmt(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  const s = Math.abs(x) >= 1e6 ? x.toExponential(4) : String(Number(x.toPrecision(10)));
  return s.replace(/^-/, "−");
}

const ctl = "mono h-11 rounded-xl border border-rule bg-bg px-2 text-[13px] text-text md:h-9";

export function BitExplorer() {
  const [preset, setPreset] = useState(PRESETS[0].key);
  const [c, setC] = useState<Cfg>(cfgOf(PRESETS[0].type));
  const [value, setValue] = useState(20000);
  const q = quantise(value, c);
  const set = (p: Partial<Cfg>) => {
    setPreset("custom");
    setC((old) => {
      const n = { ...old, ...p };
      n.intBits = Math.min(n.intBits, n.width);
      return n;
    });
  };
  const statusColor = q.status === "wrapped" ? "text-warn" : q.status === "saturated" ? "text-fixed" : "text-text-2";
  const typeName = `${c.signed ? "ap_fixed" : "ap_ufixed"}<${c.width},${c.intBits},${c.rounding},${c.overflow}>`;

  const label = "flex min-w-0 flex-col gap-1 text-[13px] leading-5 text-text-2";
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2 md:items-end">
        <label className={label}>
          <span className="whitespace-nowrap">Preset</span>
          <select
            className={ctl}
            value={preset}
            onChange={(e) => {
              const p = PRESETS.find((x) => x.key === e.target.value);
              setPreset(e.target.value);
              if (p) setC(cfgOf(p.type));
            }}
          >
            {PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
        </label>
        <label className={label}>
          <span className="whitespace-nowrap">Value to store</span>
          <input className={ctl} type="number" step="any" value={value} onChange={(e) => setValue(Math.max(-1e7, Math.min(1e7, Number(e.target.value) || 0)))} />
        </label>
      </div>

      <div className="grid grid-cols-2 items-end gap-4 md:grid-cols-4">
        <label className={label}>
          <span className="whitespace-nowrap">Total bits</span>
          <input className={ctl} type="number" min={2} max={32} value={c.width} onChange={(e) => set({ width: Math.max(2, Math.min(32, Number(e.target.value) || 2)) })} />
        </label>
        <label className={label}>
          <span className="whitespace-nowrap">Integer bits</span>
          <input className={ctl} type="number" min={0} max={c.width} value={c.intBits} onChange={(e) => set({ intBits: Math.max(0, Number(e.target.value) || 0) })} />
        </label>
        <label className={label}>
          <span className="whitespace-nowrap">Rounding</span>
          <select className={ctl} value={c.rounding} onChange={(e) => set({ rounding: e.target.value as Rounding })}>
            <option value="AP_RND">To nearest</option>
            <option value="AP_TRN">Truncate</option>
          </select>
        </label>
        <label className={label}>
          <span className="whitespace-nowrap">Overflow</span>
          <select className={ctl} value={c.overflow} onChange={(e) => set({ overflow: e.target.value as Overflow })}>
            <option value="AP_SAT">Saturate</option>
            <option value="AP_WRAP">Wrap</option>
          </select>
        </label>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-[13px] text-text-2">
        <input type="checkbox" checked={c.signed} onChange={(e) => set({ signed: e.target.checked })} className="h-5 w-5 accent-[var(--fixed)]" />
        Signed (ap_fixed); unchecked is unsigned (ap_ufixed)
      </label>

      <div className="rounded-xl border border-rule bg-bg p-4">
        <p className="mono mb-3 text-[12px] leading-4 break-all text-muted">{typeName}</p>
        <div className="mb-4 flex flex-wrap items-end gap-px" aria-label={`Stored bits: ${q.bitStr}`} role="img">
          {q.bitStr.split("").map((b, i) => (
            <span
              key={i}
              className={`mono flex h-[22px] w-4 items-center justify-center text-[12px] ${
                i < c.intBits ? "bg-[var(--band)] text-text" : "border border-text-2/50 text-text-2"
              } ${i === c.intBits ? "ml-1" : ""} ${i > 0 && (i < c.intBits ? c.intBits - i : i - c.intBits) % 4 === 0 && i !== c.intBits ? "ml-[3px]" : ""}`}
            >
              {b}
            </span>
          ))}
        </div>
        <div className="mb-3">
          <p className="text-[13px] leading-5 text-text-2">Stored value</p>
          <p className="num mono text-[22px] leading-8 text-text">{fmt(q.value)}</p>
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] leading-5 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-text-2">Outcome</dt>
            <dd className={`font-medium ${statusColor}`}>{q.status}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-text-2">Step</dt>
            <dd className="num mono text-text">{fmt(q.step)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-text-2">Range</dt>
            <dd className="num mono break-words text-text">
              {fmt(q.min)} to {fmt(q.max)}
            </dd>
          </div>
        </dl>
      </div>
      <p className="text-[14px] leading-[22px] text-text" aria-live="polite">
        <span className="mr-1.5 text-muted">Notice</span>
        {notice(value, q, c.rounding)}
      </p>
    </div>
  );
}

function notice(v: number, q: ReturnType<typeof quantise>, rounding: Rounding): string {
  const side = v > q.max ? "above the largest value" : "below the smallest value";
  if (q.status === "saturated") return `${fmt(v)} is ${side}, so it is stored as ${fmt(q.value)}.`;
  if (q.status === "wrapped") return `${fmt(v)} is ${side}, so the high bits are dropped and it is stored as ${fmt(q.value)}.`;
  return rounding === "AP_RND"
    ? `${fmt(v)} is stored as ${fmt(q.value)}, the nearest step of ${fmt(q.step)}.`
    : `${fmt(v)} is stored as ${fmt(q.value)}, the step of ${fmt(q.step)} at or below it.`;
}

const START = 0.6;
const END = 1.4;

/** One rendering at a given width; a new runKey replays the animation. */
function NumberLineCanvas({ W, runKey }: { W: number; runKey: number }) {
  const narrow = W < 480;
  const satRef = useRef<SVGGElement>(null);
  const wrapRef = useRef<SVGGElement>(null);
  const trueRef = useRef<SVGGElement>(null);
  const x0 = 16;
  const x1 = x0 + (W - 40 - x0) / END; // max of the range; END x max still fits
  const xs = (f: number) => x0 + (x1 - x0) * f; // f = value / max
  const cross = (1 - START) / (END - START); // fraction of the run where the value reaches max
  const fs = narrow ? 11 : 12;

  useEffect(() => {
    if (runKey === 0) return;
    const opts: KeyframeAnimationOptions = { duration: 1200, easing: "linear", fill: "forwards" };
    const t = (f: number) => `translate(${xs(f)}px, 0px)`;
    trueRef.current?.animate([{ transform: t(START) }, { transform: t(END) }], opts);
    satRef.current?.animate([{ transform: t(START) }, { transform: t(1), offset: cross }, { transform: t(1) }], opts);
    wrapRef.current?.animate(
      [{ transform: t(START) }, { transform: t(1), offset: cross }, { transform: t(0), offset: cross + 0.0001 }, { transform: t(END - 1) }],
      opts,
    );
    // xs and cross depend on W only; replays are triggered by runKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const row = (y: number, label: string, ref: React.RefObject<SVGGElement | null>, endF: number, color: string, marker: "square" | "cross") => (
    <g>
      <text x={x0} y={y - 16} className="fill-text-2 font-mono" style={{ fontSize: fs }}>
        {label}
      </text>
      <line x1={x0} x2={x1} y1={y} y2={y} stroke="var(--text-2)" strokeWidth={1.5} />
      <line x1={x0} x2={x0} y1={y - 5} y2={y + 5} stroke="var(--text-2)" />
      <line x1={x1} x2={x1} y1={y - 5} y2={y + 5} stroke="var(--text-2)" />
      <line x1={x1} x2={W - 8} y1={y} y2={y} stroke="var(--text-2)" strokeDasharray="2 4" />
      <text x={x0} y={y + 20} className="fill-muted font-mono" style={{ fontSize: fs - 1 }}>
        0
      </text>
      <text x={x1} y={y + 20} textAnchor="middle" className="fill-muted font-mono" style={{ fontSize: fs - 1 }}>
        max
      </text>
      <g ref={ref} style={{ transform: `translate(${xs(endF)}px, 0px)` }}>
        {marker === "square" ? (
          <rect x={-5} y={y - 5} width={10} height={10} fill={color} />
        ) : (
          <g stroke={color} strokeWidth={2.25} strokeLinecap="round">
            <line x1={-5} y1={y - 5} x2={5} y2={y + 5} />
            <line x1={-5} y1={y + 5} x2={5} y2={y - 5} />
          </g>
        )}
      </g>
    </g>
  );

  return (
    <svg viewBox={`0 0 ${W} 190`} width="100%" aria-hidden className="block overflow-visible">
      <text x={xs(END)} y={14} textAnchor="end" className="fill-text-2 font-mono" style={{ fontSize: fs - 1 }}>
        true value
      </text>
      <g ref={trueRef} style={{ transform: `translate(${xs(END)}px, 0px)` }}>
        <circle cx={0} cy={28} r={4.5} fill="none" stroke="var(--text-2)" strokeWidth={1.5} />
        <line x1={0} x2={0} y1={34} y2={168} stroke="var(--text-2)" strokeDasharray="2 3" opacity={0.5} />
      </g>
      {row(84, "AP_SAT (saturation): clamps at max", satRef, 1, "var(--fixed)", "square")}
      {row(156, "AP_WRAP (wrapping): discards high bits", wrapRef, END - 1, "var(--warn)", "cross")}
    </svg>
  );
}

/**
 * A value rising past the top of an unsigned range: saturation clamps it, wrapping sends it back
 * near zero. 1.2 s, once, on button press. The static view (also the reduced-motion view) shows
 * the end state.
 */
export function NumberLine() {
  const [reduced, setReduced] = useState(true);
  const [runKey, setRunKey] = useState(0);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <div>
      <div role="img" aria-label="Illustration: a value rising to 1.4 times the maximum of an unsigned type. Saturation clamps it at the maximum; wrapping keeps the low bits, so it reappears at 0.4 times the maximum.">
        <div className="md:hidden">
          <NumberLineCanvas W={340} runKey={runKey} />
        </div>
        <div className="hidden md:block">
          <NumberLineCanvas W={760} runKey={runKey} />
        </div>
      </div>
      {!reduced && (
        <button
          type="button"
          onClick={() => setRunKey((k) => k + 1)}
          className="mono mt-3 inline-flex min-h-11 items-center rounded-xl border border-rule bg-bg px-3 text-[13px] text-text transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[var(--rule-strong)] hover:bg-[var(--band)]/40 active:translate-y-0 active:scale-[0.98] md:min-h-9"
        >
          Play the overflow
        </button>
      )}
    </div>
  );
}
