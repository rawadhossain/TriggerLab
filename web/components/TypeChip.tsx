/** Parse an ap_fixed type string; throws on anything it does not understand. */
export function parseType(t: string) {
  const m = t.match(/^(ap_u?fixed)<(\d+),\s*(-?\d+)(?:,\s*(AP_\w+))?(?:,\s*(AP_\w+))?/);
  if (!m) throw new Error(`TypeChip: cannot parse "${t}"`);
  const [, kind, w, i, rounding = "AP_TRN", overflow = "AP_WRAP"] = m;
  const width = Number(w);
  const intBits = Number(i);
  return { kind, width, intBits, fracBits: width - intBits, rounding, overflow, signed: kind === "ap_fixed" };
}

/** One run of bit cells; above 20 bits in total the cells group in fours. */
function Cells({ n, filled, group, fromEnd }: { n: number; filled: boolean; group: boolean; fromEnd: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-[2px]">
      {Array.from({ length: n }, (_, k) => {
        // Integer cells group from the binary point leftwards, fraction cells rightwards.
        const pos = fromEnd ? n - k : k;
        const gap = group && k > 0 && pos % 4 === 0;
        return (
          <span
            key={k}
            className={`block h-[22px] w-4 rounded-[2px] ${filled ? "bg-text-2/35" : "border border-text-2/70"} ${gap ? "ml-1" : ""}`}
          />
        );
      })}
    </span>
  );
}

/**
 * Signature detail: an ap_fixed type drawn as its bits. Integer bits are filled, fraction bits
 * outlined, with a gap at the binary point; overflow and rounding modes are written out as words.
 */
export function TypeChip({ t }: { t: string }) {
  const p = parseType(t);
  const sat = p.overflow === "AP_SAT";
  const group = p.width > 20;
  const desc = `${t}: ${p.signed ? "signed" : "unsigned"}, ${p.intBits} integer bits, ${p.fracBits} fraction bits, ${
    p.rounding === "AP_RND" ? "rounds to nearest" : "truncates"
  }, ${sat ? "saturates" : "wraps"} on overflow`;
  return (
    <span role="img" aria-label={desc} title={t} className="inline-flex max-w-full flex-col gap-1 align-middle">
      <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-1">
        <Cells n={Math.max(0, p.intBits)} filled group={group} fromEnd />
        <span aria-hidden className="mx-[1px] block h-[26px] w-px bg-text" />
        <Cells n={Math.max(0, p.fracBits)} filled={false} group={group} fromEnd={false} />
      </span>
      <span className="text-[13px] leading-5 text-text-2">
        {p.intBits} integer, {p.fracBits} fraction bits · {p.rounding === "AP_RND" ? "rounds to nearest" : "truncates"} · {sat ? "saturates" : "wraps"}
      </span>
    </span>
  );
}
