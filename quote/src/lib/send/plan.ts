import { optionHst, optionTotals, parityDiffs, round2, stageAmountProblems, stageAmounts } from "@/lib/calc";
import type { Quote } from "@/lib/quotes/types";
import { scheduleLines } from "@/lib/quotes/scope";
import { sqftFlag, sqftWords } from "@/lib/quotes/sqftCheck";
import { linkProblems } from "@/lib/editor/links";
import { MATERIAL_PURPOSE, paidOnCompletion, payWords, scheduleFlags, scheduleProblems, shownStage } from "@/lib/pricing/schedule";
import type { Acceptance } from "@/lib/accept/plan";
import { CHANGE_ACCEPTED_WORDS, changeWords as changeLine, paidLeft } from "@/lib/change/diff";
import { bundleEmailLine } from "@/lib/pricing/bundle";
import { offeredBundle, addDays, dollars, hstOf, hstRow, isIsoDate, isRange, isSplit, scopeLeads, scopeOf, leadPrice, longDate, offersPdf, optionSchedule, rangeText, rangeWhy, stageNote, stagesOf, type CopyOption, type CopyStage, type CustomerCopy, optionEntries } from "./copy";
import { copyKind, kindPhrase } from "./summary";

/**
 * Sending a quote (milestone 4, Albert 2026-10-15): the checks before anything leaves, and the
 * exact GHL message bodies Make forwards. Pure and tested (tests/send.test.ts); the server side
 * that carries it out is src/lib/quotes/send.ts.
 *
 * Email and text both go through GHL, so they land in the customer's conversation, from the
 * location's own email and number. The email carries the link and the PDF; the text, the link.
 * The wording follows what is quoted (flooring, stairs or both, 2026-10-18), and the email lists
 * what each option includes, the way the old mobile-quote messages did: src/lib/send/summary.ts.
 */

export type Channels = { email: boolean; sms: boolean };

export type SendInput = {
  /** What the person sending saw (fingerprint of the version when the page opened). */
  base: string;
  /** Null on a preliminary (Albert, 2026-10-22): an estimate has no good-until date. */
  validUntil: string | null;
  channels: Channels;
  /**
   * The options going to the customer (Albert, 2026-10-24), by record id; null or absent = all of
   * them. Everything the customer gets (page, PDF, email, text) is drawn from these only.
   */
  optionIds?: string[] | null;
};

const OPTION_ID = /^rec[A-Za-z0-9]{14}$/;

/** The option ids a request names: a list of record ids, or null for "all". Anything else reads as "all". */
export function parseOptionIds(raw: unknown): string[] | null {
  if (typeof raw === "string") raw = raw.split(",").filter(Boolean);
  if (!Array.isArray(raw)) return null;
  return [...new Set(raw.filter((x): x is string => typeof x === "string" && OPTION_ID.test(x)))];
}

/** The quote with only the chosen options, in their order; null = all. An id not on the quote is ignored here and refused by sendProblems. */
export function chooseOptions<Q extends Pick<Quote, "options">>(quote: Q, ids: string[] | null | undefined): Q {
  // Not named: every option still offered (2026-10-30: a Not offered one stays on the quote and off the copy).
  // Named: still never a Not offered one (Albert, 2026-10-31: "as a safeguard, not even an option").
  if (!ids) return { ...quote, options: quote.options.filter((o) => !o.notOffered) };
  const keep = new Set(ids);
  return { ...quote, options: quote.options.filter((o) => keep.has(o.id) && !o.notOffered) };
}

/** "options 1 and 3" for the edit log, numbered as the editor shows them; null when every option went. */
export function chosenWords(quote: Pick<Quote, "options">, ids: string[] | null | undefined): string | null {
  if (!ids) ids = quote.options.filter((o) => !o.notOffered).map((o) => o.id);
  if (quote.options.every((o) => ids.includes(o.id))) return null;
  const nums = quote.options.flatMap((o, i) => (ids.includes(o.id) ? [String(i + 1)] : []));
  return nums.length === 1 ? `option ${nums[0]} only` : `options ${nums.slice(0, -1).join(", ")} and ${nums.at(-1)}`;
}

/**
 * What stops a change going out with its options (Albert, 2026-10-31, vault 05_decisions/2026-10-31-quote-changes-for-record).
 * Everything on a change is part of the project when it is sent, for the record. Since the options stay apart
 * (same day: "all options should stay separate"), Make a change carries each option the customer has as its own
 * option, and new work (a basement, an extra) goes beside them. So every option on the change goes (one left off
 * would drop off the contract unseen: remove it in the editor instead), and no two are for the same Part: the
 * project has one of each, and a second would be an alternative, which a change never offers.
 */
export function changeProblems(quote: Pick<Quote, "options">, ids: string[] | null): string[] {
  const offered = quote.options.filter((o) => !o.notOffered);
  if (offered.length === 0) return [];
  const out: string[] = [];
  const sent = chooseOptions(quote, ids).options;
  const left = offered.filter((o) => !sent.some((x) => x.id === o.id));
  if (left.length) out.push(`Everything on a change is the project: tick ${left.map((o) => o.name || "every option").join(", ")} on the Send card, or remove from the change the work that is no longer in it.`);
  const byPart = new Map<string, string[]>();
  for (const o of sent) if (o.part) byPart.set(o.part, [...(byPart.get(o.part) ?? []), o.name || "An option"]);
  for (const [part, names] of byPart) if (names.length > 1) out.push(`${names.join(" and ")} are both for the ${part.toLowerCase()}. The project has one of each: put that work on one option.`);
  return out;
}

/** What stops one option going to the customer, or null. */
export function optionProblem(quote: Pick<Quote, "discountRate" | "showHst" | "schedule" | "options">, o: Quote["options"][number]): string | null {
  const hst = optionHst(quote, o);
  const t = optionTotals(o.lines, quote.discountRate, hst);
  if (t.total <= 0) return `${o.name} has nothing priced in it.`;
  // The material against the install (Albert, 2026-11-06): 10 to 15% over, or OK'd in the editor for these figures.
  // A flooring choice that follows its lead (2026-11-26) is checked on the lead: its square feet are the lead's, rounded to its own boxes.
  const follower = !!o.choiceGroup && quote.options.find((x) => x.choiceGroup === o.choiceGroup)?.id !== o.id;
  const sq = follower ? null : sqftFlag(o.lines, o.sqftOk);
  if (sq) return `${o.name}: ${sqftWords(sq)} Check it, or press OK in the editor.`;
  // Never a default (Albert, 2026-11-06): a line whose work takes a glue goes only once its glue is picked.
  const noGlue = o.lines.find((l) => l.sourceKind === "rate" && l.materialGroup && !l.materialId);
  if (noGlue) return `${o.name}: pick the glue on "${noGlue.description ?? "a glue-down line"}" in the editor.`;
  // A material linked to an install it doesn't fit (Albert, 2026-11-30: "vinyl in a engineer T&G install… not allow"). The
  // editor blocks the link with the catalogue's category; here the line's own words are the check, for one that slipped through.
  const wrong = linkProblems(o, {})[0];
  if (wrong) return `${o.name}: "${o.lines.find((l) => l.id === wrong.lineId)?.description ?? "a material"}" ${wrong.why.charAt(0).toLowerCase()}${wrong.why.slice(1)}`;
  if (parityDiffs(t, o.airtable).length > 0) return `The app and Airtable disagree on ${o.name}. Fix that before sending.`;
  // The schedule's own amounts on this option (2026-10-27): nothing negative, and a deposit that is something.
  // Its own schedule since 2026-11-26.
  const stages = stageAmounts(optionSchedule(quote, o), scheduleLines(o), quote.discountRate, hst, t.total);
  return stageAmountProblems(stages, o.name)[0] ?? null;
}

/**
 * Everything that stops a send. Empty means it may go. Each line is said to staff as is.
 * `skipOptions`: leave out the per-option checks, for the Send card, which applies optionProblem() to
 * whatever is ticked as the sender changes it. The send itself always runs every check.
 * `markOnly` (2026-11-17): Mark as sent, which sends nothing, so the email and text checks don't apply.
 */
export function sendProblems(quote: Quote, input: SendInput, ctx: { today: string; fingerprint: string; skipOptions?: boolean; markOnly?: boolean }): string[] {
  const out: string[] = [];
  if (quote.status !== "Draft") out.push(`This version is ${quote.status ?? "not a draft"}. Only a draft is sent; save a new version to send changes.`);
  if (ctx.fingerprint !== input.base) out.push("This version changed since the page opened. Reload it and check it before sending.");
  if (!quote.link?.ghlContactId) out.push("This quote has no GHL contact, so there is nobody to send it to.");
  if (!quote.link?.quoteNumber) out.push("This quote has no quote number yet.");
  if (quote.sendBlock) out.push(quote.sendBlock);
  if (quote.legacyLineCount > 0) out.push("Some lines are in the old A/B/C format and on no option. Move them onto an option first.");
  if (quote.options.length === 0) out.push("This version has no options.");
  for (const s of [quote.schedule, quote.combined, ...quote.options.map((o) => o.schedule)]) if (s) out.push(...scheduleProblems(s));
  const ids = input.optionIds ?? null;
  // A change after acceptance (2026-10-27) has no good-until date; since 2026-10-31 everything on it is the project.
  if (quote.changeNo) out.push(...changeProblems(quote, ids));
  // The HST rules stop a send (Albert, 2026-11-05: "it will flag and block the send to prevent instructions from being
  // wrong"): checked on what goes, with the schedule it would go with.
  const going = chooseOptions(quote, ids);
  // Since 2026-11-26 each option on its own schedule. The combined schedule is never checked (Albert, same day: "if we
  // manually change it to something else and we edit the numbers manually; we should be able to without error to send"):
  // automatic, it follows the rules by itself; picked by hand, the pick is the override.
  const facts = (o: Quote["options"][number]) => ({ name: o.name, lines: scheduleLines(o), showHst: optionHst(quote, o), discountRate: quote.discountRate });
  for (const o of going.options) out.push(...scheduleFlags(optionSchedule(quote, o), [facts(o)]));
  if (!ctx.skipOptions) {
    if (ids && quote.options.length > 0) {
      if (ids.length === 0) out.push("Choose at least one option to send.");
      else if (ids.some((id) => !quote.options.some((o) => o.id === id))) out.push("An option you chose is no longer on this version. Reload the page.");
      else if (ids.some((id) => quote.options.some((o) => o.id === id && o.notOffered))) out.push("An option you chose is marked Not offered, so it can't be sent. Reload the page.");
    }
    if (quote.options.length > 0 && quote.options.every((o) => o.notOffered)) out.push("Every option is marked Not offered. Untick Not offered on the one to send.");
    // Only what goes to the customer is checked: an unticked draft option never blocks a send (2026-10-24).
    for (const o of chooseOptions(quote, ids).options) {
      const p = optionProblem(quote, o);
      if (p) out.push(p);
    }
  }
  // A preliminary carries no good-until date (Albert, 2026-10-22), nor does a change, which is for the record; any date sent with one is ignored.
  if (quote.basis !== "Preliminary" && !quote.changeNo) {
    if (!isIsoDate(input.validUntil)) out.push("Choose the date the quote is good until.");
    else if (input.validUntil < ctx.today) out.push("The valid-until date is in the past.");
    else if (input.validUntil > addDays(ctx.today, 365)) out.push("The valid-until date is more than a year away.");
  }
  if (ctx.markOnly) return out;
  if (!input.channels.email && !input.channels.sms) out.push("Choose email, text, or both.");
  if (input.channels.email && !quote.link?.email) out.push("GHL has no email for this customer.");
  if (input.channels.sms && !quote.link?.phone) out.push("GHL has no phone number for this customer.");
  return out;
}

/* ---------- the messages ---------- */

export type GhlMessage =
  /**
   * Never an attachment (Albert, 2026-10-27): the PDF, when offered, is downloaded from the quote page only.
   * The one exception is the acceptance email (Albert, same day: "attach for acceptance only"), which
   * carries the stamped accepted PDF and the Project Expectations it was accepted under; and since 2026-10-30
   * the invoice or receipt email, which carries that document. Since 2026-12-07 company files (WSIB, insurance,
   * warranty and the rest) go as attachments in their own email (`companyFilesEmailMessage()`), from the office, never
   * on the quote's, a change's or the acceptance's (Albert, 2026-12-07: "easy for clients to forward the email without
   * the quote information").
   */
  | { type: "Email"; contactId: string; subject: string; html: string; emailFrom?: string; attachments?: string[]; emailCc?: string[] }
  /** `fromNumber` (2026-11-04): the sender's own GHL number; absent = the location's main number. */
  | { type: "SMS"; contactId: string; message: string; fromNumber?: string }
  /** A note on the customer's conversation that only staff see (2026-10-27, open tracking); `mentions` are GHL user ids. */
  | { type: "InternalComment"; contactId: string; message: string; mentions: string[] };

/**
 * Who the message comes from (2026-10-22, Albert: "the quote is sent out from the email logged into
 * the app"). `email` is the signed-in quoter's address; `firstName` signs the text and makes the
 * From name ("Albert @ Titan Flooring", the convention GHL's own emails already use). Null = the
 * location's default sender, which GHL uses when no `emailFrom` is given.
 */
export type Sender = { email: string; firstName: string | null };

/**
 * The From line for GHL's `emailFrom`. The quoter's address is used only on the company's own
 * domain (the letterhead email's), because GHL can send only from a domain it has verified; a
 * quoter signed in with any other address falls back to the location default. `named` puts the
 * display name in front; the send tries that first and the bare address second (plan: send.ts).
 */
export function emailFromFor(sender: Sender | null, companyEmail: string | null, named: boolean): string | null {
  if (!sender) return null;
  const domain = (e: string) => e.trim().toLowerCase().split("@")[1] ?? "";
  if (companyEmail && domain(companyEmail) && domain(sender.email) !== domain(companyEmail)) return null;
  const address = sender.email.trim().toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(address)) return null;
  return named && sender.firstName ? `${sender.firstName} @ ${COMPANY} <${address}>` : address;
}

/**
 * The From lines to try, in order: named, then bare (Albert, 2026-11-04: "the person to send the quote
 * from is whoever is logged into the quote app and sends it only. This should stay true for
 * everyone"). Never GHL's location default: empty means the person signed in can't be the sender, and
 * the email is not sent.
 */
/** The office's From lines (payment requests, 2026-11-27: "default is office"): the company name and the letterhead email, then bare. */
export function officeFromAttempts(officeEmail: string | null): string[] {
  const address = (officeEmail ?? "").trim().toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(address)) return [];
  return [`${COMPANY} <${address}>`, address];
}

export function fromAttempts(sender: Sender | null, companyEmail: string | null): string[] {
  return [...new Set([emailFromFor(sender, companyEmail, true), emailFromFor(sender, companyEmail, false)].filter((x): x is string => x !== null))];
}

/**
 * The From lines for the acceptance (won) email (Albert, 2026-11-05: "number and email sent is the same person"): the
 * person who sent the version, named then bare, and never anyone else, so its signature always matches its address. Only
 * a version with no Sent By (none since sending began) goes from GHL's default sender, and then it is signed by the
 * company, never a person. Empty means the email can't go; the hand-off says so and staff Retry.
 */
export function acceptedFromAttempts(sender: Sender | null, companyEmail: string | null): (string | null)[] {
  return sender ? fromAttempts(sender, companyEmail) : [null];
}

/**
 * Why a text can't go from this person (Albert, 2026-11-05: "email and text should be aligned"): a text goes only from
 * the sender's own GHL number, as an email goes only from their address. With no number GHL would pick one itself,
 * and on 2026-11-05 it picked another person's.
 */
export const noNumberWords = (email: string) => `The text can't go from ${email}: their GHL user has no number of its own, and a text goes only from the sender's own number. Give that GHL user a number (Settings, My Staff, LC Phone), or pick someone who has one.`;

/** Why there is no From line for this person, in words for the Send card and the result. */
export const noSenderWords = (email: string) => `The email can't go from ${email}: GHL sends only from a Titan address, and never from anyone but the person sending. Sign in with your Titan account to email it, or send it by text.`;

const COMPANY = "Titan Flooring";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

/** "Jane" for the greeting; never a surname alone, never a guess. */
export function greetingName(first: string | null | undefined): string | null {
  const f = (first ?? "").trim().split(/\s+/)[0];
  return f && /^[\p{L}][\p{L}'’-]*$/u.test(f) ? f : null;
}

/*
 * The email's look (2026-10-22, Albert: recreate the GHL "Rough quote is ready" template and
 * improve on it). What it keeps from that template: the cream header band with the logo, the dark
 * ink, the shape a customer already knows (greeting, what's included, the total, one button, next
 * steps, footer). What changed: the page is warm paper instead of pale blue, the logo is letterhead
 * size instead of column width, a serif headline in a plain sentence replaces the emoji greeting,
 * small blue eyebrows replace underlined titles, the summary is a left-aligned card with the total
 * set large, the button is a pill, and the carousel, click tracking and unsubscribe line are gone
 * (a quote is transactional). The accent is the logo's own blue, not the template's terracotta,
 * so the email, the customer page and the PDF read as one brand. Email-safe: tables, inline
 * styles, a 600px column that collapses under 620px, no web fonts (Gmail and Outlook ignore
 * them; Georgia and the system sans stack are what every client has).
 */
const C = {
  page: "#efe9df",
  cream: "#f3f1e7",
  card: "#ffffff",
  ink: "#2b2a27",
  body: "#4a4742",
  muted: "#85807a",
  faint: "#a39d95",
  hair: "#e4ddd0",
  wash: "#f8f5ef",
  accent: "#283890",
  accentDeep: "#1f2d75",
} as const;
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, 'Segoe UI', 'Helvetica Neue', sans-serif";

const row = (inner: string, pad = "0 40px") => `<tr><td class="pad" style="padding:${pad};">${inner}</td></tr>`;
const eyebrow = (text: string) =>
  `<p style="margin:0 0 8px;font-family:${SANS};font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:${C.accent};font-weight:600;">${text}</p>`;
/**
 * A preliminary's header (Albert, 2026-10-27: "Preliminary should be more apparent as a header"): a
 * solid blue tag in place of the small eyebrow, so nobody reads the estimate as a measured quote.
 */
const prelimTag = (text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;border-collapse:separate;"><tr>` +
  `<td bgcolor="${C.accent}" style="border-radius:8px;padding:9px 16px;mso-padding-alt:9px 16px;font-family:${SANS};font-size:15px;line-height:1.2;letter-spacing:.16em;text-transform:uppercase;color:#ffffff;font-weight:700;">${text}</td>` +
  `</tr></table>`;
const para = (text: string, size = 16, color: string = C.body, margin = "0 0 16px", extra = "") =>
  `<p style="margin:${margin};font-family:${SANS};font-size:${size}px;line-height:1.6;color:${color};${extra}">${text}</p>`;
const hairline = (pad = "28px 40px") => row(`<div style="height:1px;line-height:1px;font-size:1px;background:${C.hair};">&nbsp;</div>`, pad);

function button(label: string, href: string, primary = true): string {
  const bg = primary ? C.accent : C.card;
  const fg = primary ? "#ffffff" : C.ink;
  const ring = primary ? "" : `box-shadow:inset 0 0 0 1px ${C.hair};`;
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;border-collapse:separate;">` +
    `<tr><td align="center" bgcolor="${bg}" style="border-radius:999px;${ring}mso-padding-alt:14px 28px;">` +
    `<a href="${esc(href)}" style="display:inline-block;padding:14px 28px;font-family:${SANS};font-size:15px;font-weight:600;letter-spacing:.01em;color:${fg};text-decoration:none;border-radius:999px;">${label}&nbsp;&nbsp;&rarr;</a>` +
    `</td></tr></table>`
  );
}

/**
 * One option as a card in a cream tray: a title and the total set large, nothing else (Albert,
 * 2026-10-31: "in the email I just want them to actually go into the link to see it"). What it
 * includes, the materials and the payment schedule are on the quote page; the line under the total
 * says so. Before then the card listed each line with its quantity and the timing.
 */
function optionCard(o: CopyOption, copy: CustomerCopy): string {
  const prelim = copy.basis === "Preliminary";
  const title = prelim ? "Your estimate" : "Your quote";
  const r = o.range;
  const totalLabel = r ? "Estimated range" : o.floorings ? "From" : prelim ? "Rough total" : "Total";
  // Before HST, set large, with the HST and the with-HST total as two quiet lines under it (2026-10-24).
  const lead = leadPrice(copy, o.totals);
  const tax = hstRow(copy, o.totals);
  const small = (label: string, amount: string) =>
    `<tr><td style="padding:3px 0 0;font-family:${SANS};font-size:13px;color:${C.muted};">${label}</td><td align="right" style="padding:3px 0 0;font-family:${SANS};font-size:13px;color:${C.muted};white-space:nowrap;">${amount}</td></tr>`;
  // A range has no exact HST to show (2026-10-27): only the range with HST in it.
  const after = r ? small("With HST", rangeText(r.lowWithHst, r.highWithHst)) : tax.amount !== null ? small(esc(tax.label), cad.format(tax.amount)) + small("With HST", cad.format(o.totals.total)) : "";
  const breakdown = lead.addsHst && tax.amount !== null
    ? `<tr><td colspan="2" style="padding:10px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.hair};">` +
      `<tr><td colspan="2" style="height:6px;line-height:6px;font-size:1px;">&nbsp;</td></tr>` +
      after +
      `</table></td></tr>`
    : "";
  // "+ HST" sits beside the number; the line under the label speaks only when it has something to add.
  const label = `${totalLabel}${lead.addsHst && hstOf(copy, o.totals) ? "" : `<br><span style="font-size:12px;letter-spacing:0;text-transform:none;">${lead.addsHst ? "HST on materials only" : "before HST"}</span>`}`;
  const plus = lead.addsHst ? `<span style="font-family:${SANS};font-size:14px;color:${C.muted};white-space:nowrap;"> + HST</span>` : "";
  const labelStyle = `font-family:${SANS};font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:${C.muted};`;
  // A range is two figures, so it sits under its label rather than beside it, and breaks only between the two on a phone.
  const figure = r
    ? `<tr><td colspan="2" style="${labelStyle}">${label}</td></tr>` +
      `<tr><td colspan="2" class="total" style="padding:6px 0 0;font-family:${SERIF};font-size:30px;line-height:1.25;color:${C.ink};"><span style="white-space:nowrap;">${dollars(r.low)} &ndash;</span> <span style="white-space:nowrap;">${dollars(r.high)}</span>${plus}</td></tr>`
    : `<tr><td style="${labelStyle}">${label}</td>` +
      `<td align="right" class="total" style="font-family:${SERIF};font-size:30px;color:${C.ink};"><span style="white-space:nowrap;">${cad.format(lead.amount)}</span>${plus}</td></tr>`;
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;">` +
    `<tr><td style="padding:22px 24px 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td style="font-family:${SERIF};font-size:20px;color:${C.ink};">${title}${flooringsTag(o)}</td></tr></table></td></tr>` +
    `<tr><td style="padding:12px 24px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">` +
    `${figure}${breakdown}</table></td></tr>` +
    `<tr><td style="padding:14px 24px 20px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.muted};">${ON_PAGE("What&rsquo;s included")}</td></tr>` +
    `</table></td></tr></table>`
  );
}

/**
 * The copy as the email and text count options (Albert, 2026-11-26: the email should say an option comes in floorings to
 * choose from): each option offered in several floorings becomes one, priced from its lowest (its range from the lowest
 * low to the highest high on a preliminary), carrying how many floorings it comes in.
 */
export function emailView(copy: CustomerCopy): CustomerCopy {
  const entries = optionEntries(copy);
  if (entries.every((e) => e.members.length < 2)) return copy;
  return {
    ...copy,
    options: entries.map((e) => {
      const grp = e.members.map((i) => copy.options[i]);
      if (grp.length < 2) return grp[0];
      const low = grp.reduce((a, o) => (o.totals.subtotal < a.totals.subtotal ? o : a));
      const ranges = grp.map((o) => o.range).filter((r): r is NonNullable<typeof r> => !!r);
      const range = ranges.length
        ? {
            low: Math.min(...ranges.map((r) => r.low)),
            high: Math.max(...ranges.map((r) => r.high)),
            lowWithHst: Math.min(...ranges.map((r) => r.lowWithHst)),
            highWithHst: Math.max(...ranges.map((r) => r.highWithHst)),
          }
        : undefined;
      return { ...low, name: grp[0].name, recommended: grp[0].recommended, floorings: grp.length, ...(range ? { range } : {}) };
    }),
  };
}

const flooringsTag = (o: CopyOption) =>
  o.floorings
    ? ` <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;background:${C.cream};font-family:${SANS};font-size:11px;color:${C.accentDeep};font-weight:600;vertical-align:2px;">${o.floorings} floorings to choose from</span>`
    : "";

/** The line under the email's prices that sends the customer to the page for the rest (2026-10-31). */
const ON_PAGE = (what: string) => `${what}, the materials and the payment schedule are on your quote page.`;

/** Two or more options (three or more 2026-10-24, two since 2026-10-31): one card listing each option's name and its price before HST. */
function optionList(copy: CustomerCopy): string {
  const prelim = copy.basis === "Preliminary";
  const rows = copy.options
    .map((o, i) => {
      const lead = leadPrice(copy, o.totals);
      const price = o.range ? `${dollars(o.range.low)} &ndash; ${dollars(o.range.high)}` : `${o.floorings ? "from " : ""}${cad.format(lead.amount)}`;
      const badge = o.recommended
        ? ` <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;background:${C.cream};font-family:${SANS};font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:${C.accentDeep};font-weight:600;vertical-align:2px;">Recommended</span>`
        : "";
      const name = `<span style="color:${C.muted};font-size:13px;">${isSplit(copy) ? `${scopeOf(o)} &middot; ` : ""}Option ${i + 1}</span><br>${esc(o.name)}${badge}${flooringsTag(o)}`;
      // A range is two figures: it goes under the name, so a phone never squeezes the name into a narrow column (2026-10-31).
      if (o.range)
        return (
          `<tr><td colspan="2" style="padding:13px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${C.ink};">${name}<br>` +
          `<span style="display:inline-block;padding-top:6px;font-family:${SERIF};font-size:20px;color:${C.ink};white-space:nowrap;">${price}</span>` +
          `<span style="font-family:${SANS};font-size:12px;color:${C.muted};"> ${esc(lead.tag)}</span></td></tr>`
        );
      return (
        `<tr><td style="padding:13px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${C.ink};">${name}</td>` +
        `<td align="right" valign="bottom" style="padding:13px 0;border-bottom:1px solid ${C.hair};white-space:nowrap;">` +
        `<span style="font-family:${SERIF};font-size:20px;color:${C.ink};">${price}</span>` +
        `<span style="font-family:${SANS};font-size:12px;color:${C.muted};"> ${esc(lead.tag)}</span></td></tr>`
      );
    })
    .join("");
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;">` +
    `<tr><td style="padding:22px 24px 4px;font-family:${SERIF};font-size:20px;color:${C.ink};">Your ${copy.options.length} options</td></tr>` +
    `<tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr>` +
    `<tr><td style="padding:14px 24px 20px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.muted};">${isRange(copy) ? "Estimated ranges. " : prelim ? "Rough prices. " : ""}${ON_PAGE("What each option includes")}</td></tr>` +
    `</table></td></tr></table>`
  );
}

function steps(items: [string, string][]): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">` +
    items
      .map(
        ([title, text], i) =>
          `<tr><td valign="top" width="40" style="padding:0 16px 18px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
          `<td align="center" width="32" height="32" bgcolor="${C.cream}" style="border-radius:999px;font-family:${SERIF};font-size:15px;color:${C.accentDeep};line-height:32px;">${i + 1}</td></tr></table></td>` +
          `<td valign="top" style="padding:0 0 18px;"><p style="margin:0 0 2px;font-family:${SANS};font-size:15px;font-weight:600;color:${C.ink};">${title}</p>` +
          `<p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.55;color:${C.body};">${text}</p></td></tr>`,
      )
      .join("") +
    `</table>`
  );
}

/** The frame every quote email shares: paper, the cream band with the logo, the white card, the letterhead footer. */
function frame(copy: Pick<CustomerCopy, "company">, title: string, preheader: string, body: string): string {
  const co = copy.company;
  const logo = co.logoUrl
    ? `<img src="${esc(co.logoUrl)}" width="210" alt="${esc(co.name.toUpperCase())}" style="display:block;width:210px;max-width:100%;height:auto;margin:0 auto;font-family:${SERIF};font-size:22px;letter-spacing:.18em;color:${C.ink};">`
    : `<p style="margin:0;font-family:${SERIF};font-size:22px;letter-spacing:.18em;text-transform:uppercase;color:${C.accent};">${esc(co.name)}</p>`;
  const tel = co.phone ? `<a href="tel:${esc(co.phone.replace(/[^\d+]/g, ""))}" style="color:${C.muted};text-decoration:none;">${esc(co.phone)}</a>` : "";
  const site = co.website ? `<a href="${esc(/^https?:/.test(co.website) ? co.website : `https://${co.website}`)}" style="color:${C.muted};text-decoration:none;">${esc(co.website.replace(/^https?:\/\//, ""))}</a>` : "";
  const footerLines = [
    [co.address ? esc(co.address) : "", tel].filter(Boolean).join(" &nbsp;&middot;&nbsp; "),
    [site, co.email ? `<a href="mailto:${esc(co.email)}" style="color:${C.muted};text-decoration:none;">${esc(co.email)}</a>` : ""].filter(Boolean).join(" &nbsp;&middot;&nbsp; "),
  ].filter(Boolean);
  return (
    `<!doctype html><html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head>` +
    `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">` +
    `<title>${esc(title)}</title>` +
    `<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->` +
    `<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}table{border-collapse:collapse}img{border:0;line-height:100%;outline:none;text-decoration:none}` +
    `@media only screen and (max-width:620px){.wrap{width:100% !important}.pad{padding-left:22px !important;padding-right:22px !important}.h1{font-size:26px !important}.total{font-size:26px !important}}</style></head>` +
    `<body style="margin:0;padding:0;background:${C.page};">` +
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;color:${C.page};">${esc(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};"><tr><td align="center" style="padding:32px 12px 48px;">` +
    `<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->` +
    `<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">` +
    `<tr><td align="center" bgcolor="${C.cream}" style="background:${C.cream};border-radius:18px 18px 0 0;padding:30px 40px 26px;">${logo}</td></tr>` +
    `<tr><td style="height:1px;line-height:1px;font-size:1px;background:${C.hair};">&nbsp;</td></tr>` +
    `<tr><td bgcolor="${C.card}" style="background:${C.card};border-radius:0 0 18px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${body}<tr><td style="padding:0 0 8px;"></td></tr></table></td></tr>` +
    `<tr><td style="padding:28px 24px 0;" align="center">` +
    `<p style="margin:0 0 6px;font-family:${SERIF};font-size:15px;letter-spacing:.2em;text-transform:uppercase;color:${C.ink};">${esc(co.name)}</p>` +
    (footerLines.length ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:12px;line-height:1.7;color:${C.muted};">${footerLines.join("<br>")}</p>` : "") +
    `<p style="margin:0;font-family:${SANS};font-size:11px;line-height:1.6;color:${C.faint};">You&rsquo;re receiving this because you asked ${esc(co.name)} for a quote. Reply to this email and it reaches us directly.</p>` +
    `</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`
  );
}

/**
 * The payment schedule in words, from the frozen schedule (2026-10-27): each stage, when it is due
 * and how it is paid, then what the deposit does. Albert, the same day: "Nothing is finalized until a
 * deposit is made… the date you request is locked in for you" (the PM sets the date).
 */
export function paymentWords(o: CopyOption): string {
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const phrase = (s: CopyStage, i: number) => {
    const what =
      s.kind === "balance"
        ? i === 0
          ? "payment in full"
          : "the balance"
        : s.kind === "materials"
          ? `${i === 0 ? "a deposit" : lower(s.label)} of ${s.amount !== null ? cad.format(s.amount) : "the material's price"} ${MATERIAL_PURPOSE}`
          : s.kind === "amount" && s.amount !== null
            ? `${cad.format(s.amount)} ${lower(s.label)}`
            : s.kind === "topUp"
              ? i === 0
                ? s.amount !== null ? `a deposit of ${cad.format(s.amount)}` : `a ${s.target ?? ""}% deposit`
                : `the rest of the deposit${s.amount !== null ? `, ${cad.format(s.amount)}` : ` (up to ${s.target ?? ""}% in all)`}`
              : s.kind === "upTo" && s.amount === null
                ? `the ${lower(s.label)} (up to ${s.target ?? ""}% in all)`
                : `${s.pct ?? ""}% ${i === 0 ? "deposit" : lower(s.label)}`;
    const when = s.when ? ` ${lower(s.when).replace(/, for your materials.*$/, "")}` : "";
    const how = payWords(s.pay);
    return `${what}${when}${how ? `, ${how}` : ""}`;
  };
  // A top-up the material already covered is left out (2026-11-05).
  const parts = stagesOf(o).filter(shownStage).map(phrase);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join("; ")}; and ${parts.at(-1)}` : parts[0];
  // Paid on completion (2026-11-28): nothing up front, so no deposit sentence.
  if (paidOnCompletion(stagesOf(o))) return `${list.charAt(0).toUpperCase()}${list.slice(1)}. Nothing is due until the work is done.`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)}. Nothing is final until the deposit is in; once it is, your materials are ordered and your date is locked in.`;
}

export function emailMessage(
  sent: CustomerCopy,
  to: { contactId: string; firstName: string | null; link: string },
  sender: Sender | null = null,
  options: { emailFrom?: string | null; booking?: { inStore: string; inHome: string } | null; acceptOnline?: boolean } = {},
): GhlMessage {
  // An option offered in several floorings is one option in the email, "from" its lowest (2026-11-26).
  const copy = emailView(sent);
  const hi = greetingName(to.firstName);
  const prelim = copy.basis === "Preliminary";
  // Online acceptance (2026-10-27): a measured quote says to accept it on the page once it is switched on.
  const online = !prelim && options.acceptOnline === true;
  // Paid on completion (2026-11-28): every option on it has nothing up front, so the steps ask for no deposit.
  const noDeposit = copy.options.length > 0 && copy.options.every((o) => paidOnCompletion(stagesOf(o)));
  const several = copy.options.length > 1;
  const phrase = kindPhrase(copyKind(copy), false); // "flooring and stairs quote"
  const what = phrase.replace(/ quote$/, "");
  const noun = prelim ? "estimate" : "quote";
  const subject = `Your ${prelim ? `${what} estimate` : phrase} ${copy.quoteNumber} from ${copy.company.name}`;
  // Every amount leads before HST (2026-10-24); with several options, the lowest.
  const leads = copy.options.map((o) => leadPrice(copy, o.totals));
  const low = leads.reduce((a, b) => (b.amount < a.amount ? b : a));
  // A preliminary's range (2026-10-27): its low end for "from", the whole range for one option.
  const ranged = isRange(copy);
  const r0 = copy.options[0].range;
  const lowEnd = ranged ? Math.min(...copy.options.map((o) => o.range?.low ?? leadPrice(copy, o.totals).amount)) : low.amount;
  // Flooring and stairs (2026-10-28): each scope's price on its own, never one "from" across both.
  const split = isSplit(copy);
  // A measured quote's preheader (the line an inbox shows under the subject) names no price (Albert, 2026-11-22),
  // like its text: the price is inside, so the customer opens the quote page.
  const until = copy.validUntil ? ` · good until ${longDate(copy.validUntil)}` : "";
  const preheader = !prelim
    ? `${split ? "Flooring and stairs, side by side" : several ? `${copy.options.length} options, side by side` : "Your price and payment schedule"}, ready to view${until}`
    : split
    ? `${scopeLeads(copy, (n) => cad.format(n)).map((x) => `${x.scope} ${x.phrase}`).join(" · ")}${copy.validUntil ? ` · good until ${longDate(copy.validUntil)}` : ""}`
    : several
    ? `${copy.options.length} options to look at, from as low as ${ranged ? dollars(lowEnd) : cad.format(lowEnd)} ${low.tag}${copy.validUntil ? ` · good until ${longDate(copy.validUntil)}` : ""}`
    : r0
      ? `Estimated range ${rangeText(r0.low, r0.high)} ${leads[0].tag}`
      : `${prelim ? "Rough total" : "Total"} ${cad.format(leads[0].amount)} ${leads[0].tag}${copy.validUntil ? ` · good until ${longDate(copy.validUntil)}` : ""}`;

  const headline = `${hi ? `Hi ${esc(hi)}, your` : "Your"} ${esc(what === "quote" ? "" : what).trim()} ${noun} is ready.`.replace(/\s+/g, " ");
  // A preliminary always goes before anyone has measured (Albert, 2026-10-27: a preliminary is solely a
  // quote before a visit or measurement; one sent after a measure is a measured quote), so it opens
  // generically. The "we've been to the home" switch (2026-10-24) is gone. Since 2026-10-27 it is a range.
  // Several options (2026-10-31): the count and the lowest price, so the customer opens the page to compare.
  const lowest = `${ranged ? dollars(lowEnd) : cad.format(lowEnd)} ${esc(low.tag)}`;
  const intro = prelim && several && !split
    ? `Thanks for telling us about your project. ${severalWords(copy.options.length, lowest)}, based on what you&rsquo;ve described. ${ranged ? `${esc(rangeWhy(copy))} ` : ""}Once you&rsquo;ve picked a material and we&rsquo;ve measured, we confirm the final price.`
    : prelim && ranged
    ? `Thanks for telling us about your project. Here is a price range based on what you&rsquo;ve described. ${esc(rangeWhy(copy))} Once you&rsquo;ve picked a material and we&rsquo;ve measured, we confirm the final price.`
    : prelim
    ? `Thanks for telling us about your project. Here is a rough number based on what you&rsquo;ve described. Once you&rsquo;ve picked a material and we&rsquo;ve measured, we confirm the final price.`
    : split
      ? `Flooring and stairs are quoted side by side: take one option of each, or just one of them. Open the quote to see every detail and the payment schedule.`
    : several
      ? `${severalWords(copy.options.length, lowest)}. Open the quote to see every detail and the payment schedule.`
      : `Everything we talked about is in the quote, with the payment schedule. Open it to see the detail.`;

  // Albert, 2026-10-31: the email gives the price and sends them to the page for the rest. Several options:
  // one list of names and prices (from three since 2026-10-24, from two since 2026-10-31); one option: its price.
  const cards = row(several ? optionList(copy) : optionCard(copy.options[0], copy), "0 40px 16px");
  // The bundle discount's one line under the cards (Albert, 2026-11-30: "Yes"); the text message carries none.
  const bundleLine = prelim ? null : bundleEmailLine(offeredBundle(sent));
  // The PDF is never attached (Albert, 2026-10-27): an attachment is a copy we can never see opened. When the
  // sender offers it, it is downloaded from the quote page; otherwise the page has no PDF and the email says nothing.
  const under = [
    offersPdf(copy) ? "You can download a PDF from the quote page." : "",
    copy.validUntil ? `This ${noun} is good until <b style="color:${C.ink};font-weight:600;">${esc(longDate(copy.validUntil))}</b>.` : prelim ? "The link doesn&rsquo;t expire." : "",
  ]
    .filter(Boolean)
    .join(" ");
  // A step's own link (2026-10-23): the in-store calendar on the showroom step, the in-home one on the measurement step.
  const stepLink = (href: string | undefined, label: string) => (href ? ` <a href="${esc(href)}" style="color:${C.accent};font-weight:600;text-decoration:none;white-space:nowrap;">${label}&nbsp;&rarr;</a>` : "");
  const next: [string, string][] = prelim
    ? [
        ["Visit the showroom", `See and feel the samples in person. Fifteen minutes is usually enough to narrow it to two or three.${stepLink(options.booking?.inStore, "Book a showroom visit")}`],
        ["We measure and confirm", `A measured quote replaces this estimate, with the exact ${what.includes("stair") && !what.includes("flooring") ? "scope" : "square footage"} and your chosen material.${stepLink(options.booking?.inHome, "Book a measurement")}`],
        ["Pick a date", "Most projects start within two to three weeks of a confirmed quote."],
      ]
    : online
      ? [
          ["Accept online", `${several ? "Open the quote, pick your option" : "Open the quote"} and press Accept. You&rsquo;ll get the accepted quote and the ${noDeposit ? "payment" : "deposit"} details straight away.`],
          noDeposit
            ? ["We set your date", "We call you to set your start date. Nothing is due until the work is done."]
            : ["Send the deposit", "Nothing is final until it&rsquo;s in. Once it is, your materials are ordered and your date is locked in."],
          ["Install", "We confirm the crew&rsquo;s arrival the day before they start."],
        ]
      : [
          [several ? "Choose an option" : "Say yes", several ? "Reply with the one you want, or tell us if you&rsquo;d like a mix." : "Reply to this email, or call us, and we hold your dates."],
          noDeposit
            ? ["We hold your dates", "Once you say yes, your start date is yours and the material is ordered. Nothing is due until the work is done."]
            : ["We hold your dates", "Once the deposit is in, your start date is yours and the material is ordered."],
          ["Install", "We confirm the crew&rsquo;s arrival the day before they start."],
        ];
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const ask = sender?.firstName ? ` Ask for ${esc(sender.firstName)}.` : "";
  const phone = copy.company.phone ? ` or call <a href="tel:${esc(copy.company.phone.replace(/[^\d+]/g, ""))}" style="color:${C.ink};">${esc(copy.company.phone)}</a>` : "";

  const body =
    row(
      (prelim ? prelimTag("Preliminary estimate") : eyebrow(`Quote${copy.version !== null ? ` &middot; version ${copy.version}` : ""}`)) +
        `<p style="margin:-2px 0 14px;font-family:${SANS};font-size:12px;color:${C.muted};letter-spacing:.04em;">${esc(copy.quoteNumber)} &middot; ${esc(longDate(copy.sentOn))}</p>` +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};letter-spacing:-.01em;">${headline}</h1>` +
        para(intro),
      "40px 40px 24px",
    ) +
    cards +
    (bundleLine ? row(para(`<b style="color:${C.ink};font-weight:600;">${esc(bundleLine)}</b>`, 15, C.body, "0"), "0 40px 16px") : "") +
    row(button(online ? (several ? "Compare and accept" : `View and accept your ${noun}`) : several ? `View and compare your ${noun}` : `View your ${noun}`, to.link), "12px 40px 10px") +
    row(para(under, 13, C.muted, "0", "text-align:center;"), "0 40px 8px") +
    // No payment schedule in the email (Albert, 2026-11-26: "Emails should not show any payment plans on sent quotes...
    // It should only show on the link"): it follows the options the customer picks there.
    hairline("28px 40px") +
    row(eyebrow("What happens next") + steps(next), "0 40px 6px") +
    // The step's own "Book a showroom visit" link is the one way to book (2026-10-27): the separate
    // "Book an in-store visit" button under the steps said the same thing twice and is gone.
    hairline("0 40px 28px") +
    row(para(`Questions? Reply to this email${phone}.${ask}`, 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));

  // An explicit `emailFrom` wins, null included (the send's retries pass the bare address, then none).
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  return {
    type: "Email",
    contactId: to.contactId,
    subject,
    html: frame(copy, subject, preheader, body),
    ...(from ? { emailFrom: from } : {}),
  };
}

/**
 * A company file on its way (2026-12-07): its title, and the lasting address the attachment is fetched from. A Product
 * Specs picture (2026-12-07) says so, so the email never calls it a PDF; no format means a PDF.
 */
export type AttachedFile = { title: string; url: string; picture?: boolean };

/**
 * Company files on their own (Albert, 2026-12-07: "a button that will email out to the contact selected files";
 * vault `05_decisions/2026-12-07-quote-email-company-files`): the documents picked, attached as PDFs, a list of them,
 * the sender's optional note, and how to reach us. Always from the office, signed by the company, the person sending cc'd
 * (Albert, 2026-12-07: "yes go with that"): a condo board or property manager it is forwarded to replies to the shared
 * inbox, and no staff address travels with it. A stated exception to "sent from the person signed in" (2026-11-04), like
 * payment requests. Every way the files go uses this one email: the ⋯ popup, the Send card (after the quote's) and Accept.
 */
export function companyFilesEmailMessage(
  co: Pick<CustomerCopy, "company">,
  files: readonly AttachedFile[],
  to: { contactId: string; firstName: string | null },
  options: { emailFrom?: string | null; cc?: string[]; note?: string | null; quoteNumber?: string | null; withQuote?: boolean } = {},
): GhlMessage {
  const company = co.company;
  const hi = greetingName(to.firstName);
  const titles = files.map((f) => f.title);
  // Ticked on the Send card, they follow the quote as their own email (Albert, 2026-12-07: "easy for clients to forward
  // the email without the quote information"): nobody asked, so "our documents"; and no quote number, nothing about the quote.
  const asked = !options.withQuote;
  const subject = titles.length > 2 ? `${company.name}: ${asked ? "the documents you asked for" : "our documents"} (${titles.length})` : `${company.name}: ${titles.join(" and ")}`;
  // All PDFs reads as before; once a picture is among them (a Product Specs JPG, 2026-12-07), just "attached".
  const allPdf = files.every((f) => !f.picture);
  const preheader = `${titles.length > 2 ? `${titles.length} documents` : titles.join(" and ")}, attached${allPdf ? ` as PDF${titles.length > 1 ? "s" : ""}` : ""}.`;
  const list = files
    .map((f) => `<tr><td style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${C.ink};font-weight:600;">${esc(f.title)}</td><td align="right" style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:13px;color:${C.muted};white-space:nowrap;">${f.picture ? "Picture" : "PDF"} attached</td></tr>`)
    .join("");
  const note = options.note?.trim();
  const signoff = `The ${esc(company.name)} team`;
  const phone = company.phone ? ` or call <a href="tel:${esc(company.phone.replace(/[^\d+]/g, ""))}" style="color:${C.ink};">${esc(company.phone)}</a>` : "";
  const body =
    row(
      eyebrow(`Documents${asked && options.quoteNumber ? ` &middot; ${esc(options.quoteNumber)}` : ""}`) +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};letter-spacing:-.01em;">${hi ? `Hi ${esc(hi)}, here` : "Here"} ${asked ? `${titles.length > 1 ? "are the documents" : "is the document"} you asked for` : `${titles.length > 1 ? "are our company documents" : "is our company document"}`}.</h1>` +
        para(`${titles.length > 1 ? "They&rsquo;re" : "It&rsquo;s"} attached to this email${allPdf ? ` as ${titles.length > 1 ? "PDFs" : "a PDF"}` : ""}.`),
      "40px 40px 16px",
    ) +
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${list}</table>`, "0 40px 20px") +
    (note ? row(para(esc(note).replace(/\n/g, "<br>"), 16, C.body, "0"), "0 40px 20px") : "") +
    hairline("8px 40px 28px") +
    row(para(`Need anything else? Reply to this email${phone}.`, 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : (officeFromAttempts(company.email)[0] ?? null);
  const cc = options.cc ?? [];
  return {
    type: "Email",
    contactId: to.contactId,
    subject,
    html: frame(co, subject, preheader, body),
    attachments: files.map((f) => f.url),
    ...(from ? { emailFrom: from } : {}),
    ...(cc.length ? { emailCc: cc } : {}),
  };
}

/**
 * The text (2026-10-22): who is texting, the one number they care about, the link on its own
 * line, how to reply. Straight apostrophes on purpose: one curly quote or emoji switches the
 * whole message to UCS-2 and halves each segment.
 */
export function smsMessage(sent: CustomerCopy, to: { contactId: string; firstName: string | null; link: string }, sender: Sender | null = null): GhlMessage {
  const copy = emailView(sent);
  const hi = greetingName(to.firstName);
  const prelim = copy.basis === "Preliminary";
  const several = copy.options.length > 1;
  const kind = kindPhrase(copyKind(copy), false).replace(/ quote$/, "");
  const whoFrom = sender?.firstName ? `it's ${sender.firstName} from ${copy.company.name}` : `it's ${copy.company.name}`;
  // Every amount before HST, "+ HST" after it (2026-10-24); with several options, the lowest (lowestLead, below).
  const leads = copy.options.map((o) => leadPrice(copy, o.totals));
  const money = (n: number) => (Number.isInteger(n) ? `$${n.toLocaleString("en-CA")}` : cad.format(n));
  const first = hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`;
  // Layout (Albert, 2026-10-24): the news, a blank line, "See the full details here:" with the link on
  // its own line, a blank line, how to reply. No phone number: the reply goes to the same thread.
  const r0 = copy.options[0].range;
  // Flooring and stairs (2026-10-28): each scope's price on its own, " to " for a range (GSM-7).
  const split = isSplit(copy);
  const scopeWords = scopeLeads(copy, money, " to ").map((x) => `${x.scope.toLowerCase()} ${x.phrase}`).join(", ");
  const lowest = lowestLead(copy);
  const fromWords = severalWords(copy.options.length, `${money(lowest.amount)} ${lowest.tag}`);
  const what = prelim && split
    ? `Thanks for telling us about your project. Your estimate: ${scopeWords}.`
    : prelim && several
    ? `Thanks for telling us about your project. ${fromWords}.`
    : prelim
    ? r0
      ? // A range (2026-10-27), with " to ": an en dash is not GSM-7.
        `Thanks for telling us about your project. Your ${kind === "quote" ? "" : `${kind} `}estimate is ${rangeText(r0.low, r0.high, " to ")} ${leads[0].tag}.`
      : `Thanks for telling us about your project. Your rough ${kind === "quote" ? "" : `${kind} `}estimate is ${money(leads[0].amount)} ${leads[0].tag}.`
    : // A measured quote's text never states a price (Albert, 2026-11-22): the price is behind the link, so the
      // customer opens the page, the open is tracked and the next-day call follows (src/lib/followup/plan.ts).
      `Your ${kind === "quote" ? "" : `${kind} `}quote is ready${several && !split ? `, with ${copy.options.length} options side by side` : ""}${copy.validUntil ? `, good until ${shortDate(copy.validUntil)}` : ""}.`;
  const close = prelim
    ? several && !split
      ? `Each option shows its ${isRange(copy) ? "price range" : "rough price"}. Any questions, just reply.`
      : r0 || (split && isRange(copy))
      ? "The final price should land in that range. Any questions, just reply."
      : "We confirm the price once we've measured. Any questions, just reply."
    : several
      ? "Reply here with the one you'd like, or with any questions."
      : "Reply here if anything needs changing.";
  const lead = prelim ? "See the full details here:" : "See your price and the full details here:";
  return { type: "SMS", contactId: to.contactId, message: `${first} ${what}\n\n${lead}\n${to.link}\n\n${close}` };
}

/**
 * The words for several options (Albert, 2026-10-31: "There are multiple options for you to take a look
 * at, from as low as" the lowest): the count, and the lowest price before HST (a range's low end).
 */
export function severalWords(count: number, lowest: string): string {
  return `There are ${count} options for you to take a look at, from as low as ${lowest}`;
}

/** The lowest price any option leads with: a range's low end, else its price before HST. */
function lowestLead(copy: CustomerCopy): { amount: number; tag: string; ranged: boolean } {
  const all = copy.options.map((o) => ({ amount: o.range?.low ?? leadPrice(copy, o.totals).amount, tag: leadPrice(copy, o.totals).tag, ranged: !!o.range }));
  return all.reduce((a, b) => (b.amount < a.amount ? b : a));
}

/** "Nov 21" for a text. */
function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "short", day: "numeric" });
}

/* ---------- after the yes (2026-10-27) ---------- */

/**
 * Where the deposit goes and how, in the customer's words; never says why a stage is paid the way it is. Cash and in
 * store since 2026-11-05 (Albert: with no HST "only cash. So instructions and wordings should reflect"; the rest of a
 * material deposit is "in-store but implying it is cash"). `showroom` is the letterhead's address, when set.
 */
export function depositHow(deposit: Pick<CopyStage, "pay">, ctx: { etransfer: string; quoteNumber: string; showroom?: string | null }): string {
  const at = ctx.showroom ? `our showroom, ${ctx.showroom.replace(/\s*\n\s*/g, ", ")}` : "our showroom";
  if (deposit.pay === "onsite") return "Hand it to your project manager on site.";
  if (deposit.pay === "cashOnsite") return "Pay it in cash to your project manager on site.";
  if (deposit.pay === "cash") return `Pay it in cash at ${at}, and mention ${ctx.quoteNumber}.`;
  if (deposit.pay === "instore") return `Pay it in store at ${at}, and mention ${ctx.quoteNumber}.`;
  return `Send it by e-transfer to ${ctx.etransfer} and put ${ctx.quoteNumber} in the message.`;
}

/**
 * The stages that make up the deposit (2026-11-05): the first, and the rest of the deposit right after it when the
 * material did not reach it. A part that comes to nothing is left out.
 */
export function depositParts(stages: CopyStage[]): CopyStage[] {
  const [first, ...rest] = stages;
  if (!first) return [];
  const topUps: CopyStage[] = [];
  for (const s of rest) {
    if (s.kind !== "topUp") break;
    topUps.push(s);
  }
  const parts = [first, ...topUps].filter(shownStage);
  return parts.length ? parts : [first];
}

/** The deposit in dollars: its parts added up. */
export const depositAmount = (stages: CopyStage[]): number => round2(depositParts(stages).reduce((a, s) => a + (s.amount ?? 0), 0));

/** How to pay a deposit in two parts, as one sentence per part: "$1,000.00 for your materials: Send it by e-transfer…". */
export function depositSteps(stages: CopyStage[], ctx: { etransfer: string; quoteNumber: string; showroom?: string | null }): string[] {
  const parts = depositParts(stages);
  if (parts.length < 2) return [depositHow(parts[0] ?? { pay: null }, ctx)];
  return parts.map((s) => `${cad.format(s.amount ?? 0)} ${s.kind === "materials" ? MATERIAL_PURPOSE : s.kind === "topUp" ? "for the rest of your deposit" : `for the ${s.label.toLowerCase()}`}: ${depositHow(s, ctx)}`);
}

/**
 * The email that goes out the moment a quote is accepted (Albert, 2026-10-27): it locks the deal in.
 * The stamped accepted PDF and the Project Expectations they ticked are attached; it is also the one
 * deposit request (GHL's own deposit text is switched off when this goes live), with the amount and
 * how to pay, and the rest of the schedule. The PM sets the date.
 */
export function acceptedEmailMessage(
  copy: CustomerCopy,
  a: Acceptance,
  to: { contactId: string; firstName: string | null; link: string; pdfUrl: string; termsUrl: string | null },
  ctx: { etransfer: string; acceptedWhen: string },
  sender: Sender | null = null,
  options: { emailFrom?: string | null } = {},
): GhlMessage {
  const hi = greetingName(to.firstName);
  const subject = `Accepted: your quote ${copy.quoteNumber} from ${copy.company.name}`;
  // The deposit may come in two parts (2026-11-05): the material by e-transfer and the rest of it in store.
  const how = { etransfer: ctx.etransfer, quoteNumber: copy.quoteNumber, showroom: copy.company.address };
  const deposit = depositAmount(a.stages);
  const payHow = depositSteps(a.stages, how);
  // Paid on completion (2026-11-28): nothing is due now; the one payment is the whole total when the work is done.
  const noDeposit = paidOnCompletion(a.stages);
  const preheader = noDeposit ? `Nothing is due today. Payment in full, ${cad.format(deposit)}, is due ${(a.stages[0]?.when ?? "on completion").toLowerCase()}.` : `Your deposit is ${cad.format(deposit)}. ${payHow.join(" ")}`;
  const cell = (t: string, right = false, strong = false) =>
    `<td${right ? ' align="right"' : ""} style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${strong ? C.ink : C.body};${strong ? "font-weight:600;" : ""}${right ? "white-space:nowrap;" : ""}">${t}</td>`;
  const what = [
    `<tr>${cell(esc(a.option.name), false, true)}${cell("", true)}</tr>`,
    ...a.addOns.map((x) => `<tr>${cell(`Added: ${esc(x.description)}`)}${cell(cad.format(x.amount), true)}</tr>`),
    `<tr>${cell("Price before HST")}${cell(cad.format(a.totals.subtotal), true)}</tr>`,
    `<tr>${cell(a.totals.hst ? "HST" : "HST not included")}${cell(a.totals.hst ? cad.format(a.totals.hst) : "", true)}</tr>`,
    `<tr>${cell("Total", false, true)}${cell(cad.format(a.totals.total), true, true)}</tr>`,
  ].join("");
  const card = (inner: string) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;"><tr><td style="padding:20px 24px;">${inner}</td></tr></table></td></tr></table>`;
  const stageRows = a.stages
    .filter(shownStage)
    .map((s, i) => `<tr>${cell(`${esc(s.label)}${stageNote(s) ? `<br><span style="font-size:13px;font-weight:400;color:${C.muted};">${esc(stageNote(s))}</span>` : ""}`, false, i === 0)}${cell(s.amount !== null ? cad.format(s.amount) : "", true, i === 0)}</tr>`)
    .join("");
  // The company files they ask for at Accept come in their own email from the office (Albert, 2026-12-07).
  const named = [to.pdfUrl ? "your accepted quote" : null, to.termsUrl ? "our Project Expectations" : null].filter((x): x is string => Boolean(x));
  const attached = named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : (named[0] ?? "");
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const who = sender?.firstName ? esc(sender.firstName) : "We";
  const body =
    row(
      eyebrow(`Accepted &middot; ${esc(copy.quoteNumber)}`) +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};">${hi ? `Thank you, ${esc(hi)}.` : "Thank you."} Your quote is accepted.</h1>` +
        para(`You accepted on ${esc(ctx.acceptedWhen)}.${attached ? ` ${attached.charAt(0).toUpperCase()}${attached.slice(1)} ${named.length > 1 ? "are" : "is"} attached.` : ""}`),
      "40px 40px 20px",
    ) +
    row(card(`<p style="margin:0 0 6px;font-family:${SERIF};font-size:20px;color:${C.ink};">What you accepted</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${what}</table>`), "0 40px 16px") +
    row(
      card(
        `<p style="margin:0 0 4px;font-family:${SANS};font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:${C.muted};">${noDeposit ? "Due on completion" : "Your deposit"}</p>` +
          `<p class="total" style="margin:0 0 10px;font-family:${SERIF};font-size:30px;color:${C.ink};">${cad.format(deposit)}</p>` +
          (noDeposit
            ? para(esc(`${a.stages[0]?.when ?? "On completion"}. Nothing is due today.`), 15, C.ink, "0 0 8px") + para(esc(payHow.join(" ")), 14, C.body, "0")
            : payHow.map((x) => para(esc(x), 15, C.ink, "0 0 8px")).join("") +
              para("Nothing is final until the deposit is in. Once it is, your materials are ordered and your date is locked in.", 14, C.body, "0")),
      ),
      "0 40px 16px",
    ) +
    row(button("View your accepted quote", to.link), "12px 40px 10px") +
    hairline() +
    row(eyebrow("Your payment schedule") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stageRows}</table>`) +
    hairline("22px 40px 28px") +
    row(
      eyebrow("What happens next") +
        steps([
          ...(noDeposit
            ? ([["We set your date", `${who} will call you to set your start date.`]] as [string, string][])
            : ([
                ["Send the deposit", "It secures your materials, so they don&rsquo;t go out of stock, and your dates."],
                ["We set your date", `${who} will call you to set your start date. Once the deposit is in, it&rsquo;s locked in.`],
              ] as [string, string][])),
          ["Install", "We confirm the crew&rsquo;s arrival the day before they start."],
        ]),
      "0 40px 6px",
    ) +
    hairline("0 40px 28px") +
    row(para("Questions? Reply to this email.", 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  const attachments = [to.pdfUrl, to.termsUrl].filter((u): u is string => Boolean(u));
  return { type: "Email", contactId: to.contactId, subject, html: frame(copy, subject, preheader, body), ...(attachments.length ? { attachments } : {}), ...(from ? { emailFrom: from } : {}) };
}

/**
 * The text after the yes: thanks, the deposit and how to pay it, the rest of the payment schedule, the link, all in
 * one text (Albert, 2026-11-22: "put the instructions into SMS form and send it out for the deposit and payment
 * schedule. This could be one SMS altogether along with the link"). GSM-7 only, like every quote text.
 */
export function acceptedSmsMessage(copy: CustomerCopy, a: Acceptance, to: { contactId: string; firstName: string | null; link: string }, ctx: { etransfer: string }, sender: Sender | null = null): GhlMessage {
  const hi = greetingName(to.firstName);
  const whoFrom = sender?.firstName ? `it's ${sender.firstName} from ${copy.company.name}` : `it's ${copy.company.name}`;
  const amount = cad.format(depositAmount(a.stages));
  const how = smsDepositHow(a.stages, { etransfer: ctx.etransfer, quoteNumber: copy.quoteNumber, showroom: copy.company.address });
  return {
    type: "SMS",
    contactId: to.contactId,
    // Paid on completion (2026-11-28): nothing is due now, so no deposit and no how-to-pay yet.
    message: paidOnCompletion(a.stages)
      ? `${hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`} Thank you for accepting quote ${copy.quoteNumber}! Nothing is due today: payment in full of ${amount} is due ${gsmPlain((a.stages[0]?.when ?? "on completion").toLowerCase())}. We'll call you to set your start date.\n\nYour accepted quote:\n${to.link}`
      : `${hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`} Thank you for accepting quote ${copy.quoteNumber}! Your deposit is ${amount}. ${how} Once it's in, your date is locked in.${smsSchedule(a.stages)}\n\nYour accepted quote:\n${to.link}`,
  };
}

/** Staff-typed words made safe for a GSM-7 text: curly quotes and dashes to plain ones, anything else outside it dropped. */
export const gsmPlain = (t: string): string =>
  t
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7e\n]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The payment schedule in a text (2026-11-22): one line per stage shown, "- Deposit: $1,234.00, on acceptance, by
 * e-transfer". Empty when the deposit is the only stage. The same stages, amounts and notes as the email's schedule.
 */
export function smsSchedule(stages: CopyStage[]): string {
  const shown = stages.filter(shownStage);
  if (shown.length < 2) return "";
  const lines = shown.map((s) => {
    const typed = gsmPlain(stageNote(s));
    const note = typed.charAt(0).toLowerCase() + typed.slice(1);
    const amount = s.amount !== null ? cad.format(s.amount) : s.kind === "balance" ? "the balance" : s.pct !== null ? `${s.pct}%` : "";
    return `- ${gsmPlain(s.label) || "Payment"}: ${[amount, note].filter(Boolean).join(", ")}`;
  });
  return `\n\nYour payment schedule:\n${lines.join("\n")}`;
}

/** The text's words for paying the deposit (2026-11-05: cash, in store, or in two parts). GSM-7 only. */
export function smsDepositHow(stages: CopyStage[], ctx: { etransfer: string; quoteNumber: string; showroom?: string | null }): string {
  // `it` is the money: "it" for the whole deposit, "$1,000.00" for one part of it.
  const one = (s: Pick<CopyStage, "pay">, it: string) =>
    s.pay === "onsite"
      ? `hand ${it} to your project manager on site`
      : s.pay === "cashOnsite"
        ? `pay ${it} in cash to your project manager on site`
        : s.pay === "cash"
          ? `pay ${it} in cash at our showroom`
          : s.pay === "instore"
            ? `pay ${it} in store at our showroom`
            : `e-transfer ${it} to ${ctx.etransfer} and put ${ctx.quoteNumber} in the message`;
  const parts = depositParts(stages);
  // What a material deposit is for (2026-11-22) as its own sentence, so it never reads as part of the address.
  if (parts.length < 2) return `Please ${one(parts[0] ?? { pay: null }, "it")}.${parts[0]?.kind === "materials" ? ` It is ${MATERIAL_PURPOSE}.` : ""}`;
  const [m, ...rest] = parts;
  const mAmount = cad.format(m.amount ?? 0);
  const why = m.kind === "materials" ? ` The ${mAmount} is ${MATERIAL_PURPOSE}.` : "";
  return `Please ${one(m, mAmount)}, and ${rest.map((x) => one(x, `the other ${cad.format(x.amount ?? 0)}`)).join(", and ")}.${why}`;
}

/* ---------- a change after acceptance (2026-10-27) ---------- */

/**
 * The email for a change (Albert, 2026-10-27: "verbal, sent for record"): the updated quote, with what
 * changed since they accepted at the top, the new total and the new schedule. There is no button to
 * approve it and no deadline: the Project Expectations say a change agreed in person or by phone is
 * confirmed by this message.
 */
export function changeEmailMessage(copy: CustomerCopy, to: { contactId: string; firstName: string | null; link: string }, sender: Sender | null = null, options: { emailFrom?: string | null } = {}): GhlMessage {
  const c = copy.change!;
  const o = copy.options[0];
  const hi = greetingName(to.firstName);
  const subject = `Your updated quote ${copy.quoteNumber} (change ${c.no}) from ${copy.company.name}`;
  const preheader = `As we discussed: the new total is ${cad.format(o.totals.total)}${o.totals.hst ? " with HST" : ""}.`;
  const cell = (t: string, right = false, strong = false) =>
    `<td${right ? ' align="right"' : ""} style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${strong ? C.ink : C.body};${strong ? "font-weight:600;" : ""}${right ? "white-space:nowrap;" : ""}">${t}</td>`;
  const signed = (n: number) => (Math.abs(n) < 0.005 ? "no change" : `${n > 0 ? "+" : "&minus;"}${cad.format(Math.abs(n))}`);
  const rows = [
    ...c.items.map((it) => `<tr>${cell(esc(changeLine(it)))}${cell("", true)}</tr>`),
    `<tr>${cell("Change, before HST", false, true)}${cell(signed(c.difference), true, true)}</tr>`,
    `<tr>${cell(`Total was ${cad.format(c.before.total)}, now`)}${cell(cad.format(o.totals.total), true, true)}</tr>`,
    // What has been paid and what is left (2026-10-31), when the payments could be read.
    ...(paidLeft(c, o.totals.total)
      ? [`<tr>${cell("Paid so far")}${cell(cad.format(paidLeft(c, o.totals.total)!.paid), true)}</tr>`, `<tr>${cell("Left to pay", false, true)}${cell(cad.format(paidLeft(c, o.totals.total)!.left), true, true)}</tr>`]
      : []),
  ].join("");
  const stages = stagesOf(o)
    .map((s, i) => (!shownStage(s) ? "" : `<tr>${cell(`${esc(s.label)}${stageNote(s) ? `<br><span style="font-size:13px;font-weight:400;color:${C.muted};">${esc(stageNote(s))}</span>` : ""}`)}${cell(s.amount !== null ? `${c.before.stages[i]?.amount != null && Math.abs((c.before.stages[i].amount ?? 0) - s.amount) > 0.004 ? `<span style="color:${C.muted};text-decoration:line-through;">${cad.format(c.before.stages[i].amount!)}</span> ` : ""}${cad.format(s.amount)}` : "", true)}</tr>`))
    .join("");
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const body =
    row(
      eyebrow(`Updated quote &middot; change ${c.no}`) +
        `<p style="margin:-2px 0 14px;font-family:${SANS};font-size:12px;color:${C.muted};letter-spacing:.04em;">${esc(copy.quoteNumber)} &middot; ${esc(longDate(copy.sentOn))}</p>` +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};">${hi ? `Hi ${esc(hi)}, here` : "Here"} is your updated quote.</h1>` +
        para(`As we discussed, here is what changed since ${esc(longDate(c.sinceOn))}. This is the record of the change; the full updated quote is on the page.`),
      "40px 40px 20px",
    ) +
    row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;"><tr><td style="padding:20px 24px;">` +
        `<p style="margin:0 0 6px;font-family:${SERIF};font-size:20px;color:${C.ink};">What changed</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>` +
        `</td></tr></table></td></tr></table>`,
      "0 40px 16px",
    ) +
    row(button("View your updated quote", to.link), "12px 40px 10px") +
    hairline() +
    // Each option the project is made of, with its own price (Albert, 2026-10-31: "all options should stay separate").
    (o.parts && o.parts.length > 1
      ? row(eyebrow("Your project, part by part") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${o.parts.map((p, i) => `<tr>${cell(`Part ${i + 1}: ${esc(p.name)}`)}${cell(`${cad.format(p.subtotal)} <span style="font-size:13px;font-weight:400;color:${C.muted};">before HST</span>`, true)}</tr>`).join("")}</table>`) + hairline()
      : "") +
    row(eyebrow("Your payment schedule") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stages}</table>` + para("The payment schedule is worked out on the new total; what you&rsquo;ve already paid counts toward it.", 13, C.muted, "10px 0 0")) +
    hairline("22px 40px 28px") +
    // Albert, 2026-11-23: the changes are taken as relayed and accepted; a dispute goes to the project manager at once.
    row(para(CHANGE_ACCEPTED_WORDS, 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  // Never an attachment (2026-10-27): the updated quote is on its page. Company files ticked on the Send card go as
  // their own email (Albert, 2026-12-07).
  return { type: "Email", contactId: to.contactId, subject, html: frame(copy, subject, preheader, body), ...(from ? { emailFrom: from } : {}) };
}

/** The text for a change: who, the new total, the link. GSM-7. */
export function changeSmsMessage(copy: CustomerCopy, to: { contactId: string; firstName: string | null; link: string }, sender: Sender | null = null): GhlMessage {
  const c = copy.change!;
  const hi = greetingName(to.firstName);
  const whoFrom = sender?.firstName ? `it's ${sender.firstName} from ${copy.company.name}` : `it's ${copy.company.name}`;
  const total = cad.format(copy.options[0].totals.total);
  return {
    type: "SMS",
    contactId: to.contactId,
    message: `${hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`} As we discussed, here is your updated quote ${copy.quoteNumber} (change ${c.no}). The new total is ${total}${copy.options[0].totals.hst ? " with HST" : ""}; the payments follow the new total, and what you've paid counts toward it.${paidLeft(c, copy.options[0].totals.total) ? ` Paid so far ${cad.format(paidLeft(c, copy.options[0].totals.total)!.paid)}, left to pay ${cad.format(paidLeft(c, copy.options[0].totals.total)!.left)}.` : ""}\n\nSee what changed:\n${to.link}\n\n${CHANGE_ACCEPTED_WORDS}`,
  };
}

/* ---------- send again (Albert, 2026-10-30) ---------- */

/**
 * Sending a quote's link again (Albert, 2026-10-30: "after sending a quote link WITHOUT a PDF, the client
 * requests for it. Can there be a send PDF button. Or a re-send quote?"). Same version, same link, same frozen
 * copy: nothing about the quote changes, it is not a new send (no status, date, follow-up tag or supersede).
 * `pdf` turns on Download PDF on their page, if it was off, and puts the PDF's link in the message. Still
 * never an attachment (2026-10-27): the link is the PDF.
 */
export type ResendInput = { channels: Channels; pdf: boolean };

export function parseResend(raw: unknown): ResendInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const ch = (r.channels ?? {}) as Record<string, unknown>;
  return { channels: { email: ch.email === true, sms: ch.sms === true }, pdf: r.pdf === true };
}

const RESENDABLE = ["Sent", "Accepted", "Won"];

/** Why it can't go again: a version still out with the customer, or one they accepted, by a channel the contact has. */
export function resendProblems(v: { status: string | null; validUntil: string | null }, input: ResendInput, to: { email: string | null; phone: string | null }, today: string): string[] {
  const out: string[] = [];
  // An accepted or won quote goes again too (2026-10-30), with its signed PDF; its good-until date no longer matters.
  if (!RESENDABLE.includes(v.status ?? "")) out.push("Only a quote that is out with the customer, accepted or won can be sent again.");
  else if (v.status === "Sent" && v.validUntil && today > v.validUntil) out.push("This quote's good-until date has passed, so its link no longer offers it. Send a new version instead.");
  if (!input.channels.email && !input.channels.sms) out.push("Choose email, text or both.");
  if (input.channels.email && !to.email) out.push("The GHL contact has no email.");
  if (input.channels.sms && !to.phone) out.push("The GHL contact has no phone number.");
  return out;
}

/**
 * What is being sent again (Albert, 2026-10-31): a quote out with the customer (preliminary or measured), the quote they
 * accepted, or a change after acceptance (the updated quote). Each says so in plain words: "Here's your accepted quote again."
 */
export type ResendKind = "quote" | "accepted" | "change";

export function resendKind(status: string | null, copy: { change?: unknown }): ResendKind {
  if (status === "Accepted" || status === "Won") return "accepted";
  return copy.change ? "change" : "quote";
}

const RESEND_WHAT: Record<ResendKind, string> = { quote: "quote", accepted: "accepted quote", change: "updated quote" };

type ResendTo = { contactId: string; firstName: string | null; link: string; pdfUrl: string | null; kind?: ResendKind };

/**
 * The email, kept short (Albert, 2026-10-31: "simpler, less bloated"): one line saying what it is, the button (the PDF's
 * first when asked for, then the quote online), and the sign-off. Nothing about the quote is restated: it is at the link.
 */
export function resendEmailMessage(copy: CustomerCopy, to: ResendTo, sender: Sender | null = null, options: { emailFrom?: string | null } = {}): GhlMessage {
  const hi = greetingName(to.firstName);
  const what = RESEND_WHAT[to.kind ?? "quote"];
  const subject = to.pdfUrl ? `Your ${what} ${copy.quoteNumber} as a PDF` : `Your ${what} ${copy.quoteNumber} again`;
  const line = `here&rsquo;s your ${what} again${to.pdfUrl ? ", with the PDF" : ""}.`;
  const preheader = `Here's your ${what} ${copy.quoteNumber} again.`;
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const body =
    row(
      eyebrow(esc(copy.quoteNumber)) +
        `<h1 class="h1" style="margin:0 0 8px;font-family:${SERIF};font-weight:400;font-size:28px;line-height:1.25;color:${C.ink};">${hi ? `Hi ${esc(hi)}, ${line}` : line.charAt(0).toUpperCase() + line.slice(1)}</h1>`,
      "40px 40px 8px",
    ) +
    (to.pdfUrl ? row(button("Download the PDF", to.pdfUrl), "8px 40px 8px") + row(button("View it online", to.link, false), "4px 40px 20px") : row(button(`View your ${what}`, to.link), "8px 40px 20px")) +
    row(para("Any questions, just reply.", 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  return { type: "Email", contactId: to.contactId, subject, html: frame(copy, subject, preheader, body), ...(from ? { emailFrom: from } : {}) };
}

/** The text: who, "here's your … again", the link (the PDF's first when asked for). GSM-7. */
export function resendSmsMessage(copy: CustomerCopy, to: ResendTo, sender: Sender | null = null): GhlMessage {
  const what = RESEND_WHAT[to.kind ?? "quote"];
  const hi = greetingName(to.firstName);
  const whoFrom = sender?.firstName ? `it's ${sender.firstName} from ${copy.company.name}` : `it's ${copy.company.name}`;
  const first = hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`;
  const message = to.pdfUrl
    ? `${first} Here's your ${what} ${copy.quoteNumber} again.\n\nPDF:\n${to.pdfUrl}\n\nOnline:\n${to.link}`
    : `${first} Here's your ${what} ${copy.quoteNumber} again:\n${to.link}`;
  return { type: "SMS", contactId: to.contactId, message };
}

/* ---------- the invoice or receipt (Albert, 2026-10-30) ---------- */

/**
 * The email carrying a won project's invoice or receipt: the total, what has been paid, what is left, and the
 * PDF **attached** (Albert, 2026-10-30: an invoice is a document customers file), with its link as well. The
 * second email allowed an attachment, after the acceptance email.
 */
export function billingEmailMessage(
  copy: CustomerCopy,
  doc: { title: "Invoice" | "Statement" | "Receipt"; number: string; total: number; paid: number; balance: number; credit: number; itemised?: boolean },
  to: { contactId: string; firstName: string | null; pdfUrl: string },
  sender: Sender | null = null,
  /** `attach` false (2026-11-28, R- documents): the link only, no PDF attached. */
  options: { emailFrom?: string | null; attach?: boolean } = {},
): GhlMessage {
  const hi = greetingName(to.firstName);
  const word = doc.title.toLowerCase();
  const attach = options.attach !== false;
  const subject = `Your ${word} ${doc.number} from ${copy.company.name} (${copy.quoteNumber})`;
  const left = doc.credit > 0 ? `a credit of ${cad.format(doc.credit)}` : doc.balance > 0 ? `${cad.format(doc.balance)} left to pay` : "paid in full";
  const preheader = doc.itemised === false ? `Total ${cad.format(doc.total)}, paid in full.` : `Total ${cad.format(doc.total)}, paid ${cad.format(doc.paid)}, ${left}.`;
  const cell = (t: string, right = false, strong = false) =>
    `<td${right ? ' align="right"' : ""} style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${strong ? C.ink : C.body};${strong ? "font-weight:600;" : ""}${right ? "white-space:nowrap;" : ""}">${t}</td>`;
  const rows = [
    `<tr>${cell("Total")}${cell(cad.format(doc.total), true)}</tr>`,
    // With the credit hidden (2026-10-31) the amount received isn't stated, only that it's paid in full.
    ...(doc.itemised === false ? [] : [`<tr>${cell("Paid so far")}${cell(cad.format(doc.paid), true)}</tr>`]),
    `<tr>${cell(doc.credit > 0 ? "Credit" : doc.balance > 0 ? "Balance owing" : "Paid in full", false, true)}${cell(cad.format(doc.credit > 0 ? doc.credit : doc.balance), true, true)}</tr>`,
  ].join("");
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const body =
    row(
      eyebrow(`${esc(doc.title)} &middot; ${esc(doc.number)}`) +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};">${hi ? `Hi ${esc(hi)}, here` : "Here"} is your ${word}.</h1>` +
        para(
          doc.itemised === false
            ? `For your project, quote ${esc(copy.quoteNumber)}. ${attach ? "It&rsquo;s attached as a PDF" : "Download it with the button below"}, as your record that the project is paid in full.`
            : `For your project, quote ${esc(copy.quoteNumber)}. ${attach ? "It&rsquo;s attached as a PDF" : "Download it with the button below"}, with every payment we&rsquo;ve received so far.`,
        ),
      "40px 40px 16px",
    ) +
    row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;"><tr><td style="padding:20px 24px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table></td></tr></table>`,
      "0 40px 16px",
    ) +
    row(button(`Download your ${word}`, to.pdfUrl), "12px 40px 10px") +
    hairline("22px 40px 28px") +
    row(para("Any questions, just reply to this email.", 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  return { type: "Email", contactId: to.contactId, subject, html: frame(copy, subject, preheader, body), ...(attach ? { attachments: [to.pdfUrl] } : {}), ...(from ? { emailFrom: from } : {}) };
}

/* ---------- payment requests (2026-11-27) ---------- */

/**
 * What a payment request says (Albert, 2026-11-27; vault 05_decisions/2026-11-27-quote-payment-request-buttons-and-auto-
 * second). The wording is tentative: requests go to the sender's own contact, marked Test, until Settings' "Payment
 * requests go to customers" is on. `due` is worked out on the server from the contract's plan and the payments.
 */
export type PaymentAsk = {
  /** "ready" (2026-11-27): the automatic reminder on a two-installment plan, the final to have ready, not due yet. */
  /** "deposit" (2026-11-28): the automatic reminder that the deposit isn't in yet. */
  kind: "second" | "final" | "ready" | "deposit";
  /** On a deposit reminder: the Confirmed Start Date, when Notion has it (YYYY-MM-DD). */
  startsOn?: string | null;
  /** On a second-payment request: the deposit isn't all in either (2026-11-28), so the words name both. */
  depositToo?: boolean;
  /** How many payments are in so far (2026-11-28: "Total paid so far: XXXXX (# payments)"). */
  count?: number;
  /** On a "ready" reminder: the day the project should finish, when Notion has it (YYYY-MM-DD). */
  endsOn?: string | null;
  /**
   * On a final request (2026-12-01, `finalAsk()`): behind on the second payment, with an open work order (only the
   * behind amount asked, the rest held) or without one (both shown, both due now). Absent when up to date.
   */
  final?: { case: "workOrder" | "behind"; behind: number; held: number } | null;
  /** What is asked for now. */
  due: number;
  total: number;
  paid: number;
  /** How the stage is paid (its Pay), for the how-to-pay sentence; null = e-transfer. */
  pay: CopyStage["pay"];
  /** The invoice or receipt, attached to the final request. */
  doc: { title: "Invoice" | "Statement" | "Receipt"; number: string; pdfUrl: string } | null;
  /** Marked Test, for whom it would have gone to (and who would have been cc'd). */
  testFor: string | null;
};

const startWords = (ask: PaymentAsk) => (ask.startsOn ? ` Your start date is ${longDate(ask.startsOn)}.` : "");

const askLead = (ask: PaymentAsk) =>
  ask.kind === "deposit"
    ? `We haven't received your deposit of ${cad.format(ask.due)} yet. It secures your materials and your start date.${startWords(ask)}`
    : ask.kind === "second"
    ? ask.depositToo
      ? `Your project is under way. As set out in your payment plan, your deposit and second payment are due now: ${cad.format(ask.due)}.`
      : `Your project is under way. As set out in your payment plan, your second payment of ${cad.format(ask.due)} is due now.`
    : ask.kind === "ready"
      ? `Your project is under way. Your final payment of ${cad.format(ask.due)} will be due when we finish${ask.endsOn ? `, which we expect on ${longDate(ask.endsOn)}` : ""}. Nothing is due today; this is just so it's ready.`
      : ask.final?.case === "workOrder"
        ? `We see you have an open work order, and we're looking after it: it's being reviewed and scheduled now. Your ${behindNoun(ask)} of ${cad.format(ask.final.behind)} hasn't come in yet, so please bring that up to date. The last ${cad.format(ask.final.held)} stays as your final payment, due once the work order is complete and you're happy with everything.`
        : ask.final?.case === "behind"
          ? `Your project is complete, thank you for choosing us! You're behind on a payment: your ${behindNoun(ask)} of ${cad.format(ask.final.behind)} is still outstanding. Your final payment of ${cad.format(ask.final.held)} is also due now, for ${cad.format(ask.due)} in total. If anything still needs our attention, just let us know.`
          : `Your project is complete. Thank you for choosing us! The balance of ${cad.format(ask.due)} is now due.`;

/** What a final request that is behind names (2026-12-01): the second payment, or the deposit and second payment. */
const behindNoun = (ask: PaymentAsk) => (ask.depositToo ? "deposit and second payment" : "second payment");

export function paymentRequestEmailMessage(copy: CustomerCopy, ask: PaymentAsk, to: { contactId: string; firstName: string | null }, ctx: { etransfer: string }, sender: Sender | null = null, options: { emailFrom?: string | null; cc?: string[]; attach?: boolean } = {}): GhlMessage {
  const hi = greetingName(to.firstName);
  const noun = ask.kind === "deposit" ? "deposit" : ask.kind === "second" || ask.final?.case === "workOrder" ? (ask.depositToo ? "deposit and second payment" : "second payment") : "final payment";
  const test = ask.testFor ? `[Test for ${ask.testFor}] ` : "";
  const subject = ask.kind === "ready" ? `${test}Your final payment for ${copy.quoteNumber}, ${copy.company.name}: due when we finish` : `${test}Your ${noun} for ${copy.quoteNumber}, ${copy.company.name}`;
  const preheader = ask.kind === "ready" ? `${cad.format(ask.due)} due when we finish. Nothing is due today.` : `${cad.format(ask.due)} due now. Total ${cad.format(ask.total)}, paid so far ${cad.format(ask.paid)}.`;
  const how = depositHow({ pay: ask.pay }, { etransfer: ctx.etransfer, quoteNumber: copy.quoteNumber, showroom: copy.company.address });
  const cell = (t: string, right = false, strong = false) =>
    `<td${right ? ' align="right"' : ""} style="padding:9px 0;border-bottom:1px solid ${C.hair};font-family:${SANS};font-size:15px;color:${strong ? C.ink : C.body};${strong ? "font-weight:600;" : ""}${right ? "white-space:nowrap;" : ""}">${t}</td>`;
  const rows = [
    `<tr>${cell("Project total")}${cell(cad.format(ask.total), true)}</tr>`,
    `<tr>${cell("Paid so far")}${cell(cad.format(ask.paid), true)}</tr>`,
    ...(ask.final?.case === "behind" ? [`<tr>${cell(`Behind (${behindNoun(ask)})`)}${cell(cad.format(ask.final.behind), true)}</tr>`, `<tr>${cell("Final payment")}${cell(cad.format(ask.final.held), true)}</tr>`] : []),
    `<tr>${cell(ask.kind === "ready" ? "Due when we finish" : "Due now", false, true)}${cell(cad.format(ask.due), true, true)}</tr>`,
    ...(ask.final?.case === "workOrder" ? [`<tr>${cell("Final, once the work order is complete")}${cell(cad.format(ask.final.held), true)}</tr>`] : []),
  ].join("");
  const signoff = sender?.firstName ? `${esc(sender.firstName)} &middot; ${esc(copy.company.name)}` : `The ${esc(copy.company.name)} team`;
  const body =
    row(
      eyebrow(`${esc(copy.quoteNumber)} &middot; ${esc(noun)}`) +
        `<h1 class="h1" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};">${hi ? `Hi ${esc(hi)}, your` : "Your"} ${esc(noun)} ${ask.kind === "ready" ? "is due when we finish" : (ask.kind === "second" || ask.final?.case === "workOrder") && ask.depositToo ? "are due" : "is due"}.</h1>` +
        para(esc(askLead(ask))),
      "40px 40px 16px",
    ) +
    row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wash};border-radius:18px;"><tr><td style="padding:8px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1px solid ${C.hair};border-radius:12px;"><tr><td style="padding:20px 24px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table></td></tr></table>`,
      "0 40px 16px",
    ) +
    row(para(esc(how)), "8px 40px 4px") +
    (ask.doc ? row(button(`Download your ${ask.doc.title.toLowerCase()}`, ask.doc.pdfUrl), "12px 40px 10px") : "") +
    hairline("22px 40px 28px") +
    row(para("Any questions, just reply to this email.", 15, C.body, "0 0 4px") + para(signoff, 14, C.muted, "0 0 36px"));
  const from = "emailFrom" in options ? options.emailFrom : emailFromFor(sender, copy.company.email, true);
  const cc = (options.cc ?? []).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return { type: "Email", contactId: to.contactId, subject, html: frame(copy, subject, preheader, body), ...(ask.doc && options.attach !== false ? { attachments: [ask.doc.pdfUrl] } : {}), ...(from ? { emailFrom: from } : {}), ...(cc.length ? { emailCc: cc } : {}) };
}

/** How to pay, short, for the end of the text's owing line (2026-11-28). */
export function payShort(pay: CopyStage["pay"], ctx: { etransfer: string; quoteNumber: string; showroom?: string | null }): string {
  const at = ctx.showroom ? `our showroom, ${ctx.showroom.replace(/\s*\n\s*/g, ", ")}` : "our showroom";
  if (pay === "onsite") return "hand it to your project manager on site";
  if (pay === "cashOnsite") return "cash, to your project manager on site";
  if (pay === "cash") return `cash at ${at}, mention ${ctx.quoteNumber}`;
  if (pay === "instore") return `in store at ${at}, mention ${ctx.quoteNumber}`;
  return `e-transfer to ${ctx.etransfer}, with ${ctx.quoteNumber} in the message`;
}

const textLead = (ask: PaymentAsk) =>
  ask.kind === "deposit"
    ? `We haven't received your deposit yet. It secures your materials and your start date.${startWords(ask)}`
    : ask.kind === "second"
    ? ask.depositToo
      ? "Your project is under way, and your deposit and second payment are due now."
      : "Your project is under way, and your second payment is due now."
    : ask.kind === "ready"
      ? `Your project is under way. Your final payment will be due when we finish${ask.endsOn ? `, which we expect on ${longDate(ask.endsOn)}` : ""}. Nothing is due today; this is just so it's ready.`
      : ask.final?.case === "workOrder"
        ? `We see you have an open work order, and we're looking after it: it's being reviewed and scheduled now. Your ${behindNoun(ask)} hasn't come in yet, so please bring that up to date. The rest stays as your final payment, due once the work order is complete and you're happy with everything.`
        : ask.final?.case === "behind"
          ? "Your project is complete. Thank you for choosing us! You're behind on a payment, and your final payment is also due now. If anything still needs our attention, just let us know."
          : "Your project is complete. Thank you for choosing us! Your final payment is due now.";

/**
 * The payment request text (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-payment-text-totals-and-references):
 * the greeting, one line on where the project is, then "Total bill", "Total paid so far" with the number of payments, and
 * "Total owing now" with how to pay it. A link only when `ask.doc` is set, which the caller does for an invoice only.
 */
export function paymentRequestSmsMessage(copy: CustomerCopy, ask: PaymentAsk, to: { contactId: string; firstName: string | null }, ctx: { etransfer: string }, sender: Sender | null = null): GhlMessage {
  const hi = greetingName(to.firstName);
  const whoFrom = sender?.firstName ? `it's ${sender.firstName} from ${copy.company.name}` : `it's ${copy.company.name}`;
  const how = payShort(ask.pay, { etransfer: ctx.etransfer, quoteNumber: copy.quoteNumber, showroom: copy.company.address });
  const test = ask.testFor ? `[Test for ${ask.testFor}] ` : "";
  const n = ask.count;
  const lines = [
    `${test}${hi ? `Hi ${hi}, ${whoFrom}.` : `Hi, ${whoFrom}.`} ${textLead(ask)}`,
    "",
    `Total bill: ${cad.format(ask.total)}`,
    `Total paid so far: ${cad.format(ask.paid)}${typeof n === "number" ? ` (${n} payment${n === 1 ? "" : "s"})` : ""}`,
    ...(ask.final?.case === "behind" ? [`Behind (${behindNoun(ask)}): ${cad.format(ask.final.behind)}`, `Final payment: ${cad.format(ask.final.held)}`] : []),
    `${ask.kind === "ready" ? "Owing when we finish" : "Total owing now"}: ${cad.format(ask.due)} (${how})`,
    ...(ask.final?.case === "workOrder" ? [`Final, once the work order is complete: ${cad.format(ask.final.held)}`] : []),
  ];
  const doc = ask.doc ? `\n\nYour ${ask.doc.title.toLowerCase()}:\n${ask.doc.pdfUrl}` : "";
  return { type: "SMS", contactId: to.contactId, message: lines.map((l) => (l ? gsmPlain(l) : "")).join("\n") + doc };
}

/* ---------- the link ---------- */

const TOKEN = /^[A-Za-z0-9]{32}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export const isToken = (s: unknown): s is string => typeof s === "string" && TOKEN.test(s);

/** 32 characters from a 62-letter alphabet: about 190 bits, never guessable. */
export function newToken(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  let out = "";
  while (out.length < 32) {
    for (const b of random(48)) {
      if (b < 248 && out.length < 32) out += ALPHABET[b % 62]; // 248 = 4 × 62: no bias
    }
  }
  return out;
}

/** The customer's link and the PDF's, on the public deployment's address. */
export function customerLinks(base: string, token: string, file: string): { link: string; pdfUrl: string } {
  const root = base.replace(/\/+$/, "");
  return { link: `${root}/c/${token}`, pdfUrl: `${root}/c/${token}/${file}` };
}

/* ---------- which number a text goes from (Albert, 2026-11-04) ---------- */

/**
 * "Pourya = Pourya's GHL number… Joey = front desk's GHL number… Albert = Albert's GHL number": a text goes from the
 * number GHL has assigned to the signed-in person's own GHL user, found by their sign-in email (info@ is the front desk's
 * user). Null when that user has none, or no GHL user has the email: then GHL's main number, as before. Only a number
 * that reads as a phone number is used, kept as E.164 (+1 and ten digits for a North American number).
 */
export function textFromFor(email: string | null | undefined, users: { email: string | null; number: string | null }[]): string | null {
  const me = (email ?? "").trim().toLowerCase();
  if (!me) return null;
  const n = users.find((u) => u.email === me)?.number;
  return n ? e164(n) : null;
}

/** A phone number as E.164, or null: "(416) 555-0100" and "416-555-0100" read as +14165550100. */
export function e164(raw: string): string | null {
  const plus = raw.trim().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (plus) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** A text with the sender's number on it, when they have one. */
export const fromTheirNumber = <M extends GhlMessage>(m: M, fromNumber: string | null): M => (m.type === "SMS" && fromNumber ? { ...m, fromNumber } : m);

