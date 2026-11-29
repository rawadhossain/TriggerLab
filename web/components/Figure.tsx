import type { ReactNode } from "react";
import { isCommitted, shortCommit, sourceUrl } from "@/lib/data";

type Width = "col" | "wide" | "full";

/** Numbered figure on a surface, with caption and source line (DESIGN.md 5, Figures and captions). */
export function Figure({
  n,
  width = "wide",
  caption,
  sources,
  illustration = false,
  children,
  bare = false,
}: {
  n: number;
  width?: Width;
  caption: ReactNode;
  sources?: string[];
  illustration?: boolean;
  children: ReactNode;
  bare?: boolean;
}) {
  return (
    <figure className={`${width} my-12`}>
      <div className={bare ? "" : "rounded-xl border border-rule bg-surface p-4 md:p-6"}>{children}</div>
      <figcaption className="col mt-4 text-[14px] leading-5 text-text-2">
        <span className="mono mr-2 text-[12px] text-muted">Figure {n}.</span>
        {caption}
        <SourceLine sources={sources} illustration={illustration} />
      </figcaption>
    </figure>
  );
}

export function SourceLine({ sources, illustration }: { sources?: string[]; illustration?: boolean }) {
  if (illustration) {
    return <span className="mono mt-1 block text-[12px] text-muted">Illustration, not a result</span>;
  }
  if (!sources?.length) return null;
  return (
    <span className="mono mt-1 block text-[12px] leading-[18px] text-muted">
      Source:{" "}
      {sources.map((p, i) => (
        <span key={p}>
          {i > 0 && ", "}
          <SourceLink path={p} />
        </span>
      ))}{" "}
      @ {shortCommit}
    </span>
  );
}

/** Link to a repository file at the exported commit; build-only sources point to the derived export. */
export function SourceLink({ path }: { path: string }) {
  if (!isCommitted(path)) {
    return (
      <span>
        derived from {path} (not in git; sha256 in <a href={sourceUrl("web/public/data/manifest.json")}>manifest</a>)
      </span>
    );
  }
  return (
    <a href={sourceUrl(path)} className="text-muted">
      {path}
    </a>
  );
}
