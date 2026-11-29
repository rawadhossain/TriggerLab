/** Central mapping from internal experiment identifiers to public-facing names and glossary entries. */

export type DesignPointMeta = {
  id: string;
  name: string;
  summary: string;
};

export const DESIGN_POINTS: Record<string, DesignPointMeta> = {
  DP_main: {
    id: "DP_main",
    name: "Reference fixed-point design",
    summary: "Baseline fixed-point configuration (inputs 5 frac. bits, activations 2, weights 8, round-to-nearest AP_RND, saturating 18-bit SSE).",
  },
  DP_cal: {
    id: "DP_cal",
    name: "Calibrated, training-sized fixed-point design",
    summary: "Same fractional bits and rounding as DP_main, with integer bits sized per model on training background only (+1 guard bit) and saturation (AP_SAT) throughout.",
  },
  DP_main_TRN: {
    id: "DP_main_TRN",
    name: "Reference design with truncation rounding",
    summary: "Same bit widths as DP_main, using truncation (AP_TRN) instead of round-to-nearest.",
  },
  DP_main_oracle: {
    id: "DP_main_oracle",
    name: "Evaluation-sized reference",
    summary: "DP_main with integer bit widths profiled on the evaluation events (used in Phases 1B–6 as an oracle-sizing check).",
  },
  DP_narrow_cal: {
    id: "DP_narrow_cal",
    name: "Narrower calibrated design",
    summary: "Calibrated training-sized design using 6 weight fractional bits (from DP_narrow) instead of 8.",
  },
  DP_TRN_cal: {
    id: "DP_TRN_cal",
    name: "Calibrated design with truncation rounding",
    summary: "Calibrated training-sized design using truncation (AP_TRN) instead of round-to-nearest.",
  },
  wide40: {
    id: "wide40",
    name: "High-precision control",
    summary: "40-bit fixed-point control (ap_fixed<40,24>) used in the robustness study as a near-float baseline expected to pass all checks.",
  },
  wide: {
    id: "wide",
    name: "High-precision reference",
    summary: "32-bit fixed-point reference (ap_fixed<32,16>) used in the bit-width sweep and synthesis baseline.",
  },
  wrap14: {
    id: "wrap14",
    name: "14-bit wrapping control",
    summary: "Negative control whose 14-bit sum-of-squared-errors (SSE) score accumulator wraps around on overflow instead of saturating.",
  },
  SSE_wrap14: {
    id: "SSE_wrap14",
    name: "14-bit wrapping control",
    summary: "Negative control whose 14-bit SSE score accumulator wraps around on overflow instead of saturating.",
  },
  wrap_m: {
    id: "wrap_m",
    name: "Per-model wrapping control",
    summary: "Negative control whose wrapping SSE cap is scaled to 3.4x each model's own float threshold.",
  },
  DP_cal_boundacc: {
    id: "DP_cal_boundacc",
    name: "Bounded-accumulator design",
    summary: "DP_cal with wrapping internal accumulators sized by a data-free worst-case bound, keeping saturation at layer outputs.",
  },
  DP_cal_wrapall: {
    id: "DP_cal_wrapall",
    name: "All-wrapping ablation (unsafe)",
    summary: "Ablation of DP_cal with wrapping overflow on every network type; not a safe trigger design.",
  },
};

export const SWEEP_AXES: Record<string, { id: string; name: string; description: string; xLabel: string }> = {
  A: {
    id: "A",
    name: "Weight and bias fractional precision",
    description: "Varies fractional bits of network weights and biases (wF); activations, accumulators, and the score stage stay at high precision.",
    xLabel: "weight fractional bits (wF)",
  },
  B: {
    id: "B",
    name: "Activation fractional precision",
    description: "Varies fractional bits of inputs, layer outputs, and accumulators (aF); weights and the score stage stay at high precision.",
    xLabel: "activation fractional bits (aF)",
  },
  C: {
    id: "C",
    name: "Joint weight and activation precision",
    description: "2D grid varying weight fractional bits (wF) and activation fractional bits (aF) together, plus one rounding-mode comparison.",
    xLabel: "activation fractional bits (aF)",
  },
  D: {
    id: "D",
    name: "Score-stage fractional precision",
    description: "Varies fractional bits (F) of the difference and squared-error terms in the score calculation while the network stays at high precision.",
    xLabel: "score fractional bits (F)",
  },
  D_cap: {
    id: "D_cap",
    name: "Score-accumulator ceiling",
    description: "Varies the integer bit width (ceiling = 2^bits) of the saturating sum-of-squared-errors (SSE) accumulator with score fractional bits fixed at 4.",
    xLabel: "SSE integer bits (ceiling = 2^bits)",
  },
  E: {
    id: "E",
    name: "Layer-result integer headroom",
    description: "Removes 1 or 2 integer bits from the profiled encoder and ReLU outputs under wrapping (AP_WRAP) and saturating (AP_SAT) overflow.",
    xLabel: "integer bits removed",
  },
};

export const AXIS_E_LABELS: Record<string, { label: string; removed: string }> = {
  wide: { label: "High-precision reference (no bits removed)", removed: "0" },
  E_minus1_WRAP: { label: "Remove 1 integer bit from layer outputs — wrapping overflow", removed: "1" },
  E_minus1_SAT: { label: "Remove 1 integer bit from layer outputs — saturating overflow", removed: "1" },
  E_minus2_WRAP: { label: "Remove 2 integer bits from layer outputs — wrapping overflow", removed: "2" },
  E_minus2_SAT: { label: "Remove 2 integer bits from layer outputs — saturating overflow", removed: "2" },
};

export type GlossaryEntry = {
  term: string;
  category: "Physics & Trigger" | "Fixed-Point & Hardware" | "Statistics & Robustness";
  definition: string;
};

export const GLOSSARY: GlossaryEntry[] = [
  { term: "Level-1 trigger", category: "Physics & Trigger", definition: "The first, hardware-based filtering stage of a collider detector that decides within microseconds which collision events to keep from the 40 MHz bunch-crossing stream." },
  { term: "Anomaly detection", category: "Physics & Trigger", definition: "Scoring events by how poorly a model trained on ordinary background collisions can reconstruct them, so unusual physics processes stand out without being specified in advance." },
  { term: "Autoencoder", category: "Physics & Trigger", definition: "A neural network that compresses 25 event features down to a 2-unit bottleneck and reconstructs them back to 25 outputs." },
  { term: "NPV (number of primary vertices)", category: "Physics & Trigger", definition: "Number of primary vertices, an event feature related to pileup (simultaneous proton-proton collisions in a crossing)." },
  { term: "Reconstruction error", category: "Physics & Trigger", definition: "The difference between the autoencoder's input features and its reconstructed output; larger errors indicate more unusual events." },
  { term: "SSE", category: "Physics & Trigger", definition: "Sum of squared errors across all 25 reconstructed features. Dividing SSE by 25 gives the mean squared error (MSE) anomaly score." },
  { term: "Threshold (cut)", category: "Physics & Trigger", definition: "The score boundary above which an event passes the trigger (called a cut in particle physics). Here the reference threshold is the 99.75th percentile (p99.75) of the background score distribution." },
  { term: "Signal efficiency", category: "Physics & Trigger", definition: "The fraction of true signal events (such as TT or HToAATo4B) that pass the trigger threshold." },
  { term: "Background rate", category: "Physics & Trigger", definition: "The rate (in kHz) at which ordinary background collision events pass the trigger threshold, scaled from the 40 MHz LHC crossing rate." },
  { term: "PD controller (fixed-gain & scale-adjusted)", category: "Physics & Trigger", definition: "A Proportional-Derivative feedback loop in software that adjusts the threshold every 20,000 events to hold the background rate near a target. Fixed-gain PD(a) uses Kp = 15; scale-adjusted PD(b) scales gain by each model's threshold ratio (Kp_m = 15 × cut_m / cut_ref)." },
  { term: "TT and HToAATo4B (AA)", category: "Physics & Trigger", definition: "The two signal benchmarks used for evaluation: Standard Model top-antitop quark pairs (TT) and beyond-Standard-Model Higgs-to-pseudoscalar decays H → AA → 4b (AA)." },
  { term: "Percentage points (pp)", category: "Physics & Trigger", definition: "The arithmetic difference between two percentages (for example, 84.0% minus 83.5% is 0.5 pp)." },

  { term: "Floating point", category: "Fixed-Point & Hardware", definition: "Standard computer number format with a sliding exponent, offering wide dynamic range at higher hardware cost." },
  { term: "Fixed point", category: "Fixed-Point & Hardware", definition: "Hardware number representation with a fixed total bit width and a fixed binary point separating integer and fractional bits." },
  { term: "Integer and fractional bits", category: "Fixed-Point & Hardware", definition: "In ap_fixed<W,I>, I bits represent the integer range and W − I bits represent the fractional step size 2^(−(W−I))." },
  { term: "Quantization", category: "Fixed-Point & Hardware", definition: "Converting floating-point weights, inputs, and activations to finite-precision fixed-point numbers (here done after training, without retraining)." },
  { term: "Rounding", category: "Fixed-Point & Hardware", definition: "Mapping a value to the nearest representable fixed-point grid step (AP_RND, round-to-nearest) or dropping lower bits (AP_TRN, truncation)." },
  { term: "Saturation", category: "Fixed-Point & Hardware", definition: "Clamping an overflowing value at the largest (or smallest) representable number (AP_SAT)." },
  { term: "Wrapping", category: "Fixed-Point & Hardware", definition: "Discarding overflowing high bits so a large value wraps around modulo 2^W to a small or negative value (AP_WRAP)." },
  { term: "HLS", category: "Fixed-Point & Hardware", definition: "High-Level Synthesis: compiling C++ algorithms (here via hls4ml and Vitis HLS) into hardware description code for FPGA targets." },
  { term: "RTL", category: "Fixed-Point & Hardware", definition: "Register-Transfer Level: the cycle-accurate digital circuit description produced by synthesis and verified in co-simulation." },
  { term: "II = 1", category: "Fixed-Point & Hardware", definition: "Initiation interval of 1 clock cycle: the pipelined circuit can accept a new collision event on every single clock tick." },
  { term: "LUT, FF and DSP", category: "Fixed-Point & Hardware", definition: "Core FPGA logic resources: Lookup Tables (combinational logic), Flip-Flops (registers), and Digital Signal Processing blocks (hardware multipliers)." },

  { term: "Calibration uncertainty", category: "Statistics & Robustness", definition: "Statistical variation (sigma_cal) of the float trigger when its threshold is recalibrated across 1,000 resampled background sets." },
  { term: "Confidence interval (CI)", category: "Statistics & Robustness", definition: "The 90% paired bootstrap interval of the difference (fixed-point minus float) across 1,000 resampled evaluation sets." },
  { term: "Jaccard index", category: "Statistics & Robustness", definition: "Set overlap |A ∩ B| / |A ∪ B| between events selected by fixed-point and float triggers (1.0 means identical selections)." },
  { term: "Latent activity", category: "Statistics & Robustness", definition: "The fraction of validation events in which a bottleneck ReLU unit outputs a positive value (> 0)." },
];
