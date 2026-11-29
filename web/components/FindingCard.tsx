import type { ReactNode } from "react";
import { CountUp } from "./Motion";

/**
 * A finding or a limitation: headline, an optional big number with a short note, and one
 * sentence. Findings and limitations share this card so they carry the same visual weight.
 */
export function FindingCard({
  href,
  title,
  number,
  numberNote,
  tone = "fixed",
  children,
}: {
  href?: string;
  title: ReactNode;
  number?: string;
  numberNote?: ReactNode;
  tone?: "fixed" | "warn";
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="h4 text-text">{title}</span>
      {number && (
        <span className="flex flex-col">
          <span className={`num mono text-[40px] leading-[48px] font-normal tracking-[-0.02em] whitespace-nowrap md:text-[44px] ${tone === "warn" ? "text-warn" : "text-fixed"}`}>
            <CountUp text={number} />
          </span>
          {numberNote && <span className="text-[13px] leading-5 text-muted">{numberNote}</span>}
        </span>
      )}
      <span className="text-[15px] leading-6 text-text-2">{children}</span>
    </>
  );
  const cls = "flex h-full flex-col gap-3 border-t border-rule pt-4 text-text";
  return href ? (
    <a
      href={href}
      className={`${cls} group rounded-b-xl no-underline transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-fixed focus-visible:border-fixed active:translate-y-0 active:scale-[0.99]`}
    >
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}
