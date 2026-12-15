/**
 * The Follow up brief (Albert, 2026-11-07; vault 05_decisions/2026-11-07-quote-follow-up-worklist, step 2). Pure:
 * the words Claude is given, the cleaning of what it gives back, and the signature that says when a kept brief is
 * still current. src/lib/quotes/brief.ts reads, asks and keeps. Tested in tests/followup.test.ts.
 *
 * What Claude is given: the quote's customer-facing facts (number, basis, options and their customer totals, when it
 * was sent, the good-until date, opens), and the GHL thread with call summaries. Never a cost, a margin or a
 * contractor: front-desk staff read the brief (decision: "no margin, since staff read it").
 */

import { DRAFT_KINDS, type DraftKind } from "./autosend";

export const STEP_KINDS = ["call", "text", "email", "visit", "wait", "close"] as const;
export type StepKind = (typeof STEP_KINDS)[number];

export type Brief = {
  /** Where it stands, one or two sentences. */
  standing: string;
  /** What the customer asked or pushed back on, and whether we answered. */
  asked: { text: string; answered: boolean }[];
  step: { kind: StepKind; why: string };
  /** The message for that step, in our voice, for staff to copy into GHL. Empty for wait / close. */
  draft: string;
  /** What the draft is for (2026-11-09, round 3); only check-ins and nudges may ever go out on their own. */
  draftKind?: DraftKind | null;
  /** For an email draft, its subject. */
  subject?: string | null;
  /** The day the customer named ("next week"), as a date, and the words it came from; null when they named none. */
  nextDay: string | null;
  nextQuote: string | null;
  /** On a "close" step, the GHL lost reason the conversation points to, by its exact name, for the Lost dropdown to start on. */
  lostReason?: string | null;
  /**
   * What the conversation shows about intent (2026-11-09), for the score in src/lib/followup/score.ts. Missing on a
   * brief written before then, which the score reads as "not known", never as "no".
   */
  signals?: {
    buyingQuestion: boolean;
    namedDate: boolean;
    competitor: boolean;
    objection: boolean;
    commercial: boolean;
    complaint: boolean;
    /** The customer's latest message: intent (a question, a plan, a date), a closer ("thanks, will look"), or FYI. */
    replyClass: "intent" | "closer" | "fyi" | "none";
  } | null;
  /** The signature it was written for; a different one means something happened since. */
  basedOn: string;
  at: string;
  model: string;
};

export type ThreadLine = { at: string | null; who: "customer" | "staff" | "automated" | "note"; channel: string; body: string | null; subject?: string | null; callSeconds?: number | null; id: string; status?: string | null };

/**
 * What a kept brief was written from: the newest thing in the thread, the opens, the follow-ups logged here, and the
 * postpone. Any of them moving means a new brief. The customer's note (2026-11-22) joins it only when there is one, so
 * briefs written before notes existed stay current.
 */
export function briefSignature(i: { lastMessage: { id: string; at: string | null } | null; opens: number; touches: number; postponeUntil: string | null; sentAt: string; visit?: string | null; noteAt?: string | null }): string {
  return [i.sentAt, i.lastMessage ? `${i.lastMessage.id}@${i.lastMessage.at ?? ""}` : "none", `o${i.opens}`, `t${i.touches}`, `p${i.postponeUntil ?? ""}`, `v${i.visit ?? ""}`, ...(i.noteAt ? [`n${i.noteAt}`] : [])].join("|");
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** Claude's answer, cleaned: anything missing or the wrong shape is dropped or blanked, never guessed. Null when nothing usable came back. */
export function cleanBrief(raw: unknown, meta: { basedOn: string; at: string; model: string; today: string; lostReasons?: readonly string[]; forceStep?: StepKind | null }): Brief | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const standing = clip(d.standing, 400);
  if (!standing) return null;
  const asked = Array.isArray(d.asked)
    ? (d.asked as Record<string, unknown>[])
        .map((a) => ({ text: clip(a?.text, 200), answered: a?.answered === true }))
        .filter((a) => a.text)
        .slice(0, 5)
    : [];
  const s = (d.step ?? {}) as Record<string, unknown>;
  // A step staff picked (2026-11-22) holds whatever came back.
  const kind = meta.forceStep ?? ((STEP_KINDS as readonly string[]).includes(String(s.kind)) ? (s.kind as StepKind) : "text");
  const rawDraft = typeof d.draft === "string" ? d.draft.trim().slice(0, 1200) : "";
  const draft = kind === "wait" || kind === "close" ? "" : rawDraft;
  // A named day counts only when it is a real date after today and within a year.
  const next = typeof d.nextDay === "string" && DAY.test(d.nextDay) && !Number.isNaN(Date.parse(d.nextDay)) ? d.nextDay : null;
  const nextDay = next && next > meta.today && Date.parse(next) - Date.parse(meta.today) <= 366 * 86_400_000 ? next : null;
  return {
    standing,
    asked,
    step: { kind, why: clip(s.why, 240) },
    draft,
    nextDay,
    nextQuote: nextDay ? clip(d.nextQuote, 160) || null : null,
    // Only one of GHL's own reasons, word for word, and only when the step is to close it out.
    signals: cleanSignals(d.signals),
    draftKind: draft && (DRAFT_KINDS as readonly string[]).includes(String(d.draftKind)) ? (d.draftKind as DraftKind) : null,
    subject: kind === "email" && draft ? clip(d.subject, 120) || null : null,
    ...(kind === "close" && typeof d.lostReason === "string" && (!meta.lostReasons || meta.lostReasons.includes(d.lostReason)) ? { lostReason: clip(d.lostReason, 120) } : {}),
    basedOn: meta.basedOn,
    at: meta.at,
    model: meta.model,
  };
}

const REPLY_CLASSES = ["intent", "closer", "fyi", "none"] as const;

/** The signals block, cleaned: only booleans that came back true count; a missing block is null (not known). */
function cleanSignals(v: unknown): Brief["signals"] {
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  const yes = (k: string) => d[k] === true;
  const rc = String(d.replyClass);
  return {
    buyingQuestion: yes("buyingQuestion"),
    namedDate: yes("namedDate"),
    competitor: yes("competitor"),
    objection: yes("objection"),
    commercial: yes("commercial"),
    complaint: yes("complaint"),
    replyClass: (REPLY_CLASSES as readonly string[]).includes(rc) ? (rc as (typeof REPLY_CLASSES)[number]) : "none",
  };
}

/** A kept brief, read back from Quotes → Follow Up; null when it isn't one. */
export function parseBrief(v: unknown): Brief | null {
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  if (typeof d.basedOn !== "string" || typeof d.at !== "string") return null;
  // A kept day was checked against the day it was written; read it back against that same day.
  const writtenDay = /^\d{4}-\d{2}-\d{2}/.exec(d.at)?.[0] ?? "0000-00-00";
  return cleanBrief(d, { basedOn: d.basedOn, at: d.at, model: typeof d.model === "string" ? d.model : "", today: writtenDay }) ?? null;
}

const whoWords: Record<ThreadLine["who"], string> = { customer: "CUSTOMER", staff: "TITAN STAFF", automated: "AUTOMATED (workflow)", note: "INTERNAL NOTE (staff only; call summaries live here)" };

export type BriefFacts = {
  today: string;
  customer: string | null;
  quoteNumber: string | null;
  basis: string | null;
  sentDay: string;
  age: number;
  validUntil: string | null;
  opens: number;
  lastOpened: string | null;
  options: { name: string; total: number | null }[];
  sender: string | null;
  typicalCloseDay: number;
  scheduleDays: readonly number[];
  postponedTo: string | null;
  loggedHere: { at: string; note?: string }[];
  /** Where the lead is: "No visit yet", "Visit booked Nov 12 · in-home", "Visited Nov 4 · in store"… */
  visit: string;
  /** GHL's lost reasons by name, for "lostReason" on a close step. */
  lostReasons?: readonly string[];
  /** Where visits went ahead, so the brief can steer a home-only lead to the store and the other way round. */
  visitedWhere?: readonly string[];
  /**
   * Real open in-home slots in the next days (2026-11-09: "a firm date offered… we have an opening and I happen to be
   * in the area"), from GHL's calendar. `near` = right next to another visit booked that day. Never invented.
   */
  openSlots?: { label: string; near: boolean }[];
  /** The channel the app would send on (2026-11-09: their last one, else a text); the draft is written for it. */
  channel?: "sms" | "email" | null;
  /** How many follow-ups the app already sent on this quote. */
  appSent?: number;
  /** Staff's standing note on this customer (2026-11-22): every brief follows it. */
  staffNote?: string | null;
  /** The step staff picked themselves (2026-11-22): the brief uses it and writes the draft for it. */
  staffStep?: StepKind | null;
  /** The last times staff went against a suggestion on this customer, in words (src/lib/followup/choices.ts). */
  overrides?: string[];
};

const money = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

/** The one message Claude gets. The schema rides in the words (as the site-sheet reader learned, 2026-10-28). */
export function briefPrompt(f: BriefFacts, lines: ThreadLine[]): string {
  const thread = lines
    .map((l) => {
      const when = l.at ? l.at.slice(0, 16).replace("T", " ") : "?";
      const call = l.channel === "call" ? ` (call, ${l.callSeconds ? `${Math.round(l.callSeconds / 60)} min` : "not connected"})` : "";
      const body = [l.subject ? `Subject: ${l.subject}` : "", l.body ?? ""].filter(Boolean).join(" | ").replace(/\s+/g, " ").slice(0, 900);
      const failed = l.who !== "customer" && /^(failed|undelivered|bounced?|error|rejected)$/.test((l.status ?? "").toLowerCase()) ? " [NOT DELIVERED]" : "";
      return `[${when}] ${whoWords[l.who]} via ${l.channel}${call}${failed}: ${body || "(no text)"}`;
    })
    .join("\n");
  const opts = f.options.length ? f.options.map((o) => `- ${o.name}${o.total != null ? `: ${money(o.total)} with HST` : ""}`).join("\n") : "- (no priced option)";
  return `You help Titan Flooring (a flooring installer in the Toronto area) follow up on quotes it has sent. Read the facts and the customer's conversation, then write a short brief for the staff member who will follow up.

Today is ${f.today}.

QUOTE
- Customer: ${f.customer ?? "unknown"}
- Quote: ${f.quoteNumber ?? "?"} (${f.basis ?? "quote"}). A Preliminary is a rough estimate sent as a price range before anyone has measured; the next step for one is usually booking an in-home measure or a store visit. A Measured quote is the real price after a site visit; the next step is the customer accepting.
- Sent ${f.sentDay}, ${f.age} days ago, by ${f.sender ?? "staff"}. Most quotes close by about day ${f.typicalCloseDay}.
- Good until: ${f.validUntil ?? "no date (preliminary)"}
- Visit (from GHL appointments): ${f.visit}. A preliminary with no visit yet should usually be steered to booking one; a preliminary whose visit has happened is owed a measured quote, so say so.
- The customer has opened the quote link ${f.opens} time${f.opens === 1 ? "" : "s"}${f.lastOpened ? `, last on ${f.lastOpened.slice(0, 10)}` : ""}.
- Options:
${opts}
${f.visitedWhere?.length ? `- Visits that went ahead: ${f.visitedWhere.join(", ")}. A customer seen both at home and in the store closes about 4 in 5; home only or store only, about 1 in 4.\n` : ""}${f.openSlots?.length ? `- Real open in-home measure slots (GHL calendar): ${f.openSlots.map((x) => `${x.label}${x.near ? " (we already have a visit that day)" : ""}`).join("; ")}\n` : ""}${f.postponedTo ? `- Postponed: the customer asked to be followed up around ${f.postponedTo}.\n` : ""}${f.loggedHere.length ? `- Follow-ups staff logged outside GHL: ${f.loggedHere.map((t) => `${t.at.slice(0, 10)}${t.note ? ` (${t.note})` : ""}`).join("; ")}\n` : ""}${f.staffNote ? `- STAFF NOTE on this customer (follow it in the step and the draft): ${f.staffNote}\n` : ""}${f.overrides?.length ? `- Times staff went against the suggested step for this customer, newest last: ${f.overrides.join("; ")}. Learn from them: don't suggest a step they turned down again unless something new has happened since.\n` : ""}${f.staffStep ? `- STAFF CHOSE THE NEXT STEP: "${f.staffStep}". Use it as step.kind and write the draft for it.\n` : ""}
CONVERSATION (oldest first; internal notes are never seen by the customer)
${thread || "(no messages)"}

Write the brief as ONE JSON object and nothing else:
{
  "standing": "1-2 plain sentences: where this stands and how warm it is.",
  "asked": [{"text": "what the customer asked or pushed back on", "answered": true or false}],
  "step": {"kind": "call" | "text" | "email" | "visit" | "wait" | "close", "why": "one sentence"},
  "draft": "the message for that step, ready to send",
  "draftKind": "checkin" | "opened" | "nudge" | "slot" | "call" | "other",
  "subject": "only when step is email: a short subject, else null",
  "nextDay": "YYYY-MM-DD or null",
  "nextQuote": "the customer's exact words that gave nextDay, or null",
  "lostReason": "only when step is close: exactly one of ${(f.lostReasons ?? []).map((r) => JSON.stringify(r)).join(", ") || "(none)"}, else null",
  "signals": {"buyingQuestion": bool, "namedDate": bool, "competitor": bool, "objection": bool, "commercial": bool, "complaint": bool, "replyClass": "intent" | "closer" | "fyi" | "none"}
}

Rules:
- Only what the conversation shows. Never invent a price, a promise, a date or a detail. If the thread is empty, say so.
- "asked": at most 5, newest first; [] when there are none. "answered" is true only if a Titan reply in the thread answers it.
- "step": "call" for a warm customer with open questions or a large job; "text" for a quick nudge; "email" when they wrote by email; "visit" to book a measure or store visit (preliminaries); "wait" when the customer said when to come back and that day hasn't come; "close" when they clearly said no or went elsewhere.
- "draft": written as ${f.sender ? `the person who sent the quote (${f.sender}), signed with their first name` : "Titan staff, signed with a first name placeholder [Name]"}. Warm, short and specific to what they said. A text is under 300 characters, plain ASCII (straight quotes, no emoji, no dashes other than -). An email may be a few short lines. For a call, the 2-3 points to raise. Empty string for "wait" or "close". Never mention internal notes, costs or margins.
- "visit" steps: a preliminary with no visit should be offered one. When real open slots are listed above, offer ONE of them by its day and time, preferring one where we already have a visit that day: "We have an opening Thursday, Nov 12 at 2pm. Want me to hold it for you?". Never say "in the area", "nearby", "close by" or name a city or neighbourhood, unless the CONVERSATION itself (a message or a call summary) says where the customer is; then only their place as they said it ("for your place in Markham"), never a claim about where we are or our route. The address on file is often wrong. Never offer a time that isn't listed. A measured quote whose customer was measured at home but has not been in the store: invite them to the showroom to see and touch the floor before deciding. Seen in the store but never measured: offer the measure.
- A MEASURED quote the customer has never opened (0 opens) and hasn't written about since it went: the step is "call", with 2-3 points (did it arrive, what's included, the next step); the draft is a backup text that asks them to open the link to see their price. A call may talk about the total; a written message never does.
- If a Titan message carrying the quote shows as failed or undelivered, the step is "call": confirm their email and number, then resend.
- MEASURED quotes are followed up by the app itself${f.channel ? `, by ${f.channel === "email" ? "email" : "text"}` : ""}${f.appSent ? ` (it has sent ${f.appSent} so far)` : ""}. Use step "${f.channel === "email" ? "email" : "text"}" for a routine message and write the draft for that channel. "draftKind": "checkin" for the first follow-up a couple of days after it went ("any questions on the quote so far?" when it has been opened; "just checking the quote came through OK" when it has 0 opens); "opened" for the day after they opened it with no reply (offer to go through the options or answer questions; NEVER say or hint that we saw them open it); "nudge" for a later gentle follow-up; "slot" when offering a visit time; "call" for call points; "other" for anything else. A draft never states a dollar amount, a price, a range or a total (Albert, 2026-12-15): the price is behind the link, so the customer opens it. Never a discount, deposit, date or promise either.
- "signals", about the CUSTOMER's own messages only (false when unsure): buyingQuestion = asked about price, timing, install dates or availability; namedDate = named a day or window for the work or a visit; competitor = mentioned another company or another quote; objection = pushed back (price too high, thinking about it, waiting on a partner); commercial = a contractor, business, landlord or multi-unit job; complaint = unhappy with Titan. replyClass is about their LATEST message: "intent" when it asks something or makes a plan, "closer" for thanks / ok / sounds good / will look, "fyi" for information with nothing to answer, "none" when they haven't written since the quote.
- "nextDay": only when the customer named a time to come back ("next week", "after the holidays", "in March"): the date that means, after today. Otherwise null.`;
}
