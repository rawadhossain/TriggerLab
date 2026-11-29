import type { ReactNode } from "react";

/** Progressive disclosure on native <details>, keyboard accessible without JavaScript. */
export function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="details col my-6 border-y border-rule">
      <summary>{summary}</summary>
      <div className="details-body pb-5 text-[16px] leading-[26px] text-text-2 [&_p]:mb-3 [&_li]:mb-2">{children}</div>
    </details>
  );
}
