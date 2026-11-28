import { RATE } from "@/lib/airtable/fields";
import type { EditorQuote } from "@/lib/editor/model";
import { nameKey, rolesForWork } from "@/lib/payout/team";

/**
 * A new contractor picked on a quote (Albert, 2026-11-28: "once it saves it creates the Titan Team Row and Selects in
 * Airtable with the copied rates from the line item. If the row is a 'Needs Review' then the rate card shall continue
 * to update he rates from whichever the source of the row is"; vault `05_decisions/2026-11-28-new-contractor-from-the-quote`).
 *
 * Pure. The editor marks a Rate Card line `newContractor` (the person, who has no row for this work yet) and keeps the
 * row it was on as the source. On save, src/lib/quotes/newContractor.ts makes one copy of each source row per person
 * (or reuses one already there), then `applyCopies()` points the lines at their copies.
 */

/** One copy to make or find: a source Rate Card row for a person. */
export type CopyNeed = { sourceId: string; name: string; labourType: string | null };

const pairKey = (sourceId: string, name: string) => `${sourceId}|${nameKey(name)}`;

/** Every (source row, person) the quote's lines need, once each, in the order the lines come. */
export function copiesNeeded(q: Pick<EditorQuote, "options">): CopyNeed[] {
  const seen = new Map<string, CopyNeed>();
  for (const o of q.options)
    for (const l of o.lines)
      if (l.sourceKind === "rate" && l.sourceId && l.newContractor?.trim()) {
        const k = pairKey(l.sourceId, l.newContractor);
        if (!seen.has(k)) seen.set(k, { sourceId: l.sourceId, name: l.newContractor.trim(), labourType: l.labourType });
      }
  return [...seen.values()];
}

/**
 * The people the quote names who have no row yet, once each, with the Titan Team roles their work fits (2026-11-28: a
 * person added on a disposal line is Bin Disposal, on a delivery line Delivery, else Subcontractor), for a new row.
 */
export function newNames(needs: CopyNeed[]): { name: string; roles: string[] }[] {
  const out = new Map<string, { name: string; roles: string[] }>();
  for (const n of needs) {
    const k = nameKey(n.name);
    const role = rolesForWork(n.labourType)[0];
    const had = out.get(k);
    if (!had) out.set(k, { name: n.name, roles: [role] });
    else if (!had.roles.includes(role)) had.roles.push(role);
  }
  return [...out.values()];
}

/** The fields copied from the source row: the work, its unit, rates, costs and material; never its links to quotes. */
const COPIED = [RATE.laborType, RATE.spec, RATE.uom, RATE.rate, RATE.laborCost, RATE.materialCost, RATE.minCharge, RATE.defaultWaste, RATE.defaultMaterial, RATE.wording] as const;

/** A cell as Airtable reads it, as it is written back: a select by its name, a link by its ids. */
function writable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === "object" && "id" in x ? (x as { id: string }).id : x));
  if (v && typeof v === "object" && "name" in v) return (v as { name: string }).name;
  return v;
}

const label = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");

/** A source row and the person, as the new row's fields: switched on, Needs Review, Copied From the source. */
export function copyFields(source: { id: string; fields: Record<string, unknown> }, name: string, note: string): Record<string, unknown> {
  const f = source.fields;
  const out: Record<string, unknown> = {};
  for (const id of COPIED) if (f[id] !== undefined && f[id] !== null && f[id] !== "") out[id] = writable(f[id]);
  return {
    ...out,
    [RATE.rateKey]: `${label(f[RATE.laborType])} | ${label(f[RATE.spec])} | ${name}`,
    [RATE.contractor]: name,
    [RATE.active]: true,
    [RATE.importStatus]: "Needs Review",
    [RATE.copiedFrom]: [source.id],
    [RATE.productNote]: note,
  };
}

/** The note on a copy: where it came from and who it is for. */
export const copyNote = (sourceKey: string, name: string, quoteLabel: string, by: string, on: string) =>
  `Copied by the quote app from "${sourceKey}" for ${name} on ${quoteLabel}, by ${by}, ${on}. Its rates follow that row while this is Needs Review; set Import Status to OK to give ${name} their own.`;

/** A row already on the Rate Card for the same work and person (any status), so a save never makes it twice. */
export function existingCopy(rows: { id: string; fields: Record<string, unknown> }[], source: { fields: Record<string, unknown> }, name: string): string | null {
  const same = (a: unknown, b: unknown) => nameKey(label(a)) === nameKey(label(b));
  const hit = rows.find((r) => same(r.fields[RATE.laborType], source.fields[RATE.laborType]) && same(r.fields[RATE.spec], source.fields[RATE.spec]) && nameKey(label(r.fields[RATE.contractor])) === nameKey(name));
  return hit?.id ?? null;
}

/** The quote with each new-contractor line on its person's row, named for them, and no longer marked new. */
export function applyCopies(q: EditorQuote, rows: Map<string, string>): EditorQuote {
  return {
    ...q,
    options: q.options.map((o) => ({
      ...o,
      lines: o.lines.map((l) => {
        if (l.sourceKind !== "rate" || !l.sourceId || !l.newContractor?.trim()) return l;
        const row = rows.get(pairKey(l.sourceId, l.newContractor));
        if (!row) return l;
        const { newContractor: name, ...rest } = l;
        return { ...rest, sourceId: row, contractor: name.trim() };
      }),
    })),
  };
}

export { pairKey };
