"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Figure, type Citation } from "./Figure";
import { ChunkPlayer } from "./ChunkPlayer";
import { ChainTree, type TreeStep } from "./ChainTree";
import { ForestPlot } from "./ForestPlot";

type Kind = "silent" | "tree" | "forest";
type Meta = { n: number; title: string; caption: ReactNode; sources?: string[]; citations?: Citation[]; illustration?: boolean };

function Visual({ kind, step }: { kind: Kind; step: number }) {
  if (kind === "silent") return <ChunkPlayer step={step} />;
  if (kind === "tree") return <ChainTree step={step as TreeStep} />;
  return <ForestPlot step={step} />;
}

/**
 * A figure told in steps (REDESIGN 4.3). At >= 1024 px with motion allowed, the steps scroll past a
 * pinned figure and scrollama moves the figure to each step. Otherwise, and in the server render,
 * each step is followed by the figure in that state, so the story reads without any scripting.
 */
export function Showpiece({ kind, steps, figure }: { kind: Kind; steps: ReactNode[]; figure: Meta }) {
  const [sticky, setSticky] = useState(false);
  const [step, setStep] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setSticky(wide.matches && !still.matches);
    on();
    wide.addEventListener("change", on);
    still.addEventListener("change", on);
    return () => {
      wide.removeEventListener("change", on);
      still.removeEventListener("change", on);
    };
  }, []);

  useEffect(() => {
    if (!sticky || !root.current) return;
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
  }, [sticky]);

  const go = (d: number) => {
    const next = Math.min(steps.length - 1, Math.max(0, step + d));
    root.current?.querySelector<HTMLElement>(`[data-step="${next}"]`)?.scrollIntoView({ block: "center" });
    setStep(next);
  };

  const fig = (s: number, controls: boolean) => (
    <Figure n={figure.n} width="full" bare title={figure.title} caption={figure.caption} sources={figure.sources} citations={figure.citations} illustration={figure.illustration}>
      {controls && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-text-2">
          <button type="button" onClick={() => go(-1)} disabled={step === 0} className="min-h-11 rounded-xl border border-rule px-3 transition-[border-color,color,background-color,transform] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:border-[var(--rule-strong)] enabled:hover:text-text enabled:active:translate-y-0 enabled:active:bg-[var(--band)] disabled:opacity-40 md:min-h-9">
            Previous step
          </button>
          <button type="button" onClick={() => go(1)} disabled={step === steps.length - 1} className="min-h-11 rounded-xl border border-rule px-3 transition-[border-color,color,background-color,transform] duration-150 enabled:hover:-translate-y-0.5 enabled:hover:border-[var(--rule-strong)] enabled:hover:text-text enabled:active:translate-y-0 enabled:active:bg-[var(--band)] disabled:opacity-40 md:min-h-9">
            Next step
          </button>
          <span className="num ml-1 text-muted" aria-live="polite">
            Step {step + 1} of {steps.length}
          </span>
        </div>
      )}
      <Visual kind={kind} step={s} />
    </Figure>
  );

  if (!sticky) {
    return (
      <div className="wide my-10 flex flex-col gap-2">
        {steps.map((t, i) => (
          <div key={i}>
            <p className="col text-[17px] leading-[28px] text-text">{t}</p>
            {fig(i, false)}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div ref={root} className="full act-grid my-10 px-0">
      <ol className="flex flex-col">
        {steps.map((t, i) => (
          <li
            key={i}
            data-step={i}
            className={`flex min-h-[70vh] items-center text-[18px] leading-[30px] transition-colors duration-300 first:pt-[20vh] last:pb-[30vh] ${
              i === step ? "text-text" : "text-muted"
            }`}
          >
            <p>{t}</p>
          </li>
        ))}
      </ol>
      <div className="act-sticky self-start">{fig(step, true)}</div>
    </div>
  );
}
