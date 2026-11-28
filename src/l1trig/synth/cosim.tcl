# RTL co-simulation of trigger_top with cosim_tb.cpp (Phase 5B). A separate project, cosim_prj, in
# the same work dir: hls4ml's ae_realdata_prj carries hls4ml's own testbench (its own main), which
# cannot be removed from the project. Same design files and the same settings as build_prj.tcl
# (part, clock, uncertainty from project.tcl, config_* lines, network inline-off), so csynth here
# gives the same RTL; cosim.py checks that its report matches the run's csynth report.
# Run from the work dir: vitis-run --mode hls --tcl cosim.tcl
source project.tcl
open_project -reset cosim_prj
set_top trigger_top
add_files firmware/${project_name}.cpp -cflags "-std=c++0x"
add_files firmware/trigger_top.cpp -cflags "-std=c++0x"
# no -I firmware/ap_types: the testbench must use the same ap_fixed headers as the design files
# (the tool's own); mixing in hls4ml's bundled copy crashed C simulation and fed zeros to trigger_top
add_files -tb cosim/cosim_tb.cpp -cflags "-std=c++0x -I[pwd]/firmware"
add_files -tb cosim/cosim_vectors.f32
add_files -tb cosim/cosim_expected.f64
add_files -tb firmware/weights
open_solution -reset solution1
config_compile -name_max_length 80
set_part $part
config_schedule -enable_dsp_full_reg=false
create_clock -period $clock_period -name default
set_clock_uncertainty $clock_uncertainty default
set_directive_inline -off ${project_name}
csynth_design
cosim_design -tool xsim
