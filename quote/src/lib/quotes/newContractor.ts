import "server-only";
import { createContractorRow, listByIds, listRecords } from "@/lib/airtable/client";
import { RATE, RATE_TABLE } from "@/lib/airtable/fields";
import { applyCopies, copiesNeeded, copyFields, copyNote, existingCopy, newNames, pairKey } from "@/lib/catalog/contractorCopy";
import type { EditorQuote } from "@/lib/editor/model";
import { ensurePayee } from "@/lib/notion/team";

/**
 * A new contractor picked on a quote, made when the quote is saved (Albert, 2026-11-28: "once it saves it creates the
 * Titan Team Row and Selects in Airtable with the copied rates from the line item"; vault
 * `05_decisions/2026-11-28-new-contractor-from-the-quote`). Called only from src/lib/quotes/save.ts, after its quoter
 * check and before anything is written:
 *
 * 1. each person gets their Notion Titan Team row (the one already there by that Name, else a new one);
 * 2. each Rate Card row their lines were on is copied for them (`createContractorRow()`: switched on, Needs Review,
 *    Copied From the source, the Contractor choice added by typecast), unless the Rate Card already has that work for
 *    them; while Needs Review, an Airtable automation keeps the copy's rates on the source's;
 * 3. the lines are pointed at their person's rows, and saved as usual.
 *
 * Safe to repeat: a second save finds the Titan Team row and the copies it made the first time.
 */

export type NewContractors = { ok: true; quote: EditorQuote; made: string[] } | { ok: false; message: string };

const why = (e: unknown) => (e instanceof Error ? e.message.slice(0, 140) : "error");
const label = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");

export async function makeNewContractors(q: EditorQuote, ctx: { quoteLabel: string; by: string; on: string }): Promise<NewContractors> {
  const needs = copiesNeeded(q);
  if (needs.length === 0) return { ok: true, quote: q, made: [] };
  try {
    for (const { name, roles } of newNames(needs)) {
      const p = await ensurePayee(name, roles);
      if (!p.ok) return { ok: false, message: `Nothing was saved: ${p.message}` };
    }
    const sources = new Map((await listByIds(RATE_TABLE, [...new Set(needs.map((n) => n.sourceId))])).map((r) => [r.id, r]));
    const card = await listRecords(RATE_TABLE, { fields: [RATE.laborType, RATE.spec, RATE.contractor] });
    const rows = new Map<string, string>();
    const made: string[] = [];
    for (const n of needs) {
      const source = sources.get(n.sourceId);
      if (!source) return { ok: false, message: `Nothing was saved: a Rate Card row ${n.name}'s line was on isn't there any more. Pick the work again, then ${n.name}.` };
      let id = existingCopy(card, source, n.name);
      if (!id) {
        const key = label(source.fields[RATE.rateKey]) || `${label(source.fields[RATE.laborType])} | ${label(source.fields[RATE.spec])}`;
        const row = await createContractorRow(copyFields(source, n.name, copyNote(key, n.name, ctx.quoteLabel, ctx.by, ctx.on)));
        id = row.id;
        card.push({ id, fields: { [RATE.laborType]: source.fields[RATE.laborType], [RATE.spec]: source.fields[RATE.spec], [RATE.contractor]: n.name }, createdTime: "" });
        made.push(n.name);
      }
      rows.set(pairKey(n.sourceId, n.name), id);
    }
    return { ok: true, quote: applyCopies(q, rows), made: [...new Set(made)] };
  } catch (e) {
    return { ok: false, message: `Nothing was saved: the new contractor couldn't be added (${why(e)}). Try again.` };
  }
}
