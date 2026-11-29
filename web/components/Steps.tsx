import type { ReactNode } from "react";

/**
 * The steps of a showpiece figure as plain text in reading order. On wide screens with motion
 * allowed, these will drive the pinned figure; the text reads the same without that.
 */
export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="col my-8 flex flex-col gap-3 text-[16px] leading-[26px] text-text-2">
      {items.map((it, i) => (
        <li key={i} className="grid grid-cols-[24px_minmax(0,1fr)] gap-2">
          <span className="num mono text-[13px] leading-[26px] text-muted">{i + 1}</span>
          <span>{it}</span>
        </li>
      ))}
    </ol>
  );
}
