import { h, minus } from "@/lib/data";

/** The only way a result number enters the copy: headline.json display string, by key. */
export function Num({ k }: { k: string }) {
  const e = h(k);
  return (
    <span className="num" title={`Source: ${e.source}`}>
      {minus(e.display)}
    </span>
  );
}
