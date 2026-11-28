# Upstream notes (Phase 0B)

## Upstream commits

| Repo | Path | Commit |
|---|---|---|
| https://github.com/Shaghayegh-E/Adaptive-ParticlePhysics-Triggers | `third_party/Adaptive-ParticlePhysics-Triggers` | `db3f0dc3ae61a34aa1c7b3b9abb679941eb797e4` (2026-01-13) |
| https://github.com/Zixind/GFPO_LHC | `third_party/GFPO_LHC` | `d1a6513ebc32c2abdec5a490aaef9a1dc024b56a` (2026-07-24) |

Data access: upstream's tracked `Data/` holds only `.gitkeep`, so instead of replacing the
directory we added per-file symlinks `Data/<name>.h5 -> ../../../data/raw/<name>.h5`.
Upstream `git status` stays clean (`*.h5` is in upstream `.gitignore`).

All paths below are relative to `third_party/Adaptive-ParticlePhysics-Triggers/`.

## 1. Input preprocessing for the autoencoder

Two readers, chosen by `--bkgType` (`SampleProcessing/ae/data.py:380-396`):

- **MC** (`process_h5_file_MC`, `data.py:312-376`)
  - eta+5, phi+pi, pT as-is (`data.py:338-341`). Raw phi is already in [0, 6.24], so the
    shifted phi is in [pi, 6.24+pi].
  - NPV = `PV_npvsGood_smr1` (`data.py:344`); HT = file column `ht` (`data.py:345`).
  - Drop events with NPV == 0 (`data.py:348-352`), sort jets by pT descending (`data.py:356`),
    set eta = phi = -1 where pT == 0 (`data.py:361-363`), drop first event (`data.py:366-368`).
- **RealData** (`process_h5_file_Data`, `data.py:212-308`)
  - Same shifts (`data.py:241-244`). NPV = integer `PV_npvsGood` (`data.py:247`).
  - Sort by pT, then recompute HT = sum pT for jets with pT > 20 and |eta| < 2.5; jets failing
    this are zeroed (pT = 0, eta = phi = -1) (`data.py:252-269`).
  - Drop NPV <= 0 (`data.py:277-280`), zero-pT masking (`data.py:287-289`), drop first event
    (`data.py:292-294`).
  - With `--bkgType=RealData` this reader is also applied to the MC signal files TT/AA
    (`data.py:393-395`, `build_trigger_food.py:197-199`), despite the help text "AA/TT are always MC".
- Model input X (N, 25) = flattened (8 jets x [eta, phi, pT]) + NPV
  (`experiment_testae.py:52-62`, same in `build_trigger_food.py:48-60`).
- **No normalisation or scaling**: pT in GeV, NPV raw. The pT/HT normalisation line is
  commented out (`data.py:301`, `data.py:373`).

## 2. Model, loss, training

- Model `build_autoencoder_data` (`SampleProcessing/ae/models.py:50-64`):
  Input(25) -> Flatten -> Dense(code_size, ReLU) -> Dense(25, ReLU) -> Reshape.
  One hidden layer, the bottleneck. Latent dim 2 is the saved model (`experiment_testae.py:302`);
  the default sweep is dims [1, 2, 4, 8, 16] (`experiment_testae.py:291`).
- Loss: default `"mse"` (`experiment_testae.py:294`); `masked_mse_loss` is optional
  (`losses.py:6-14`). Optimizer `adamax` with default learning rate (`experiment_testae.py:79`).
- Epochs: max 100, EarlyStopping on val_loss, patience 3, restore best weights
  (`experiment_testae.py:81-90`).
- Split: background shuffled (`np.random.shuffle`, seed 20251208, `experiment_testae.py:136`, `:306`,
  `:328`), then `train_test_split(test_size=0.2, random_state=40)` (`experiment_testae.py:143`).
  Signal is not used in training.
- Training files: MC -> `Data/MinBias_1.h5` (`experiment_testae.py:279`);
  RealData -> `Data/data_Run_2016_283876.h5` (`experiment_testae.py:281`).
- **Trained models are not in the repo.** `SampleProcessing/models/` does not exist at this commit;
  `build_trigger_food.py:307-308` expects `autoencoder_model_mc_2.keras` / `autoencoder_model_realdata_2.keras`.

## 3. How score02 is computed

`ae_mse_scores` (`build_trigger_food.py:63-70`): per-event mean over the 25 features of
(X - AE(X))^2, cast to float32. The key name `score02` = `score{ae_dim:02d}` with ae_dim = 2
(`build_trigger_food.py:225`).

## 4. How Trigger_food files are built (`SampleProcessing/derived_info/build_trigger_food.py`)

- Inputs: bkg = `MinBias_2.h5` (MC) or `data_Run_2016_283408_longest.h5` (RealData);
  signals `HToAATo4B.h5`, `TT_1.h5` (`build_trigger_food.py:285-288`). Seed 20251208 (`:322`).
- Each sample goes through the reader in section 1, is scored, and is written with
  ht / score02 / Npv / njet (njet = number of jets with pT > 0, `scoring.py:48-50`)
  (`build_trigger_food.py:228-243`).
- **First event dropped**: done in the readers that are actually used (`data.py:292`, `data.py:366`),
  with no reason given there. Two unused readers carry comments attributing it to an older script:
  "to match original script" (`data.py:49`, `process_h5_file_full`) and "same as Data_testAE"
  (`data.py:121`, `process_h5_file0`). Verified:
  `Trigger_food_MC.<x>_ht/Npv == source[1:]` for bkg, tt and aa.
- **NPV column**: MC uses `PV_npvsGood_smr1` (`data.py:344`); RealData uses `PV_npvsGood` (`data.py:247`).
  Verified: Trigger_food_MC `*_Npv == PV_npvsGood_smr1[1:]`; all Trigger_food_Data `*_Npv` are integers.
- **Trigger_food_Data length 1,662,241**:
  - Run 283408 has 1,987,943 events, of which 325,701 have `PV_npvsGood == 0`.
  - Removing those leaves 1,662,242; dropping the first event leaves 1,662,241.
  - Verified: `bkg_Npv == PV_npvsGood[npv > 0][1:]`, and `bkg_ht` equals HT recomputed with
    pT > 20, |eta| < 2.5, exact to float32 (it does not equal the file's `ht` column).
  - Event order is file order; `lumiBlock` and `orbit` are monotonic in the raw file.
- **Signal in Trigger_food_Data is NPV-matched per background event** (`_match_to_data`,
  `build_trigger_food.py:162-181`, called at `:245-252`):
  - For each background event, a signal event with the same NPV is drawn at random
    (`np.random.randint`).
  - If none matches exactly, the next-higher NPV is taken; past the end, the last one.
  - So tt/aa arrays have the background length, and signal events are reused (sampling with
    replacement).

## 5. Thresholds, rates and time batching (`Control/singletrigger.py`)

- **Fixed ("constant menu") cuts**: the 99.75th percentile of the background HT and score in a
  calibration window.
  - RealData window: events [200000:240000] (`singletrigger.py:56-57`).
  - MC window: [500000:600000] (`singletrigger.py:46-47`).
  - 99.75 % means 0.25 % of events pass, i.e. 1/400 (the "400x rejection").
- **Rates**:
  - `Sing_Trigger` returns 100 * fraction with value >= cut (`triggers.py:6-20`).
  - Rates are multiplied by 400 to get kHz (`singletrigger.py:193-198`); 0.25 % maps to 100 kHz,
    which assumes a 40 MHz input rate.
  - The AE training script uses strict `>` instead (`scoring.py:116-126`).
- **Batching**: chunk size 20,000 events for RealData and 50,000 for MC (`singletrigger.py:62`, `:52`).
  - The first 10 chunks are skipped (`singletrigger.py:89`), so RealData evaluation starts at
    event 200,000.
  - The calibration window covers the first two evaluated chunks: RealData window 40k events vs
    20k chunks (events 200k-240k); MC window 100k vs 50k chunks (events 500k-600k).
  - Events are processed in file order, with no shuffling.
  - RealData has 74 chunks; the last is partial (2,241 events) and is still counted.
- **Signal per chunk**:
  - RealData: the same index slice of the NPV-matched signal arrays (`singletrigger.py:119-126`).
  - MC: every signal event whose NPV lies within [min, max] of the chunk's background NPV
    (`singletrigger.py:105-118`).
- **Cumulative efficiency**: the running mean of per-chunk efficiencies, equal weight per chunk
  (`singletrigger.py:141-154`).

## 6. PD controller (`controllers.py`)

- Input: the background rate in % measured on the current chunk with the current cut, the previous
  error, and the current cut. Output: the new cut and the error (`controllers.py:3-28`).
- Target 0.25 % (= 100 kHz).
- HT: Kp = 100, Kd = 5 (`controllers.py:8-10`). AD: Kp = 15, Kd = 0 (`controllers.py:22-24`).
- The cut is updated once per chunk, after that chunk is evaluated (`singletrigger.py:157`, `:190`).
- Results are saved to `Control/singletrigger_results_realdata.npz` (`singletrigger.py:228-242`).
  The plots script reads only that npz (`singletrigger_plots.py:815-822`) and writes PDFs to
  `outputs/demo_singletrigger/` (`singletrigger_plots.py:21`).

## 7. Run on real data (this machine)

Commands (env `autotrig`, from the upstream directory):

```
python3 -m Control.singletrigger --bkgType=RealData
python3 -m Control.singletrigger_plots --bkgType=RealData
```

Printed by `singletrigger`:

```
fixed_Ht_cut 234.5
fixed_AS_cut1 289.68817
Bht 99.75 after 500k: 210.0
```

(The "after 500k" label is printed, but the RealData branch actually uses `[200000:]`,
`singletrigger.py:61`.)

Read from the saved npz, 74 chunks (rates in kHz; "in band" = fraction of chunks within 90-110 kHz):

| Trigger | Mean | Std | Min | Max | In band |
|---|---|---|---|---|---|
| HT fixed | 52.80 | 18.45 | 22 | 106 | 0.041 |
| HT PD | 97.53 | 16.53 | 66 | 148 | 0.432 |
| AD fixed | 56.94 | 15.73 | 28 | 112 | 0.000 |
| AD PD | 77.91 | 12.78 | 54 | 112 | 0.162 |

Final cumulative signal efficiency (%):

| Trigger | TT fixed | TT PD | AA fixed | AA PD |
|---|---|---|---|---|
| HT | 83.969 | 88.967 | 10.394 | 12.950 |
| AD | 84.829 | 87.831 | 11.628 | 13.156 |

Plots (12 PDFs) are copied to `results/phase0/upstream/`.

Not yet done: comparison with the paper's reported PD gain on real data.
