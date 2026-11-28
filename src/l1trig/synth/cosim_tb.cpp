// RTL co-simulation testbench for trigger_top (Phase 5B). Reads cosim_vectors.f32 (N x 25 float32)
// and cosim_expected.f64 (g++ C-sim SSE), both added with add_files -tb, calls trigger_top and
// checks each SSE bit-exactly. Writes the SSEs to $COSIM_OUT and returns non-zero on any mismatch.
#include <cstdio>
#include <cstdlib>
#include <map>
#include <string>
#include <vector>

#include "trigger_top.h"

namespace nnet {  // defined by hls4ml's Python bridge; declared extern in nnet_helpers.h
bool trace_enabled = false;
std::map<std::string, void *> *trace_outputs = nullptr;
size_t trace_type_size = sizeof(double);
}  // namespace nnet

template <class T> std::vector<T> read_all(const char *path) {
    std::vector<T> v;
    FILE *f = std::fopen(path, "rb");
    if (!f) return v;
    T x;
    while (std::fread(&x, sizeof(T), 1, f) == 1) v.push_back(x);
    std::fclose(f);
    return v;
}

int main() {
    const std::vector<float> x = read_all<float>("cosim_vectors.f32");
    const std::vector<double> expected = read_all<double>("cosim_expected.f64");
    const std::size_t n = expected.size();
    if (n == 0 || x.size() != n * N_FEATURES) {
        std::printf("COSIM_TB bad inputs: %zu floats, %zu expected\n", x.size(), n);
        return 2;
    }
    std::vector<double> got(n);
    long bad = 0;
    for (std::size_t e = 0; e < n; e++) {
        input_t xa[N_FEATURES];
        for (int i = 0; i < N_FEATURES; i++) xa[i] = input_t(double(x[e * N_FEATURES + i]));
        score_sse_t sse;
        trigger_top(xa, sse);
        got[e] = sse.to_double();
        if (got[e] != expected[e] && bad++ < 5)
            std::printf("COSIM_MISMATCH vector %zu: got %.17g expected %.17g\n", e, got[e], expected[e]);
    }
    if (const char *out = std::getenv("COSIM_OUT")) {
        FILE *f = std::fopen(out, "wb");
        std::fwrite(got.data(), sizeof(double), n, f);
        std::fclose(f);
    }
    std::printf("COSIM_TB vectors %zu mismatches %ld\n", n, bad);
    return bad == 0 ? 0 : 1;
}
