import type { ReactNode } from "react";

/**
 * A finding or a limitation: headline, one sentence, an optional number on its own line, and an
 * optional "why it matters" line. Findings and limitations share this card so they carry the same
 * visual weight.
 */
export function FindingCard({
  href,
  title,
  number,
  numberNote,
  why,
  children,
}: {
  href?: string;
  title: ReactNode;
  number?: ReactNode;
  numberNote?: ReactNode;
  why?: ReactNode;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="h4 text-text">{title}</span>
      {number && (
        <span className="flex flex-col">
          <span className="num mono text-[24px] leading-8 whitespace-nowrap text-text">{number}</span>
          {numberNote && <span className="text-[13px] leading-5 text-muted">{numberNote}</span>}
        </span>
      )}
      <span className="text-[15px] leading-6 text-text-2">{children}</span>
      {why && <span className="text-[14px] leading-[22px] text-text">{why}</span>}
    </>
  );
  const cls = "flex h-full flex-col gap-3 border-t border-rule pt-4 text-text";
  return href ? (
    <a href={href} className={`${cls} no-underline transition-colors duration-150 hover:border-[var(--rule-strong)]`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}
