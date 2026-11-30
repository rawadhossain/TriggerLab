# TriggerLab

At the LHC, the Level-1 trigger uses FPGAs to decide within nanoseconds which collisions to keep. TriggerLab studies how fixed-point arithmetic affects a CMS-inspired anomaly detection model, from training on CMS open data to hardware synthesis and RTL co-simulation on an `xcku5p` FPGA.

<p align="center">
  <img src="docs/assets/hero-demo.gif" alt="TriggerLab dark-mode collision visualizer toggling between saturating and 14-bit wrapping accumulators" width="880" />
</p>

**Start here:** [Live site](https://trigger-lab.vercel.app) · [Report](docs/REPORT_v2.md) 

I built **TriggerLab** to explore a simple question: **What happens when an FPGA-based anomaly trigger overflows?** Using CMS open data, I took a small autoencoder from floating-point arithmetic to FPGA-style fixed-point hardware and followed it through training, simulation and hardware implementation.

**TriggerLab** is inspired by CMS trigger research, but it is an independent implementation. I designed the study and checked the results.

## Relation to CMS work
TriggerLab draws inspiration from CMS work on AXOL1TL and CICADA. CMS uses quantization-aware training and deploys only the encoder in its AXOL1TL trigger. This study instead uses post-training quantisation on the full network and explores numerical overflow in fixed-point hardware.

The following CMS publications provide the background for this work:

1. CMS Collaboration, "Unsupervised anomaly detection for real-time data acquisition in the CMS experiment at the Large Hadron Collider", [CMS-PAS-MLG-25-001](https://cms-results.web.cern.ch/cms-results/public-results/preliminary-results/MLG-25-001/index.html) (2026).
2. T. A. Vami for the CMS Collaboration, "Model-independent searches and anomaly detection at the CMS experiment", [arXiv:2609.31739](https://arxiv.org/abs/2609.31739).
3. A. Gandrakota for the CMS Collaboration, "Real-time Anomaly Detection at the L1 Trigger of CMS Experiment", [arXiv:2411.19506](https://arxiv.org/abs/2411.19506).

CMS's Run 3 Global Trigger test crate uses Virtex-7 FPGAs. TriggerLab's hardware estimates target a Kintex UltraScale+ `xcku5p` and are based on synthesis and implementation results, not measurements from a physical FPGA.

## Why fixed point can fail silently

A Level-1 anomaly trigger passes only about 0.25% of background collisions (`p99.75` cut at `192.823`), so it sits deep in the tail of the score distribution. When an online proportional-derivative (PD) controller adjusts that threshold to hold a target background rate, you might expect any numerical bug in the FPGA arithmetic to show up immediately as a rate spike or drop.

With a 14-bit wrapping sum-of-squared-errors accumulator (`SSE_wrap14`, ceiling `655.36`), the highest-scoring collisions wrap modulo `2^14` down to small numbers and get rejected. Under PD rate replay, `TT` signal efficiency drops by `11.919 pp`, while the background rate stays normal at a `82.32 kHz` mean (compared with `81.80 kHz` for float). Looking at trigger rates alone gives no sign that signal efficiency collapsed.

<p align="center">
  <img src="docs/assets/diagram-hardware-and-overflow.png" alt="Wrapping accumulator silent failure and tree vs sequential latency comparison" width="940" />
</p>

## What works, and what breaks across seeds

When intermediate types are sized properly and overflow saturates cleanly (`DP_main`), fixed point tracks float closely across `4,998,652` CMS 2016 Open Data collisions (`100.01 kHz` background rate at the float cut, `-0.043 / -0.009 pp` matched-rate `TT / AA` shift). In the PD replay the final `TT / AA` efficiencies shift by `-0.028 / -0.005 pp`. Reordering the 25-term saturating score chain into an adder tree keeps every score bit-identical while cutting latency at `5 ns` (`II = 1`) from `21` cycles (`105 ns`) to `10` cycles (`50 ns`) on `xcku5p-ffvb676-2-e`.

To see if one quantisation recipe holds across training runs, I fixed a TOST-style equivalence test before training five additional PyTorch seeds alongside the first five (`10` models total). Using training-background-sized integer bits (`DP_cal`), `7 of 10` models pass all seven physics and rate metrics within calibration uncertainty: `seed2` fails clearly on 6 of 7 metrics (`-0.248 pp` matched `TT`), and `seed3` and `seed8` miss matched `AA` by `0.004 pp` and `0.002 pp`. On the reference model, replacing saturating MAC accumulators with data-free worst-case bounded wrapping accumulators (`DP_cal_boundacc`) recovers the latency penalty of saturation (`24` down to `11` cycles, `55 ns`) with identical bits on every event.

## Pipeline and verification

The same `25 -> 2 -> 25` autoencoder and SSE score run in five implementations, and each link of the chain is checked against the others with zero mismatches.

<p align="center">
  <img src="docs/assets/diagram-architecture.png" alt="TriggerLab pipeline and zero-mismatch verification chain" width="940" />
</p>

## Key numbers at a glance

| Comparison (`DP_main` vs float, reference model) | Result |
|---|---|
| Background rate at float cut (`192.823`) | `100.01 kHz` (`float`: `100.01 kHz`) |
| Decision flips at float cut (`bkg / TT / AA`) | `28 / 1,526 / 255` (`28` of `4,156` bkg) |
| Matched-rate efficiency shift (`dTT / dAA`) | `-0.043 / -0.009 pp` |
| PD replay cumulative shift (`dTT / dAA`) | `-0.028 / -0.005 pp` (`Kp = 15`) |
| `SSE_wrap14` PD shift / mean bkg rate | `-11.919 pp` `TT` / `82.32 kHz` (`float`: `81.80 kHz`) |
| `DP_main` tree hardware (`xcku5p`, `5 ns`, `II = 1`) | `10 cyc / 50 ns`, `4,454 LUT / 3,722 FF / 80 DSP`, `248.9 MHz` |
| Exactness checks (Python, ROOT C++, CUDA/CPU, HLS C-sim) | `0` mismatches: `3 x 1,662,241` events for ROOT C++ and CUDA/CPU, `4,998,652` per point for HLS C-sim (`2,000` vecs in RTL co-sim) |

<details>
<summary>Full physics comparison and Vivado synthesis/routing tables (7 hardware runs)</summary>

Physics parity (real-data stream, float cut `192.823`):

| Design | Bkg rate at float cut | Flips (bkg / TT / AA) | Matched-rate dTT / dAA | PD replay cum. TT / AA | PD delta vs float |
|---|---:|---:|---:|---:|---:|
| `float` | `100.01 kHz` | - | - | `83.836% / 12.541%` | - |
| `DP_main` (RND) | `100.01 kHz` | `28 / 1,526 / 255` | `-0.043 / -0.009 pp` | `83.808% / 12.536%` | `-0.028 / -0.005 pp` |
| `DP_main_TRN` (TRN) | `101.14 kHz` | `117 / 8,301 / 1,416` | `-0.313 / -0.072 pp` | `83.582% / 12.491%` | `-0.254 / -0.050 pp` |
| `wide` (`<32,16>`) | `99.99 kHz` | `1 / 11 / 3` | `-0.000 / +0.000 pp` | not replayed | not replayed |

Hardware synthesis and routing (`xcku5p-ffvb676-2-e`, `II = 1`, out-of-context):

| Run | Clock | Latency (cycles / ns) | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---:|---:|---:|---:|
| `DP_main` sequential | `5.0 ns` | `21 / 105 ns` | `4,816 / 4,220 / 80` | `0.599 ns / 227.2 MHz` |
| `DP_main` tree | `5.0 ns` | `10 / 50 ns` | `4,454 / 3,722 / 80` | `0.982 ns / 248.9 MHz` |
| `DP_main` sequential | `2.778 ns` | `40 / 111 ns` | `4,571 / 6,549 / 80` | `0.357 ns / 413.1 MHz` |
| `DP_main` tree | `2.778 ns` | `19 / 52.8 ns` | `4,388 / 5,854 / 80` | `0.188 ns / 386.1 MHz` |
| `DP_cal` (ref, tree) | `5.0 ns` | `24 / 120 ns` | `7,013 / 5,631 / 80` | `1.254 ns / 267.0 MHz` |
| `DP_cal_boundacc` (ref, tree) | `5.0 ns` | `11 / 55 ns` | `4,643 / 3,565 / 80` | `0.757 ns / 235.7 MHz` |
| `wide` (sequential) | `5.0 ns` | `15 / 75 ns` | `22,769 / 7,687 / 102` | `0.446 ns / 219.6 MHz` |

</details>

## Website

[Visit the TriggerLab website](https://trigger-lab.vercel.app)

TriggerLab includes a website for exploring the results. You can adjust the anomaly threshold, explore the precision heatmap, step through the PD replay, and compare results across ten trained models.

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/web-hero.png" alt="TriggerLab website landing page in dark mode" />
      <br /><sub>Landing page and live collision-score stream (dark mode)</sub>
    </td>
    <td width="50%">
      <img src="docs/assets/web-precision-dark.png" alt="Precision sweep dark theme" />
      <br /><sub>Interactive precision sweep heatmap (dark mode)</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/assets/web-forest.png" alt="Ten-model robustness forest plot in dark mode" width="760" />
      <br /><sub>Ten-model paired equivalence forest plot and controls (dark mode)</sub>
    </td>
  </tr>
</table>

```bash
cd web && npm install && npm run dev
```

Open `http://localhost:3000` (or run `npm run build` for the static export in `web/out/`). See [web/README.md](web/README.md) for screenshot and data export scripts.

## Stack and target hardware

| Layer | Tools and target |
|---|---|
| Training and data | Python, PyTorch, NumPy, HDF5, `pytest`, CMS 2016 Open Data |
| Fixed-point and synthesis | `hls4ml` (`1.3.1`), C++, AMD Vitis HLS (`2025.2.1`), AMD Vivado (`2025.2.1`), RTL co-simulation |
| Streaming and emulation | ROOT (`6.40.04`, `RNTuple`, `RDataFrame`), CUDA (`13.1`), CPU `int64` emulation |
| Target FPGA (OOC) | AMD/Xilinx Kintex UltraScale+ `xcku5p-ffvb676-2-e` |
| OS and web app | Linux / Ubuntu (WSL2), Next.js, TypeScript, MDX, Tailwind CSS |

## Repository layout

| Path | Contents |
|---|---|
| `src/l1trig/` | Python packages for data (`data`), float training (`ae`), hls4ml PTQ (`hls`), PD replay (`control`), ROOT stream (`root`), CUDA prep (`cuda`), synthesis (`synth`), and robustness checks (`robust`) |
| `cpp/engine/` | ROOT `RNTuple` + `RDataFrame` C++ scoring engine |
| `cpp/cuda/` | Plain `int64` fixed-point emulation (CPU and CUDA kernel) |
| `configs/` | YAML configs driving training, sweeps, replays, synthesis, and robustness checks |
| `results/` | Committed JSON, CSV, schedule reports, and PNG/PDF plots |
| `tests/` | Unit tests for data inventory, float/HLS/ROOT/CUDA parity, and replay |
| `docs/` | Reports ([REPORT.md](docs/REPORT.md)), [robustness protocol](docs/PROTOCOL_robustness_study.md), [decision log](docs/DECISIONS.md) |
| `web/` | Static Next.js + MDX interactive site |

## Reproducing the study

Conda environments live in `env/` (`l1trig`, `l1root`, `l1cuda`, and `autotrig` for upstream baseline checks). AMD Vitis/Vivado `2025.2.1` runs in a separate `Ubuntu-24.04` WSL distro via `/mnt/f/triggerlab_hls`.

<details>
<summary>Step-by-step commands to build environments, run all stages, and execute tests</summary>

```bash
# Main environment and tests
conda env create -f env/environment.yml && conda activate l1trig && pip install -e .
pytest -q

# Data download and upstream baseline
python -m l1trig.data.download && python -m l1trig.data.inventory
# In autotrig env inside third_party/Adaptive-ParticlePhysics-Triggers:
#   python3 -m Control.singletrigger --bkgType=RealData

# Float model training, validation, and seed spread
python -m l1trig.ae.train configs/float_model.yaml --bkg realdata
python -m l1trig.ae.validate configs/float_model.yaml
python -m l1trig.ae.seeds configs/float_model.yaml --bkg realdata
python -m l1trig.ae.ranges configs/float_model.yaml

# Fixed-point sweep and design points
python -m l1trig.hls.check_wide configs/precision_study_hls.yaml
python -m l1trig.hls.sweep configs/precision_study_sweep.yaml
python -m l1trig.hls.design_points configs/precision_study_design_points.yaml

# Adaptive PD-controller replay
python -m l1trig.control.replay configs/adaptive_replay.yaml
python -m l1trig.control.plot configs/adaptive_replay.yaml

# ROOT RNTuple + C++ RDataFrame engine
conda env create -f env/environment_root.yml && conda run -n l1root pip install --no-deps -e .
conda run -n l1root python -m l1trig.root.convert configs/cpp_engine.yaml
conda run -n l1root cmake -S cpp/engine -B build/root/engine -DCMAKE_BUILD_TYPE=Release
conda run -n l1root cmake --build build/root/engine -j 8
conda run -n l1root build/root/engine/engine build/root/realdata_stream.root events results/adaptive_replay/replay_summary.csv build/root 1
python -m l1trig.root.check configs/cpp_engine.yaml

# Integer emulation (CPU and CUDA)
conda env create -f env/environment_cuda.yml
conda run -n l1root python -m l1trig.cuda.dump_inputs configs/integer_emulation.yaml
conda run -n l1cuda cmake -S cpp/cuda -B build/cuda/build -DCMAKE_BUILD_TYPE=Release
conda run -n l1cuda cmake --build build/cuda/build -j 8
conda run -n l1cuda build/cuda/build/score_gpu DP_main build/cuda build/cuda 20 256
python -m l1trig.cuda.check configs/integer_emulation.yaml

# HLS C-sim, synthesis, Vivado OOC P&R, and RTL co-sim (Ubuntu-24.04)
python -m l1trig.synth.project configs/hardware_flow.yaml
python -m l1trig.synth.csim configs/hardware_flow.yaml
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/hardware_flow_chain.sh
python -m l1trig.synth.cosim configs/hardware_flow.yaml prepare
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/cosim.sh p5_DP_main_5ns p5_DP_main_tree_5ns p5_DP_main_TRN_5ns p5_DP_narrow_5ns
python -m l1trig.synth.cosim configs/hardware_flow.yaml summary
python -m l1trig.synth.report configs/hardware_flow.yaml && python -m l1trig.synth.plot configs/hardware_flow.yaml
```

</details>

<details>
<summary>Scope notes and claims boundary</summary>

- Hardware results come from HLS C synthesis, Vivado out-of-context synthesis and implementation, and RTL co-simulation on `xcku5p-ffvb676-2-e`. Nothing ran on a physical FPGA, and `xcku5p` is a Kintex UltraScale+ part, while CMS runs its anomaly-detection networks in the Run 3 Global Trigger test crate on Xilinx Virtex-7 FPGAs ([arXiv:2411.19506](https://arxiv.org/abs/2411.19506), abstract and section 2.2).
- `trigger_top` outputs the raw SSE score (`sse_t`); threshold comparison and the PD controller run in software only.
- Post-route Fmax values (`1 / (period - WNS)`) are for register-to-register paths at a single constrained clock period (`5 ns` or `2.778 ns`) without I/O constraints.
- HLS LUT estimates overstate Vivado post-synthesis LUTs by `2.5-3.3x` for the `DP_*` runs (`~1.0x` for `wide`); quote the Vivado numbers.
- Earlier fixed-point stages (`DP_main`, `DP_main_TRN`, `wide`) used oracle-sized integer bits profiled on evaluation events (`src/l1trig/ae/ranges.py:68-77`). The 10-model study verified that training-background sizing (`DP_cal`) makes zero decision differences relative to `DP_main_oracle` across all 10 models and every tested threshold.

</details>

## References

- Dataset: [CMS 2016 Open Data derived L1 jet samples](https://zenodo.org/records/17399948) (`10.5281/zenodo.17399948`, CC BY 4.0)
- Upstream repository: [Shaghayegh-E/Adaptive-ParticlePhysics-Triggers](https://github.com/Shaghayegh-E/Adaptive-ParticlePhysics-Triggers)
- Emami et al., "Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time", [arXiv:2601.08910](https://arxiv.org/abs/2601.08910)
- Ding et al., "Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", [arXiv:2606.23993](https://arxiv.org/abs/2606.23993)
