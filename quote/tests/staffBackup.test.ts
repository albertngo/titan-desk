import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BACKUP_KEY, BACKUP_MAX_AGE_MS, decodePage, decodeRoles, encodePage, encodeRoles, fresh, noCopyReason, pageBackupKey, ROLES_KEY, shouldSave, shownDate } from "../src/lib/staff/backup";
import { lookup, playbookAnswer, writeRefusal, type StaffEntry, type StaffLookup } from "../src/lib/staff/playbook";
vi.mock("server-only", () => ({}));

// INVENTED people and ids only: this repo is public.
const desk: StaffEntry = { email: "desk@titan.test", slug: "desk", role: "office", paused: false, teamId: null };
const pat: StaffEntry = { email: "pm@titan.test", slug: "pat", role: "pm", paused: true, teamId: "0123456789abcdef0123456789abcdef" };
const at = new Date("2026-12-23T12:00:00Z");
const copied = (s: StaffLookup): StaffLookup => (s.kind === "unreadable" ? s : { ...s, backupAt: at });

describe("the staff list's backup copy (Albert, 2026-12-23: Keep a backup copy)", () => {
  it("round-trips the list and the playbook page, date included", () => {
    expect(decodeRoles(encodeRoles([desk, pat], at))).toEqual({ at, entries: [desk, pat] });
    expect(decodePage(encodePage("Rules", at))).toEqual({ at, text: "Rules" });
  });

  it("refuses a copy it didn't write, and the whole copy when one row is off, so a paused person can't drop out", () => {
    for (const raw of [undefined, "", "not json", "{}", JSON.stringify({ v: 2, at: at.toISOString(), entries: [] }), JSON.stringify({ v: 1, at: "soon", entries: [] })]) expect(decodeRoles(raw)).toBeNull();
    const bad = (x: Record<string, unknown>) => JSON.stringify({ v: 1, at: at.toISOString(), entries: [pat, { ...desk, ...x }] });
    for (const x of [{ email: "nope" }, { role: "boss" }, { slug: "Desk Person" }, { paused: "no" }, { teamId: "short" }]) expect(decodeRoles(bad(x))).toBeNull();
  });

  it("answers for seven days and no longer, and never from a date well ahead of now", () => {
    expect(fresh(at, new Date(at.getTime() + BACKUP_MAX_AGE_MS))).toBe(true);
    expect(fresh(at, new Date(at.getTime() + BACKUP_MAX_AGE_MS + 1))).toBe(false);
    expect(fresh(at, new Date(at.getTime() - 2 * 3_600_000))).toBe(false);
    expect(noCopyReason(null)).toBe("there is no saved copy yet");
    expect(noCopyReason(at)).toBe("the saved copy from Dec 23, 7:00 AM is more than 7 days old");
  });

  it("saves when the list changed, or every six hours when it didn't", () => {
    const t = at.getTime();
    expect(shouldSave(null, "a", t)).toBe(true);
    expect(shouldSave({ sig: "a", at: t }, "a", t + 3_600_000)).toBe(false);
    expect(shouldSave({ sig: "a", at: t }, "b", t + 1)).toBe(true);
    expect(shouldSave({ sig: "a", at: t }, "a", t + 6 * 3_600_000)).toBe(true);
  });

  it("writes only its own keys", () => {
    expect(BACKUP_KEY.test(ROLES_KEY)).toBe(true);
    for (const k of ["all", "office", "pm", "admin"] as const) expect(BACKUP_KEY.test(pageBackupKey(k))).toBe(true);
    for (const k of ["adminEmails", "staffBackup.other", "staffBackup.roles2", "xstaffBackup.roles"]) expect(BACKUP_KEY.test(k)).toBe(false);
  });

  it("a paused person in the copy stays paused; the answer says it came from the copy", () => {
    const s = copied(lookup([desk, pat], "pm@titan.test"));
    expect(writeRefusal(s)).toMatch(/paused/);
    expect(writeRefusal(copied(lookup([desk, pat], "desk@titan.test")))).toBeNull();
    const a = playbookAnswer(copied(lookup([desk], "desk@titan.test")), "Rules", null, { pageAt: at, shown: shownDate }) as Record<string, unknown>;
    expect(a).toMatchObject({ listed: true, playbook: "Rules", from_saved_copy: true });
    expect(a.note).toMatch(/saved copy of the staff list from Dec 23, 7:00 AM and the playbook from Dec 23, 7:00 AM/);
    expect(playbookAnswer(lookup([desk], "desk@titan.test"), "Rules", null, { pageAt: null, shown: shownDate })).not.toHaveProperty("from_saved_copy");
  });
});

describe("reading Staff Roles with the copy behind it (src/lib/notion/staffPlaybook.ts)", () => {
  const store = { roles: null as null | { at: Date; entries: StaffEntry[] }, page: null as null | { at: Date; text: string }, kept: [] as string[] };
  let notionOk = true;

  beforeEach(() => {
    vi.resetModules();
    store.roles = null;
    store.page = null;
    store.kept = [];
    notionOk = true;
    vi.stubEnv("QUOTE_NOTION_STAFF_TOKEN", "test-token");
    vi.stubEnv("QUOTE_STAFF_ROLES_DS", "434596a4505f81eaabbb000b0311ddbd");
    vi.stubEnv("QUOTE_STAFF_PLAYBOOK_PAGES", "all:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    vi.doMock("../src/lib/staff/backupStore", () => ({
      keepRoles: async () => void store.kept.push("roles"),
      keepPage: async () => void store.kept.push("page"),
      rolesCopy: async () => store.roles,
      pageCopy: async () => store.page,
    }));
    vi.stubGlobal("fetch", async (url: string) => {
      if (!notionOk) return new Response(JSON.stringify({ message: "Could not find data_source" }), { status: 404 });
      if (url.includes("/data_sources/")) return new Response(JSON.stringify({ results: [{ properties: { Email: { type: "email", email: "desk@titan.test" }, Slug: { type: "rich_text", rich_text: [{ plain_text: "desk" }] }, Role: { type: "select", select: { name: "Office" } }, Paused: { type: "checkbox", checkbox: false } } }], has_more: false }));
      return new Response(JSON.stringify({ results: [{ type: "paragraph", paragraph: { rich_text: [{ plain_text: "Live rules" }] } }], has_more: false }));
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("a good read answers from Notion and keeps a copy", async () => {
    const m = await import("../src/lib/notion/staffPlaybook");
    expect(await m.staffLookup("desk@titan.test")).toEqual({ kind: "listed", entry: desk });
    expect(await m.playbookFor("office")).toEqual({ text: "Live rules", backupAt: null });
    expect(store.kept).toEqual(["roles", "page"]);
  });

  it("Notion down: a copy under seven days old answers, marked with its date", async () => {
    notionOk = false;
    store.roles = { at: new Date(Date.now() - 3_600_000), entries: [desk, pat] };
    store.page = { at: store.roles.at, text: "Saved rules" };
    const m = await import("../src/lib/notion/staffPlaybook");
    expect(await m.staffLookup("desk@titan.test")).toEqual({ kind: "listed", entry: desk, backupAt: store.roles.at });
    expect(writeRefusal(await m.staffLookup("pm@titan.test"))).toMatch(/paused/);
    expect(await m.staffLookup("other@titan.test")).toEqual({ kind: "unlisted", backupAt: store.roles.at });
    expect(await m.playbookFor("office")).toEqual({ text: "Saved rules", backupAt: store.roles.at });
    expect(store.kept).toEqual([]);
  });

  it("Notion down and no copy, or one too old: the list is unreadable and changes stop, as before", async () => {
    notionOk = false;
    let m = await import("../src/lib/notion/staffPlaybook");
    const none = await m.staffLookup("desk@titan.test");
    expect(none).toMatchObject({ kind: "unreadable" });
    expect(writeRefusal(none)).toMatch(/Notion 404: Could not find data_source; there is no saved copy yet/);
    vi.resetModules();
    store.roles = { at: new Date(Date.now() - BACKUP_MAX_AGE_MS - 60_000), entries: [desk] };
    m = await import("../src/lib/notion/staffPlaybook");
    expect(writeRefusal(await m.staffLookup("desk@titan.test"))).toMatch(/is more than 7 days old/);
    await expect(m.playbookFor("office")).rejects.toThrow(/the playbook: there is no saved copy yet/);
  });
});
