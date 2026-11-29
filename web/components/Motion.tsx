"use client";

// Motion for the whole site, with CSS transitions and IntersectionObserver only (no animation
// library: it cost 48 KB of compressed script before first paint). Every component renders its
// final state on the server, so nothing is hidden before scripts run, and the reduced-motion rule
// in globals.css sets every transition to zero.
import { useEffect, useRef, useState, type ReactNode } from "react";

function prefersReduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Calls `onView` once, the first time the element enters the viewport (shrunk by `margin`). */
function useOnceInView(ref: React.RefObject<Element | null>, onView: () => void, margin = "0px") {
  const cb = useRef(onView);
  cb.current = onView;
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        cb.current();
      },
      { rootMargin: margin },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, margin]);
}

/**
 * Fades in and rises 12 px once, the first time it enters the viewport. Anything already on
 * screen at load stays as rendered, so there is no flash and no hidden server HTML.
 */
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (ref.current && !prefersReduced() && ref.current.getBoundingClientRect().top > window.innerHeight) setHidden(true);
  }, []);
  useOnceInView(ref, () => setHidden(false), "0px 0px -10% 0px");
  return (
    <div ref={ref} data-reveal="" data-hidden={hidden ? "" : undefined} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

/**
 * Counts the leading number of a display string (e.g. "11.919", "7 of 10") up from zero once, on
 * first view. The server HTML, the no-script view and print always hold the final string: the value
 * only drops to zero at the moment the count starts, after hydration, and only for numbers that were
 * below the fold at load (their card is still hidden by its Reveal then). Reduced motion never counts.
 */
export function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState(text);
  const belowFold = useRef(false);
  const raf = useRef(0);

  useEffect(() => {
    if (ref.current) belowFold.current = ref.current.getBoundingClientRect().top > window.innerHeight;
    return () => cancelAnimationFrame(raf.current);
  }, []);

  useOnceInView(ref, () => {
    const match = text.match(/^(−?)([\d,]*\.?\d+)/);
    if (!match || !belowFold.current || prefersReduced()) return;
    const target = Number(match[2].replace(/,/g, ""));
    const decimals = (match[2].split(".")[1] ?? "").length;
    const grouped = match[2].includes(",");
    const fmt = (v: number) => {
      const s = v.toFixed(decimals);
      return grouped ? Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : s;
    };
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      if (k < 1) {
        setShown(text.replace(match[0], match[1] + fmt(target * e)));
        raf.current = requestAnimationFrame(tick);
      } else setShown(text);
    };
    raf.current = requestAnimationFrame(tick);
  });

  return (
    <span ref={ref} data-countup="">
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

/** 2 px reading-progress line at the top of the page; a passive scroll listener sets its scale. */
export function ProgressLine() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (ref.current) ref.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <div ref={ref} aria-hidden className="fixed inset-x-0 top-0 z-40 h-[2px] origin-left scale-x-0 bg-fixed" />;
}
