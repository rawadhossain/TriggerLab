#!/bin/bash
# Run csynth.sh for each Phase 5A project in turn (in Ubuntu-24.04); one log line per run.
# Usage: wsl.exe -d Ubuntu-24.04 --cd / -- bash /mnt/f/triggerlab_hls/scripts/run_all.sh <name> [<name> ...]
for name in "$@"; do
  bash "/mnt/f/triggerlab_hls/$name/csynth.sh" "$name" || echo "FAILED $name"
done
echo "ALL_DONE"
