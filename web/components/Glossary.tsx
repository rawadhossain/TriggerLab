"use client";

import { useId, useState } from "react";
import { DESIGN_POINTS, GLOSSARY, type GlossaryEntry } from "@/lib/terminology";

const CATEGORIES: ("All" | GlossaryEntry["category"])[] = [
  "All",
  "Physics & Trigger",
  "Fixed-Point & Hardware",
  "Statistics & Robustness",
];

const DP_LIST = [
  "DP_main",
  "DP_cal",
  "DP_main_TRN",
  "DP_main_oracle",
  "DP_narrow_cal",
  "DP_TRN_cal",
  "wide40",
  "wrap14",
  "wrap_m",
  "DP_cal_boundacc",
];

/** Searchable glossary and design-point reference. */
export function Glossary() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("All");
  const id = useId();
  const q = query.trim().toLowerCase();

  const entries = GLOSSARY.filter((g) => {
    if (cat !== "All" && g.category !== cat) return false;
    if (!q) return true;
    return g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q);
  });

  return (
    <div className="wide my-8 flex flex-col gap-6">
      <div className="rounded-xl border border-rule bg-surface p-4 md:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <label className="flex flex-1 flex-col gap-1 text-[13px] text-text-2" htmlFor={`${id}-q`}>
            Filter terms
            <input
              id={`${id}-q`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search (e.g. Jaccard, SSE, wrapping, PD)…"
              className="h-11 w-full rounded-lg border border-rule bg-bg px-3 text-[14px] text-text placeholder:text-muted md:h-9"
            />
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                aria-pressed={cat === c}
                className={`min-h-11 rounded-lg border px-3 text-[12px] transition-colors md:min-h-9 ${
                  cat === c ? "border-fixed bg-[var(--band)] text-text" : "border-rule bg-bg text-text-2 hover:text-text"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {entries.length === 0 ? (
          <p className="py-4 text-[14px] text-muted">No matching terms.</p>
        ) : (
          <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {entries.map((g) => (
              <div key={g.term} className="border-t border-rule pt-3">
                <dt className="flex items-baseline justify-between gap-2 text-[15px] font-medium text-text">
                  <span>{g.term}</span>
                  <span className="mono text-[11px] font-normal text-muted">{g.category}</span>
                </dt>
                <dd className="mt-1 text-[14px] leading-[21px] text-text-2">{g.definition}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <details className="details border-y border-rule">
        <summary>Fixed-point design configurations (DP = design point)</summary>
        <div className="details-body pb-4 text-[14px] leading-[22px] text-text-2">
          <p className="mb-3">
            In this study, <strong>DP</strong> means <em>design point</em>: a specific combination of fixed-point bit widths, rounding mode, and
            overflow handling.
          </p>
          <dl className="grid gap-3 md:grid-cols-2">
            {DP_LIST.map((key) => {
              const dp = DESIGN_POINTS[key];
              return (
                <div key={dp.id} className="rounded-lg border border-rule bg-surface p-3">
                  <dt className="text-[14px] font-medium text-text">
                    {dp.name} <span className="mono ml-1 text-[12px] font-normal text-muted">({dp.id})</span>
                  </dt>
                  <dd className="mt-1 text-[13px] leading-5 text-text-2">{dp.summary}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </details>
    </div>
  );
}
