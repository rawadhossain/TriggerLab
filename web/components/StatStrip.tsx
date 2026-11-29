import type { ReactNode } from "react";

export type Stat = { label: string; value: ReactNode; note?: ReactNode };

/** A row of labelled figures. Numbers only, no decoration. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 min-[720px]:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col gap-1 border-t border-rule pt-3">
          <dt className="text-[13px] leading-5 text-text-2">{s.label}</dt>
          <dd className="num mono text-[30px] leading-[38px] tracking-[-0.02em] whitespace-nowrap text-text min-[720px]:text-[40px] min-[720px]:leading-[48px] lg:text-[48px] lg:leading-[56px]">{s.value}</dd>
          {s.note && <dd className="text-[13px] leading-5 text-muted">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
