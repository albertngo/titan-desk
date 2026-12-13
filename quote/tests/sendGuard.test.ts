import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { claimScheduledText, scheduledTextRow } from "../src/lib/ledger/client";

/**
 * The scheduled-send guards (Albert, 2026-12-13; vault `05_decisions/2026-12-13-scheduled-send-guards-in-ledger`):
 * one ledger claim per person per slot, a repeated key skips, and an unreachable ledger sends anyway.
 */

const ID = "0123456789abcdef0123456789abcdef";
const DASHED = "01234567-89ab-cdef-0123-456789abcdef";
const AT = new Date("2026-12-20T15:05:10Z");

describe("the claim row", () => {
  it("names the send, the contractor's Titan Team page and the Toronto date, and carries no words or money", () => {
    const row = scheduledTextRow({ send: "qa_sunday", memberId: DASHED, date: "2026-12-20" }, AT)!;
    expect(row).toMatchObject({
      actor: "quote-app",
      actor_kind: "app",
      entity_type: "contractor",
      entity_source: "notion",
      entity_id: ID,
      event_type: "qa_dispatch.sunday_text",
      result: "planned",
      sensitivity: "team",
      payload: { date: "2026-12-20" },
      idempotency_key: `qsend:qa_sunday:${ID}:2026-12-20`,
    });
    expect(String(row.reason).length).toBeLessThanOrEqual(200);
  });

  it("the same person and day give the same key whatever the time, and each send has its own", () => {
    const k = (send: "qa_sunday" | "pw_friday" | "pw_headsup", at: Date) => scheduledTextRow({ send, memberId: ID, date: "2026-12-18" }, at)!.idempotency_key;
    expect(k("pw_friday", new Date("2026-12-18T20:05:00Z"))).toBe(k("pw_friday", new Date("2026-12-18T20:05:59Z")));
    expect(new Set([k("qa_sunday", AT), k("pw_friday", AT), k("pw_headsup", AT)]).size).toBe(3);
    expect(scheduledTextRow({ send: "pw_headsup", memberId: ID, date: "2026-12-18" }, AT)!.event_type).toBe("project_week.headsup_text");
    expect(scheduledTextRow({ send: "pw_friday", memberId: ID, date: "2026-12-18" }, AT)!.event_type).toBe("project_week.friday_text");
  });

  it("refuses something that isn't a page id or a date", () => {
    expect(scheduledTextRow({ send: "qa_sunday", memberId: "nope", date: "2026-12-20" }, AT)).toBeNull();
    expect(scheduledTextRow({ send: "qa_sunday", memberId: ID, date: "Dec 20" }, AT)).toBeNull();
  });
});

describe("claiming", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("QUOTE_LEDGER_URL", "https://ledger.example.test");
    vi.stubEnv("QUOTE_LEDGER_ANON", "anon");
    vi.stubEnv("QUOTE_LEDGER_JWT", "jwt");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const t = { send: "qa_sunday" as const, memberId: ID, date: "2026-12-20" };
  const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

  it("a first claim is claimed, a repeated one is a duplicate", async () => {
    answer(200, { status: "inserted", id: "x" });
    answer(200, { status: "duplicate", id: "x" });
    expect(await claimScheduledText(t, AT)).toBe("claimed");
    expect(await claimScheduledText(t, AT)).toBe("duplicate");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ledger.example.test/rest/v1/rpc/append_event");
    expect(JSON.parse(init.body).e.idempotency_key).toBe(`qsend:qa_sunday:${ID}:2026-12-20`);
  });

  it("sends anyway (unavailable) when the ledger errors, throws, answers oddly or isn't set up", async () => {
    answer(500, { message: "down" });
    expect(await claimScheduledText(t, AT)).toBe("unavailable");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await claimScheduledText(t, AT)).toBe("unavailable");
    answer(200, { something: "else" });
    expect(await claimScheduledText(t, AT)).toBe("unavailable");
    vi.stubEnv("QUOTE_LEDGER_JWT", "");
    expect(await claimScheduledText(t, AT)).toBe("unavailable");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
