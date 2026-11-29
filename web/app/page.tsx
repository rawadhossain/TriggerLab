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
import { HeroPipeline } from "@/components/HeroPipeline";
import { Glossary } from "@/components/Glossary";
import { Named } from "@/components/Named";
import { Chapter, SiteShell } from "@/components/SiteShell";
import { manifest, sourceUrl } from "@/lib/data";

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

function Hero() {
  return (
    <section id="top" className="full px-4 pt-10 md:px-8 md:pt-16">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-12">
        <div>
          <h1 className="h1">Fixed-point arithmetic in an LHC anomaly trigger: what holds, and what fails without warning</h1>
          <p className="mt-6 max-w-[36rem] text-[17px] leading-[28px] text-text-2 md:text-[18px] md:leading-[30px]">
            At the LHC, the first trigger stage runs on FPGAs, chips that compute with a fixed number of bits per value instead of floating point. I
            took an anomaly-detection trigger built on CMS open data, moved its neural network and score into FPGA fixed-point arithmetic, and
            measured what happens to the background rate, the signal efficiency and the hardware latency.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a
              href="#findings"
              className="inline-flex min-h-11 items-center rounded-lg bg-text px-5 text-[15px] font-medium text-bg no-underline transition-colors duration-150 hover:bg-text-2"
            >
              Read the findings
            </a>
            <a href={manifest.repository} className="inline-flex min-h-11 items-center text-[15px]">
              Source code
            </a>
          </div>
        </div>
        <HeroPipeline />
      </div>
    </section>
  );
}

function BuiltStrip() {
  const items = [
    {
      t: "Retrained the model",
      d: "I retrained the float autoencoder on CMS 2016 open data and re-ran the original study's threshold control on its saved scores, matching its results exactly.",
    },
    {
      t: "Converted it to fixed point",
      d: (
        <>
          I converted the network with hls4ml and swept <Num k="sweep_configs" /> bit-width settings to choose the designs I study.
        </>
      ),
    },
    {
      t: "Computed every score four ways",
      d: "Python, a ROOT C++ engine, integer emulation on CPU and GPU, and an HLS C-simulation produce identical scores, with 0 mismatches.",
    },
    {
      t: "Synthesised the trigger",
      d: "I synthesised the network and score together for an AMD FPGA and checked the generated circuit in RTL co-simulation. These are tool estimates; nothing ran on hardware.",
    },
  ];
  return (
    <section aria-label="What I built and checked" className="full px-4 pt-16 md:px-8">
      <h2 className="h3 mb-5 text-text">What I built and checked</h2>
      <ol className="grid gap-x-6 gap-y-5 md:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <li key={it.t} className="border-t border-rule pt-3 text-[15px] leading-6 text-text-2">
            <span className="block font-medium text-text">{it.t}</span>
            {it.d}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Findings() {
  return (
    <section id="findings" aria-labelledby="findings-h" className="full scroll-mt-16 px-4 pt-16 md:px-8">
      <h2 id="findings-h" className="h3 mb-5 text-text">
        Findings
      </h2>
      <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-4">
        <FindingCard
          href="#silent-failure"
          title="A wrapping accumulator loses signal while the rate looks normal"
          number={
            <>
              <Num k="wrap14_pd_loss_tt_pp" /> pp
            </>
          }
          numberNote="of top-quark signal efficiency lost"
          why="Watching the trigger rate would not reveal it, so the overflow behaviour has to be checked directly."
        >
          With a 14-bit score accumulator that wraps on overflow, high scores roll over to low ones, and the rate controller compensates, so the
          background rate stays at <Num k="wrap14_pd_rate_mean_khz" /> kHz against <Num k="float_pd_rate_mean_khz" /> kHz for float.
        </FindingCard>
        <FindingCard
          href="#tree"
          title="Same scores, less than half the latency"
          number={
            <>
              <Num k="seq_latency_ns" /> to <Num k="tree_latency_ns" /> ns
            </>
          }
          why={
            <>
              The chained score stage alone took <Num k="seq_score_cycles" /> of the <Num k="seq_latency_cycles" /> cycles; the tree removes most of
              that without changing any decision.
            </>
          }
        >
          Adding the 25 score terms as a tree instead of a chain gives bit-identical scores and shortens the reference design&apos;s estimated
          trigger latency.
        </FindingCard>
        <FindingCard href="#trust" title="Every implementation computes the same bits" number="0 mismatches" why="A bug in any one implementation would show up as a disagreement with the others.">
          Python, a C++ engine, integer emulation and HLS C-simulation agree on every score they share; the generated circuit agrees on{" "}
          <Num k="cosim_vectors" /> selected test vectors per run.
        </FindingCard>
        <FindingCard
          href="#robustness"
          title="Ten retrained models, three failures"
          number={
            <>
              <Num k="p7_dpcal_passing" /> of <Num k="p7_models" />
            </>
          }
          why="A pass on one model does not guarantee the others."
        >
          The calibrated design is equivalent to float within calibration uncertainty in <Num k="p7_dpcal_passing" /> of <Num k="p7_models" /> models,
          so my pre-registered hypothesis that all ten pass is not supported.
        </FindingCard>
      </div>
    </section>
  );
}

function CmsBox() {
  return (
    <aside aria-labelledby="cms-h" className="col mx-4 mt-16 border border-rule p-5 md:mx-auto md:p-6">
      <h2 id="cms-h" className="h4 mb-3 text-text">
        How this relates to the real CMS system
      </h2>
      <div className="flex flex-col gap-3 text-[15px] leading-6 text-text-2">
        <p>
          CMS runs its own autoencoder-based anomaly-detection trigger, AXOL1TL, in the Level-1 Global Trigger. A 2025 CMS conference contribution
          describes it as integrated there since 2024 [1], and a 2024 CMS paper reports 2024 data recorded through its trigger seeds [2]. The Global
          Trigger decides for each 40 MHz bunch crossing within a fixed 50 ns latency [2].
        </p>
        <p>
          This site is an independent study on CMS open data and does not use the CMS algorithm or its firmware. The CMS version runs only the
          encoder and scores the latent vector [2], while mine runs the full encoder and decoder and scores the reconstruction error. My latency
          figures are synthesis estimates for a different FPGA without input or output paths, so I do not compare them with the 50 ns budget.
        </p>
        <ol className="flex flex-col gap-1 text-[13px] leading-5">
          <li>
            [1] S. Giorgetti for CMS, AXOL1TL talk, Fast Machine Learning for Science 2025,{" "}
            <a href="https://indico.cern.ch/event/1496673/contributions/6637931">indico.cern.ch/event/1496673</a>
          </li>
          <li>
            [2] A. Gandrakota for the CMS Collaboration, &ldquo;Real-time Anomaly Detection at the L1 Trigger of CMS Experiment&rdquo;,{" "}
            <a href="https://arxiv.org/abs/2411.19506">arXiv:2411.19506</a> (CMS CR-2024/328)
          </li>
        </ol>
      </div>
    </aside>
  );
}

const LIMITS: { t: string; d: React.ReactNode }[] = [
  { t: "Nothing ran on hardware", d: "The hardware numbers are HLS, Vivado synthesis and place-and-route estimates, and RTL co-simulation." },
  { t: "A different FPGA", d: "The xcku5p is a Kintex UltraScale+ part; CMS Level-1 trigger boards use Virtex-family FPGAs." },
  {
    t: "Inner paths only",
    d: "Timing is out-of-context: register-to-register paths, with chip inputs and outputs unconstrained. The maximum clock is computed from the timing margin at one clock period.",
  },
  { t: "The decision stays in software", d: "The hardware design outputs the summed squared error; the threshold comparison and the controller are not in it." },
  {
    t: "Selected vectors for the circuit",
    d: (
      <>
        C-simulation covers every collision; RTL co-simulation covers <Num k="cosim_vectors" /> selected vectors per run.
      </>
    ),
  },
  { t: "One architecture", d: "One 25 to 2 to 25 autoencoder, quantised after training only." },
  {
    t: "Evaluation-sized bits before the ten-model study",
    d: "Those stages sized integer bits on the evaluation collisions, signal included; the ten-model study showed that sizing on training background gives the same decisions.",
  },
  {
    t: "Ten models from one pipeline",
    d: "They differ only in random seed and share the data split, so the result is scoped to this recipe, this architecture and these ten training runs.",
  },
  {
    t: "Fixed running conditions",
    d: "The controller resampling keeps the chunk order and run conditions fixed, and the calibration band is estimated from data, then treated as fixed.",
  },
  {
    t: "Hardware numbers for one design",
    d: (
      <>
        They are for the <Named id="DP_main" name="reference design" />; the calibrated design was synthesised for the reference model only, and its
        cost differs per model.
      </>
    ),
  },
  {
    t: "HLS overestimates logic",
    d: (
      <>
        For the four chosen designs, HLS lookup-table estimates are <Num k="hls_lut_overstate" /> times Vivado&apos;s count; the tables quote Vivado.
      </>
    ),
  },
  { t: "Not the CMS algorithm", d: "This is an independent study on open data; see the box near the top." },
];

const CREDITS: React.ReactNode[] = [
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
  <>Tools: PyTorch; hls4ml 1.3.1; ROOT 6.40 (RNTuple, RDataFrame); CUDA 13.1; AMD Vitis HLS and Vivado 2025.2.1; Next.js, d3-scale, d3-shape and KaTeX for this site.</>,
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
        <div className="full grid gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {LIMITS.map((l) => (
            <FindingCard key={l.t} title={l.t}>
              {l.d}
            </FindingCard>
          ))}
        </div>
      </Chapter>

      <Chapter id="curious" title="For the curious">
        <p>
          Three pages hold everything the main page summarises: every bit-width setting, the speed of each implementation with the full hardware
          tables, and every check from the ten-model study. The <a href={sourceUrl("docs/REPORT.md")}>report</a>{" "}
          gives each number with the file it comes from.
        </p>
        <div className="wide my-10 grid gap-x-6 gap-y-6 md:grid-cols-3">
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

        <h3 id="glossary">Glossary</h3>
        <div className="wide mb-12">
          <Glossary />
        </div>

        <h3 id="reproduce">Reproduce</h3>
        <Reproduce />

        <h3 id="credits">Credits</h3>
        <ul>
          {CREDITS.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>

        <h3 id="about">About</h3>
        <p>
          Rawad Hossain. Third-year Computer Science and Engineering student at the Islamic University of Technology, Dhaka. I contributed to
          Kubernetes SIG projects as an LFX mentee, and I built TriggerLab to learn how ML runs inside real-time hardware.
        </p>
        <p>
          <a href="https://github.com/rawadhossain">GitHub</a> · LinkedIn TODO_LINKEDIN · <a href="mailto:rawad.hossain00@gmail.com">rawad.hossain00@gmail.com</a>
        </p>
      </Chapter>
    </SiteShell>
  );
}
