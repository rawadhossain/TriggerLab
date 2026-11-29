"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Figure, type Citation } from "./Figure";
import { ChunkPlayer } from "./ChunkPlayer";
import { ChainTree, type TreeStep } from "./ChainTree";
import { ForestPlot } from "./ForestPlot";

type Kind = "silent" | "tree" | "forest";
type Meta = { n: number; title: string; caption: ReactNode; sources?: string[]; citations?: Citation[]; illustration?: boolean };

// Same condition as the scrolling layout in globals.css (.js .sp at >= 1024 px with motion).
const SCROLLY = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

function Visual({ kind, step }: { kind: Kind; step: number }) {
  if (kind === "silent") return <ChunkPlayer step={step} />;
  if (kind === "tree") return <ChainTree step={step as TreeStep} />;
  return <ForestPlot step={step} />;
}

const btn =
  "min-h-11 rounded-xl border border-rule px-3 transition-[border-color,color,background-color,transform] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:border-[var(--rule-strong)] enabled:hover:text-text enabled:active:translate-y-0 enabled:active:bg-[var(--band)] disabled:opacity-40";

/**
 * A figure told in steps (REDESIGN 4.3). Server and client render the same markup and CSS picks the
 * layout (see `.sp` in globals.css): without scripts, the steps as a list and the figure once in its
 * final state; on phones and with reduced motion, one figure with Previous / Next; at >= 1024 px with
 * motion, steps scroll past a pinned figure. Scripts only track which step is active.
 */
export function Showpiece({ kind, steps, figure }: { kind: Kind; steps: ReactNode[]; figure: Meta }) {
  const last = steps.length - 1;
  // The server HTML shows the final state; with scripts the story starts at the first step.
  const [step, setStep] = useState(last);
  const [scrolly, setScrolly] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStep(0);
    const mq = window.matchMedia(SCROLLY);
    const on = () => setScrolly(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!scrolly || !root.current) return;
    let scroller: { destroy: () => void; resize: () => void } | null = null;
    let cancelled = false;
    import("scrollama").then(({ default: scrollama }) => {
      if (cancelled || !root.current) return;
      const s = scrollama();
      // scrollama's types list tenths only; any fraction works at runtime (REDESIGN 4.3 uses 55 %).
      const offset = 0.55 as unknown as 0.5;
      s.setup({ step: Array.from(root.current.querySelectorAll<HTMLElement>("[data-step]")), offset }).onStepEnter(({ index }) => setStep(index));
      scroller = s;
    });
    const onResize = () => scroller?.resize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      scroller?.destroy();
    };
  }, [scrolly]);

  const go = (d: number) => {
    const next = Math.min(last, Math.max(0, step + d));
    if (scrolly) root.current?.querySelector<HTMLElement>(`[data-step="${next}"]`)?.scrollIntoView({ block: "center" });
    setStep(next);
  };

  return (
    <div ref={root} className="full sp my-10">
      <ol className="sp-steps text-[17px] leading-[28px] text-text lg:text-[18px] lg:leading-[30px]">
        {steps.map((t, i) => (
          <li key={i} data-step={i} data-active={i === step ? "" : undefined}>
            <p>{t}</p>
          </li>
        ))}
      </ol>
      <div className="sp-fig">
        <Figure n={figure.n} width="full" bare title={figure.title} caption={figure.caption} sources={figure.sources} citations={figure.citations} illustration={figure.illustration}>
          <div className="sp-ctl mb-4">
            <p className="sp-sentence mb-3 min-h-[56px] text-[17px] leading-[28px] text-text" aria-live="polite">
              {steps[step]}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-text-2">
              <button type="button" onClick={() => go(-1)} disabled={step === 0} className={btn}>
                Previous step
              </button>
              <button type="button" onClick={() => go(1)} disabled={step === last} className={btn}>
                Next step
              </button>
              <span className="num ml-1 text-muted">
                Step {step + 1} of {steps.length}
              </span>
            </div>
          </div>
          <Visual kind={kind} step={step} />
        </Figure>
      </div>
    </div>
  );
}
