import type { ReactNode } from "react";
import Problem from "@/content/problem.mdx";
import Precision from "@/content/precision.mdx";
import SilentFailure from "@/content/silent-failure.mdx";
import Trust from "@/content/trust.mdx";
import Tree from "@/content/tree.mdx";
import Boundacc from "@/content/boundacc.mdx";
import Robustness from "@/content/robustness.mdx";
import Reproduce from "@/content/reproduce.mdx";
import { Num } from "@/components/Num";
import { FindingCard } from "@/components/FindingCard";
import { HeroStream } from "@/components/HeroStream";
import { Glossary } from "@/components/Glossary";
import { Named } from "@/components/Named";
import { Reveal } from "@/components/Motion";
import { Chapter, SiteShell } from "@/components/SiteShell";
import { h, manifest, minus, sourceUrl } from "@/lib/data";

const d = (k: string) => minus(h(k).display);

const TOC = [
  { id: "problem", title: "The problem in 60 seconds" },
  { id: "precision", title: "Why precision matters" },
  { id: "silent-failure", title: "The silent failure" },
  { id: "trust", title: "Can the numbers be trusted" },
  { id: "tree", title: "Faster with the same bits" },
  { id: "overflow", title: "Handling overflow safely" },
  { id: "robustness", title: "Does it hold in ten retrained models" },
  { id: "limits", title: "What this does not show" },
  { id: "curious", title: "For the curious" },
];

const btnPrimary =
  "inline-flex min-h-11 items-center rounded-xl bg-fixed px-5 text-[15px] font-medium text-[var(--on-accent)] no-underline transition-[background-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-[color-mix(in_srgb,var(--fixed)_86%,var(--text))] active:translate-y-0";
const btnSecondary =
  "inline-flex min-h-11 items-center rounded-xl px-4 text-[15px] text-text no-underline transition-[background-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-[var(--band)] active:translate-y-0";

function Hero() {
  return (
    <section id="top" className="full overflow-x-clip px-4 pt-12 md:px-8 md:pt-20">
      <div className="grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-12">
        <div>
          <h1 className="h1">An LHC anomaly trigger in fixed point</h1>
          <p className="dek mt-3">What holds, and what fails without warning.</p>
          <p className="mt-6 max-w-[34rem] text-[17px] leading-[28px] text-text-2 md:text-[18px] md:leading-[30px]">
            I moved a neural-network trigger built on CMS open data into FPGA fixed-point arithmetic and checked every bit.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#findings" className={btnPrimary}>
              Read the findings
            </a>
            <a href={manifest.repository} className={btnSecondary}>
              Source code
            </a>
          </div>
        </div>
        <div className="relative">
          <div aria-hidden className="pointer-events-none absolute -inset-6 -z-10 bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--fixed)_9%,transparent),transparent)] md:-inset-12" />
          <HeroStream />
        </div>
      </div>
    </section>
  );
}

const ICON = "h-[18px] w-[18px] shrink-0 text-fixed";
const ICONS: Record<string, ReactNode> = {
  model: (
    <svg viewBox="0 0 18 18" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="3.5" cy="4" r="1.5" /><circle cx="3.5" cy="14" r="1.5" /><circle cx="9" cy="9" r="1.5" /><circle cx="14.5" cy="4" r="1.5" /><circle cx="14.5" cy="14" r="1.5" />
      <path d="M5 4.8 7.7 8M5 13.2 7.7 10M10.3 8 13 4.8M10.3 10 13 13.2" />
    </svg>
  ),
  convert: (
    <svg viewBox="0 0 18 18" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x="2" y="5" width="4" height="8" rx="1" /><rect x="12" y="5" width="4" height="8" rx="1" /><path d="M7.5 9h3M9.5 7.5 11 9l-1.5 1.5" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 18 18" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="9" cy="9" r="7" /><path d="m5.8 9.2 2.2 2.2 4.2-4.4" />
    </svg>
  ),
  chip: (
    <svg viewBox="0 0 18 18" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x="4" y="4" width="10" height="10" rx="1.5" /><path d="M7 1.5V4M11 1.5V4M7 14v2.5M11 14v2.5M1.5 7H4M1.5 11H4M14 7h2.5M14 11h2.5" />
    </svg>
  ),
};

function BuiltStrip() {
  const items: [string, string][] = [
    ["model", "Retrained the model"],
    ["convert", "Converted with hls4ml"],
    ["check", "Five implementations, 0 mismatches"],
    ["chip", "Synthesised for an AMD FPGA"],
  ];
  return (
    <section aria-label="What I built and checked" className="full px-4 pt-16 md:px-8">
      <ul className="flex flex-wrap gap-x-8 gap-y-3 border-y border-rule py-4">
        {items.map(([icon, label]) => (
          <li key={label} className="flex items-center gap-2.5 text-[15px] leading-6 text-text">
            {ICONS[icon]}
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Findings() {
  return (
    <section id="findings" aria-labelledby="findings-h" className="full scroll-mt-16 px-4 pt-16 md:px-8">
      <h2 id="findings-h" className="h3 mb-6 text-text">
        Findings
      </h2>
      <div className="grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
        <Reveal>
          <FindingCard href="#silent-failure" tone="warn" title="A wrapping accumulator loses signal while the rate looks normal" number={`${d("wrap14_pd_loss_tt_pp")} pp`} numberNote="of TT efficiency lost">
            The rate controller hides the loss: background stays at <Num k="wrap14_pd_rate_mean_khz" /> kHz against <Num k="float_pd_rate_mean_khz" /> kHz for float.
          </FindingCard>
        </Reveal>
        <Reveal delay={0.06}>
          <FindingCard href="#tree" title="Same scores, less than half the latency" number={`${d("tree_latency_ns")} ns`} numberNote={<>estimated trigger latency, from <Num k="seq_latency_ns" /> ns</>}>
            Adding the 25 score terms as a tree gives bit-identical scores in the reference design.
          </FindingCard>
        </Reveal>
        <Reveal delay={0.12}>
          <FindingCard href="#trust" title="Five implementations compute the same bits" number="0" numberNote="mismatches across the five implementations">
            Python, a C++ engine, integer emulation and HLS C-simulation agree on every score; the circuit agrees on <Num k="cosim_vectors" /> selected vectors per run.
          </FindingCard>
        </Reveal>
        <Reveal delay={0.18}>
          <FindingCard href="#robustness" title="Ten retrained models, three failures" number={`${d("p7_dpcal_passing")} of ${d("p7_models")}`} numberNote="models equivalent to float within calibration uncertainty">
            My pre-registered hypothesis that all ten pass is not supported; one model fails clearly and two narrowly.
          </FindingCard>
        </Reveal>
      </div>
    </section>
  );
}

function CmsBox() {
  return (
    <aside aria-labelledby="cms-h" className="col mx-4 mt-16 rounded-xl border border-rule p-5 md:mx-auto md:p-6">
      <h2 id="cms-h" className="h4 mb-2 text-text">
        How this relates to the real CMS system
      </h2>
      <p className="text-[15px] leading-6 text-text-2">
        CMS runs its own autoencoder trigger, AXOL1TL, in its Level-1 Global Trigger. This is an independent open-data study that runs the full
        autoencoder, so its latency is not compared with the Global Trigger&apos;s 50 ns budget.
      </p>
      <details className="details mt-2">
        <summary>Details and sources</summary>
        <div className="flex flex-col gap-3 pb-2 text-[15px] leading-6 text-text-2">
          <p>
            A 2025 CMS conference contribution describes AXOL1TL as integrated into the Global Trigger since 2024 [1], and a 2024 CMS paper reports
            2024 data recorded through its trigger seeds [2]. The Global Trigger decides for each 40 MHz bunch crossing within a fixed 50 ns
            latency [2].
          </p>
          <p>
            This study does not use the CMS algorithm or its firmware. The CMS version runs only the encoder and scores the latent vector [2], while
            mine runs the full encoder and decoder and scores the reconstruction error. My latency figures are synthesis estimates for a different
            FPGA without input or output paths.
          </p>
          <details className="details">
            <summary>CMS reports / I checked</summary>
            <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" role="region" aria-label="What CMS reports and what this study checks" tabIndex={0}>
              <table className="w-full min-w-[560px] border-collapse text-[14px] leading-5">
                <thead>
                  <tr className="border-b border-rule">
                    <th scope="col" className="w-1/2 pr-4 pb-3 text-left align-bottom text-[13px] leading-[18px] font-normal">
                      CMS reports
                    </th>
                    <th scope="col" className="pb-3 text-left align-bottom text-[13px] leading-[18px] font-normal">
                      I checked
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CMS_ROWS.map(([cms, mine], i) => (
                    <tr key={i} className="border-b border-rule align-top last:border-b-0">
                      <td className="py-2 pr-4">{cms}</td>
                      <td className="py-2">{mine}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <ol className="flex flex-col gap-1 text-[13px] leading-5">
            <li>
              [1] S. Giorgetti for CMS, AXOL1TL talk, Fast Machine Learning for Science 2025,{" "}
              <a href="https://indico.cern.ch/event/1496673/contributions/6637931">indico.cern.ch/event/1496673</a>
            </li>
            <li>
              [2] A. Gandrakota for the CMS Collaboration, &ldquo;Real-time Anomaly Detection at the L1 Trigger of CMS Experiment&rdquo;,{" "}
              <a href="https://arxiv.org/abs/2411.19506">arXiv:2411.19506</a> (CMS CR-2024/328)
            </li>
            <li>
              [3] CMS Collaboration, &ldquo;Unsupervised anomaly detection for real-time data acquisition in the CMS experiment at the Large Hadron
              Collider&rdquo;,{" "}
              <a href="https://cms-results.web.cern.ch/cms-results/public-results/preliminary-results/MLG-25-001/index.html">CMS-PAS-MLG-25-001</a>{" "}
              (2026)
            </li>
            <li>
              [4] T. A. Vami for the CMS Collaboration, &ldquo;Model-independent searches and anomaly detection at the CMS experiment&rdquo;,{" "}
              <a href="https://arxiv.org/abs/2609.31739">arXiv:2609.31739</a>
            </li>
          </ol>
        </div>
      </details>
    </aside>
  );
}

const CMS_ROWS: [ReactNode, ReactNode][] = [
  [
    <>AXOL1TL and CICADA run at five thresholds, from very tight to very loose, which the note calls &ldquo;rate-controlled working points&rdquo; [3].</>,
    <>
      A 14-bit wrapping score sum keeps the background rate normal (<Num k="wrap14_pd_rate_mean_khz" /> kHz against <Num k="float_pd_rate_mean_khz" />{" "}
      kHz for float) while signal efficiency drops by <Num k="wrap14_pd_loss_tt_pp" /> points under the controller.
    </>,
  ],
  [
    "CMS emulates the firmware scores in software and compares the two [3].",
    <>
      Python, ROOT C++, CUDA, CPU and HLS C-simulation agree with no mismatches at every link of the chain, and RTL co-simulation agrees on{" "}
      <Num k="cosim_vectors" /> selected vectors.
    </>,
  ],
  [
    "The trained models are turned into FPGA firmware with hls4ml [3].",
    "A wrapping sum fails silently when it overflows. The bounded-accumulator design is sized from a worst-case bound and matches the calibrated design on every collision.",
  ],
  [
    "Both models are trained on zero-bias data, and changing detector conditions call for periodic retraining [3, 4].",
    <>
      Ten models that differ only in training seed; the calibrated recipe matches float within its margin in <Num k="p7_dpcal_passing" /> of{" "}
      <Num k="p7_models" />.
    </>,
  ],
  [
    "AXOL1TL runs in the Global Trigger; the Run 3 Global Trigger test crate uses Xilinx Virtex-7 FPGAs [2].",
    "Synthesis and place-and-route estimates on an AMD xcku5p (Kintex UltraScale+), out of context, with nothing run on a physical FPGA.",
  ],
];

const LIMITS_SHOWN: { t: string; d: ReactNode }[] = [
  { t: "Nothing ran on hardware", d: "The hardware numbers are HLS, Vivado synthesis and place-and-route estimates, and RTL co-simulation." },
  { t: "Not a CMS part, inner paths only", d: "The xcku5p is a Kintex UltraScale+ part, not a CMS Level-1 FPGA, and timing is out-of-context, register to register." },
  { t: "The decision stays in software", d: "The hardware design outputs the summed squared error; the threshold comparison and the controller are not in it." },
  {
    t: "Selected vectors for the circuit",
    d: (
      <>
        RTL co-simulation covers <Num k="cosim_vectors" /> selected vectors per run; C-simulation covers every collision.
      </>
    ),
  },
  { t: "One architecture, one pipeline", d: "One autoencoder, quantised after training only; the ten models differ only in random seed." },
];

const LIMITS_MORE: ReactNode[] = [
  "Chip inputs and outputs are unconstrained, and the maximum clock is computed from the timing margin at one clock period.",
  <>
    CMS runs its anomaly-detection networks in the Run 3 Global Trigger test crate on Xilinx Virtex-7 FPGAs (
    <a href="https://arxiv.org/abs/2411.19506">arXiv:2411.19506</a>, abstract and section 2.2).
  </>,
  "The stages before the ten-model study sized integer bits on the evaluation collisions, signal included; the ten-model study showed that sizing on training background gives the same decisions.",
  "The ten models share the data split and the training pipeline, so the result is scoped to this recipe, this architecture and these ten training runs.",
  "The controller resampling keeps the chunk order and run conditions fixed, and the calibration band is estimated from data, then treated as fixed.",
  <>
    The hardware numbers are for the <Named id="DP_main" name="reference design" />; the calibrated design was synthesised for the reference model only, and
    its cost differs per model.
  </>,
  <>
    For the four chosen designs, HLS lookup-table estimates are <Num k="hls_lut_overstate" /> times Vivado&apos;s count; the tables quote Vivado.
  </>,
  "This is an independent study on open data, not the CMS algorithm.",
];

const CREDITS: ReactNode[] = [
  <>
    Data: CMS 2016 Open Data derived Level-1 jet samples, Zenodo <a href="https://doi.org/10.5281/zenodo.17399948">10.5281/zenodo.17399948</a>, CC BY
    4.0.
  </>,
  <>
    The study I built on: Emami et al., &ldquo;Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time&rdquo;,{" "}
    <a href="https://arxiv.org/abs/2601.08910">arXiv:2601.08910</a>, and its code, Adaptive-ParticlePhysics-Triggers (commit db3f0dc).
  </>,
  <>
    Follow-up with learned controllers: Ding et al., &ldquo;Learning to Trigger: Reinforcement Learning at the Large Hadron Collider&rdquo;,{" "}
    <a href="https://arxiv.org/abs/2606.23993">arXiv:2606.23993</a>.
  </>,
  <>
    CMS context: A. Gandrakota for the CMS Collaboration, &ldquo;Real-time Anomaly Detection at the L1 Trigger of CMS Experiment&rdquo;,{" "}
    <a href="https://arxiv.org/abs/2411.19506">arXiv:2411.19506</a>.
  </>,
  <>Tools: PyTorch; hls4ml 1.3.1; ROOT 6.40 (RNTuple, RDataFrame); CUDA 13.1; AMD Vitis HLS and Vivado 2025.2.1; Next.js, d3, scrollama and KaTeX for this site.</>,
  <>Type: IBM Plex Sans and IBM Plex Mono (SIL Open Font License), Newsreader (SIL Open Font License).</>,
];

export default function Page() {
  return (
    <SiteShell toc={TOC}>
      <Hero />
      <BuiltStrip />
      <Findings />
      <CmsBox />

      <Chapter id="problem" title="The problem in 60 seconds">
        <Problem />
      </Chapter>
      <Chapter id="precision" title="Why precision matters">
        <Precision />
      </Chapter>
      <Chapter id="silent-failure" title="The silent failure">
        <SilentFailure />
      </Chapter>
      <Chapter id="trust" title="Can the numbers be trusted">
        <Trust />
      </Chapter>
      <Chapter id="tree" title="Faster with the same bits">
        <Tree />
      </Chapter>
      <Chapter id="overflow" title="Handling overflow safely">
        <Boundacc />
      </Chapter>
      <Chapter id="robustness" title="Does it hold in ten retrained models">
        <Robustness />
      </Chapter>

      <Chapter id="limits" title="What this does not show">
        <div className="full grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {LIMITS_SHOWN.map((l, i) => (
            <Reveal key={l.t} delay={i * 0.05}>
              <FindingCard title={l.t}>{l.d}</FindingCard>
            </Reveal>
          ))}
        </div>
        <details className="details col mt-8 border-y border-rule">
          <summary>All limitations</summary>
          <ul className="details-body pb-5 text-[16px] leading-[26px] text-text-2">
            {LIMITS_MORE.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </details>
      </Chapter>

      <Chapter id="curious" title="For the curious">
        <p>
          Every bit-width setting, every implementation&apos;s speed with the full hardware tables, and every check from the ten-model study. The{" "}
          <a href={sourceUrl("docs/REPORT.md")}>report</a> gives each number with the file it comes from.
        </p>
        <div className="wide my-10 grid gap-x-6 gap-y-8 md:grid-cols-3">
          <FindingCard href="/precision/" title="Precision study">
            Which numbers need how many bits, with all <Num k="sweep_configs" /> settings.
          </FindingCard>
          <FindingCard href="/speed/" title="Speed and hardware">
            How fast each implementation runs, and every synthesis run.
          </FindingCard>
          <FindingCard href="/robustness/" title="Ten-model study">
            Every check per model, and the exploratory follow-up.
          </FindingCard>
        </div>

        <details id="glossary" className="details col border-y border-rule">
          <summary>Glossary</summary>
          <div className="pb-6">
            <Glossary />
          </div>
        </details>
        <details id="reproduce" className="details col border-b border-rule">
          <summary>Reproduce</summary>
          <div className="prose pb-4">
            <Reproduce />
          </div>
        </details>
        <details id="credits" className="details col border-b border-rule">
          <summary>Credits</summary>
          <ul className="details-body pb-5 text-[15px] leading-6 text-text-2">
            {CREDITS.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </details>

        <h3 id="about">About</h3>
        <p>
          Rawad Hossain. Third-year Computer Science and Engineering student at the Islamic University of Technology, Dhaka. I contributed to
          Kubernetes SIG projects as an LFX mentee, and I built TriggerLab to learn how ML runs inside real-time hardware.
        </p>
        <p>
          <a href="https://github.com/rawadhossain">GitHub</a> · <a href="https://linkedin.com/in/rawadhossain">LinkedIn</a> ·{" "}
          <a href="mailto:rawad.hossain00@gmail.com">rawad.hossain00@gmail.com</a>
        </p>
      </Chapter>
    </SiteShell>
  );
}
