# TriggerLab website

A static showcase of the TriggerLab study, built with Next.js (`output: 'export'`). Every number
comes from `public/data/*.json`, written by `scripts/export_data.py` from the repository's
results. See `DESIGN.md` for the design and `DATA_MAP.md` for where each number comes from.

## Setup (WSL, once)

```bash
# Node LTS via nvm; the version is pinned in .nvmrc
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
nvm install && nvm use
npm install
```

## Data

```bash
conda run -n l1trig python scripts/export_data.py   # from web/; checks every number against its source
```

The export stops with a labelled message if a derived value no longer matches its committed
source, or if a headline phrase is missing from `docs/REPORT.md`. Copy uses numbers only through
`<Num k="..." />`, keyed into `public/data/headline.json`.

## Build and preview

```bash
npm run build       # next build -> out/ (fully static)
npm run dev         # local development server
```

## Testing

Deferred until after W2 (see DESIGN.md section 8). Until then the export script's checks and the
`<Num>` rule are the guard.

## Screenshots (visual self-review only)

```bash
npx playwright install chromium   # once; on WSL also: sudo apt-get install libnss3 libnspr4 libasound2t64
npm run build && npm run screenshots                  # 390 and 1440 px, light and dark
node scripts/screenshots.mjs 390,1440 --segments      # plus viewport-height slices
```

Images go to `screenshots/` (gitignored).
