import { describe, expect, it } from "vitest";
import { buildTimeReport, isTimeViewer, median, type TimeQuoteIn, type TimeVersionIn } from "../src/lib/activity/timeReport";

/* Invented people, quotes and figures only (quote/CLAUDE.md rule 4). */

const staff = (people: Record<string, { draft: number; after?: number; sittings?: number }>) =>
  JSON.stringify({ people: Object.fromEntries(Object.entries(people).map(([e, p]) => [e, { draft: p.draft, after: p.after ?? 0, sittings: p.sittings ?? 1, first: "2026-11-29T14:00:00.000Z", last: "2026-11-29T15:00:00.000Z" }])) });
const view = (visits: { s: number; o?: Record<string, number> }[]) =>
  JSON.stringify({ visits: visits.map((v, i) => ({ id: `visit${i}00`, at: "2026-11-30T12:00:00.000Z", last: "2026-11-30T12:10:00.000Z", device: "Phone", s: v.s, o: v.o ?? {} })) });

const v = (over: Partial<TimeVersionIn> & { id: string }): TimeVersionIn => ({
  quoteId: "q1",
  version: 1,
  status: "Sent",
  basis: "Measured",
  sentAt: null,
  createdTime: "2026-11-29T13:00:00.000Z",
  changeNo: null,
  staffTime: null,
  viewTime: null,
  ...over,
});
const name = (email: string) => email.split("@")[0];

describe("who may see Time on quotes (2026-12-01)", () => {
  it("is Albert alone, whatever the case or spaces", () => {
    expect(isTimeViewer("albert@titanfloors.ca")).toBe(true);
    expect(isTimeViewer(" Albert@TitanFloors.ca ")).toBe(true);
    expect(isTimeViewer("someone@titanfloors.ca")).toBe(false);
    expect(isTimeViewer(null)).toBe(false);
  });
});

describe("the time report", () => {
  it("leaves out versions with no time, and adds up staff time per version", () => {
    const r = buildTimeReport(
      [
        v({ id: "a", sentAt: "2026-11-29T16:00:00.000Z", staffTime: staff({ "ann@x.test": { draft: 600, after: 120, sittings: 2 }, "bo@x.test": { draft: 300 } }) }),
        v({ id: "b", quoteId: "q2" }),
      ],
      [{ id: "q1", name: "Customer One", outcome: "open" }],
      name,
    );
    expect(r.sent.map((x) => x.id)).toEqual(["a"]);
    expect(r.sent[0].before).toBe(15);
    expect(r.sent[0].after).toBe(2);
    expect(r.sent[0].sittings).toBe(3);
    expect(r.sent[0].people.map((p) => p.name)).toEqual(["ann", "bo"]);
    expect(r.since).toBe("2026-11-29");
  });

  it("calls a version revised when the next ordinary version came within 7 days, and ignores changes", () => {
    const sentAt = "2026-11-20T12:00:00.000Z";
    const r = buildTimeReport(
      [
        v({ id: "a", sentAt, status: "Superseded", staffTime: staff({ "ann@x.test": { draft: 300 } }) }),
        v({ id: "b", version: 2, createdTime: "2026-11-22T00:00:00.000Z", status: "Draft" }),
        v({ id: "c", quoteId: "q2", sentAt, staffTime: staff({ "ann@x.test": { draft: 3000 } }) }),
        v({ id: "d", quoteId: "q2", createdTime: "2026-12-05T00:00:00.000Z", status: "Draft" }),
        v({ id: "e", quoteId: "q3", sentAt, staffTime: staff({ "ann@x.test": { draft: 900 } }) }),
        v({ id: "f", quoteId: "q3", changeNo: 1, createdTime: "2026-11-21T00:00:00.000Z" }),
      ],
      [],
      name,
    );
    const by = Object.fromEntries(r.sent.map((x) => [x.id, x.revisedInDays]));
    expect(by).toEqual({ a: 1.5, c: null, e: null });
    expect(r.people[0]).toMatchObject({ sent: 3, revised: 1, medianBefore: 15 });
  });

  it("counts changes after acceptance on the accepted version", () => {
    const r = buildTimeReport(
      [
        v({ id: "a", status: "Accepted", sentAt: "2026-11-20T12:00:00.000Z", staffTime: staff({ "ann@x.test": { draft: 600 } }) }),
        v({ id: "c1", changeNo: 1, sentAt: "2026-11-25T12:00:00.000Z", staffTime: staff({ "ann@x.test": { draft: 60 } }) }),
        v({ id: "c2", changeNo: 2 }),
      ],
      [{ id: "q1", name: "Customer One", outcome: "won" }],
      name,
    );
    const a = r.sent.find((x) => x.id === "a");
    expect(a?.changes).toBe(2);
    expect(r.sent.find((x) => x.id === "c1")?.label).toBe("Change 1");
    // A change is its own kind of work: not in the person's medians or the bands.
    expect(r.people[0].sent).toBe(1);
    expect(r.bands[0].rows.reduce((n, b) => n + b.sent, 0)).toBe(1);
  });

  it("bands sent quotes by time before sending, apart by basis", () => {
    const r = buildTimeReport(
      [
        v({ id: "a", basis: "Preliminary", sentAt: "2026-11-29T16:00:00.000Z", staffTime: staff({ "ann@x.test": { draft: 240 } }) }),
        v({ id: "b", quoteId: "q2", sentAt: "2026-11-29T16:00:00.000Z", staffTime: staff({ "bo@x.test": { draft: 2400 } }) }),
        v({ id: "c", quoteId: "q3", sentAt: "2026-11-29T16:00:00.000Z", staffTime: staff({ "bo@x.test": { draft: 4800 } }) }),
      ],
      [
        { id: "q2", name: "Two", outcome: "won" },
        { id: "q3", name: "Three", outcome: "lost" },
      ],
      name,
    );
    expect(r.bands.map((b) => b.basis)).toEqual(["Measured", "Preliminary"]);
    const measured = r.bands[0].rows;
    expect(measured.map((b) => b.sent)).toEqual([0, 0, 1, 1]);
    expect(measured[2]).toMatchObject({ won: 1, lost: 0 });
    expect(measured[3]).toMatchObject({ won: 0, lost: 1 });
    expect(r.bands[1].rows[0].sent).toBe(1);
  });

  it("names the options the customer read longest, and sums the customer's time by outcome", () => {
    const quotes: TimeQuoteIn[] = [
      { id: "q1", name: "One", outcome: "won" },
      { id: "q2", name: "Two", outcome: "won" },
    ];
    const r = buildTimeReport(
      [
        v({ id: "a", sentAt: "2026-11-29T16:00:00.000Z", viewTime: view([{ s: 300, o: { "0": 60, "1": 200 } }, { s: 120, o: { "0": 30 } }]), optionNames: ["Oak", "Vinyl"] }),
        v({ id: "b", quoteId: "q2", sentAt: "2026-11-29T16:00:00.000Z", viewTime: view([{ s: 60 }]) }),
      ],
      quotes,
      name,
    );
    const a = r.sent.find((x) => x.id === "a");
    expect(a?.customer).toMatchObject({ minutes: 7, visits: 2 });
    expect(a?.customer.options).toEqual([
      { name: "Vinyl", minutes: 3.3 },
      { name: "Oak", minutes: 1.5 },
    ]);
    expect(a?.people).toEqual([]);
    expect(r.customerByOutcome.find((c) => c.outcome === "won")).toEqual({ outcome: "won", quotes: 2, medianMinutes: 4 });
  });

  it("lists drafts being worked on, and the time on them per person", () => {
    const r = buildTimeReport([v({ id: "a", status: "Draft", staffTime: staff({ "ann@x.test": { draft: 1200 } }) })], [], name);
    expect(r.sent).toEqual([]);
    expect(r.drafts.map((x) => x.id)).toEqual(["a"]);
    expect(r.people).toEqual([expect.objectContaining({ name: "ann", sent: 0, medianBefore: null, drafting: 20 })]);
  });

  it("gives each person's figures for measured and preliminary quotes apart, measured first (2026-12-01)", () => {
    const sentAt = "2026-11-29T16:00:00.000Z";
    const r = buildTimeReport(
      [
        v({ id: "a", basis: "Preliminary", sentAt, staffTime: staff({ "ann@x.test": { draft: 300 } }) }),
        v({ id: "b", quoteId: "q2", basis: "Preliminary", sentAt, staffTime: staff({ "ann@x.test": { draft: 420 } }) }),
        v({ id: "c", quoteId: "q3", sentAt, staffTime: staff({ "ann@x.test": { draft: 2400 }, "bo@x.test": { draft: 1800 } }) }),
        v({ id: "d", quoteId: "q4", basis: "Preliminary", status: "Draft", staffTime: staff({ "bo@x.test": { draft: 600 } }) }),
      ],
      [],
      name,
    );
    expect(r.peopleByBasis.map((g) => g.basis)).toEqual(["Measured", "Preliminary"]);
    const measured = r.peopleByBasis[0].people;
    const prelim = r.peopleByBasis[1].people;
    expect(measured.map((p) => [p.name, p.sent, p.medianBefore])).toEqual([
      ["ann", 1, 40],
      ["bo", 1, 30],
    ]);
    expect(prelim.find((p) => p.name === "ann")).toMatchObject({ sent: 2, medianBefore: 6 });
    // A draft counts under its own type only.
    expect(prelim.find((p) => p.name === "bo")).toMatchObject({ sent: 0, drafting: 10 });
    expect(measured.find((p) => p.name === "bo")?.drafting).toBe(0);
    // All quotes together are still there, and the medians per type.
    expect(r.people.find((p) => p.name === "ann")).toMatchObject({ sent: 3, medianBefore: 7 });
    expect(r.medianByBasis).toEqual([
      { basis: "Measured", sent: 1, median: 70 },
      { basis: "Preliminary", sent: 2, median: 6 },
    ]);
  });

  it("takes a median the usual way", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});
