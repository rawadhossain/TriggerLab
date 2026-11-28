# Out-of-context Vivado synthesis (and optional place-and-route) of the HLS RTL of trigger_top.
# Usage: vivado -mode batch -source vivado_ooc.tcl -tclargs <rtl_dir> <period_ns> <part> <pnr 0|1> <out_dir>
lassign $argv rtl_dir period part pnr out_dir
file mkdir $out_dir
set xdc [file join $out_dir clock.xdc]
set f [open $xdc w]
puts $f "create_clock -name ap_clk -period $period \[get_ports ap_clk\]"
close $f

read_verilog [glob [file join $rtl_dir *.v]]
read_xdc -mode out_of_context $xdc
synth_design -top trigger_top -part $part -mode out_of_context
report_utilization -file [file join $out_dir post_synth_util.rpt]
report_utilization -hierarchical -file [file join $out_dir post_synth_util_hier.rpt]
report_timing_summary -file [file join $out_dir post_synth_timing.rpt]

if {$pnr} {
    opt_design
    place_design
    route_design
    report_utilization -file [file join $out_dir post_route_util.rpt]
    report_timing_summary -file [file join $out_dir post_route_timing.rpt]
    report_route_status -file [file join $out_dir post_route_status.rpt]
}
