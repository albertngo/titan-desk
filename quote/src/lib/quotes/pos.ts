import "server-only";
import { getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { getContact, ghlConfigured } from "@/lib/ghl/client";
import { posConfigured, posRequest } from "@/lib/make/client";
import { buildCustomer, createdId, createdRow, customerCode, firstRow, hikeBody, hikeMatch, hikeQuery, hikeSearches, lightspeedBody, lightspeedQueries, logWords, parseState, serializeState, todo, type PosCustomer, type PosSystem } from "@/lib/pos/plan";
import { settings } from "@/lib/settings/settings";
import { str } from "./values";

/**
 * POS customers (Albert, 2026-11-23; vault 05_decisions/2026-11-23-quote-pos-customers). Called when a quote is
 * created (src/lib/quotes/start.ts and src/lib/quotes/booking.ts, `created`) and when one is accepted
 * (src/lib/accept/record.ts): Lightspeed, then Hike, for every quote (Albert, 2026-12-07; vault
 * 05_decisions/2026-12-07-lightspeed-customer-on-every-quote and 2026-12-07-hike-every-quote-with-ls-code). A Hike
 * customer it creates carries the Lightspeed customer code, so Hike waits while Lightspeed is on and not done yet.
 * Writes only the quote's POS Customers cell and Notes. Never throws: a failure is noted on the quote and the next
 * trigger tries again for the system that failed.
 */
export async function syncPosCustomers(quoteId: string, opts: { created?: boolean } = {}): Promise<void> {
  try {
    if (!posConfigured()) return;
    const s = await settings();
    const on: Record<PosSystem, boolean> = { lightspeed: s.lightspeedCustomers, hike: s.hikeCustomers };
    const q = await getRecord(T.quotes, quoteId);
    const f = q.fields;
    const contactId = str(f[QUOTE.ghlContactId]);
    // A quote started before its GHL contact exists still has the name, email and phone typed on it.
    if (!contactId && !opts.created) return;
    const state = parseState(f[QUOTE.posCustomers]);
    const systems = todo(state, on);
    if (!systems.length) return;
    const contact = contactId && ghlConfigured() ? await getContact(contactId).catch(() => null) : null;
    const customer = buildCustomer({
      firstName: contact?.firstName ?? str(f[QUOTE.firstName]),
      lastName: contact?.lastName ?? str(f[QUOTE.lastName]),
      email: contact?.email ?? str(f[QUOTE.email]),
      phone: contact?.phone ?? str(f[QUOTE.phone]),
      address: contact?.address ?? str(f[QUOTE.siteAddress]),
      city: contact?.city ?? str(f[QUOTE.siteCity]),
      postalCode: contact?.postalCode ?? null,
      contactId,
      quoteNumber: str(f[QUOTE.quoteNumber]),
    });
    const results: Parameters<typeof logWords>[0] = [];
    if (!customer) {
      for (const system of systems) results.push({ system, ok: false, message: "no name, or no email or phone" });
    } else {
      // One at a time: Lightspeed first, then Hike. A Lightspeed failure holds Hike back (it needs the code); nothing else does.
      for (const system of systems) {
        if (system === "hike" && on.lightspeed && !state.lightspeed) {
          results.push({ system, ok: false, message: "waiting for the Lightspeed customer code" });
          continue;
        }
        try {
          const r = await findOrCreate(system, customer, state.lightspeed?.code ?? null);
          state[system] = { id: r.id, how: r.how, at: new Date().toISOString(), ...(r.code ? { code: r.code } : {}) };
          results.push({ system, ok: true, how: r.how });
        } catch (e) {
          results.push({ system, ok: false, message: e instanceof Error ? e.message.slice(0, 120) : "error" });
        }
      }
    }
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    const notes = str(f[QUOTE.notes]);
    await updateRecord(T.quotes, quoteId, {
      [QUOTE.posCustomers]: serializeState(state),
      [QUOTE.notes]: [notes, `${today}: ${logWords(results)}.`].filter(Boolean).join("\n"),
    });
  } catch (e) {
    console.error("syncPosCustomers", e);
  }
}

/** A Hike search is read 100 at a time; past this many pages for one name, nothing is created. */
const HIKE_PAGE = 100;
const HIKE_MAX_PAGES = 5;

type Found = { id: string; how: "created" | "linked"; code?: string | null };

async function findOrCreate(system: PosSystem, c: PosCustomer, lsCode: string | null): Promise<Found> {
  if (system === "lightspeed") {
    for (const query of lightspeedQueries(c)) {
      const data = (await posRequest("ls_search", { query })) as { data?: unknown } | null;
      const hit = firstRow(data?.data, c);
      if (hit) return { id: String(hit.id), how: "linked", code: customerCode(hit) };
    }
    const row = createdRow(await posRequest("ls_create", { body: lightspeedBody(c) }));
    if (!row) throw new Error("Lightspeed didn't return the new customer's id");
    return { id: String(row.id), how: "created", code: customerCode(row) };
  }
  // Hike: search, then compare (Albert, 2026-12-07). Its Filter matches name, email and code, never phone, so the name
  // search's rows are checked by phone here. Pages are counted here, not taken from Hike's `next`.
  for (const search of hikeSearches(c, lsCode)) {
    let skip = 0;
    for (let page = 0; ; page++) {
      if (page >= HIKE_MAX_PAGES) throw new Error(`Hike had too many customers named like this to check, so nothing was created`);
      const data = (await posRequest("hike_page", { query: hikeQuery(search.term, skip, HIKE_PAGE) })) as { items?: unknown[] } | null;
      const items = Array.isArray(data?.items) ? data.items : [];
      const hit = hikeMatch(items, c, search);
      if (hit) return { id: hit, how: "linked" };
      if (items.length < HIKE_PAGE) break;
      skip += HIKE_PAGE;
    }
  }
  const id = createdId(await posRequest("hike_create", { body: hikeBody(c, lsCode) }));
  if (!id) throw new Error("Hike didn't return the new customer's id");
  return { id, how: "created" };
}
