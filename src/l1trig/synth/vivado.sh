#!/bin/bash
# Run vivado_ooc.tcl in Ubuntu-24.04 on the RTL of a csynth'd project (after csynth.sh), one log per run.
# Usage: bash /mnt/f/triggerlab_hls/scripts/vivado.sh <name>:<period_ns>:<pnr 0|1> [...]
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
set +u
source "$HOME/Xilinx/2025.2.1/Vitis/settings64.sh" </dev/null
for spec in "$@"; do
  IFS=: read -r name period pnr <<< "$spec"
  work=$HOME/triggerlab_hls/$name
  sub=${VIVADO_OUT:-vivado}   # output folder name (default vivado)
  out=$work/$sub
  rm -rf "$out"; mkdir -p "$out"
  start=$(date +%s)
  (cd "$out" && vivado -mode batch -nojournal -log vivado.log -source /mnt/f/triggerlab_hls/scripts/vivado_ooc.tcl \
      -tclargs "$work/ae_realdata_prj/solution1/syn/verilog" "$period" xcku5p-ffvb676-2-e "$pnr" "$out" > /dev/null 2>&1)
  rc=$?
  end=$(date +%s)
  echo "{\"exit_code\": $rc, \"wall_s\": $((end - start)), \"period_ns\": $period, \"pnr\": $pnr}" > "$out/run.json"
  rm -rf "/mnt/f/triggerlab_hls/$name/$sub"; mkdir -p "/mnt/f/triggerlab_hls/$name/$sub"
  cp "$out"/*.rpt "$out"/run.json "$out"/vivado.log "/mnt/f/triggerlab_hls/$name/$sub/" 2>/dev/null
  echo "VIVADO $name exit $rc $((end - start)) s pnr $pnr"
done
echo "VIVADO_ALL_DONE"
