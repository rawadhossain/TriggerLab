import hardware from "@/public/data/hardware.json";
import boundacc from "@/public/data/boundacc.json";
import { Named } from "./Named";

export type Col<T> = { head: string; cell: (r: T) => React.ReactNode; align?: "left" | "right" };

/** ns as REPORT prints it: whole numbers without decimals, otherwise one decimal (52.782 -> 52.8). */
function ns(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/**
 * Data table. Numbers right-aligned in tabular figures. On narrow screens the table scrolls inside
 * its frame and the first column stays in place, so no column is dropped.
 */
export function Table<T>({ caption, cols, rows, rowKey }: { caption: string; cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full min-w-[640px] border-collapse text-[14px] leading-5">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-rule">
            {cols.map((c, i) => (
              <th
                key={c.head}
                scope="col"
                className={`pr-4 pb-3 align-bottom text-[13px] leading-[18px] font-normal text-text-2 last:pr-0 ${c.align === "left" ? "text-left" : "text-right"} ${
                  i === 0 ? "sticky left-0 z-[1] bg-bg" : ""
                }`}
              >
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-rule last:border-b-0">
              {cols.map((c, i) => {
                const v = c.cell(r);
                // Numbers never break; a word note such as "synthesis only" may, so the table fits sooner.
                const words = typeof v === "string" && /[a-z]{3}/i.test(v);
                return (
                  <td
                    key={c.head}
                    className={`py-3 pr-4 align-top last:pr-0 ${c.align === "left" ? "text-left" : `mono text-right text-[13px] ${words ? "" : "num whitespace-nowrap"}`} ${
                      i === 0 ? "sticky left-0 z-[1] min-w-[180px] bg-bg" : ""
                    }`}
                  >
                    {v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Run = (typeof hardware.runs)[number];
const TREE_RUNS = ["p5_DP_main_5ns", "p5_DP_main_tree_5ns", "p5_DP_main_2p778ns", "p5_DP_main_tree_2p778ns", "p5_wide_5ns"];
const synthOnly = "synthesis only";

export function TreeHardwareTable() {
  const rows = TREE_RUNS.map((id) => {
    const r = hardware.runs.find((x) => x.run === id);
    if (!r) throw new Error(`hardware.json: no run ${id}`);
    return r;
  });
  return (
    <Table<Run>
      caption="Latency and resources of the whole trigger, chain and tree score stage"
      rowKey={(r) => r.run}
      rows={rows}
      cols={[
        { head: "Design, score stage", align: "left", cell: (r) => <span className="flex flex-col"><Named id={r.point} showId /><span className="text-[13px] text-text-2">{r.score_stage === "tree" ? "tree" : "chain"}</span></span> },
        { head: "Clock (ns)", cell: (r) => r.clock_ns },
        { head: "Latency (cycles)", cell: (r) => r.latency_cycles },
        { head: "Latency (ns)", cell: (r) => ns(r.latency_ns) },
        { head: "Score stage (cycles)", cell: (r) => r.score_cycles },
        { head: "LUT", cell: (r) => r.synth_lut },
        { head: "FF", cell: (r) => r.synth_ff },
        { head: "DSP", cell: (r) => r.synth_dsp },
        { head: "WNS (ns)", cell: (r) => (r.route_wns_ns == null ? synthOnly : r.route_wns_ns) },
        { head: "Fmax (MHz)", cell: (r) => (r.route_fmax_mhz == null ? synthOnly : r.route_fmax_mhz) },
      ]}
    />
  );
}

type BRun = (typeof boundacc.runs)[number];
const B_ORDER = ["DP_main", "DP_cal_ref", "DP_cal_boundacc", "DP_cal_wrapall"];

export function BoundaccTable() {
  const rows = B_ORDER.map((p) => {
    const r = boundacc.runs.find((x) => x.point === p);
    if (!r) throw new Error(`boundacc.json: no point ${p}`);
    return r;
  });
  return (
    <Table<BRun>
      caption="Reference model, tree score stage, 5 ns clock: network cycles, latency and resources"
      rowKey={(r) => r.point}
      rows={rows}
      cols={[
        {
          head: "Design",
          align: "left",
          cell: (r) => (
            <span className="flex flex-col">
              <Named id={r.point} showId />
              {r.point === "DP_cal_wrapall" && <span className="text-[13px] text-text-2">not a safe design</span>}
            </span>
          ),
        },
        { head: "Network (cycles)", cell: (r) => r.network_latency_cycles },
        { head: "Latency (cycles)", cell: (r) => r.latency_cycles },
        { head: "Latency (ns)", cell: (r) => ns(r.latency_ns) },
        { head: "LUT", cell: (r) => r.synth_LUT },
        { head: "FF", cell: (r) => r.synth_FF },
        { head: "DSP", cell: (r) => r.synth_DSP },
        { head: "WNS (ns)", cell: (r) => (r.route_WNS_ns == null ? synthOnly : r.route_WNS_ns) },
        { head: "Fmax (MHz)", cell: (r) => (r.route_fmax_mhz == null ? synthOnly : r.route_fmax_mhz) },
      ]}
    />
  );
}
