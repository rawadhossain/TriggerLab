// CPU (single thread) run of the integer emulation in fixed.h.
// Usage: score_cpu <variant> <inputs_dir> <out_dir>
#include <chrono>
#include <cstdio>
#include <string>
#include <vector>

#include "fixed.h"
#include "host_io.h"

int main(int argc, char **argv) {
    if (argc != 4) {
        std::fprintf(stderr, "usage: %s <variant> <inputs_dir> <out_dir>\n", argv[0]);
        return 2;
    }
    const std::string name = argv[1], in_dir = argv[2], out_dir = argv[3];
    const Weights P = prepare_weights(find_variant(name));
    double seconds = 0;
    std::size_t total = 0;
    for (const char *a : ARRAYS) {
        const std::vector<float> x = read_inputs(in_dir + "/inputs_" + a + ".f32");
        const std::size_t n = x.size() / N_IN;
        std::vector<double> s(n);
        const auto t0 = std::chrono::steady_clock::now();
        for (std::size_t i = 0; i < n; i++) s[i] = score_event(&x[i * N_IN], P);
        seconds += std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        total += n;
        write_bin(out_dir + "/scores_" + name + "_" + a + "_cpu.bin", s);
    }
    FILE *f = std::fopen((out_dir + "/timing_" + name + "_cpu.json").c_str(), "w");
    std::fprintf(f, "{\"variant\": \"%s\", \"evaluations\": %zu, \"seconds\": %.6f, \"evaluations_per_s\": %.1f}\n",
                 name.c_str(), total, seconds, total / seconds);
    std::fclose(f);
    std::printf("%s cpu: %zu evaluations in %.3f s (%.0f /s, single thread)\n", name.c_str(), total, seconds,
                total / seconds);
    return 0;
}
