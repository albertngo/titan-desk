import { describe, expect, it, vi } from "vitest";
import { snapshotOf, changesSince, needsHeadsUp } from "@/lib/projectWeek/changes";
import { anchorLink, boardBlocks, boardBody, boardTop, buildBoard, jobSize, summaryTable, crewProblems, datesFor, membersToBuild, messagesFor, messageText, nextWeek, PW_LABEL, payoutFor, strayLines, torontoToday, type CostLine, type Job, type Member } from "@/lib/projectWeek/model";
import { cardMark, cleanGroupId, costLineOf, crewOf, jobOf, memberOf, payeeOf, snapshotKey } from "@/lib/projectWeek/rows";
import { QA_LABEL } from "@/lib/qaDispatch/model";

/** Installer Project Week (Albert, 2026-11-24). Invented people, jobs and amounts only. */

const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const J1 = "11111111-1111-1111-1111-111111111111";
const J2 = "22222222-2222-2222-2222-222222222222";
const OLD = "33333333-3333-3333-3333-333333333333";

const member = (id: string, name: string, extra: Partial<Member> = {}): Member => ({ id, name, phone: "+15550000000", channels: ["SMS"], groupId: null, boardUrl: null, ...extra });
const job = (id: string, start: string | null, contractors: string[], extra: Partial<Job> = {}): Job => ({
  id,
  customer: "Pat Example",
  street: "1 Test St",
  city: "Testville",
  phone: "+15551112222",
  type: "Flooring",
  start,
  end: null,
  contractors,
  shareLink: "https://app.companycam.com/galleries/test",
  ...extra,
});
let n = 0;
const line = (projectId: string, assignedTo: string[], cost: number | null, extra: Partial<CostLine> = {}): CostLine => ({
  id: `0000000${++n}`.slice(-8) + "-0000-0000-0000-000000000000",
  name: "Labour",
  projectId,
  assignedTo,
  cost,
  calculated: true,
  paid: false,
  fromCard: true,
  ...extra,
});

// Wednesday 2026-11-25: the next week is Mon Nov 30 to Sun Dec 6.
const today = "2026-11-25";
const week = nextWeek(today);

describe("the week", () => {
  it("is the next Monday to Sunday, a full week ahead on a Monday", () => {
    expect(nextWeek("2026-11-25")).toEqual({ mon: "2026-11-30", sun: "2026-12-06" });
    expect(nextWeek("2026-11-30")).toEqual({ mon: "2026-12-07", sun: "2026-12-13" });
    expect(nextWeek("2026-11-29")).toEqual({ mon: "2026-11-30", sun: "2026-12-06" });
  });
  it("uses Toronto's date", () => {
    expect(torontoToday(new Date("2026-11-26T03:30:00Z"))).toBe("2026-11-25");
  });
});

describe("two installers on one job", () => {
  const jobs = [job(J1, "2026-12-01", [A, B])];
  const lines = [line(J1, [A], 800), line(J1, [B], 450)];
  const a = buildBoard({ member: member(A, "Alex One"), week, today, jobs, projects: new Map(), lines, openWorkOrders: [] });
  const b = buildBoard({ member: member(B, "Bo Two"), week, today, jobs, projects: new Map(), lines, openWorkOrders: [] });

  it("each sees only their own amount", () => {
    expect(a.jobs[0].payout).toEqual({ kind: "final", amount: 800 });
    expect(b.jobs[0].payout).toEqual({ kind: "final", amount: 450 });
    expect(JSON.stringify(boardBlocks(a, new Map(), "now"))).not.toContain("450");
    expect(JSON.stringify(boardBlocks(b, new Map(), "now"))).not.toContain("800");
  });

  it("each page carries only that installer's card pictures", () => {
    expect(a.jobs[0].cardLineIds).toEqual([lines[0].id]);
    expect(b.jobs[0].cardLineIds).toEqual([lines[1].id]);
  });

  it("each text names only them and their total", () => {
    expect(messageText(a, "https://x.test/a")).toContain("Hello Alex.");
    // No payout total in the text (2026-11-25): payouts are on the page only.
    expect(messageText(a, "https://x.test/a")).not.toContain("800");
    expect(messageText(a, "https://x.test/a")).not.toContain("450");
  });
});

describe("what a page holds", () => {
  it("only jobs the installer is on, in the week", () => {
    const jobs = [job(J1, "2026-12-01", [A]), job(J2, "2026-12-02", [B]), job(OLD, "2026-12-08", [A])];
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs, projects: new Map(), lines: [], openWorkOrders: [] });
    expect(board.jobs.map((j) => j.job.id)).toEqual([J1]);
  });

  it("a job without a calculated line reads pending, and that never blocks it", () => {
    const jobs = [job(J1, "2026-12-01", [A])];
    expect(payoutFor(J1, A, [])).toEqual({ kind: "pending" });
    expect(payoutFor(J1, A, [line(J1, [A], 500, { calculated: false })])).toEqual({ kind: "pending" });
    expect(payoutFor(J1, A, [line(J1, [A], 500), line(J1, [A], 100, { calculated: false })])).toEqual({ kind: "partial", amount: 500 });
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs, projects: new Map(), lines: [], openWorkOrders: [] });
    expect(board.pending).toBe(1);
    expect(JSON.stringify(boardBlocks(board, new Map(), "now"))).toContain("Pending, your project manager will confirm");
  });

  it("paid lines don't count", () => {
    expect(payoutFor(J1, A, [line(J1, [A], 500, { paid: true })])).toEqual({ kind: "pending" });
  });

  it("ready to be paid: calculated, unpaid, ended, and on hold while their own work order there is open", () => {
    const ended = job(OLD, "2026-11-01", [A], { end: "2026-11-10", customer: "Sam Past", city: "Oldtown" });
    const lines = [line(OLD, [A], 300), line(OLD, [B], 999)];
    const projects = new Map([[OLD, ended]]);
    const free = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [], projects, lines, openWorkOrders: [] });
    expect(free.ready.map((r) => [r.label, r.amount, r.held])).toEqual([["Sam Past · 1 Test St, Oldtown · Flooring", 300, false]]);
    expect(free.readyTotal).toBe(300);
    // Finished jobs show no dollar amount, on the page or in the text (Albert, 2026-11-25).
    expect(JSON.stringify(boardBlocks(free, new Map(), "now"))).not.toContain("300");
    expect(JSON.stringify(boardBlocks(free, new Map(), "now"))).toContain("payment is on the way".replace("p", "P"));
    expect(messageText(free, "https://x.test/a")).not.toContain("300");
    expect(messageText(free, "https://x.test/a")).toContain("payment is on the way");
    const held = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [], projects, lines, openWorkOrders: [{ projectId: OLD, contractorIds: [A] }] });
    expect(held.ready[0].held).toBe(true);
    expect(held.readyTotal).toBe(0);
    // Someone else's open work order doesn't hold Alex's pay.
    const other = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [], projects, lines, openWorkOrders: [{ projectId: OLD, contractorIds: [B] }] });
    expect(other.ready[0].held).toBe(false);
  });

  it("a project that hasn't ended isn't ready to be paid", () => {
    const running = job(OLD, "2026-11-20", [A], { end: "2026-12-01" });
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [], projects: new Map([[OLD, running]]), lines: [line(OLD, [A], 300)], openWorkOrders: [] });
    expect(board.ready).toEqual([]);
  });

  it("a line assigned to someone not on the job is on nobody's page, and reported", () => {
    const jobs = [job(J1, "2026-12-01", [A])];
    const stray = line(J1, [B], 777);
    expect(strayLines(jobs, [stray]).map((s) => s.line.id)).toEqual([stray.id]);
    const a = buildBoard({ member: member(A, "Alex One"), week, today, jobs, projects: new Map(), lines: [stray], openWorkOrders: [] });
    const b = buildBoard({ member: member(B, "Bo Two"), week, today, jobs, projects: new Map(), lines: [stray], openWorkOrders: [] });
    expect(JSON.stringify(boardBlocks(a, new Map(), "now"))).not.toContain("777");
    expect(b.jobs).toEqual([]);
    expect(b.ready).toEqual([]);
  });

  it("a missing share link says so", () => {
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [job(J1, "2026-12-01", [A], { shareLink: null })], projects: new Map(), lines: [], openWorkOrders: [] });
    expect(JSON.stringify(boardBlocks(board, new Map(), "now"))).toContain("Scope link coming");
  });

  it("pages are built for everyone on a week job or with something ready", () => {
    const team = [member(A, "Alex One"), member(B, "Bo Two"), member(OLD, "Cy Three")];
    expect(membersToBuild(team, [job(J1, "2026-12-01", [A])], [line(OLD, [B], 10)]).map((m) => m.id)).toEqual([A, B]);
  });
});

describe("texts", () => {
  const board = buildBoard({ member: member(A, "Alex One", { channels: ["SMS", "WhatsApp Group", "Email"], groupId: "120363000000000000@g.us" }), week, today, jobs: [job(J1, "2026-12-01", [A])], projects: new Map(), lines: [line(J1, [A], 800)], openWorkOrders: [] });

  it("one per selected channel (Email only with an address), each to that installer's own number or group", () => {
    const m = messagesFor(board, "https://x.test/a");
    expect(m.map((x) => [x.channel, x.phone, x.whatsapp_group_id])).toEqual([
      ["SMS", "+15550000000", null],
      ["WhatsApp Group", null, "120363000000000000@g.us"],
    ]);
  });

  it("email goes to their Titan Team Email with a subject, only when Email is ticked", () => {
    const withEmail = { ...board, member: { ...board.member, channels: ["Email"], email: "alex@example.test" } };
    expect(messagesFor(withEmail, "https://x.test/a")).toEqual([
      { channel: "Email", phone: null, whatsapp_group_id: null, email: "alex@example.test", subject: "\u{1F4C5} Your project week, Mon Nov 30 to Sun Dec 6", text: messageText(withEmail, "https://x.test/a").replace(`${PW_LABEL}\n`, "") , cc: [], reply_to: [] },
    ]);
    expect(messagesFor({ ...withEmail, member: { ...withEmail.member, email: "not-an-email" } }, "https://x.test/a")).toEqual([]);
    expect(messagesFor({ ...withEmail, member: { ...withEmail.member, channels: ["SMS"], phone: null } }, "https://x.test/a")).toEqual([]);
  });

  it("a channel without its contact is skipped, never swapped", () => {
    const noPhone = { ...board, member: { ...board.member, phone: null } };
    expect(messagesFor(noPhone, "https://x.test/a").map((x) => x.channel)).toEqual(["WhatsApp Group"]);
  });

  it("opens with its own label, unlike the QA dispatch, and carries no em dash", () => {
    const t = messageText(board, "https://x.test/a");
    expect(t.startsWith("\u{1F4C5} TITAN PROJECT WEEK (your schedule)\nHello Alex. This is Titan Flooring.")).toBe(true);
    expect(PW_LABEL).not.toBe(QA_LABEL);
    expect(t).toContain("Mon Nov 30 to Sun Dec 6");
    expect(t).not.toMatch(/[—–]/);
    expect(JSON.stringify(boardBlocks(board, new Map(), "now"))).not.toMatch(/[—–]/);
  });

  it("the email doesn't repeat the label its subject already carries (Albert, 2026-12-12)", () => {
    const b = { ...board, member: { ...board.member, channels: ["SMS", "Email"], email: "alex@example.test", phone: "+15550000000" } };
    const [sms, mail] = messagesFor(b, "https://x");
    expect(sms.text.startsWith(`${PW_LABEL}\nHello Alex.`)).toBe(true);
    expect(mail.channel).toBe("Email");
    expect(mail.subject?.startsWith("\u{1F4C5} ")).toBe(true);
    expect(mail.text.startsWith("Hello Alex. This is Titan Flooring.")).toBe(true);
    expect(mail.text).not.toContain("TITAN PROJECT WEEK");
  });
});

describe("reading Notion rows", () => {
  it("reads a Titan Team row, its group id bare", () => {
    const m = memberOf({
      id: A.replace(/-/g, ""),
      properties: {
        Name: { title: [{ plain_text: "Alex One" }] },
        Phone: { phone_number: "+15550000000" },
        "Dispatch Channels": { multi_select: [{ name: "Email" }] },
        "Project Week Channels": { multi_select: [{ name: "WhatsApp" }] },
        "WhatsApp Group ID": { rich_text: [{ plain_text: "[120363000000000000@g.us](mailto:120363000000000000@g.us)" }] },
        "Rate Card Name": { rich_text: [{ plain_text: "Crew A" }] },
        "Project Week Link": { url: "https://example.notion.site/abc" },
      },
    });
    expect(m.channels).toEqual(["WhatsApp"]); // its own column, never the QA dispatch's
    expect(m).toMatchObject({ id: A, name: "Alex One", groupId: "120363000000000000@g.us", boardUrl: "https://example.notion.site/abc" });
    expect(cleanGroupId(null)).toBeNull();
  });

  it("reads a project, keeping only an https share link", () => {
    const j = jobOf({
      id: J1,
      properties: {
        Name: { rich_text: [{ plain_text: "Pat Example" }] },
        "Confirmed Start Date": { date: { start: "2026-12-01T08:00:00.000-05:00" } },
        Contractor: { relation: [{ id: A }, { id: B }] },
        "CCAM Share Link": { url: "javascript:alert(1)" },
      },
    });
    expect(j.start).toBe("2026-12-01");
    expect(j.contractors).toEqual([A, B]);
    expect(j.shareLink).toBeNull();
  });

  it("reads a cost line: paid is a Paid Reference, the app's own lines carry the mark", () => {
    const l = costLineOf({
      id: J2,
      properties: {
        Project: { relation: [{ id: J1 }] },
        "Assigned To": { relation: [{ id: A }] },
        Cost: { number: 800 },
        "Calculated (1/3)": { checkbox: true },
        "Paid Reference (3/3)": { rich_text: [] },
        Notes: { rich_text: [{ plain_text: `${cardMark("recAAAAAAAAAAAAAA", "c1")} Made by the quote app.` }] },
      },
    });
    expect(l).toMatchObject({ projectId: J1, assignedTo: [A], cost: 800, calculated: true, paid: false, fromCard: true });
  });

  it("reads a Titan Team row as a payout card's contractor: Name, the old Rate Card Name, Active and Role", () => {
    const p = payeeOf({ id: A.replace(/-/g, ""), properties: { Name: { title: [{ plain_text: "Crew A" }] }, "Rate Card Name": { rich_text: [{ plain_text: "CREW" }] }, Active: { checkbox: true }, Role: { multi_select: [{ name: "Subcontractor" }] } } });
    expect(p).toEqual({ id: A, name: "Crew A", oldName: "CREW", active: true, roles: ["Subcontractor"] });
  });
});

describe("the payment type on each job (2026-12-05)", () => {
  it("reads Type of Deal and shows it as one line on every job", () => {
    const j = jobOf({ id: J1, properties: { "Confirmed Start Date": { date: { start: "2026-12-01" } }, Contractor: { relation: [{ id: A }] }, "Type of Deal": { select: { name: "Cash" } } } });
    expect(j.deal).toBe("Cash");
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [j, job(J2, "2026-12-02", [A], { deal: "Invoice" })], projects: new Map(), lines: [], openWorkOrders: [] });
    const text = JSON.stringify(boardBlocks(board, new Map(), "now"));
    expect(text.match(/Payment type: /g)).toHaveLength(2);
    expect(text).toContain('"content":"Cash"');
    expect(text).toContain('"content":"Invoice"');
  });

  it("an empty Type of Deal reads To be confirmed", () => {
    const board = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [job(J1, "2026-12-01", [A])], projects: new Map(), lines: [], openWorkOrders: [] });
    expect(JSON.stringify(boardBlocks(board, new Map(), "now"))).toContain('"content":"To be confirmed"');
  });
});

describe("the work, in the standard layout (2026-11-25)", () => {
  it("sorts items into Install, Remove and Stairs, and counts the stairs", async () => {
    const { workFromItems, workLines, workKind } = await import("@/lib/projectWeek/work");
    const w = workFromItems([
      { section: "Install", description: "Engineered hardwood", qty: 650, uom: "sf" },
      { section: "Install", description: "Vinyl plank", qty: 120, uom: "sf" },
      { section: "Removal", description: "Carpet", qty: 400, uom: "sf" },
      { section: "Prep", description: "Floor levelling", qty: 200, uom: "sf" },
      { section: "Stairs", description: "Oak tread cap", qty: 14, uom: "steps" },
      { section: "Stairs", description: "Oak riser", qty: 16, uom: "steps" },
      { section: "Stairs", description: "Vinyl riser wrap", qty: 16, uom: "pcs" },
      { section: "Stairs", description: "Refinish handrail", qty: 12, uom: "ft" },
      { section: "Stairs", description: "Iron spindles", qty: 20, uom: "pcs" },
      { section: "Stairs", description: "Newel post", qty: 2, uom: "pcs" },
      { section: "Stairs", description: "Stair nosing", qty: 14, uom: "ft" },
      { section: "Disposal", description: "Bin", qty: 1, uom: null },
    ])!;
    expect(workLines(w)).toEqual([
      { label: "Install", text: "650sf Engineered hardwood" },
      { label: "Install", text: "120sf Vinyl plank" },
      { label: "Remove", text: "400sf Carpet" },
      { label: "Prep", text: "200sf Floor levelling" },
      { label: "Stairs", text: "New Steps, Refinish - 14 steps | 20 spindles | 2 posts | 12ft handrails | 14ft nosings" },
    ]);
    expect(workKind(w, "Both")).toBe("Flooring & Stairs");
    expect(workKind(w, null)).toBe("Flooring & Stairs");
    expect(workKind({ ...w, install: [], remove: [], prep: [] }, null)).toBe("Stairs Only");
  });

  it("a payout card's ticked lines round-trip through the Project Costs Notes", async () => {
    const { cardScope } = await import("@/lib/payout/cards");
    const { workOf } = await import("@/lib/projectWeek/rows");
    const { parseWork, workLines } = await import("@/lib/projectWeek/work");
    const l = (section: string, description: string, qty: number | null, uom: string, on = true) => ({ id: description, ref: null, option: null, section, description, area: "", uom, qty, rate: 1, cardRate: null, on });
    const stored = cardScope({ lines: [l("Install", "Install engineered", 650, "sf"), l("Removal", "Remove carpet", 400, "sf", false)] });
    const notes = `${cardMark("recAAAAAAAAAAAAAA", "c1")} Work: ${stored}. Made by the quote app from the payout card. Change the card in the quote app, not this line.`;
    expect(workLines(parseWork(workOf(notes))!)).toEqual([{ label: "Install", text: "650sf Install engineered" }]);
    expect(workOf("typed by hand")).toBeNull();
  });

  it("the accepted quote's sections give the same shape, never a price", async () => {
    const { scopeFromCopy } = await import("@/lib/projectWeek/scope");
    const { workLines } = await import("@/lib/projectWeek/work");
    const item = (description: string, qty: number | null, uom: string | null, optional = false) => ({ kind: "item" as const, n: 1, description, note: null, qty, uom, wastePct: null, unitPrice: 9.99, minimum: false, amount: 1234.56, optional });
    const copy = { options: [{ name: "Option 1", sections: [{ name: "Install", total: 9, lines: [item("Engineered hardwood", 650, "sf"), item("Upgrade underpad", 650, "sf", true)] }, { name: "Discounts", total: -1, lines: [item("Loyalty", 1, null)] }] }] } as unknown as import("@/lib/send/copy").CustomerCopy;
    const lines = workLines(scopeFromCopy(copy)!);
    expect(lines).toEqual([{ label: "Install", text: "650sf Engineered hardwood" }]);
    expect(JSON.stringify(lines)).not.toMatch(/9\.99|1234/);
  });

  it("on the page: the installer's own card work wins over the quote, another installer's never shows", async () => {
    const { serializeWork } = await import("@/lib/projectWeek/work");
    const mine = serializeWork({ install: ["650 sf Install engineered"], remove: [], stairTypes: [], stairs: { steps: 0, spindles: 0, posts: 0, handrails: 0, nosings: 0 } });
    const theirs = serializeWork({ install: [], remove: [], stairTypes: ["Refinish"], stairs: { steps: 14, spindles: 0, posts: 0, handrails: 0, nosings: 0 } });
    const quote = { install: ["700 sf From the quote"], remove: [], stairTypes: [], stairs: { steps: 0, spindles: 0, posts: 0, handrails: 0, nosings: 0 } };
    const j = job(J1, "2026-12-01", [A, B], { type: "Both", quoteScope: quote });
    const withCard = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [j], projects: new Map(), lines: [line(J1, [A], 800, { work: mine }), line(J1, [B], 300, { work: theirs })], openWorkOrders: [] });
    const text = JSON.stringify(boardBlocks(withCard, new Map(), "now"));
    expect(text).toContain("Flooring & Stairs");
    expect(text).toContain("650 sf Install engineered");
    expect(text).not.toContain("Refinish");
    expect(text).not.toContain("From the quote");
    const noCard = buildBoard({ member: member(A, "Alex One"), week, today, jobs: [j], projects: new Map(), lines: [], openWorkOrders: [] });
    expect(JSON.stringify(boardBlocks(noCard, new Map(), "now"))).toContain("700 sf From the quote");
  });
});

describe("the send log on a Titan Team row (2026-11-25)", () => {
  it("says Needs Manual if anything failed, with the reason on the line", async () => {
    const { logLine, memberStatus } = await import("@/lib/projectWeek/model");
    const ok = { memberId: "m", name: "Alex One", status: "Sent Successfully" as const, channel: "SMS", test: true, jobs: 2, reason: null };
    const bad = { ...ok, status: "Needs Manual" as const, channel: "None", reason: "No Project Week Channels set." };
    expect(memberStatus([ok])).toBe("Sent Successfully");
    expect(memberStatus([ok, bad])).toBe("Needs Manual");
    const week = { mon: "2026-11-30", sun: "2026-12-06" };
    expect(logLine(ok, week, "Send my week", "Nov 25, 2026, 4:12 p.m.")).toMatch(/^Nov 25, 2026, 4:12 p\.m\.: Sent Successfully\. Project Week .+, 2 jobs \(SMS, Test, Send my week\)\.$/);
    expect(logLine(bad, week, "Send all", "now")).toMatch(/: Needs Manual\. .+ \(Test, Send all\)\. No Project Week Channels set\.$/);
  });
});

describe("the Dispatch Log columns on a Titan Team page (2026-11-25)", () => {
  it("are Project Week on the left and QA Dispatch on the right, found by their headings", async () => {
    const { dispatchLogBlocks, isDispatchColumns } = await import("@/lib/projectWeek/model");
    const json = JSON.stringify(dispatchLogBlocks());
    expect(json.indexOf("Project Week")).toBeLessThan(json.indexOf("QA Dispatch"));
    expect(json).toContain('"type":"column_list"');
    expect(isDispatchColumns(["Project Week", "QA Dispatch"])).toBe(true);
    expect(isDispatchColumns(["QA Dispatch", "Project Week"])).toBe(false);
    expect(isDispatchColumns(["Project Week"])).toBe(false);
  });
});

describe("every upcoming job (2026-11-25)", () => {
  it("takes jobs starting today or later, and ones still running, grouped by week on the page", async () => {
    const { jobInWindow, upcoming, mondayOf, periodLabel } = await import("@/lib/projectWeek/model");
    const w = upcoming("2026-11-25");
    expect(jobInWindow({ start: "2027-03-01", end: null }, w)).toBe(true);
    expect(jobInWindow({ start: "2026-11-20", end: "2026-11-26" }, w)).toBe(true);
    expect(jobInWindow({ start: "2026-11-20", end: "2026-11-24" }, w)).toBe(false);
    expect(jobInWindow({ start: null, end: null }, w)).toBe(false);
    expect(mondayOf("2026-12-03")).toBe("2026-11-30");
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(periodLabel(w)).toBe("Wed Nov 25 on");
  });
});

describe("the card pictures fold under Your payout (2026-11-25)", () => {
  it("is a toggle holding the pictures when there are any, a plain line when not", async () => {
    const { boardBlocks } = await import("@/lib/projectWeek/model");
    const job = { id: "j1", customer: "Sam Test", street: "1 Test St", city: "Testville", phone: null, type: "Flooring", start: "2026-12-01", end: null, contractors: ["m1"], shareLink: null, camUrl: null };
    const board = { member: { id: "m1", name: "Alex One", phone: null, channels: [], groupId: null, email: null, boardUrl: null }, week: { mon: "2026-11-25", sun: "9999-12-31" }, jobs: [{ job, payout: { kind: "final", amount: 500 }, cardLineIds: [], work: null }], ready: [], weekTotal: 500, pending: 0, readyTotal: 0 } as unknown as Parameters<typeof boardBlocks>[0];
    const withPics = boardBlocks(board, new Map([["j1", ["up1", "up2"]]]), "now") as { type: string; toggle?: { children: { type: string }[] } }[];
    const t = withPics.find((b) => b.type === "toggle")!;
    expect(t.toggle!.children.map((c) => c.type)).toEqual(["image", "image"]);
    expect(withPics.filter((b) => b.type === "image")).toEqual([]);
    const none = boardBlocks(board, new Map(), "now") as { type: string }[];
    expect(none.some((b) => b.type === "toggle")).toBe(false);
  });
});

describe("what changed since the last text (2026-11-25)", () => {
  it("names only what changed, in a fixed order, and says so when nothing did", async () => {
    const { changesSince } = await import("@/lib/projectWeek/changes");
    const prev = { v: 1 as const, j: { a1: ["2026-12-01", "", "h1", "w1", "p1", 0] as [string, string, string, string, string, 0 | 1], b2: ["2026-12-03", "", "h2", "w2", "p2", 1] as [string, string, string, string, string, 0 | 1] }, r: [] };
    expect(changesSince(prev, prev, "2026-11-25")).toEqual([]);
    const now = { v: 1 as const, j: { a1: ["2026-12-02", "", "h1", "w9", "p9", 1] as [string, string, string, string, string, 0 | 1], c3: ["2026-12-09", "", "h3", "", "p3", 0] as [string, string, string, string, string, 0 | 1] }, r: ["l1"] };
    expect(changesSince(prev, now, "2026-11-25")).toEqual(["Extra job", "Job removed", "Some dates changed", "Scope changed", "Payout updated", "Photos added", "Payment on the way"]);
    // A job that dropped off because it ended isn't "removed".
    expect(changesSince(prev, { ...prev, j: { a1: prev.j.a1 } }, "2026-12-05")).toEqual([]);
  });

  it("the text carries the phrases, no dollar amount, and nothing extra on a first text", async () => {
    const { messageText, buildBoard } = await import("@/lib/projectWeek/model");
    const board = buildBoard({ member: { id: "m1", name: "Alex One", phone: null, channels: [], groupId: null, boardUrl: null }, week: { mon: "2026-11-25", sun: "9999-12-31" }, today: "2026-11-25", jobs: [], projects: new Map(), lines: [], openWorkOrders: [] });
    expect(messageText({ ...board, changes: null }, "https://x.test/a")).not.toMatch(/What's new|No changes/);
    expect(messageText({ ...board, changes: [] }, "https://x.test/a")).toContain("No changes since your last update.");
    expect(messageText({ ...board, changes: ["Extra job", "Some dates changed"] }, "https://x.test/a")).toContain("What's new: Extra job, Some dates changed.");
  });
});

describe("the What changed box at the top of the page (2026-11-25)", () => {
  it("names the job and its old and new day, and shows nothing without a last update", async () => {
    const { changeDetails, snapshotOf } = await import("@/lib/projectWeek/changes");
    const { boardBlocks } = await import("@/lib/projectWeek/model");
    const job = { id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", customer: "Sam Test", street: "1 Test St", city: "Testville", phone: null, type: "Flooring", start: "2026-12-02", end: null, contractors: ["m1"], shareLink: null, camUrl: null };
    const board = { member: { id: "m1", name: "Alex One", phone: null, channels: [], groupId: null, boardUrl: null }, week: { mon: "2026-11-25", sun: "9999-12-31" }, jobs: [{ job, payout: { kind: "pending" }, cardLineIds: [], work: null }], ready: [], weekTotal: 0, pending: 1, readyTotal: 0 } as unknown as Parameters<typeof boardBlocks>[0];
    const before = snapshotOf({ ...board, jobs: [{ ...board.jobs[0], job: { ...job, start: "2026-11-30" } }] });
    const details = changeDetails(before, board, "2026-11-25");
    expect(details).toEqual(["Sam, Testville: moved from Mon Nov 30 to Wed Dec 2."]);
    const blocks = JSON.stringify(boardBlocks({ ...board, details, lastSentOn: "2026-11-24" }, new Map(), "now"));
    expect(blocks).toContain('"type":"callout"');
    expect(blocks).toContain("What changed since your last update (Tue Nov 24)");
    expect(JSON.stringify(boardBlocks(board, new Map(), "now"))).not.toContain("callout");
  });
});

describe("the Friday send and the 3-day heads-up (2026-11-25)", () => {
  it("heads-up only for a near job added, removed, moved or re-addressed", async () => {
    const { needsHeadsUp, torontoClock } = await import("@/lib/projectWeek/changes");
    type T = [string, string, string, string, string, 0 | 1];
    const prev = { v: 1 as const, j: { a: ["2026-11-27", "", "h", "w", "p", 0] as T, far: ["2026-12-20", "", "h", "w", "p", 0] as T }, r: [] };
    const today = "2026-11-25";
    expect(needsHeadsUp(prev, prev, today)).toBe(false);
    expect(needsHeadsUp(prev, { ...prev, j: { ...prev.j, a: ["2026-11-28", "", "h", "w", "p", 0] as T } }, today)).toBe(true);
    expect(needsHeadsUp(prev, { ...prev, j: { ...prev.j, a: ["2026-11-27", "", "h2", "w", "p", 0] as T } }, today)).toBe(true);
    expect(needsHeadsUp(prev, { ...prev, j: { ...prev.j, a: ["2026-11-27", "", "h", "w2", "p2", 1] as T } }, today)).toBe(false);
    expect(needsHeadsUp(prev, { ...prev, j: { ...prev.j, far: ["2026-12-21", "", "h", "w", "p", 0] as T } }, today)).toBe(false);
    expect(needsHeadsUp(prev, { ...prev, j: { far: prev.j.far } }, today)).toBe(true);
    expect(needsHeadsUp(prev, { ...prev, j: { ...prev.j, n: ["2026-11-26", "", "h", "w", "p", 0] as T } }, today)).toBe(true);
    // Fri Nov 27 2026, 3:10 pm Toronto is 20:10 UTC (EST).
    expect(torontoClock(new Date("2026-11-27T20:10:00Z"))).toEqual({ weekday: 5, hour: 15 });
  });
});

describe("the project manager on the email (2026-11-25)", () => {
  it("CCs every PM on their jobs and sets them as Reply-To, once each", async () => {
    const { messagesFor, buildBoard } = await import("@/lib/projectWeek/model");
    const board = buildBoard({ member: { id: "m1", name: "Alex One", phone: null, channels: ["Email"], groupId: null, email: "alex@example.test", boardUrl: null }, week: { mon: "2026-11-25", sun: "9999-12-31" }, today: "2026-11-25", jobs: [], projects: new Map(), lines: [], openWorkOrders: [] });
    const pms = [{ name: "Pat Manager", email: "pat@example.test" }];
    const [m] = messagesFor({ ...board, pms }, "https://x.test/a");
    expect(m.cc).toEqual([{ address: "pat@example.test", name: "Pat Manager" }]);
    expect(m.reply_to).toEqual(m.cc);
  });

  it("reads Project Manager on a project and Notion User on Titan Team", async () => {
    const { jobOf, memberOf } = await import("@/lib/projectWeek/rows");
    const u = "11111111-2222-3333-4444-555555555555";
    expect(jobOf({ id: "a".repeat(32), properties: { "Project Manager": { people: [{ id: u }] } } }).pmIds).toEqual([u]);
    expect(memberOf({ id: "b".repeat(32), properties: { "Notion User": { people: [{ id: u }] } } }).userIds).toEqual([u]);
  });
});

describe("filling a project's links from its quote (2026-11-25)", () => {
  it("fills CompanyCam only when empty, and replaces a folder Quote Link with the app's page", async () => {
    vi.doMock("server-only", () => ({}));
    const { linkUpdates } = await import("@/lib/projectWeek/links");
    const base = "https://quote.example";
    const facts = { camUrl: "https://app.companycam.com/projects/123", quoteLink: `${base}/q/recAAAAAAAAAAAAAA` };
    expect(linkUpdates({ camUrl: null, quoteLink: "https://onedrive.example/folder" }, facts, base)).toEqual({ "CompanyCam Link": facts.camUrl, "Quote Link": facts.quoteLink });
    expect(linkUpdates({ camUrl: "https://app.companycam.com/projects/999", quoteLink: `${base}/q/recBBBBBBBBBBBBBB` }, facts, base)).toEqual({});
    expect(linkUpdates({ camUrl: null, quoteLink: null }, undefined, base)).toEqual({});
  });
});

describe("the snapshot column's rename (2026-11-28: Last Sent to Snapshot)", () => {
  const rt = (t: string) => ({ rich_text: [{ plain_text: t }] });
  it("reads the snapshot under either name", () => {
    expect(memberOf({ id: "c".repeat(32), properties: { "Project Week Snapshot": rt("new") } }).lastSent).toBe("new");
    expect(memberOf({ id: "c".repeat(32), properties: { "Project Week Last Sent": rt("old") } }).lastSent).toBe("old");
  });
  it("writes to the name the row has, the new one by default", () => {
    expect(snapshotKey({ "Project Week Last Sent": rt("") })).toBe("Project Week Last Sent");
    expect(snapshotKey({ "Project Week Snapshot": rt("") })).toBe("Project Week Snapshot");
    expect(snapshotKey({})).toBe("Project Week Snapshot");
    expect(snapshotKey(undefined)).toBe("Project Week Snapshot");
  });
});

describe("Titan Team's Old Card Name (Rate Card Name until 2026-11-28)", () => {
  const row = (col: string) => ({ id: "d".repeat(32), properties: { Name: { title: [{ plain_text: "Crew A" }] }, [col]: { rich_text: [{ plain_text: "CREW" }] } } });
  it("reads the old name under either column name", () => {
    expect(payeeOf(row("Old Card Name")).oldName).toBe("CREW");
    expect(payeeOf(row("Rate Card Name")).oldName).toBe("CREW");
  });
});

describe("page layout (Albert, 2026-12-12)", () => {
  const jobs = [job(J1, "2026-12-14", [A]), job(J2, "2026-12-21", [A])];
  const board = buildBoard({ member: member(A, "Alex One"), week: { mon: today, sun: "9999-12-31" }, today, jobs, projects: new Map(jobs.map((j) => [j.id, j])), lines: [], openWorkOrders: [] });
  const blocks = boardBlocks(board, new Map(), "now") as { type: string; paragraph?: { rich_text: { text: { content: string } }[] } }[];
  const text = JSON.stringify(blocks);

  it("has no Week of headings and no confirmed total", () => {
    expect(text).not.toContain("Week of");
    expect(text).not.toMatch(/[Tt]otal, confirmed/);
  });

  it("puts a line between jobs and a gap plus a line before each larger section", () => {
    const h3 = blocks.map((b, i) => (b.type === "heading_3" ? i : -1)).filter((i) => i >= 0);
    expect(h3).toHaveLength(2);
    expect(blocks[h3[1] - 1].type).toBe("divider");
    const ready = blocks.findIndex((b) => b.type === "heading_2" && JSON.stringify(b).includes("Ready to be paid"));
    expect(blocks[ready - 1].type).toBe("divider");
    expect(blocks[ready - 2].type).toBe("paragraph");
  });
});

describe("the summary table at the top (Albert, 2026-12-12)", () => {
  const jobs = [job(J1, "2026-12-14", [A]), job(J2, "2026-12-21", [A])];
  const board = buildBoard({ member: member(A, "Alex One"), week: { mon: today, sun: "9999-12-31" }, today, jobs, projects: new Map(jobs.map((j) => [j.id, j])), lines: [], openWorkOrders: [] });
  type Row = { table_row: { cells: { text: { content: string; link?: { url: string } } }[][] } };
  const tableOf = (blocks: object[]) => blocks.find((b) => (b as { type: string }).type === "table") as { table: { table_width: number; has_column_header: boolean; children: Row[] } } | undefined;

  it("has a header and one row per job, in page order, with a Go to job link to each job's own heading", () => {
    const t = tableOf(summaryTable(board, ["https://x.notion.site/p#aa", "https://x.notion.site/p#bb"]))!;
    expect(t.table.has_column_header).toBe(true);
    expect(t.table.children).toHaveLength(3);
    expect(t.table.children[0].table_row.cells.map((c) => c[0]?.text.content ?? "")).toEqual(["Date", "Name", "Address", "Size", ""]);
    const go = t.table.children.slice(1).map((r) => r.table_row.cells[4][0].text);
    expect(go.map((g) => g.content)).toEqual(["Go to job", "Go to job"]);
    expect(go.map((g) => g.link?.url)).toEqual(["https://x.notion.site/p#aa", "https://x.notion.site/p#bb"]);
    expect(t.table.children[1].table_row.cells[0][0].text.content).toBe("Mon Dec 14");
    for (const r of t.table.children) expect(r.table_row.cells).toHaveLength(t.table.table_width);
  });

  it("leaves the cell plain without a link, and is left off with no jobs", () => {
    const t = tableOf(summaryTable(board))!;
    expect(t.table.children[1].table_row.cells[4][0].text.link).toBeUndefined();
    expect(t.table.children[1].table_row.cells[2][0].text.content).toMatch(/, Testville$/);
    expect(summaryTable({ ...board, jobs: [] })).toEqual([]);
  });

  it("sits between the page's top and the jobs", () => {
    const blocks = boardBlocks(board, new Map(), "now") as { type: string }[];
    const top = boardTop(board, "now").length;
    expect(blocks[top].type).toBe("table");
    expect(blocks.length).toBe(top + 1 + boardBody(board, new Map()).length);
    expect(boardBody(board, new Map()).filter((b) => (b as { type: string }).type === "heading_3")).toHaveLength(2);
  });

  it("sizes a job by its install square feet and steps", () => {
    expect(jobSize(null)).toBe("");
    expect(jobSize({ install: ["650sf Oak", "120sf Vinyl", "80lf Quarter round"], remove: ["650sf Carpet"], stairTypes: [], stairs: { steps: 0, spindles: 0, posts: 0, handrails: 0, nosings: 0 } })).toBe("650 sf");
    // Material and labour both carry the area: the labour lines count, once each.
    const both = { install: ["500sqft Vinyl click install", "200 linear ft Moulding", "500sqft Install | VINYL | LAMINATE"], remove: [], stairTypes: ["New Steps"], stairs: { steps: 1, spindles: 0, posts: 0, handrails: 0, nosings: 0 } };
    expect(jobSize(both)).toBe("500 sf, 1 step");
    expect(jobSize({ install: ["400sf Install | HARDWOOD - Nail", "300sf Install | VINYL - Click", "700sf Oak"], remove: [], stairTypes: [], stairs: { steps: 0, spindles: 0, posts: 0, handrails: 0, nosings: 0 } })).toBe("700 sf");
    expect(jobSize({ install: [], remove: [], stairTypes: ["New Steps"], stairs: { steps: 14, spindles: 0, posts: 0, handrails: 0, nosings: 0 } })).toBe("14 steps");
  });

  it("says Updated once, with no double full stop after p.m.", () => {
    expect(JSON.stringify(boardTop(board, "Dec 12, 1:10 p.m."))).toContain("Updated Dec 12, 1:10 p.m. This page");
  });

  it("links to a block on the page", () => {
    expect(anchorLink("https://x.notion.site/Alex-abc#old", "1234abcd-0000-1111-2222-333344445555")).toBe("https://x.notion.site/Alex-abc#1234abcd000011112222333344445555");
  });
});

describe("two contractors on different days: Crew Schedule (2026-12-02)", () => {
  // The project runs Mon Nov 30 to Fri Dec 11: A does the floors in the first week, B the stairs in the second.
  const crew = [
    { memberId: A, start: "2026-11-30", end: "2026-12-02", work: "Flooring" },
    { memberId: B, start: "2026-12-09", end: "2026-12-11", work: "Stairs" },
  ];
  const jobs = [job(J1, "2026-11-30", [A, B], { end: "2026-12-11", crew })];
  const board = (id: string, name: string, js = jobs, t = today) => buildBoard({ member: member(id, name), week: { mon: t, sun: "9999-12-31" }, today: t, jobs: js, projects: new Map(js.map((j) => [j.id, j])), lines: [], openWorkOrders: [] });

  it("each installer sees their own first day", () => {
    expect(board(A, "Alex One").jobs[0].job.start).toBe("2026-11-30");
    expect(board(B, "Bo Two").jobs[0].job.start).toBe("2026-12-09");
    const page = JSON.stringify(boardBlocks(board(B, "Bo Two"), new Map(), "now"));
    expect(page).toContain("Wed Dec 9: Testville");
    expect(page).not.toContain("Week of");
    expect(page).not.toContain("Mon Nov 30: Testville");
  });

  it("no row means the project's dates, as before", () => {
    const plain = [job(J1, "2026-11-30", [A, B], { end: "2026-12-11", crew: [crew[0]] })];
    expect(datesFor(plain[0], B)).toEqual({ start: "2026-11-30", end: "2026-12-11" });
    expect(board(B, "Bo Two", plain).jobs[0].job.start).toBe("2026-11-30");
  });

  it("several rows for one person run from the first start to the last end", () => {
    const split = { ...jobs[0], crew: [{ memberId: A, start: "2026-12-07", end: null, work: null }, { memberId: A, start: "2026-11-30", end: "2026-12-01", work: null }] };
    expect(datesFor(split, A)).toEqual({ start: "2026-11-30", end: "2026-12-07" });
  });

  it("drops off the first installer's list once their own part ends, without reading as removed", () => {
    const later = "2026-12-04";
    expect(board(A, "Alex One", jobs, later).jobs).toEqual([]);
    expect(board(B, "Bo Two", jobs, later).jobs).toHaveLength(1);
    const prev = snapshotOf(board(A, "Alex One"));
    expect(changesSince(prev, snapshotOf(board(A, "Alex One", jobs, later)), later)).not.toContain("Job removed");
  });

  it("a crew date moving tells only that installer", () => {
    const moved = [{ ...jobs[0], crew: [crew[0], { ...crew[1], start: "2026-12-10" }] }];
    expect(changesSince(snapshotOf(board(A, "Alex One")), snapshotOf(board(A, "Alex One", moved)), today)).toEqual([]);
    expect(changesSince(snapshotOf(board(B, "Bo Two")), snapshotOf(board(B, "Bo Two", moved)), today)).toContain("Some dates changed");
  });

  it("the 3-day heads-up follows the installer's own start", () => {
    const fresh = [{ ...jobs[0], id: J2 }];
    const t = "2026-11-28";
    const empty = { v: 1 as const, j: {}, r: [] };
    expect(needsHeadsUp(empty, snapshotOf(board(A, "Alex One", fresh, t)), t)).toBe(true);
    expect(needsHeadsUp(empty, snapshotOf(board(B, "Bo Two", fresh, t)), t)).toBe(false);
  });

  it("ready to be paid still waits for the whole project to end", () => {
    const lines = [line(J1, [A], 500)];
    const mid = buildBoard({ member: member(A, "Alex One"), week: { mon: "2026-12-04", sun: "9999-12-31" }, today: "2026-12-04", jobs, projects: new Map(jobs.map((j) => [j.id, j])), lines, openWorkOrders: [] });
    expect(mid.ready).toEqual([]);
    const after = buildBoard({ member: member(A, "Alex One"), week: { mon: "2026-12-12", sun: "9999-12-31" }, today: "2026-12-12", jobs, projects: new Map(jobs.map((j) => [j.id, j])), lines, openWorkOrders: [] });
    expect(after.ready).toHaveLength(1);
  });

  it("flags a row for someone not on the job, or outside the project's dates", () => {
    const C = "cccccccc-cccc-cccc-cccc-cccccccccccc";
    const bad = [job(J1, "2026-11-30", [A, B], { end: "2026-12-11", crew: [...crew, { memberId: C, start: "2026-12-01", end: null, work: null }, { memberId: A, start: "2026-12-10", end: "2026-12-14", work: null }] })];
    expect(crewProblems(bad).map((p) => `${p.crew.memberId.slice(0, 1)} ${p.why}`)).toEqual(["c not on the job", "a outside the project dates"]);
    expect(crewProblems(jobs)).toEqual([]);
  });

  it("reads a Crew Schedule row", () => {
    const row = {
      id: "44444444444444444444444444444444",
      properties: {
        Project: { relation: [{ id: J1.replace(/-/g, "") }] },
        Contractor: { relation: [{ id: B }] },
        Dates: { date: { start: "2026-12-09", end: "2026-12-11" } },
        Work: { rich_text: [{ plain_text: "Stairs" }] },
      },
    };
    expect(crewOf(row)).toEqual({ projectId: J1, memberId: B, start: "2026-12-09", end: "2026-12-11", work: "Stairs" });
    expect(crewOf({ id: row.id, properties: { ...row.properties, Dates: { date: { start: "2026-12-09", end: null } } } })?.end).toBe("2026-12-09");
    expect(crewOf({ id: row.id, properties: { ...row.properties, Contractor: { relation: [] } } })).toBeNull();
  });
});
