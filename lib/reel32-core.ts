// Reel-32 production points: pure helpers (pagination + log redaction),
// kept framework-free so they can be unit-tested directly.

export const ADMIN_PAGE_SIZE = 25;

export interface PageSlice<T> {
  page: number; // 1-based, clamped into range
  pageCount: number;
  total: number;
  start: number; // 1-based first shown, 0 when empty
  end: number; // 1-based last shown, 0 when empty
  items: T[];
}

/** Slice one page out of a list, clamping the requested page so a
 *  filter/search that shrinks the list can never strand the UI on an
 *  empty page. */
export function pageSlice<T>(items: T[], page: number, perPage = ADMIN_PAGE_SIZE): PageSlice<T> {
  const size = Math.max(1, Math.floor(perPage) || ADMIN_PAGE_SIZE);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const clamped = Math.min(pageCount, Math.max(1, Math.floor(page) || 1));
  const from = (clamped - 1) * size;
  const slice = items.slice(from, from + size);
  return {
    page: clamped,
    pageCount,
    total,
    start: total === 0 ? 0 : from + 1,
    end: total === 0 ? 0 : from + slice.length,
    items: slice,
  };
}

/** Strip anything that looks like personal data out of a log string:
 *  email addresses, Indian mobile numbers and long digit runs (order /
 *  payment ids stay out of logs too). */
export function redactForLog(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .slice(0, 300);
}

export interface LogFields {
  [key: string]: string | number | boolean | null | undefined;
}

/** One structured JSON log line. Only the error name + redacted message
 *  are kept — never the raw error object, request body or customer data. */
export function structuredLogLine(
  level: "error" | "warn",
  event: string,
  err?: unknown,
  fields?: LogFields,
  now: Date = new Date(),
): string {
  const line: Record<string, unknown> = {
    level,
    event: redactForLog(event),
    ts: now.toISOString(),
  };
  if (err !== undefined && err !== null) {
    if (err instanceof Error) {
      line.error = err.name;
      line.message = redactForLog(err.message);
    } else if (typeof err === "string" || typeof err === "number") {
      line.detail = redactForLog(String(err));
    } else {
      line.detail = "non-error value";
    }
  }
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined) continue;
      line[k] = typeof v === "string" ? redactForLog(v) : v;
    }
  }
  return JSON.stringify(line);
}
