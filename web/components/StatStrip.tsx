import type { ReactNode } from "react";

export type Stat = { label: string; value: ReactNode; note?: ReactNode };

/** A row of labelled figures. Numbers only, no decoration. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col gap-1 border-t border-rule pt-3">
          <dt className="text-[13px] leading-5 text-text-2">{s.label}</dt>
          <dd className="mono text-[24px] leading-8 text-text md:text-[28px]">{s.value}</dd>
          {s.note && <dd className="mono text-[12px] leading-4 text-muted">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
