import hardware from "@/public/data/hardware.json";
import boundacc from "@/public/data/boundacc.json";

export type Col<T> = { head: string; cell: (r: T) => React.ReactNode; align?: "left" | "right" };

/** ns as REPORT prints it: whole numbers without decimals, otherwise one decimal (52.782 -> 52.8). */
function ns(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function Table<T>({ caption, cols, rows, rowKey }: { caption: string; cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string }) {
  return (
    <>
      {/* Phones: one block per row, so no column is hidden behind a horizontal scroll. */}
      <ul className="flex flex-col md:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={rowKey(r)} className="border-b border-rule py-4 first:pt-0 last:border-b-0 last:pb-0">
            <p className="mb-2 text-[15px] leading-[22px] text-text">{cols[0].cell(r)}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {cols.slice(1).map((c) => (
                <div key={c.head} className="contents">
                  <dt className="text-[13px] leading-5 text-text-2">{c.head}</dt>
                  <dd className="mono text-right text-[13px] leading-5 text-text">{c.cell(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <table className="hidden w-full border-collapse text-[14px] leading-5 md:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-rule">
            {cols.map((c) => (
              <th key={c.head} scope="col" className={`pb-3 pr-4 align-bottom text-[13px] font-normal text-text-2 last:pr-0 ${c.align === "left" ? "text-left" : "text-right"}`}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-rule last:border-b-0">
              {cols.map((c) => (
                <td key={c.head} className={`py-3 pr-4 last:pr-0 ${c.align === "left" ? "text-left" : "mono text-right text-[13px]"}`}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

type Run = (typeof hardware.runs)[number];
const TREE_RUNS = ["p5_DP_main_5ns", "p5_DP_main_tree_5ns", "p5_DP_main_2p778ns", "p5_DP_main_tree_2p778ns", "p5_wide_5ns"];

export function TreeHardwareTable() {
  const rows = TREE_RUNS.map((id) => {
    const r = hardware.runs.find((x) => x.run === id);
    if (!r) throw new Error(`hardware.json: no run ${id}`);
    return r;
  });
  const name = (r: Run) => `${r.point === "wide" ? "wide (high-precision control)" : r.point}, ${r.score_stage}`;
  return (
    <Table<Run>
      caption="Latency and resources of trigger_top, sequential and tree score stage"
      rowKey={(r) => r.run}
      rows={rows}
      cols={[
        { head: "Run", align: "left", cell: (r) => <span>{name(r)}</span> },
        { head: "Clock [ns]", cell: (r) => r.clock_ns },
        { head: "Total latency [cycles / ns]", cell: (r) => `${r.latency_cycles} / ${ns(r.latency_ns)}` },
        { head: "Score stage [cycles]", cell: (r) => r.score_cycles },
        { head: "Resources (LUT / FF / DSP)", cell: (r) => `${r.synth_lut} / ${r.synth_ff} / ${r.synth_dsp}` },
        { head: "Timing margin WNS [ns] / Fmax [MHz]", cell: (r) => (r.route_wns_ns == null ? "synth only" : `${r.route_wns_ns} / ${r.route_fmax_mhz}`) },
      ]}
    />
  );
}

type BRun = (typeof boundacc.runs)[number];
const B_ORDER = ["DP_main", "DP_cal_ref", "DP_cal_boundacc", "DP_cal_wrapall"];
const B_NAME: Record<string, string> = {
  DP_main: "DP_main (reference design)",
  DP_cal_ref: "DP_cal (calibrated, training-sized)",
  DP_cal_boundacc: "DP_cal_boundacc (bounded accumulators)",
  DP_cal_wrapall: "DP_cal_wrapall (ablation, not a safe design)",
};

export function BoundaccTable() {
  const rows = B_ORDER.map((p) => {
    const r = boundacc.runs.find((x) => x.point === p);
    if (!r) throw new Error(`boundacc.json: no point ${p}`);
    return r;
  });
  return (
    <Table<BRun>
      caption="Reference model, tree score stage, 5 ns: network cycles, latency and resources"
      rowKey={(r) => r.point}
      rows={rows}
      cols={[
        { head: "Design point", align: "left", cell: (r) => <span className={r.point === "DP_cal_wrapall" ? "text-text-2" : ""}>{B_NAME[r.point]}</span> },
        { head: "Network latency [cycles]", cell: (r) => r.network_latency_cycles },
        { head: "Total latency [cycles / ns]", cell: (r) => `${r.latency_cycles} / ${ns(r.latency_ns)}` },
        { head: "Resources (LUT / FF / DSP)", cell: (r) => `${r.synth_LUT} / ${r.synth_FF} / ${r.synth_DSP}` },
        { head: "Timing margin WNS [ns] / Fmax [MHz]", cell: (r) => (r.route_WNS_ns == null ? "synth only" : `${r.route_WNS_ns} / ${r.route_fmax_mhz}`) },
      ]}
    />
  );
}
