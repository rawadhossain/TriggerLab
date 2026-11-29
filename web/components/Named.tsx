import { designName } from "@/lib/names";

/** Plain name with the internal identifier as a small secondary label. */
export function Named({ id, name }: { id: string; name?: string }) {
  return (
    <span>
      {name ?? designName(id)}
      <span className="mono ml-1.5 text-[12px] whitespace-nowrap text-muted">{id}</span>
    </span>
  );
}
