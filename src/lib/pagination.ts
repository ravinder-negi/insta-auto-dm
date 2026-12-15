/** Shared helpers for URL-driven server-side pagination and safe search filters. */

export function parsePageParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export function singleParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim();
}

export function pageRange(page: number, pageSize: number): { from: number; to: number } {
  const safePage = Math.max(1, page);
  const from = (safePage - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

/** Strips PostgREST filter/OR metacharacters so user search input is safe inside `.or()` / `.ilike()`. */
export function escapeIlikePattern(raw: string): string {
  return raw.replace(/[,()\\]/g, " ").replace(/[%_]/g, "\\$&").trim();
}
