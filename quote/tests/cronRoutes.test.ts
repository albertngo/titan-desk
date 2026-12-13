import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The scheduled sends on Vercel's cron (2026-12-13; vault `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`):
 * a GET with CRON_SECRET runs only the scheduled scopes, a GET with no scope on /api/project-week is still the nightly
 * rebuild, and the button scopes stay POST-only with the key.
 */

const pw = vi.hoisted(() => vi.fn(async (scope: { kind: string }) => ({ ok: true, week: "", pages: [], sent: [], notes: [scope.kind] })));
const qa = vi.hoisted(() => vi.fn(async (scope: { kind: string }) => ({ ok: true, boards: [], sent: [], notes: [scope.kind] })));
vi.mock("@/lib/projectWeek/run", () => ({ runProjectWeek: pw }));
vi.mock("@/lib/qaDispatch/run", () => ({ runQaDispatch: qa }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void fn() }));

const SECRET = "cron-secret-for-tests";
const KEY = "project-week-key-for-tests";
const req = (url: string, headers: Record<string, string> = {}, method = "GET") => new NextRequest(new URL(url, "https://staff.example.test"), { method, headers });
const cron = (extra: Record<string, string> = {}) => ({ authorization: `Bearer ${SECRET}`, "user-agent": "vercel-cron/1.0", ...extra });

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("QUOTE_PROJECT_WEEK_KEY", KEY);
  vi.stubEnv("QUOTE_MODE", "");
  pw.mockClear();
  qa.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("/api/project-week GET (Vercel's cron)", () => {
  it("with no scope is the nightly rebuild, as before", async () => {
    const { GET } = await import("@/app/api/project-week/route");
    const res = await GET(req("/api/project-week", cron({ "x-vercel-cron-schedule": "15 8 * * *" })));
    expect(res.status).toBe(200);
    expect(pw).toHaveBeenCalledWith({ kind: "rebuild" });
  });

  it("runs the Friday send and the heads-up from the path's scope", async () => {
    const { GET } = await import("@/app/api/project-week/route");
    expect((await GET(req("/api/project-week?scope=weekly", cron()))).status).toBe(200);
    expect((await GET(req("/api/project-week?scope=headsup", cron()))).status).toBe(200);
    expect(pw.mock.calls.map((c) => c[0])).toEqual([{ kind: "weekly" }, { kind: "headsup" }]);
  });

  it("falls back to the schedule Vercel names if the query string is dropped", async () => {
    const { GET } = await import("@/app/api/project-week/route");
    await GET(req("/api/project-week", cron({ "x-vercel-cron-schedule": "5 19,20 * * 5" })));
    await GET(req("/api/project-week", cron({ "x-vercel-cron-schedule": "35 12-23 * * *" })));
    expect(pw.mock.calls.map((c) => c[0])).toEqual([{ kind: "weekly" }, { kind: "headsup" }]);
  });

  it("never runs a button scope on GET", async () => {
    const { GET } = await import("@/app/api/project-week/route");
    for (const s of ["all", "one", "refresh", ""]) expect((await GET(req(`/api/project-week?scope=${s}`, cron()))).status).toBe(400);
    expect(pw).not.toHaveBeenCalled();
  });

  it("refuses a wrong or missing CRON_SECRET, the project-week key on GET, and an unset secret", async () => {
    const { GET } = await import("@/app/api/project-week/route");
    expect((await GET(req("/api/project-week?scope=weekly", { authorization: "Bearer nope" }))).status).toBe(401);
    expect((await GET(req("/api/project-week?scope=weekly", { "x-project-week-key": KEY }))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(req("/api/project-week?scope=weekly", cron()))).status).toBe(401);
    expect(pw).not.toHaveBeenCalled();
  });

  it("404s on the customer deployment", async () => {
    vi.stubEnv("QUOTE_MODE", "customer");
    const { GET } = await import("@/app/api/project-week/route");
    expect((await GET(req("/api/project-week?scope=weekly", cron()))).status).toBe(404);
    expect(pw).not.toHaveBeenCalled();
  });

  it("POST still takes the key for every scope, and not CRON_SECRET", async () => {
    const { POST } = await import("@/app/api/project-week/route");
    expect((await POST(req("/api/project-week?scope=weekly", cron(), "POST"))).status).toBe(401);
    expect((await POST(req("/api/project-week?scope=all", { "x-project-week-key": KEY }, "POST"))).status).toBe(202);
  });
});

describe("/api/qa-dispatch GET (Vercel's cron)", () => {
  it("runs the Sunday send from the path's scope or the schedule", async () => {
    const { GET } = await import("@/app/api/qa-dispatch/route");
    expect((await GET(req("/api/qa-dispatch?scope=weekly", cron()))).status).toBe(200);
    expect((await GET(req("/api/qa-dispatch", cron({ "x-vercel-cron-schedule": "5 14,15 * * 0" })))).status).toBe(200);
    expect(qa.mock.calls.map((c) => c[0])).toEqual([{ kind: "weekly" }, { kind: "weekly" }]);
  });

  it("never runs notify on GET, nor anything without a scope", async () => {
    const { GET } = await import("@/app/api/qa-dispatch/route");
    expect((await GET(req("/api/qa-dispatch?scope=notify", cron()))).status).toBe(400);
    expect((await GET(req("/api/qa-dispatch", cron()))).status).toBe(400);
    expect((await GET(req("/api/qa-dispatch", cron({ "x-vercel-cron-schedule": "15 8 * * *" })))).status).toBe(400);
    expect(qa).not.toHaveBeenCalled();
  });

  it("refuses a wrong CRON_SECRET and the key on GET, and 404s on the customer deployment", async () => {
    const { GET } = await import("@/app/api/qa-dispatch/route");
    expect((await GET(req("/api/qa-dispatch?scope=weekly", { authorization: "Bearer nope" }))).status).toBe(401);
    expect((await GET(req("/api/qa-dispatch?scope=weekly", { "x-project-week-key": KEY }))).status).toBe(401);
    vi.stubEnv("QUOTE_MODE", "customer");
    expect((await GET(req("/api/qa-dispatch?scope=weekly", cron()))).status).toBe(404);
    expect(qa).not.toHaveBeenCalled();
  });
});

/**
 * The recheck and the activity summaries on Vercel's cron (2026-12-13; vault
 * `05_decisions/2026-12-13-vercel-cron-app-jobs-first`): a GET with CRON_SECRET runs them with the app's own key, and
 * POST still takes the key by hand.
 */
const recheck = vi.hoisted(() => vi.fn(async (key: string | null) => ({ ok: true, key })));
const summaries = vi.hoisted(() => vi.fn(async (key: string | null) => ({ ok: true, key })));
vi.mock("@/lib/quotes/followup", () => ({ runRecheck: recheck, followUpKeyOk: (k: string | null) => k === "follow-up-key-for-tests" }));
vi.mock("@/lib/quotes/activity", () => ({
  noteSummaries: summaries,
  activityKeyOk: (k: string | null) => k === "activity-key-for-tests",
  noteSentLinks: vi.fn(),
  recordActivity: vi.fn(),
  recordTime: vi.fn(),
}));

describe("/api/followups/recheck and /api/activity GET (Vercel's cron)", () => {
  beforeEach(() => {
    vi.stubEnv("QUOTE_FOLLOWUP_KEY", "follow-up-key-for-tests");
    vi.stubEnv("QUOTE_ACTIVITY_KEY", "activity-key-for-tests");
    recheck.mockClear();
    summaries.mockClear();
  });

  it("runs the recheck with the follow-up key", async () => {
    const { GET } = await import("@/app/api/followups/recheck/route");
    expect((await GET(new Request("https://staff.example.test/api/followups/recheck", { headers: cron() }))).status).toBe(200);
    expect(recheck).toHaveBeenCalledWith("follow-up-key-for-tests");
  });

  it("runs the activity summaries, and only the summaries, with the activity key", async () => {
    const { GET } = await import("@/app/api/activity/route");
    expect((await GET(new Request("https://staff.example.test/api/activity", { headers: cron() }))).status).toBe(200);
    expect(summaries).toHaveBeenCalledWith("activity-key-for-tests");
  });

  it("refuses a wrong or missing CRON_SECRET, the app's own key on GET, an unset secret, and the customer deployment", async () => {
    const r = await import("@/app/api/followups/recheck/route");
    const a = await import("@/app/api/activity/route");
    for (const headers of [{ authorization: "Bearer nope" }, { "x-quote-key": "follow-up-key-for-tests" }, {} as Record<string, string>]) {
      expect((await r.GET(new Request("https://staff.example.test/api/followups/recheck", { headers }))).status).toBe(401);
      expect((await a.GET(new Request("https://staff.example.test/api/activity", { headers }))).status).toBe(401);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await r.GET(new Request("https://staff.example.test/api/followups/recheck", { headers: cron() }))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("QUOTE_MODE", "customer");
    expect((await a.GET(new Request("https://staff.example.test/api/activity", { headers: cron() }))).status).toBe(401);
    expect(recheck).not.toHaveBeenCalled();
    expect(summaries).not.toHaveBeenCalled();
  });

  it("POST still takes the key by hand, and not CRON_SECRET", async () => {
    const { POST } = await import("@/app/api/followups/recheck/route");
    expect((await POST(new Request("https://staff.example.test/api/followups/recheck", { method: "POST", headers: cron(), body: "{}" }))).status).toBe(401);
    expect((await POST(new Request("https://staff.example.test/api/followups/recheck", { method: "POST", headers: { "x-quote-key": "follow-up-key-for-tests" }, body: "{}" }))).status).toBe(200);
  });
});
