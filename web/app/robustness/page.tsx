import type { Metadata } from "next";
import explore from "@/public/data/robustness_explore.json";
import { Figure } from "@/components/Figure";
import { Details } from "@/components/Details";
import { Num } from "@/components/Num";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { Table } from "@/components/HardwareTable";
import { CriterionTable } from "@/components/CriterionTable";
import { JaccardChart } from "@/components/JaccardChart";
import { minus } from "@/lib/data";

export const metadata: Metadata = {
  title: "Model robustness · TriggerLab",
  description: "Does the fixed-point design hold across different training runs? Pre-registered ten-model robustness test (internal Phase 7) and exploratory diagnostics.",
};

const TOC = [
  { id: "criterion", title: "Every check" },
  { id: "overlap", title: "Selected-set overlap" },
  { id: "strength", title: "Float strength per model" },
  { id: "scale", title: "Score scale and latent usage" },
  { id: "groups", title: "Which tensor group" },
];

const EXPLORATORY = "Exploratory, post hoc, not part of H1.";

function Label() {
  return <p className="mono !mb-4 w-fit border-l-2 border-[var(--rule-strong)] pl-3 text-[12px] leading-5 text-text-2">{EXPLORATORY}</p>;
}

const f = (v: number, d: number) => minus(v.toFixed(d));

type Strength = (typeof explore.float_strength)[number];
type Group = (typeof explore.groups)[number];
type Corr = { variant: string; metric: string; spearman: number; perm_p: number };

const CORR_LABEL: Record<string, string> = {
  one_minus_jaccard_bkg: "1 − Jaccard (background)",
  abs_rate_shift: "|rate shift|",
  abs_d_tt_matched: "|matched dTT|",
};

const GROUP_LABEL: Record<string, string> = {
  "none (DP_cal)": "none (DP_cal baseline)",
  input: "input",
  weights_biases: "weights and biases",
  results_accumulators: "layer results and accumulators",
  score: "score stage",
};

const corrRows: Corr[] = Object.entries(explore.correlations).flatMap(([variant, ms]) =>
  Object.entries(ms as Record<string, { spearman: number; perm_p: number }>).map(([metric, c]) => ({ variant, metric, ...c })),
);

export default function RobustnessPage() {
  return (
    <SiteShell toc={TOC} current="/robustness/">
      <PageIntro eyebrow="Deep dive · Multi-model robustness study (internal Phase 7)" title="Does the fixed-point design hold across different training runs?">
        <p>
          This page reports our multi-model robustness evaluation (internally called &ldquo;Phase 7&rdquo;, a project milestone rather than a standard
          physics term). We trained <strong>ten models</strong> with the identical pipeline and different PyTorch random initialisation seeds: the
          reference model (<span className="mono text-[15px]">ref</span>) plus nine additional seed variants (
          <span className="mono text-[15px]">seed1</span>–<span className="mono text-[15px]">seed9</span>). Before training the five new models, we
          pre-registered hypothesis <span className="mono text-[15px]">H1</span>: that the calibrated, training-sized fixed-point design (
          <span className="mono text-[15px]">DP_cal</span>) would pass all seven equivalence checks against float in every model.
        </p>
        <p>
          <span className="mono text-[15px]">DP_cal</span> passes all seven checks in <Num k="p7_dpcal_passing" /> of <Num k="p7_models" /> trained
          models. Because <span className="mono text-[15px]">H1</span> required every model to pass all seven checks,{" "}
          <span className="mono text-[15px]">H1</span> is not supported.
        </p>
        <p>
          <a href="/#robustness">Back to the main narrative</a>
        </p>
      </PageIntro>

      <Section id="criterion" title="Every check across ten trained models">
        <p>
          For each trained model, seven metrics are measured as paired differences (<span className="mono text-[13px]">variant − float</span> on
          identical events): background rate at the float threshold, matched-rate signal efficiency shifts (<span className="mono text-[13px]">dTT</span>,{" "}
          <span className="mono text-[13px]">dAA</span> in percentage points <span className="mono text-[13px]">pp</span>), and adaptive controller
          cumulative efficiency shifts under the <strong>fixed-gain PD controller</strong> (<span className="mono text-[13px]">PD(a)</span>) and the{" "}
          <strong>scale-adjusted-gain PD controller</strong> (<span className="mono text-[13px]">PD(b)</span>). A check passes only if the 90 %
          bootstrap confidence interval (<span className="mono text-[13px]">CI</span>) lies completely inside that model&apos;s calibration-noise margin (
          <span className="mono text-[13px]">±sigma_cal</span>).
        </p>
        <Details summary="Technical specification: PD(a), PD(b), controls, and bootstrap resampling">
          <ul>
            <li>
              <strong>Fixed-gain PD controller (<code>PD(a)</code>):</strong> uses <code>Kp = 15</code> across all models.
            </li>
            <li>
              <strong>Scale-adjusted-gain PD controller (<code>PD(b)</code>):</strong> scales gain proportionally to each model&apos;s float
              calibration threshold, <code>Kp_m = 15 × cut_m / cut_ref</code>.
            </li>
            <li>
              <strong>Controls:</strong> high-precision control <code>wide40</code> (<code>ap_fixed&lt;40,24&gt;</code>) passed all 70 checks (10/10
              models); negative wrapping controls <code>wrap14</code> and <code>wrap_m</code> failed in all 10 models.
            </li>
            <li>
              <strong>Margins &amp; intervals:</strong> <code>sigma_cal</code> is the standard deviation across 1,000 background-only bootstrap
              resamples (treated as fixed); 90 % paired CIs come from 1,000 joint resamples across background and signal.
            </li>
          </ul>
        </Details>
        <Figure
          n={1}
          width="wide"
          sources={["results/robustness_study/criterion.csv", "results/robustness_study/criterion_summary.json"]}
          caption={<><strong className="font-medium text-text">All 70 pre-registered equivalence checks per configuration.</strong> Select a fixed-point configuration to inspect its paired shift vs float, 90 % CI, and calibration-noise margin (<code>±sigma_cal</code>) across all ten trained models and seven metrics.</>}
        >
          <CriterionTable />
        </Figure>
      </Section>

      <Section id="overlap" title="Do fixed-point and float select the same background events?">
        <p>
          Descriptive check. The Jaccard index (<span className="mono text-[13px]">|A ∩ B| / |A ∪ B|</span>, where 1.0 means identical selections)
          measures how closely <span className="mono text-[13px]">DP_cal</span> and float agree on which background events pass the float threshold. In
          every model, <span className="mono text-[13px]">DP_cal</span>-versus-float overlap (0.984 to 0.9995) sits inside the range a float trigger
          reaches against itself when its threshold is recalibrated on a resampled background.
        </p>
        <Figure
          n={2}
          width="wide"
          sources={["results/robustness_study/jaccard.csv"]}
          caption={<><strong className="font-medium text-text">Background event-selection overlap (Jaccard index).</strong> Overlap between the calibrated fixed-point design (<code>DP_cal</code>) and float at the float threshold (squares), plotted against the 5th–95th percentile range of float against itself under background resampling (shaded bands). Notice that every square lies inside its band.</>}
        >
          <JaccardChart />
        </Figure>
      </Section>

      <Section id="strength" title="Why did three models fail? Baseline float strength">
        <Label />
        <p>
          Summary: the three models that fail <span className="mono text-[13px]">DP_cal</span> checks (<span className="mono text-[13px]">seed2</span>,{" "}
          <span className="mono text-[13px]">seed3</span>, and <span className="mono text-[13px]">seed8</span>) are also the three weakest models in
          float <span className="mono text-[13px]">TT</span> efficiency (50.04 %, 57.57 %, and 62.97 %), and three of the four weakest in float{" "}
          <span className="mono text-[13px]">AA</span>; <span className="mono text-[13px]">seed7</span> is the fourth weak float model and passes. Here,
          latent activity is the fraction of validation events in which each of the two bottleneck ReLU units outputs{" "}
          <span className="mono text-[13px]">&gt; 0</span>.
        </p>
        <Figure
          n={3}
          width="wide"
          sources={["results/robustness_study/exploratory_float_strength.csv"]}
          caption={<><strong className="font-medium text-text">Baseline float performance and latent unit activity across the ten trained models.</strong> Float fixed-gain PD (<code>PD(a)</code>) final cumulative efficiency (own starting threshold), float threshold, and bottleneck latent activity alongside the <code>DP_cal</code> verdict. {EXPLORATORY}</>}
        >
          <Table<Strength>
            caption="Float strength per model"
            rowKey={(r) => r.model}
            rows={explore.float_strength}
            cols={[
              { head: "Model (seed)", align: "left", cell: (r) => <span className="mono text-[13px]">{r.model}</span> },
              { head: "Float cumulative TT [%]", cell: (r) => f(r.float_pd_a_cum_tt, 2) },
              { head: "Float cumulative AA [%]", cell: (r) => f(r.float_pd_a_cum_aa, 2) },
              { head: "Float threshold", cell: (r) => f(r.float_cut_m, 1) },
              { head: "Latent activity (unit 0 / unit 1)", cell: (r) => `${f(r.latent0_active, 3)} / ${f(r.latent1_active, 3)}` },
              { head: "DP_cal passes all 7 checks", cell: (r) => <span className={r.dp_cal_passes_all_metrics ? "" : "text-warn"}>{r.dp_cal_passes_all_metrics ? "pass" : "fails"}</span> },
            ]}
          />
        </Figure>
      </Section>

      <Section id="scale" title="Score scale and latent usage">
        <Label />
        <p>
          Summary: across the ten trained models, models with a lower float threshold exhibit larger <span className="mono text-[13px]">DP_cal</span>{" "}
          effects. However, this trend is confounded with latent usage: the float threshold correlates with the smaller latent unit&apos;s activity
          (Spearman <span className="num">{f(explore.confound.spearman, 3)}</span>, permutation p{" "}
          <span className="num">{f(explore.confound.perm_p, 3)}</span>), so the two cannot be separated with ten models.
        </p>
        <Figure
          n={4}
          width="wide"
          sources={["results/robustness_study/exploratory_scale.json"]}
          caption={<><strong className="font-medium text-text">Rank correlations between float threshold and quantization effect size.</strong> Spearman rank correlation across the ten trained models between each model&apos;s float threshold and the size of fixed-point shifts for <code>DP_cal</code> and <code>DP_TRN_cal</code>, with permutation p-values. {EXPLORATORY}</>}
        >
          <Table<Corr>
            caption="Exploratory correlations with the float cut"
            rowKey={(r) => `${r.variant}-${r.metric}`}
            rows={corrRows}
            cols={[
              { head: "Configuration", align: "left", cell: (r) => <span className="mono text-[13px]">{r.variant}</span> },
              { head: "Effect metric", align: "left", cell: (r) => CORR_LABEL[r.metric] ?? r.metric },
              { head: "Spearman correlation", cell: (r) => f(r.spearman, 3) },
              { head: "Permutation p-value", cell: (r) => f(r.perm_p, 4) },
            ]}
          />
        </Figure>
      </Section>

      <Section id="groups" title="Which tensor group">
        <Label />
        <p>
          Starting from <span className="mono text-[13px]">DP_cal</span>, one tensor group at a time is widened to high precision to isolate which
          part of the network drives the shifts. In <span className="mono text-[13px]">seed7</span>, widening the weights and biases reduces the effects
          most; widening the input or the score stage does not. In <span className="mono text-[13px]">seed2</span>, only widening the weights and biases
          brings matched-rate <span className="mono text-[13px]">dTT</span> and <span className="mono text-[13px]">dAA</span> inside its margins. As in{" "}
          <span className="mono text-[13px]">seed7</span>, weight quantisation is the main driver. No bootstrap resampling is run here, so this is a
          diagnostic rather than a pass/fail test.
        </p>
        <Figure
          n={5}
          width="wide"
          sources={["results/robustness_study/exploratory_groups.csv"]}
          caption={<><strong className="font-medium text-text">Single-group widening diagnostics for seed7, seed1, and seed2.</strong> Effect of widening one tensor group at a time from the <code>DP_cal</code> baseline against float. {EXPLORATORY}</>}
        >
          <Table<Group>
            caption="Group diagnostics"
            rowKey={(r) => `${r.model}-${r.group_made_wide}`}
            rows={explore.groups}
            cols={[
              { head: "Model (seed)", align: "left", cell: (r) => <span className="mono text-[13px]">{r.model}</span> },
              { head: "Group widened", align: "left", cell: (r) => GROUP_LABEL[r.group_made_wide] ?? r.group_made_wide },
              { head: "Background flips", cell: (r) => r.flips_bkg },
              { head: "Rate shift vs float [kHz]", cell: (r) => f(r.d_rate_khz, 3) },
              { head: "Matched dTT [pp]", cell: (r) => f(r.d_tt_matched_pp, 3) },
              { head: "Matched dAA [pp]", cell: (r) => f(r.d_aa_matched_pp, 3) },
            ]}
          />
        </Figure>
      </Section>
    </SiteShell>
  );
}
