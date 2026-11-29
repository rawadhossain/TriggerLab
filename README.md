# TriggerLab

At the LHC, the first trigger stage runs on FPGAs, which compute with a fixed number of bits instead
of floating point. This project asks whether a CMS-style anomaly-detection (AD) Level-1 trigger, which
scores each collision with an autoencoder, keeps its background rate and signal efficiency when the
network and its score run in FPGA fixed-point arithmetic instead of float. It also asks what the full
trigger (network + score) costs in latency and resources when synthesised.

Website: TODO_SITE_URL

**What I built.** I retrained the autoencoder on CMS 2016 Open Data, converted it to fixed point with
hls4ml, and computed the same scores in Python, a ROOT C++ engine, CUDA/CPU integer emulation and HLS
C-simulation. These paths agree with 0 mismatches at every step and cover all events; RTL
co-simulation of the synthesised trigger agrees too, on 2,000 selected vectors per run (top-score
background, saturated-jet and random events).

For the reference model and its fixed-point design DP_main, paired against float, the background rate
at the float cut is 100.01 kHz (same as float). Matched-rate dTT / dAA are -0.043 / -0.009 pp, the
PD-controller final cumulative dTT / dAA are -0.028 / -0.005 pp, and 28 of 4156 selected background
events change at the float cut.

**Three findings.**

1. **A wrapping score accumulator fails silently.** With a 14-bit wrapping accumulator (SSE_wrap14),
   high-score events wrap to low scores and TT efficiency under the PD controller drops by 11.919 pp,
   while the background rate stays normal (mean 82.32 kHz against 81.80 kHz for float), so rate
   monitoring would not reveal the loss.
2. **A tree score stage cuts latency with identical bits.** A bit-exact tree form of the saturating
   score stage cuts the DP_main trigger latency at 5 ns from 21 cycles (105 ns) to 10 cycles (50 ns),
   II = 1, on xcku5p; these are synthesis estimates, not hardware.
3. **Ten trained models, three failures.** The training-sized recipe DP_cal is equivalent to float
   within calibration uncertainty in 7 of 10 models, so the pre-registered H1 (all 10) is not
   supported: seed2 fails 6 of 7 metrics, and seed3 and seed8 fail matched AA narrowly.

Also: for the reference model only, statically bounded wrapping accumulators bring DP_cal from 24 to
11 cycles (55 ns), bit-identical to DP_cal on all 4,998,652 events. Training-sized (DP_cal) and
oracle-sized (DP_main_oracle) types make identical decisions at every threshold checked, although
their scores differ at and above 655.36. The pattern that lower-score-scale models show larger effects
is exploratory and confounded with latent usage.

Full write-up, interpretation and the source of every number: [docs/REPORT.md](docs/REPORT.md).

## Architecture

```mermaid
flowchart TD
    D["CMS 2016 open data"] --> A1["Float model: float autoencoder<br/>PyTorch, training only"]
    A1 --> B1["Precision study: hls4ml fixed-point PTQ<br/>bit-width sweep, design points"]
    B1 --> P2["Adaptive replay: Python replay with PD controller<br/>float, DP_main, DP_main_TRN, SSE_wrap14, A_wF4"]
    B1 --> P3["C++ engine: ROOT RNTuple C++ engine with PD replay<br/>DP_main"]
    B1 --> P4["Integer emulation: CUDA and CPU integer emulation<br/>emulation, not FPGA<br/>DP_main, DP_main_TRN, SSE_wrap14"]
    B1 --> P5["Hardware flow: HLS trigger_top, Vivado OOC synthesis and place-and-route, RTL cosim<br/>C-sim: all design points incl. tree<br/>cosim: DP_main, DP_main tree, DP_main_TRN, DP_narrow"]
    P2 --> Z["Zero mismatches across the tested comparisons,<br/>with RTL co-simulation on 2,000 selected vectors per run."]
    P3 --> Z
    P4 --> Z
    P5 --> Z
    A1 -. "reruns float model training, the precision study hls4ml flow and the Python replay;<br/>integer emulation CPU build as a cross-check on one model" .-> R7["Robustness study<br/>10 retrained models, TOST-style"]
    R7 -. "reference-model DP_cal only" .-> P5
```

CUDA and CPU are emulation paths, not FPGA implementations. trigger_top outputs the SSE score and
implements no comparison. The PD controller runs in software only and is not in the synthesised
design. RTL co-simulation covers 2,000 selected vectors per run, not every event.

## Headline numbers

Physics (real-data stream; float cut = p99.75 of float background score):

| | float | DP_main | DP_main_TRN | wide |
|---|---|---|---|---|
| Bkg rate at the float cut [kHz] | 100.01 | 100.01 | 101.14 | 99.99 |
| Decision flips vs float, bkg / TT / AA | - | 28 / 1526 / 255 | 117 / 8301 / 1416 | 1 / 11 / 3 |
| Matched-rate ΔTT / ΔAA [pp] | - | -0.043 / -0.009 | -0.313 / -0.072 | -0.000 / +0.000 |
| PD replay final cum. TT / AA [%] | 83.836 / 12.541 | 83.808 / 12.536 | 83.582 / 12.491 | not replayed |
| PD replay Δ vs float TT / AA [pp] | - | -0.028 / -0.005 | -0.254 / -0.050 | not replayed |

Hardware (xcku5p-ffvb676-2-e; HLS 2025.2.1 C synthesis, Vivado out-of-context):

| | DP_main sequential | DP_main tree | wide (sequential) |
|---|---|---|---|
| Latency @ 5 ns (cycles / ns), II | 21 / 105, 1 | 10 / 50, 1 | 15 / 75, 1 |
| Post-synth LUT / FF / DSP @ 5 ns | 4816 / 4220 / 80 | 4454 / 3722 / 80 | 22769 / 7687 / 102 |
| Post-route WNS / Fmax @ 5 ns | 0.599 ns / 227.2 MHz | 0.982 ns / 248.9 MHz | 0.446 ns / 219.6 MHz |
| Latency @ 2.778 ns (cycles / ns) | 40 / 111 | 19 / 52.8 | not run |
| Post-route WNS / Fmax @ 2.778 ns | 0.357 ns / 413.1 MHz | 0.188 ns / 386.1 MHz | not run |

Sources: `results/precision_study/design_points.csv`, `results/precision_study/sweep.csv` (wide),
`results/adaptive_replay/replay_summary.csv`, `results/hardware_flow/synth_summary.csv`,
`results/hardware_flow/vivado_summary.csv`. Details and every number's source: [docs/REPORT.md](docs/REPORT.md).

## Pipeline

| Stage | Formerly | What | Code |
|---|---|---|---|
| Data and baseline (`data_and_baseline`) | Phase 0 | Data download/inventory; upstream PD-controller reproduction | `l1trig.data`, `third_party/` |
| Float model (`float_model`) | Phase 1A | Float autoencoder retrained in PyTorch, validated against upstream scores | `l1trig.ae` |
| Precision study (`precision_study`) | Phase 1B | hls4ml fixed-point bit-width sweep (46 configs) and design points | `l1trig.hls` |
| Adaptive replay (`adaptive_replay`) | Phase 2 | Replay of upstream's constant menu and PD controller with float and fixed scores | `l1trig.control` |
| C++ engine (`cpp_engine`) | Phase 3 | ROOT RNTuple stream + C++ RDataFrame engine (hls4ml firmware + score stage) | `l1trig.root`, `cpp/engine` |
| Integer emulation (`integer_emulation`) | Phase 4 | ap_fixed emulated with integer arithmetic, CUDA kernel + CPU build | `l1trig.cuda`, `cpp/cuda` |
| Hardware flow (`hardware_flow`) | Phase 5 | HLS `trigger_top` (network + score), tree score stage, Vivado OOC synth/P&R, RTL cosim | `l1trig.synth` |

## Build and run

Environments (conda, `env/`): `l1trig` (main: numpy, torch, hls4ml 1.3.1, g++), `autotrig`
(upstream's own Python 3.9 env, upstream baseline reproduction only), `l1root` (ROOT 6.40.04), `l1cuda` (CUDA 13.1).
AMD Vitis/Vivado 2025.2.1 runs in a separate WSL distro `Ubuntu-24.04`; projects are
written to the shared folder `/mnt/f/triggerlab_hls` and synthesised there.

```bash
conda env create -f env/environment.yml && conda activate l1trig && pip install -e .
python -m l1trig.data.download && python -m l1trig.data.inventory           # data_and_baseline: data
# data_and_baseline: upstream baseline (env autotrig, in third_party/Adaptive-ParticlePhysics-Triggers):
#   python3 -m Control.singletrigger --bkgType=RealData
python -m l1trig.ae.train configs/float_model.yaml --bkg realdata  # float_model
python -m l1trig.ae.validate configs/float_model.yaml
python -m l1trig.ae.seeds configs/float_model.yaml --bkg realdata
python -m l1trig.ae.ranges configs/float_model.yaml
python -m l1trig.hls.check_wide configs/precision_study_hls.yaml  # precision_study
python -m l1trig.hls.sweep configs/precision_study_sweep.yaml  # 46-52 s per network config
python -m l1trig.hls.design_points configs/precision_study_design_points.yaml
python -m l1trig.control.replay configs/adaptive_replay.yaml  # adaptive_replay
python -m l1trig.control.plot configs/adaptive_replay.yaml
# cpp_engine (env l1root for convert/build/run, l1trig for check)
conda env create -f env/environment_root.yml && conda run -n l1root pip install --no-deps -e .
conda run -n l1root python -m l1trig.root.convert configs/cpp_engine.yaml
conda run -n l1root cmake -S cpp/engine -B build/root/engine -DCMAKE_BUILD_TYPE=Release
conda run -n l1root cmake --build build/root/engine -j 8
conda run -n l1root build/root/engine/engine build/root/realdata_stream.root events results/adaptive_replay/replay_summary.csv build/root 1
python -m l1trig.root.check configs/cpp_engine.yaml
# integer_emulation (env l1cuda)
conda env create -f env/environment_cuda.yml
conda run -n l1root python -m l1trig.cuda.dump_inputs configs/integer_emulation.yaml
conda run -n l1cuda cmake -S cpp/cuda -B build/cuda/build -DCMAKE_BUILD_TYPE=Release
conda run -n l1cuda cmake --build build/cuda/build -j 8
conda run -n l1cuda build/cuda/build/score_gpu DP_main build/cuda build/cuda 20 256
python -m l1trig.cuda.check configs/integer_emulation.yaml
# hardware_flow (generate here, synthesise in Ubuntu-24.04)
python -m l1trig.synth.project configs/hardware_flow.yaml
python -m l1trig.synth.csim configs/hardware_flow.yaml
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/hardware_flow_chain.sh   # csynth 18-23 s/run, Vivado 42-191 s/run
python -m l1trig.synth.cosim configs/hardware_flow.yaml prepare
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/cosim.sh p5_DP_main_5ns p5_DP_main_tree_5ns p5_DP_main_TRN_5ns p5_DP_narrow_5ns
python -m l1trig.synth.cosim configs/hardware_flow.yaml summary
python -m l1trig.synth.report configs/hardware_flow.yaml && python -m l1trig.synth.plot configs/hardware_flow.yaml
pytest -q
```

The shell scripts the Ubuntu-24.04 distro runs (`csynth.sh`, `run_all.sh`, `vivado.sh`,
`vivado_ooc.tcl`, `cosim.sh`, `cosim.tcl`, `cosim_tb.cpp`, `hardware_flow_chain.sh`) live in
`src/l1trig/synth/` and are copied to `/mnt/f/triggerlab_hls/scripts/`.

## Claims boundary

- Hardware results are HLS C synthesis, Vivado synthesis and implementation, and RTL
  co-simulation on xcku5p only. Nothing ran on FPGA hardware.
- xcku5p (Kintex UltraScale+) is not a CMS L1 part; CMS L1 trigger hardware uses Virtex-family
  FPGAs (not Kintex).
- Timing is out-of-context: register-to-register paths only, I/O not constrained.
- Fmax is 1 / (period - WNS) at one constrained period (5 ns or 2.778 ns).
- In every fixed-point stage before the robustness study (formerly Phases 1B-6) the integer bits were
  profiled on the evaluation events, signal samples included
  (`src/l1trig/ae/ranges.py:68-77`). The robustness study tested sizing on the training background only
  (DP_cal): it gives the same decisions as the evaluation-sized types in all 10 models at every
  threshold checked (`results/robustness_study/dpcal_vs_oracle.csv`), so the oracle sizing did not change
  any decision.
- Equivalence results are per model and scoped to this recipe, this architecture and these 10
  training runs, which differ only in torch seed; DP_cal passed in 7 of 10 models
  (`results/robustness_study/criterion.csv`). seed2 fails clearly; seed3 and seed8 fail one metric narrowly,
  which a conjunction of 70 checks can produce even for effects near the margin. The margin
  (sigma_cal) is estimated from data and treated as fixed.
- The hardware numbers above are for DP_main. DP_cal was synthesised for the reference model only
  (`results/robustness_study/dpcal_hw.csv`: 24 cycles / 120 ns at 5 ns, 7013 LUT / 5631 FF / 80 DSP); type
  widths differ per model, so this is not a cross-model hardware claim. With statically bounded
  wrapping accumulators (DP_cal_boundacc, data-free bound) the reference model's DP_cal takes 11
  cycles / 55 ns with scores bit-identical to DP_cal on all events (`results/robustness_study/boundacc_vs_dpcal.csv`).
- HLS LUT estimates are 2.5-3.3x Vivado's post-synthesis LUT count for the DP points
  (about 1.0x for wide); quote the Vivado numbers.

## Data and references

- Dataset: CMS 2016 Open Data derived L1 jet samples, Zenodo 10.5281/zenodo.17399948 (CC BY 4.0).
- Emami et al., "Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time", arXiv:2601.08910.
- Ding et al., "Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", arXiv:2606.23993.

Plan: `docs/SPEC.md`. Decisions: `docs/DECISIONS.md`. Full write-up: `docs/REPORT.md`.
Stage names and design identifiers: `docs/NAMING.md`.
