// C-simulation driver for trigger_top (compiled with g++ against a project's firmware/).
// Usage: trigger_tb <inputs.f32 (N x 25 float32)> <out.f64 (N doubles: SSE)>
#include <cstdio>
#include <map>
#include <string>
#include <vector>

#include "trigger_top.h"

namespace nnet {  // defined by hls4ml's Python bridge; declared extern in nnet_helpers.h
bool trace_enabled = false;
std::map<std::string, void *> *trace_outputs = nullptr;
size_t trace_type_size = sizeof(double);
}  // namespace nnet

int main(int argc, char **argv) {
    if (argc != 3) {
        std::fprintf(stderr, "usage: %s <inputs.f32> <out.f64>\n", argv[0]);
        return 2;
    }
    FILE *in = std::fopen(argv[1], "rb");
    if (!in) return 1;
    std::fseek(in, 0, SEEK_END);
    const long n = std::ftell(in) / long(sizeof(float) * N_FEATURES);
    std::fseek(in, 0, SEEK_SET);
    std::vector<float> x(std::size_t(n) * N_FEATURES);
    if (std::fread(x.data(), sizeof(float), x.size(), in) != x.size()) return 1;
    std::fclose(in);
    std::vector<double> out(n);
    for (long e = 0; e < n; e++) {
        input_t xa[N_FEATURES];
        for (int i = 0; i < N_FEATURES; i++) xa[i] = input_t(double(x[e * N_FEATURES + i]));  // as the bridge
        score_sse_t sse;
        trigger_top(xa, sse);
        out[e] = sse.to_double();
    }
    FILE *o = std::fopen(argv[2], "wb");
    std::fwrite(out.data(), sizeof(double), out.size(), o);
    std::fclose(o);
    std::printf("%ld events\n", n);
    return 0;
}
