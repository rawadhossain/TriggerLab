import type { Metadata } from "next";
import engines from "@/public/data/engines.json";
import hardware from "@/public/data/hardware.json";
import { Figure } from "@/components/Figure";
import { Num } from "@/components/Num";
import { Named } from "@/components/Named";
import { ThroughputChart } from "@/components/ThroughputChart";
import { Table } from "@/components/HardwareTable";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { designName } from "@/lib/names";

export const metadata: Metadata = {
  title: "Speed and hardware · TriggerLab",
  description: "Software throughput of four bit-exact implementations and FPGA synthesis estimates for the chain and tree score stages.",
};

const TOC = [
  { id: "paths", title: "Six ways to compute the same scores" },
  { id: "gpu", title: "GPU kernel and end to end" },
  { id: "runs", title: "Every synthesis run" },
  { id: "modules", title: "Network and score stage" },
];

type Run = (typeof hardware.runs)[number];
type Mod = (typeof hardware.modules)[number];

/** Plain label for one synthesis run: design, score stage form, clock. */
function runLabel(r: Run): string {
  if (r.point === "wide") return `Wide control, ${r.score_stage === "tree" ? "tree" : "chain"}`;
  return `${designName(r.point)}, ${r.score_stage === "tree" ? "tree" : "chain"}, ${r.clock_ns} ns clock`;
}

const ns = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const synthOnly = "synthesis only";

export default function SpeedPage() {
  const runOf = (id: string) => {
    const r = hardware.runs.find((x) => x.run === id);
    if (!r) throw new Error(`hardware.json: no run ${id}`);
    return r;
  };
  return (
    <SiteShell toc={TOC} current="/speed/">
      <PageIntro title="How fast each implementation runs, and what the hardware costs">
        <p>
          One evaluation runs the 25 to 2 to 25 network and the score for one collision in the reference design. These are software measurements
          on one laptop, so they compare implementations with each other; they are not FPGA throughput. The second half gives every synthesis run
          I made.
        </p>
      </PageIntro>

      <Section id="paths" title="Six ways to compute the same scores">
        <p>
          All six produce the same scores. Python with the hls4ml network is the reference; the ROOT C++ engine streams the collisions with one
          thread or a 24-thread pool; the integer emulation reproduces the fixed-point arithmetic with 64-bit integers on one CPU thread or on a GPU.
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

      <Section id="runs" title="Every synthesis run">
        <p>
          HLS C synthesis and Vivado out-of-context synthesis on an AMD {hardware.part}, with place and route where a timing margin is given. These
          are tool estimates for the network and score together; nothing ran on hardware, and inputs and outputs are not constrained.
        </p>
        <Figure
          n={2}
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
              { head: "Run", align: "left", cell: (r) => <Named id={r.run} name={runLabel(r)} /> },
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
          n={3}
          width="full"
          title="Resources by module."
          caption="Vivado post-synthesis hierarchy: the whole trigger, the network and the score stage."
          sources={["results/hardware_flow/vivado_hierarchy.csv"]}
        >
          <Table<Mod>
            caption="Resources by module"
            rowKey={(m) => `${m.run}-${m.part}`}
            rows={hardware.modules}
            cols={[
              { head: "Run", align: "left", cell: (m) => <Named id={m.run} name={runLabel(runOf(m.run))} /> },
              { head: "Part", align: "left", cell: (m) => (m.part === "top" ? "whole trigger" : m.part === "score" ? "score stage" : "network") },
              { head: "LUT", cell: (m) => m.LUT },
              { head: "FF", cell: (m) => m.FF },
              { head: "DSP", cell: (m) => m.DSP },
            ]}
          />
        </Figure>
      </Section>
    </SiteShell>
  );
}
