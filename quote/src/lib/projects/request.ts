import type { PlanProgress, StageProgress } from "@/lib/calc";
import { paidOnCompletion } from "@/lib/pricing/schedule";
import { openWorkOrders } from "./status";

/**
 * Payment requests from All quotes (Albert, 2026-11-27; vault 05_decisions/2026-11-27-quote-payment-request-buttons-and-
 * auto-second and -payment-requests-test-switch-and-field). Pure, no I/O: src/lib/quotes/paymentRequest.ts sends and
 * records; this decides the amount, the stage it is for, and keeps the log on Quotes → Payment Requests. Tested in
 * tests/paymentRequest.test.ts.
 *
 * - **Second:** what is still owing of every stage but the final one (the payments due by the first day on site).
 * - **Final:** the balance on the contract.
 * - The amount is always worked out on the server from the contract and the payments read that moment; nothing a browser
 *   sends about money is used.
 * - While Settings' "Payment requests go to customers" is off, a request goes to the sender's own GHL contact, marked
 *   Test, and is logged as a test: it never counts as asking the customer.
 */

export type RequestKind = "second" | "final";
/**
 * What the log keeps: a request from a button, or (2026-11-27, step 2b) the automatic reminder. "ready" is the reminder on
 * a two-installment plan: the final payment, to have ready when the project finishes, not due yet.
 */
export type LogKind = RequestKind | "ready" | "deposit" | "dayone";

export const REQUEST_WORDS: Record<RequestKind, { button: string; title: string; noun: string }> = {
  second: { button: "Request 2nd payment", title: "Request second payment", noun: "second payment" },
  final: { button: "Request final payment", title: "Request final payment", noun: "final payment" },
};

/** One request, as Quotes → Payment Requests keeps it (a JSON list, newest last). */
export type PaymentRequest = {
  /** On a final request asked while behind with an open work order (2026-12-01): what was held as the final. */
  held?: number;
  /** ISO time it went. */
  at: string;
  /** Who pressed the button (sign-in email), and who it went out as: "office" (the default, 2026-11-27) or a staff email; null = themselves. */
  by: string;
  as: string | null;
  /** Who was cc'd: the project's PM (2026-11-27). */
  cc?: string | null;
  kind: LogKind;
  amount: number;
  /** Sent by the automatic reminder (2026-11-27), not a button. */
  auto?: boolean;
  email: boolean;
  text: boolean;
  /** Sent to the sender's own contact while the switch was off: never counts as asking the customer. */
  test: boolean;
};

/** "dayone" (2026-12-01): the first-day text, src/lib/projects/dayOne.ts. Its amount is the plan's payment it mentions, or 0. */
const KINDS: readonly LogKind[] = ["second", "final", "ready", "deposit", "dayone"];
/** The log keeps the newest this many; older ones are in the version history. */
export const KEEP = 40;

/** The log as stored; anything that doesn't read cleanly is left out, never guessed. */
export function parseRequests(raw: string | null | undefined): PaymentRequest[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((r): PaymentRequest[] => {
      const x = r as Partial<PaymentRequest>;
      if (typeof x.at !== "string" || typeof x.by !== "string" || !KINDS.includes(x.kind as LogKind) || typeof x.amount !== "number" || !Number.isFinite(x.amount)) return [];
      return [{ at: x.at, by: x.by, as: typeof x.as === "string" ? x.as : null, ...(typeof x.cc === "string" ? { cc: x.cc } : {}), kind: x.kind as LogKind, amount: x.amount, ...(x.auto === true ? { auto: true } : {}), ...(typeof x.held === "number" && Number.isFinite(x.held) && x.held > 0 ? { held: x.held } : {}), email: x.email === true, text: x.text === true, test: x.test === true }];
    });
  } catch {
    return [];
  }
}

/** The log with one more request at the end, the oldest dropped past KEEP. */
export function addRequest(raw: string | null | undefined, r: PaymentRequest): string {
  return JSON.stringify([...parseRequests(raw), r].slice(-KEEP));
}

/** The latest request of this kind that went to the customer (tests never count). */
export function lastAsked(list: PaymentRequest[], kind: RequestKind): PaymentRequest | null {
  return [...list].reverse().find((r) => r.kind === kind && !r.test) ?? null;
}

/**
 * The final request's version (Albert, 2026-12-01; vault 05_decisions/2026-12-01-final-request-behind-and-work-orders: "yes
 * build them"). On a plan of 3+ installments with the payments due by day one not all in:
 * - **workOrder:** the project has an open QA work order (not Done or Dropped): ask only for what is behind, and hold the
 *   rest as the final, due once the work order is complete.
 * - **behind:** no work order on file: the whole balance is due, shown as what is behind and the final, separately.
 * Otherwise **upToDate**: the balance, as before.
 */
export type FinalCase = "workOrder" | "behind" | "upToDate";
export type FinalAsk = { case: FinalCase; due: number; behind: number; held: number; depositToo: boolean };

export function finalAsk(plan: PlanProgress, workOrders: string[]): FinalAsk {
  const behind = plan.stages.length >= 3 ? plan.secondOwing : 0;
  const rest = Math.round((plan.balance - behind) * 100) / 100;
  const depositToo = behind > 0 && plan.depositOwing > 0;
  if (behind > 0 && rest > 0 && openWorkOrders(workOrders) > 0) return { case: "workOrder", due: behind, behind, held: rest, depositToo };
  if (behind > 0 && rest > 0) return { case: "behind", due: plan.balance, behind, held: rest, depositToo };
  return { case: "upToDate", due: plan.balance, behind: 0, held: 0, depositToo: false };
}

/** What to ask for: the second payments still owing, or the balance (on a final, what `finalAsk()` says is due now). */
export const requestAmount = (kind: RequestKind, plan: PlanProgress, workOrders: string[] = []) => (kind === "second" ? plan.secondOwing : finalAsk(plan, workOrders).due);

/**
 * The stage the request is for, so the message can say how it is paid: the final stage for the final payment; for the
 * second, the first stage before the final that isn't paid yet. Null when the plan has no stages (won outside the app).
 */
export function stageFor(kind: RequestKind, plan: PlanProgress): StageProgress | null {
  if (plan.stages.length === 0) return null;
  if (kind === "final") return plan.stages[plan.stages.length - 1];
  return plan.stages.slice(0, -1).find((s) => s.state !== "paid") ?? null;
}

/** Why this request can't go, in plain words; null when it can. */
export function requestProblem(kind: RequestKind, plan: PlanProgress | null, channels: { email: boolean; text: boolean }): string | null {
  if (!plan) return "The payments couldn't be read from Notion, so the amount isn't known.";
  if (!channels.email && !channels.text) return "Pick email, text or both.";
  // A second payment is a plan of three installments or more (2026-11-27); two installments are a deposit and a final.
  if (kind === "second" && plan.stages.length < 3) return "This contract's payment plan has no second payment.";
  if (requestAmount(kind, plan) <= 0) return kind === "second" ? "The second payment is already in." : "Nothing is left to collect.";
  return null;
}

/** The version history line: "Final payment of $450.00 requested by email and text", "(test, to themselves)". */
export function requestLogWhat(r: Pick<PaymentRequest, "kind" | "amount" | "email" | "text" | "test" | "as" | "cc" | "auto" | "held">, money: (n: number) => string): string {
  const how = [r.email ? "email" : null, r.text ? "text" : null].filter(Boolean).join(" and ");
  const what =
    r.kind === "dayone"
      ? `First-day text by ${how}${r.amount > 0 ? `, with the payment of ${money(r.amount)} in it` : ""}`
      : r.kind === "ready"
      ? `Reminder to have the final payment of ${money(r.amount)} ready, by ${how}`
      : r.kind === "deposit"
        ? `Deposit of ${money(r.amount)} not in yet: reminder by ${how}`
        : r.kind === "final" && r.held
          ? `Behind on the second payment with a work order open: ${money(r.amount)} requested by ${how}, ${money(r.held)} held as the final`
          : `${r.kind === "second" ? "Second" : "Final"} payment of ${money(r.amount)} requested by ${how}`;
  const by = r.auto ? " (automatic)" : "";
  const as = r.as === "office" ? ", as the office" : r.as ? `, as ${r.as}` : "";
  return `${what}${as}${r.cc ? `, cc ${r.cc}` : ""}${by}${r.test ? (r.auto ? " (test: sent to the office, not the customer)" : " (test: sent to themselves, not the customer)") : ""}`;
}

/** The sender a request starts on (Albert, 2026-11-27: "default is office, cc'd the PM. But able to select who to send it out as"). */
export const OFFICE = "office";

/**
 * Paid on completion (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-deposit-reminders-and-paid-on-completion:
 * "it is probably just best if we SELECT the payment plan that we expect this behaviour for (which si the payment upon
 * completion)"): a plan whose first payment is due on completion, the building-manager jobs that clear in one to two
 * months. Such a contract gets no automatic payment message at all, and its follow-up comes due a month after the end (two months until 2026-12-01). In practice only AMICA is on it.
 */
export const onCompletionPlan = paidOnCompletion;

/** Days from one YYYY-MM-DD to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/**
 * How long after the end a paid-on-completion project's follow-up comes due (Albert, 2026-11-28: "after 2months?"; 2026-12-01:
 * "make it 1 month and applies to amica in practice"; vault 05_decisions/2026-12-01-paid-on-completion-follow-up-one-month).
 */
export const COMPLETION_FOLLOW_UP_DAYS = 30;

/** The day a paid-on-completion project with a balance should be followed up, or null when it isn't one. */
export function completionFollowUp(p: { end: string | null }, plan: PlanProgress | null): string | null {
  if (!plan || !p.end || plan.balance <= 0 || !onCompletionPlan(plan.stages)) return null;
  return new Date(Date.parse(`${p.end}T12:00:00Z`) + COMPLETION_FOLLOW_UP_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/** How long after acceptance a job with no start date gets its deposit reminder, and how far ahead of the start the other one goes. */
export const DEPOSIT_AFTER_DAYS = 5;
export const DEPOSIT_BEFORE_START_DAYS = 7;
/** The no-start-date reminder goes only for an acceptance this recent, so switching reminders on never chases old jobs. */
export const DEPOSIT_RECENT_DAYS = 14;

/**
 * The automatic deposit reminder (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-deposit-reminder-option-3,
 * "lets go with that"). The acceptance message already asks for the deposit, so there is no two-day reminder. While the
 * deposit isn't all in and the job hasn't started:
 * - **7 days before the start:** a reminder, unless the acceptance or an earlier reminder already landed inside that week;
 * - **5 days after acceptance:** a reminder only for a job with no Confirmed Start Date yet (and only for an acceptance in
 *   the last 14 days, so switching reminders on never chases old jobs);
 * - two reminders at most.
 * Never on a paid-on-completion plan, a project won outside the app, or once the project has started (the second-payment
 * reminder then asks for what is owing, the deposit included). Tests and live requests count as for `reminderFor()`.
 */
export function depositReminderFor(p: { start: string | null }, plan: PlanProgress | null, acceptedOn: string | null, list: PaymentRequest[], today: string, live: boolean): boolean {
  if (!plan || plan.stages.length === 0 || onCompletionPlan(plan.stages) || plan.depositOwing <= 0) return false;
  if (p.start && p.start <= today) return false;
  const sent = list.filter((r) => r.kind === "deposit" && (live ? !r.test : r.test && r.auto === true)).map((r) => r.at.slice(0, 10));
  if (sent.length >= 2) return false;
  if (p.start) {
    if (daysBetween(today, p.start) > DEPOSIT_BEFORE_START_DAYS) return false;
    // Skipped when the acceptance or an earlier reminder already landed inside the week.
    const lastAsk = [acceptedOn, ...sent].filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;
    return !lastAsk || daysBetween(lastAsk, p.start) > DEPOSIT_BEFORE_START_DAYS;
  }
  const since = acceptedOn ? daysBetween(acceptedOn, today) : null;
  return sent.length === 0 && since !== null && since >= DEPOSIT_AFTER_DAYS && since <= DEPOSIT_RECENT_DAYS;
}

/**
 * The automatic reminder (Albert, 2026-11-27; vault 05_decisions/2026-11-27-quote-payment-request-buttons-and-auto-
 * second): "the second payment should be a reminder from office probably automatic", and it follows the payment plan,
 * not the job's length ("send even the 2nd request even IF the job is 1 day. If there is only 2 payments; then we can
 * STILL send the reminder for the second payment to be READY when the project finishes").
 *
 * From the first day on site (the Confirmed Start Date) until the day the project ends:
 * - **3 installments or more:** the second-payment request, while what is due by the first day isn't all in.
 * - **2 installments:** a reminder that the final payment will be due when the project finishes ("ready"), once the
 *   deposit is in, so the message can truthfully say nothing is due today.
 * Once per project: a live one is skipped when the customer was already asked for it (by a button or the reminder), a
 * test one when the reminder already sent its test. A project won outside the app (no plan here) gets none.
 */
export function reminderFor(p: { start: string | null; end: string | null }, plan: PlanProgress | null, list: PaymentRequest[], today: string, live: boolean): "second" | "ready" | null {
  if (!plan || !p.start || p.start > today) return null;
  if (p.end && p.end < today) return null;
  if (onCompletionPlan(plan.stages)) return null;
  const already = (k: LogKind) => list.some((r) => r.kind === k && (live ? !r.test : r.test && r.auto === true));
  if (plan.stages.length >= 3) return plan.secondOwing > 0 && !already("second") ? "second" : null;
  if (plan.stages.length === 2) return plan.secondOwing === 0 && plan.balance > 0 && !already("ready") && !already("final") ? "ready" : null;
  return null;
}

/** When the reminder may go (2026-11-27): Monday to Saturday, from 9 am to before 7 pm, Toronto time, as the app's follow-ups. */
export function reminderWindow(now: Date): boolean {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  const hour = Number(parts.hour);
  return parts.weekday !== "Sun" && hour >= 9 && hour < 19;
}

/* ---------- the last send, in words (Albert, 2026-11-28) ---------- */

/** "Nov 28, 2:14 p.m." in Toronto time. */
export const sentAtWords = (iso: string): string => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const day = d.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
};

/** The newest send of this kind, a test or the real one. */
export const lastSend = (list: PaymentRequest[], kind: RequestKind): PaymentRequest | null => [...list].reverse().find((r) => r.kind === kind) ?? null;

/**
 * The status under the Request button (Albert, 2026-11-28: "have it say when it was sent"): "Sent Nov 28, 2:14 p.m.",
 * "Test sent …" or "Auto-sent …" for the newest send of this kind; null when none went.
 */
export function sentStatus(list: PaymentRequest[], kind: RequestKind): string | null {
  const r = lastSend(list, kind);
  if (!r) return null;
  return `${r.test ? "Test sent" : r.auto ? "Auto-sent" : "Sent"} ${sentAtWords(r.at)}`;
}

/**
 * The last send's details, shown in the card before the next one goes (Albert, 2026-11-28: "clicking request brings up
 * the more details of whom, how, when, etc of the last send before you confirm the send"). `cad` formats the amount.
 */
export function lastSendRows(list: PaymentRequest[], kind: RequestKind, cad: (n: number) => string): { label: string; value: string }[] {
  const r = lastSend(list, kind);
  if (!r) return [];
  const how = [r.email ? "Email" : null, r.text ? "Text" : null].filter(Boolean).join(" and ") || "Nothing";
  const before = list.filter((x) => x.kind === kind && !x.test).length;
  return [
    { label: "When", value: sentAtWords(r.at) },
    { label: "To", value: r.test ? "Your own GHL contact (a test, not the customer)" : "The customer" },
    { label: "How", value: how },
    { label: "Sent as", value: r.as === "office" ? "The office" : r.as ?? r.by },
    { label: "By", value: r.auto ? "The automatic reminder" : r.by },
    ...(r.cc ? [{ label: "CC", value: r.cc }] : []),
    { label: "Amount", value: cad(r.amount) },
    ...(before > 1 ? [{ label: "Asked before", value: `${before} times in all` }] : []),
  ];
}

/** "+19055550123" → "905-555-0123"; anything else as it is. */
export const phoneWords = (n: string): string => {
  const d = n.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : n;
};

/**
 * A Send as choice in the dropdown (Albert, 2026-11-28: "whichever option is selected; office (email, number) or just the
 * number or just the email"): its name, then what the ticked channels go from: "Office (office@…, 905-555-0123)",
 * "Office (905-555-0123)" with only text ticked. A ticked channel it can't send by says so ("no text number").
 */
export function sendAsLabel(name: string, from: { emailFrom: string | null; textFrom: string | null } | null, channels: { email: boolean; text: boolean }): string {
  if (!from) return name;
  const bits = [
    channels.email ? (from.emailFrom ?? "no email") : null,
    channels.text ? (from.textFrom ? phoneWords(from.textFrom) : "no text number") : null,
  ].filter(Boolean);
  return bits.length ? `${name} (${bits.join(", ")})` : name;
}
