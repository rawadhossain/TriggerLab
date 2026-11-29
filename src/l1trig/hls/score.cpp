// Score stage: SSE = saturating sum over 25 features of (x - xhat)^2, in ap_fixed types.
// Types come from configs/precision_study_hls.yaml as -D macros (see l1trig.hls.score.build).
#include "ap_fixed.h"

#ifndef INPUT_T
#error "define INPUT_T, XHAT_T, DIFF_T, SQ_T, SSE_T"
#endif

typedef INPUT_T input_t;
typedef XHAT_T xhat_t;
typedef DIFF_T diff_t;
typedef SQ_T sq_t;
typedef SSE_T sse_t;

static const int N_FEATURES = 25;

extern "C" void score_sse(const double* x, const double* xhat, double* out, int n_events) {
    for (int e = 0; e < n_events; e++) {
        sse_t sse = 0;
        for (int i = 0; i < N_FEATURES; i++) {
            // quantize x exactly as the hls4ml input layer does, so diff carries no extra mismatch
            input_t xi = x[e * N_FEATURES + i];
            xhat_t yi = xhat[e * N_FEATURES + i];
            diff_t diff = xi - yi;
            sq_t sq = diff * diff;
            sse += sq;
        }
        out[e] = sse.to_double();
    }
}
