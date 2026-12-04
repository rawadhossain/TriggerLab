// Build-time access to the exported data (web/public/data, written by scripts/export_data.py).
// Nothing here computes a result; it only looks values up and formats them for display.
import headlineJson from "@/public/data/headline.json";
import manifestJson from "@/public/data/manifest.json";

export type Headline = {
  value: number | number[];
  display: string;
  unit: string;
  source: string;
  report_phrase: string | null;
};

export const headline = headlineJson as unknown as Record<string, Headline>;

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

/** GitHub URL of the exported commit. */
export function commitUrl(): string {
  return `${manifest.repository}/commit/${commit}`;
}

/** GitHub URL of a repository path at the exported commit. */
export function sourceUrl(path: string): string {
  return `${manifest.repository}/blob/${commit}/${path}`;
}

/** Link to a file on the default branch (master), for documents that may be newer than the last data export. */
export function latestUrl(path: string): string {
  return `${manifest.repository}/blob/master/${path}`;
}

/** Whether git tracks a source path, according to the manifest. */
export function isCommitted(path: string): boolean {
  return sourceEntry(path)?.committed ?? true;
}

/** The manifest's record of a source file (hash, tracked or not), if the export used it. */
export function sourceEntry(path: string): SourceEntry | undefined {
  for (const f of Object.values(manifest.files)) {
    for (const s of f.sources) if (s.path === path) return s;
  }
  return undefined;
}

export function fmt(x: number, digits: number): string {
  return minus(x.toFixed(digits));
}

export function fmtInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}
