import { designName } from "@/lib/names";

/** Plain name; deep-dive tables pass showId to add the internal identifier as a small secondary label. */
export function Named({ id, name, showId = false }: { id: string; name?: string; showId?: boolean }) {
  return (
    <span>
      {name ?? designName(id)}
      {showId && <span className="mono ml-1.5 text-[12px] whitespace-nowrap text-muted">{id}</span>}
    </span>
  );
}
