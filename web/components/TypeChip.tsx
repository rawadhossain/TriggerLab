"use client";

import { useId, useState } from "react";

/** Parse an ap_fixed type string; throws on anything it does not understand. */
export function parseType(t: string) {
  const m = t.match(/^(ap_u?fixed)<(\d+),\s*(-?\d+)(?:,\s*(AP_\w+))?(?:,\s*(AP_\w+))?/);
  if (!m) throw new Error(`TypeChip: cannot parse "${t}"`);
  const [, kind, w, i, rounding = "AP_TRN", overflow = "AP_WRAP"] = m;
  const width = Number(w);
  const intBits = Number(i);
  return { kind, width, intBits, fracBits: width - intBits, rounding, overflow, signed: kind === "ap_fixed" };
}

/**
 * Signature detail: an ap_fixed type as a compact integer | fraction bar with its overflow mode.
 * The bit-by-bit cells and a plain description open on hover, keyboard focus or tap.
 */
export function TypeChip({ t }: { t: string }) {
  const p = parseType(t);
  const [open, setOpen] = useState(false);
  const id = useId();
  const sat = p.overflow === "AP_SAT";
  const desc = `${p.signed ? "signed" : "unsigned"}, ${p.intBits} integer bits, ${p.fracBits} fraction bits, ${
    p.rounding === "AP_RND" ? "rounding to nearest" : "truncation"
  }, ${sat ? "saturating" : "wrapping"} on overflow`;
  return (
    <span className="relative inline-block align-middle">
      <button
        type="button"
        aria-expanded={open}
        aria-describedby={`${id}-d`}
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-left md:min-h-7"
      >
        <span aria-hidden className="inline-flex h-[11px] items-stretch overflow-hidden rounded-[2px] border border-text-2/60">
          <span className="block bg-text-2/60" style={{ width: Math.max(6, p.intBits * 3) }} />
          <span className="block w-px bg-text" />
          <span className="block" style={{ width: Math.max(4, p.fracBits * 3) }} />
        </span>
        <span className="mono whitespace-nowrap text-[12px] leading-4 text-text-2">
          {p.kind}&lt;{p.width},{p.intBits}&gt; <span className="text-muted">{sat ? "S" : "W"}</span>
        </span>
      </button>
      <span
        id={`${id}-d`}
        role="tooltip"
        className={`absolute top-full left-0 z-20 mt-1 w-[260px] rounded-lg border border-rule bg-surface p-3 text-[12px] leading-[18px] text-text-2 shadow-[0_8px_24px_rgba(0,0,0,0.08)] ${
          open ? "block" : "sr-only"
        }`}
      >
        <span aria-hidden className="mb-2 flex flex-wrap items-center gap-px">
          {Array.from({ length: p.intBits }, (_, k) => (
            <span key={`i${k}`} className="block h-[10px] w-[6px] rounded-[1px] bg-text-2/70" />
          ))}
          <span className="mx-[2px] block h-[14px] w-px bg-text" />
          {Array.from({ length: p.fracBits }, (_, k) => (
            <span key={`f${k}`} className="block h-[10px] w-[6px] rounded-[1px] border border-text-2/70" />
          ))}
        </span>
        <span className="mono block break-all text-text">{t}</span>
        <span className="block">{desc}</span>
      </span>
    </span>
  );
}
