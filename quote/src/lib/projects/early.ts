import { PROJECT } from "@/lib/projectWeek/rows";

/**
 * Create Notion project before the quote is accepted (Albert, 2026-12-30; vault
 * `05_decisions/2026-12-30-quote-create-notion-project-before-acceptance`): "This will allow to create the project and
 * link the PP without accepting the project. The project can be marked as such. When it does get accepted as normal, the
 * app knows that the project already has the Ccam or Notion if they do exist."
 *
 * How the quote knows: Quotes → Notion Project URL is set and Quotes → Project Number is still blank. A PP number on the
 * quote means won everywhere in the app (Won list, payments, follow-ups, address), so an early one is never written there:
 * it is read from the Notion page and only shown. On acceptance the quote takes it from that page.
 *
 * The mark in Notion is Titan Projects → Quote Acceptance: "Not accepted yet", then "Accepted". Blank on every project
 * made the normal way. Pure; the reads and writes are in src/lib/notion/projectCreate.ts.
 */

export const ACCEPTANCE = { field: "Quote Acceptance", waiting: "Not accepted yet", accepted: "Accepted" } as const;
/** Titan Projects fields only a new project gets. */
const NEW = { title: "Description", opportunityId: "Opportunity ID", contactLink: "Contact Link", created: "Date Created", value: "Value Approx", source: "Source", sales: "Sales Person" } as const;

/** Titan Projects → Sales Person's names. A name outside it is left blank, so the list never grows by itself. */
const SALES_PEOPLE = ["Albert Ngo", "Pourya Lalee", "David Ngo", "Harsharn Kaur", "Front Desk at Titan Flooring Inc.", "Amir Zare", "Front Desk Inc."];

export type NewProject = {
  customer: string;
  street: string | null;
  city: string | null;
  phone: string | null;
  opportunityId: string;
  contactUrl: string;
  quoteLink: string | null;
  camUrl: string | null;
  /** YYYY-MM-DD, Toronto. */
  today: string;
  value: number | null;
  source: string | null;
  salesPerson: string | null;
};

const text = (s: string) => [{ type: "text", text: { content: s.slice(0, 2000) } }];

/** The new Titan Projects row: what Make 3710214 puts on one it makes, plus the mark. Blanks are left out. */
export function newProjectProperties(p: NewProject): Record<string, object> {
  const out: Record<string, object> = {
    [NEW.title]: { title: text([p.customer, p.city].filter(Boolean).join(" | ")) },
    [PROJECT.customer]: { rich_text: text(p.customer) },
    [NEW.opportunityId]: { rich_text: text(p.opportunityId) },
    [NEW.contactLink]: { url: p.contactUrl },
    [NEW.created]: { date: { start: p.today } },
    [ACCEPTANCE.field]: { select: { name: ACCEPTANCE.waiting } },
  };
  if (p.street) out[PROJECT.street] = { rich_text: text(p.street) };
  if (p.city) out[PROJECT.city] = { rich_text: text(p.city) };
  if (p.phone) out[PROJECT.phone] = { phone_number: p.phone };
  if (p.quoteLink) out[PROJECT.quoteLink] = { url: p.quoteLink };
  if (p.camUrl) out[PROJECT.camUrl] = { url: p.camUrl };
  if (p.value !== null) out[NEW.value] = { number: p.value };
  if (p.source) out[NEW.source] = { rich_text: text(p.source) };
  const sales = SALES_PEOPLE.find((n) => n.toLowerCase() === p.salesPerson?.trim().toLowerCase());
  if (sales) out[NEW.sales] = { select: { name: sales } };
  return out;
}

/** What acceptance changes on a project made early: the mark, the accepted total with HST, and the accepted version's link. */
export function acceptedProperties(a: { total: number | null; quoteLink: string | null }): Record<string, object> {
  return {
    [ACCEPTANCE.field]: { select: { name: ACCEPTANCE.accepted } },
    ...(a.total !== null ? { [NEW.value]: { number: a.total } } : {}),
    ...(a.quoteLink ? { [PROJECT.quoteLink]: { url: a.quoteLink } } : {}),
  };
}

/** "PP-555" from Titan Projects' ID column; null when the page has none. */
export function ppOf(properties: Record<string, Record<string, unknown>> | undefined): string | null {
  const n = (properties?.ID?.unique_id as { number?: unknown } | null | undefined)?.number;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? `PP-${n}` : null;
}

/** Whether the quote page offers Create Notion project: on a GHL contact, with no project and nothing accepted. */
export function canMakeProject(q: { ghlContactId: string | null; notionProjectUrl: string | null; projectNumber: string | null; accepted: boolean }): boolean {
  return Boolean(q.ghlContactId) && !q.notionProjectUrl?.trim() && !q.projectNumber?.trim() && !q.accepted;
}
