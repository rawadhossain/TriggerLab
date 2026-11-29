// Exact saturation counts of the Phase 4 integer emulation (cpp/cuda/fixed.h, included unchanged) for one
// variant: dense()/relu() below make the same quantize() calls in the same order as fixed.h, and record a
// saturation when the exactly rounded value (same frac and rounding, wide type) lies outside the target type.
// Usage: satcount <variant> <inputs_dir> <out_dir>
//   writes scores_<a>.f64, mask_<a>.u16 (bit per site, below) and ops_<a>.txt (saturation operations per site)
#include <cstdio>
#include <string>
#include <vector>

#include "fixed.h"
#include "host_io.h"

// sites: accumulator path (bias cast, product casts, partial sums), then result cast, then ReLU cast
enum { ENC_BIAS, ENC_PROD, ENC_PSUM, ENC_RES, RELU, DEC_BIAS, DEC_PROD, DEC_PSUM, DEC_RES, RELU_1, N_SITES };

struct Counter {
    uint16_t mask = 0;
    int64_t *ops;
};

static int64_t cast(int64_t v, int from_frac, FxType t, int site, Counter &c) {
    const FxType wide{62, 62 - frac(t), true, t.rnd, true};
    const int64_t r = quantize(v, from_frac, wide);
    if (r > fx_max(t) || r < fx_min(t)) {
        c.mask |= uint16_t(1) << site;
        c.ops[site]++;
    }
    return quantize(v, from_frac, t);
}

static void dense(const int64_t *in, int f_in, int n_in, int n_out, const int64_t *w, const int64_t *b, FxType tw,
                  FxType tb, FxType tacc, FxType tres, int64_t *res, int s0, Counter &c) {
    int64_t acc[N_IN];
    for (int j = 0; j < n_out; j++) acc[j] = cast(b[j], frac(tb), tacc, s0, c);
    for (int i = 0; i < n_in; i++)
        for (int j = 0; j < n_out; j++) {
            const int64_t prod = cast(in[i] * w[i * n_out + j], f_in + frac(tw), tacc, s0 + 1, c);
            acc[j] = cast(acc[j] + prod, frac(tacc), tacc, s0 + 2, c);
        }
    for (int j = 0; j < n_out; j++) res[j] = cast(acc[j], frac(tacc), tres, s0 + 3, c);
}

static void relu(const int64_t *in, FxType tin, FxType tout, int n, int64_t *out, int site, Counter &c) {
    for (int i = 0; i < n; i++) out[i] = in[i] > 0 ? cast(in[i], frac(tin), tout, site, c) : 0;
}

// score_event of fixed.h with the counted network
static double score_event_counted(const float *x, const Weights &P, Counter &c) {
    const NetTypes &t = P.t;
    int64_t xin[N_IN], xs[N_IN], h[N_HID], hr[N_HID], o[N_IN], orl[N_IN];
    for (int i = 0; i < N_IN; i++) {
        const double d = double(x[i]);
        xin[i] = quantize_double(d, t.x);
        xs[i] = quantize_double(d, t.s_in);
    }
    dense(xin, frac(t.x), N_IN, N_HID, P.w1, P.b1, t.enc_w, t.enc_b, t.enc_acc, t.enc_res, h, ENC_BIAS, c);
    relu(h, t.enc_res, t.relu, N_HID, hr, RELU, c);
    dense(hr, frac(t.relu), N_HID, N_IN, P.w2, P.b2, t.dec_w, t.dec_b, t.dec_acc, t.dec_res, o, DEC_BIAS, c);
    relu(o, t.dec_res, t.out, N_IN, orl, RELU_1, c);
    int64_t sse = 0;
    for (int i = 0; i < N_IN; i++) {
        const int64_t yi = quantize(orl[i], frac(t.out), t.s_xhat);
        const int64_t diff = add_to(xs[i], frac(t.s_in), -yi, frac(t.s_xhat), t.s_diff);
        const int64_t sq = quantize(diff * diff, 2 * frac(t.s_diff), t.s_sq);
        sse = add_to(sse, frac(t.s_sse), sq, frac(t.s_sq), t.s_sse);
    }
    return double(sse) / double(int64_t(1) << frac(t.s_sse)) / 25;
}

int main(int argc, char **argv) {
    if (argc != 4) {
        std::fprintf(stderr, "usage: %s <variant> <inputs_dir> <out_dir>\n", argv[0]);
        return 2;
    }
    const std::string name = argv[1], in_dir = argv[2], out_dir = argv[3];
    const Weights P = prepare_weights(find_variant(name));
    for (const char *a : ARRAYS) {
        const std::vector<float> x = read_inputs(in_dir + "/inputs_" + a + ".f32");
        const std::size_t n = x.size() / N_IN;
        std::vector<double> s(n);
        std::vector<uint16_t> mask(n);
        int64_t ops[N_SITES] = {0};
        for (std::size_t i = 0; i < n; i++) {
            Counter c{0, ops};
            s[i] = score_event_counted(&x[i * N_IN], P, c);
            mask[i] = c.mask;
        }
        write_bin(out_dir + "/scores_" + a + ".f64", s);
        FILE *f = std::fopen((out_dir + "/mask_" + a + ".u16").c_str(), "wb");
        std::fwrite(mask.data(), sizeof(uint16_t), n, f);
        std::fclose(f);
        f = std::fopen((out_dir + "/ops_" + a + ".txt").c_str(), "w");
        for (int k = 0; k < N_SITES; k++) std::fprintf(f, "%lld\n", (long long)ops[k]);
        std::fclose(f);
        std::printf("%s %s: %zu events\n", name.c_str(), a, n);
    }
    return 0;
}
