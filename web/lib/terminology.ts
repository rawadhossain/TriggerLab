// Glossary: one plain definition per term, used by the glossary section and by the popovers at a
// term's first use on each page (components/Term.tsx). Identifier names live in lib/names.ts.

import { h } from "./data";

export type GlossaryEntry = { id: string; term: string; definition: string };

export const GLOSSARY: GlossaryEntry[] = [
  { id: "l1", term: "Level-1 trigger", definition: "The first, hardware filter of a collider experiment. It decides within a fixed time, for every bunch crossing, whether to keep the collision." },
  { id: "crossing", term: "Bunch crossing", definition: "One meeting of two proton bunches at the LHC; there are 40 million per second." },
  { id: "background", term: "Background", definition: "Ordinary collisions, the vast majority, which the trigger should mostly reject." },
  { id: "signal", term: "Signal", definition: "Rare collisions worth keeping. This study uses top-quark pairs (TT) and an exotic Higgs decay to four b quarks (AA)." },
  { id: "anomaly", term: "Anomaly detection", definition: "Flagging collisions that look unlike ordinary ones, without describing in advance what to look for." },
  { id: "autoencoder", term: "Autoencoder", definition: "A neural network trained to reproduce its input through a narrow middle layer. Inputs unlike the training data come out with larger errors." },
  { id: "latent", term: "Latent units", definition: "The values in the network's narrow middle layer; here there are two." },
  { id: "score", term: "Score", definition: "How badly the network reproduces a collision: the mean of the 25 squared differences between input and output." },
  { id: "sse", term: "Summed squared error", definition: "The sum of those 25 squared differences. The hardware outputs this; the score is it divided by 25." },
  { id: "accumulator", term: "Accumulator", definition: "The register that adds up a running sum, such as the 25 squared errors of the score (the score sum) or the products inside a network layer." },
  { id: "threshold", term: "Threshold", definition: "The score above which a collision passes; the replay also passes a score equal to it. Physicists call it a cut." },
  { id: "rate", term: "Background rate", definition: "How many background collisions per second pass, in kHz, scaled from the 40 MHz crossing rate." },
  { id: "efficiency", term: "Signal efficiency", definition: "The fraction of signal collisions that pass." },
  { id: "pp", term: "Percentage point (pp)", definition: "The difference between two percentages: 84 % minus 83 % is 1 pp." },
  { id: "pd", term: "PD controller", definition: "A feedback loop that moves the threshold every chunk of collisions to hold the background rate near a target." },
  { id: "float", term: "Floating point", definition: "The usual computer number format, with a movable binary point and wide range." },
  { id: "fixed", term: "Fixed point", definition: "A number format with a set number of integer bits and fraction bits, cheap and fast in hardware." },
  { id: "apfixed", term: "ap_fixed and ap_ufixed", definition: "The fixed-point types of AMD's HLS tools. ap_fixed<W,I> has W bits in total, I of them for the integer part; ap_ufixed is the unsigned version." },
  { id: "rounding", term: "Rounding", definition: "Mapping a value onto the nearest step of the grid (round to nearest) or the step below it (truncation)." },
  { id: "saturate", term: "Saturation", definition: "On overflow, storing the largest value the type can hold." },
  { id: "wrap", term: "Wrapping", definition: "On overflow, dropping the high bits, so the value restarts near zero." },
  { id: "ptq", term: "Post-training quantisation", definition: "Converting a trained float network to fixed point without retraining it." },
  { id: "hls4ml", term: "hls4ml", definition: "An open-source tool that turns trained neural networks into FPGA designs through high-level synthesis." },
  { id: "hls", term: "HLS and C-simulation", definition: "High-level synthesis builds a circuit from C++; C-simulation runs that C++ on a computer to check the results." },
  { id: "rtl", term: "RTL co-simulation", definition: "Simulating the generated circuit cycle by cycle and comparing its output with the C-simulation." },
  { id: "latency", term: "Latency and initiation interval", definition: "Latency is the time from input to output. The initiation interval is how many cycles pass before the next input can enter; 1 means a new collision every cycle." },
  { id: "sigma", term: "Calibration uncertainty", definition: "The standard deviation of float's own result when its threshold is recalibrated on resampled background, with the signal kept fixed. A fixed-point result whose 90 % interval lies inside plus or minus this band counts as equivalent to float under this test." },
  { id: "ci", term: "Confidence interval", definition: `Here, the 90 % percentile interval of the paired fixed-minus-float difference over ${h("p7_resamples").display} resamples of the collisions.` },
  { id: "prereg", term: "Pre-registration", definition: "Writing down the test and its pass rule before seeing the data it is applied to." },
];

export function glossaryEntry(id: string): GlossaryEntry {
  const e = GLOSSARY.find((g) => g.id === id);
  if (!e) throw new Error(`terminology: no glossary entry "${id}"`);
  return e;
}
