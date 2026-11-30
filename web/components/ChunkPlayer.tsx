"use client";

import { useEffect, useState } from "react";
import wrap from "@/public/data/wrap_examples.json";
import { h, minus } from "@/lib/data";
import { N_CHUNKS, ResponsiveReplay, replaySeries as S } from "./ReplayChart";

const STEP_MS = 120;

const disp = (k: string) => minus(h(k).display);

/** What each showpiece step shows over the whole run, before anyone moves through the chunks. */
function summary(step: number) {
  if (step < 1) return `Float holds the rate near its target over ${N_CHUNKS} chunks, ${disp("float_pd_rate_mean_khz")} kHz on average.`;
  if (step < 2)
    return `The wrapping run averages ${disp("wrap14_pd_rate_mean_khz")} kHz against ${disp("float_pd_rate_mean_khz")} kHz for float, so the rate alone does not show the overflow.`;
  if (step < 3) return `By the last chunk the wrapping run has lost ${disp("wrap14_pd_loss_tt_pp")} pp of cumulative TT efficiency against float.`;
  return `The reference design ends ${disp("dp_main_pd_dtt_pp")} pp from float in cumulative TT, so its line lies on float's at this scale.`;
}

/**
 * The PD replay, chunk by chunk. Inside a showpiece, `step` reveals float alone (0), the wrapping
 * run (1), the efficiency gap with one real wrapped collision (2) and the reference design (3).
 * Each step opens on the whole run with a summary; per-chunk values appear once the reader moves
 * the slider, steps a chunk or presses Play.
 */
export function ChunkPlayer({ step }: { step?: number }) {
  // Server render and the no-JS view show the full series (the reduced-motion fallback too).
  const [count, setCount] = useState(N_CHUNKS);
  const [playing, setPlaying] = useState(false);
  const [showDp, setShowDp] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setTouched(false);
    setPlaying(false);
    setCount(N_CHUNKS);
  }, [step]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (count >= N_CHUNKS) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setCount((c) => c + 1), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, count]);

  const play = () => {
    if (playing) return setPlaying(false);
    if (count >= N_CHUNKS) setCount(1);
    setTouched(true);
    setPlaying(true);
  };
  const nudge = (d: number) => {
    setPlaying(false);
    setTouched(true);
    setCount((c) => Math.min(N_CHUNKS, Math.max(1, c + d)));
  };

  const i = count - 1;
  const btn =
    "mono inline-flex min-h-11 items-center rounded-xl border border-rule bg-bg px-3 text-[13px] text-text transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[var(--rule-strong)] hover:bg-[var(--band)]/40 active:translate-y-0 active:scale-[0.97] md:min-h-9";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!reduced && (
          <button type="button" className={`${btn} min-w-[76px] justify-center`} onClick={play} aria-pressed={playing}>
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <button type="button" className={`${btn} min-w-11 justify-center md:min-w-9`} onClick={() => nudge(-1)} aria-label="Previous chunk">
          ←
        </button>
        <button type="button" className={`${btn} min-w-11 justify-center md:min-w-9`} onClick={() => nudge(1)} aria-label="Next chunk">
          →
        </button>
        <label className="flex min-w-[160px] flex-1 items-center gap-3">
          <span className="sr-only">Chunk</span>
          <input
            type="range"
            min={1}
            max={N_CHUNKS}
            value={count}
            onChange={(e) => {
              setPlaying(false);
              setTouched(true);
              setCount(Number(e.target.value));
            }}
            aria-valuetext={`chunk ${count} of ${N_CHUNKS}`}
            className="h-11 w-full accent-[var(--fixed)] md:h-8"
          />
          <span className="mono w-[64px] shrink-0 text-right text-[12px] text-muted">
            {count} / {N_CHUNKS}
          </span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-[13px] text-text-2 hover:text-text">
          <input type="checkbox" checked={showDp} onChange={(e) => setShowDp(e.target.checked)} className="h-5 w-5 accent-[var(--fixed)]" />
          Show reference design
        </label>
      </div>
      <ResponsiveReplay
        count={count}
        showDpMain={step === undefined ? showDp : step >= 3 || showDp}
        showWrap={step === undefined || step >= 1}
        showEff={step === undefined || step >= 2}
        idPrefix={`player${step ?? ""}`}
      />
      {step !== undefined && step >= 2 && <WrapCallout />}
      <p className="mt-3 text-[14px] leading-[22px] text-text" aria-live={playing ? "off" : "polite"}>
        <span className="mr-1.5 text-muted">Notice</span>
        {!touched && step !== undefined
          ? summary(step)
          : step !== undefined && step < 1
          ? `Chunk ${count}: rate ${S.float.rate_khz[i].toFixed(1)} kHz for float.`
          : step !== undefined && step < 2
            ? `Chunk ${count}: rate ${S.float.rate_khz[i].toFixed(1)} kHz for float and ${S.SSE_wrap14.rate_khz[i].toFixed(1)} kHz for the wrapping run.`
            : `Chunk ${count}: rate ${S.float.rate_khz[i].toFixed(1)} kHz for float and ${S.SSE_wrap14.rate_khz[i].toFixed(1)} kHz for the wrapping run; cumulative TT ${S.float.cum_tt[i].toFixed(2)} % and ${S.SSE_wrap14.cum_tt[i].toFixed(2)} %.`}
      </p>
      <div className="sr-only">
        <table>
        <caption>Per-chunk values of the PD replay</caption>
        <thead>
          <tr>
            <th>chunk</th>
            <th>rate float [kHz]</th>
            <th>rate SSE_wrap14 [kHz]</th>
            <th>cumulative TT float [%]</th>
            <th>cumulative TT SSE_wrap14 [%]</th>
          </tr>
        </thead>
        <tbody>
          {S.float.rate_khz.map((_, k) => (
            <tr key={k}>
              <td>{k + 1}</td>
              <td>{S.float.rate_khz[k]}</td>
              <td>{S.SSE_wrap14.rate_khz[k]}</td>
              <td>{S.float.cum_tt[k]}</td>
              <td>{S.SSE_wrap14.cum_tt[k]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

/** One real collision from the static comparison: its float score and the score the wrapping accumulator stores. */
function WrapCallout() {
  const e = wrap.events[0];
  return (
    <p
      className="fade-up mt-3 rounded-xl border border-warn/40 px-4 py-3 text-[14px] leading-[22px] text-text-2"
    >
      One real {e.sample === "aa" ? "AA" : e.sample === "tt" ? "TT" : "background"} collision scores{" "}
      <span className="num mono text-text">{e.float_score.toFixed(1)}</span> in float; the wrapping accumulator stores{" "}
      <span className="num mono text-warn">{e.fixed_score.toFixed(2)}</span>, far below the float threshold.
    </p>
  );
}
