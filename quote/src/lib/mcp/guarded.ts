import "server-only";
import { getRecord } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { acceptForCustomer, acceptReadiness } from "@/lib/accept/staff";
import { addOnsOf } from "@/lib/accept/plan";
import { lostReasons, searchContacts } from "@/lib/ghl/client";
import { sendMessage } from "@/lib/make/client";
import { cardSheet, parsePayouts, payoutsRaw, pushProblem } from "@/lib/payout/cards";
import { cardJpeg } from "@/lib/payout/serverImage";
import { parseCopy } from "@/lib/send/copy";
import { settings } from "@/lib/settings/settings";
import { billingState, emailBilling, issueBilling } from "@/lib/quotes/billing";
import { markLost } from "@/lib/quotes/followup";
import { pushPayoutCard } from "@/lib/quotes/payouts";
import { requestPayment } from "@/lib/quotes/paymentRequest";
import { previewCopy, previewEmail, sendingReady, sendQuote } from "@/lib/quotes/send";
import { editorState } from "./state";
import { appLink, seenHash } from "./read";
import { ToolError, type Args, type Tool, type Who } from "./server";

/**
 * The guarded tools (Albert, 2026-12-12): everything that reaches a customer or can't be quietly undone. Each is two
 * calls: the first answers a preview and a one-time code (server.ts), the second, with the code, does it.
 *
 * Test first (Albert: "test first", he switches it live): until Settings → "Claude's sends go to customers" is on, a
 * confirmed send changes nothing and goes nowhere near the customer: the person gets a Test email at their own GHL
 * contact showing what would have gone. Accepting through Claude is refused until then. Mark lost, issuing an invoice
 * number and marking a payout card final are not sends and run for real.
 */

const s = (v: unknown, max = 500): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const REC = /^rec[A-Za-z0-9]{14}$/;
function rec(v: unknown, what: string): string {
  const id = s(v, 40);
  if (!REC.test(id)) throw new ToolError(`${what} must be an Airtable record id (rec…).`);
  return id;
}
const str = (description: string) => ({ type: "string", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const fail = (message: string) => ({ ok: false as const, message });
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function live(): Promise<boolean> {
  return (await settings()).claudeSendsLive === true;
}

const TEST_WORDS = "Test mode (Settings → Claude's sends go to customers is off): confirming sends YOU a Test email showing this, and nothing goes to the customer or changes on the quote.";

/** The rehearsal: one email to the person's own GHL contact, marked Test, and nothing else. */
async function rehearse(who: Who, subject: string, html: string) {
  const me = (await searchContacts(who.email, 8).catch(() => [])).find((c) => (c.email ?? "").trim().toLowerCase() === who.email);
  if (!me) throw new ToolError(`Claude's sends are in test, so this goes to your own GHL contact, and none has the email ${who.email}. Add yourself as a contact in GHL with that email, then confirm again with a fresh preview.`);
  const banner = `<p style="background:#fff3cd;padding:12px;border:1px solid #e0c060;font-family:sans-serif"><b>TEST via Claude.</b> Nothing was sent to the customer and nothing on the quote changed. This is what would have gone.</p>`;
  await sendMessage({ type: "Email", contactId: me.id, subject: `TEST via Claude: ${subject}`.slice(0, 200), html: banner + html });
  return { test: true, sent_to: `your own GHL contact (${who.email})`, customer_got: "nothing" };
}
const pre = (v: unknown) => `<pre style="font-family:ui-monospace,monospace;white-space:pre-wrap">${esc(JSON.stringify(v, null, 2))}</pre>`;

/** Send's arguments, as the Send card posts them. */
function sendRaw(a: Args) {
  const ch = (a.channels ?? {}) as Record<string, unknown>;
  return {
    base: s(a.base, 200),
    validUntil: typeof a.valid_until === "string" && a.valid_until ? a.valid_until : null,
    channels: { email: ch.email === true, sms: ch.sms === true },
    itemised: a.itemised === true,
    pdf: a.pdf === true,
    optionIds: Array.isArray(a.option_ids) ? a.option_ids.filter((x): x is string => typeof x === "string") : null,
    range: a.range !== false,
    staffNote: s(a.staff_note, 1000) || null,
    files: [],
    as: s(a.as, 120) || null,
  };
}

function copySummary(copy: Awaited<ReturnType<typeof previewCopy>>) {
  if (!copy) return null;
  return {
    customer: copy.customer,
    options: copy.options.map((o, i) => ({ index: i, name: o.name, description: o.description, total: o.totals.total, range: o.range ?? undefined, sections: o.sections.map((x) => ({ name: x.name, lines: x.lines.length })) })),
  };
}

const sendQuoteTool: Tool = {
  name: "send_quote",
  kind: "guarded",
  description:
    "Send a Draft version (a quote or a change order) to the customer by email and/or text, from you or as someone else (`as`), exactly as the Send card does: the version locks, the customer link goes live, GHL gets the tags and notes. Pass `base` from get_editor_quote. Preliminaries go as a range unless range is false. option_ids limits which options go (default: every offered one).",
  inputSchema: obj(
    {
      version_id: str("Draft version id."),
      base: str("The fingerprint from get_editor_quote."),
      channels: obj({ email: { type: "boolean" }, sms: { type: "boolean" } }),
      valid_until: str("YYYY-MM-DD; measured quotes need one, preliminaries and changes don't."),
      itemised: { type: "boolean" },
      option_ids: { type: "array", items: { type: "string" } },
      range: { type: "boolean" },
      pdf: { type: "boolean" },
      staff_note: { type: "string" },
      as: str("Send as this team member's email; default you."),
    },
    ["version_id", "base", "channels"],
  ),
  preview: async (a) => {
    const versionId = rec(a.version_id, "version_id");
    const raw = sendRaw(a);
    if (!raw.channels.email && !raw.channels.sms) return fail("Tick email, text or both.");
    const ready = await sendingReady();
    if (!ready.ready) return fail(ready.why ?? "Sending isn't switched on.");
    const { q, base } = await editorState(versionId);
    if (q.status !== "Draft") return fail(`This version is ${q.status}; only a Draft is sent. Resends happen in the app.`);
    if (raw.base !== base) return fail("This version changed since you read it. Read it again with get_editor_quote and preview again.");
    const copy = await previewCopy(versionId, raw.validUntil ?? undefined, raw.itemised, raw.optionIds, raw.range, raw.pdf);
    return {
      ok: true,
      preview: {
        mode: (await live()) ? "LIVE: this goes to the customer." : TEST_WORDS,
        to: { name: q.link?.displayName ?? q.customerName, email: raw.channels.email ? q.link?.email ?? "NO EMAIL ON FILE" : undefined, text: raw.channels.sms ? q.link?.phone ?? "NO PHONE ON FILE" : undefined },
        as: raw.as ?? "you",
        change_order: q.changeNo ?? undefined,
        basis: q.basis,
        what_they_see: copySummary(copy),
        app_link: appLink(versionId),
      },
    };
  },
  run: async (a, who) => {
    const versionId = rec(a.version_id, "version_id");
    const raw = sendRaw(a);
    if (await live()) {
      const r = await sendQuote(versionId, raw);
      if (!r.ok) throw new ToolError(JSON.stringify(r));
      return r;
    }
    const html = (await previewEmail(versionId, raw.validUntil ?? undefined, raw.itemised, raw.pdf, raw.optionIds, raw.range, raw.as)) ?? pre(copySummary(await previewCopy(versionId, raw.validUntil ?? undefined, raw.itemised, raw.optionIds, raw.range, raw.pdf)));
    return rehearse(who, "the quote email", html);
  },
};

const requestPaymentTool: Tool = {
  name: "request_payment",
  kind: "guarded",
  description: "Ask a won job's customer for the second or final payment by email and/or text, as the office (default) or a team member, exactly as Request payment on All quotes. The amount is read from Notion's payments the moment it goes.",
  inputSchema: obj({ version_id: str("Any version of the quote."), kind: { type: "string", enum: ["second", "final"] }, email: { type: "boolean" }, text: { type: "boolean" }, as: str("office (default) or a team member's email.") }, ["version_id", "kind"]),
  preview: async (a) => {
    const versionId = rec(a.version_id, "version_id");
    if (a.email !== true && a.text !== true) return fail("Tick email, text or both.");
    const b = await billingState(versionId);
    if (!b) return fail("This quote has no contract yet, so there's nothing to ask for.");
    return { ok: true, preview: { mode: (await live()) ? "LIVE: this goes to the customer." : TEST_WORDS, kind: a.kind, email: a.email === true ? b.email ?? "NO EMAIL ON FILE" : undefined, text: a.text === true || undefined, contract_total: b.total, paid_so_far: b.paid, balance: b.balance, payments_problem: b.paymentsProblem ?? undefined, as: s(a.as, 120) || "the office" } };
  },
  run: async (a, who) => {
    const versionId = rec(a.version_id, "version_id");
    if (await live()) {
      const r = await requestPayment(versionId, { kind: a.kind === "second" ? "second" : "final", email: a.email === true, text: a.text === true, as: s(a.as, 120) || null });
      if (!r.ok) throw new ToolError(r.message);
      return r;
    }
    const b = await billingState(versionId);
    return rehearse(who, `the ${a.kind === "second" ? "second" : "final"} payment request`, `<p>A ${esc(String(a.kind))} payment request would have gone${a.email === true ? " by email" : ""}${a.text === true ? " and text" : ""}.</p>${pre({ contract_total: b?.total, paid_so_far: b?.paid, balance: b?.balance })}`);
  },
};

const issueBillingTool: Tool = {
  name: "issue_billing",
  kind: "guarded",
  description: "Issue (or refresh) a won job's invoice or statement/receipt with today's payments, as the app's Invoice button does. An older document of the other kind is voided. Nothing is emailed: email_billing does that.",
  inputSchema: obj({ version_id: str("Any version of the quote."), show_credit: { type: "boolean" } }, ["version_id"]),
  preview: async (a) => {
    const b = await billingState(rec(a.version_id, "version_id"));
    if (!b) return fail("This quote has no contract yet.");
    return { ok: true, preview: { document: b.title, kind: b.kind, number: b.number ?? "a new number", total: b.total, paid: b.paid, balance: b.balance, credit: b.credit, will_void: b.willVoid, payments_problem: b.paymentsProblem ?? undefined } };
  },
  run: async (a) => {
    const r = await issueBilling(rec(a.version_id, "version_id"), { showCredit: a.show_credit === true });
    if (!r.ok) throw new ToolError(r.message);
    return r;
  },
};

const emailBillingTool: Tool = {
  name: "email_billing",
  kind: "guarded",
  description: "Email the customer their invoice or statement/receipt (issued first if needed), as the app does.",
  inputSchema: obj({ version_id: str("Any version of the quote."), show_credit: { type: "boolean" }, as: str("office (default) or a team member's email.") }, ["version_id"]),
  preview: async (a) => {
    const b = await billingState(rec(a.version_id, "version_id"));
    if (!b) return fail("This quote has no contract yet.");
    if (!b.email) return fail("The customer has no email in GHL.");
    return { ok: true, preview: { mode: (await live()) ? "LIVE: this goes to the customer." : TEST_WORDS, to: b.email, document: b.title, number: b.number ?? "issued now", total: b.total, paid: b.paid, balance: b.balance, last_sent: b.lastSentAt } };
  },
  run: async (a, who) => {
    const versionId = rec(a.version_id, "version_id");
    if (await live()) {
      const r = await emailBilling(versionId, { showCredit: a.show_credit === true, as: s(a.as, 120) || null });
      if (!r.ok) throw new ToolError(r.message);
      return r;
    }
    const b = await billingState(versionId);
    return rehearse(who, `the ${b?.title ?? "invoice"} email`, `<p>The ${esc(b?.title ?? "document")} would have been emailed to the customer.</p>${pre({ number: b?.number, total: b?.total, paid: b?.paid, balance: b?.balance })}`);
  },
};

const acceptTool: Tool = {
  name: "accept_for_customer",
  kind: "guarded",
  description:
    "Record a customer's yes for them (a signed paper, an email or a call saying yes), as Accept for customer does: the option(s) taken by index, add-ons by key, the name they accepted as, and why it was recorded by staff. This makes the contract, marks the job Won and sends the acceptance messages. Refused while Claude's sends are in test.",
  inputSchema: obj(
    { version_id: str("The sent version."), option_indexes: { type: "array", items: { type: "integer" } }, add_ons: { type: "array", items: { type: "string" } }, name: str("The customer's name as they accepted."), reason: str("How they said yes, e.g. 'signed paper 12 Dec'.") },
    ["version_id", "option_indexes", "name", "reason"],
  ),
  preview: async (a) => {
    if (!(await live())) return fail("Accepting through Claude is off while Claude's sends are in test (Settings → Claude's sends go to customers). Accept in the app instead.");
    const versionId = rec(a.version_id, "version_id");
    const ready = await acceptReadiness();
    if (ready.off || !ready.terms) return fail(ready.off ?? "Acceptance is off.");
    const v = await getRecord(T.versions, versionId);
    const copy = parseCopy(typeof v.fields[VERSION.customerCopy] === "string" ? (v.fields[VERSION.customerCopy] as string) : null);
    if (!copy) return fail("This version hasn't been sent, so there is nothing to accept.");
    const picked = (Array.isArray(a.option_indexes) ? a.option_indexes : []).filter((i): i is number => typeof i === "number" && !!copy.options[i]);
    if (!picked.length) return fail(`Pick option indexes from: ${copy.options.map((o, i) => `${i} = ${o.name}`).join("; ")}.`);
    return {
      ok: true,
      preview: {
        mode: "LIVE: this records the acceptance, makes the contract, marks the job Won in GHL and sends the acceptance messages.",
        options: picked.map((i) => ({ index: i, name: copy.options[i].name, total: copy.options[i].totals.total, add_ons_offered: addOnsOf(copy, i).map((x) => ({ ...x })) })),
        add_ons: a.add_ons ?? [],
        name: s(a.name, 120),
        reason: s(a.reason, 500),
        terms: ready.terms,
      },
    };
  },
  run: async (a) => {
    if (!(await live())) throw new ToolError("Accepting through Claude is off while Claude's sends are in test.");
    const ready = await acceptReadiness();
    const r = await acceptForCustomer(rec(a.version_id, "version_id"), { optionIndexes: a.option_indexes, addOns: a.add_ons ?? [], name: s(a.name, 120), reason: s(a.reason, 500), terms: true, termsId: ready.terms?.id ?? null });
    if (!r.ok) throw new ToolError(JSON.stringify(r));
    return r;
  },
};

const markLostTool: Tool = {
  name: "mark_lost",
  kind: "guarded",
  description: "Mark a quote lost, as Follow up's Lost does: the GHL opportunity goes to Lost with one of GHL's lost reasons (preview lists them) and a note. Nothing is sent to the customer.",
  inputSchema: obj({ quote_id: str("Quote record id."), reason_id: str("A GHL lost reason id; preview without one to see the list."), note: { type: "string" }, seen: str("seen.followUp from get_quote.") }, ["quote_id"]),
  preview: async (a) => {
    const q = await getRecord(T.quotes, rec(a.quote_id, "quote_id"));
    const reasons = await lostReasons().catch(() => []);
    const reason = reasons.find((r) => r.id === a.reason_id);
    if (!reason) return fail(`Pick reason_id from GHL's lost reasons: ${reasons.map((r) => `${r.id} = ${r.name}`).join("; ") || "(GHL's list couldn't be read)"}.`);
    if (typeof a.seen === "string" && a.seen && seenHash(q.fields[QUOTE.followUp]) !== a.seen) return fail("The follow-up changed since you read it. Read the quote again.");
    return { ok: true, preview: { quote: q.fields[QUOTE.quoteNumber], customer: q.fields[QUOTE.displayName], reason: reason.name, note: s(a.note, 1000) || null, effect: "GHL opportunity → Lost with this reason; the quote leaves Follow up." } };
  },
  run: async (a) => {
    const id = rec(a.quote_id, "quote_id");
    const raw = (await getRecord(T.quotes, id)).fields[QUOTE.followUp];
    if (typeof a.seen === "string" && a.seen && seenHash(raw) !== a.seen) throw new ToolError("The follow-up changed since the preview. Read the quote again.");
    const r = await markLost(id, typeof raw === "string" ? raw : "", a.reason_id, s(a.note, 1000));
    if (!r.ok) throw new ToolError(r.message);
    return r;
  },
};

async function payoutParts(quoteId: string, cardId: string) {
  const rec_ = await getRecord(T.quotes, quoteId);
  const f = rec_.fields;
  const raw = payoutsRaw(f[QUOTE.payouts]);
  const card = parsePayouts(raw)?.cards.find((c) => c.id === cardId);
  const t = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const header = {
    quoteNumber: t(f[QUOTE.quoteNumber]),
    projectNumber: t(f[QUOTE.projectNumber]),
    customer: [t(f[QUOTE.firstName]), t(f[QUOTE.lastName])].filter(Boolean).join(" ") || t(f[QUOTE.customerName]),
    site: [t(f[QUOTE.siteAddress]), t(f[QUOTE.siteCity])].filter(Boolean).join(", ") || null,
    date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" }),
  };
  return { raw, card, header };
}

const payoutFinalTool: Tool = {
  name: "payout_mark_final",
  kind: "guarded",
  description: "Mark one payout card final, as Mark final does: the card's picture is kept on the quote and written to the contractor's line in Notion Project Costs, and their Project Week page follows. Save the card first with save_payouts. card_id is from quote.payouts.cards in get_quote.",
  inputSchema: obj({ quote_id: str("Quote record id."), card_id: str("The card's id."), seen: str("seen.payouts from get_quote.") }, ["quote_id", "card_id", "seen"]),
  preview: async (a) => {
    const { raw, card, header } = await payoutParts(rec(a.quote_id, "quote_id"), s(a.card_id, 60));
    if (seenHash(raw) !== a.seen) return fail("The payout cards changed since you read them. Read the quote again.");
    if (!card) return fail("No such card. Save it first with save_payouts.");
    const problem = pushProblem(card);
    if (problem) return fail(problem);
    const sheet = cardSheet(card, header);
    return { ok: true, preview: { effect: "Written to Notion Project Costs for this contractor, and their Project Week page.", card: sheet } };
  },
  run: async (a) => {
    const id = rec(a.quote_id, "quote_id");
    const { raw, card, header } = await payoutParts(id, s(a.card_id, 60));
    if (seenHash(raw) !== a.seen) throw new ToolError("The payout cards changed since the preview. Read the quote again and preview again.");
    if (!card) throw new ToolError("No such card.");
    const jpeg = await cardJpeg(cardSheet(card, header));
    const r = await pushPayoutCard(id, raw, card.id, jpeg.toString("base64"));
    if (!r.ok) throw new ToolError(r.message);
    return { ok: true, warning: r.warning, seen: seenHash(r.saved) };
  },
};

export function guardedTools(): Tool[] {
  return [sendQuoteTool, requestPaymentTool, issueBillingTool, emailBillingTool, acceptTool, markLostTool, payoutFinalTool];
}
