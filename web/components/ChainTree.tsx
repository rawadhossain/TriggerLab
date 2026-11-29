"use client";

// Section 7 illustration: 25 additions as a sequential chain -> pairwise grouping -> balanced tree.
// Not an experimental result; cycle counts shown beside it come from exported synthesis data.
import { useEffect, useRef, useState, type ReactNode } from "react";

const N = 25;
type Pt = readonly [number, number];
type Stage = "chain" | "pairs" | "tree";

function chainLayout(w: number, cols: number, top: number): Pt[] {
  const step = (w - 24) / (cols - 1);
  return Array.from({ length: N }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return [12 + c * step, top + r * 28] as const;
  });
}

/** Pairwise grouping: 25 terms arranged along bottom, 13 level-1 sum nodes right above them. */
function treeLayout(w: number, h: number): Pt[][] {
  const levels: number[] = [N];
  while (levels[levels.length - 1] > 1) levels.push(Math.ceil(levels[levels.length - 1] / 2));
  const rowH = (h - 20) / (levels.length - 1);
  return levels.map((n, l) => Array.from({ length: n }, (_, i) => [((i + 0.5) / n) * (w - 16) + 8, h - 10 - l * rowH] as const));
}

function TreeEdges({ pos, maxLevel }: { pos: Pt[][]; maxLevel: number }) {
  return (
    <>
      {pos.slice(1, maxLevel + 1).map((row, l) =>
        row.map(([x, y], i) =>
          [2 * i, 2 * i + 1]
            .filter((c) => c < pos[l].length)
            .map((c) => <line key={`${l}-${i}-${c}`} x1={x} y1={y} x2={pos[l][c][0]} y2={pos[l][c][1]} stroke="var(--fixed)" strokeWidth={1.25} />),
        ),
      )}
      {pos.slice(1, maxLevel + 1).map((row, l) =>
        row.map(([x, y], i) => <circle key={`n${l}-${i}`} cx={x} cy={y} r={4.5} fill="var(--surface)" stroke="var(--fixed)" strokeWidth={1.5} />),
      )}
    </>
  );
}

function StaticChain({ w }: { w: number }) {
  const pts = chainLayout(w, 9, 16);
  const h = 16 + Math.ceil(N / 9) * 28;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--float)" strokeWidth={1.5} />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={4.5} fill="var(--surface)" stroke="var(--text-2)" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

function StaticTree({ w }: { w: number }) {
  const h = 150;
  const pos = treeLayout(w, h);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block">
      <TreeEdges pos={pos} maxLevel={pos.length - 1} />
      {pos[0].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3} fill="var(--text-2)" />
      ))}
    </svg>
  );
}

/** Smooth 3-stage morph: sequential chain -> pairwise grouping (round first, pair up) -> balanced 5-level tree. */
function Morph({ w, stage }: { w: number; stage: Stage }) {
  const h = 174;
  const chain = chainLayout(w, 9, 44);
  const tree = treeLayout(w, h);
  const leaves = useRef<(SVGGElement | null)[]>([]);
  const prevStage = useRef<Stage>(stage);

  useEffect(() => {
    const old = prevStage.current;
    if (old === stage) return;
    prevStage.current = stage;
    const opts: KeyframeAnimationOptions = { duration: 750, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" };
    const from = old === "chain" ? chain : tree[0];
    const to = stage === "chain" ? chain : tree[0];
    if (from !== to) {
      leaves.current.forEach((g, i) => {
        g?.animate(
          [{ transform: `translate(${from[i][0]}px, ${from[i][1]}px)` }, { transform: `translate(${to[i][0]}px, ${to[i][1]}px)` }],
          { ...opts, delay: i * 8 },
        );
      });
    }
    // chain and tree depend on w only; stage transitions trigger the morph
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const currentPts = stage === "chain" ? chain : tree[0];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block overflow-visible">
      <polyline
        points={chain.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="var(--float)"
        strokeWidth={1.5}
        style={{ opacity: stage === "chain" ? 1 : 0, transition: "opacity 250ms ease" }}
      />
      <g style={{ opacity: stage === "pairs" ? 1 : 0, transition: "opacity 350ms ease" }}>
        <TreeEdges pos={tree} maxLevel={1} />
      </g>
      <g style={{ opacity: stage === "tree" ? 1 : 0, transition: "opacity 350ms ease" }}>
        <TreeEdges pos={tree} maxLevel={tree.length - 1} />
      </g>
      {currentPts.map(([x, y], i) => (
        <g key={i} ref={(el) => { leaves.current[i] = el; }} style={{ transform: `translate(${x}px, ${y}px)` }}>
          <circle r={4.2} fill="var(--surface)" stroke="var(--text-2)" strokeWidth={1.5} />
        </g>
      ))}
    </svg>
  );
}

const STAGE_COPY: { key: Stage; label: string; desc: string }[] = [
  { key: "chain", label: "1. Sequential", desc: "25 dependent steps: each addition rounds and saturates before the next." },
  { key: "pairs", label: "2. Pairwise", desc: "Round each non-negative square first, then group terms into independent pairs." },
  { key: "tree", label: "3. Balanced tree", desc: "5-level adder tree with one final saturation at the end—exact same bits." },
];

export function ChainTree({ chainLabel, treeLabel }: { chainLabel: ReactNode; treeLabel: ReactNode }) {
  const [animated, setAnimated] = useState(false);
  const [stage, setStage] = useState<Stage>("chain");
  useEffect(() => {
    setAnimated(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  if (!animated) {
    return (
      <div className="grid gap-8 md:grid-cols-2 md:gap-10">
        <div className="flex flex-col gap-3">
          <p className="text-[14px] leading-5 text-text-2">{chainLabel}</p>
          <div role="img" aria-label="Illustration: twenty-five additions done one after another as a chain">
            <div className="md:hidden"><StaticChain w={320} /></div>
            <div className="hidden md:block"><StaticChain w={400} /></div>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-[14px] leading-5 text-text-2">{treeLabel}</p>
          <div role="img" aria-label="Illustration: the same additions as a tree of pairwise sums, five levels deep">
            <div className="md:hidden"><StaticTree w={320} /></div>
            <div className="hidden md:block"><StaticTree w={400} /></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-10">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Score summation stages">
          {STAGE_COPY.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStage(s.key)}
              aria-pressed={stage === s.key}
              className={`mono inline-flex min-h-11 items-center rounded-lg border px-2.5 text-[12px] transition-colors md:min-h-8 ${
                stage === s.key ? "border-fixed bg-[var(--band)] text-text" : "border-rule bg-bg text-text-2 hover:text-text"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="text-[14px] leading-5 text-text" aria-live="polite">
          {STAGE_COPY.find((s) => s.key === stage)?.desc}
        </p>
        <div className="border-t border-rule pt-3 text-[13px] leading-5 text-text-2">
          <p className={stage === "chain" ? "text-text" : "text-text-2"}>{chainLabel}</p>
          <p className={`mt-1 ${stage === "tree" ? "text-text" : "text-text-2"}`}>{treeLabel}</p>
        </div>
      </div>
      <div
        role="img"
        aria-label={
          stage === "chain"
            ? "Illustration: twenty-five additions as a sequential chain"
            : stage === "pairs"
              ? "Illustration: twenty-five rounded terms grouped into pairwise additions"
              : "Illustration: balanced five-level binary tree of pairwise sums"
        }
        aria-live="polite"
      >
        <div className="md:hidden"><Morph w={320} stage={stage} /></div>
        <div className="hidden md:block"><Morph w={520} stage={stage} /></div>
      </div>
    </div>
  );
}
