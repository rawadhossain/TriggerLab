/** Section 4: the workflow of README.md's Mermaid diagram, as accessible HTML boxes. */
function Box({ title, sub, code, tone = "plain" }: { title: string; sub?: string; code?: string; tone?: "plain" | "emulation" | "fpga" | "branch" | "result" }) {
  const border =
    tone === "branch" ? "border-dashed border-[var(--rule-strong)]" : tone === "result" ? "border-text/30" : "border-rule";
  return (
    <div className={`flex flex-col gap-1 rounded-lg border ${border} bg-bg px-4 py-3`}>
      <span className="text-[15px] leading-[22px] text-text">{title}</span>
      {sub && <span className="text-[13px] leading-5 text-text-2">{sub}</span>}
      {code && <span className="mono text-[12px] leading-4 text-muted">{code}</span>}
      {tone === "emulation" && <span className="mono text-[12px] leading-4 text-text-2">emulation, not FPGA</span>}
    </div>
  );
}

function Down() {
  return <div aria-hidden className="mx-auto h-6 w-px bg-[var(--rule-strong)]" />;
}

export function ArchitectureDiagram() {
  return (
    <div role="group" aria-label="Workflow from data to bit-exact checks">
      <div className="grid gap-6 md:grid-cols-[1fr_minmax(0,300px)] md:items-start">
        <div className="flex flex-col">
          <Box title="CMS 2016 Open Data" sub="derived L1 jet samples, Zenodo" code="l1trig.data" />
          <Down />
          <Box title="1A  Float autoencoder" sub="PyTorch, training only" code="l1trig.ae" />
          <Down />
          <Box title="1B  hls4ml fixed-point PTQ" sub="bit-width sweep, design points" code="l1trig.hls" />
          <Down />
        </div>
        <div className="flex flex-col md:pt-[88px]">
          <Box
            tone="branch"
            title="7  Robustness study"
            sub="ten independently trained models; reruns 1A, the 1B flow and the Python replay; DP_cal hardware for the reference model only"
            code="l1trig.robust"
          />
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Four execution paths">
        <li><Box title="2  Python replay with PD controller" sub="float, DP_main, DP_main_TRN, SSE_wrap14, A_wF4" code="l1trig.control" /></li>
        <li><Box title="3  ROOT RNTuple C++ engine" sub="with PD replay, DP_main" code="l1trig.root, cpp/engine" /></li>
        <li><Box tone="emulation" title="4  CUDA and CPU integer emulation" sub="DP_main, DP_main_TRN, SSE_wrap14" code="l1trig.cuda, cpp/cuda" /></li>
        <li><Box title="5  FPGA flow" sub="HLS trigger_top, Vivado out-of-context synthesis and place-and-route, RTL co-simulation" code="l1trig.synth" /></li>
      </ul>
      <Down />
      <Box tone="result" title="Zero mismatches across the tested comparisons" sub="RTL co-simulation on selected vectors per run, not every event" />
    </div>
  );
}
