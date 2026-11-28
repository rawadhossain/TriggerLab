// Integer emulation of the hls4ml ap_fixed AE score (DP-style 25 -> 2 -> 25 dense/ReLU network plus the
// src/l1trig/hls/score.cpp score stage). A value of type <W, I> is an int64 holding value * 2^(W - I).
//
// Order of casts follows the generated firmware (see the Phase 4 report for file:line references):
//   input  : double -> input_t                         ap_fixed(double)
//   dense  : product a*w at full precision, assigned to accum_t; acc = (accum_t)bias;
//            acc += product (exact sum, assigned to accum_t) in input order; result = (res_t)acc
//   relu   : res = data > 0 ? (res_t)data : 0
//   score  : xi = (s_in)x, yi = (s_xhat)out, diff = (s_diff)(xi - yi), sq = (s_sq)(diff * diff),
//            sse = (s_sse)(sse + sq); score = sse / 25 as double
// Rounding: AP_TRN = floor; AP_RND = floor(v + 1/2) (ties toward +inf, also for negatives).
// Overflow, applied after rounding: AP_WRAP keeps the low W bits; AP_SAT clamps to the type's range.
#pragma once

#include <cstdint>
#include <cstring>

#ifdef __CUDACC__
#define FX_HD __host__ __device__ inline
#else
#define FX_HD inline
#endif

struct FxType {
    int W, I;
    bool sgn, rnd, sat;
};

struct NetTypes {
    FxType x, enc_w, enc_b, enc_acc, enc_res, relu, dec_w, dec_b, dec_acc, dec_res, out;
    FxType s_in, s_xhat, s_diff, s_sq, s_sse;
};

constexpr int N_IN = 25, N_HID = 2;

struct VariantSource {
    const char *name;
    NetTypes t;
    const double *w1, *b1, *w2, *b2;  // weight literals as in the firmware txt (index = in * n_out + out)
};

struct Weights {
    NetTypes t;
    int64_t w1[N_IN * N_HID], b1[N_HID], w2[N_HID * N_IN], b2[N_IN];
};

FX_HD constexpr int frac(FxType t) { return t.W - t.I; }

FX_HD int64_t fx_max(FxType t) { return t.sgn ? (int64_t(1) << (t.W - 1)) - 1 : (int64_t(1) << t.W) - 1; }
FX_HD int64_t fx_min(FxType t) { return t.sgn ? -(int64_t(1) << (t.W - 1)) : 0; }

// Overflow handling of an already rounded integer (exact value, any magnitude that fits int64).
FX_HD int64_t fx_overflow(int64_t r, FxType t) {
    const int64_t hi = fx_max(t), lo = fx_min(t);
    if (r >= lo && r <= hi) return r;
    if (t.sat) return r > hi ? hi : lo;
    const uint64_t mask = (uint64_t(1) << t.W) - 1;
    uint64_t u = uint64_t(r) & mask;
    if (t.sgn && (u >> (t.W - 1))) u |= ~mask;  // sign-extend the low W bits
    return int64_t(u);
}

// Re-quantize v (value * 2^from_frac) to type t.
FX_HD int64_t quantize(int64_t v, int from_frac, FxType t) {
    const int f = frac(t);
    if (from_frac > f) {
        const int sh = from_frac - f;
        int64_t r;
        if (sh > 62) {
            r = t.rnd ? 0 : (v < 0 ? -1 : 0);  // |v| < 2^62: rounds to 0, floors to 0 or -1
        } else {
            r = v >> sh;                      // arithmetic shift = floor
            if (t.rnd) r += (v >> (sh - 1)) & 1;  // first dropped bit (two's complement)
        }
        return fx_overflow(r, t);
    }
    const int lsh = f - from_frac;
    if (v == 0) return 0;
    if (lsh >= 63) return t.sat ? (v > 0 ? fx_max(t) : fx_min(t)) : 0;  // low W bits are all zero
    const int64_t r = int64_t(uint64_t(v) << lsh);
    if ((r >> lsh) != v) {  // exceeds int64: only the low W bits (WRAP) or the sign (SAT) matter
        if (t.sat) return v > 0 ? fx_max(t) : fx_min(t);
        return fx_overflow(r, FxType{t.W, t.I, t.sgn, t.rnd, false});
    }
    return fx_overflow(r, t);
}

// ap_fixed(double) (ap_fixed_base.h:519): exact mantissa/exponent split, then the same rounding.
// Like ap_types, the implicit mantissa bit is always set (no subnormal special case).
FX_HD int64_t quantize_double(double d, FxType t) {
    uint64_t bits;
    memcpy(&bits, &d, sizeof bits);
    if ((bits & 0x7fffffffffffffffULL) == 0) return 0;
    const bool neg = bits >> 63;
    const int e = int((bits >> 52) & 0x7ff);
    const int64_t man = int64_t((bits & ((uint64_t(1) << 52) - 1)) | (uint64_t(1) << 52));
    return quantize(neg ? -man : man, 1075 - e, t);  // d = man * 2^(e - 1075)
}

// hls4ml dense_latency (io_parallel, reuse 1) followed by nothing else.
FX_HD void dense(const int64_t *in, int f_in, int n_in, int n_out, const int64_t *w, const int64_t *b, FxType tw,
                 FxType tb, FxType tacc, FxType tres, int64_t *res) {
    int64_t acc[N_IN];
    for (int j = 0; j < n_out; j++) acc[j] = quantize(b[j], frac(tb), tacc);
    for (int i = 0; i < n_in; i++)
        for (int j = 0; j < n_out; j++) {
            const int64_t prod = quantize(in[i] * w[i * n_out + j], f_in + frac(tw), tacc);
            acc[j] = quantize(acc[j] + prod, frac(tacc), tacc);
        }
    for (int j = 0; j < n_out; j++) res[j] = quantize(acc[j], frac(tacc), tres);
}

FX_HD void relu(const int64_t *in, FxType tin, FxType tout, int n, int64_t *out) {
    for (int i = 0; i < n; i++) out[i] = in[i] > 0 ? quantize(in[i], frac(tin), tout) : 0;
}

// sum of a (frac fa) and b (frac fb), aligned to the larger frac, assigned to t (exact sum, then cast)
FX_HD int64_t add_to(int64_t a, int fa, int64_t b, int fb, FxType t) {
    const int f = fa > fb ? fa : fb;
    return quantize(a * (int64_t(1) << (f - fa)) + b * (int64_t(1) << (f - fb)), f, t);
}

FX_HD double score_event(const float *x, const Weights &P) {
    const NetTypes &t = P.t;
    int64_t xin[N_IN], xs[N_IN], h[N_HID], hr[N_HID], o[N_IN], orl[N_IN];
    for (int i = 0; i < N_IN; i++) {
        const double d = double(x[i]);
        xin[i] = quantize_double(d, t.x);
        xs[i] = quantize_double(d, t.s_in);
    }
    dense(xin, frac(t.x), N_IN, N_HID, P.w1, P.b1, t.enc_w, t.enc_b, t.enc_acc, t.enc_res, h);
    relu(h, t.enc_res, t.relu, N_HID, hr);
    dense(hr, frac(t.relu), N_HID, N_IN, P.w2, P.b2, t.dec_w, t.dec_b, t.dec_acc, t.dec_res, o);
    relu(o, t.dec_res, t.out, N_IN, orl);
    int64_t sse = 0;
    for (int i = 0; i < N_IN; i++) {
        const int64_t yi = quantize(orl[i], frac(t.out), t.s_xhat);
        const int64_t diff = add_to(xs[i], frac(t.s_in), -yi, frac(t.s_xhat), t.s_diff);
        const int64_t sq = quantize(diff * diff, 2 * frac(t.s_diff), t.s_sq);
        sse = add_to(sse, frac(t.s_sse), sq, frac(t.s_sq), t.s_sse);
    }
    return double(sse) / double(int64_t(1) << frac(t.s_sse)) / 25;
}

inline Weights prepare_weights(const VariantSource &v) {
    Weights P;
    P.t = v.t;
    for (int k = 0; k < N_IN * N_HID; k++) {
        P.w1[k] = quantize_double(v.w1[k], v.t.enc_w);
        P.w2[k] = quantize_double(v.w2[k], v.t.dec_w);
    }
    for (int k = 0; k < N_HID; k++) P.b1[k] = quantize_double(v.b1[k], v.t.enc_b);
    for (int k = 0; k < N_IN; k++) P.b2[k] = quantize_double(v.b2[k], v.t.dec_b);
    return P;
}

// Build-time int64 bound checks for the operations above (bits incl. sign).
constexpr int imax(int a, int b) { return a > b ? a : b; }
constexpr bool fits_dense(FxType tin, FxType tw, FxType tacc) {
    // product: W_in + W_w bits; left shift when accum has more frac bits; accumulation: W_acc + 1
    return tin.W + tw.W + imax(0, frac(tacc) - frac(tin) - frac(tw)) <= 64 && tacc.W + 1 <= 62;
}
constexpr bool fits_sum(FxType a, FxType b) {
    const int f = imax(frac(a), frac(b));
    return imax(a.W + f - frac(a), b.W + f - frac(b)) + 1 <= 63;
}
constexpr bool fits_int64(NetTypes t) {
    return fits_dense(t.x, t.enc_w, t.enc_acc) && fits_dense(t.relu, t.dec_w, t.dec_acc) &&
           fits_sum(t.s_in, t.s_xhat) && 2 * t.s_diff.W <= 63 && fits_sum(t.s_sse, t.s_sq) &&
           t.enc_res.W <= 62 && t.dec_res.W <= 62 && t.out.W <= 62 && t.s_sse.W <= 62;
}
