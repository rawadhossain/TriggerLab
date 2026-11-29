"use client";

// Motion for the whole site: LazyMotion with the small `domAnimation` feature set and `m` elements
// only. MotionConfig honours prefers-reduced-motion, and every component below also renders its
// final state on the server so nothing is hidden before JavaScript runs.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LazyMotion, MotionConfig, m, useInView, useReducedMotion } from "motion/react";

const loadFeatures = () => import("@/lib/motion-features").then((r) => r.default);

export const EASE = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user" transition={{ ease: EASE, duration: 0.5 }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

/**
 * Fades in and rises 12 px once, the first time it enters the viewport. Anything already on
 * screen at load stays as rendered, so there is no flash and no hidden server HTML.
 */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduced = useReducedMotion();
  const [state, setState] = useState<"shown" | "hidden">("shown");
  useEffect(() => {
    if (reduced || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (r.top > window.innerHeight) setState("hidden");
  }, [reduced]);
  useEffect(() => {
    if (inView) setState("shown");
  }, [inView]);
  return (
    <m.div
      ref={ref}
      className={className}
      initial={false}
      animate={state}
      variants={{ hidden: { opacity: 0, y: 12, transition: { duration: 0 } }, shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE, delay } } }}
    >
      {children}
    </m.div>
  );
}

/**
 * Counts the leading number of a display string (e.g. "11.919", "7 of 10", "105 to 50") up from
 * zero once, on first view. Server render and reduced motion show the final string.
 */
export function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(text);
  const started = useRef(false);
  const match = text.match(/^(−?)([\d,]*\.?\d+)/);

  useEffect(() => {
    if (reduced || !match || !ref.current) return;
    // Only count numbers that start below the fold, so the first paint never changes.
    if (ref.current.getBoundingClientRect().top <= window.innerHeight) {
      started.current = true;
      return;
    }
    setShown(text.replace(match[0], match[1] + "0"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useEffect(() => {
    if (!inView || started.current || reduced || !match) return;
    started.current = true;
    const target = Number(match[2].replace(/,/g, ""));
    const decimals = (match[2].split(".")[1] ?? "").length;
    const grouped = match[2].includes(",");
    const fmt = (v: number) => {
      const s = v.toFixed(decimals);
      return grouped ? Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : s;
    };
    // A small tween on the same easing curve; motion's animate() would add its full engine here.
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      if (k < 1) {
        setShown(text.replace(match[0], match[1] + fmt(target * e)));
        raf = requestAnimationFrame(tick);
      } else setShown(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduced]);

  return (
    <span ref={ref}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

/** Hover lifts 2 px, press settles back; no shadows. Used for cards and buttons that are links. */
export function Lift({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <m.a href={href} className={className} whileHover={{ y: -2 }} whileTap={{ y: 0, scale: 0.99 }} transition={{ duration: 0.15, ease: EASE }}>
      {children}
    </m.a>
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
