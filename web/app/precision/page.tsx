import type { Metadata } from "next";
import sweep from "@/public/data/sweep.json";
import { Figure } from "@/components/Figure";
import { Details } from "@/components/Details";
import { Num } from "@/components/Num";
import { Named } from "@/components/Named";
import { SweepExplorer } from "@/components/SweepExplorer";
import { Table } from "@/components/HardwareTable";
import { PageIntro, Section, SiteShell } from "@/components/SiteShell";
import { AXIS_NAMES, sweepLabel } from "@/lib/names";

export const metadata: Metadata = {
  title: "Precision study · TriggerLab",
  description: "Bit-width sweep of an anomaly-detection trigger: which parts of the network and score need precision, and what overflow does.",
};

const TOC = [
  { id: "joint", title: "Joint weight and activation precision" },
  { id: "groups", title: "One group at a time" },
  { id: "headroom", title: "Layer-output integer headroom" },
  { id: "designs", title: "The designs I chose" },
  { id: "all", title: "Every setting" },
];

type Config = (typeof sweep.configs)[number];
const WIDE = sweep.configs.find((c) => c.name === "wide")!;
const E = sweep.configs.filter((c) => c.axis === "E");

const DESIGNS: { id: string; meaning: string }[] = [
  { id: "DP_main", meaning: "Inputs 5, activations 2, weights 8 fractional bits; rounds to nearest; saturating score sum of 18 bits, 14 of them integer" },
  { id: "DP_main_TRN", meaning: "The reference design with truncation instead of rounding to nearest" },
  { id: "DP_inF2", meaning: "The reference design with 2 input fractional bits instead of 5" },
  { id: "DP_narrow", meaning: "The reference design with 6 weight fractional bits instead of 8" },
  { id: "wide", meaning: "ap_fixed<32,16> everywhere; effectively float" },
];

const flips = (c: Config) => `${c.bkg_flips} / ${c.tt_flips} / ${c.aa_flips}`;

export default function PrecisionPage() {
  return (
    <SiteShell toc={TOC} current="/precision/">
      <PageIntro title="Which numbers need how many bits">
        <p>
          The weights need the most bits, and for the score sum the overflow mode matters more than the width. I started from the whole trigger
          at high precision, <code>ap_fixed&lt;32,16&gt;</code>, and reduced the bits of some numbers while keeping the rest wide:{" "}
          <Num k="sweep_configs" /> settings in all.
        </p>
        <p>
          For each setting I counted decision flips: collisions whose keep-or-drop decision at the float threshold differs from float&apos;s.
          The designs on the main page come from this sweep.
        </p>
      </PageIntro>

      <Section id="joint" title={AXIS_NAMES.C}>
        <p>
          Here the weights and the activations lose fractional bits together, with the score stage kept wide. Adding weight bits removes most
          flips, adding activation bits changes much less.
        </p>
        <Figure
          n={1}
          width="wide"
          title="Weights against activations."
          caption="Decision flips at the float threshold, by weight fractional bits (rows) and activation fractional bits (columns), with truncation; shading on a log scale."
          sources={["results/precision_study/sweep.csv"]}
        >
          <SweepExplorer part="heatmap" />
        </Figure>
      </Section>

      <Section id="groups" title="One group at a time">
        <p>
          Each chart reduces one group and keeps the rest wide: weights and biases, activations, the score stage&apos;s fractional bits, and the
          integer bits of the saturating score sum. Every saturating score sum above the smallest tried gives the same flips. A wrapping sum of 18
          bits, 14 of them integer, changes <Num k="wrap14_sweep_flips_bkg" /> background decisions, against <Num k="dcap_flips_bkg" /> for the
          saturating one of the same size.
        </p>
        <Figure
          n={2}
          width="wide"
          title="Single-group sweeps."
          caption="Decision flips on a log scale as one group's bits change, against the wide control (dashed)."
          sources={["results/precision_study/sweep.csv"]}
        >
          <SweepExplorer part="axes" />
        </Figure>
      </Section>

      <Section id="headroom" title={AXIS_NAMES.E}>
        <p>
          Removing one or two integer bits from the encoder result and its ReLU, with wrapping or saturating overflow, leaves the decision flips
          and the background rate unchanged relative to the 32-bit wide control.
        </p>
        <Figure
          n={3}
          width="wide"
          title="Integer headroom in the layer outputs."
          caption="Decision flips and background rate at the float threshold."
          sources={["results/precision_study/sweep.csv"]}
        >
          <Table<Config>
            caption="Layer-output integer headroom: flips and rate at the float threshold"
            rowKey={(c) => c.name}
            rows={[WIDE, ...E]}
            cols={[
              { head: "Setting", align: "left", cell: (c) => <Named id={c.name} name={c.name === "wide" ? "32-bit wide control" : sweepLabel(c)} showId /> },
              { head: "Flips (bkg / TT / AA)", cell: flips },
              { head: "Background rate (kHz)", cell: (c) => c.bkg_rate_khz_fixed.toFixed(2) },
            ]}
          />
        </Figure>
      </Section>

      <Section id="designs" title="The designs I chose">
        <p>From the sweep I took four fixed-point designs and the 32-bit wide control into the rest of the study.</p>
        <div className="wide my-8">
        <Table<(typeof DESIGNS)[number]>
          caption="Design points"
          rowKey={(d) => d.id}
          rows={DESIGNS}
          cols={[
            { head: "Design", align: "left", cell: (d) => <Named id={d.id} showId /> },
            { head: "What it is", align: "left", cell: (d) => <span className="text-text-2">{d.meaning}</span> },
          ]}
        />
        </div>
      </Section>

      <Section id="all" title="Every setting">
        <p>
          Plain labels for all <Num k="sweep_configs" /> settings, with their flips and background rate at the float threshold. Rounding and
          overflow are truncation and wrapping unless the label says otherwise.
        </p>
        <Details summary={`All settings, grouped by axis`}>
          <Table<Config>
            caption="Every sweep setting"
            rowKey={(c) => c.name}
            rows={sweep.configs}
            cols={[
              { head: "Setting", align: "left", cell: (c) => <Named id={c.name} name={sweepLabel(c)} showId /> },
              { head: "Axis", align: "left", cell: (c) => (c.axis === "base" ? "Control" : AXIS_NAMES[c.axis]) },
              { head: "Flips (bkg / TT / AA)", cell: flips },
              { head: "Rate (kHz)", cell: (c) => c.bkg_rate_khz_fixed.toFixed(2) },
            ]}
          />
        </Details>
      </Section>
    </SiteShell>
  );
}
