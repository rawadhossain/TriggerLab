"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react-dom";

/**
 * A button that opens a small non-modal panel. Click, Enter or Space toggles it; Escape or a click
 * outside closes it and returns focus to the button. Hover opens it after 300 ms on pointer devices.
 */
export function Popover({
  label,
  children,
  className = "",
  panelLabel,
  hover = false,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  panelLabel: string;
  hover?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { refs, floatingStyles } = useFloating({
    open,
    placement: "bottom-start",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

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
      if (!btn.current?.contains(t) && !refs.floating.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, refs.floating]);

  const hoverProps = hover
    ? {
        onPointerEnter: (e: React.PointerEvent) => {
          if (e.pointerType !== "mouse") return;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setOpen(true), 300);
        },
        onPointerLeave: (e: React.PointerEvent) => {
          if (e.pointerType !== "mouse") return;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setOpen(false), 200);
        },
      }
    : {};

  return (
    <span className="relative inline" {...hoverProps}>
      <button
        ref={(el) => {
          btn.current = el;
          refs.setReference(el);
        }}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-p`}
        onClick={() => setOpen((o) => !o)}
        className={className}
      >
        {label}
      </button>
      {open && (
        <span
          ref={refs.setFloating}
          id={`${id}-p`}
          role="dialog"
          aria-label={panelLabel}
          style={floatingStyles}
          className="popover z-30 block w-max max-w-[min(360px,calc(100vw-32px))] rounded-xl border border-rule bg-surface p-3 text-left text-[13px] leading-5 text-text-2 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
        >
          {children}
        </span>
      )}
    </span>
  );
}
