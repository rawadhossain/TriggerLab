// Host-side file helpers shared by score_cpu and score_gpu.
#pragma once

#include <cstdio>
#include <fstream>
#include <stdexcept>
#include <string>
#include <vector>

#include "variants.h"

inline const VariantSource &find_variant(const std::string &name) {
    for (const auto &v : VARIANTS)
        if (name == v.name) return v;
    throw std::runtime_error("unknown variant " + name);
}

// N x 25 float32, written by l1trig.cuda.dump_inputs
inline std::vector<float> read_inputs(const std::string &path) {
    std::ifstream in(path, std::ios::binary | std::ios::ate);
    if (!in) throw std::runtime_error("cannot open " + path);
    const std::streamsize bytes = in.tellg();
    if (bytes % (sizeof(float) * N_IN) != 0) throw std::runtime_error("bad size " + path);
    std::vector<float> x(bytes / sizeof(float));
    in.seekg(0);
    in.read(reinterpret_cast<char *>(x.data()), bytes);
    return x;
}

inline void write_bin(const std::string &path, const std::vector<double> &v) {
    std::ofstream out(path, std::ios::binary);
    out.write(reinterpret_cast<const char *>(v.data()), v.size() * sizeof(double));
}

inline const char *ARRAYS[] = {"bkg", "tt", "aa"};
