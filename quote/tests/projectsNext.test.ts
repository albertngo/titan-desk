import { describe, expect, it } from "vitest";
import { planProgress } from "@/lib/calc";
import { nextStep, startWords } from "@/lib/projects/next";
import type { PaymentRequest } from "@/lib/projects/request";
import type { ProjectStatus } from "@/lib/projects/status";

/** What to do next on won and finished projects (Albert, 2026-11-29). Invented numbers only. */

const TODAY = "2026-11-29";
const project = (over: Partial<ProjectStatus> = {}): ProjectStatus => ({ start: null, end: null, walkthrough: null, workOrders: [], ready: null, deal: "Invoice", valueApprox: null, pm: null, payments: [], ...over });
const stages = [
  { label: "Deposit", when: "On acceptance", pay: "etransfer" as const, amount: 350 },
  { label: "Second payment", when: "First day on site", pay: "etransfer" as const, amount: 350 },
  { label: "Final payment", when: "On completion", pay: "etransfer" as const, amount: 300 },
];
const plan = (paid: number) => planProgress(stages, 1000, paid);
const asked = (kind: "second" | "final"): PaymentRequest => ({ at: "2026-11-28T15:00:00Z", by: "staff@example.com", as: null, kind, amount: 1, email: true }) as PaymentRequest;

describe("Won: the next step", () => {
  it("collects the second payment once on site, with the request button", () => {
    const n = nextStep({ view: "won", p: project({ start: "2026-11-27" }), plan: plan(350), today: TODAY });
    expect(n).toMatchObject({ group: "act", tone: "collect", step: "Collect the 2nd payment", due: 350, dueWhen: "due now", action: "second", tags: ["due"] });
  });
  it("moves to Coming up once the second payment was requested", () => {
    const n = nextStep({ view: "won", p: project({ start: "2026-11-27" }), plan: plan(350), today: TODAY, requests: [asked("second")] });
    expect(n).toMatchObject({ group: "soon", step: "2nd payment requested", dueWhen: "requested" });
  });
  it("puts a start this week in Act now, with what is due on day one", () => {
    const n = nextStep({ view: "won", p: project({ start: "2026-12-02" }), plan: plan(350), today: TODAY });
    expect(n).toMatchObject({ group: "act", step: "Starts in 3 days", due: 350, dueWhen: "on day one", action: null, tags: ["week"] });
  });
  it("flags a deposit not all in: Act now when the start is near or unknown, else Coming up", () => {
    expect(nextStep({ view: "won", p: project({ start: "2026-12-01" }), plan: plan(100), today: TODAY })).toMatchObject({ group: "act", step: "Deposit not all in", due: 250, dueWhen: "deposit" });
    expect(nextStep({ view: "won", p: project(), plan: plan(100), today: TODAY })).toMatchObject({ group: "act", sub: "No start date yet" });
    expect(nextStep({ view: "won", p: project({ start: "2027-01-10" }), plan: plan(100), today: TODAY })).toMatchObject({ group: "soon", step: "Deposit not all in" });
  });
  it("fixes the address or the link before anything else", () => {
    expect(nextStep({ view: "won", p: project({ start: "2026-11-27" }), plan: plan(350), today: TODAY, address: "Unconfirmed" })).toMatchObject({ group: "act", tone: "fix", action: "address", due: 350 });
    expect(nextStep({ view: "won", p: null, plan: null, today: TODAY, needsLinking: true })).toMatchObject({ group: "act", action: "link", tags: ["fix"] });
  });
  it("waits on a later start, and has nothing to do when paid up to date on site", () => {
    expect(nextStep({ view: "won", p: project({ start: "2027-01-10" }), plan: plan(350), today: TODAY })).toMatchObject({ group: "soon", step: "Starts Jan 10", dueWhen: "on day one" });
    expect(nextStep({ view: "won", p: project({ start: "2026-11-20" }), plan: plan(700), today: TODAY })).toMatchObject({ group: "done", step: "Paid up to date" });
  });
  it("never reads a job with no payment plan as paid up to date while money is owing (2026-11-30)", () => {
    // Won outside the app: no contract on the quote, so no stages and Notion's Value Approx as the total.
    const none = (paid: number) => planProgress([], 1000, paid);
    expect(nextStep({ view: "won", p: project({ start: "2026-11-29" }), plan: none(400), today: TODAY })).toMatchObject({ group: "act", step: "No payment plan", due: 600, dueWhen: "balance", action: null, tags: [] });
    expect(nextStep({ view: "won", p: project({ start: "2026-12-02" }), plan: none(0), today: TODAY })).toMatchObject({ group: "act", step: "No payment plan", tags: ["week"] });
    expect(nextStep({ view: "won", p: project({ start: "2027-01-10" }), plan: none(0), today: TODAY })).toMatchObject({ group: "soon", step: "No payment plan", sub: "Starts Jan 10. No contract on the quote, $1,000.00 owing" });
    expect(nextStep({ view: "won", p: project(), plan: none(0), today: TODAY })).toMatchObject({ group: "soon", sub: expect.stringMatching(/^No start date yet\./) });
    expect(nextStep({ view: "won", p: project({ start: "2026-11-20" }), plan: none(1000), today: TODAY })).toMatchObject({ group: "done", step: "Paid up to date" });
  });
  it("waits when Notion has no row or the payments couldn't be read", () => {
    expect(nextStep({ view: "won", p: null, plan: null, today: TODAY }).group).toBe("soon");
    expect(nextStep({ view: "won", p: project({ payments: null }), plan: null, today: TODAY }).step).toBe("Payments couldn't be read");
  });
});

describe("Complete: the next step", () => {
  const ended = (over: Partial<ProjectStatus> = {}) => project({ start: "2026-11-01", end: "2026-11-20", ...over });
  it("collects the final payment when Notion says ready", () => {
    expect(nextStep({ view: "complete", p: ended({ ready: "Ready to collect" }), plan: plan(700), today: TODAY })).toMatchObject({ group: "act", step: "Collect the final payment", due: 300, action: "final", tags: ["owing", "ready"] });
  });
  it("waits when requested, or when Notion lists something open", () => {
    expect(nextStep({ view: "complete", p: ended({ ready: "Ready to collect" }), plan: plan(700), today: TODAY, requests: [asked("final")] })).toMatchObject({ group: "soon", step: "Final payment requested", tags: ["owing", "asked"] });
    expect(nextStep({ view: "complete", p: ended({ ready: "Not ready: walkthrough" }), plan: plan(700), today: TODAY })).toMatchObject({ group: "soon", step: "Not ready to collect", sub: "Not ready: walkthrough", tags: ["owing", "notready"] });
  });
  it("has nothing to do when paid in full", () => {
    expect(nextStep({ view: "complete", p: ended(), plan: plan(1000), today: TODAY })).toMatchObject({ group: "done", step: "Paid in full" });
  });
});

describe("start words", () => {
  it("reads today, tomorrow, in N days and days ago", () => {
    expect(startWords("2026-11-29", TODAY)).toBe("today");
    expect(startWords("2026-11-30", TODAY)).toBe("tomorrow");
    expect(startWords("2026-12-04", TODAY)).toBe("in 5 days");
    expect(startWords("2026-11-27", TODAY)).toBe("2 days ago");
    expect(startWords(null, TODAY)).toBeNull();
  });
});
