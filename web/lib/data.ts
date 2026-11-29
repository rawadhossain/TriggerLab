// Build-time access to the exported data (web/public/data, written by scripts/export_data.py).
// Nothing here computes a result; it only looks values up and formats them for display.
import headlineJson from "@/public/data/headline.json";
import manifestJson from "@/public/data/manifest.json";

export type Headline = {
  value: number;
  display: string;
  unit: string;
  source: string;
  report_phrase: string | null;
};

export const headline = headlineJson as Record<string, Headline>;

type SourceEntry = { path: string; sha256: string; committed: boolean; url: string | null };
type Manifest = {
  git_commit: string;
  repository: string;
  files: Record<string, { sources: SourceEntry[] }>;
};

export const manifest = manifestJson as unknown as Manifest;
export const commit = manifest.git_commit;
export const shortCommit = commit.slice(0, 7);

export function h(key: string): Headline {
  const entry = headline[key];
  if (!entry) throw new Error(`headline.json has no key "${key}"`);
  return entry;
}

/** Display form of a number string: true minus sign; the data keeps ASCII. */
export function minus(s: string): string {
  return s.replace(/^-/, "−").replace(/([\s(\[,/])-(?=\d)/g, "$1−");
}

/** GitHub URL of a repository path at the exported commit. */
export function sourceUrl(path: string): string {
  return `${manifest.repository}/blob/${commit}/${path}`;
}

/** Whether git tracks a source path, according to the manifest. */
export function isCommitted(path: string): boolean {
  for (const f of Object.values(manifest.files)) {
    for (const s of f.sources) if (s.path === path) return s.committed;
  }
  return true;
}

export function fmt(x: number, digits: number): string {
  return minus(x.toFixed(digits));
}

export function fmtInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}
