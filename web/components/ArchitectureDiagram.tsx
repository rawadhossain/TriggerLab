/** Section 4.3: technical workflow from float reference model through software evaluation and hardware verification swimlanes. */
function Box({
  title,
  sub,
  meta,
  tone = "plain",
}: {
  title: string;
  sub: string;
  meta?: string;
  tone?: "plain" | "emulation" | "hardware" | "branch" | "result";
}) {
  const border =
    tone === "branch"
      ? "border-dashed border-[var(--rule-strong)]"
      : tone === "hardware"
        ? "border-fixed/40"
        : tone === "result"
          ? "border-ok/50"
          : "border-rule";
  return (
    <div className={`flex flex-col gap-1.5 rounded-lg border ${border} bg-bg px-4 py-3`}>
      <span className="text-[15px] leading-[22px] font-medium text-text">{title}</span>
      <span className="text-[13px] leading-[19px] text-text-2">{sub}</span>
      {meta && <span className="mono text-[11.5px] leading-4 text-muted">{meta}</span>}
    </div>
  );
}

function Down() {
  return <div aria-hidden className="mx-auto h-5 w-px bg-[var(--rule-strong)]" />;
}

export function ArchitectureDiagram() {
  return (
    <div role="group" aria-label="Technical workflow from collision data to software and hardware verification" className="flex flex-col gap-6">
      {/* Upstream preparation */}
      <div className="grid gap-5 md:grid-cols-[1fr_minmax(0,320px)] md:items-start">
        <div className="flex flex-col">
          <Box
            title="CMS 2016 Open Data jet samples"
            sub="Real-data and simulated collision events (up to 8 jets plus pileup) form the evaluation and training streams."
            meta="Zenodo 10.5281/zenodo.17399948"
          />
          <Down />
          <Box
            title="Floating-point reference autoencoder"
            sub="A 25 → 2 → 25 PyTorch autoencoder is trained on background events to establish the floating-point baseline."
            meta="Internal stage: Phase 1A"
          />
          <Down />
          <Box
            title="Fixed-point conversion & precision sweep"
            sub="Post-training quantization via hls4ml selects fixed-point bit widths, rounding, and overflow modes—producing the reference design (DP_main)."
            meta="Internal stage: Phase 1B"
          />
        </div>

        <div className="flex flex-col md:pt-16">
          <Box
            tone="branch"
            title="Multi-seed model robustness study"
            sub="Ten models trained with identical settings and different PyTorch seeds rerun the conversion, scoring, and replay checks; hardware synthesis is run on the reference model's calibrated design (DP_cal)."
            meta="Internal stage: Phase 7"
          />
        </div>
      </div>

      {/* Two swimlanes: Software vs Hardware */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Swimlane 1: Software evaluation & emulation */}
        <div className="rounded-xl border border-rule bg-surface p-4">
          <p className="mono mb-3 text-[11.5px] tracking-wide text-muted uppercase">Software evaluation &amp; emulation</p>
          <div className="flex flex-col gap-3">
            <Box
              title="Python evaluation &amp; adaptive replay"
              sub="Replays 74 chunks of 20,000 events with the software Proportional-Derivative (PD) controller to measure rate and signal efficiency."
              meta="Software scoring &amp; threshold control · Phase 2"
            />
            <Box
              title="ROOT RNTuple C++ engine"
              sub="Streams events through the compiled hls4ml C++ network and score stage at high throughput using RDataFrame."
              meta="Multi-threaded CPU stream · Phase 3"
            />
            <Box
              tone="emulation"
              title="CPU &amp; CUDA integer emulation"
              sub="Reproduces exact fixed-point arithmetic using 64-bit integers for fast parameter sweeps—software emulation, not FPGA execution."
              meta="Emulation only, not FPGA · Phase 4"
            />
          </div>
        </div>

        {/* Swimlane 2: Hardware design & verification */}
        <div className="rounded-xl border border-fixed/30 bg-surface p-4">
          <p className="mono mb-3 text-[11.5px] tracking-wide text-fixed uppercase">Hardware design &amp; verification</p>
          <div className="flex flex-col gap-3">
            <Box
              tone="hardware"
              title="HLS synthesis (trigger_top)"
              sub="Combines the hls4ml neural network and score stage into one Vitis HLS module outputting the SSE score (thresholding stays in software)."
              meta="C-simulation on all 4,998,652 events · Phase 5"
            />
            <Box
              tone="hardware"
              title="Vivado out-of-context implementation"
              sub="Estimates FPGA logic resources (LUT, FF, DSP) and maximum clock frequency on the xcku5p target; no physical board deployment."
              meta="Synthesis &amp; place-and-route estimates · Phase 5"
            />
            <Box
              tone="hardware"
              title="RTL co-simulation"
              sub="Verifies cycle-accurate Verilog behavior against HLS C-simulation on 2,000 selected test vectors per run."
              meta="xsim RTL verification · Phase 5"
            />
          </div>
        </div>
      </div>

      <Box
        tone="result"
        title="Bit-exact agreement across every verified path"
        sub="Zero mismatches across all software replays, integer emulation, HLS C-simulation (all events), and RTL co-simulation (2,000 vectors per run)."
      />
    </div>
  );
}
