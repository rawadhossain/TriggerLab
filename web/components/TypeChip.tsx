/** Signature detail: an ap_fixed type drawn as integer | fraction bit cells with its overflow mode. */
export function TypeChip({ t, label }: { t: string; label?: string }) {
  const m = t.match(/^(ap_u?fixed)<(\d+),\s*(-?\d+)(?:,\s*(AP_\w+))?(?:,\s*(AP_\w+))?/);
  if (!m) throw new Error(`TypeChip: cannot parse "${t}"`);
  const [, kind, w, i, rounding = "AP_TRN", overflow = "AP_WRAP"] = m;
  const width = Number(w);
  const intBits = Number(i);
  const fracBits = width - intBits;
  const sat = overflow === "AP_SAT";
  const signed = kind === "ap_fixed";
  const short = `${kind}<${width},${intBits}>`;
  const desc = `${t}: ${signed ? "signed" : "unsigned"}, ${intBits} integer bits, ${fracBits} fraction bits, ${
    rounding === "AP_RND" ? "rounding to nearest" : "truncation"
  }, ${sat ? "saturating" : "wrapping"}`;
  return (
    <span className="inline-flex items-center gap-2 align-middle" role="img" aria-label={label ? `${label}: ${desc}` : desc} title={desc}>
      <span aria-hidden className="inline-flex items-center gap-px">
        {Array.from({ length: intBits }, (_, k) => (
          <span key={`i${k}`} className="block h-[11px] w-[5px] rounded-[1px] bg-text-2/70" />
        ))}
        <span className="mx-[2px] block h-[15px] w-px bg-text" />
        {Array.from({ length: fracBits }, (_, k) => (
          <span key={`f${k}`} className="block h-[11px] w-[5px] rounded-[1px] border border-text-2/70" />
        ))}
      </span>
      <span aria-hidden className="mono whitespace-nowrap text-[12px] leading-4 text-text-2">
        {short} <span className="text-muted">{sat ? "S" : "W"}</span>
      </span>
    </span>
  );
}
