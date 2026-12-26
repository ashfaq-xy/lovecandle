// Reel-8 store points (26 Dec 2026): pure helpers for the thank-you
// survey and the profit-per-visitor metric. No prices or policies here.

export const SURVEY_SOURCES = [
  "Instagram",
  "Google search",
  "Friend or family",
  "WhatsApp",
  "Marketplace",
  "Other",
] as const;

export const SURVEY_FOR = [
  "For myself",
  "A gift",
  "Home decor",
  "A celebration",
  "Other",
] as const;

export interface SurveyAnswers {
  source: string | null;
  boughtFor: string | null;
}

/** Only known option labels are stored; anything else becomes null so
 *  free-text junk never lands in the database. At least one answer is
 *  required. */
export function validateSurvey(raw: unknown): SurveyAnswers | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { source?: unknown; boughtFor?: unknown };
  const source =
    typeof r.source === "string" && (SURVEY_SOURCES as readonly string[]).includes(r.source)
      ? r.source
      : null;
  const boughtFor =
    typeof r.boughtFor === "string" && (SURVEY_FOR as readonly string[]).includes(r.boughtFor)
      ? r.boughtFor
      : null;
  if (!source && !boughtFor) return null;
  return { source, boughtFor };
}

export interface ProfitPerVisitor {
  visitors: number;
  revenuePerVisitor: number;
  estimatedProfitPerVisitor: number;
  conversionPct: number;
}

/** Profit per visitor from real paid-order totals and a visitor count
 *  the owner reads from analytics. Returns null until both exist, so
 *  the admin never shows an invented number. estimatedProfit is the
 *  margin-calculator estimate for the paid orders, labelled as such. */
export function profitPerVisitor(input: {
  visitors: number;
  paidOrders: number;
  revenue: number;
  estimatedProfit: number;
}): ProfitPerVisitor | null {
  const { visitors, paidOrders, revenue, estimatedProfit } = input;
  if (!Number.isFinite(visitors) || visitors <= 0) return null;
  if (!Number.isFinite(paidOrders) || paidOrders <= 0) return null;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    visitors: Math.floor(visitors),
    revenuePerVisitor: r2(revenue / visitors),
    estimatedProfitPerVisitor: r2(estimatedProfit / visitors),
    conversionPct: r2((paidOrders / visitors) * 100),
  };
}

/** Count survey answers into labelled buckets for the admin. */
export function surveyCounts(
  rows: Array<{ source: string | null; boughtFor: string | null }>
): { answered: number; bySource: Array<{ label: string; count: number }>; byFor: Array<{ label: string; count: number }> } {
  const bucket = (labels: readonly string[], pick: (r: { source: string | null; boughtFor: string | null }) => string | null) =>
    labels
      .map((label) => ({ label, count: rows.filter((r) => pick(r) === label).length }))
      .filter((b) => b.count > 0)
      .sort((a, b) => b.count - a.count);
  return {
    answered: rows.filter((r) => r.source || r.boughtFor).length,
    bySource: bucket(SURVEY_SOURCES, (r) => r.source),
    byFor: bucket(SURVEY_FOR, (r) => r.boughtFor),
  };
}
