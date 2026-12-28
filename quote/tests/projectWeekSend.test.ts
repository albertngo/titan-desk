import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "@/lib/projectWeek/changes";
import { DIDNT_GO, nextAutoSend, NO_CHANNELS, NO_JOBS, NOTHING_NEW, pendingDetails, rowUpdate, type PendingInput } from "@/lib/projectWeek/pending";
import { LOOK_MS, pageSettled, SETTLE_MS } from "@/lib/projectWeek/settle";

/** The wait before a Project Week text, and Updates Available (Albert, 2026-12-28). Invented people and jobs only. */

vi.mock("server-only", () => ({}));

describe("pageSettled", () => {
  const run = async (looks: (string[] | Error)[], deadline = 600_000) => {
    let t = 0;
    let n = 0;
    const ok = await pageSettled({
      builtAt: 0,
      built: ["a", "b"],
      deadline,
      now: () => t,
      sleep: async (ms) => void (t += ms),
      look: async () => {
        const l = looks[Math.min(n++, looks.length - 1)];
        if (l instanceof Error) throw l;
        return l;
      },
    });
    return { ok, t };
  };
  it("waits the full time, then goes when the page is as it was left", async () => {
    expect(await run([["a", "b"]])).toEqual({ ok: true, t: SETTLE_MS });
  });
  it("waits on while another run rewrites the page, until two looks agree", async () => {
    expect(await run([["a", "b", "c"], ["b", "c"], ["c"], ["c"]])).toEqual({ ok: true, t: SETTLE_MS + 3 * LOOK_MS });
  });
  it("gives up at the deadline when it never stops changing, and a failed look doesn't hold the text", async () => {
    let i = 0;
    const changing = Array.from({ length: 100 }, () => [`x${i++}`]);
    expect((await run(changing, SETTLE_MS + 60_000)).ok).toBe(false);
    expect((await run([new Error("429")])).ok).toBe(true);
  });
});

describe("Updates Available", () => {
  type T = Snapshot["j"][string];
  const j = (start: string): T => [start, "", "h", "w", "p", 0];
  const input = (extra: Partial<PendingInput> = {}): PendingInput => ({ prev: { v: 1, j: { a: j("2027-01-20") }, r: [] }, snap: { v: 1, j: { a: j("2027-01-21") }, r: [] }, changes: ["Some dates changed"], jobs: 1, ready: 0, hasChannel: true, lastSentOn: "2026-12-25", ...extra });
  const mon = new Date("2026-12-28T17:00:00Z"); // Monday noon in Toronto

  it("a far job waits for Friday; on Friday after the send, the next Friday", () => {
    expect(nextAutoSend(input(), mon)).toBe("Fri Jan 1, about 3:10 pm");
    expect(nextAutoSend(input(), new Date("2027-01-01T19:00:00Z"))).toBe("Fri Jan 1, about 3:10 pm");
    expect(nextAutoSend(input(), new Date("2027-01-01T20:30:00Z"))).toBe("Fri Jan 8, about 3:10 pm");
  });
  it("a near job goes with the heads-up: this hour, tomorrow if one went today, or when it comes within 3 days", () => {
    const near = { snap: { v: 1, j: { a: j("2026-12-30") }, r: [] } as Snapshot };
    expect(nextAutoSend(input(near), mon)).toBe("Mon Dec 28, about 12:40 pm");
    expect(nextAutoSend(input({ ...near, lastSentOn: "2026-12-28" }), mon)).toBe("Tue Dec 29, about 8:40 am");
    expect(nextAutoSend(input(near), new Date("2026-12-28T23:50:00Z"))).toBe("Tue Dec 29, about 8:40 am");
    expect(nextAutoSend(input({ snap: { v: 1, j: { a: j("2027-01-03") }, r: [] } }), mon)).toBe("Thu Dec 31, about 8:40 am");
  });
  it("says what changed, and says so when nothing would send it", () => {
    expect(pendingDetails(input(), mon)).toEqual({ pending: true, text: "Sends automatically Fri Jan 1, about 3:10 pm. Some dates changed." });
    expect(pendingDetails(input({ changes: [] }), mon)).toEqual({ pending: false, text: NOTHING_NEW });
    expect(pendingDetails(input({ prev: null, changes: null, jobs: 0 }), mon)).toEqual({ pending: false, text: NO_JOBS });
    expect(pendingDetails(input({ prev: null, changes: null }), mon)).toEqual({ pending: true, text: "Sends automatically Fri Jan 1, about 3:10 pm. First text." });
    expect(pendingDetails(input({ prev: null, changes: null, hasChannel: false }), mon)).toEqual({ pending: false, text: NO_CHANNELS });
    expect(pendingDetails(input({ hasChannel: false }), mon)).toEqual({ pending: true, text: "Won't send: no Project Week Channels set. Some dates changed." });
    expect(pendingDetails(input({ jobs: 0, ready: 1, snap: { v: 1, j: {}, r: ["x"] }, prev: { v: 1, j: {}, r: [] }, changes: ["Payment on the way"] }), mon)).toEqual({ pending: true, text: "No automatic text is due. Press Send Project Week to send it. Payment on the way." });
  });
  it("never touches Sending, leaves Needs Manual with where to look, and writes only a change", () => {
    const x = { pending: true, text: "x" };
    const calm = { pending: false, text: NOTHING_NEW };
    expect(rowUpdate({ sendStatus: "Sent Successfully" }, x)).toEqual({ status: "Updates Available", details: "x" });
    expect(rowUpdate({ sendStatus: "Updates Available", sendDetails: "x" }, x)).toBeNull();
    expect(rowUpdate({ sendStatus: "Updates Available", sendDetails: "x", lastSentOn: "2026-12-25" }, calm)).toEqual({ status: "Sent Successfully", details: NOTHING_NEW });
    expect(rowUpdate({ sendStatus: "Updates Available", sendDetails: "x" }, calm)).toEqual({ status: "Nothing to Send", details: NOTHING_NEW });
    expect(rowUpdate({ sendStatus: "Sending....." }, x)).toBeNull();
    expect(rowUpdate({ sendStatus: "Needs Manual" }, x)).toEqual({ status: null, details: DIDNT_GO });
    expect(rowUpdate({ sendStatus: "Sent Successfully", sendDetails: NOTHING_NEW }, calm)).toBeNull();
  });
});

/* ---------- a whole run, against a pretend Notion ---------- */

const P = "99999999-9999-9999-9999-999999999999";
const M = ["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"];
const events: { at: number; what: string }[] = [];
const note = (what: string) => events.push({ at: Date.now(), what });
let rows: Record<string, { id: string; properties: Record<string, Record<string, unknown>> }> = {};
const pages = new Map<string, string[]>();
let next = 1;
const uuid = () => `${String(next++).padStart(8, "0")}-0000-0000-0000-000000000000`;
const plain = (s: string) => ({ rich_text: s ? [{ plain_text: s }] : [] });

vi.mock("@/lib/notion/payoutApi", async (orig) => {
  const real = await orig<typeof import("@/lib/notion/payoutApi")>();
  return {
    ...real,
    boardsParent: () => P,
    payoutNotionOn: () => true,
    queryAll: async (ds: string) => {
      if (ds === real.DS.titanTeam) return Object.values(structuredClone(rows));
      if (ds === real.DS.titanProjects)
        return [{ id: "11111111-1111-1111-1111-111111111111", properties: { Name: { title: [{ plain_text: "Pat Example" }] }, City: plain("Testville"), "Confirmed Start Date": { date: { start: "2027-01-20" } }, Contractor: { relation: M.map((id) => ({ id })) } } }];
      return [];
    },
    childrenOf: async (id: string) => (pages.get(id) ?? []).map((b) => ({ id: b, type: "paragraph" })),
    appendBlocks: async (id: string, blocks: { type: string }[], after?: string) => {
      const made = blocks.map((b) => ({ id: uuid(), type: b.type }));
      const list = pages.get(id) ?? [];
      const at = after ? list.indexOf(after) + 1 : list.length;
      list.splice(at, 0, ...made.map((m) => m.id));
      pages.set(id, list);
      if (pages.has(id) && id.startsWith("c")) note(`page ${id[1]}`);
      return made;
    },
    notionPayout: async (method: string, path: string, body?: { properties?: Record<string, Record<string, unknown>> }) => {
      const id = path.split("/")[2];
      if (method === "DELETE") {
        for (const [p, l] of pages)
          if (l.includes(id)) {
            pages.set(p, l.filter((x) => x !== id));
            note(`page ${p[1]}`);
          }
        return {};
      }
      if (method === "GET" && id in rows) return structuredClone(rows[id]);
      if (method === "GET") return { id, parent: { page_id: P }, public_url: `https://x.notion.site/${id}`, url: `https://x.notion.site/${id}` };
      if (method === "PATCH" && id in rows)
        for (const [k, v] of Object.entries(body?.properties ?? {})) {
          const rt = v.rich_text as { text: { content: string } }[] | undefined;
          rows[id].properties[k] = rt ? plain(rt.map((r) => r.text.content).join("")) : v;
        }
      return {};
    },
  };
});
vi.mock("@/lib/make/client", () => ({ dispatchConfigured: () => true, sendDispatchMessage: async (m: { name: string }) => note(`text ${m.name}`) }));
vi.mock("@/lib/ledger/client", () => ({ claimScheduledText: async () => "claimed" }));
vi.mock("@/lib/crew/store", () => ({ readCrewRows: async () => new Map(), saveCrewRow: async () => {} }));
vi.mock("@/lib/gallery/token", () => ({ crewLink: () => null, galleryLink: () => null }));
vi.mock("@/lib/quotes/companycam", () => ({ embedFeedFor: async () => null, instructionPhotosFor: async () => [] }));
vi.mock("@/lib/projectWeek/quoteScope", () => ({ quoteScopes: async () => new Map([["x", {}]]) }));
vi.mock("@/lib/projectWeek/links", () => ({ linkUpdates: () => ({}), fillProjectLinks: async () => false }));

describe("a run", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-28T17:35:00Z") });
    vi.stubEnv("QUOTE_PROJECT_WEEK_SEND", "live");
    events.length = 0;
    pages.clear();
    rows = Object.fromEntries(
      M.map((id, i) => {
        const board = `c${i}cccccc-cccc-cccc-cccc-cccccccccccc`;
        pages.set(board, [uuid(), uuid()]);
        return [id, { id, properties: { Name: { title: [{ plain_text: `Person ${i}` }] }, Phone: { phone_number: "+15550000000" }, "Project Week Channels": { multi_select: [{ name: "SMS" }] }, "Project Week Link": { url: `https://x.notion.site/${board}` }, "Project Week Status": { status: { name: "Nothing to Send" } } } }];
      }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  const go = async (kind: "all" | "headsup") => {
    const { runProjectWeek } = await import("@/lib/projectWeek/run");
    const p = runProjectWeek({ kind });
    await vi.runAllTimersAsync();
    return p;
  };
  const row = (i: number, k: string) => rows[M[i]].properties[k] as { status?: { name: string }; rich_text?: { plain_text: string }[] } | undefined;

  it("finishes every page, waits two minutes, then texts, and only once each", async () => {
    const r = await go("all");
    expect(r.sent.map((s) => s.name)).toEqual(["Person 0", "Person 1"]);
    const texts = events.filter((e) => e.what.startsWith("text"));
    const lastPage = Math.max(...events.filter((e) => e.what.startsWith("page")).map((e) => e.at));
    expect(texts).toHaveLength(2);
    for (const t of texts) expect(t.at - lastPage).toBeGreaterThanOrEqual(SETTLE_MS);
    expect(row(0, "Project Week Status")?.status?.name).toBe("Sent Successfully");
  });

  it("the hourly check texts nobody about a far job, but marks the rows; a send moves them on", async () => {
    await go("headsup");
    expect(events.filter((e) => e.what.startsWith("text"))).toHaveLength(0);
    expect(row(0, "Project Week Status")?.status?.name).toBe("Updates Available");
    expect(row(0, "Project Week Details")?.rich_text?.[0]?.plain_text).toBe("Sends automatically Fri Jan 1, about 3:10 pm. First text.");
    await go("all");
    expect(row(0, "Project Week Status")?.status?.name).toBe("Sent Successfully");
    expect(row(0, "Project Week Details")?.rich_text?.[0]?.plain_text).toBe(NOTHING_NEW);
    // Send all again: the button puts every row on Sending....., nobody has anything new.
    for (const id of M) rows[id].properties["Project Week Status"] = { status: { name: "Sending....." } };
    const again = await go("all");
    expect(again.sent).toEqual([]);
    expect(row(0, "Project Week Status")?.status?.name).toBe("Nothing to Send");
    expect(row(0, "Project Week Details")?.rich_text?.[0]?.plain_text).toBe(NOTHING_NEW);
  });
});
