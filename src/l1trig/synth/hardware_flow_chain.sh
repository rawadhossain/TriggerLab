#!/bin/bash
# Phase 5B: C synthesis for all runs, then Vivado OOC synth (P&R where listed), sequentially.
bash /mnt/f/triggerlab_hls/scripts/run_all.sh p5_DP_main_5ns p5_DP_inF2_5ns p5_DP_narrow_5ns p5_DP_main_TRN_5ns p5_wide_5ns p5_DP_main_2p778ns p5_DP_main_tree_5ns p5_DP_main_TRN_tree_5ns p5_DP_narrow_tree_5ns p5_DP_main_tree_2p778ns
bash /mnt/f/triggerlab_hls/scripts/vivado.sh p5_DP_main_5ns:5:1 p5_DP_main_tree_5ns:5:1 p5_wide_5ns:5:1 p5_DP_main_2p778ns:2.778:1 p5_DP_main_tree_2p778ns:2.778:1 p5_DP_inF2_5ns:5:0 p5_DP_narrow_5ns:5:0 p5_DP_main_TRN_5ns:5:0 p5_DP_main_TRN_tree_5ns:5:0 p5_DP_narrow_tree_5ns:5:0
