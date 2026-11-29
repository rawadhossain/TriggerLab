"use client";

// Illustration: the 25 additions of the score stage as a chain, then pairs, then a tree.
// Not an experimental result; cycle counts beside it come from exported synthesis data.
import { useState } from "react";
import { px } from "@/lib/svg";

const N = 25;
type Pt = readonly [number, number];
export type TreeStep = 0 | 1 | 2 | 3 | 4;

function chainLayout(w: number, cols: number, top: number): Pt[] {
  const step = (w - 24) / (cols - 1);
  return Array.from({ length: N }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return [px(12 + c * step), top + r * 28] as const;
  });
}

/** Leaves along the bottom, each level of pairwise sums above them, the root at the top. */
function treeLayout(w: number, h: number): Pt[][] {
  const levels: number[] = [N];
  while (levels[levels.length - 1] > 1) levels.push(Math.ceil(levels[levels.length - 1] / 2));
  const rowH = (h - 20) / (levels.length - 1);
  return levels.map((n, l) => Array.from({ length: n }, (_, i) => [px(((i + 0.5) / n) * (w - 16) + 8), px(h - 10 - l * rowH)] as const));
}

// A slight overshoot on the way in, like a soft spring; the reduced-motion rule sets it to zero.
const SPRING = "transform 600ms cubic-bezier(0.34, 1.3, 0.64, 1)";

export const TREE_STEPS = [
  { label: "Chain", desc: "Each addition rounds and saturates before the next one can start." },
  { label: "Round first", desc: "Each non-negative square is rounded on its own; the sum stays on its grid." },
  { label: "Tree", desc: "Pairs, then pairs of pairs, all independent of each other." },
  { label: "Saturate once", desc: "The terms only grow, so one saturation at the end gives the same bits." },
  { label: "Wrapping", desc: "A wrapping accumulator breaks this: its result is the sum modulo 2^W." },
] as const;

function Morph({ w, step }: { w: number; step: TreeStep }) {
  const h = 174;
  const chain = chainLayout(w, 9, 44);
  const tree = treeLayout(w, h);
  const inTree = step >= 1;
  const pts = inTree ? tree[0] : chain;
  const levels = step >= 2 ? tree.length - 1 : step === 1 ? 1 : 0;
  const root = tree[tree.length - 1][0];
  const rootColor = step === 4 ? "var(--warn)" : step === 3 ? "var(--fixed)" : "var(--surface)";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block overflow-visible">
      <polyline
        points={chain.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="var(--float)"
        strokeWidth={1.5}
        style={{ opacity: inTree ? 0 : 1, transition: "opacity 250ms var(--ease-out)" }}
      />
      {tree.slice(1).map((row, l) =>
        row.map(([x, y], i) => (
          <g key={`${l}-${i}`} style={{ opacity: l < levels ? 1 : 0, transition: `opacity 320ms var(--ease-out) ${l * 60}ms` }}>
            {[2 * i, 2 * i + 1]
              .filter((c) => c < tree[l].length)
              .map((c) => (
                <line key={c} x1={x} y1={y} x2={tree[l][c][0]} y2={tree[l][c][1]} stroke="var(--fixed)" strokeWidth={1.25} />
              ))}
            <circle cx={x} cy={y} r={4.5} fill="var(--surface)" stroke="var(--fixed)" strokeWidth={1.5} />
          </g>
        )),
      )}
      {step >= 3 && <circle cx={root[0]} cy={root[1]} r={6.5} fill={rootColor} stroke={step === 4 ? "var(--warn)" : "var(--fixed)"} strokeWidth={1.5} />}
      {pts.map(([x, y], i) => (
        <g key={i} style={{ transform: `translate(${x}px, ${y}px)`, transition: `${SPRING} ${i * 8}ms` }}>
          <circle r={4.2} fill="var(--surface)" stroke="var(--text-2)" strokeWidth={1.5} />
        </g>
      ))}
    </svg>
  );
}

/**
 * Chain-to-tree regrouping. Controlled by `step` inside a showpiece; standalone it keeps its own
 * step and shows buttons to move between them.
 */
export function ChainTree({ step: controlled }: { step?: TreeStep }) {
  const [own, setOwn] = useState<TreeStep>(0);
  const step = controlled ?? own;
  return (
    <div className="flex flex-col gap-4">
      {controlled === undefined && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Score summation steps">
          {TREE_STEPS.map((s, i) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setOwn(i as TreeStep)}
              aria-pressed={step === i}
              className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-[13px] transition-[border-color,background-color,color,transform] duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] md:min-h-9 ${
                step === i ? "border-fixed bg-[var(--band)] text-text" : "border-rule text-text-2 hover:border-[var(--rule-strong)] hover:text-text"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div role="img" aria-label={`Illustration, ${TREE_STEPS[step].label.toLowerCase()}: ${TREE_STEPS[step].desc}`}>
        <div className="md:hidden">
          <Morph w={320} step={step} />
        </div>
        <div className="hidden md:block">
          <Morph w={560} step={step} />
        </div>
      </div>
    </div>
  );
}
