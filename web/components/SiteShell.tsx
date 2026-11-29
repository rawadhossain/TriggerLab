import type { ReactNode } from "react";
import { Toc, type TocItem } from "./Toc";
import { ThemeToggle } from "./ThemeToggle";
import { ContentsMenu } from "./ContentsMenu";
import { ProgressLine } from "./Motion";
import { manifest, shortCommit, sourceUrl } from "@/lib/data";

const NAV = [
  { href: "/precision/", label: "Precision study" },
  { href: "/speed/", label: "Speed and hardware" },
  { href: "/robustness/", label: "Ten-model study" },
];

/** Header, contents, footer and theme switch shared by every page. */
export function SiteShell({ toc, current, children }: { toc: TocItem[]; current?: string; children: ReactNode }) {
  const link = "min-h-11 items-center px-2 text-[14px] no-underline md:min-h-8";
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-rule bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] backdrop-blur-md backdrop-saturate-150">
        <div className="full flex min-h-16 flex-wrap items-center justify-between gap-x-4 px-4 md:px-8">
          <a href="/" className="inline-flex min-h-11 items-center text-[16px] font-medium text-text no-underline transition-opacity duration-150 hover:opacity-80">
            TriggerLab
          </a>
          <nav className="flex items-center gap-1" aria-label="Site">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                aria-current={current === n.href ? "page" : undefined}
                className={`${link} hidden rounded-xl transition-[background-color,color,transform] duration-150 hover:-translate-y-0.5 active:translate-y-0 md:inline-flex ${current === n.href ? "bg-[var(--band)]/55 text-fixed" : "text-text-2 hover:bg-[var(--band)] hover:text-text"}`}
              >
                {n.label}
              </a>
            ))}
            <ContentsMenu items={toc} pages={NAV} current={current} />
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <ProgressLine />
      <Toc items={toc} />
      <main id="main">{children}</main>
      <footer className="full mt-32 border-t border-rule px-4 py-10 text-[13px] leading-5 text-muted md:px-8">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-text">TriggerLab</span>
          <span aria-hidden>·</span>
          <span>An independent study on CMS 2016 Open Data</span>
          <span aria-hidden>·</span>
          <a href={manifest.repository} className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
            Source code
          </a>
          <span aria-hidden>·</span>
          <a href={sourceUrl("docs/REPORT.md")} className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
            Report
          </a>
          <span aria-hidden>·</span>
          <span>
            Data exported at{" "}
            <a href={sourceUrl("web/public/data/manifest.json")} className="mono text-text-2 hover:text-text">
              {shortCommit}
            </a>
          </span>
        </p>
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
export function PageIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="col px-4 pt-10 md:px-0 md:pt-16">
      <h1 className="h1">{title}</h1>
      <div className="mt-6 text-[17px] leading-[28px] text-text-2 md:text-[18px] md:leading-[30px] [&_p]:mb-4">{children}</div>
    </div>
  );
}

/** A chapter of the home page: h2 in the reading column, then its body. */
export function Chapter({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="full px-4 pt-20 md:px-8 md:pt-32" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="h2 col mb-6">
        {title}
      </h2>
      <div className="prose max-w-none">{children}</div>
    </section>
  );
}
