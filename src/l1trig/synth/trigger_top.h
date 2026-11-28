// Full trigger for HLS: hls4ml network + score stage (SSE), one synthesis top (Phase 5A, D24).
#ifndef TRIGGER_TOP_H_
#define TRIGGER_TOP_H_

#include "ae_realdata.h"     // hls4ml network: input_t, result_t, ae_realdata()
#include "trigger_types.h"   // generated: score_input_t, score_xhat_t, score_diff_t, score_sq_t, score_sse_t

static const int N_FEATURES = 25;

// SSE over the 25 features, as src/l1trig/hls/score.cpp. The pass decision (SSE > 25 * thr)
// is a single compare and stays outside this function.
void trigger_top(input_t x[N_FEATURES], score_sse_t &sse);

#endif
