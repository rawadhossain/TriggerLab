// Compares fixed.h (integer emulation) with real ap_fixed types and hls4ml's nnet::dense_latency / relu.
// Built and run by tests/test_cuda_fixed.py; prints mismatch counts and exits non-zero on any mismatch.
#include <cmath>
#include <cstdio>
#include <map>
#include <random>
#include <string>

#include "ap_fixed.h"
#include "nnet_utils/nnet_activation.h"
#include "nnet_utils/nnet_dense.h"  // dense_config; includes nnet_dense_latency.h

namespace nnet {  // defined by hls4ml's generated bridge; declared extern in nnet_helpers.h
bool trace_enabled = false;
std::map<std::string, void *> *trace_outputs = nullptr;
size_t trace_type_size = sizeof(double);
}  // namespace nnet

#include "fixed.h"

template <int W, int I, ap_q_mode Q, ap_o_mode O> FxType fx_of(const ap_fixed<W, I, Q, O> *) {
    return {W, I, true, Q == AP_RND, O == AP_SAT};
}
template <int W, int I, ap_q_mode Q, ap_o_mode O> FxType fx_of(const ap_ufixed<W, I, Q, O> *) {
    return {W, I, false, Q == AP_RND, O == AP_SAT};
}
template <class T> FxType fx() { return fx_of(static_cast<const T *>(nullptr)); }
template <class T> int64_t raw(const T &v) { return int64_t(std::ldexp(v.to_double(), T::width - T::iwidth)); }

static long n_checked = 0, n_bad = 0;

template <class T> void report(const char *what, double in, int64_t ref, int64_t got) {
    n_checked++;
    if (ref != got && n_bad++ < 10)
        std::printf("MISMATCH %s <%d,%d> in %.17g: ap %lld emulation %lld\n", what, T::width, T::iwidth, in,
                    (long long)ref, (long long)got);
}

// double -> T, including exact ties, negative values, values out of range and float32 values
template <class T> void check_doubles(std::mt19937_64 &g) {
    const int F = T::width - T::iwidth;
    std::uniform_real_distribution<double> u(-1.5 * std::ldexp(1.0, T::iwidth), 1.5 * std::ldexp(1.0, T::iwidth));
    std::uniform_int_distribution<long long> k(-(1LL << (T::width + 1)), 1LL << (T::width + 1));
    auto one = [&](double d) { report<T>("double", d, raw(T(d)), quantize_double(d, fx<T>())); };
    for (int i = 0; i < 1000; i++) one(u(g));
    for (int i = 0; i < 1000; i++) one(std::ldexp(double(2 * k(g) + 1), -F - 1));  // exact ties
    for (int i = 0; i < 1000; i++) one(std::ldexp(double(k(g)), -F - 3));
    for (int i = 0; i < 500; i++) one(double(float(u(g))));
}

// ap_fixed<40,20> -> T (fixed-to-fixed assignment)
template <class T> void check_fixed(std::mt19937_64 &g) {
    std::uniform_int_distribution<long long> r(-(1LL << 39), (1LL << 39) - 1);
    for (int i = 0; i < 2000; i++) {
        const long long v = (i % 4 == 0) ? (r(g) >> 18) : r(g);  // also small values near the target grid
        const ap_fixed<40, 20> s = std::ldexp(double(v), -20);
        const T t = s;
        report<T>("fixed", double(v), raw(t), quantize(v, 20, fx<T>()));
    }
}

template <class T> void check_type(std::mt19937_64 &g) {
    check_doubles<T>(g);
    check_fixed<T>(g);
}

template <class W, class B, class A, unsigned NI, unsigned NO> struct DenseCfg : nnet::dense_config {
    static const unsigned n_in = NI, n_out = NO, io_type = nnet::io_parallel, strategy = nnet::latency;
    static const unsigned reuse_factor = 1, n_zeros = 0, n_nonzeros = NI * NO, multiplier_limit = NI * NO;
    static const bool store_weights_in_bram = false;
    typedef A accum_t;
    typedef B bias_t;
    typedef W weight_t;
    typedef ap_uint<1> index_t;
    template <class x_T, class y_T> using product = nnet::product::mult<x_T, y_T>;
};
template <unsigned N> struct ReluCfg : nnet::activ_config {
    static const unsigned n_in = N, table_size = 1024, io_type = nnet::io_parallel, reuse_factor = 1;
};

// DP_main-like
struct SetRnd {
    typedef ap_fixed<17, 12, AP_RND, AP_WRAP> x_t;
    typedef ap_fixed<12, 4, AP_RND, AP_WRAP> enc_w_t;
    typedef ap_fixed<14, 6, AP_RND, AP_WRAP> enc_b_t;
    typedef ap_fixed<17, 15, AP_RND, AP_WRAP> enc_acc_t;
    typedef ap_fixed<16, 14, AP_RND, AP_WRAP> enc_res_t;
    typedef ap_fixed<16, 14, AP_RND, AP_WRAP> relu_t;
    typedef ap_fixed<11, 3, AP_RND, AP_WRAP> dec_w_t;
    typedef ap_fixed<15, 7, AP_RND, AP_WRAP> dec_b_t;
    typedef ap_fixed<16, 14, AP_RND, AP_WRAP> dec_acc_t;
    typedef ap_fixed<15, 13, AP_RND, AP_WRAP> dec_res_t;
    typedef ap_fixed<15, 13, AP_RND, AP_WRAP> out_t;
    typedef ap_fixed<16, 12, AP_RND, AP_SAT> diff_t;
    typedef ap_ufixed<24, 20, AP_RND, AP_SAT> sq_t;
    typedef ap_ufixed<18, 14, AP_RND, AP_SAT> sse_t;
};
// truncation everywhere, wrapping SSE
struct SetTrn {
    typedef ap_fixed<17, 12> x_t;
    typedef ap_fixed<12, 4> enc_w_t;
    typedef ap_fixed<14, 6> enc_b_t;
    typedef ap_fixed<17, 15> enc_acc_t;
    typedef ap_fixed<16, 14> enc_res_t;
    typedef ap_fixed<16, 14> relu_t;
    typedef ap_fixed<11, 3> dec_w_t;
    typedef ap_fixed<15, 7> dec_b_t;
    typedef ap_fixed<16, 14> dec_acc_t;
    typedef ap_fixed<15, 13> dec_res_t;
    typedef ap_fixed<15, 13> out_t;
    typedef ap_fixed<15, 11> diff_t;
    typedef ap_ufixed<24, 20, AP_TRN, AP_SAT> sq_t;
    typedef ap_ufixed<18, 14, AP_TRN, AP_WRAP> sse_t;
};
// narrow integer bits: overflow (WRAP and SAT) inside the network and the score stage
struct SetNarrow {
    typedef ap_fixed<14, 10, AP_TRN, AP_SAT> x_t;
    typedef ap_fixed<8, 3, AP_RND, AP_SAT> enc_w_t;
    typedef ap_fixed<9, 4, AP_TRN, AP_WRAP> enc_b_t;
    typedef ap_fixed<12, 9, AP_RND, AP_WRAP> enc_acc_t;
    typedef ap_fixed<10, 8, AP_TRN, AP_SAT> enc_res_t;
    typedef ap_fixed<10, 7, AP_RND, AP_SAT> relu_t;
    typedef ap_fixed<8, 2, AP_TRN, AP_WRAP> dec_w_t;
    typedef ap_fixed<10, 5, AP_RND, AP_SAT> dec_b_t;
    typedef ap_fixed<12, 9, AP_TRN, AP_WRAP> dec_acc_t;
    typedef ap_fixed<11, 9, AP_RND, AP_SAT> dec_res_t;
    typedef ap_fixed<11, 9, AP_RND, AP_WRAP> out_t;
    typedef ap_fixed<12, 10, AP_TRN, AP_WRAP> diff_t;
    typedef ap_ufixed<16, 14, AP_RND, AP_WRAP> sq_t;
    typedef ap_ufixed<14, 12, AP_TRN, AP_SAT> sse_t;
};

// Reference: hls4ml firmware path (bridge conversion, dense_latency, relu) and score.cpp.
template <class S> double ref_score(const float *x, const double *w1, const double *b1, const double *w2,
                                    const double *b2) {
    typename S::x_t xa[N_IN];
    for (int i = 0; i < N_IN; i++) xa[i] = typename S::x_t(double(x[i]));
    typename S::enc_w_t W1[N_IN * N_HID];
    typename S::dec_w_t W2[N_HID * N_IN];
    typename S::enc_b_t B1[N_HID];
    typename S::dec_b_t B2[N_IN];
    for (int k = 0; k < N_IN * N_HID; k++) {
        W1[k] = typename S::enc_w_t(w1[k]);
        W2[k] = typename S::dec_w_t(w2[k]);
    }
    for (int k = 0; k < N_HID; k++) B1[k] = typename S::enc_b_t(b1[k]);
    for (int k = 0; k < N_IN; k++) B2[k] = typename S::dec_b_t(b2[k]);
    typename S::enc_res_t h[N_HID];
    typename S::relu_t hr[N_HID];
    typename S::dec_res_t o[N_IN];
    typename S::out_t orl[N_IN];
    nnet::dense_latency<typename S::x_t, typename S::enc_res_t,
                        DenseCfg<typename S::enc_w_t, typename S::enc_b_t, typename S::enc_acc_t, N_IN, N_HID>>(xa, h, W1, B1);
    nnet::relu<typename S::enc_res_t, typename S::relu_t, ReluCfg<N_HID>>(h, hr);
    nnet::dense_latency<typename S::relu_t, typename S::dec_res_t,
                        DenseCfg<typename S::dec_w_t, typename S::dec_b_t, typename S::dec_acc_t, N_HID, N_IN>>(hr, o, W2, B2);
    nnet::relu<typename S::dec_res_t, typename S::out_t, ReluCfg<N_IN>>(o, orl);
    typename S::sse_t sse = 0;
    for (int i = 0; i < N_IN; i++) {
        typename S::x_t xi = double(x[i]);
        typename S::out_t yi = orl[i].to_double();
        typename S::diff_t diff = xi - yi;
        typename S::sq_t sq = diff * diff;
        sse += sq;
    }
    return sse.to_double() / 25;
}

template <class S> void check_events(std::mt19937_64 &g, const char *name, int n_events) {
    std::uniform_real_distribution<double> uw(-2.5, 2.5), ub(-30, 30), eta(2.5, 7.5), phi(0, 6.2831853);
    std::uniform_int_distribution<int> pt2(0, 2047), npv(0, 60), zero(0, 3);
    NetTypes t{fx<typename S::x_t>(),     fx<typename S::enc_w_t>(), fx<typename S::enc_b_t>(), fx<typename S::enc_acc_t>(),
               fx<typename S::enc_res_t>(), fx<typename S::relu_t>(),  fx<typename S::dec_w_t>(), fx<typename S::dec_b_t>(),
               fx<typename S::dec_acc_t>(), fx<typename S::dec_res_t>(), fx<typename S::out_t>(),
               fx<typename S::x_t>(),     fx<typename S::out_t>(),   fx<typename S::diff_t>(),  fx<typename S::sq_t>(),
               fx<typename S::sse_t>()};
    long bad = 0;
    for (int e = 0; e < n_events; e++) {
        double w1[N_IN * N_HID], w2[N_HID * N_IN], b1[N_HID], b2[N_IN];
        for (double &v : w1) v = uw(g);
        for (double &v : w2) v = uw(g);
        for (double &v : b1) v = ub(g);
        for (double &v : b2) v = ub(g);
        float x[N_IN];
        for (int j = 0; j < 8; j++) {
            const bool empty = zero(g) == 0;
            x[3 * j] = float(empty ? 5.0 : eta(g));
            x[3 * j + 1] = float(empty ? 3.14159265 : phi(g));
            x[3 * j + 2] = float(empty ? 0.0 : 0.5 * pt2(g));
        }
        x[24] = float(npv(g));
        const VariantSource src{name, t, w1, b1, w2, b2};
        const Weights P = prepare_weights(src);
        const double ref = ref_score<S>(x, w1, b1, w2, b2), got = score_event(x, P);
        n_checked++;
        if (ref != got) {
            bad++;
            if (n_bad++ < 10) std::printf("MISMATCH event %s #%d: ap %.17g emulation %.17g\n", name, e, ref, got);
        }
    }
    std::printf("events %s: %d checked, %ld mismatches\n", name, n_events, bad);
}

int main() {
    std::mt19937_64 g(20251208);
    check_type<ap_fixed<10, 4, AP_RND, AP_WRAP>>(g);
    check_type<ap_fixed<10, 4, AP_RND, AP_SAT>>(g);
    check_type<ap_fixed<10, 4, AP_TRN, AP_WRAP>>(g);
    check_type<ap_fixed<10, 4, AP_TRN, AP_SAT>>(g);
    check_type<ap_ufixed<12, 6, AP_RND, AP_WRAP>>(g);
    check_type<ap_ufixed<12, 6, AP_RND, AP_SAT>>(g);
    check_type<ap_ufixed<12, 6, AP_TRN, AP_WRAP>>(g);
    check_type<ap_ufixed<12, 6, AP_TRN, AP_SAT>>(g);
    check_type<ap_fixed<17, 12, AP_RND, AP_WRAP>>(g);
    check_type<ap_fixed<32, 16>>(g);
    std::printf("quantize: %ld values checked, %ld mismatches\n", n_checked, n_bad);
    check_events<SetRnd>(g, "rnd", 2000);
    check_events<SetTrn>(g, "trn", 2000);
    check_events<SetNarrow>(g, "narrow", 2000);
    std::printf("total: %ld checked, %ld mismatches\n", n_checked, n_bad);
    return n_bad == 0 ? 0 : 1;
}
