// Plain names for internal identifiers. Prose and tables show the plain name;
// deep-dive tables add the identifier as a small secondary label (components/Named.tsx).

export const DESIGN_NAMES: Record<string, string> = {
  float: "Float reference",
  DP_main: "Reference design",
  DP_main_oracle: "Evaluation-sized design",
  DP_main_TRN: "Reference design, truncation",
  DP_inF2: "Reference design, 2-bit inputs",
  DP_narrow: "Narrow-weight design",
  DP_cal: "Training-sized design",
  DP_cal_ref: "Training-sized design, reference model",
  DP_TRN_cal: "Training-sized design, truncation",
  DP_narrow_cal: "Training-sized narrow design",
  DP_cal_boundacc: "Bounded-accumulator design",
  DP_cal_wrapall: "All-wrapping ablation",
  wide: "32-bit wide control",
  wide40: "40-bit wide control",
  SSE_wrap14: "Wrapping-sum control",
  wrap14: "Wrapping-sum control, 14 integer bits",
  wrap_m: "Wrapping-sum control, per-model integer bits",
};

export const AXIS_NAMES: Record<string, string> = {
  A: "Weight and bias precision",
  B: "Activation precision",
  C: "Joint weight and activation precision",
  D: "Score-stage precision",
  D_cap: "Score-accumulator ceiling",
  E: "Layer-output integer headroom",
};

export const ENGINE_NAMES: Record<string, string> = {
  "Python hls4ml + ctypes": "Python with the hls4ml network",
  "ROOT C++ engine, 1 thread": "C++ engine, one thread",
  "ROOT C++ engine, ImplicitMT 24 threads": "C++ engine, 24 threads",
  "Integer emulation, 1 CPU thread": "Integer emulation, one CPU thread",
  "Integer emulation, GPU incl. copies": "Integer emulation on GPU, with memory copies",
  "Integer emulation, GPU kernel only": "Integer emulation on GPU, kernel only",
};

/** Model id (ref, seed1 ... seed9) to its plain name. */
export function modelName(id: string): string {
  if (id === "ref") return "Reference model";
  const m = id.match(/^seed(\d)$/);
  if (!m) throw new Error(`names: unknown model id "${id}"`);
  return `Model ${m[1]}`;
}

export function designName(id: string): string {
  const n = DESIGN_NAMES[id];
  if (!n) throw new Error(`names: no plain name for "${id}"`);
  return n;
}

/** Plain label for one sweep config id, built from per-axis rules. */
export function sweepLabel(c: { axis: string; name: string; x: number | null }): string {
  const { axis, name, x } = c;
  if (axis === "base") return "32-bit wide control: ap_fixed<32,16> everywhere";
  if (axis === "A") return `Weights and biases with ${x} fractional bits; everything else wide`;
  if (axis === "B") return `Inputs, layer outputs and accumulators with ${x} fractional bits; weights and score stage wide`;
  if (axis === "C") {
    const m = name.match(/^C_wF(\d+)_aF(\d+)/);
    if (!m) throw new Error(`names: bad axis C id "${name}"`);
    return `Weights ${m[1]} and activations ${m[2]} fractional bits; score stage wide${name.endsWith("_RND") ? "; AP_RND instead of AP_TRN" : ""}`;
  }
  if (axis === "D") return `Score-stage difference and square terms with ${x} fractional bits; saturating SSE with 32 integer bits; network wide`;
  if (axis === "D_cap") return `Saturating SSE capped at 2^${x}; score fractional bits 4; network wide`;
  if (axis === "E") {
    const k = x === 1 ? "one integer bit" : "two integer bits";
    return `Layer outputs (encoder result and its ReLU), ${k} fewer than profiled, ${name.endsWith("WRAP") ? "wrapping" : "saturating"} overflow`;
  }
  throw new Error(`names: unknown sweep axis "${axis}"`);
}
