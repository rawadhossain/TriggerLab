import type { ReactNode } from "react";
import { Toc, type TocItem } from "./Toc";
import { ThemeToggle } from "./ThemeToggle";
import { ContentsMenu } from "./ContentsMenu";
import { ProgressLine } from "./Motion";
import { latestUrl, manifest, shortCommit, sourceUrl } from "@/lib/data";

const SOCIAL = [
  {
    href: "https://github.com/rawadhossain",
    label: "GitHub",
    path: "M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z",
  },
  {
    href: "https://linkedin.com/in/rawadhossain",
    label: "LinkedIn",
    path: "M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z",
  },
  {
    href: "mailto:rawad.hossain00@gmail.com",
    label: "Email",
    path: "M2 4h20a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 2v.4l10 6.25L22 6.4V6H2Zm20 2.75-9.47 5.92a1 1 0 0 1-1.06 0L2 8.75V18h20V8.75Z",
  },
];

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
          <a href={latestUrl("docs/REPORT.md")} className="inline-flex min-h-11 items-center text-text-2 hover:text-text md:min-h-0">
            Report
          </a>
          <span aria-hidden>·</span>
          <span>
            Data exported at{" "}
            <a href={sourceUrl("web/public/data/manifest.json")} className="mono text-text-2 hover:text-text">
              {shortCommit}
            </a>
          </span>
          <span className="-ml-[14px] flex items-center gap-1 md:ml-auto">
            {SOCIAL.map((l) => (
              <a
                key={l.label}
                href={l.href}
                aria-label={l.label}
                title={l.label}
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-text-2 transition-colors duration-150 hover:text-text md:min-h-8 md:min-w-8"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden>
                  <path d={l.path} fillRule="evenodd" />
                </svg>
              </a>
            ))}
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
