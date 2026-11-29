# TriggerLab

Fixed-point verification and FPGA synthesis of a CMS-style Level-1 anomaly-detection trigger, from PyTorch training on CMS open data to Vivado out-of-context place-and-route and RTL co-simulation on `xcku5p`.


<p align="center">
  <img src="docs/assets/hero-demo.gif" alt="TriggerLab dark-mode collision visualizer toggling between saturating and 14-bit wrapping accumulators" width="880" />
</p>

## What this repository does

At the LHC, the Level-1 trigger runs on FPGAs using fixed-point arithmetic instead of floating point. Recent self-driving trigger work scores incoming collisions with a small autoencoder (`25 -> 2 -> 25`, ReLU, per-event MSE) and tunes the threshold online with a proportional-derivative (PD) rate controller, passing only about 0.25% of background events in the upper tail of the score distribution.

Because the threshold sits that deep in the tail, small rounding shifts or integer overflows decide which collisions pass. This repository carries one end-to-end study across the full software and hardware stack: training and validating the autoencoder on CMS 2016 Open Data, sweeping 46 `hls4ml` fixed-point precision and rounding configs, replaying the adaptive PD rate controller, matching scores bit-for-bit across Python, ROOT (`RNTuple` and `RDataFrame`), CUDA, and CPU `int64` integer emulation, running Vitis HLS synthesis, Vivado out-of-context place-and-route, and RTL co-simulation on an AMD/Xilinx Kintex UltraScale+ `xcku5p-ffvb676-2-e`, and testing equivalence across ten retrained models.

## Stack and target hardware

| Layer | Tools and target |
|---|---|
| Training and data | Python, PyTorch, NumPy, HDF5, `pytest`, CMS 2016 Open Data |
| Fixed-point and synthesis | `hls4ml` (`1.3.1`), C++, AMD Vitis HLS (`2025.2.1`), AMD Vivado (`2025.2.1`), RTL co-simulation |
| Streaming and emulation | CERN ROOT (`6.40.04`, `RNTuple`, `RDataFrame`), CUDA (`13.1`), CPU `int64` emulation |
| Target FPGA (OOC) | AMD/Xilinx Kintex UltraScale+ `xcku5p-ffvb676-2-e` |
| OS and web app | Linux / Ubuntu (WSL2), Next.js, TypeScript, MDX, Tailwind CSS |

## Architecture and verification chain

Every implementation computes the same fixed-point network and sum-of-squared-errors (SSE) score, matching with zero mismatches across all tested comparisons.

<p align="center">
  <img src="docs/assets/diagram-architecture.png" alt="TriggerLab pipeline and zero-mismatch verification chain" width="960" />
</p>

## Key findings

1. On the reference model, `DP_main` keeps the background rate at the float threshold (`192.823`) at `100.01 kHz`, identical to float. Matched-rate signal shifts are `-0.043 pp` (TT) and `-0.009 pp` (AA), and final PD-controller cumulative shifts are `-0.028 pp` (TT) and `-0.005 pp` (AA). Out of `4,156` selected background collisions at the float cut, `28` (`0.67%`) flip.
2. With a 14-bit wrapping SSE accumulator (`SSE_wrap14`, ceiling `655.36`), high-score events wrap modulo `2^14` down to low scores and get rejected. Under PD rate control, TT efficiency drops by `11.919 pp` while the background rate stays normal (`82.32 kHz` mean vs `81.80 kHz` in float), so rate-only monitoring misses the signal loss.
3. Reordering the 25-term saturating SSE into an adder tree keeps every score bit-identical across all `4,998,652` events while cutting `DP_main` trigger latency at `5 ns` (`II = 1`) from `21` cycles (`105 ns`) to `10` cycles (`50 ns`) with `4,454` LUTs, `3,722` FFs, `80` DSPs, and `248.9 MHz` post-route Fmax.
4. Under a pre-registered 10-model TOST-style check (`ref` plus seeds `1..9`) using training-background-sized types (`DP_cal`), `7` models pass all 7 metrics inside calibration uncertainty. `seed2` fails 6 of 7 metrics (matched TT `-0.248 pp`), while `seed3` and `seed8` miss matched AA narrowly (`0.004 pp` and `0.002 pp` past the margin).
5. On the reference model, replacing saturating network accumulators with data-free worst-case bounded wrapping accumulators (`DP_cal_boundacc`) cuts latency from `24` cycles (`120 ns`) to `11` cycles (`55 ns`) with bit-identical scores on all `4,998,652` events.

<p align="center">
  <img src="docs/assets/diagram-hardware-and-overflow.png" alt="Wrapping accumulator silent failure and tree vs sequential latency comparison" width="960" />
</p>

## Headline numbers

### Physics parity (real-data stream, float cut `192.823`)

| Design | Bkg rate at float cut | Flips (bkg / TT / AA) | Matched-rate dTT / dAA | PD replay cum. TT / AA | PD delta vs float |
|---|---:|---:|---:|---:|---:|
| `float` | `100.01 kHz` | - | - | `83.836% / 12.541%` | - |
| `DP_main` (RND) | `100.01 kHz` | `28 / 1,526 / 255` | `-0.043 / -0.009 pp` | `83.808% / 12.536%` | `-0.028 / -0.005 pp` |
| `DP_main_TRN` (TRN) | `101.14 kHz` | `117 / 8,301 / 1,416` | `-0.313 / -0.072 pp` | `83.582% / 12.491%` | `-0.254 / -0.050 pp` |
| `wide` (`<32,16>`) | `99.99 kHz` | `1 / 11 / 3` | `-0.000 / +0.000 pp` | not replayed | not replayed |

### Hardware synthesis and routing (`xcku5p-ffvb676-2-e`, `II = 1`, out-of-context)

| Run | Clock | Latency (cycles / ns) | Post-synth LUT / FF / DSP | Post-route WNS / Fmax |
|---|---:|---:|---:|---:|
| `DP_main` sequential | `5.0 ns` | `21 / 105 ns` | `4,816 / 4,220 / 80` | `0.599 ns / 227.2 MHz` |
| `DP_main` tree | `5.0 ns` | `10 / 50 ns` | `4,454 / 3,722 / 80` | `0.982 ns / 248.9 MHz` |
| `DP_main` sequential | `2.778 ns` | `40 / 111 ns` | `4,571 / 6,549 / 80` | `0.357 ns / 413.1 MHz` |
| `DP_main` tree | `2.778 ns` | `19 / 52.8 ns` | `4,388 / 5,854 / 80` | `0.188 ns / 386.1 MHz` |
| `DP_cal` (ref, tree) | `5.0 ns` | `24 / 120 ns` | `7,013 / 5,631 / 80` | `1.254 ns / 267.0 MHz` |
| `DP_cal_boundacc` (ref, tree) | `5.0 ns` | `11 / 55 ns` | `4,643 / 3,565 / 80` | `0.757 ns / 235.7 MHz` |
| `wide` (sequential) | `5.0 ns` | `15 / 75 ns` | `22,769 / 7,687 / 102` | `0.446 ns / 219.6 MHz` |

These are synthesis, Vivado out-of-context place-and-route, and RTL co-simulation results on `xcku5p`, not measurements on physical FPGA hardware.

## Interactive website

The `web/` directory holds a static Next.js site with interactive threshold sliders, bit-width heatmaps, PD chunk playback, and the 10-model forest plots.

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

Run the site locally:

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000` (or `npm run build` to generate the static export in `web/out/`). See [web/README.md](web/README.md) for screenshot and data export scripts.

## Repository layout

| Path | Contents |
|---|---|
| `src/l1trig/` | Python packages for data (`data`), float training (`ae`), hls4ml PTQ (`hls`), PD replay (`control`), ROOT stream (`root`), CUDA prep (`cuda`), synthesis (`synth`), and robustness checks (`robust`) |
| `cpp/engine/` | ROOT `RNTuple` + `RDataFrame` C++ scoring engine |
| `cpp/cuda/` | Plain `int64` fixed-point emulation (CPU and CUDA kernel) |
| `configs/` | YAML configs driving training, sweeps, replays, synthesis, and robustness checks |
| `results/` | Committed JSON, CSV, schedule reports, and PNG/PDF plots |
| `tests/` | Unit tests for data inventory, float/HLS/ROOT/CUDA parity, and replay |
| `docs/` | Reports ([REPORT_v2.md](docs/REPORT_v2.md), [REPORT.md](docs/REPORT.md)), [SPEC.md](docs/SPEC.md), [DECISIONS.md](docs/DECISIONS.md), and [NAMING.md](docs/NAMING.md) |
| `web/` | Static Next.js + MDX interactive site |

## Reproducing the study

Conda environment files live in `env/` (`l1trig` for Python/PyTorch/`hls4ml`, `l1root` for ROOT 6.40.04, `l1cuda` for CUDA 13.1, and `autotrig` for upstream baseline checks). AMD Vitis/Vivado 2025.2.1 runs in an `Ubuntu-24.04` WSL distro via `/mnt/f/triggerlab_hls`.

<details>
<summary>All commands to build environments, run pipelines, and execute tests</summary>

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

## Claims boundary

- Hardware results come from HLS C synthesis, Vivado out-of-context synthesis and implementation, and RTL co-simulation on `xcku5p-ffvb676-2-e`. Nothing ran on a physical FPGA, and `xcku5p` is a Kintex UltraScale+ part while CMS L1 hardware uses Virtex-family FPGAs.
- `trigger_top` outputs the raw SSE score (`sse_t`); threshold comparison and the PD controller run in software only.
- Post-route Fmax values (`1 / (period - WNS)`) are for register-to-register paths at a single constrained clock period (`5 ns` or `2.778 ns`) without I/O constraints.
- HLS LUT estimates overstate Vivado post-synthesis LUTs by `2.5-3.3x` for the `DP_*` runs (`~1.0x` for `wide`); use the Vivado numbers when comparing resource cost.
- Earlier fixed-point stages (`DP_main`, `DP_main_TRN`, `wide`) used oracle-sized integer bits profiled on evaluation events (`src/l1trig/ae/ranges.py:68-77`). The 10-model study verified that training-background sizing (`DP_cal`) makes zero decision differences relative to `DP_main_oracle` across all 10 models and every tested threshold.

## References

- Dataset: CMS 2016 Open Data derived L1 jet samples, Zenodo `10.5281/zenodo.17399948` (CC BY 4.0)
- Emami et al., "Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time", `arXiv:2601.08910`
- Ding et al., "Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", `arXiv:2606.23993`
