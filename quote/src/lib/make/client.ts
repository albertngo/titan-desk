import "server-only";
import type { GhlRequest } from "@/lib/link/ghlRequest";
import type { GhlMessage } from "@/lib/send/plan";
import { viaMark } from "@/lib/mcp/acting";

/**
 * The ONLY file in quote/ that sends anything to Make, and the only reader of
 * QUOTE_MAKE_GHL_HOOK and QUOTE_MAKE_GHL_KEY. It posts one request per new quote to the
 * "Quote app → GHL" scenario, which makes the GHL changes with Make's own GHL connection; the
 * app never holds a GHL write token. Sending a quote (2026-10-15) uses the same scenario's
 * `message` route: one GHL message per request, email or text, whose exact body the app builds
 * in src/lib/send/plan.ts. Since 2026-10-27 the `message` route also carries the open-tracking
 * internal comments (src/lib/quotes/activity.ts), and a `tags` route sets the follow-up tags on send.
 * Since 2026-11-05 a `note` route adds the send's note to the contact's Notes tab.
 *
 * Switched off until both variables are set, and they are set only after the scenario is
 * switched on: a request to a scenario that is off would wait in Make's queue and run later.
 */

export const makeConfigured = () => Boolean(process.env.QUOTE_MAKE_GHL_HOOK && process.env.QUOTE_MAKE_GHL_KEY);

/**
 * Create CompanyCam + folder (Albert, 2026-11-16): Make 3453735's own webhook, the one GHL's "Estimate Scheduled"
 * workflow calls, so the app can start the booked steps for a quote. The only reader of QUOTE_MAKE_BOOKING_HOOK.
 * Unset = the button is off.
 */
export const bookedRunConfigured = () => Boolean(process.env.QUOTE_MAKE_BOOKING_HOOK && process.env.QUOTE_BOOKING_KEY);

/** Start the booked run. Make answers "Accepted" and carries on by itself; the links arrive on the quote when it is done. */
export async function startBookedRun(payload: Record<string, unknown>): Promise<void> {
  const url = process.env.QUOTE_MAKE_BOOKING_HOOK;
  if (!url) throw new MakeError("Create CompanyCam + folder isn't switched on for this deployment.");
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new MakeError(`Make didn't take the request (${res.status}).`);
}

export class MakeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MakeError";
  }
}

const GHL_ID = /^[A-Za-z0-9]{6,40}$/;

async function post(body: Record<string, unknown>): Promise<{ res: Response; text: string; d: Record<string, unknown> }> {
  const url = process.env.QUOTE_MAKE_GHL_HOOK;
  const key = process.env.QUOTE_MAKE_GHL_KEY;
  if (!url || !key) throw new MakeError("The Make step isn't switched on for this deployment.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, ...body }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text().catch(() => "");
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    // "Accepted" (scenario off, or no route matched) or an error page: not a confirmation.
  }
  return { res, text, d: (data ?? {}) as Record<string, unknown> };
}

/** Returns the contact and opportunity GHL ended up with. Throws MakeError if Make didn't confirm both. */
export async function sendToGhl(req: GhlRequest): Promise<{ contactId: string; opportunityId: string }> {
  const { res, text, d } = await post({ ...req });
  const contactId = typeof d.contactId === "string" ? d.contactId : "";
  const opportunityId = typeof d.opportunityId === "string" ? d.opportunityId : "";
  if (!res.ok || d.ok !== true || !GHL_ID.test(contactId) || !GHL_ID.test(opportunityId)) {
    throw new MakeError(`Make didn't confirm the GHL changes (${res.status}: ${text.slice(0, 120)})`);
  }
  return { contactId, opportunityId };
}

/**
 * Send one email or text to a GHL contact through Make. Returns GHL's message id; throws
 * MakeError unless Make confirms GHL accepted it.
 */
export async function sendMessage(sent: GhlMessage): Promise<string> {
  // An internal comment made through the Claude connector says so (2026-12-12); an Email or SMS to the customer never does.
  const message: GhlMessage = sent.type !== "Email" && sent.type !== "SMS" && "message" in sent ? { ...sent, message: sent.message + viaMark() } : sent;
  const { res, text, d } = await post({ mode: "message", contactId: message.contactId, messageBody: JSON.stringify(message) });
  const messageId = typeof d.messageId === "string" ? d.messageId : "";
  if (!res.ok || d.ok !== true || !GHL_ID.test(messageId)) {
    throw new MakeError(`Make didn't confirm the ${message.type === "SMS" ? "text" : message.type === "Email" ? "email" : "comment"} (${res.status}: ${text.slice(0, 120)})`);
  }
  return messageId;
}

/**
 * A note on the contact's Notes tab (Albert, 2026-11-05: the send's comment, "the same in the customer notes"),
 * through the scenario's `note` route, whose filter takes only `{"body":"..."}` on one line. Throws MakeError unless
 * Make confirms it with the new note's id.
 */
export async function addContactNote(contactId: string, rawBody: string): Promise<string> {
  if (!GHL_ID.test(contactId)) throw new MakeError("No GHL contact for the note.");
  // A note made through the Claude connector says so (2026-12-12); customer emails and texts never do.
  const body = rawBody + viaMark();
  const { res, text, d } = await post({ mode: "note", contactId, noteBody: JSON.stringify({ body }) });
  const noteId = typeof d.noteId === "string" ? d.noteId : "";
  if (!res.ok || d.ok !== true || !GHL_ID.test(noteId)) throw new MakeError(`Make didn't confirm the note (${res.status}: ${text.slice(0, 120)})`);
  return noteId;
}

/**
 * The sender on the GHL contact after a send (Albert, 2026-12-07; src/lib/send/owner.ts): the scenario's `assign` route
 * (PUT /contacts/<id> with only `{"assignedTo":"<user id>"}`) or its `follow` route (POST /contacts/<id>/followers with
 * only `{"followers":["<user id>"]}`, which adds and removes nobody). Make's filters refuse any other body. Throws
 * MakeError unless Make confirms it.
 */
export async function setContactOwner(contactId: string, step: { kind: "assign" | "follow"; body: string }): Promise<void> {
  if (!GHL_ID.test(contactId)) throw new MakeError("No GHL contact to assign.");
  const { res, text, d } = await post(step.kind === "assign" ? { mode: "assign", contactId, assignBody: step.body } : { mode: "follow", contactId, followBody: step.body });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the ${step.kind === "assign" ? "assigned user" : "follower"} (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * The follow-up tags on a send (2026-10-27): the same scenario's `tags` route removes the tags in
 * `removeBody` from the contact, then adds the one in `addBody`. Make's filter refuses any tag but
 * the two quote-sent ones (src/lib/ghl/ids.ts). Throws MakeError unless Make confirms both.
 */
export async function setFollowUpTags(contactId: string, bodies: { removeBody: string; addBody: string }): Promise<void> {
  if (!GHL_ID.test(contactId)) throw new MakeError("No GHL contact to tag.");
  const { res, text, d } = await post({ mode: "tags", contactId, ...bodies });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the follow-up tags (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * The Follow up page (2026-11-07): take both quote-sent tags off, so neither follow-up workflow keeps texting a customer
 * marked lost or postponed. The scenario's `untag` route: DELETE /contacts/<id>/tags, its filter refusing any tag but the
 * two quote-sent ones. Throws MakeError unless Make confirms it.
 */
export async function removeFollowUpTags(contactId: string, removeBody: string): Promise<void> {
  if (!GHL_ID.test(contactId)) throw new MakeError("No GHL contact to untag.");
  const { res, text, d } = await post({ mode: "untag", contactId, removeBody });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the follow-up tags came off (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * The Follow up page's Lost (2026-11-07): the opportunity's status with GHL's own lost reason, through the scenario's
 * `status` route (PUT /opportunities/<id>/status, the one place GHL takes a lost reason). Throws MakeError unless Make
 * confirms it.
 */
export async function setOpportunityStatus(opportunityId: string, statusBody: string): Promise<void> {
  if (!GHL_ID.test(opportunityId)) throw new MakeError("No GHL opportunity on this quote.");
  const { res, text, d } = await post({ mode: "status", opportunityId, statusBody });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the opportunity was marked lost (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * A job's CompanyCam project follows its site (Albert, 2026-12-22: "yes both"): the scenario's `cam-address` route
 * updates one CompanyCam project's street and city with Make's own CompanyCam connection, so the app's CompanyCam token
 * stays read-only. Make's filter takes only a numeric project id and a street of one short line. Throws MakeError
 * unless Make confirms it.
 */
export async function setCamAddress(projectId: string, street: string, city: string | null): Promise<void> {
  if (!/^\d{1,15}$/.test(projectId)) throw new MakeError("No CompanyCam project to update.");
  if (!street.trim() || street.length > 200 || /[\r\n]/.test(street)) throw new MakeError("No street to put on the CompanyCam project.");
  const { res, text, d } = await post({ mode: "cam-address", projectId, street: street.trim(), city: city?.trim() || "" });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the CompanyCam address (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * POS customers (Albert, 2026-11-23; vault 05_decisions/2026-11-23-quote-pos-customers and -hike-customer-scan): a
 * separate scenario, "Quote app → POS customers", on its own hook and key (QUOTE_MAKE_POS_HOOK / QUOTE_MAKE_POS_KEY),
 * so the GHL scenario never holds a POS connection. Four routes, each passed on as is: `ls_search` (a customer search),
 * `ls_create`, `hike_page` (one page of Hike's customer list) and `hike_create`. Make's filters refuse a create body
 * carrying an id; nothing updates, merges or deletes. Returns the POS's parsed answer; throws MakeError otherwise.
 */
export const posConfigured = () => Boolean(process.env.QUOTE_MAKE_POS_HOOK && process.env.QUOTE_MAKE_POS_KEY);

export type PosRoute = "ls_search" | "ls_create" | "hike_page" | "hike_create";

export async function posRequest(route: PosRoute, args: { query?: string; body?: Record<string, unknown> } = {}): Promise<unknown> {
  const url = process.env.QUOTE_MAKE_POS_HOOK;
  const key = process.env.QUOTE_MAKE_POS_KEY;
  if (!url || !key) throw new MakeError("The POS customers step isn't switched on for this deployment.");
  if (args.body && "id" in args.body) throw new MakeError("A POS create never carries an id.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, mode: route, query: args.query ?? "", bodyJson: args.body ? JSON.stringify(args.body) : "" }),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text().catch(() => "");
  let d: Record<string, unknown> = {};
  try {
    d = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    // not a confirmation
  }
  const status = Number(d.status);
  if (!res.ok || d.ok !== true || !(status >= 200 && status < 300)) throw new MakeError(`Make didn't confirm ${route} (${res.status}/${d.status ?? "?"}: ${text.slice(0, 120)})`);
  return d.data;
}

/**
 * The hot-tier follow-up alert (Albert, 2026-11-09: "WhatsApp to staff"), through the same scenario's `alert` route,
 * which sends one WhatsApp. Off until QUOTE_ALERT_TO is set, and that holds the one number every alert goes to
 * (a test number first, as the Tacoma alerts did, until Albert switches each one to its real person). The text names
 * the customer, the score and why; never a message from the conversation. Throws MakeError unless Make confirms it.
 */
export async function sendAlert(alert: { to: string; forEmail: string | null; text: string }): Promise<void> {
  // Since 2026-11-10 the number and the on/off are on the Settings page; the caller passes them.
  const to = alert.to;
  if (!/^\+\d{10,15}$/.test(to)) throw new MakeError("No valid alert number is set (Settings, Alerts).");
  const { res, text, d } = await post({ mode: "alert", to, forEmail: alert.forEmail ?? "", alertBody: JSON.stringify({ text: alert.text }) });
  if (!res.ok || d.ok !== true) throw new MakeError(`Make didn't confirm the alert (${res.status}: ${text.slice(0, 120)})`);
}

/**
 * Installer Project Week texts (Albert, 2026-11-24; vault `05_decisions/2026-11-24-installer-project-week-boards`):
 * the QA dispatch's own Make scenario, "QA Weekly Dispatch - contractor messages" (5030370), so an installer hears from
 * Titan on the same channel for both (Albert: "we use the QA dispatch so the channel can be the same"). The only reader
 * of QUOTE_MAKE_DISPATCH_HOOK, a credential (anyone with it can send from the store number). Called only from
 * src/lib/projectWeek/run.ts. Unset = no texts; the pages are still updated.
 */
export const dispatchConfigured = () => Boolean(process.env.QUOTE_MAKE_DISPATCH_HOOK?.trim());

/** An address for the email route's CC and Reply-To (2026-11-25: the job's project manager). */
export type MailAddress = { address: string; name: string };
export type DispatchMessage = { name: string; channel: string; phone: string | null; whatsapp_group_id: string | null; email?: string | null; subject?: string | null; cc?: MailAddress[]; reply_to?: MailAddress[]; text: string };

export async function sendDispatchMessage(m: DispatchMessage): Promise<void> {
  const url = process.env.QUOTE_MAKE_DISPATCH_HOOK?.trim();
  if (!url) throw new MakeError("Project Week texts aren't switched on for this deployment.");
  if (!["SMS", "WhatsApp", "WhatsApp Group", "Email"].includes(m.channel)) throw new MakeError("Not a dispatch channel.");
  // Email (2026-11-24): the scenario's Outlook route sends from info@, and only for source project-week.
  if (m.channel === "Email" && !(m.email && m.subject)) throw new MakeError("An email needs an address and a subject.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "project-week", name: m.name, channel: m.channel, phone: m.phone, whatsapp_group_id: m.whatsapp_group_id, email: m.email ?? null, subject: m.subject ?? null, cc: m.cc ?? [], reply_to: m.reply_to ?? [], text: m.text, text_json: JSON.stringify(m.text), ready: true }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new MakeError(`Make didn't take the text (${res.status}).`);
}

/**
 * A +C/O credit's return sale (Albert, 2026-12-06; vault 05_decisions/2026-12-06-pack-extras-returns-staff-rules): its own
 * scenario, "Quote app -> Lightspeed C/O return (park)" (Make 5088269), on its own hook and key (QUOTE_MAKE_LSRETURN_HOOK /
 * QUOTE_MAKE_LSRETURN_KEY, read only here). Make finds the job by PP and its pack sale, and parks (SAVED) one negative sale
 * copying the pack's customer, price and tax; it never completes, edits or deletes a sale. Called only from
 * src/lib/quotes/coReturn.ts. Returns the parked sale's number, or Make's reason; throws MakeError when Make didn't answer.
 */
export const coReturnConfigured = () => Boolean(process.env.QUOTE_MAKE_LSRETURN_HOOK && process.env.QUOTE_MAKE_LSRETURN_KEY);

export async function parkCoReturn(req: { pp: string; product_id: string; sf: number; what: string }): Promise<{ ok: true; sale: string; pack: string } | { ok: false; why: string }> {
  const url = process.env.QUOTE_MAKE_LSRETURN_HOOK;
  const key = process.env.QUOTE_MAKE_LSRETURN_KEY;
  if (!url || !key) throw new MakeError("The Lightspeed return isn't switched on for this deployment.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, pp: req.pp, product_id: req.product_id, sf: String(req.sf), what: req.what }),
    cache: "no-store",
    signal: AbortSignal.timeout(40_000),
  });
  const text = await res.text().catch(() => "");
  let d: Record<string, unknown> = {};
  try {
    d = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    // "Accepted": Make's filter refused the request.
  }
  if (res.ok && d.ok === true && typeof d.sale === "string" && d.sale) return { ok: true, sale: d.sale, pack: typeof d.pack === "string" ? d.pack : "" };
  if (res.ok && d.ok === false && typeof d.why === "string") return { ok: false, why: d.why };
  throw new MakeError(`Make didn't park the return (${res.status}/${d.status ?? "?"}: ${text.slice(0, 120)})`);
}

/**
 * The pack check (2026-12-06; vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check): the same scenario in check mode
 * answers with the Lightspeed products on the job's pack sale. Every park route in Make requires check != "1", so this
 * reads only. Sends the job's PP digits and nothing else.
 */
export async function checkCoPack(pp: string): Promise<unknown> {
  const url = process.env.QUOTE_MAKE_LSRETURN_HOOK;
  const key = process.env.QUOTE_MAKE_LSRETURN_KEY;
  if (!url || !key) throw new MakeError("The Lightspeed return isn't switched on for this deployment.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, pp, check: "1" }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text().catch(() => "");
  try {
    return JSON.parse(text);
  } catch {
    throw new MakeError(`Make didn't check the pack (${res.status}: ${text.slice(0, 120)})`);
  }
}

/**
 * Delete quote, project and opportunity (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity).
 * Its own scenario, "Quote app → Delete (Albert only)" (Make 5078521), on its own hook and key (QUOTE_MAKE_DELETE_HOOK /
 * QUOTE_MAKE_DELETE_KEY, read only here), so no other scenario can delete anything. Three routes, each checked by Make's
 * filters: `delete-opportunity` (DELETE /opportunities/<id> in GHL; the contact stays), `trash-project` (reads the page and
 * moves it to Notion's Trash only if it is a Titan Projects row) and `delete-folder` (a folder directly in TITAN FILES/PROJECT
 * FILES, to the OneDrive recycle bin). Called only from src/lib/quotes/deleteQuote.ts. True only when Make confirms.
 */
export const deleteConfigured = () => Boolean(process.env.QUOTE_MAKE_DELETE_HOOK && process.env.QUOTE_MAKE_DELETE_KEY);

export type DeleteRoute =
  | { mode: "delete-opportunity"; opportunityId: string }
  | { mode: "trash-project"; pageId: string }
  | { mode: "delete-folder"; folderName: string };

export async function deleteElsewhere(req: DeleteRoute): Promise<boolean> {
  const url = process.env.QUOTE_MAKE_DELETE_HOOK;
  const key = process.env.QUOTE_MAKE_DELETE_KEY;
  if (!url || !key) throw new MakeError("Delete isn't switched on for this deployment.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, ...req }),
    cache: "no-store",
    signal: AbortSignal.timeout(40_000),
  });
  const text = await res.text().catch(() => "");
  try {
    return res.ok && (JSON.parse(text) as { ok?: unknown }).ok === true;
  } catch {
    return false; // "Accepted": a filter stopped it (not a Titan Projects page, not a job folder).
  }
}
