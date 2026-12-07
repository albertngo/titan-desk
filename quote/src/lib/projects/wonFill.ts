import { isPriced, sectionOf } from "@/lib/calc";
import { ANY_CONTRACTOR, findPayee, nameKey, type Payee } from "@/lib/payout/team";
import { PROJECT } from "@/lib/projectWeek/rows";
import { optionScope } from "@/lib/quotes/scope";
import type { QuoteOption } from "@/lib/quotes/types";

/**
 * A won job's Notion project filled from its quote (Albert, 2026-12-06; vault
 * `05_decisions/2026-12-06-quote-app-fills-won-notion-project`): "I think its better to have the app provide the
 * information since more of it is controlled from the app". Make 3710214 still makes the Titan Projects row; the app then
 * fills what the quote knows, "only if empty": Contractor (every installer on the quote, as many as it has), Assign
 * Disposal and Assign Delivery (one person each, as Notion allows; "the
 * ones to use"), Project Type, Street Address, City, Quote Link and CompanyCam Link.
 *
 * A change order that swaps a contractor (Albert, same day: "yes update notion too"; vault
 * `05_decisions/2026-12-06-change-order-contractor-swap-updates-notion`) replaces Contractor, Assign Disposal or Assign
 * Delivery, but only where Notion still holds the quote's previous people (or no one): someone set by hand stays.
 *
 * Pure. The read and the write are in src/lib/notion/projectFill.ts.
 */

/** Who the quote has on each kind of work, as Titan Team names. */
export type Assigned = { install: string[]; disposal: string[]; delivery: string[] };

/** What the quote can put on the project. */
export type FillFacts = {
  assigned: Assigned;
  projectType: "Flooring" | "Stairs" | "Both" | null;
  street: string | null;
  city: string | null;
  quoteLink: string | null;
  camUrl: string | null;
};

/** The project's fields as Notion has them now (relation ids dashed, lower case). */
export type ProjectNow = {
  contractorIds: string[];
  disposalIds: string[];
  deliveryIds: string[];
  projectType: string | null;
  street: string | null;
  city: string | null;
  quoteLink: string | null;
  camUrl: string | null;
};

/** The labour sections an installer does; Disposal and Delivery go to their own fields. */
const INSTALL_SECTIONS: ReadonlySet<string> = new Set(["Install", "Moulding", "Stairs", "Removal", "Prep"]);

type Line = Pick<QuoteOption["lines"][number], "lineType" | "section" | "include" | "labourType" | "contractor">;

const kindOf = (l: Line): keyof Assigned | null => {
  const t = (l.labourType ?? "").trim().toLowerCase();
  const s = sectionOf(l);
  if (t === "disposal" || s === "Disposal") return "disposal";
  if (t === "delivery" || s === "Delivery") return "delivery";
  return INSTALL_SECTIONS.has(s) ? "install" : null;
};

/** Each kind of work's people on the included lines, in the order they first come, once each. "All" is no one. */
export function assignedFrom(options: { lines: Line[] }[]): Assigned {
  const out: Assigned = { install: [], disposal: [], delivery: [] };
  for (const o of options)
    for (const l of o.lines) {
      if (!l.include || !isPriced(l)) continue;
      const who = (l.contractor ?? "").trim().replace(/\s+/g, " ");
      if (!who || nameKey(who) === nameKey(ANY_CONTRACTOR)) continue;
      const kind = kindOf(l);
      if (kind && !out[kind].some((n) => nameKey(n) === nameKey(who))) out[kind].push(who);
    }
  return out;
}

/** Flooring, Stairs or Both, from the options' scopes; null with no options. */
export function projectTypeOf(options: Parameters<typeof optionScope>[0][]): FillFacts["projectType"] {
  const scopes = new Set(options.map((o) => optionScope(o)));
  if (scopes.size === 0) return null;
  return scopes.size > 1 ? "Both" : [...scopes][0];
}

const CAM = /^https:\/\/app\.companycam\.com\/projects\/\d+/;
const blank = (s: string | null | undefined) => !(s ?? "").trim();
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Names to Titan Team row ids; null when any name isn't exactly one Titan Team person. */
function idsFor(names: string[], team: Payee[], notes: string[], field: string): string[] | null {
  const ids: string[] = [];
  for (const name of names) {
    const m = findPayee(team, { contractor: name });
    if (!m.ok) {
      notes.push(`${field}: "${name}" ${m.reason === "many" ? "matches more than one Titan Team person" : "isn't a Titan Team name"}, so it was left for you to set.`);
      return null;
    }
    if (!ids.includes(m.payee.id)) ids.push(m.payee.id);
  }
  return ids;
}

const RELATIONS = [
  { key: "install", field: PROJECT.contractors, now: "contractorIds", one: false },
  { key: "disposal", field: PROJECT.disposal, now: "disposalIds", one: true },
  { key: "delivery", field: PROJECT.delivery, now: "deliveryIds", one: true },
] as const;

/**
 * The Notion properties to write. Every field only when it is empty in Notion; with `previous` (a change order's
 * contract before it), a relation also when Notion still holds exactly the previous people and the change moved them.
 * Assign Disposal and Assign Delivery take one person: the first on the quote, and a note when there are more.
 */
export function fillPlan(now: ProjectNow, facts: FillFacts, team: Payee[], previous?: Assigned): { properties: Record<string, object>; notes: string[] } {
  const properties: Record<string, object> = {};
  const notes: string[] = [];
  for (const r of RELATIONS) {
    let names = facts.assigned[r.key];
    if (r.one && names.length > 1) {
      notes.push(`${r.field}: the quote has ${names.join(" and ")}; Notion takes one, so ${names[0]} was used.`);
      names = names.slice(0, 1);
    }
    const current = now[r.now];
    if (current.length === 0) {
      if (!names.length) continue;
      const ids = idsFor(names, team, notes, r.field);
      if (ids?.length) properties[r.field] = { relation: ids.map((id) => ({ id })) };
      continue;
    }
    if (!previous) continue;
    const before = idsFor(r.one ? previous[r.key].slice(0, 1) : previous[r.key], team, [], r.field);
    const after = idsFor(names, team, notes, r.field);
    if (!before || !after || sameSet(before, after) || !sameSet(current, before)) continue;
    properties[r.field] = { relation: after.map((id) => ({ id })) };
  }
  if (blank(now.projectType) && facts.projectType) properties[PROJECT.type] = { select: { name: facts.projectType } };
  const text = (s: string) => ({ rich_text: [{ type: "text", text: { content: s.slice(0, 2000) } }] });
  if (blank(now.street) && !blank(facts.street)) properties[PROJECT.street] = text(facts.street!.trim());
  if (blank(now.city) && !blank(facts.city)) properties[PROJECT.city] = text(facts.city!.trim());
  if (blank(now.quoteLink) && facts.quoteLink) properties[PROJECT.quoteLink] = { url: facts.quoteLink };
  if (blank(now.camUrl) && facts.camUrl && CAM.test(facts.camUrl)) properties[PROJECT.camUrl] = { url: facts.camUrl };
  return { properties, notes };
}
