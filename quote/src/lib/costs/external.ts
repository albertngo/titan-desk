import { lineCost, lineTotal, round2, sectionOf, type LineInput } from "@/lib/calc";
import type { Bought, ChangeKind } from "./kinds";

/**
 * Materials bought outside Lightspeed (Albert, 2026-12-02; vault 05_decisions/2026-12-02-quote-change-kind-and-bought-fields:
 * "That rule + toggle"). Pure, no I/O; the Notion writes are `syncExternalLines()` in src/lib/notion/projectCosts.ts.
 *
 * A Materials line is bought outside when its Bought says Outside, or, with Bought blank, when it is a Rate Card material
 * or a typed one (OSB, a special mortar, an underpad we don't stock). A catalogue SKU is from stock: it goes on the pack
 * or the flooring sale in Lightspeed, and its cost reaches Notion from there. An install line's glue is never a
 * Materials line, so it is stock too. Bought Stock keeps a line out whatever it is.
 *
 * Each such line on the contract gets one Project Costs line, Category Materials (External), with Quoted Cost = the
 * line's cost on the quote; the receipt fills Cost. A line is matched again by a key made of its option, its source and
 * its words, so a later change (a new version, new record ids) finds the same Notion line.
 */

export type ExternalSource = LineInput & {
  sourceKind: "rate" | "stair" | "product" | "profile" | "manual";
  sourceId: string | null;
  description: string | null;
  bought?: Bought | null;
  changeKind?: ChangeKind | null;
  clientNote?: string | null;
};

export function boughtOutside(l: ExternalSource): boolean {
  if (sectionOf(l) !== "Materials" || !l.include || !(l.qty && l.qty > 0)) return false;
  // A credit or a negative line takes money off; the line it lowers carries the cost.
  if ((lineTotal(l) ?? 0) < 0) return false;
  if (l.bought === "Outside") return true;
  if (l.bought === "Stock") return false;
  return l.sourceKind === "rate" || l.sourceKind === "manual";
}

/** What the rule says before anyone sets Bought, for the editor's chip. */
export const autoBought = (l: Pick<ExternalSource, "sourceKind">): Bought => (l.sourceKind === "rate" || l.sourceKind === "manual" ? "Outside" : "Stock");

/** The editor's chip cycles: automatic, then Outside, then Stock, then back to automatic. */
export const nextBought = (b: Bought | null | undefined): Bought | undefined => (!b ? "Outside" : b === "Outside" ? "Stock" : undefined);

const words = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The key a line keeps from version to version: its option, its source and its words. */
export const externalKey = (option: string, l: ExternalSource) => `${words(option)}|${l.sourceKind}:${l.sourceId ?? ""}|${words(l.description)}`;

/** A short, stable id for a key (FNV-1a, 8 hex), so the mark in Notes stays short and carries no words. */
export function keyId(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export type WantedExternal = { id: string; name: string; quoted: number; reason: string | null };

/**
 * The External lines a contract wants: one per outside material, the same key added up if it appears twice in an option.
 * `options` are the contract's options as they stand (a change's when one was sent).
 */
export function wantedExternal(options: { name: string; lines: ExternalSource[] }[]): WantedExternal[] {
  const out = new Map<string, WantedExternal>();
  for (const o of options) {
    for (const l of o.lines) {
      if (!boughtOutside(l)) continue;
      const id = keyId(externalKey(o.name, l));
      const cost = lineCost(l) ?? 0;
      const reason = l.changeKind ? `C/O ${l.changeKind.toLowerCase()}: ${(l.clientNote ?? "").trim() || (l.description ?? "").trim()}`.slice(0, 300) : null;
      const was = out.get(id);
      if (was) was.quoted = round2(was.quoted + cost);
      else out.set(id, { id, name: (l.description ?? "Material").trim().slice(0, 150) || "Material", quoted: round2(cost), reason });
    }
  }
  return [...out.values()];
}

export type ExistingExternal = { pageId: string; id: string; quoted: number | null; paid: boolean; otherProject: boolean };

export type ExternalStep =
  | { kind: "create"; want: WantedExternal }
  | { kind: "update"; pageId: string; want: WantedExternal; before: number | null }
  | { kind: "zero"; pageId: string; id: string; before: number | null };

/**
 * What to do in Project Costs: create a line for each new outside material, update Quoted Cost where it moved, and set
 * it to 0 (never delete) where the material left the contract. A paid line, or one pointing at another project, is never
 * touched. Running it twice in a row does nothing the second time.
 */
export function externalPlan(wanted: WantedExternal[], existing: ExistingExternal[]): ExternalStep[] {
  const byId = new Map(existing.map((e) => [e.id, e] as const));
  const steps: ExternalStep[] = [];
  for (const w of wanted) {
    const e = byId.get(w.id);
    if (!e) steps.push({ kind: "create", want: w });
    else if (!e.paid && !e.otherProject && (e.quoted === null || round2(e.quoted) !== w.quoted)) steps.push({ kind: "update", pageId: e.pageId, want: w, before: e.quoted });
  }
  const keep = new Set(wanted.map((w) => w.id));
  for (const e of existing) if (!keep.has(e.id) && !e.paid && !e.otherProject && (e.quoted ?? 0) !== 0) steps.push({ kind: "zero", pageId: e.pageId, id: e.id, before: e.quoted });
  return steps;
}

export const EXTERNAL_MARK = "quote-ext:";
/** The mark in a line's Notes: which quote and which material. */
export const externalMark = (quoteRecordId: string, id: string) => `${EXTERNAL_MARK}${quoteRecordId}/${id}`;
/** The material id back out of a mark, for this quote only. */
export function externalIdOf(notes: string, quoteRecordId: string): string | null {
  const m = notes.match(new RegExp(`${EXTERNAL_MARK}${quoteRecordId}/([0-9a-f]{8})`));
  return m ? m[1] : null;
}
