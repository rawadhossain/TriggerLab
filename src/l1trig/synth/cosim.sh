#!/bin/bash
# RTL co-simulation in Ubuntu-24.04 (after csynth.sh); inputs in /mnt/f/triggerlab_hls/<name>/cosim.
# Usage: bash /mnt/f/triggerlab_hls/scripts/cosim.sh <name> [...]
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
set +u
source "$HOME/Xilinx/2025.2.1/Vitis/settings64.sh" </dev/null
for name in "$@"; do
  shared=/mnt/f/triggerlab_hls/$name
  work=$HOME/triggerlab_hls/$name
  rm -rf "$work/cosim"; mkdir -p "$work/cosim"
  cp "$shared/cosim/cosim_vectors.f32" "$shared/cosim/cosim_expected.f64" /mnt/f/triggerlab_hls/scripts/cosim_tb.cpp "$work/cosim/"
  cp /mnt/f/triggerlab_hls/scripts/cosim.tcl "$work/"
  start=$(date +%s)
  (cd "$work" && COSIM_OUT="$work/cosim/cosim_got.f64" vitis-run --mode hls --tcl cosim.tcl > cosim/cosim_run.log 2>&1)
  rc=$?
  end=$(date +%s)
  cp "$work/cosim/cosim_run.log" "$shared/cosim/"
  cp "$work/cosim/cosim_got.f64" "$shared/cosim/" 2>/dev/null
  find "$work/cosim_prj/solution1/sim/report" -name "*cosim.rpt" -exec cp {} "$shared/cosim/" \; 2>/dev/null
  cp "$work/cosim_prj/solution1/syn/report/csynth.xml" "$shared/cosim/cosim_csynth.xml" 2>/dev/null
  echo "{\"exit_code\": $rc, \"wall_s\": $((end - start))}" > "$shared/cosim/run.json"
  echo "COSIM $name exit $rc $((end - start)) s"
done
echo "COSIM_ALL_DONE"
