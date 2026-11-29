import wrap from "@/public/data/wrap_examples.json";
import { minus } from "@/lib/data";

/** The collision with the largest score change in the precision study's wrap comparison (wrap_examples.json). */
export function WrappedEvent() {
  const e = wrap.events[0];
  const sample = e.sample === "aa" ? "AA" : e.sample === "tt" ? "TT" : "background";
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] leading-5 text-text-2">Float score</span>
          <span className="num mono text-[24px] leading-8 text-text md:text-[28px]">{e.float_score.toFixed(1)}</span>
        </div>
        <span aria-hidden className="pb-2 text-[14px] text-muted">after wrapping</span>
        <div className="flex flex-col gap-1">
          <span className="text-[13px] leading-5 text-text-2">Stored score</span>
          <span className="mono text-[24px] leading-8 text-warn md:text-[28px]">{e.fixed_score.toFixed(2)}</span>
        </div>
      </div>
      <p className="text-[14px] leading-5 text-text-2">
        One {sample} collision with {e.n_saturated_jets} saturated jets. Its score wraps from far above the threshold to far below it, so the
        trigger drops it. In this static comparison at the matched threshold, TT efficiency changes by{" "}
        <span className="num">{minus(wrap.tt_delta_pp_matched.toFixed(3))}</span> pp.
      </p>
    </div>
  );
}
