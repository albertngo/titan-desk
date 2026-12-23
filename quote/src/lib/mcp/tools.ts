import "server-only";
import { getRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { TIMINGS } from "@/lib/link/lead";
import { BUILDINGS } from "@/lib/quick/plan";
import { getQuickForm, getRateCard, searchProducts } from "@/lib/quotes/load";
import { findCustomers, startQuote } from "@/lib/quotes/start";
import { makeChange, saveAsNewVersion, saveVersion, setDraftBasis } from "@/lib/quotes/save";
import { saveBuilding, saveDescription } from "@/lib/quotes/describe";
import { savePayouts, saveInstructions } from "@/lib/quotes/payouts";
import { setCustomerNote } from "@/lib/quotes/followup";
import { buildCatalogue, searchCatalogue } from "@/lib/editor/model";
import { SECTIONS } from "@/lib/calc";
import { applyEdits, EDIT_OPS } from "./edits";
import { guardedTools } from "./guarded";
import { editorState, optionSums } from "./state";
import { appLink, findQuotes, getQuoteAll, listQuotes, seenHash } from "./read";
import { McpServer, ToolError, type Args, type Tool } from "./server";
import { playbookFor, staffListOn, staffLookup, teamMemberFor } from "@/lib/notion/staffPlaybook";
import { logStaffChange } from "@/lib/ledger/client";
import { shownDate } from "@/lib/staff/backup";
import { playbookAnswer } from "@/lib/staff/playbook";

/**
 * The Quotes connector's tools (Albert, 2026-12-12; vault `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`).
 * Every write goes through the same lib function the app's own button calls, so the app's checks, refusals and Edit Log
 * apply as they are; the connector only adds "(via Claude)" to the log. No tool deletes anything.
 */

const s = (v: unknown, max = 500): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const n = (v: unknown, dflt: number, lo: number, hi: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : dflt);
const bool = (v: unknown) => v === true;
const REC = /^rec[A-Za-z0-9]{14}$/;
function rec(v: unknown, what: string): string {
  const id = s(v, 40);
  if (!REC.test(id)) throw new ToolError(`${what} must be an Airtable record id (rec…). Get it from get_quote or find_quotes.`);
  return id;
}
const str = (description: string) => ({ type: "string", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });

/** A compare-and-swap value: the field as Airtable has it now, refused if Claude's last read saw something else. */
async function seenNow(quoteRecordId: string, field: string, hash: unknown): Promise<string> {
  const raw = (await getRecord(T.quotes, quoteRecordId)).fields[field];
  if (typeof hash === "string" && hash && seenHash(raw) !== hash) throw new ToolError("Someone changed this on the quote since you read it. Read it again with get_quote, then make the change on what is there now.");
  return typeof raw === "string" ? raw : "";
}

function result<T extends { ok: boolean }>(r: T): T {
  if (!r.ok) throw new ToolError(JSON.stringify(r));
  return r;
}

const read: Tool[] = [
  {
    name: "staff_playbook",
    kind: "read",
    description: "Albert's rules for the Titan staff member you are working for: who they are (name, Titan Team role, phone, Lightspeed account), their role, what they may do, what to draft and never send, their routines and how often they run, and whether they are paused. Call it before anything else and at the start of every routine. It overrides your memory; don't save its rules to memory.",
    inputSchema: obj({}),
    run: async (_a, who) => {
      const s = await staffLookup(who.email);
      if (s.kind !== "listed") return playbookAnswer(s, null, null, { shown: shownDate });
      try {
        const [page, you] = await Promise.all([playbookFor(s.entry.role), teamMemberFor(s.entry.teamId)]);
        return playbookAnswer(s, page?.text ?? null, you, { pageAt: page?.backupAt ?? null, shown: shownDate });
      } catch (e) {
        return playbookAnswer({ kind: "unreadable", message: e instanceof Error ? e.message : "error" }, null);
      }
    },
  },
  {
    name: "find_quotes",
    kind: "read",
    description: "Search quotes by customer name, phone, email, site address, description, Q-number or PP-number. Newest first. Deleted quotes are left out unless include_deleted is true; then they are marked.",
    inputSchema: obj({ query: str("Name, phone, email, address, Q-1234 or PP-123."), limit: { type: "integer", minimum: 1, maximum: 50 }, include_deleted: { type: "boolean" } }, ["query"]),
    run: async (a) => findQuotes(s(a.query, 120), n(a.limit, 15, 1, 50), bool(a.include_deleted)),
  },
  {
    name: "get_quote",
    kind: "read",
    description:
      "Everything about one quote: customer, site, GHL and Notion links, every version (status, sent, opened, acceptance, the contract, the customer link, Edit Log), each option's price, cost, profit and margin, the lines, payout cards, installer instructions and follow-up. lines_for: 'latest' (default), 'all', or a version label. Cost, profit, margin and payouts are internal and never go to a customer.",
    inputSchema: obj({ quote: str("Q-1234, PP-123, or a quote or version record id."), lines_for: str("latest, all, or a version label such as Q-1234 v2."), include_deleted: { type: "boolean" } }, ["quote"]),
    run: async (a, who) => getQuoteAll(s(a.quote, 60), who, s(a.lines_for, 40) || "latest", bool(a.include_deleted)),
  },
  {
    name: "list_quotes",
    kind: "read",
    description: "Quote versions by status: draft, sent, accepted, won, lost, expired or superseded. Sent and the rest are limited to the last `days` (default 30); drafts are all of them, newest edit first.",
    inputSchema: obj({ status: str("draft, sent, accepted, won, lost, expired or superseded."), days: { type: "integer", minimum: 1, maximum: 730 }, limit: { type: "integer", minimum: 1, maximum: 100 }, include_deleted: { type: "boolean" } }, ["status"]),
    run: async (a) => listQuotes(s(a.status, 20), n(a.days, 30, 1, 730), n(a.limit, 30, 1, 100), bool(a.include_deleted)),
  },
  {
    name: "get_editor_quote",
    kind: "read",
    description:
      "One version as the editor holds it: options with their ids, lines with ids, quantities, prices and costs, plus `base`, the fingerprint edit_quote and send_quote must quote back. Read it before editing or sending.",
    inputSchema: obj({ version_id: str("The version's record id (versions[].record_id in get_quote).") }, ["version_id"]),
    run: async (a) => {
      const { q, editor, base } = await editorState(rec(a.version_id, "version_id"));
      return { version_id: q.id, status: q.status, basis: q.basis, change_no: q.changeNo ?? null, editable: q.status === "Draft", app_link: appLink(q.id), base, totals: optionSums(editor), quote: editor };
    },
  },
  {
    name: "search_rate_card",
    kind: "read",
    description: "Search the Rate Card and Stair Items for work to add: returns each entry's key (for edit_quote add_rate_line), its contractors with rate and cost, unit and minimum charge.",
    inputSchema: obj({ query: str("e.g. 'click lock', 'baseboard', 'stair cap'."), section: { type: "string", enum: [...SECTIONS] }, limit: { type: "integer", minimum: 1, maximum: 40 } }, ["query"]),
    run: async (a) => {
      const card = await getRateCard();
      const entries = buildCatalogue(card.rates, card.stairs, card.materials ?? []);
      return searchCatalogue(entries, s(a.query, 80), s(a.section, 20) || "Install", n(a.limit, 15, 1, 40), true);
    },
  },
  {
    name: "search_products",
    kind: "read",
    description: "Search the flooring catalogue (SKU or name) for a Materials line: record id, SKU, name, price, our cost and box size.",
    inputSchema: obj({ query: str("SKU or words from the product name.") }, ["query"]),
    run: async (a) => searchProducts(s(a.query, 80)),
  },
  {
    name: "get_quick_form",
    kind: "read",
    description: "The quick form's common choices (the preliminary's waterfall), with the Rate Card rows and Stair Items each one adds.",
    inputSchema: obj({}),
    run: async () => getQuickForm(),
  },
  {
    name: "search_customers",
    kind: "read",
    description: "Search GHL contacts (name, phone or email) with their open opportunities, to start a quote for someone already in GHL.",
    inputSchema: obj({ query: str("Name, phone or email.") }, ["query"]),
    run: async (a) => findCustomers(s(a.query, 120)),
  },
];

const write: Tool[] = [
  {
    name: "start_quote",
    kind: "write",
    description:
      "Start a quote, the same as New quote in the app: for a GHL contact (contact_id, and opportunity_id to link one; without it a new opportunity is made) or a new customer (new_customer). An opportunity that already has a quote opens that one instead. Then add options with edit_quote.",
    inputSchema: obj(
      {
        contact_id: str("GHL contact id from search_customers."),
        opportunity_id: str("GHL opportunity id, to link it."),
        address_confirmed: { type: "boolean", description: "The contact's address is the site for this quote." },
        new_customer: obj({ firstName: { type: "string" }, lastName: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, address: { type: "string" }, city: { type: "string" } }),
        force_new: { type: "boolean", description: "Only after a duplicate warning, when the person confirmed it is someone else." },
        timing: { type: "string", enum: [...TIMINGS] },
        building: { type: "string", enum: [...BUILDINGS] },
        basis: { type: "string", enum: ["Preliminary", "Measured"] },
        description: str("Staff's short label, e.g. 'Unit 1204, kitchen + hall'."),
      },
      ["timing", "building"],
    ),
    run: async (a) =>
      result(
        await startQuote({
          contactId: a.contact_id ?? null,
          opportunityId: a.opportunity_id ?? null,
          addressConfirmed: a.address_confirmed === true,
          newCustomer: a.new_customer ?? null,
          forceNew: a.force_new === true,
          timing: a.timing,
          building: a.building,
          basis: a.basis,
          description: a.description,
        }),
      ),
  },
  {
    name: "edit_quote",
    kind: "write",
    description:
      "Change a Draft version's options and lines, then save it, through the editor's own rules. Pass `base` from get_editor_quote; a version changed since is refused. Ops, applied in order: " +
      EDIT_OPS +
      " A unit_price on a line overrides the card rate and shows as an override in the app. With as_new_version, a sent version's changes are saved as the next draft instead (basis needed). Answers the new totals and base.",
    inputSchema: obj(
      {
        version_id: str("The version's record id."),
        base: str("The fingerprint from get_editor_quote."),
        ops: { type: "array", items: { type: "object" }, maxItems: 60 },
        as_new_version: { type: "boolean" },
        basis: { type: "string", enum: ["Preliminary", "Measured"] },
      },
      ["version_id", "base", "ops"],
    ),
    run: async (a) => {
      const versionId = rec(a.version_id, "version_id");
      const { q, editor, base } = await editorState(versionId);
      if (!a.as_new_version && s(a.base, 200) !== base) throw new ToolError("This version changed since you read it. Read it again with get_editor_quote and redo the edit on what is there now.");
      const card = await getRateCard();
      const entries = buildCatalogue(card.rates, card.stairs, card.materials ?? []);
      const done = await applyEdits(editor, Array.isArray(a.ops) ? a.ops : [], entries);
      const saved = a.as_new_version ? await saveAsNewVersion(versionId, done.quote, s(a.basis, 20) || q.basis || "Measured") : await saveVersion(versionId, done.quote, base);
      result(saved);
      const target = saved.ok ? saved.versionId : versionId;
      const after = await editorState(target);
      return { saved: true, version_id: target, writes: saved.ok ? saved.writes : 0, notes: done.notes, base: after.base, totals: optionSums(after.editor), app_link: appLink(target) };
    },
  },
  {
    name: "set_basis",
    kind: "write",
    description: "Switch a Draft between Preliminary and Measured before it goes out.",
    inputSchema: obj({ version_id: str("Draft version id."), basis: { type: "string", enum: ["Preliminary", "Measured"] } }, ["version_id", "basis"]),
    run: async (a) => result(await setDraftBasis(rec(a.version_id, "version_id"), s(a.basis, 20))),
  },
  {
    name: "make_change",
    kind: "write",
    description: "Start a change order on an accepted quote: a new numbered version starting from the contract as it stands. Edit it with edit_quote, then send it for the record with send_quote.",
    inputSchema: obj({ version_id: str("The version that is the contract now.") }, ["version_id"]),
    run: async (a) => {
      const r = result(await makeChange(rec(a.version_id, "version_id")));
      return { ...r, app_link: r.ok ? appLink(r.versionId) : null };
    },
  },
  {
    name: "save_description",
    kind: "write",
    description: "Set the quote's staff-only description (the label under the customer on All quotes). `seen` is seen.description from get_quote.",
    inputSchema: obj({ quote_id: str("Quote record id."), description: { type: "string" }, seen: { type: "string" } }, ["quote_id", "description"]),
    run: async (a) => {
      const id = rec(a.quote_id, "quote_id");
      return result(await saveDescription(id, await seenNow(id, QUOTE.description, a.seen), s(a.description, 300)));
    },
  },
  {
    name: "save_building",
    kind: "write",
    description: "Set the quote's Building Type. `seen` is seen.buildingType from get_quote.",
    inputSchema: obj({ quote_id: str("Quote record id."), building: { type: "string", enum: [...BUILDINGS] }, seen: { type: "string" } }, ["quote_id", "building"]),
    run: async (a) => {
      const id = rec(a.quote_id, "quote_id");
      return result(await saveBuilding(id, await seenNow(id, QUOTE.buildingType, a.seen), s(a.building, 40)));
    },
  },
  {
    name: "save_payouts",
    kind: "write",
    description:
      "Save the quote's payout cards (draft: not final; use payout_mark_final for that). `payouts` is the whole set as get_quote shows it (quote.payouts), changed. `seen` is seen.payouts from get_quote.",
    inputSchema: obj({ quote_id: str("Quote record id."), payouts: { type: "object" }, seen: { type: "string" } }, ["quote_id", "payouts", "seen"]),
    run: async (a) => {
      const id = rec(a.quote_id, "quote_id");
      const r = result(await savePayouts(id, await seenNow(id, QUOTE.payouts, a.seen), a.payouts));
      return { ok: true, seen: r.ok ? seenHash(r.saved) : null };
    },
  },
  {
    name: "save_instructions",
    kind: "write",
    description:
      "Save the quote's Special Instructions for installers (quote.installerInstructions in get_quote, changed). review: true also marks them reviewed. `seen` is seen.installerInstructions from get_quote.",
    inputSchema: obj({ quote_id: str("Quote record id."), instructions: { type: "object" }, review: { type: "boolean" }, seen: { type: "string" } }, ["quote_id", "instructions", "seen"]),
    run: async (a) => {
      const id = rec(a.quote_id, "quote_id");
      const r = result(await saveInstructions(id, await seenNow(id, QUOTE.installerInstructions, a.seen), a.instructions, a.review === true));
      return { ok: true, seen: r.ok ? seenHash(r.saved) : null };
    },
  },
  {
    name: "follow_up_note",
    kind: "write",
    description: "Set the quote's note for the follow-up brief (what the customer said, what to do next). Staff only; nothing is sent.",
    inputSchema: obj({ quote_id: str("Quote record id."), note: { type: "string" }, seen: { type: "string" } }, ["quote_id", "note"]),
    run: async (a) => {
      const id = rec(a.quote_id, "quote_id");
      return result(await setCustomerNote(id, await seenNow(id, QUOTE.followUp, a.seen), s(a.note, 2000)));
    },
  },
];

export function allTools(): Tool[] {
  return [...read, ...write, ...guardedTools()];
}

export function quotesServer(key: Buffer): McpServer {
  return new McpServer(allTools(), key, staffListOn() ? { lookup: staffLookup, log: logStaffChange } : null);
}

export type { Args };
