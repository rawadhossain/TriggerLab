import type { Metadata } from "next";
import engines from "@/public/data/engines.json";
import { Figure } from "@/components/Figure";
import { Num } from "@/components/Num";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { ThroughputChart } from "@/components/ThroughputChart";

export const metadata: Metadata = {
  title: "Engines and throughput · TriggerLab",
  description: "How fast can we verify millions of collision events? Software throughput across Python, ROOT C++, and integer emulation.",
};

const TOC = [
  { id: "paths", title: "Six evaluation paths" },
  { id: "throughput", title: "Throughput & transfers" },
];

export default function EnginesPage() {
  return (
    <SiteShell toc={TOC} current="/engines/">
      <PageIntro eyebrow="Deep dive · Software evaluation (internal Phases 3 &amp; 4)" title="How fast can we verify millions of collision events?">
        <p>
          Replaying millions of collision events across dozens of fixed-point configurations requires fast software paths that preserve exact
          bit-level arithmetic. Here, one <em>evaluation</em> runs the <span className="mono text-[15px]">25 → 2 → 25</span> network plus the{" "}
          <span className="mono text-[15px]">SSE</span> score stage for a single event under the reference fixed-point design (
          <span className="mono text-[15px]">DP_main</span>); the ROOT <span className="mono text-[15px]">RNTuple</span> stream holds{" "}
          <Num k="stream_events" /> entries, each packing three matched events (background, <span className="mono text-[15px]">TT</span>, and{" "}
          <span className="mono text-[15px]">AA</span>).
        </p>
        <p>
          <a href="/#exactness">Back to the main narrative</a>
        </p>
      </PageIntro>

      <Section id="paths" title="Comparing six software evaluation paths">
        <p>
          Every path below produces identical output bits on all tested events, but serves a different role: Python{" "}
          <span className="mono text-[13px]">hls4ml</span> provides the reference binding; the compiled ROOT C++{" "}
          <span className="mono text-[13px]">RDataFrame</span> engine streams <span className="mono text-[13px]">RNTuple</span> files using either 1
          thread or a 24-thread pool (<span className="mono text-[13px]">ImplicitMT</span>); and the CPU and GPU integer emulators reproduce{" "}
          <span className="mono text-[13px]">ap_fixed</span> arithmetic with 64-bit integers for rapid sweeps. These are software measurements on one
          laptop—not a GPU-versus-FPGA comparison, and not physical FPGA throughput.
        </p>
      </Section>

      <Section id="throughput" title="Why GPU kernel speed differs from end-to-end throughput">
        <p>
          Because the autoencoder is tiny (<span className="mono text-[13px]">25 → 2 → 25</span>), moving event features between CPU memory and GPU
          memory over PCIe takes more time than the integer arithmetic itself. Including host–device memory transfers yields{" "}
          <span className="mono text-[13px]">67.5 million</span> evaluations/s, whereas kernel-only execution reaches{" "}
          <span className="mono text-[13px]">225.2 million</span> evaluations/s.
        </p>
        <Figure
          n={1}
          width="wide"
          sources={["results/cpp_engine/throughput.json", "results/integer_emulation/throughput.json"]}
          caption={
            <>
              <strong className="font-medium text-text">Software scoring throughput across six evaluation paths (<code>DP_main</code>).</strong> Evaluations per second on a log scale measured on one laptop ({engines.machine.cpu}; {engines.machine.gpu}). Notice that multi-threaded C++ and integer emulation accelerate evaluation by one to three orders of magnitude over Python while keeping bit-exact agreement.
            </>
          }
        >
          <ThroughputChart />
        </Figure>
      </Section>
    </SiteShell>
  );
}
