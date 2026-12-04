import type { Metadata } from "next";
import explore from "@/public/data/robustness_explore.json";
import { Figure } from "@/components/Figure";
import { Details } from "@/components/Details";
import { Num } from "@/components/Num";
import { Named } from "@/components/Named";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { Table } from "@/components/HardwareTable";
import { CriterionTable } from "@/components/CriterionTable";
import { JaccardChart } from "@/components/JaccardChart";
import { PreregTimeline } from "@/components/PreregTimeline";
import { minus } from "@/lib/data";
import { designName, modelName } from "@/lib/names";

export const metadata: Metadata = {
  title: "Ten-model study · TriggerLab",
  description: "A pre-registered test of a fixed-point recipe across ten retrained autoencoders, with every check and the exploratory follow-up.",
};

const TOC = [
  { id: "protocol", title: "What was fixed in advance" },
  { id: "criterion", title: "Every check" },
  { id: "overlap", title: "Do fixed point and float keep the same collisions" },
  { id: "strength", title: "Float strength per model" },
  { id: "scale", title: "Threshold scale and latent use" },
  { id: "groups", title: "Which group of numbers" },
];

const EXPLORATORY = "Exploratory, post hoc, not part of the hypothesis.";
function Label() {
  return <p className="!mb-4 w-fit border-l-2 border-[var(--rule-strong)] pl-3 text-[13px] leading-5 text-text-2">{EXPLORATORY}</p>;
}

const f = (v: number, d: number) => minus(v.toFixed(d));
type Strength = (typeof explore.float_strength)[number];
type Group = (typeof explore.groups)[number];
type Corr = { variant: string; metric: string; spearman: number; perm_p: number };

const CORR_LABEL: Record<string, string> = {
  one_minus_jaccard_bkg: "1 minus background overlap (Jaccard)",
  abs_rate_shift: "Size of the rate shift",
  abs_d_tt_matched: "Size of the matched TT shift",
};
const GROUP_LABEL: Record<string, string> = {
  "none (DP_cal)": "none (training-sized design as is)",
  input: "inputs",
  weights_biases: "weights and biases",
  results_accumulators: "layer outputs and accumulators",
  score: "score stage",
};
const corrRows: Corr[] = Object.entries(explore.correlations).flatMap(([variant, ms]) =>
  Object.entries(ms as Record<string, { spearman: number; perm_p: number }>).map(([metric, c]) => ({ variant, metric, ...c })),
);

const jac = explore.jaccard_dpcal.map((r) => r.jaccard_bkg);
const failing = explore.float_strength.filter((r) => !r.dp_cal_passes_all_metrics);

const ModelCell = ({ id }: { id: string }) => <Named id={id} name={modelName(id)} showId />;

export default function RobustnessPage() {
  return (
    <SiteShell toc={TOC} current="/robustness/">
      <PageIntro title="Ten retrained models: every check">
        <p>
          I trained ten models with the same pipeline, differing only in random seed, and fixed the test before training the last five. The
          hypothesis was that the training-sized design passes all seven measures in every model. It passes in <Num k="p7_dpcal_passing" /> of{" "}
          <Num k="p7_models" />, so the hypothesis is not supported.
        </p>
        <p>
          The first two sections show the test and all 70 checks per design. The third is descriptive. The last three are exploratory analysis
          that was not part of the test, and each is labelled so.
        </p>
      </PageIntro>

      <Section id="protocol" title="What was fixed in advance">
        <p>The test, its amendments and the order they were written in. Each amendment is dated before the step it changes.</p>
        <Figure
          n={1}
          width="wide"
          title="Pre-registration timeline."
          caption="From the protocol to the verdict."
          sources={["docs/PROTOCOL_robustness_study.md"]}
        >
          <PreregTimeline />
        </Figure>
      </Section>

      <Section id="criterion" title="Every check">
        <p>
          Each measure is a paired difference on the same collisions, fixed point minus float: the rate at the float threshold, the TT and AA
          efficiency at matched rate, and the final cumulative TT and AA efficiency under the controller with a fixed gain and with a gain scaled to
          the model. A check passes when the 90 % confidence interval lies inside that model&apos;s calibration band.
        </p>
        <Details summary="Controller settings, controls and resampling">
          <p>The controller with fixed gain uses Kp = 15 in every model. The controller with scaled gain uses Kp_m = 15 x cut_m / cut_ref, so it scales with each model&apos;s float threshold.</p>
          <p>
            The <Named id="wide40" /> passed all checks in all <Num k="p7_wide40_passing" /> models; the <Named id="wrap14" /> and the{" "}
            <Named id="wrap_m" /> failed in all <Num k="p7_wrap_failing" />. Both wrapping-sum controls run on the 40-bit network, with a
            wrapping score sum that has 4 fractional bits and either 14 or a per-model number of integer bits.
          </p>
          <p>
            Each band is the standard deviation over <Num k="p7_resamples" /> background-only resamples, then treated as fixed; each interval comes
            from <Num k="p7_resamples" /> joint resamples of background and signal.
          </p>
        </Details>
        <Figure
          n={2}
          width="wide"
          title="All checks for one design."
          caption="Choose a design to see its paired difference against float, 90 % confidence interval and calibration band for every model and measure."
          sources={["results/robustness_study/criterion.csv", "results/robustness_study/criterion_summary.json"]}
        >
          <CriterionTable />
        </Figure>
      </Section>

      <Section id="overlap" title="Do fixed point and float keep the same collisions">
        <p>
          This is descriptive. The Jaccard index (shared kept collisions over all kept collisions; 1 means the same set) measures how closely the
          training-sized design and float agree on which background collisions pass the float threshold. In every model the overlap ({f(Math.min(...jac), 3)}{" "}
          to {f(Math.max(...jac), 4)}) lies inside the range float reaches against itself when its threshold is recalibrated on resampled background.
        </p>
        <Figure
          n={3}
          width="wide"
          title="Background overlap per model."
          caption="Overlap between the training-sized design and float at the float threshold (squares), against the 5th to 95th percentile range of float against itself under background resampling (bands)."
          sources={["results/robustness_study/jaccard.csv"]}
        >
          <JaccardChart />
        </Figure>
      </Section>

      <Section id="strength" title="Float strength per model">
        <Label />
        <p>
          The three models that fail are also the three weakest in float TT efficiency ({failing.map((r) => `${f(r.float_pd_a_cum_tt, 2)} %`).join(", ")}).
          Latent activity is the fraction of validation collisions in which each of the two middle-layer units outputs more than zero.
        </p>
        <Figure
          n={4}
          width="wide"
          title="Float performance and latent use per model."
          caption={`Final cumulative efficiency under the controller with fixed gain (own start threshold), float threshold and latent activity, next to the training-sized design's verdict. ${EXPLORATORY}`}
          sources={["results/robustness_study/exploratory_float_strength.csv"]}
        >
          <Table<Strength>
            caption="Float strength per model"
            rowKey={(r) => r.model}
            rows={explore.float_strength}
            cols={[
              { head: "Model", align: "left", cell: (r) => <ModelCell id={r.model} /> },
              { head: "Float TT (%)", cell: (r) => f(r.float_pd_a_cum_tt, 2) },
              { head: "Float AA (%)", cell: (r) => f(r.float_pd_a_cum_aa, 2) },
              { head: "Float threshold", cell: (r) => f(r.float_cut_m, 1) },
              { head: "Latent activity (unit 0 / 1)", cell: (r) => `${f(r.latent0_active, 3)} / ${f(r.latent1_active, 3)}` },
              { head: "All 7 measures", cell: (r) => <span className={r.dp_cal_passes_all_metrics ? "" : "text-warn"}>{r.dp_cal_passes_all_metrics ? "passes" : "fails"}</span> },
            ]}
          />
        </Figure>
      </Section>

      <Section id="scale" title="Threshold scale and latent use">
        <Label />
        <p>
          Models with a lower float threshold show larger effects for the training-sized design. The float threshold also correlates with the activity of
          the smaller latent unit (Spearman <span className="num">{f(explore.confound.spearman, 3)}</span>, permutation p{" "}
          <span className="num">{f(explore.confound.perm_p, 3)}</span>), so ten models cannot separate the two.
        </p>
        <Figure
          n={5}
          width="wide"
          title="Rank correlations with the float threshold."
          caption={`Spearman correlation over the ten models between the float threshold and the size of the fixed-point effect, with permutation p-values. ${EXPLORATORY}`}
          sources={["results/robustness_study/exploratory_scale.json"]}
        >
          <Table<Corr>
            caption="Exploratory correlations with the float threshold"
            rowKey={(r) => `${r.variant}-${r.metric}`}
            rows={corrRows}
            cols={[
              { head: "Design", align: "left", cell: (r) => <Named id={r.variant} name={designName(r.variant)} showId /> },
              { head: "Effect", align: "left", cell: (r) => CORR_LABEL[r.metric] ?? r.metric },
              { head: "Spearman", cell: (r) => f(r.spearman, 3) },
              { head: "Permutation p", cell: (r) => f(r.perm_p, 4) },
            ]}
          />
        </Figure>
      </Section>

      <Section id="groups" title="Which group of numbers">
        <Label />
        <p>
          Starting from the training-sized design, one group of numbers at a time is made wide again. In model 7 and model 2, widening the weights and
          biases reduces the effects most; widening the inputs or the score stage does not. There is no resampling here, so this is a diagnostic,
          not a pass or fail test.
        </p>
        <Figure
          n={6}
          width="wide"
          title="One group made wide at a time."
          caption={`Effect against float when one group is widened from the training-sized design. ${EXPLORATORY}`}
          sources={["results/robustness_study/exploratory_groups.csv"]}
        >
          <Table<Group>
            caption="Group diagnostics"
            rowKey={(r) => `${r.model}-${r.group_made_wide}`}
            rows={explore.groups}
            cols={[
              { head: "Model", align: "left", cell: (r) => <ModelCell id={r.model} /> },
              { head: "Group made wide", align: "left", cell: (r) => GROUP_LABEL[r.group_made_wide] ?? r.group_made_wide },
              { head: "Background flips", cell: (r) => r.flips_bkg },
              { head: "Rate shift (kHz)", cell: (r) => f(r.d_rate_khz, 3) },
              { head: "Matched TT (pp)", cell: (r) => f(r.d_tt_matched_pp, 3) },
              { head: "Matched AA (pp)", cell: (r) => f(r.d_aa_matched_pp, 3) },
            ]}
          />
        </Figure>
      </Section>
    </SiteShell>
  );
}
