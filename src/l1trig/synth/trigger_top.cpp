#include "trigger_top.h"

// Score stage, kept as its own module (INLINE off) so the synthesis report shows it separately.
// Same arithmetic as src/l1trig/hls/score.cpp: diff, square and saturating/wrapping sum in the
// design point's types.
void score_sse(input_t x[N_FEATURES], result_t xhat[N_FEATURES], score_sse_t &sse_out) {
    #pragma HLS INLINE off
    #pragma HLS PIPELINE II=1
    score_sse_t sse = 0;
    for (int i = 0; i < N_FEATURES; i++) {
        #pragma HLS UNROLL
        score_input_t xi = x[i];
        score_xhat_t yi = xhat[i];
        score_diff_t diff = xi - yi;
        score_sq_t sq = diff * diff;
        sse += sq;
    }
    sse_out = sse;
}

void trigger_top(input_t x[N_FEATURES], score_sse_t &sse) {
    #pragma HLS ARRAY_PARTITION variable=x complete dim=0
    #pragma HLS INTERFACE ap_vld port=x,sse
    #pragma HLS PIPELINE II=1
    result_t xhat[N_FEATURES];
    #pragma HLS ARRAY_PARTITION variable=xhat complete dim=0
    ae_realdata(x, xhat);
    score_sse(x, xhat, sse);
}
