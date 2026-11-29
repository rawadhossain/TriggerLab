/** Section 7 illustration: 25 additions as a chain and as a tree. Not a result; the cycle counts beside it are. */
const N = 25;

function Chain({ w }: { w: number }) {
  const cols = 9;
  const step = (w - 24) / (cols - 1);
  const pts = Array.from({ length: N }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return [12 + c * step, 16 + r * 28] as const;
  });
  const h = 16 + Math.ceil(N / cols) * 28;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--float)" strokeWidth={1.5} />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={4.5} fill="var(--surface)" stroke="var(--text-2)" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

function Tree({ w }: { w: number }) {
  // Pairwise reduction 25 -> 13 -> 7 -> 4 -> 2 -> 1.
  const levels: number[] = [N];
  while (levels[levels.length - 1] > 1) levels.push(Math.ceil(levels[levels.length - 1] / 2));
  const rowH = 26;
  const h = levels.length * rowH + 8;
  const pos = levels.map((n, l) => Array.from({ length: n }, (_, i) => [((i + 0.5) / n) * (w - 16) + 8, h - 12 - l * rowH] as const));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden className="block">
      {pos.slice(1).map((row, l) =>
        row.map(([x, y], i) =>
          [2 * i, 2 * i + 1]
            .filter((c) => c < pos[l].length)
            .map((c) => <line key={`${l}-${i}-${c}`} x1={x} y1={y} x2={pos[l][c][0]} y2={pos[l][c][1]} stroke="var(--fixed)" strokeWidth={1.25} />),
        ),
      )}
      {pos.map((row, l) => row.map(([x, y], i) => <circle key={`${l}-${i}`} cx={x} cy={y} r={l === 0 ? 3 : 4.5} fill={l === 0 ? "var(--text-2)" : "var(--surface)"} stroke={l === 0 ? "none" : "var(--fixed)"} strokeWidth={1.5} />))}
    </svg>
  );
}

export function ChainTree({ chainLabel, treeLabel }: { chainLabel: React.ReactNode; treeLabel: React.ReactNode }) {
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-10" role="img" aria-label="Illustration: twenty-five additions done one after another as a chain, and the same additions as a tree of pairwise sums">
      <div className="flex flex-col gap-3">
        <p className="text-[14px] leading-5 text-text-2">{chainLabel}</p>
        <div className="md:hidden"><Chain w={320} /></div>
        <div className="hidden md:block"><Chain w={400} /></div>
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-[14px] leading-5 text-text-2">{treeLabel}</p>
        <div className="md:hidden"><Tree w={320} /></div>
        <div className="hidden md:block"><Tree w={400} /></div>
      </div>
    </div>
  );
}
