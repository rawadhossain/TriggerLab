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

#ifdef SCORE_TREE
// Tree form of score_sse for unsigned, saturating sse_t (Phase 5B, D25). Bit-exact because sse is
// always on its own grid (so rounding sse + sq equals sse + rounding sq to that grid, with
// sse_t's rounding mode) and all terms are >= 0 (so saturating at every step equals saturating
// once at the end). Each term gets one extra integer bit for a rounding carry; the accumulator
// has 5 more, so the sum of 25 terms cannot overflow before the single final saturation.
static_assert(score_sse_t::omode == AP_SAT, "tree score stage needs a saturating sse_t");
static const int SQ_I = score_sq_t::iwidth;
static const int SSE_F = score_sse_t::width - score_sse_t::iwidth;
typedef ap_ufixed<SQ_I + 1 + SSE_F, SQ_I + 1, score_sse_t::qmode, AP_WRAP> score_term_t;
typedef ap_ufixed<SQ_I + 6 + SSE_F, SQ_I + 6> score_acc_t;

void score_sse_tree(input_t x[N_FEATURES], result_t xhat[N_FEATURES], score_sse_t &sse_out) {
    #pragma HLS INLINE off
    #pragma HLS PIPELINE II=1
    score_acc_t t[N_FEATURES];
    #pragma HLS ARRAY_PARTITION variable=t complete dim=0
    for (int i = 0; i < N_FEATURES; i++) {
        #pragma HLS UNROLL
        score_input_t xi = x[i];
        score_xhat_t yi = xhat[i];
        score_diff_t diff = xi - yi;
        score_sq_t sq = diff * diff;
        score_term_t term = sq;  // rounded to sse_t's grid with sse_t's rounding mode
        t[i] = term;
    }
    for (int stride = 1; stride < N_FEATURES; stride *= 2) {  // pairwise reduction
        #pragma HLS UNROLL
        for (int i = 0; i + stride < N_FEATURES; i += 2 * stride) {
            #pragma HLS UNROLL
            t[i] += t[i + stride];
        }
    }
    sse_out = t[0];  // the single saturation to sse_t
}
#endif

void trigger_top(input_t x[N_FEATURES], score_sse_t &sse) {
    #pragma HLS ARRAY_PARTITION variable=x complete dim=0
    #pragma HLS INTERFACE ap_vld port=x,sse
    #pragma HLS PIPELINE II=1
    result_t xhat[N_FEATURES];
    #pragma HLS ARRAY_PARTITION variable=xhat complete dim=0
    ae_realdata(x, xhat);
#ifdef SCORE_TREE
    score_sse_tree(x, xhat, sse);
#else
    score_sse(x, xhat, sse);
#endif
}
