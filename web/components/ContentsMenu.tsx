"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import type { TocItem } from "./Toc";
import { EASE } from "./Motion";

/** Contents as a header menu below 1680 px, where the margin list does not fit. */
export function ContentsMenu({ items, pages = [], current }: { items: TocItem[]; pages?: { href: string; label: string }[]; current?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const id = useId();
  const btn = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const still = useReducedMotion();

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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    panel.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (!items.length) return null;
  return (
    <div className="relative min-[1680px]:hidden">
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[14px] text-text-2 transition-[background-color,color,transform] duration-150 hover:bg-[var(--band)] hover:text-text active:scale-[0.98] active:bg-[var(--band)] md:min-h-9"
      >
        Contents
        <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            ref={panel}
            id={`${id}-menu`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: still ? 0 : 0.14, ease: EASE }}
            className="absolute right-0 z-40 mt-2 w-[min(300px,calc(100vw-32px))] rounded-xl border border-rule bg-surface p-2 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          >
            <nav aria-label="Contents">
              <ol className="flex flex-col">
                {items.map((i) => (
                  <li key={i.id}>
                    <a
                      href={`#${i.id}`}
                      onClick={() => setOpen(false)}
                      aria-current={active === i.id ? "location" : undefined}
                      className={`flex min-h-11 items-center rounded-xl px-3 text-[14px] no-underline transition-colors duration-150 md:min-h-9 ${
                        active === i.id ? "bg-[var(--band)] text-fixed" : "text-text-2 hover:bg-[var(--band)] hover:text-text"
                      }`}
                    >
                      {i.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            {pages.length > 0 && (
              <nav aria-label="Pages" className="mt-1 border-t border-rule pt-1 md:hidden">
                <ul className="flex flex-col">
                  {pages.map((p) => (
                    <li key={p.href}>
                      <a
                        href={p.href}
                        aria-current={current === p.href ? "page" : undefined}
                        className={`flex min-h-11 items-center rounded-lg px-3 text-[14px] no-underline transition-colors duration-150 ${
                          current === p.href ? "text-fixed" : "text-text-2 hover:bg-[var(--band)] hover:text-text"
                        }`}
                      >
                        {p.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
