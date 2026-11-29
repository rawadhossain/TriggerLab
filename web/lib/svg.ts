// SVG coordinates are rounded to 0.01 px before they reach markup. Node (server render) and the
// browser can disagree in the last bit of Math.log/Math.pow, and a full-precision float in a path
// string then differs between the two renders, which React reports as a hydration mismatch.

/** Round a coordinate to 0.01 px. */
export function px(v: number): number {
  return Math.round(v * 100) / 100;
}

/** A d3 scale whose output is rounded with px(); its methods (domain, ticks, ...) are kept. */
export function rounded<S extends (v: number) => number>(scale: S): S {
  const f = ((v: number) => px(scale(v))) as S;
  return Object.assign(f, scale);
}

/** Integer exponent of a power-of-ten tick, safe against log10 rounding. */
export function exp10(t: number): number {
  return Math.round(Math.log10(t));
}
