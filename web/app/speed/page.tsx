import type { Metadata } from "next";
import engines from "@/public/data/engines.json";
import hardware from "@/public/data/hardware.json";
import { Figure } from "@/components/Figure";
import { Num } from "@/components/Num";
import { Named } from "@/components/Named";
import { ThroughputChart } from "@/components/ThroughputChart";
import { BoundaccTable, Table, TreeHardwareTable } from "@/components/HardwareTable";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { designName } from "@/lib/names";

export const metadata: Metadata = {
  title: "Speed and hardware · TriggerLab",
  description: "Throughput of the three timed implementations in the comparison chain, and FPGA synthesis estimates for the chain and tree score stages.",
};

const TOC = [
  { id: "paths", title: "Three timed implementations" },
  { id: "gpu", title: "GPU kernel against GPU end to end" },
  { id: "chain-tree", title: "Chain and tree score stages" },
  { id: "bounded", title: "Bounded accumulators" },
  { id: "runs", title: "Every synthesis run" },
  { id: "modules", title: "Network and score stage" },
];

type Run = (typeof hardware.runs)[number];

/** Plain label for one synthesis run: design, score stage form, clock. */
function runLabel(r: Run): string {
  if (r.point === "wide") return `Wide control, ${r.score_stage === "tree" ? "tree" : "chain"}`;
  return `${designName(r.point)}, ${r.score_stage === "tree" ? "tree" : "chain"}, ${r.clock_ns} ns clock`;
}

const ns = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const synthOnly = "synthesis only";

export default function SpeedPage() {
  return (
    <SiteShell toc={TOC} current="/speed/">
      <PageIntro title="How fast each implementation runs, and what the hardware costs">
        <p>
          Of the configurations I timed, the integer emulation on the GPU is the fastest, both with and without memory copies. These are
          measurements on one laptop, so they
          compare implementations with each other, they are not FPGA throughput. One evaluation runs the 25 to 2 to 25 network and the score for
          one collision in the reference design.
        </p>
        <p>
          The second half gives every synthesis run I made. For the reference design at a 5 ns clock, the tree score stage brings the estimated trigger
          latency to <Num k="tree_latency_ns" /> ns, from <Num k="seq_latency_ns" /> ns. These are synthesis estimates, nothing ran on hardware.
        </p>
      </PageIntro>

      <Section id="paths" title="Three timed implementations">
        <p>
          I timed three of the five implementations in the comparison chain, in six configurations that all produce the same scores. Python with
          the hls4ml network is the reference. The ROOT C++ engine streams the collisions with one thread or a 24-thread pool. The integer
          emulation reproduces the fixed-point arithmetic with 64-bit integers, on one CPU thread or on a GPU.
        </p>
        <Figure
          n={1}
          width="wide"
          title="Evaluations per second."
          caption={`Log scale, reference design, measured on one laptop (${engines.machine.cpu}; ${engines.machine.gpu}).`}
          sources={["results/cpp_engine/throughput.json", "results/integer_emulation/throughput.json"]}
        >
          <ThroughputChart />
        </Figure>
      </Section>

      <Section id="gpu" title="Why the GPU kernel is faster than the GPU end to end">
        <p>
          The network is tiny, so moving collisions between CPU and GPU memory takes longer than the arithmetic. Counting the copies, the GPU
          reaches <Num k="gpu_e2e_evals_per_s" /> evaluations per second; the kernel alone reaches <Num k="gpu_kernel_evals_per_s" />.
        </p>
      </Section>

      <Section id="chain-tree" title="Chain and tree score stages">
        <p>
          The reference design with the score accumulator as a 25-step chain and as a tree, at two clock periods, next to the wide control. Both
          forms give the same scores.
        </p>
        <Figure
          n={2}
          width="full"
          title="Synthesis estimates for the chain and the tree."
          caption="Out-of-context estimates for the whole trigger: HLS latency, logic after synthesis, and timing margin after place and route."
          sources={["results/hardware_flow/synth_summary.csv", "results/hardware_flow/vivado_summary.csv"]}
        >
          <TreeHardwareTable />
        </Figure>
      </Section>

      <Section id="bounded" title="Bounded accumulators">
        <p>
          The reference model only, with the tree score stage at a 5 ns clock: the training-sized design, the same design with bounded wrapping
          accumulators, the reference design, and an all-wrapping version that is not safe to use.
        </p>
        <Figure
          n={3}
          width="full"
          title="Saturating accumulators against bounded accumulators."
          caption="Network cycles, total latency, logic after synthesis and timing margin after place and route."
          sources={["results/robustness_study/dpcal_hw.csv"]}
        >
          <BoundaccTable />
        </Figure>
      </Section>

      <Section id="runs" title="Every synthesis run">
        <p>
          HLS C synthesis and Vivado out-of-context synthesis on an AMD {hardware.part}, with place and route where a timing margin is given. These
          are tool estimates for the network and score together, and inputs and outputs are not constrained.
        </p>
        <Figure
          n={4}
          width="full"
          title="Latency and resources of every run."
          caption="Latency from HLS; lookup tables (LUT), flip-flops (FF) and DSP blocks after Vivado synthesis; timing margin (WNS) and maximum clock after place and route."
          sources={["results/hardware_flow/synth_summary.csv", "results/hardware_flow/vivado_summary.csv"]}
        >
          <Table<Run>
            caption="Every synthesis run"
            rowKey={(r) => r.run}
            rows={hardware.runs}
            cols={[
              { head: "Run", align: "left", cell: (r) => <Named id={r.run} name={runLabel(r)} showId /> },
              { head: "Latency (cycles)", cell: (r) => r.latency_cycles },
              { head: "Latency (ns)", cell: (r) => ns(r.latency_ns) },
              { head: "LUT", cell: (r) => r.synth_lut },
              { head: "FF", cell: (r) => r.synth_ff },
              { head: "DSP", cell: (r) => r.synth_dsp },
              { head: "WNS (ns)", cell: (r) => (r.route_wns_ns == null ? synthOnly : r.route_wns_ns) },
              { head: "Fmax (MHz)", cell: (r) => (r.route_fmax_mhz == null ? synthOnly : r.route_fmax_mhz) },
            ]}
          />
        </Figure>
      </Section>

      <Section id="modules" title="Network and score stage">
        <p>
          The same runs split into the network module and the score stage, after Vivado synthesis. In the reference design, the tree shrinks the
          score stage and the network module is almost unchanged.
        </p>
        <Figure
          n={5}
          width="full"
          title="Resources by module."
          caption="Vivado post-synthesis hierarchy: the whole trigger, the network and the score stage."
          sources={["results/hardware_flow/vivado_hierarchy.csv"]}
        >
          <ModuleTable />
        </Figure>
      </Section>
    </SiteShell>
  );
}


const PART_ORDER = ["top", "network", "score"];
const PART_NAME: Record<string, string> = { top: "whole trigger", network: "network", score: "score stage" };

/** One block per run: the run name once, then its three parts. */
function ModuleTable() {
  const runs = [...new Set(hardware.modules.map((m) => m.run))];
  const cell = "num mono py-2 pr-4 text-right text-[13px] whitespace-nowrap last:pr-0";
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" role="region" aria-label="Resources by module" tabIndex={0}>
      <table className="w-full min-w-[560px] border-collapse text-[14px] leading-5">
        <caption className="sr-only">Resources by module, grouped by run</caption>
        <thead>
          <tr className="border-b border-rule text-[13px] text-text-2">
            <th scope="col" className="pb-3 text-left font-normal">Run</th>
            <th scope="col" className="pb-3 text-left font-normal">Part</th>
            <th scope="col" className="pr-4 pb-3 text-right font-normal">LUT</th>
            <th scope="col" className="pr-4 pb-3 text-right font-normal">FF</th>
            <th scope="col" className="pb-3 text-right font-normal">DSP</th>
          </tr>
        </thead>
        {runs.map((run) => {
          const r = hardware.runs.find((x) => x.run === run)!;
          const parts = PART_ORDER.map((p) => hardware.modules.find((m) => m.run === run && m.part === p)!).filter(Boolean);
          return (
            <tbody key={run} className="border-b border-rule last:border-b-0">
              {parts.map((m, i) => (
                <tr key={m.part}>
                  {i === 0 && (
                    <th scope="rowgroup" rowSpan={parts.length} className="py-2 pr-4 text-left align-top font-normal">
                      <Named id={run} name={runLabel(r)} showId />
                    </th>
                  )}
                  <td className={`py-2 pr-4 text-left ${m.part === "top" ? "text-text" : "text-text-2"}`}>{PART_NAME[m.part]}</td>
                  <td className={cell}>{m.LUT}</td>
                  <td className={cell}>{m.FF}</td>
                  <td className={cell}>{m.DSP}</td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
