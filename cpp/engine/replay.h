// Percentile and AD replay loop, written to give bit-identical results to the Python code:
// numpy.percentile default ("linear", numpy 2.x _quantile/_lerp) and l1trig.control.replay.replay_ad_loop
// (upstream Control/singletrigger.py, controllers.py, triggers.py @ db3f0dc). Standard library only.
#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <vector>

// numpy.percentile(v, q_percent) with the default linear method.
inline double percentile_linear(std::vector<double> v, double q_percent) {
    std::sort(v.begin(), v.end());
    const std::size_t n = v.size();
    const double q = q_percent / 100.0;
    const double virt = static_cast<double>(n - 1) * q;
    if (virt >= static_cast<double>(n - 1)) return v[n - 1];
    if (virt < 0) return v[0];
    const double prev = std::floor(virt);
    const double a = v[static_cast<std::size_t>(prev)];
    const double b = v[static_cast<std::size_t>(prev) + 1];
    const double t = virt - prev;
    const double diff = b - a;
    // numpy _lerp: a + diff*t, replaced by b - diff*(1 - t) where t >= 0.5
    return t >= 0.5 ? b - diff * (1 - t) : a + diff * t;
}

// Percent of values >= cut (upstream Sing_Trigger).
inline double pass_pct(const double* v, std::size_t n, double cut) {
    if (n == 0) return 0.0;
    std::size_t count = 0;
    for (std::size_t i = 0; i < n; i++)
        if (v[i] >= cut) count++;
    return 100.0 * static_cast<double>(count) / static_cast<double>(n);
}

struct ReplayResult {
    std::vector<double> cuts, rates, cum_tt, cum_aa;
};

// Chunks of `chunk` from `start`; cut applied to the chunk, then cut += kp*err + kd*(err - pre).
// kp = 0 gives the constant menu. Cumulative efficiency is upstream's running mean expression.
inline ReplayResult replay_ad_loop(const std::vector<double>& bkg, const std::vector<double>& tt,
                                   const std::vector<double>& aa, double start_cut, std::size_t start,
                                   std::size_t chunk, double kp, double target, double kd) {
    ReplayResult r;
    double cut = start_cut, pre = 0.0, prev_tt = 0.0, prev_aa = 0.0;
    double n_cum = 1.0;  // length of upstream's cumulative list, which starts with a 0.0 sentinel
    for (std::size_t i = start; i < bkg.size(); i += chunk) {
        const std::size_t len = std::min(chunk, bkg.size() - i);
        const double rate = pass_pct(&bkg[i], len, cut);
        r.cuts.push_back(cut);
        r.rates.push_back(rate);
        const double e_tt = pass_pct(&tt[i], len, cut);
        const double e_aa = pass_pct(&aa[i], len, cut);
        prev_tt = ((n_cum - 1) * prev_tt + e_tt) / n_cum;
        prev_aa = ((n_cum - 1) * prev_aa + e_aa) / n_cum;
        r.cum_tt.push_back(prev_tt);
        r.cum_aa.push_back(prev_aa);
        n_cum += 1.0;
        const double err = rate - target;
        cut = cut + kp * err + kd * (err - pre);
        pre = err;
    }
    return r;
}
