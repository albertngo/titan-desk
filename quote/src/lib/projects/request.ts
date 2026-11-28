import type { PlanProgress, StageProgress } from "@/lib/calc";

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
export type LogKind = RequestKind | "ready" | "deposit";

export const REQUEST_WORDS: Record<RequestKind, { button: string; title: string; noun: string }> = {
  second: { button: "Request 2nd payment", title: "Request second payment", noun: "second payment" },
  final: { button: "Request final payment", title: "Request final payment", noun: "final payment" },
};

/** One request, as Quotes → Payment Requests keeps it (a JSON list, newest last). */
export type PaymentRequest = {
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

const KINDS: readonly LogKind[] = ["second", "final", "ready", "deposit"];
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
      return [{ at: x.at, by: x.by, as: typeof x.as === "string" ? x.as : null, ...(typeof x.cc === "string" ? { cc: x.cc } : {}), kind: x.kind as LogKind, amount: x.amount, ...(x.auto === true ? { auto: true } : {}), email: x.email === true, text: x.text === true, test: x.test === true }];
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

/** What to ask for: the second payments still owing, or the balance. */
export const requestAmount = (kind: RequestKind, plan: PlanProgress) => (kind === "second" ? plan.secondOwing : plan.balance);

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
export function requestLogWhat(r: Pick<PaymentRequest, "kind" | "amount" | "email" | "text" | "test" | "as" | "cc" | "auto">, money: (n: number) => string): string {
  const how = [r.email ? "email" : null, r.text ? "text" : null].filter(Boolean).join(" and ");
  const what =
    r.kind === "ready"
      ? `Reminder to have the final payment of ${money(r.amount)} ready, by ${how}`
      : r.kind === "deposit"
        ? `Deposit of ${money(r.amount)} not in yet: reminder by ${how}`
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
 * months. Such a contract gets no automatic payment message at all, and its follow-up comes due two months after the end.
 */
export const onCompletionPlan = (stages: { when: string }[]) => stages.length > 0 && /complet/i.test(stages[0].when);

/** Days from one YYYY-MM-DD to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** How long after the end a paid-on-completion project's follow-up comes due (Albert, 2026-11-28: "after 2months?"). */
export const COMPLETION_FOLLOW_UP_DAYS = 60;

/** The day a paid-on-completion project with a balance should be followed up, or null when it isn't one. */
export function completionFollowUp(p: { end: string | null }, plan: PlanProgress | null): string | null {
  if (!plan || !p.end || plan.balance <= 0 || !onCompletionPlan(plan.stages)) return null;
  return new Date(Date.parse(`${p.end}T12:00:00Z`) + COMPLETION_FOLLOW_UP_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/** How long after acceptance the first deposit reminder goes, and how far ahead of the start the second one. */
export const DEPOSIT_AFTER_DAYS = 2;
export const DEPOSIT_BEFORE_START_DAYS = 7;
/** A two-day reminder goes only for an acceptance this recent, so switching reminders on never chases old jobs. */
export const DEPOSIT_RECENT_DAYS = 14;

/**
 * The automatic deposit reminder (Albert, 2026-11-28: "2 days after acceptance (a deposit reminder - auto) and 7days
 * before start if not shown. If the both fall in the same timefrane (start date is within 7days, then only one needs to
 * go out)"; and the same day: "if it is both; the acceptance message should cover it"). The acceptance message is the
 * first ask for the deposit. While the deposit isn't all in and the job hasn't started:
 * - nothing goes within 2 days of the last ask (the acceptance, or a reminder);
 * - the two-day reminder: 2 days after acceptance (only for an acceptance in the last 14 days);
 * - the week-before reminder: the start is 7 days away or less, and the last ask came before that week. An acceptance
 *   or a reminder already inside the week covers it;
 * - two reminders at most.
 * Never on a paid-on-completion plan, a project won outside the app, or once the project has started (the second-payment
 * reminder then asks for what is owing, the deposit included). Tests and live requests count as for `reminderFor()`.
 */
export function depositReminderFor(p: { start: string | null }, plan: PlanProgress | null, acceptedOn: string | null, list: PaymentRequest[], today: string, live: boolean): boolean {
  if (!plan || plan.stages.length === 0 || onCompletionPlan(plan.stages) || plan.depositOwing <= 0) return false;
  if (p.start && p.start <= today) return false;
  const sent = list.filter((r) => r.kind === "deposit" && (live ? !r.test : r.test && r.auto === true)).map((r) => r.at.slice(0, 10));
  if (sent.length >= 2) return false;
  const lastAsk = [acceptedOn, ...sent].filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;
  if (lastAsk && daysBetween(lastAsk, today) < DEPOSIT_AFTER_DAYS) return false;
  const since = acceptedOn ? daysBetween(acceptedOn, today) : null;
  const twoDay = sent.length === 0 && since !== null && since >= DEPOSIT_AFTER_DAYS && since <= DEPOSIT_RECENT_DAYS;
  const week = Boolean(p.start && daysBetween(today, p.start) <= DEPOSIT_BEFORE_START_DAYS && (!lastAsk || daysBetween(lastAsk, p.start) > DEPOSIT_BEFORE_START_DAYS));
  return twoDay || week;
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
