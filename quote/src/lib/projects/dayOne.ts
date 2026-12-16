import type { PlanProgress } from "@/lib/calc";
import { gsmPlain, greetingName, type GhlMessage } from "@/lib/send/plan";
import { onCompletionPlan, type PaymentRequest } from "./request";

/**
 * The first-day text (Albert, 2026-12-01; vault 05_decisions/2026-12-01-day-one-text-carries-second-payment and
 * -day-one-text-details). Pure, no I/O: src/lib/quotes/paymentRequest.ts sends it and logs it. Tested in
 * tests/dayOne.test.ts.
 *
 * - The day before the first day on site (the Confirmed Start Date), from about 2 pm (the cron's first run after 2), the
 *   customer gets a goodwill "what to expect tomorrow" text, whatever the payments show (Albert, 2026-12-16: "the day
 *   before at about 2 pm instead of the morning of"; vault 05_decisions/2026-12-16-day-one-text-day-before-2pm). It
 *   replaces the separate second-payment and "have the final ready" reminders.
 * - A start date set too late for that (after 7 pm the day before, or on the day) still gets the "today" text on the
 *   morning of, from 8 am, as before.
 * - The payment paragraph follows the plan, never the payments: 3 or more installments, the second payment is due by
 *   the end of today (its scheduled amount, "if you've already sent it, please ignore this part"); 2 installments, the
 *   final is due when we finish; Paid on completion, none.
 * - Once per project, a text only, as the office.
 */

const torontoHour = (now: Date) => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(now));

/** "about 2 pm" the day before (Albert, 2026-12-16), until 7 pm so a start date set in the evening never texts at night. */
export const DAY_BEFORE_HOURS = { from: 14, to: 19 } as const;

/** The morning-of catch-up for a start date set too late for the day before: "8am is good" (Albert, 2026-12-01). */
export const DAY_ONE_HOURS = { from: 8, to: 12 } as const;

export function dayBeforeWindow(now: Date): boolean {
  const hour = torontoHour(now);
  return hour >= DAY_BEFORE_HOURS.from && hour < DAY_BEFORE_HOURS.to;
}

export function dayOneWindow(now: Date): boolean {
  const hour = torontoHour(now);
  return hour >= DAY_ONE_HOURS.from && hour < DAY_ONE_HOURS.to;
}

/**
 * Due for `day`: the project starts on `day` (tomorrow for the 2 pm text, today for the morning catch-up) and this text
 * hasn't gone for it, the day before or the morning of (a live one counts live sends, a test one tests).
 */
export function dayOneDue(p: { start: string | null; end: string | null }, list: PaymentRequest[], day: string, live: boolean): boolean {
  if (!p.start || p.start !== day) return false;
  if (p.end && p.end < day) return false;
  return !list.some((r) => r.kind === "dayone" && (live ? !r.test : r.test));
}

export type Building = "condo" | "house" | null;

/**
 * Quotes → Building Type first (2026-12-01), then the Notes line the quick form wrote before that ("Building: Condo /
 * Apartment."). Commercial and unknown are null.
 */
export function buildingOf(notes: string | null | undefined, field?: string | null): Building {
  const m = /^(House|Townhouse|Condo \/ Apartment|Commercial)$/i.exec((field ?? "").trim()) ?? /Building:\s*(House|Townhouse|Condo \/ Apartment|Commercial)/i.exec(notes ?? "");
  if (!m) return null;
  const b = m[1].toLowerCase();
  return b.startsWith("condo") ? "condo" : b === "house" || b === "townhouse" ? "house" : null;
}

export type DayOnePayment = { kind: "second"; amount: number } | { kind: "final"; amount: number } | null;

/**
 * The payment paragraph, from the plan alone (Albert, 2026-12-01: "your recommendations"). The amount is the stage's
 * scheduled amount, not what is owing: whether it was paid is never checked.
 */
export function dayOnePayment(plan: PlanProgress | null, depositStages: number): DayOnePayment {
  if (!plan || plan.stages.length < 2 || onCompletionPlan(plan.stages)) return null;
  if (plan.stages.length === 2) {
    const last = plan.stages[1].amount;
    return last > 0 ? { kind: "final", amount: last } : null;
  }
  const second = plan.stages.slice(Math.max(1, depositStages), -1).reduce((a, s) => a + s.amount, 0);
  return second > 0 ? { kind: "second", amount: Math.round(second * 100) / 100 } : null;
}

const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

export type DayOneInput = {
  to: { contactId: string; firstName: string | null };
  company: string;
  street: string | null;
  building: Building;
  pm: { name: string; phone: string | null } | null;
  payment: DayOnePayment;
  etransfer: string;
  /** "tomorrow" for the 2 pm text the day before; "today" for the morning-of catch-up. */
  when: "today" | "tomorrow";
  /** While Settings' "Payment requests go to customers" is off: whose job the test is for. */
  testFor: string | null;
};

/** The text, in Albert's words (2026-12-01; "unless otherwise stated" on the arrival and "close to 10:30 am" for a house, same day; "Tomorrow" since 2026-12-16). */
export function dayOneText(i: DayOneInput): Extract<GhlMessage, { type: "SMS" }> {
  const hi = greetingName(i.to.firstName);
  const test = i.testFor ? `[Test for ${i.testFor}] ` : "";
  const where = i.street ? ` at ${i.street}` : "";
  const arrive =
    i.building === "condo"
      ? "Unless otherwise stated, our crew will arrive at your booked elevator time."
      : i.building === "house"
        ? "Unless otherwise stated, our crew will arrive close to 10:30 am."
        : "Unless otherwise stated, our crew will arrive at your booked elevator time for a condo or apartment, or close to 10:30 am for a house or townhome.";
  const driveway =
    i.building === "condo"
      ? null
      : `${i.building === "house" ? "Please" : "For a house or townhome, please"} have the driveway cleared for our truck to back in and offload, or for the bin to be dropped if there is one.`;
  const pm = i.pm ? `${i.pm.name} is your project manager${i.pm.phone ? `: ${i.pm.phone}` : ""}.` : null;
  const pay =
    i.payment?.kind === "second"
      ? `Reminder: your second payment of ${cad.format(i.payment.amount)} is due by the end of ${i.when}. You can e-transfer it to ${i.etransfer}. If you've already sent it, thank you, and please ignore this part.`
      : i.payment?.kind === "final"
        ? `Reminder: your final payment of ${cad.format(i.payment.amount)} will be due when we finish.`
        : null;
  const lines = [
    `${test}${hi ? `Hi ${hi}` : "Hi"}, it's ${i.company}. ${i.when === "tomorrow" ? "Tomorrow" : "Today"} is the first day of your flooring project${where}, and we're looking forward to it! A few things to help the day go smoothly:`,
    "",
    `- ${arrive}`,
    ...(driveway ? [`- ${driveway}`] : []),
    "- If there is furniture or anything else you'd like us to cover, please mention it to the crew.",
    "- Please have the rooms and the walkway cleared as much as possible, to avoid accidental damage to important or expensive furniture.",
    ...(pm ? ["", pm] : []),
    ...(pay ? ["", pay] : []),
  ];
  return { type: "SMS", contactId: i.to.contactId, message: lines.map((l) => (l ? gsmPlain(l) : "")).join("\n") };
}
