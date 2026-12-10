import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const ask = vi.fn();
vi.mock("@/lib/anthropic/client", () => ({ translateJson: (p: string) => ask(p) }));
import { crewLink, crewRef, crewToken, galleryRef } from "../src/lib/gallery/token";
import { crewKey, crewLang, crewPageOf, datesIn, freeTexts, label, LABELS, LANGS, parseCache, parseCrewPage, pruneCache, withTranslations } from "../src/lib/crew/model";
import { readTranslations, translatePrompt, translateTexts } from "../src/lib/crew/translate";
import { jobChanges, snapshotOf } from "../src/lib/projectWeek/changes";
import { boardBlocks, buildBoard, CREW_LINE, type Board, type BoardJob, type Job, type Member } from "../src/lib/projectWeek/model";

/** The crew link (Albert, 2026-12-10). INVENTED people, ids, addresses and words only: this repo is public. */

const M = "aaaaaaaa-0000-4000-8000-000000000001";
const P = "bbbbbbbb-0000-4000-8000-000000000002";
const member: Member = { id: M, name: "Sam Installer", phone: "+15550000000", channels: ["SMS"], groupId: null, boardUrl: null };
const job: Job = {
  id: P,
  customer: "Pat Example",
  street: "1 Test St",
  city: "Testville",
  phone: "+15551112222",
  type: "Flooring",
  start: "2026-12-14",
  end: "2026-12-16",
  contractors: [M],
  shareLink: null,
  deal: "Cash",
};
const bj: BoardJob = {
  job,
  payout: { kind: "final", amount: 4321 },
  cardLineIds: ["cccccccc-0000-4000-8000-000000000003"],
  work: { install: ["Kitchen LVP 300 sf"], remove: ["Old carpet"], prep: [], stairTypes: [], stairs: { steps: 0, spindles: 0, posts: 0, handrails: 0, nosings: 0 } } as unknown as BoardJob["work"],
  instructions: { quote: [{ label: "Kitchen", text: "Undercut the door jambs" }], photos: [{ id: "11", description: "Mind the floor vent" }, { id: "12", description: null }], pinIds: ["11"], manual: ["Park on the street"], count: 3 },
  photoLink: "https://customer.example/g/1-abc",
};

describe("crew page model", () => {
  it("reads Crew Language as Notion names it; empty or unknown is English", () => {
    expect(crewLang("Chinese 中文")).toBe("zh");
    expect(crewLang("Farsi فارسی")).toBe("fa");
    expect(crewLang("Vietnamese Tiếng Việt")).toBe("vi");
    expect(crewLang("")).toBe("en");
    expect(crewLang(null)).toBe("en");
    expect(crewLang("Klingon")).toBe("en");
  });

  it("every language has every label, and none has an em dash", () => {
    const keys = Object.keys(LABELS.en).sort();
    for (const l of LANGS) {
      expect(Object.keys(LABELS[l]).sort()).toEqual(keys);
      for (const v of Object.values(LABELS[l])) expect(v).not.toContain("—");
    }
  });

  it("never carries pay: no payment type, payout, card, ready to be paid or total", () => {
    const page = crewPageOf(bj, { lang: "zh", updated: "2026-12-10T15:00:00.000Z" });
    const json = JSON.stringify(page);
    expect(json).not.toMatch(/4321|Cash|cccccccc|payout|payment|ready|total|deal/i);
    expect(page.customer).toBe("Pat");
    expect(page.address).toBe("1 Test St, Testville");
    expect(page.phone).toBe("+15551112222");
    expect(page.photosLink).toBe("https://customer.example/g/1-abc");
    expect(page.instructions?.readFirst).toBe(2);
    expect(page.work?.kind).toBe("Flooring Only");
  });

  it("sends only free text to translate, never the name, address or phone, and nothing for English", () => {
    const page = crewPageOf(bj, { lang: "zh", updated: "2026-12-10T15:00:00.000Z" });
    const free = freeTexts(page);
    expect(free).toEqual(["Kitchen LVP 300 sf", "Old carpet", "Kitchen", "Undercut the door jambs", "Mind the floor vent", "Park on the street"]);
    expect(free.join(" ")).not.toMatch(/Pat|Test St|Testville|5551112222/);
    expect(freeTexts(crewPageOf(bj, { lang: "en", updated: "x" }))).toEqual([]);
  });

  it("fills translations in and keeps the English under each", () => {
    const page = withTranslations(crewPageOf(bj, { lang: "zh", updated: "x" }), { "Park on the street": "车停在街上" });
    expect(page.instructions?.manual[0]).toEqual({ en: "Park on the street", t: "车停在街上" });
    expect(page.instructions?.quote[0].text).toEqual({ en: "Undercut the door jambs" });
    expect(label("zh", "address")).toEqual({ t: "地址", en: "Address" });
    expect(label("en", "address")).toEqual({ t: "Address", en: null });
    expect(label("es", "readFirst", 3).t).toContain("3");
  });

  it("dates in the crew's language, the Persian page on the Gregorian calendar", () => {
    expect(datesIn("en", "2026-12-14", "2026-12-16")).toMatch(/^Mon,? Dec 14 to Wed,? Dec 16$/);
    expect(datesIn("zh", "2026-12-14", null)).toContain("12");
    expect(datesIn("fa", "2026-12-14", null)).toMatch(/14/);
    expect(datesIn("en", null, null)).toBe("To be confirmed");
  });

  it("round-trips the stored page and cache, and prunes the cache to what the page uses", () => {
    const page = crewPageOf(bj, { lang: "es", updated: "x" });
    expect(parseCrewPage(JSON.stringify(page))).toEqual(page);
    expect(parseCrewPage("nope")).toBeNull();
    expect(pruneCache("es", ["a"], { a: "A", b: "B" })).toEqual({ lang: "es", t: { a: "A" } });
    expect(parseCache(JSON.stringify({ lang: "es", t: { a: "A" } }))?.t.a).toBe("A");
    expect(parseCache(JSON.stringify({ lang: "xx", t: {} }))).toBeNull();
  });

  it("keys a row by both ids, hex only", () => {
    expect(crewKey(M, P)).toBe("aaaaaaaa000040008000000000000001:bbbbbbbb000040008000000000000002");
    expect(crewKey("x", P)).toBeNull();
  });
});

describe("what changed on a crew page", () => {
  const board = (b: Partial<BoardJob>): Board => ({ member, week: { mon: "2026-12-10", sun: "9999-12-31" }, jobs: [{ ...bj, ...b }], ready: [], weekTotal: 0, pending: 0, readyTotal: 0 });
  it("drops the payout and ready-to-pay changes", () => {
    const before = snapshotOf(board({}));
    const after = snapshotOf({ ...board({ payout: { kind: "final", amount: 99 } }), ready: [{ lineId: "dddddddd-0000-4000-8000-000000000004", projectId: P, label: "x", ended: "2026-12-01", amount: 5, held: false }] });
    expect(jobChanges(before, after, P)).toEqual([]);
    const moved = snapshotOf(board({ job: { ...job, start: "2026-12-15", street: "2 Test St" } }));
    expect(jobChanges(before, moved, P)).toEqual(["dates", "address"]);
    expect(jobChanges(null, moved, P)).toEqual([]);
    expect(jobChanges({ v: 1, j: {}, r: [] }, moved, P)).toEqual(["new"]);
  });
});

describe("crew links (signed)", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("signs one installer and job, reads them back, and refuses anything else", () => {
    expect(crewToken(M, P)).toBeNull();
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    const t = crewToken(M, P)!;
    expect(t).toMatch(/^[0-9a-f]{32}-[0-9a-f]{32}-[0-9a-f]{32}$/);
    expect(crewRef(t)).toEqual({ memberId: M.replace(/-/g, ""), projectId: P.replace(/-/g, "") });
    // Another job's id with this signature, or the two ids swapped, opens nothing.
    expect(crewRef(t.replace(/^a/, "b"))).toBeNull();
    const [a, b, sig] = t.split("-");
    expect(crewRef(`${b}-${a}-${sig}`)).toBeNull();
    // A crew signature never opens a gallery, under its own prefix.
    expect(galleryRef(t)).toBeNull();
    expect(crewLink(M, P)).toBeNull();
    vi.stubEnv("QUOTE_CUSTOMER_URL", "https://customer.example/");
    expect(crewLink(M, P)).toBe(`https://customer.example/w/${t}`);
  });
});

describe("the installer's page", () => {
  it("adds the crew line under the job only when the run made one", () => {
    const b = buildBoard({ member, week: { mon: "2026-12-10", sun: "9999-12-31" }, today: "2026-12-10", jobs: [job], projects: new Map([[P, job]]), lines: [], openWorkOrders: [] });
    const text = (blocks: object[]) => JSON.stringify(blocks);
    expect(text(boardBlocks(b, new Map(), "Dec 10"))).not.toContain(CREW_LINE);
    b.jobs[0].crewLink = "https://customer.example/w/abc";
    const out = text(boardBlocks(b, new Map(), "Dec 10"));
    expect(out).toContain(`${CREW_LINE}: `);
    expect(out).toContain('"content":"https://customer.example/w/abc","link":{"url":"https://customer.example/w/abc"}');
  });
});

describe("translation", () => {
  afterEach(() => ask.mockReset());
  it("asks Claude only for what the cache doesn't hold", async () => {
    ask.mockResolvedValueOnce({ t: ["车停在街上"] });
    const out = await translateTexts("zh", ["Kitchen", "Park on the street"], { Kitchen: "厨房" });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toContain('["Park on the street"]');
    expect(out).toEqual({ map: { Kitchen: "厨房", "Park on the street": "车停在街上" }, asked: 1 });
  });
  it("asks nothing when everything is cached, or for English", async () => {
    expect((await translateTexts("zh", ["Kitchen"], { Kitchen: "厨房" })).asked).toBe(0);
    expect((await translateTexts("en", ["Kitchen"], {})).asked).toBe(0);
    expect(ask).not.toHaveBeenCalled();
  });
  it("refuses an answer that doesn't match what was sent", async () => {
    ask.mockResolvedValueOnce({ t: ["one", "two"] });
    await expect(translateTexts("zh", ["Kitchen"], {})).rejects.toThrow();
    expect(readTranslations({ t: [1] }, 1)).toBeNull();
    expect(translatePrompt("zh", ["a"])).toContain("Simplified Chinese");
  });
});
