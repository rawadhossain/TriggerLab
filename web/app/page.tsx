import type { ComponentType } from "react";
import Trigger from "@/content/trigger.mdx";
import Fixed from "@/content/fixed.mdx";
import Architecture from "@/content/architecture.mdx";
import Exactness from "@/content/exactness.mdx";
import SilentFailure from "@/content/silent-failure.mdx";
import Tree from "@/content/tree.mdx";
import Boundacc from "@/content/boundacc.mdx";
import Robustness from "@/content/robustness.mdx";
import Limitations from "@/content/limitations.mdx";
import Reproduce from "@/content/reproduce.mdx";
import { Num } from "@/components/Num";
import { FindingCard } from "@/components/FindingCard";
import { HeroPipeline } from "@/components/HeroPipeline";
import { Glossary } from "@/components/Glossary";
import { SiteShell } from "@/components/SiteShell";

const TOC = [
  { id: "trigger", title: "1. Thresholds in the tail" },
  { id: "silent-failure", title: "2. Silent efficiency loss" },
  { id: "exactness", title: "3. Bit-exact verification" },
  { id: "tree", title: "4. Low-latency hardware" },
  { id: "robustness", title: "5. Ten trained models" },
  { id: "scope", title: "6. Scope, glossary & code" },
];

function ActHeader({ eyebrow, title, id }: { eyebrow: string; title: string; id: string }) {
  return (
    <div className="mb-8 max-w-[680px]">
      <p className="mono mb-2 text-[12px] leading-4 text-muted">{eyebrow}</p>
      <h2 id={`${id}-h`} className="font-serif text-[28px] leading-[34px] font-normal tracking-[-0.01em] text-balance md:text-[34px] md:leading-[40px]">
        {title}
      </h2>
    </div>
  );
}

function ActSection({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="full px-4 pt-16 md:px-8 md:pt-24" aria-labelledby={`${id}-h`}>
      <ActHeader eyebrow={eyebrow} title={title} id={id} />
      <div className="prose max-w-none [&_.prose]:max-w-none">{children}</div>
    </section>
  );
}

function Hero() {
  return (
    <section id="top" className="full px-4 pt-8 md:px-8 md:pt-14">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
        <div>
          <p className="mono mb-5 text-[12px] leading-4 text-muted">TriggerLab · FPGA fixed-point study of a Level-1 anomaly trigger</p>
          <h1 className="font-serif text-[36px] leading-[42px] font-normal tracking-[-0.02em] text-balance md:text-[46px] md:leading-[52px]">
            Can an AI trigger make the right decision at the speed of the LHC?
          </h1>
          <p className="mt-6 max-w-[34rem] text-[18px] leading-[28px] text-text-2 md:text-[19px] md:leading-[30px]">
            A CMS-style Level-1 trigger scores collision events with an autoencoder neural network. TriggerLab measures what happens to background
            rate, signal efficiency, and hardware cost when that network moves from floating point into FPGA fixed-point arithmetic, tested on jet
            samples derived from CMS 2016 Open Data.
          </p>
        </div>
        <HeroPipeline />
      </div>

      {/* Four major findings — Silent Failure and Low-Latency Hardware highlighted prominently */}
      <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        <FindingCard href="#silent-failure" label="Finding 1 · Silent failure" tone="warn">
          <span className="mono font-medium text-text">SSE_wrap14</span> loses <Num k="wrap14_pd_loss_tt_pp" /> pp of{" "}
          <span className="mono text-[13px]">TT</span> efficiency under adaptive PD replay while background rate stays normal (mean{" "}
          <Num k="wrap14_pd_rate_mean_khz" /> vs <Num k="float_pd_rate_mean_khz" /> kHz).
        </FindingCard>
        <FindingCard href="#tree" label="Finding 2 · Low-latency score">
          A bit-exact tree score stage cuts <span className="mono text-[13px]">DP_main</span> datapath latency from{" "}
          <Num k="seq_latency_cycles" /> to <Num k="tree_latency_cycles" /> cycles (<Num k="seq_latency_ns" /> to{" "}
          <Num k="tree_latency_ns" /> ns at 5 ns clock, <span className="mono text-[13px]">xcku5p</span> estimates); bounded accumulators cut{" "}
          <span className="mono text-[13px]">DP_cal</span> from 24 to 11 cycles (55 ns).
        </FindingCard>
        <FindingCard href="#exactness" label="Finding 3 · Bit-exact chain">
          Zero mismatches across Python, ROOT C++, integer emulation, and HLS C-simulation on all 4,998,652 events, plus 2,000 selected vectors per
          run in RTL co-simulation.
        </FindingCard>
        <FindingCard href="#robustness" label="Finding 4 · Model robustness">
          Across ten trained models, <span className="mono text-[13px]">DP_cal</span> passes all seven checks within calibration uncertainty in{" "}
          <Num k="p7_dpcal_passing" /> of <Num k="p7_models" />; pre-registered <span className="mono text-[13px]">H1</span> is not supported.
        </FindingCard>
      </div>

      <p className="mt-8 text-[14px] leading-5 text-muted">
        Hardware figures are synthesis, implementation, and RTL co-simulation estimates on an AMD XCKU5P target. Nothing ran on physical FPGA
        hardware.
      </p>
    </section>
  );
}

export default function Page() {
  return (
    <SiteShell toc={TOC}>
      <Hero />

      <ActSection id="trigger" eyebrow="Act 1 · Problem & tail sensitivity" title="Why tail thresholds make triggers sensitive to precision">
        <Trigger />
      </ActSection>

      <ActSection id="silent-failure" eyebrow="Act 2 · Precision & overflow" title="When fixed-point arithmetic fails silently">
        <SilentFailure />
        <Fixed />
      </ActSection>

      <ActSection id="exactness" eyebrow="Act 3 · Architecture & verification" title="Proving every path computes the exact same bits">
        <Architecture />
        <Exactness />
      </ActSection>

      <ActSection id="tree" eyebrow="Act 4 · Low-latency hardware design" title="Cutting hardware latency without changing a single bit">
        <Tree />
        <Boundacc />
      </ActSection>

      <ActSection id="robustness" eyebrow="Act 5 · Multi-model evaluation" title="Does the fixed-point design hold across ten trained models?">
        <Robustness />
      </ActSection>

      <ActSection id="scope" eyebrow="Act 6 · Boundaries, glossary & reproducibility" title="Scope, terminology, and reproduction">
        <div className="mb-10 max-w-[680px]">
          <h3 className="mb-4 font-serif text-[22px] leading-7 font-medium text-text">What this study does not show</h3>
          <Limitations />
        </div>
        <div id="glossary" className="mb-12 border-t border-rule pt-8">
          <h3 className="mb-2 font-serif text-[22px] leading-7 font-medium text-text">Glossary and design points</h3>
          <p className="mb-4 max-w-[42rem] text-[15px] leading-6 text-text-2">
            Search terms across physics, FPGA arithmetic, and statistics, or expand the design-point mapping below.
          </p>
          <Glossary />
        </div>
        <div id="reproduce" className="max-w-[680px] border-t border-rule pt-8">
          <h3 className="mb-4 font-serif text-[22px] leading-7 font-medium text-text">Reproduce and credits</h3>
          <Reproduce />
        </div>
      </ActSection>
    </SiteShell>
  );
}
