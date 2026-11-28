#!/bin/bash
# Run hls4ml's build script (options in build_opt.tcl) in the Ubuntu-24.04 distro (D21).
# Usage (from the main distro): wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/<name>/csynth.sh <name>
set -euo pipefail
name=$1
shared=/mnt/f/triggerlab_hls/$name
work=$HOME/triggerlab_hls/$name   # build on the distro's own disk, not on /mnt/f
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

rm -rf "$work"
mkdir -p "$(dirname "$work")"
cp -r "$shared" "$work"
set +u  # AMD's settings scripts read unset variables (e.g. PYTHONPATH)
source "$HOME/Xilinx/2025.2.1/Vitis/settings64.sh" </dev/null
set -u

cd "$work"
start=$(date +%s)
set +e
vitis-run --tcl build_prj.tcl --mode hls > csynth_run.log 2>&1
rc=$?
set -e
end=$(date +%s)

mkdir -p "$shared/reports"
cp csynth_run.log "$shared/reports/"
find . -path "*solution1/syn/report/*" \( -name "*csynth.rpt" -o -name "*csynth.xml" \) -exec cp {} "$shared/reports/" \;
echo "{\"exit_code\": $rc, \"wall_s\": $((end - start)), \"work_dir\": \"$work\"}" > "$shared/reports/run.json"
echo "vitis-run exit $rc, $((end - start)) s; reports in $shared/reports"
exit $rc
