"use client";

import { useEffect, useState } from "react";

export type TocItem = { id: string; title: string };

/** Sticky contents in the left margin on wide screens; a disclosure at the top otherwise. */
export function Toc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((e) => obs.observe(e));
    return () => obs.disconnect();
  }, [items]);

  return (
    <nav aria-label="Contents" className="fixed top-24 left-6 hidden w-[176px] min-[1400px]:block">
      <p className="mono mb-3 text-[12px] leading-4 text-muted">Contents</p>
      <ol className="flex flex-col gap-1">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "location" : undefined}
              className={`block border-l py-1 pl-3 text-[13px] leading-[18px] no-underline transition-colors duration-150 ${
                active === i.id ? "border-fixed text-text" : "border-rule text-text-2 hover:text-text"
              }`}
            >
              {i.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
