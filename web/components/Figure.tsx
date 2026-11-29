import type { ReactNode } from "react";
import { commitUrl, shortCommit, sourceEntry, sourceUrl } from "@/lib/data";
import { Popover } from "./Popover";

type Width = "col" | "wide" | "full";
export type Citation = { label: string; href?: string };

/**
 * Numbered figure (REDESIGN 4.4): the figure, then "Figure N." with a title, caption sentences,
 * an optional live "Notice" line, and one Source link that opens the provenance list.
 */
export function Figure({
  n,
  width = "wide",
  title,
  caption,
  notice,
  sources,
  citations,
  illustration = false,
  children,
  bare = false,
}: {
  n: number;
  width?: Width;
  title?: ReactNode;
  caption: ReactNode;
  notice?: ReactNode;
  sources?: string[];
  citations?: Citation[];
  illustration?: boolean;
  children: ReactNode;
  bare?: boolean;
}) {
  return (
    <figure className={`${width} my-10`}>
      <div className={bare ? "" : "border-t border-rule pt-6"}>{children}</div>
      <figcaption className="col mt-4 text-[14px] leading-[22px] text-text-2">
        <span className="mr-1.5 text-[13px] text-muted">{illustration ? "Illustration. " : ""}Figure {n}.</span>
        {title && <span className="mr-1 font-medium text-text">{title}</span>}
        {caption}
        {(sources?.length || citations?.length) && (
          <>
            {" "}
            <SourceButton sources={sources ?? []} citations={citations ?? []} />
          </>
        )}
        {notice && (
          <span className="mt-2 block text-text" aria-live="polite">
            <span className="mr-1.5 text-muted">Notice</span>
            {notice}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

/** "Source" link; the popover lists repository files at the exported commit and any citations. */
export function SourceButton({ sources, citations = [] }: { sources: string[]; citations?: Citation[] }) {
  return (
    <Popover
      panelLabel="Sources"
      label="Source"
      className="-my-2 inline-flex min-h-11 items-center rounded-lg px-1.5 text-[13px] text-muted underline decoration-[var(--rule-strong)] underline-offset-[3px] transition-colors duration-150 hover:bg-[var(--band)]/60 hover:text-text active:scale-[0.98] md:my-0 md:min-h-0 md:px-1"
    >
      <span className="mb-2 block text-text">Sources</span>
      <span className="flex flex-col gap-2">
        {sources.map((p) => {
          const e = sourceEntry(p);
          if (e && !e.committed) {
            return (
              <span key={p} className="block">
                Build file, not in git: <span className="mono break-all text-[12px]">{p}</span>
                <span className="mono block break-all text-[12px] text-muted">SHA-256 {e.sha256}</span>
              </span>
            );
          }
          return (
            <a key={p} href={sourceUrl(p)} className="mono block break-all text-[12px]">
              {p}
            </a>
          );
        })}
        {citations.map((c) =>
          c.href ? (
            <a key={c.label} href={c.href} className="block">
              {c.label}
            </a>
          ) : (
            <span key={c.label} className="block">
              {c.label}
            </span>
          ),
        )}
      </span>
      {sources.length > 0 && (
        <span className="mt-2 block text-[12px] text-muted">
          At commit <a href={commitUrl()}>{shortCommit}</a>
        </span>
      )}
    </Popover>
  );
}
