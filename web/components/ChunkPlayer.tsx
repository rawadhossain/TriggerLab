"use client";

import { useEffect, useState } from "react";
import { N_CHUNKS, ResponsiveReplay, replaySeries as S } from "./ReplayChart";

const STEP_MS = 120;

/** Section 6 showpiece: step or play through the PD replay chunk by chunk. */
export function ChunkPlayer() {
  // Server render and the no-JS view show the full series (the reduced-motion fallback too).
  const [count, setCount] = useState(N_CHUNKS);
  const [playing, setPlaying] = useState(false);
  const [showDp, setShowDp] = useState(false);
  const [reduced, setReduced] = useState(false);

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
    setPlaying(true);
  };
  const step = (d: number) => {
    setPlaying(false);
    setCount((c) => Math.min(N_CHUNKS, Math.max(1, c + d)));
  };

  const i = count - 1;
  const btn =
    "mono inline-flex min-h-11 items-center rounded-lg border border-rule bg-bg px-3 text-[13px] text-text transition-colors duration-150 hover:border-[var(--rule-strong)] md:min-h-9";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!reduced && (
          <button type="button" className={`${btn} min-w-[76px] justify-center`} onClick={play} aria-pressed={playing}>
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <button type="button" className={btn} onClick={() => step(-1)} aria-label="Previous chunk">
          ←
        </button>
        <button type="button" className={btn} onClick={() => step(1)} aria-label="Next chunk">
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
              setCount(Number(e.target.value));
            }}
            aria-valuetext={`chunk ${count} of ${N_CHUNKS}`}
            className="h-11 w-full accent-[var(--fixed)] md:h-8"
          />
          <span className="mono w-[64px] shrink-0 text-right text-[12px] text-muted">
            {count} / {N_CHUNKS}
          </span>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-[13px] text-text-2 md:min-h-9">
          <input type="checkbox" checked={showDp} onChange={(e) => setShowDp(e.target.checked)} className="accent-[var(--fixed)]" />
          Show reference design
        </label>
      </div>
      <ResponsiveReplay count={count} showDpMain={showDp} idPrefix="player" />
      <p className="mt-3 text-[14px] leading-[22px] text-text" aria-live={playing ? "off" : "polite"}>
        <span className="mr-1.5 text-muted">Notice</span>
        Chunk {count}: rate {S.float.rate_khz[i].toFixed(1)} kHz for float and {S.SSE_wrap14.rate_khz[i].toFixed(1)} kHz for the wrapping run;
        cumulative TT {S.float.cum_tt[i].toFixed(2)} % and {S.SSE_wrap14.cum_tt[i].toFixed(2)} %.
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
