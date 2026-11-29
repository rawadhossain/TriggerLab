import type { ComponentType } from "react";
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
import { SourceLine } from "@/components/Figure";
import { ResponsiveReplay } from "@/components/ReplayChart";
import { Toc, type TocItem } from "@/components/Toc";
import { ThemeToggle } from "@/components/ThemeToggle";
import { manifest, shortCommit, sourceUrl } from "@/lib/data";

const SECTIONS: (TocItem & { Body: ComponentType })[] = [
  { id: "workflow", title: "The workflow", Body: Architecture },
  { id: "exactness", title: "The exactness chain", Body: Exactness },
  { id: "silent-failure", title: "A failure rate monitoring misses", Body: SilentFailure },
  { id: "tree", title: "A faster score stage, bit for bit", Body: Tree },
  { id: "bounded-accumulators", title: "Bounded accumulators", Body: Boundacc },
  { id: "robustness", title: "Ten models, tested as pre-registered", Body: Robustness },
  { id: "limitations", title: "What this does not show", Body: Limitations },
  { id: "reproduce", title: "Reproduce and credits", Body: Reproduce },
];

const TOC_ITEMS: TocItem[] = SECTIONS.map(({ id, title }) => ({ id, title }));

function Header() {
  return (
    <header className="full flex h-16 items-center justify-between px-4 md:px-8">
      <a href="#top" className="text-[16px] font-medium text-text no-underline">
        TriggerLab
      </a>
      <nav className="flex items-center gap-2" aria-label="Site">
        <a href={manifest.repository} className="mono px-2 text-[12px] text-text-2 no-underline hover:text-text">
          Code
        </a>
        <ThemeToggle />
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section id="top" className="full px-4 pt-10 md:px-8 md:pt-16">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-14">
        <div>
          <p className="mono mb-5 text-[12px] leading-4 text-muted">A study of a CMS-style Level-1 trigger in FPGA arithmetic</p>
          <h1 className="font-serif text-[36px] leading-[42px] font-normal tracking-[-0.02em] text-balance md:text-[52px] md:leading-[56px]">
            Does an anomaly-detection trigger survive fixed-point arithmetic?
          </h1>
          <p className="mt-6 max-w-[36rem] text-[18px] leading-[28px] text-text-2 md:text-[20px] md:leading-[30px]">
            A CMS-style Level-1 trigger scores events with an autoencoder. This study ran the same autoencoder in FPGA fixed
            point, on CMS 2016 Open Data derived L1 jet samples, and checked rate, signal efficiency and hardware cost.
          </p>
        </div>
        <figure className="m-0">
          <a
            href="#silent-failure"
            className="block rounded-xl border border-rule bg-surface p-4 no-underline transition-colors duration-150 hover:border-[var(--rule-strong)] md:p-5"
            aria-label="Figure 1, the silent failure: go to the section"
          >
            <ResponsiveReplay compact idPrefix="hero" wideWidth={560} />
          </a>
          <figcaption className="mt-3 text-[14px] leading-5 text-text-2">
            <span className="mono mr-2 text-[12px] text-muted">Figure 1.</span>
            Under the PD controller, a wrapping score accumulator keeps a normal background rate while cumulative TT efficiency
            falls behind float.
            <SourceLine sources={["results/phase2/replay_chunks.npz"]} />
          </figcaption>
        </figure>
      </div>

      <div className="mt-14 grid gap-4 md:grid-cols-3 md:gap-5">
        <FindingCard href="#silent-failure" label="Silent failure" tone="warn">
          A wrapping 14-bit score accumulator loses <Num k="wrap14_pd_loss_tt_pp" /> pp of TT efficiency while the rate stays
          normal (mean <Num k="wrap14_pd_rate_mean_khz" /> against <Num k="float_pd_rate_mean_khz" /> kHz).
        </FindingCard>
        <FindingCard href="#tree" label="Tree score stage">
          A bit-exact tree form of the score stage takes the trigger from <Num k="seq_latency_cycles" /> to{" "}
          <Num k="tree_latency_cycles" /> cycles (<Num k="seq_latency_ns" /> to <Num k="tree_latency_ns" /> ns; DP_main, 5 ns,
          xcku5p estimates).
        </FindingCard>
        <FindingCard href="#robustness" label="Ten models">
          Equivalent to float within calibration uncertainty in <Num k="p7_dpcal_passing" /> of <Num k="p7_models" /> models.
          The pre-registered H1 is not supported.
        </FindingCard>
      </div>

      <p className="mt-8 text-[14px] leading-5 text-muted">
        Synthesis, implementation and RTL simulation only. Nothing ran on FPGA hardware. Not affiliated with CERN or the CMS
        Collaboration.
      </p>
    </section>
  );
}

export default function Page() {
  return (
    <>
      <a href="#workflow" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Header />
      <Toc items={TOC_ITEMS} />
      <main>
        <Hero />
        {SECTIONS.map(({ id, title, Body }) => (
          <section key={id} id={id} className="section px-4 md:px-8" aria-labelledby={`${id}-h`}>
            <div className="prose">
              <h2 id={`${id}-h`} className="col">
                {title}
              </h2>
              <Body />
            </div>
          </section>
        ))}
      </main>
      <footer className="full mt-24 border-t border-rule px-4 py-10 text-[13px] leading-5 text-muted md:px-8">
        <div className="flex flex-col gap-2 md:flex-row md:justify-between">
          <span>TriggerLab. Not affiliated with CERN or the CMS Collaboration.</span>
          <span className="mono text-[12px]">
            Data exported at{" "}
            <a href={sourceUrl("web/public/data/manifest.json")} className="text-muted">
              {shortCommit}
            </a>
          </span>
        </div>
      </footer>
    </>
  );
}
