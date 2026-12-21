import "server-only";
import type { FinalFigures } from "@/lib/projects/finalNumbers";
import { DS, normalId, NotionPayoutError, payoutNotionOn, queryAll } from "./payoutApi";

/**
 * A job's Notion Project Financials row, read only (Albert, 2026-12-07; vault
 * 05_decisions/2026-12-07-quote-final-numbers-everyone-live): one query by the job's Titan Projects page. Only the
 * fields named in `F` are read; nothing about commission ever is (05_decisions/2026-12-07-quote-final-numbers-no-commission).
 * Imported only by src/lib/quotes/changesLoad.ts.
 */
const F = {
  project: "Project",
  revenue: "Revenue",
  labour: "Total Labor Cost",
  flooringMaterial: "Total Flooring Material Cost",
  otherCosts: "Total Other Costs",
  nfmProfit: "NFM Profit",
  nfmGuessed: "NFM Guessed Lines",
  profit: "Total Project Profit (With NFM Profits)",
  creditLost: "Credit Lost",
  unloggedReturns: "Unlogged Returns",
  costsComplete: "Costs Complete",
  endDate: "End Date",
  costs: "Costs",
} as const;

type Prop = Record<string, unknown> | undefined;

/** A number from a number, formula or rollup property. */
function numberOf(p: Prop): number | null {
  if (!p) return null;
  if (typeof p.number === "number") return p.number;
  const inner = (p.formula ?? p.rollup) as Record<string, unknown> | undefined;
  if (inner && typeof inner.number === "number") return inner.number;
  return null;
}

/** The latest date from a date, formula or rollup property (a rollup of dates comes back as an array or a date). */
function dateOf(p: Prop): string | null {
  if (!p) return null;
  const pick = (d: unknown) => (d && typeof d === "object" && typeof (d as { start?: unknown }).start === "string" ? ((d as { start: string }).start).slice(0, 10) : null);
  const direct = pick(p.date);
  if (direct) return direct;
  const r = p.rollup as Record<string, unknown> | undefined;
  if (r) {
    const one = pick(r.date);
    if (one) return one;
    if (Array.isArray(r.array)) return r.array.map((x) => pick((x as { date?: unknown }).date)).filter((x): x is string => !!x).sort().at(-1) ?? null;
  }
  const f = p.formula as Record<string, unknown> | undefined;
  return f ? pick(f.date) : null;
}

/**
 * The Project Costs lines the row counts in its profit (2026-12-21). Notion sends at most 25 of a relation with the row;
 * past that the list isn't whole, so null: better to say nothing than to call a counted line missing.
 */
function countedOf(p: Prop): string[] | null {
  if (!p || p.has_more === true || !Array.isArray(p.relation)) return null;
  return (p.relation as { id?: string }[]).flatMap((r) => normalId(r.id) ?? []);
}

export type FinancialsRow = FinalFigures & { endDate: string | null };

/** The job's row; null when it has none, or Notion can't be read. Two rows for one job: the first, as Notion orders them. */
export async function financialsFor(projectUrl: string | null): Promise<FinancialsRow | null> {
  const projectId = normalId(projectUrl);
  if (!projectId || !payoutNotionOn()) return null;
  const rows = await queryAll(DS.projectFinancials, { property: F.project, relation: { contains: projectId } }, 2);
  const p = rows[0]?.properties;
  if (!p) return null;
  return {
    revenue: numberOf(p[F.revenue]),
    labour: numberOf(p[F.labour]),
    flooringMaterial: numberOf(p[F.flooringMaterial]),
    otherCosts: numberOf(p[F.otherCosts]),
    nfmProfit: numberOf(p[F.nfmProfit]),
    nfmGuessed: numberOf(p[F.nfmGuessed]),
    profit: numberOf(p[F.profit]),
    creditLost: numberOf(p[F.creditLost]),
    unloggedReturns: numberOf(p[F.unloggedReturns]),
    costsComplete: p[F.costsComplete]?.checkbox === true,
    endDate: dateOf(p[F.endDate]),
    counted: countedOf(p[F.costs]),
  };
}

/** Notion's answer when Project Financials isn't shared with the integration (404, or 403). */
export const notShared = (e: unknown) => e instanceof NotionPayoutError && (e.status === 404 || e.status === 403);
