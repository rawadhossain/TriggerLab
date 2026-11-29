# TriggerLab

Does a CMS-style anomaly-detection (AD) Level-1 trigger keep its background rate and signal
efficiency when its autoencoder runs in FPGA fixed-point arithmetic instead of float? And what
does the full trigger (network + score) cost in latency and resources when synthesised?

**Answer.** On the CMS 2016 open-data stream used by the self-driving-trigger work, a
post-training-quantised design point (DP_main: 17-bit inputs, 8-bit weight fractions, rounding,
saturating 18-bit score) keeps the background rate at the float cut (100.01 kHz, same as float)
and changes the matched-rate TT/AA efficiency by -0.043 / -0.009 pp. In a replay of upstream's
PD rate controller it differs from float by -0.028 / -0.005 pp in final cumulative efficiency,
with event-level decision agreement >= 0.999; at the float cut, 28 of the 4156 selected
background events change (0.67 %; Jaccard 0.993 for background, 0.999 for TT, 0.998 for AA).
Across 10 independently trained models (Phase 7), the same recipe with integer bits sized on the
training background only (DP_cal) is equivalent to float within calibration uncertainty (TOST-style
equivalence assessment, 5 % level) in 7 of 10 models, so the pre-registered hypothesis that this
holds in every model (all 70 model-metric checks) is not supported: seed2 fails clearly (6 of 7
metrics), while seed3 and seed8 fail only the matched AA efficiency, narrowly, against margins of
about 0.025 pp. The absolute effects stay small (worst case -0.248 pp matched TT, seed2; every rate
shift below the rate calibration noise), and DP_cal makes the same trigger decisions as the
evaluation-sized types in all 10 models. Badly chosen types do matter: a wrapping 14-bit
score accumulator loses 11.919 pp TT under the PD controller. The full trigger synthesises on
xcku5p at II=1. In the sequential design the saturating score stage, not the network, dominated
the latency (14 of 21 cycles at 5 ns); the bit-exact tree form cut it to 3 cycles, so the full
trigger takes 10 cycles (50 ns) at 5 ns, uses
4454 LUT / 3722 FF / 80 DSP after Vivado synthesis, and routes with 0.982 ns slack (248.9 MHz).
All hardware numbers are synthesis/implementation/RTL-simulation estimates, not hardware.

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

Sources: `results/phase1b/design_points.csv`, `results/phase1b/sweep.csv` (wide),
`results/phase2/replay_summary.csv`, `results/phase5/synth_summary.csv`,
`results/phase5/vivado_summary.csv`. Details and every number's source: [docs/REPORT.md](docs/REPORT.md).

## Pipeline

| Phase | What | Code |
|---|---|---|
| 0 | Data download/inventory; upstream PD-controller reproduction | `l1trig.data`, `third_party/` |
| 1A | Float autoencoder retrained in PyTorch, validated against upstream scores | `l1trig.ae` |
| 1B | hls4ml fixed-point bit-width sweep (46 configs) and design points | `l1trig.hls` |
| 2 | Replay of upstream's constant menu and PD controller with float and fixed scores | `l1trig.control` |
| 3 | ROOT RNTuple stream + C++ RDataFrame engine (hls4ml firmware + score stage) | `l1trig.root`, `cpp/engine` |
| 4 | ap_fixed emulated with integer arithmetic, CUDA kernel + CPU build | `l1trig.cuda`, `cpp/cuda` |
| 5 | HLS `trigger_top` (network + score), tree score stage, Vivado OOC synth/P&R, RTL cosim | `l1trig.synth` |

## Build and run

Environments (conda, `env/`): `l1trig` (main: numpy, torch, hls4ml 1.3.1, g++), `autotrig`
(upstream's own Python 3.9 env, Phase 0B only), `l1root` (ROOT 6.40.04), `l1cuda` (CUDA 13.1).
AMD Vitis/Vivado 2025.2.1 runs in a separate WSL distro `Ubuntu-24.04` (D21); projects are
written to the shared folder `/mnt/f/triggerlab_hls` and synthesised there.

```bash
conda env create -f env/environment.yml && conda activate l1trig && pip install -e .
python -m l1trig.data.download && python -m l1trig.data.inventory           # Phase 0A
# Phase 0B (env autotrig, in third_party/Adaptive-ParticlePhysics-Triggers):
#   python3 -m Control.singletrigger --bkgType=RealData
python -m l1trig.ae.train configs/phase1a_float_ae.yaml --bkg realdata      # Phase 1A
python -m l1trig.ae.validate configs/phase1a_float_ae.yaml
python -m l1trig.ae.seeds configs/phase1a_float_ae.yaml --bkg realdata
python -m l1trig.ae.ranges configs/phase1a_float_ae.yaml
python -m l1trig.hls.check_wide configs/phase1b_hls.yaml                    # Phase 1B
python -m l1trig.hls.sweep configs/phase1b_sweep.yaml                       # 46-52 s per network config
python -m l1trig.hls.design_points configs/phase1b_design_points.yaml
python -m l1trig.control.replay configs/phase2_replay.yaml                  # Phase 2
python -m l1trig.control.plot configs/phase2_replay.yaml
# Phase 3 (env l1root for convert/build/run, l1trig for check)
conda env create -f env/environment_root.yml && conda run -n l1root pip install --no-deps -e .
conda run -n l1root python -m l1trig.root.convert configs/phase3_root.yaml
conda run -n l1root cmake -S cpp/engine -B build/root/engine -DCMAKE_BUILD_TYPE=Release
conda run -n l1root cmake --build build/root/engine -j 8
conda run -n l1root build/root/engine/engine build/root/realdata_stream.root events results/phase2/replay_summary.csv build/root 1
python -m l1trig.root.check configs/phase3_root.yaml
# Phase 4 (env l1cuda)
conda env create -f env/environment_cuda.yml
conda run -n l1root python -m l1trig.cuda.dump_inputs configs/phase4_cuda.yaml
conda run -n l1cuda cmake -S cpp/cuda -B build/cuda/build -DCMAKE_BUILD_TYPE=Release
conda run -n l1cuda cmake --build build/cuda/build -j 8
conda run -n l1cuda build/cuda/build/score_gpu DP_main build/cuda build/cuda 20 256
python -m l1trig.cuda.check configs/phase4_cuda.yaml
# Phase 5 (generate here, synthesise in Ubuntu-24.04)
python -m l1trig.synth.project configs/phase5_synth.yaml
python -m l1trig.synth.csim configs/phase5_synth.yaml
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/phase5b_chain.sh   # csynth 18-23 s/run, Vivado 42-191 s/run
python -m l1trig.synth.cosim configs/phase5_synth.yaml prepare
wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/cosim.sh p5_DP_main_5ns p5_DP_main_tree_5ns p5_DP_main_TRN_5ns p5_DP_narrow_5ns
python -m l1trig.synth.cosim configs/phase5_synth.yaml summary
python -m l1trig.synth.report configs/phase5_synth.yaml && python -m l1trig.synth.plot configs/phase5_synth.yaml
pytest -q
```

The shell scripts the Ubuntu-24.04 distro runs (`csynth.sh`, `run_all.sh`, `vivado.sh`,
`vivado_ooc.tcl`, `cosim.sh`, `cosim.tcl`, `cosim_tb.cpp`, `phase5b_chain.sh`) live in
`src/l1trig/synth/` and are copied to `/mnt/f/triggerlab_hls/scripts/`.

## Claims boundary

- Hardware results are HLS C synthesis, Vivado synthesis and implementation, and RTL
  co-simulation on xcku5p only. Nothing ran on FPGA hardware.
- xcku5p (Kintex UltraScale+) is not a CMS L1 part; CMS uses Virtex UltraScale+.
- Timing is out-of-context: register-to-register paths only, I/O not constrained.
- Fmax is 1 / (period - WNS) at one constrained period (5 ns or 2.778 ns).
- The Phase 1B-6 integer bits were profiled on the evaluation events, signal samples included
  (`src/l1trig/ae/ranges.py:68-77`). Phase 7 tested sizing on the training background only
  (DP_cal): it gives the same decisions as the evaluation-sized types in all 10 models at every
  threshold checked (`results/phase7/dpcal_vs_oracle.csv`), so the oracle sizing did not change
  any decision.
- Equivalence results are per model and scoped to this recipe, this architecture and these 10
  training runs, which differ only in torch seed; DP_cal passed in 7 of 10 models
  (`results/phase7/criterion.csv`). seed2 fails clearly; seed3 and seed8 fail one metric narrowly,
  which a conjunction of 70 checks can produce even for effects near the margin. The margin
  (sigma_cal) is estimated from data and treated as fixed.
- Phase 7 hardware cost was not synthesised; the hardware numbers above are for DP_main, not DP_cal.
- HLS LUT estimates are 2.5-3.3x Vivado's post-synthesis LUT count for the DP points
  (about 1.0x for wide); quote the Vivado numbers.

## Data and references

- Dataset: CMS 2016 Open Data derived L1 jet samples, Zenodo 10.5281/zenodo.17399948 (CC BY 4.0).
- Emami et al., "Towards a Self-Driving Trigger at the LHC: Adaptive Response in Real Time", arXiv:2601.08910.
- Ding et al., "Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", arXiv:2606.23993.

Plan: `docs/SPEC.md`. Decisions: `docs/DECISIONS.md`. Full write-up: `docs/REPORT.md`.
