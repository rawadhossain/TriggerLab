# Reproducing the study

Conda environments live in `env/` (`l1trig`, `l1root`, `l1cuda`, and `autotrig` for upstream baseline checks). AMD Vitis/Vivado `2025.2.1` runs in a separate `Ubuntu-24.04` WSL distro via `/mnt/f/triggerlab_hls`.

Run these from the repository root.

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
