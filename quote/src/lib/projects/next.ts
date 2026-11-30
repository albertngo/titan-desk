import type { PlanProgress } from "@/lib/calc";
import { completionFollowUp, daysBetween, lastAsked, onCompletionPlan, type PaymentRequest } from "./request";
import { hasStarted, readyToCollect, type ProjectStatus } from "./status";

/**
 * What to do next on a won or finished project (Albert, 2026-11-29: "Im finding it hard to look and decide on key
 * information to act on"; "This is good lets build it"; "The Complete tab also has the same problem as the Won"; vault
 * `05_decisions/2026-11-29-quote-won-list-act-now`). One answer per job for the Won and Complete views: the group it sits
 * in (Act now, Coming up, Nothing to do), the next step in words, the money that step is about and the one button for
 * it, and the tags the view's cards filter on. Pure; tested in tests/projectsNext.test.ts. The rules it reads
 * (on site, second payment, Ready to Collect, paid on completion) are status.ts's and request.ts's, unchanged.
 */

export type NextGroup = "act" | "soon" | "done";
export type NextTone = "collect" | "fix" | "wait" | "done";
/** The row's one button: a payment request (second or final), or open the quote to fix something. */
export type NextAction = "second" | "final" | "address" | "link" | null;
/** What the view's cards filter on. Won: due, week, fix. Complete: owing, ready, asked, notready. */
export type NextTag = "due" | "week" | "fix" | "owing" | "ready" | "asked" | "notready";

export type NextStep = {
  group: NextGroup;
  tone: NextTone;
  step: string;
  sub: string | null;
  /** The money the step is about (HST in), or null for none. Shown red only when the job is in Act now. */
  due: number | null;
  /** Under the amount: "due now", "on day one", "deposit", "balance", "requested". */
  dueWhen: string | null;
  action: NextAction;
  tags: NextTag[];
};

export const NEXT_GROUPS: { key: NextGroup; title: string; rule: string }[] = [
  { key: "act", title: "Act now", rule: "Money to collect, starting this week, or something to fix" },
  { key: "soon", title: "Coming up", rule: "Waiting on a date, a payment already asked for, or Notion" },
  { key: "done", title: "Nothing to do", rule: "Paid up to date" },
];

export type NextInput = {
  view: "won" | "complete";
  p: ProjectStatus | null;
  plan: PlanProgress | null;
  today: string;
  /** The quote's own flags: its site address, and whether it is on a GHL opportunity yet. */
  address?: "Confirmed" | "Unconfirmed" | "No address" | string | null;
  needsLinking?: boolean;
  requests?: PaymentRequest[];
};

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
const askedOn = (r: PaymentRequest) => new Date(r.at).toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" });
const cad = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "today", "tomorrow", "in 3 days"; null without a date. */
export function startWords(start: string | null, today: string): string | null {
  if (!start) return null;
  const n = daysBetween(today, start);
  if (n < 0) return `${-n} day${n === -1 ? "" : "s"} ago`;
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
}

export function nextStep({ view, p, plan, today, address, needsLinking, requests = [] }: NextInput): NextStep {
  const step = (group: NextGroup, tone: NextTone, text: string, sub: string | null, extra: Partial<NextStep> = {}): NextStep => ({ group, tone, step: text, sub, due: null, dueWhen: null, action: null, tags: [], ...extra });
  if (needsLinking) return step("act", "fix", "Link it to its opportunity", "Not on a GHL opportunity yet", { action: "link", tags: ["fix"] });
  if (!p) return step("soon", "wait", "Not in Notion yet", "No Titan Projects row for this job");
  if (!plan) return step("soon", "wait", p.payments === null ? "Payments couldn't be read" : "No contract total", p.payments === null ? "Refresh to read Notion again" : "Nothing to follow the payments against");

  if (view === "complete") {
    if (plan.balance <= 0) return step("done", "done", "Paid in full", p.end ? `Ended ${day(p.end)}` : null, { due: 0 });
    const money = { due: plan.balance, dueWhen: "balance" };
    const follow = completionFollowUp(p, plan);
    if (follow && follow <= today) return step("act", "collect", "Follow up on the final payment", "Two months since the end, paid on completion", { ...money, action: "final", tags: ["owing", "ready"] });
    if (follow) return step("soon", "wait", "Paid on completion", `Follow up from ${day(follow)}`, { ...money, tags: ["owing"] });
    const asked = lastAsked(requests, "final");
    if (asked) return step("soon", "wait", "Final payment requested", `Asked ${askedOn(asked)}; leaves when it's in the Payments Log`, { ...money, dueWhen: "requested", tags: ["owing", "asked"] });
    if (readyToCollect(p.ready)) return step("act", "collect", "Collect the final payment", p.end ? `Ended ${day(p.end)}` : null, { ...money, action: "final", tags: ["owing", "ready"] });
    return step("soon", "wait", "Not ready to collect", p.ready ?? "Ready to Collect is blank in Notion", { ...money, tags: ["owing", "notready"] });
  }

  // Won: something to fix first, then the money, then the dates.
  const started = hasStarted(p, today);
  const startIn = p.start ? daysBetween(today, p.start) : null;
  const thisWeek = !started && startIn !== null && startIn <= 7;
  const week: NextTag[] = thisWeek ? ["week"] : [];
  const onCompletion = onCompletionPlan(plan.stages);
  const dayOne = !onCompletion && plan.secondOwing > 0 ? { due: plan.secondOwing, dueWhen: started ? "due now" : "on day one" } : {};
  if (address === "Unconfirmed" || address === "No address")
    return step("act", "fix", "Confirm the site address", address === "No address" ? "No site address on the quote yet" : "The address isn't confirmed", { ...dayOne, action: "address", tags: ["fix", ...week] });
  // No payment plan (Albert, 2026-11-30, "yes build the fix"): a job won outside the app has no contract on its quote, so
  // its total is Notion's Value Approx and there are no stages to say what is due. Its balance is shown, and it is never
  // "Paid up to date": Act now once on site or starting this week, else Coming up. Not in Due now: nothing says how much.
  if (plan.stages.length === 0 && plan.balance > 0) {
    const when = started ? "On site" : p.start ? `Starts ${day(p.start)}` : "No start date yet";
    return step(started || thisWeek ? "act" : "soon", "wait", "No payment plan", `${when}. No contract on the quote, ${cad(plan.balance)} owing`, { due: plan.balance, dueWhen: "balance", tags: week });
  }
  if (onCompletion) return step(started || plan.balance <= 0 ? "done" : "soon", "done", "Paid on completion", "Nothing due until the work is done", { tags: week });
  if (started && plan.secondOwing > 0) {
    const asked = lastAsked(requests, "second");
    if (asked) return step("soon", "wait", "2nd payment requested", `Asked ${askedOn(asked)}; leaves when it's in the Payments Log`, { ...dayOne, dueWhen: "requested", tags: ["due"] });
    // A request goes only on a plan with a second payment of its own (three stages or more), as before.
    return step("act", "collect", "Collect the 2nd payment", p.start ? `On site since ${day(p.start)}` : "On site", { ...dayOne, action: plan.stages.length >= 3 ? "second" : null, tags: ["due"] });
  }
  if (!started && plan.depositOwing > 0) {
    const soonOrNone = startIn === null || thisWeek;
    return step(soonOrNone ? "act" : "soon", "collect", "Deposit not all in", startIn === null ? "No start date yet" : "A reminder goes 7 days before the start", { due: plan.depositOwing, dueWhen: "deposit", tags: soonOrNone ? ["due", ...week] : week });
  }
  if (thisWeek) return step("act", "wait", `Starts ${startWords(p.start, today)}`, plan.secondOwing > 0 ? `${cad(plan.secondOwing)} due on day one` : "Paid up to date", { ...dayOne, tags: week });
  if (!started) return step("soon", "wait", p.start ? `Starts ${day(p.start)}` : "No start date yet", "Deposit in", dayOne);
  return step("done", "done", "Paid up to date", "The final payment is at the end");
}
