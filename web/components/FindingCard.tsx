import type { ReactNode } from "react";

/** Hero card: one claim, linked to its section. */
export function FindingCard({ href, label, tone = "fixed", children }: {
  href: string;
  label: string;
  tone?: "fixed" | "warn";
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className="group flex flex-col gap-3 rounded-xl border border-rule bg-surface p-5 text-text no-underline transition-colors duration-150 hover:border-[var(--rule-strong)] md:p-6"
    >
      <span className="mono flex items-center gap-2 text-[12px] leading-4 text-muted">
        <span aria-hidden className={`block h-[7px] w-[7px] ${tone === "warn" ? "bg-warn rotate-45" : "bg-fixed"}`} />
        {label}
      </span>
      <span className="text-[16px] leading-[24px]">{children}</span>
      <span className="mt-auto text-[14px] leading-5 text-fixed">
        Read the finding <span aria-hidden>→</span>
      </span>
    </a>
  );
}
