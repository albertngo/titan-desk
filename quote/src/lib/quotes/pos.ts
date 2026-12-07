import "server-only";
import { getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { getContact, ghlConfigured } from "@/lib/ghl/client";
import { posConfigured, posRequest } from "@/lib/make/client";
import { buildCustomer, createdId, createdRow, customerCode, firstMatch, firstRow, hikeBody, lightspeedBody, lightspeedQueries, logWords, parseState, serializeState, todo, type PosCustomer, type PosSystem } from "@/lib/pos/plan";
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

/** Hike's list is read 100 at a time; past this many pages something is wrong, and nothing is created. */
const HIKE_PAGE = 100;
const HIKE_MAX_PAGES = 80;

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
  // Hike has no search: read every customer (Albert, 2026-11-23, "Scan all customers").
  // Page by Hike's own `next` link ("?page_size=100&Skip_count=…"), so its paging rule is Hike's, not a guess.
  let complete = false;
  let query = `page_size=${HIKE_PAGE}&skip_count=0`;
  for (let page = 0; page < HIKE_MAX_PAGES; page++) {
    const data = (await posRequest("hike_page", { query })) as { items?: unknown[]; next?: unknown } | null;
    const items = Array.isArray(data?.items) ? data.items : [];
    const hit = firstMatch(items, c);
    if (hit) return { id: hit, how: "linked" };
    const next = typeof data?.next === "string" ? data.next.replace(/^\?/, "") : "";
    if (!items.length || !next || !/^[A-Za-z_]+=\d+(&[A-Za-z_]+=\d+)*$/.test(next) || next === query) {
      complete = true;
      break;
    }
    query = next;
  }
  if (!complete) throw new Error("Hike's customer list was too long to check, so nothing was created");
  const id = createdId(await posRequest("hike_create", { body: hikeBody(c, lsCode) }));
  if (!id) throw new Error("Hike didn't return the new customer's id");
  return { id, how: "created" };
}
