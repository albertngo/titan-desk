import { describe, expect, it } from "vitest";
import type { CostLine } from "@/lib/projectWeek/model";
import {
  buildQaBoard,
  geoQuery,
  historyLine,
  makeSnapshot,
  nearbyJobs,
  nudgeText,
  owingLine,
  parseSnapshot,
  payoutFor,
  qaBoardBlocks,
  qaLogLine,
  qaMessages,
  qaWorkOrderOf,
  stripUnit,
  weekOf,
  whatChanged,
  woKey,
  type QaContractor,
  type QaProject,
  type QaWorkOrder,
} from "@/lib/qaDispatch/model";

// Invented people, places and money only (quote/CLAUDE.md hard rule 4).
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const TODAY = "2026-12-13"; // a Sunday
const ANA: QaContractor = { id: id(1), name: "Ana Tester", phone: "+15550000001", email: "ana@example.com", channels: ["SMS"], groupId: null, boardUrl: null, snapshot: null };
const project = (n: number, extra: Partial<QaProject> = {}): QaProject => ({ id: id(100 + n), customer: `Customer ${n}`, street: `${n} Sample St`, city: "Testville", phone: "+15550000100", camUrl: null, start: null, startEnd: null, end: null, walkthrough: null, contractors: [], ...extra });
const wo = (n: number, extra: Partial<QaWorkOrder> = {}): QaWorkOrder => ({ id: id(200 + n), label: `WO-${n}`, ref: `WO-ref-${n}`, status: "Notified Contractor", description: `Fix ${n}`, photos: null, opened: "2026-12-01", budget: 150, contractorId: ANA.id, projectId: id(100 + n), completed: null, history: null, ...extra });
const line = (projectId: string, extra: Partial<CostLine> = {}): CostLine => ({ id: id(900), name: "Install", projectId, assignedTo: [ANA.id], cost: 400, calculated: true, paid: false, fromCard: false, work: null, ...extra });

function board(open: QaWorkOrder[], lines: CostLine[] = [], completed: QaWorkOrder[] = [], contractor = ANA) {
  const projects = new Map([1, 2, 3, 4].map((n) => [id(100 + n), project(n)]));
  return buildQaBoard({ contractor, today: TODAY, open, completed, projects, pipeline: [], coords: new Map(), lines });
}

describe("QA dispatch in the app (2026-12-11)", () => {
  it("reads a work order row, with its ID as WO-84", () => {
    const w = qaWorkOrderOf({
      id: id(5).replace(/-/g, ""),
      properties: {
        ID: { unique_id: { prefix: "WO", number: 84 } },
        "Generated Reference": { title: [{ plain_text: "WO-Sample" }] },
        Status: { status: { name: "Sending...." } },
        "Budget Expense ($$ Payout)": { number: 120 },
        "Contractor To Fix": { relation: [{ id: id(1) }] },
        Project: { relation: [{ id: id(101) }] },
      },
    });
    expect(w).toMatchObject({ label: "WO-84", status: "Sending....", budget: 120, contractorId: id(1), projectId: id(101) });
  });

  it("only sums Calculated, unpaid lines for that contractor", () => {
    const p = id(101);
    expect(payoutFor(p, ANA.id, [])).toMatchObject({ payout: "to_calculate", held: 0, noLine: true });
    expect(payoutFor(p, ANA.id, [line(p)])).toMatchObject({ payout: "calculated", held: 400 });
    expect(payoutFor(p, ANA.id, [line(p), line(p, { calculated: false })])).toMatchObject({ payout: "partial", held: 400, pending: 1 });
    expect(payoutFor(p, ANA.id, [line(p, { paid: true })])).toMatchObject({ payout: "paid", held: 0 });
    expect(payoutFor(p, ANA.id, [line(p, { assignedTo: [id(2)] })])).toMatchObject({ payout: "to_calculate", noLine: true });
  });

  it("builds one contractor's board with only their open work orders, oldest first", () => {
    const b = board([wo(1, { opened: "2026-12-10" }), wo(2, { opened: "2026-11-01" }), wo(3, { contractorId: id(2) }), wo(4, { status: "Reviewing" })], [line(id(101))]);
    expect(b.items.map((it) => it.wo.label)).toEqual(["WO-2", "WO-1"]);
    expect(b.heldTotal).toBe(400);
    expect(owingLine(b)).toBe("You have 2 open work orders to complete before $400 in funds (plus more still to be calculated) can be released to you.");
  });

  it("thanks them for work completed in the last week", () => {
    const b = board([], [line(id(101))], [wo(1, { status: "Done", completed: "2026-12-10" }), wo(2, { status: "Done", completed: "2026-11-01" })]);
    expect(b.thanks).toBe("Thanks for completing Customer 1, $400 + any extras will be released to you for these projects shortly.");
  });

  it("pairs a fix only with the same contractor's jobs within 35 minutes", () => {
    const fix = { lat: 43.6, lon: -79.6 };
    const near = project(5, { contractors: [ANA.id], start: "2026-12-20" });
    const other = project(6, { contractors: [id(2)], start: "2026-12-20" });
    const far = project(7, { contractors: [ANA.id], start: "2026-12-20" });
    const coords = new Map([
      [near.id, { lat: 43.62, lon: -79.62 }],
      [other.id, { lat: 43.6, lon: -79.6 }],
      [far.id, { lat: 44.5, lon: -79.6 }],
    ]);
    const got = nearbyJobs(ANA.id, id(101), fix, [near, other, far], coords, TODAY);
    expect(got.map((n) => n.project.id)).toEqual([near.id]);
    expect(got[0].when).toBe("Dec 20");
  });

  it("strips the unit before looking an address up", () => {
    expect(stripUnit("41-2825 Sample Dr")).toBe("2825 Sample Dr");
    expect(stripUnit("2825 Sample Dr #41")).toBe("2825 Sample Dr");
    expect(geoQuery("12 Sample St Unit 3", "Testville")).toBe("12 Sample St, Testville, ON, Canada");
    expect(geoQuery(null, "Testville")).toBeNull();
  });

  it("a Sunday run is for the coming week", () => {
    expect(weekOf("2026-12-13")).toBe("2026-12-14");
    expect(weekOf("2026-12-16")).toBe("2026-12-14");
  });

  it("the weekly text is the fixed one", () => {
    const b = board([wo(1)], [line(id(101))]);
    expect(nudgeText(b, "https://example.notion.site/x", false)).toBe(
      "\u{1F527} TITAN WORK ORDERS (fix-ups)\n[Automated] Hello Ana. This is Titan Flooring.\n\nYou have 1 open work order to complete before $400 in funds can be released to you.\n\nHere are the weekly outstanding work orders. Please take a look and schedule as soon as possible: https://example.notion.site/x",
    );
  });

  it("a first Notify names only the pressed work order", () => {
    const b = board([wo(1), wo(2)]);
    const w = whatChanged(null, b, id(202));
    expect(w.lines).toEqual(["New: Customer 2, Testville - Fix 2"]);
    expect(w.marks).toEqual({ [woKey({ id: id(202) })]: "New" });
    expect(whatChanged("not json", b, null).lines).toBeNull();
  });

  it("lists new, updated, completed and off-the-list work orders and the change in money held", () => {
    const before = board([wo(1), wo(2), wo(3)], [line(id(101))]);
    const snap = makeSnapshot(before);
    expect(parseSnapshot(snap)?.w).toHaveLength(3);
    const after = board([wo(1, { budget: 200, description: "Fix 1, more notes" }), wo(4)], [], [wo(2, { status: "Done", completed: "2026-12-12" })]);
    const w = whatChanged(snap, after, null);
    expect(w.lines).toEqual(["New: Customer 4, Testville - Fix 4", "Updated: Customer 1 - fix budget $150 → $200, new notes", "Completed: Customer 2. Thank you!", "Off your list: Customer 3", "Held for you: $400 → $0"]);
    after.changes = w.lines;
    expect(nudgeText(after, "https://example.notion.site/x", true)).toContain("Your work orders board was just updated. What changed since our last message:\n- New: Customer 4");
  });

  it("says nothing changed when nothing did", () => {
    const b = board([wo(1)]);
    const w = whatChanged(makeSnapshot(b), b, id(201));
    expect(w.lines).toEqual([]);
    b.changes = w.lines;
    expect(nudgeText(b, "L", true)).toContain("Nothing changed since our last message.");
  });

  it("sends only on selected channels that have their contact, and says why one was skipped", () => {
    const b = board([wo(1)], [], [], { ...ANA, channels: ["SMS", "WhatsApp Group", "Email"] });
    const { messages, skipped } = qaMessages(b, "https://example.notion.site/x", false);
    expect(messages.map((m) => m.channel)).toEqual(["SMS", "Email"]);
    expect(messages[1].subject).toBe("\u{1F527} Titan Flooring work orders - 1 open work order to schedule (week of Dec 14)");
    expect(skipped).toEqual(["WhatsApp Group is selected but there is no WhatsApp Group ID in Titan Team."]);
    expect(qaMessages(board([wo(1)], [], [], { ...ANA, channels: [] }), "L", false).messages).toEqual([]);
  });

  it("the board shows what changed, the money held and one card per work order, and never a customer balance", () => {
    const b = board([wo(1)], [line(id(101))]);
    const w = whatChanged(null, b, id(201));
    b.changes = w.lines;
    b.marks = w.marks;
    const blocks = qaBoardBlocks(b, "Dec 13, 2026");
    const json = JSON.stringify(blocks);
    expect(json).toContain("What changed since our last message (Dec 13)");
    expect(json).toContain("Owing to you on these projects");
    expect(json).toContain("1. Customer 1 \u{1F195} New - 1 Sample St, Testville");
    expect(json).not.toMatch(/[Bb]alance/);
    const empty = JSON.stringify(qaBoardBlocks(board([]), "Dec 13, 2026"));
    expect(empty).toContain("No open work orders this week. Thanks!");
  });

  it("writes the send log and Sent History lines", () => {
    expect(qaLogLine({ memberId: ANA.id, name: ANA.name, status: "Needs Manual", channel: "SMS", test: true, count: 2, reason: "No phone." }, "2026-12-14", "Notify button, WO-84", "Dec 13, 2026, 9:00 a.m.")).toBe(
      "Dec 13, 2026, 9:00 a.m.: Needs Manual. QA Dispatch week of Dec 14, 2 work orders (SMS, Test, Notify button, WO-84). No phone.",
    );
    expect(historyLine("Dec 13", { ok: true, name: "Ana Tester", channels: ["SMS", "WhatsApp"] })).toBe("Dec 13: Notified Ana by SMS, WhatsApp (board link).");
    expect(historyLine("Dec 13", { ok: false, reason: "no channels." })).toBe("Dec 13: Manual send needed - no channels.");
  });
});
