# Rules for coding agents

These rules apply to every agent working in this repo (Claude Code, Antigravity, Cursor).
Read this file and `docs/SPEC.md` before doing anything. Check `docs/DECISIONS.md`
before proposing a change of direction.

## What this project is

A study of whether an anomaly-detection Level-1 trigger (CMS style) still holds its
rate and signal efficiency when the neural network runs in FPGA fixed-point arithmetic
instead of float. Full description: `docs/SPEC.md`.

## Scope: do only the task you were given

- Work on the current task only. Do not start the next task or the next phase.
- Make the smallest change that fully solves the task.
- Do not add features, options, flags or "nice to have" extras nobody asked for.
- Do not refactor, rename or reformat code that is not part of the task.
- Do not create files the task does not need. If you must add one, say why in your report.
- Do not add new dependencies without asking first. Say which package and why.
- If the task is unclear, or something in the spec looks wrong, stop and ask.
  Do not guess and build around the guess.

## Keep the code plain

The code should look like it was written by a careful person, not generated.

- Prefer plain functions. Use a class only when it holds real state.
- No abstract base classes, factories, registries, plugin systems or wrappers
  "for future flexibility". Add structure only when a second real use appears.
- Short modules, short functions, clear names. No names like `EnhancedX`, `RobustY`,
  `UltimateZ`, `Manager`, `Helper` unless that is genuinely what it is.
- Comments explain *why*, not *what*. No comment on every line.
- Docstrings: one or two lines, plus arguments only when they are not obvious.
- No emoji, banners, ASCII art or decorative logging. Use `print` or `logging` plainly.
- No try/except that hides errors. Let real errors surface with a clear message.
- Do not write summary, changelog or "IMPLEMENTATION_NOTES" markdown files after a task.
  Report in your reply instead.
- Do not edit anything in `docs/` (SPEC.md, DECISIONS.md) or README.md unless the task
  explicitly asks. The human updates them.

## Tests: only where it matters

- Write tests only for code where a silent bug would corrupt results: data loading,
  checksums, numerical conversions, fixed-point scoring, float-vs-fixed comparisons.
- One or two small tests per such function is enough. No tests for plotting, scripts,
  CLI wrappers or file I/O glue.
- Do not chase coverage. Working code that produces correct numbers comes first.

## Science rules (these matter most)

- Never invent, estimate or "fill in" a result. Every number must come from running code.
- If a run fails or a result looks strange, report it as it is.
- Never modify files in `data/`. Treat them as read-only inputs.
- Never modify anything in `third_party/`. If upstream code needs a change, copy the
  relevant function into `src/` and note where it came from.
- Training only uses the files marked for training in `docs/SPEC.md`.
  Never train on files reserved for control or evaluation.
- Fix random seeds. Experiments (training, scoring, controller runs) are driven by a
  config file in `configs/`. Utility scripts (download, inventory) don't need one.



## Environment

- OS: Ubuntu on WSL2. The repo lives in the Linux filesystem (under `~`), not `/mnt/c`.
- Our conda env: `l1trig` (defined in `env/environment.yml`).
- Upstream reproduction env: `autotrig` (only for running code in `third_party/`).
- Run tests with: `pytest -q`. Tests must not need the real dataset or a GPU.

## Where things go

- Library code: `src/l1trig/`
- Runnable steps: `python -m l1trig.<module>` (experiments take a config path)
- Configs: `configs/`
- Tests: `tests/`
- Small results (JSON, CSV, final PNG plots): `results/<phase>/`
- Large or temporary outputs (hls4ml projects, builds, checkpoints): `build/` (gitignored)
- Notebooks are for looking at things only. Logic lives in `src/`.

## How to finish a task

End every task with a short report:

1. Files changed or added (one line each, with the reason)
2. Exact commands to run it
3. Test results, if the task has tests (paste the `pytest -q` summary line)
4. Results produced (paths), with key numbers copied from the actual output
5. Anything that failed, looked wrong, or that you were unsure about