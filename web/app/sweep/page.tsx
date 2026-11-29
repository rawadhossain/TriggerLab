import type { Metadata } from "next";
import sweep from "@/public/data/sweep.json";
import { Figure } from "@/components/Figure";
import { Num } from "@/components/Num";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { SweepExplorer } from "@/components/SweepExplorer";
import { Table } from "@/components/HardwareTable";
import { AXIS_E_LABELS } from "@/lib/terminology";

export const metadata: Metadata = {
  title: "Precision sweep · TriggerLab",
  description: "Where does fixed-point precision actually matter? Bit-width sweep across 46 configurations of the reference model.",
};

const TOC = [
  { id: "grid", title: "Weights vs activations" },
  { id: "axes", title: "One group at a time" },
  { id: "results", title: "Layer-output integer headroom" },
];

type Config = (typeof sweep.configs)[number];
const E = sweep.configs.filter((c) => c.axis === "E");

export default function SweepPage() {
  return (
    <SiteShell toc={TOC} current="/sweep/">
      <PageIntro eyebrow="Deep dive · Precision study (internal Phase 1B)" title="Where does fixed-point precision actually matter?">
        <p>
          To choose bit widths systematically, we held all other parts of the reference model at high precision (
          <span className="mono text-[15px]">ap_fixed&lt;32,16&gt;</span>) and varied one tensor group at a time across <Num k="sweep_configs" />{" "}
          configurations. For each configuration, we counted <em>decision flips</em>: events whose pass/fail decision at the float calibration
          threshold (<span className="mono text-[15px]">score &gt; threshold</span>) disagrees with the floating-point model. Internally these
          experiments are grouped into axes <span className="mono text-[15px]">A</span>–<span className="mono text-[15px]">E</span> (plus{" "}
          <span className="mono text-[15px]">D_cap</span>); the design points (<span className="mono text-[15px]">DP</span>) on the homepage were
          selected from this sweep.
        </p>
        <p>
          <a href="/#exactness">Back to the main narrative</a>
        </p>
      </PageIntro>

      <Section id="grid" title="Weights matter more than activations">
        <p>
          Varying weight fractional bits (<span className="mono text-[13px]">wF</span>) against activation fractional bits (
          <span className="mono text-[13px]">aF</span>) together (internal <span className="mono text-[13px]">Axis C</span>, with the score stage held
          at high precision) reveals an asymmetric sensitivity: moving down a column (adding weight bits) eliminates most flips, whereas moving across a
          row (adding activation bits) has a much smaller effect. Hover, focus, or tap any cell below to inspect its exact configuration and rate.
        </p>
        <Figure
          n={1}
          width="wide"
          sources={["results/precision_study/sweep.csv"]}
          caption={<><strong className="font-medium text-text">Joint precision grid: weight versus activation fractional bits (Axis C).</strong> Decision flips at the float threshold across weight fractional bits (<code>wF</code>, rows) and activation fractional bits (<code>aF</code>, columns) under truncation rounding (<code>AP_TRN</code>), shaded on a log scale. Notice that weight precision governs flip counts far more strongly than activation precision.</>}
        >
          <SweepExplorer part="heatmap" />
        </Figure>
      </Section>

      <Section id="axes" title="Isolating one network group at a time">
        <p>
          Each single-group sweep isolates one part of the trigger while holding everything else at high precision: weight and bias fractional bits (
          <span className="mono text-[13px]">Axis A</span>), activation fractional bits (<span className="mono text-[13px]">Axis B</span>), score-stage
          fractional bits (<span className="mono text-[13px]">Axis D</span>), and the integer ceiling of the saturating sum-of-squared-errors (
          <span className="mono text-[13px]">SSE</span>) accumulator (<span className="mono text-[13px]">Axis D_cap</span>, ceiling ={" "}
          <span className="mono text-[13px]">2^bits</span>). For the score accumulator, overflow mode matters more than bit width: every saturating
          width above the smallest produces identical flips, while at the smallest width the ceiling sits below the float threshold so no event passes.
        </p>
        <Figure
          n={2}
          width="wide"
          sources={["results/precision_study/sweep.csv"]}
          caption={<><strong className="font-medium text-text">Single-group precision sweeps (Axes A, B, D, and D_cap).</strong> Decision flips on a log scale as one group&apos;s bit width varies, compared against the high-precision reference (<code>wide</code>, <code>ap_fixed&lt;32,16&gt;</code> everywhere, dashed grey). Notice how weight precision dominates flip counts while saturating score width plateaus once its ceiling clears the threshold.</>}
        >
          <SweepExplorer part="axes" />
        </Figure>
      </Section>

      <Section id="results" title="Testing integer headroom in layer outputs">
        <p>
          Do the profiled integer bit widths of encoder and ReLU outputs have spare headroom? Removing 1 or 2 integer bits from layer outputs (internal{" "}
          <span className="mono text-[13px]">Axis E</span>), under either wrapping (<span className="mono text-[13px]">AP_WRAP</span>) or saturating (
          <span className="mono text-[13px]">AP_SAT</span>) overflow, leaves decision flips and background rate unchanged relative to the high-precision{" "}
          <span className="mono text-[13px]">wide</span> baseline.
        </p>
        <Figure
          n={3}
          width="wide"
          sources={["results/precision_study/sweep.csv"]}
          caption={<><strong className="font-medium text-text">Layer-result integer headroom sweep (Axis E).</strong> Decision flips and background trigger rate at the float cut when 1 or 2 integer bits are removed from encoder and ReLU outputs, compared against the <code>wide</code> high-precision baseline.</>}
        >
          <Table<Config>
            caption="Axis E: flips and rate at the float cut"
            rowKey={(c) => c.name}
            rows={[sweep.configs.find((c) => c.name === "wide")!, ...E]}
            cols={[
              {
                head: "Configuration",
                align: "left",
                cell: (c) => {
                  const m = AXIS_E_LABELS[c.name];
                  return m ? (
                    <span className="flex flex-col">
                      <span className="text-[14px] text-text">{m.label}</span>
                      <span className="mono text-[11.5px] text-muted">{c.name}</span>
                    </span>
                  ) : (
                    <span className="mono text-[13px]">{c.name}</span>
                  );
                },
              },
              { head: "Integer bits removed", cell: (c) => AXIS_E_LABELS[c.name]?.removed ?? (c.axis === "E" ? String(c.x) : "0") },
              { head: "Decision flips (bkg / TT / AA)", cell: (c) => `${c.bkg_flips} / ${c.tt_flips} / ${c.aa_flips}` },
              { head: "Background rate [kHz]", cell: (c) => c.bkg_rate_khz_fixed.toFixed(2) },
            ]}
          />
        </Figure>
      </Section>
    </SiteShell>
  );
}
