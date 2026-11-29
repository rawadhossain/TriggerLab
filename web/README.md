# TriggerLab website

Static Next.js site (`output: 'export'`) presenting the TriggerLab fixed-point trigger study. All numbers are exported into `public/data/*.json` by `scripts/export_data.py` from the repository's committed results.

## Setup (WSL / Linux)

```bash
# Node LTS via nvm (version pinned in .nvmrc)
nvm install && nvm use
npm install
```

## Pages

- `/` — main narrative and interactive figures
- `/precision/` — 46-config bit-width sweep heatmap and axis curves
- `/speed/` — software, GPU emulation, and Vivado hardware tables
- `/robustness/` — ten-model paired equivalence checks and diagnostics

## Build and preview

```bash
npm run dev         # local development server
npm run build       # static export to out/
```

## Regenerating exported JSON

`next build` reads only from `public/data/*.json`. To regenerate those files from the repository's result artifacts (requires `build/robustness_study/scores/ref.npz` for `score_hist.json`):

```bash
conda run -n l1trig python scripts/export_data.py
```

## Screenshots (visual check)

```bash
npx playwright install chromium
npm run build && npm run screenshots
```

Images are written to `screenshots/` (gitignored).
