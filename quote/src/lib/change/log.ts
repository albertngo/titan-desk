import { lineCost, lineTotal, round2, sectionOf, type LineInput } from "@/lib/calc";
import type { ChangeKind } from "@/lib/costs/kinds";

/**
 * The Changes log on a Won or Complete project (Albert, 2026-12-02; vault 05_decisions/2026-12-02-quote-change-order-kinds:
 * changes "kept in their own container... so we know what happened during and after the project"). Pure: what each
 * change did, line by line, in price and in our cost. Loaded by src/lib/quotes/changesLoad.ts; never on a customer copy.
 *
 * A +C/O line carries its Change Kind. A line is this change's when it has a kind and differs from the version the change
 * was made from (new, or its quantity or price moved); a line copied unchanged from an earlier change is not counted again.
 */

export type LogLineInput = LineInput & {
  sourceKind: string;
  sourceId: string | null;
  description: string | null;
  changeKind?: ChangeKind | null;
  clientNote?: string | null;
};
export type LogOption = { name: string; lines: LogLineInput[] };

export type LogItem = { kind: ChangeKind; description: string; reason: string; price: number; cost: number };
export type LogEntry = {
  no: number;
  versionId: string;
  status: string | null;
  /** When it was sent (YYYY-MM-DD), or null for a change not sent yet. */
  sentOn: string | null;
  items: LogItem[];
  /** The +C/O lines' price and cost moved, before HST. */
  price: number;
  cost: number;
  /** What the customer's copy said moved, before HST (every edit, +C/O or not); null when not sent. */
  difference: number | null;
};

const words = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const keyOf = (option: string, l: LogLineInput) => `${words(option)}|${sectionOf(l)}|${l.sourceKind}:${l.sourceId ?? ""}|${words(l.description)}`;
const priceOf = (l: LogLineInput) => (l.include ? (lineTotal(l) ?? 0) : 0);
const costOf = (l: LogLineInput) => (l.include ? (lineCost(l) ?? 0) : 0);

/** What one change did: its +C/O lines measured against the version it was made from. */
export function changeItems(before: LogOption[], after: LogOption[]): LogItem[] {
  const was = new Map<string, LogLineInput>();
  for (const o of before) for (const l of o.lines) was.set(keyOf(o.name, l), l);
  const out: LogItem[] = [];
  for (const o of after) {
    for (const l of o.lines) {
      if (!l.changeKind) continue;
      const prev = was.get(keyOf(o.name, l));
      const price = round2(priceOf(l) - (prev ? priceOf(prev) : 0));
      const cost = round2(costOf(l) - (prev ? costOf(prev) : 0));
      if (prev && price === 0 && cost === 0 && prev.changeKind === l.changeKind) continue;
      out.push({ kind: l.changeKind, description: (l.description ?? "").trim(), reason: (l.clientNote ?? "").trim(), price, cost });
    }
  }
  return out;
}

export const entryTotals = (items: LogItem[]) => ({ price: round2(items.reduce((a, i) => a + i.price, 0)), cost: round2(items.reduce((a, i) => a + i.cost, 0)) });

/** A Project Costs line shown under the changes: one the app made (outside materials, +Cost) or any other in Notion (2026-12-21). */
export type InternalCost = { name: string; category: string | null; why: string | null; cost: number | null; quoted: number | null; on: string | null; made: "outside" | "added" | "other"; /** Who added it in the app (2026-12-06), read from Notes; null when not known. */ by?: string | null; /** The Notion page (2026-12-07). */ id?: string | null };
