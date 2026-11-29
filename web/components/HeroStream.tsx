"use client";

// Hero illustration (REDESIGN 3). Real float scores from hero_sample.json drift through the network
// to their height on a log score axis; only those above the threshold keep moving to "kept". The
// server renders a static frame from the same seeded sample, so the first paint never changes.
import { useEffect, useRef, useState } from "react";
import { scaleLog } from "d3-scale";
import hero from "@/public/data/hero_sample.json";
import { h } from "@/lib/data";
import { px, rounded } from "@/lib/svg";

const W = 560;
const H = 420;
const NET = [96, 140, 184] as const; // x of the three network columns (25, 2, 25 units)
const AX0 = 232; // start of the score region
const AX1 = 540; // end, where kept collisions leave
const DROP_X = 330; // dropped collisions fade out by here
const CROSS_MS = 2400; // one dot's trip across the frame

type Dot = (typeof hero.dots)[number];
const y = rounded(scaleLog().domain([3, 2e5]).range([H - 28, 36]).clamp(true));
const CUT = hero.float_cut;
const CEIL = hero.wrap_ceiling;
const SSE_MOD = CEIL * 25; // the accumulator wraps at 2^14 in SSE units

/** Approximate wrapped score: the SSE modulo 2^14, back to score units. */
function wrapped(s: number) {
  return s >= CEIL ? ((s * 25) % SSE_MOD) / 25 : s;
}

function laneX(i: number) {
  // spread the frozen frame across the score region without overlap patterns
  return px(AX0 + 8 + ((i * 0.6180339887) % 1) * (AX1 - AX0 - 16));
}
function entryY(i: number) {
  return px(48 + ((i * 0.7548776662) % 1) * (H - 96));
}

function colors() {
  const s = getComputedStyle(document.documentElement);
  const v = (n: string) => s.getPropertyValue(n).trim();
  return { bkg: v("--text-2"), sig: v("--fixed"), warn: v("--warn"), surface: v("--surface") };
}

function Frame({ wrap, showDots }: { wrap: boolean; showDots: boolean }) {
  const ticks = [10, 100, 1000, 10000, 100000];
  const unit = (n: number) => Array.from({ length: n }, (_, k) => px(60 + ((k + 0.5) / n) * (H - 120)));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden className="block overflow-visible">
      {/* network: three columns of units, 25, 2 and 25 */}
      {NET.map((x, c) =>
        unit(c === 1 ? 2 : 25).map((yy, k) => <circle key={`${c}-${k}`} cx={x} cy={yy} r={c === 1 ? 3.5 : 2} fill={c === 1 ? "var(--fixed)" : "var(--text-2)"} opacity={c === 1 ? 1 : 0.6} />),
      )}
      <text x={NET[1]} y={H - 32} textAnchor="middle" className="fill-muted text-[12px]">
        autoencoder
      </text>
      {/* score axis */}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={AX0} x2={AX1} y1={y(t)} y2={y(t)} stroke="var(--rule)" />
          <text x={AX1 + 6} y={y(t)} dy="0.32em" className="fill-muted font-mono text-[11px]">
            {t >= 1000 ? `1e${Math.round(Math.log10(t))}` : t}
          </text>
        </g>
      ))}
      <text x={AX0} y={22} className="fill-muted text-[12px]">
        score (log scale)
      </text>
      {wrap && (
        <g>
          <line x1={AX0} x2={AX1} y1={y(CEIL)} y2={y(CEIL)} stroke="var(--warn)" strokeDasharray="5 4" />
          <text x={AX0 + 4} y={y(CEIL) - 6} className="fill-warn text-[12px]">
            accumulator limit
          </text>
        </g>
      )}
      <line x1={AX0} x2={AX1} y1={y(CUT)} y2={y(CUT)} stroke="var(--text)" strokeWidth={1.5} />
      <text x={AX0 + 4} y={y(CUT) + 16} className="fill-text text-[12px]">
        threshold
      </text>
      <text x={AX1} y={y(CUT) - 8} textAnchor="end" className="fill-text-2 text-[12px]">
        kept
      </text>
      {showDots &&
        hero.dots.map((d: Dot, i) => {
          const s = wrap ? wrapped(d.score) : d.score;
          const lost = wrap && d.score > CUT && s <= CUT;
          const cx = laneX(i);
          const cy = y(s);
          if (lost) return <path key={i} d={`M${cx - 3},${cy - 3}L${cx + 3},${cy + 3}M${cx - 3},${cy + 3}L${cx + 3},${cy - 3}`} stroke="var(--warn)" strokeWidth={1.5} />;
          return d.s === "bkg" ? (
            <circle key={i} cx={cx} cy={cy} r={1.8} fill="var(--text-2)" opacity={0.55} />
          ) : (
            <circle key={i} cx={cx} cy={cy} r={3.2} fill="none" stroke="var(--fixed)" strokeWidth={1.4} />
          );
        })}
      {wrap &&
        hero.wrapped.map((e, k) => (
          <g key={k}>
            <circle cx={AX1 - 70 + k * 22} cy={y(e.fixed_score)} r={4} fill="none" stroke="var(--warn)" strokeWidth={1.5}>
              <title>{`Real ${e.sample.toUpperCase()} collision: float score ${e.float_score.toFixed(1)}, stored ${e.fixed_score.toFixed(2)} after wrapping`}</title>
            </circle>
            {k === 0 && (
              <text x={AX1 - 76} y={y(e.fixed_score) + 18} textAnchor="end" className="fill-warn text-[11px]">
                {`real: ${e.float_score.toFixed(1)} stored as ${e.fixed_score.toFixed(2)}`}
              </text>
            )}
          </g>
        ))}
    </svg>
  );
}

export function HeroStream() {
  const [wrap, setWrap] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [live, setLive] = useState(false); // canvas running (client, motion allowed)
  const box = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef(wrap);
  wrapRef.current = wrap;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setLive(true);
  }, []);

  useEffect(() => {
    if (!live || !canvas.current || !box.current) return;
    const cv = canvas.current;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let visible = true;
    let col = colors();
    const narrow = box.current.clientWidth < 480;
    const dots = narrow ? hero.dots.slice(0, 150) : hero.dots;
    const resize = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      ctx.setTransform((r.width * dpr) / W, 0, 0, (r.height * dpr) / H, 0, 0);
    };
    resize();
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(cv);
    const theme = new MutationObserver(() => (col = colors()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => (col = colors());
    mq.addEventListener("change", onScheme);
    window.addEventListener("resize", resize);

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible || document.hidden || !playingRef.current) return;
      ctx.clearRect(0, 0, W, H);
      const w = wrapRef.current;
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const p = (now / CROSS_MS + i * 0.6180339887) % 1;
        const x = p * (AX1 + 12);
        const s = w ? wrapped(d.score) : d.score;
        const target = y(s);
        const y0 = entryY(i);
        const k = x < NET[0] ? 0 : x > NET[2] ? 1 : (x - NET[0]) / (NET[2] - NET[0]);
        const e = 1 - Math.pow(1 - k, 3);
        const yy = y0 + (target - y0) * e;
        const kept = s > CUT;
        let a = 1;
        if (!kept && x > AX0) a = Math.max(0, 1 - (x - AX0) / (DROP_X - AX0));
        if (a <= 0) continue;
        const lost = w && d.score > CUT && !kept;
        ctx.globalAlpha = a;
        if (lost && x > NET[2]) {
          ctx.strokeStyle = col.warn;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x - 3, yy - 3);
          ctx.lineTo(x + 3, yy + 3);
          ctx.moveTo(x - 3, yy + 3);
          ctx.lineTo(x + 3, yy - 3);
          ctx.stroke();
        } else if (d.s === "bkg") {
          ctx.fillStyle = col.bkg;
          ctx.globalAlpha = a * 0.55;
          ctx.beginPath();
          ctx.arc(x, yy, 1.8, 0, 6.2832);
          ctx.fill();
        } else {
          ctx.strokeStyle = col.sig;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, yy, 3.2, 0, 6.2832);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      theme.disconnect();
      mq.removeEventListener("change", onScheme);
      window.removeEventListener("resize", resize);
    };
  }, [live]);

  const playingRef = useRef(playing);
  playingRef.current = playing;

  const seg = (on: boolean) =>
    `min-h-11 rounded-[9px] px-3 text-[13px] transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] md:min-h-9 ${on ? "bg-surface text-text shadow-[0_0_0_1px_var(--rule)]" : "text-text-2 hover:text-text"}`;

  return (
    <figure className="m-0">
      <div ref={box} className="relative aspect-[4/3] w-full md:aspect-[560/420]">
        <div className="absolute inset-0">
          <Frame wrap={wrap} showDots={!live} />
        </div>
        {live && <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="radiogroup" aria-label="Score accumulator" className="inline-flex items-center gap-1 rounded-xl bg-[var(--band)] p-[3px]">
          <button type="button" role="radio" aria-checked={!wrap} onClick={() => setWrap(false)} className={seg(!wrap)}>
            Saturating
          </button>
          <button type="button" role="radio" aria-checked={wrap} onClick={() => setWrap(true)} className={seg(wrap)}>
            Wrapping, 14-bit
          </button>
        </div>
        {live && (
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-pressed={!playing}
            className="min-h-11 rounded-xl border border-rule px-3 text-[13px] text-text-2 transition-[border-color,color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[var(--rule-strong)] hover:text-text active:translate-y-0 active:scale-[0.98] active:bg-[var(--band)] md:min-h-9"
          >
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <span className="num text-[13px] text-text-2">
          Background kept: <span className="mono text-text">{h("tail_pass_pct").display} %</span>
        </span>
      </div>
      <figcaption className="mt-2 text-[13px] leading-5 text-muted">
        Illustration. Scores are sampled from the measured distributions; signal (blue rings) is shown far more often than in real data, and the
        wrapped positions are approximate.{wrap ? " The three orange circles are real collisions at their wrapped scores." : ""}
      </figcaption>
    </figure>
  );
}

/** The static frame alone, for the social image. */
export function HeroFrame() {
  return <Frame wrap={false} showDots />;
}
