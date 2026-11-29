import type { ReactNode } from "react";
import { Toc, type TocItem } from "./Toc";
import { ThemeToggle } from "./ThemeToggle";
import { manifest, shortCommit, sourceUrl } from "@/lib/data";

const NAV = [
  { href: "/sweep/", label: "Precision sweep" },
  { href: "/engines/", label: "Engines" },
  { href: "/robustness/", label: "Model robustness" },
];

/** Header, contents, footer and theme switch shared by every page. */
export function SiteShell({ toc, current, children }: { toc: TocItem[]; current?: string; children: ReactNode }) {
  const link = "mono inline-flex min-h-11 items-center px-2 text-[12px] no-underline md:min-h-8";
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="full flex min-h-16 flex-wrap items-center justify-between gap-x-4 px-4 md:px-8">
        <a href="/" className="inline-flex min-h-11 items-center text-[16px] font-medium text-text no-underline">
          TriggerLab
        </a>
        <nav className="flex items-center" aria-label="Site">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              aria-current={current === n.href ? "page" : undefined}
              className={`${link} ${current === n.href ? "text-text" : "text-text-2 hover:text-text"}`}
            >
              {n.label}
            </a>
          ))}
          <ThemeToggle />
        </nav>
      </header>
      <Toc items={toc} />
      <main id="main">{children}</main>
      <footer className="full mt-24 border-t border-rule px-4 py-10 text-[13px] leading-5 text-muted md:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="font-medium text-text">TriggerLab</span>
            <a href={manifest.repository} className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
              Source code
            </a>
            <a href={sourceUrl("docs/REPORT.md")} className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
              Research report
            </a>
            <a href="https://doi.org/10.5281/zenodo.17399948" className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
              Dataset &amp; references
            </a>
            <a href="/#reproduce" className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
              Reproduction
            </a>
          </div>
          <span className="mono inline-flex min-h-11 items-center gap-1 text-[12px] md:min-h-0">
            Data exported at{" "}
            <a href={sourceUrl("web/public/data/manifest.json")} className="inline-flex min-h-11 items-center text-muted hover:text-text md:min-h-0">
              {shortCommit}
            </a>
          </span>
        </div>
      </footer>
    </>
  );
}

/** A titled section whose body column follows the prose rules. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="section px-4 md:px-8" aria-labelledby={`${id}-h`}>
      <div className="prose">
        <h2 id={`${id}-h`}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

/** Title block of a deep-dive page. */
export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <div className="col px-4 pt-8 md:px-0 md:pt-14">
      <p className="mono mb-4 text-[12px] leading-4 text-muted">{eyebrow}</p>
      <h1 className="font-serif text-[34px] leading-[40px] font-normal tracking-[-0.015em] text-balance md:text-[42px] md:leading-[48px]">{title}</h1>
      <div className="mt-5 text-[18px] leading-[28px] text-text-2 md:text-[19px] md:leading-[30px] [&_p]:mb-3">{children}</div>
    </div>
  );
}
