// GPU run of the integer emulation in fixed.h: one thread per event.
// Usage: score_gpu <variant> <inputs_dir> <out_dir> <reps> <block_size>
#include <cuda_runtime.h>

#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

#include "fixed.h"
#include "host_io.h"

#define CHECK(call)                                                                                  \
    do {                                                                                             \
        cudaError_t err_ = (call);                                                                   \
        if (err_ != cudaSuccess) {                                                                   \
            std::fprintf(stderr, "%s:%d %s: %s\n", __FILE__, __LINE__, #call, cudaGetErrorString(err_)); \
            std::exit(1);                                                                            \
        }                                                                                            \
    } while (0)

__global__ void score_kernel(const float *x, double *out, int n, Weights P) {
    const int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) out[i] = score_event(x + std::size_t(i) * N_IN, P);
}

int main(int argc, char **argv) {
    if (argc != 6) {
        std::fprintf(stderr, "usage: %s <variant> <inputs_dir> <out_dir> <reps> <block_size>\n", argv[0]);
        return 2;
    }
    const std::string name = argv[1], in_dir = argv[2], out_dir = argv[3];
    const int reps = std::atoi(argv[4]), block = std::atoi(argv[5]);
    const Weights P = prepare_weights(find_variant(name));

    std::vector<std::vector<float>> x;
    std::vector<int> n;
    for (const char *a : ARRAYS) {
        x.push_back(read_inputs(in_dir + "/inputs_" + a + ".f32"));
        n.push_back(int(x.back().size() / N_IN));
    }
    std::vector<float *> dx(3);
    std::vector<double *> ds(3);
    for (int k = 0; k < 3; k++) {
        CHECK(cudaMalloc(&dx[k], x[k].size() * sizeof(float)));
        CHECK(cudaMalloc(&ds[k], n[k] * sizeof(double)));
    }
    std::vector<std::vector<double>> s(3);
    for (int k = 0; k < 3; k++) s[k].resize(n[k]);

    cudaEvent_t e0, e1;
    CHECK(cudaEventCreate(&e0));
    CHECK(cudaEventCreate(&e1));
    auto run = [&](bool copies) {
        for (int k = 0; k < 3; k++) {
            if (copies) CHECK(cudaMemcpy(dx[k], x[k].data(), x[k].size() * sizeof(float), cudaMemcpyHostToDevice));
            score_kernel<<<(n[k] + block - 1) / block, block>>>(dx[k], ds[k], n[k], P);
            CHECK(cudaGetLastError());
            if (copies) CHECK(cudaMemcpy(s[k].data(), ds[k], n[k] * sizeof(double), cudaMemcpyDeviceToHost));
        }
    };
    auto timed = [&](bool copies) {
        CHECK(cudaEventRecord(e0));
        for (int r = 0; r < reps; r++) run(copies);
        CHECK(cudaEventRecord(e1));
        CHECK(cudaEventSynchronize(e1));
        float ms = 0;
        CHECK(cudaEventElapsedTime(&ms, e0, e1));
        return double(ms) / reps;
    };
    run(true);  // warm-up, and the scores that are written out
    CHECK(cudaDeviceSynchronize());
    const double kernel_ms = timed(false), e2e_ms = timed(true);

    for (int k = 0; k < 3; k++)
        write_bin(out_dir + "/scores_" + name + "_" + ARRAYS[k] + "_gpu.bin", s[k]);
    cudaDeviceProp prop;
    CHECK(cudaGetDeviceProperties(&prop, 0));
    const long total = long(n[0]) + n[1] + n[2];
    FILE *f = std::fopen((out_dir + "/timing_" + name + "_gpu.json").c_str(), "w");
    std::fprintf(f,
                 "{\"variant\": \"%s\", \"gpu\": \"%s\", \"compute_capability\": \"%d.%d\", \"block_size\": %d, "
                 "\"reps\": %d, \"evaluations\": %ld, \"kernel_ms\": %.4f, \"end_to_end_ms\": %.4f, "
                 "\"kernel_evaluations_per_s\": %.1f, \"end_to_end_evaluations_per_s\": %.1f}\n",
                 name.c_str(), prop.name, prop.major, prop.minor, block, reps, total, kernel_ms, e2e_ms,
                 total / (kernel_ms / 1e3), total / (e2e_ms / 1e3));
    std::fclose(f);
    std::printf("%s gpu (%s, block %d, %d reps): kernel %.3f ms (%.3g /s), end-to-end %.3f ms (%.3g /s)\n",
                name.c_str(), prop.name, block, reps, kernel_ms, total / (kernel_ms / 1e3), e2e_ms,
                total / (e2e_ms / 1e3));
    for (int k = 0; k < 3; k++) {
        cudaFree(dx[k]);
        cudaFree(ds[k]);
    }
    return 0;
}
