"use client";

import { useEffect, useState } from "react";

export type TocItem = { id: string; title: string };

/** The section whose top last passed 30% of the viewport height; both contents lists share it. */
export function useActiveSection(items: TocItem[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let cur: string | null = null;
      for (const i of items) {
        const el = document.getElementById(i.id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.3) cur = i.id;
      }
      setActive(cur);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);
  return active;
}

/** Sticky contents in the left margin on wide screens; a disclosure at the top otherwise. */
export function Toc({ items }: { items: TocItem[] }) {
  const active = useActiveSection(items);
  return (
    <nav aria-label="Contents" className="fixed top-24 left-6 hidden w-[176px] min-[1680px]:block">
      <p className="mb-3 text-[13px] leading-5 text-muted">Contents</p>
      <ol className="flex flex-col gap-1">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "location" : undefined}
              className={`block border-l py-1 pl-3 text-[13px] leading-[18px] no-underline transition-colors duration-150 ${
                active === i.id ? "border-fixed text-fixed" : "border-rule text-text-2 hover:text-text"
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
