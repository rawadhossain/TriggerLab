import type { ReactNode } from "react";

export type Stat = { label: string; value: ReactNode; note?: ReactNode };

/** A row of labelled figures. Numbers only, no decoration. Sizes come from `.stat-strip` in globals.css. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="stat-strip">
      <dl>
        {stats.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-1 border-t border-rule pt-3">
            <dt className="text-[13px] leading-5 text-text-2">{s.label}</dt>
            <dd className="stat-value num mono tracking-[-0.02em] whitespace-nowrap text-text">{s.value}</dd>
            {s.note && <dd className="text-[13px] leading-5 text-muted">{s.note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
