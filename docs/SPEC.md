# Project spec

## 1. Research question

When a CMS-style anomaly-detection (AD) Level-1 trigger runs its neural network in
FPGA fixed-point arithmetic instead of float, does an adaptive trigger still keep a
stable rate and the same signal efficiency?

Why it is open: the self-driving trigger work (arXiv:2601.08910) uses a float
autoencoder and says it is compatible with hls4ml, but does not convert it, quantize
it, or check fixed-point behaviour. The follow-up RL work (GFPO_LHC, arXiv:2606.23993)
exports the RL controller to HLS, not the AD model. AD thresholds sit far in the tail of
the score distribution (about 400x background rejection), which is exactly where
low-precision arithmetic is coarsest.

What we do not do: build new controllers, create a new dataset, or claim that anything
runs on real FPGA hardware. Synthesis numbers, if any, are estimates.

## 2. Data

Source: "Datasets for Self-Driving Trigger Study at L1", Zenodo DOI
10.5281/zenodo.17399948 (CC BY 4.0). Mirror on Hugging Face: `zixinding/CMS-trigger-l1`.
Derived from CMS 2016 Open Data, L1 jets.

| File | Approx size | Role in this project |
|---|---|---|
| MinBias_1.h5 | 354 MB | Training only (MC background) |
| data_Run_2016_283876.h5 | 55 MB | Training only (real-data background) |
| MinBias_2.h5 | 368 MB | Control / evaluation only (MC background) |
| data_Run_2016_283408_longest.h5 | 173 MB | Control / evaluation only (real data) |
| TT_1.h5 | 176 MB | Signal (SM ttbar), evaluation |
| HToAATo4B.h5 | 71 MB | Signal (BSM H->AA->4b), evaluation |
| Trigger_food_MC.h5 | 210 MB | Upstream precomputed scores (MC) |
| Trigger_food_Data.h5 | 80 MB | Upstream precomputed scores (real data) |

Facts stated by the paper, to be verified in Phase 0:
- Inputs: up to 8 L1 jets with (eta, phi, pT) plus NPV, 25 features.
- AD model: small fully connected autoencoder, latent dim 2, score = MSE.
- HT trigger: sum of jet pT for jets with pT > 20 GeV and |eta| < 2.5.
- Controller updates every 20,000 events.

Verified data facts (Phase 0A, 2026-11-28):
- All eight files downloaded from Zenodo; md5 matches. Six event files are PyTables
  CArrays with Blosc compression: always `import hdf5plugin` before reading.
- Event files have 28 columns: j0..j7 x (Eta, Phi, Pt), ht, and three NPV columns:
  `PV_npvsGood` (int) plus smeared `PV_npvsGood_smr1`, `PV_npvsGood_smr3` (float).
  Data files add `run`, `lumiBlock`, `orbit`, `bx`, `evt`.
- Event counts: MinBias_1 9,417,500; MinBias_2 9,794,100; TT_1 2,234,000;
  HToAATo4B 1,102,413; data 283876 664,475; data 283408 1,987,943.
- Inputs look hardware-like: jet pT saturates at 1023.5 GeV (2047 x 0.5 GeV steps); phi in [0, 6.24];
  eta up to +-5.061 (MC) and +-4.974 (data). Missing jets are zero-padded in MC.
- No NaN or inf anywhere.
- Trigger_food_MC = MinBias_2 / TT_1 / HToAATo4B with the first event dropped, NPV = smr1.
  Keys: {bkg,tt,aa}_{Npv,ht,njet,score02}.
- Trigger_food_Data has 1,662,241 events per array (not 1,987,943).
- Trigger_food_Data background = run 283408 minus the 325,701 events with
  PV_npvsGood==0, minus the first event.
- Real data has much higher HT and populated high-index jets than MinBias MC
  (known data/MC gap).

## 3. Upstream code we reuse (read-only, in `third_party/`)

- `Shaghayegh-E/Adaptive-ParticlePhysics-Triggers`: AD training, Trigger_food building,
  PD controllers.
- `Zixind/GFPO_LHC`: RL controllers and baselines (constant, PID, PPO, GFPO, ...).

Record the exact commit SHA used for each in `docs/DECISIONS.md`.

## 4. Phases

| Phase | Goal | Runs on |
|---|---|---|
| 0 | Verify data, environment and upstream code | Laptop |
| 1 | Float AE retrain, hls4ml PTQ bit-width sweep, C-sim scoring (QAT only if needed) | Laptop |
| 2 | Feed fixed-point scores to upstream controllers, compare to float | Laptop |
| 3 | ROOT RDataFrame C++ stream engine with the fixed-point model | Laptop |
| 4 | CUDA bit-exact re-scoring engine | Laptop GPU, Colab for comparison |
| 5 | Optional: Vitis HLS synthesis estimates | Laptop only |
| 6 | Report and cleanup | Laptop |

Phases 1 to 6 get detailed specs when we reach them. Only Phase 0 is specified now.

## 5. Phase 0: verify everything

Goal: know exactly what the data and upstream code contain before writing any model code.
No ML, no hls4ml, no ROOT in this phase.

### 0A. Environment, download, inventory

Tasks:
1. `env/environment.yml` for conda env `l1trig`: Python 3.11, numpy, h5py, hdf5plugin,
   pandas, matplotlib, mplhep, pyyaml, requests, huggingface_hub, pytest (conda-forge).
2. Minimal `pyproject.toml` so `src/l1trig` installs with `pip install -e .`
3. `src/l1trig/data/download.py`: download all eight files into `data/raw/`.
   Primary source Zenodo; Hugging Face as fallback. Verify each file against the
   checksum published in the Zenodo record API. Skip files that already exist and verify.
   Run: `python -m l1trig.data.download`
4. `src/l1trig/data/inventory.py`: for each file, record dataset keys, shapes, dtypes,
   compression, min/max/mean per column, NaN and inf counts, and the first 3 rows.
   Write `results/phase0/data_inventory.json`. Print a short human-readable summary.
   Run: `python -m l1trig.data.inventory`
5. One test for the inventory function using a tiny synthetic HDF5 file.

Done when:
- [ ] All eight files downloaded and checksums match
- [ ] `results/phase0/data_inventory.json` exists and covers every file
- [ ] `pytest -q` passes
- [ ] Human has checked the inventory against the facts in section 2

### 0B. Reproduce one upstream result

Tasks:
1. Human clones upstream into `third_party/Adaptive-ParticlePhysics-Triggers` and records the SHA.
2. Create the `autotrig` env from upstream instructions (Python 3.9 + their requirements).
3. Point upstream at our `data/raw/` (symlink `third_party/.../Data` -> `data/raw`).
4. Run the single-path PD controller on real data and its plotting script.
5. Copy the resulting plots into `results/phase0/upstream/` and record the key numbers
   printed by the run.
6. Read upstream AD code and write `results/phase0/upstream_notes.md` covering:
   input preprocessing and normalisation, model layers and sizes, loss, training data,
   how the anomaly score is computed, how thresholds are set, how events are batched in time.

Done when:
- [x] Upstream PD controller runs on real data without changes to upstream code
- [x] Plots and numbers saved
- [x] Numbers compared with the paper's reported gain for PD on real data (D14)
- [x] `upstream_notes.md` answers every point above, with file and line references

### 0C. Smoke-test the RL baselines

Tasks:
1. Human clones `GFPO_LHC` into `third_party/GFPO_LHC` and records the SHA.
2. Check whether it runs in the `autotrig` env or needs its own.
3. Run the cheapest evaluation it offers for the `constant` and `pid` baselines only.
4. Note in `upstream_notes.md` which input file and fields the controllers read,
   since Phase 2 replaces the anomaly scores in that file.

Done when:
- [ ] `constant` and `pid` baselines run and produce output
- [ ] The score field the controllers consume is identified exactly

Deferred: Phase 2 core uses upstream's constant + PD controller (replayable exactly); GFPO PID/RL
baselines are optional Phase 2b.