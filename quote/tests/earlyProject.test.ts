import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCEPTANCE, acceptedProperties, canMakeProject, newProjectProperties, ppOf } from "../src/lib/projects/early";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  page: null as Record<string, unknown> | null,
  opp: null as Record<string, unknown> | null,
  saved: [] as [string, string, Record<string, unknown>][],
  after: [] as (() => unknown)[],
  notion: [] as { method: string; path: string; body?: Record<string, unknown> }[],
  found: [] as Record<string, unknown>[],
  quote: null as Record<string, unknown> | null,
}));
vi.mock("next/server", () => ({ after: (f: () => unknown) => void h.after.push(f) }));
vi.mock("@/lib/auth", () => ({ requireQuoter: async () => ({}), requireQuoterPerson: async () => ({ name: "Sam Staff", email: "sam@example.com" }) }));
vi.mock("@/lib/airtable/client", () => ({
  listRecords: async () => [{ id: "recQUOTE00000000A" }],
  getRecord: async () => ({ id: "recQUOTE00000000A", fields: {} }),
  updateRecord: async (t: string, id: string, f: Record<string, unknown>) => void h.saved.push([t, id, f]),
}));
vi.mock("@/lib/ghl/client", () => ({
  getContact: async () => null,
  ghlConfigured: () => true,
  opportunitySite: async () => null,
  opportunityProject: async () => h.opp,
  locationUsers: async () => [{ id: "u1", name: "Pourya Lalee" }],
}));
vi.mock("@/lib/notion/payoutApi", () => ({
  DS: { titanProjects: "projects", titanTeam: "team" },
  payoutNotionOn: () => true,
  normalId: (s: string) => s,
  queryAll: async () => h.found,
  notionPayout: async (method: string, path: string, body?: Record<string, unknown>) => {
    h.notion.push({ method, path, body });
    return h.page;
  },
}));
vi.mock("@/lib/quotes/load", () => ({ getQuote: async () => h.quote }));
vi.mock("@/lib/quotes/externalCosts", () => ({ contractOptions: async () => [], externalFor: () => [], pushExternal: async () => ({ ok: true }) }));
vi.mock("@/lib/quotes/wonFill", () => ({ fillOnOpen: async () => undefined, fillEarly: () => undefined }));
vi.mock("@/lib/quotes/wonContact", () => ({ syncWonContact: async () => undefined }));
vi.mock("@/lib/quotes/companycam", () => ({ camProjectCreatedAt: async () => null }));
vi.mock("@/lib/quotes/camAddress", () => ({ camFollowsSite: async () => undefined }));

import { QUOTE, VERSION } from "../src/lib/airtable/fields";
import { createEarlyProject } from "../src/lib/quotes/earlyProject";
import { refreshFromGhl } from "../src/lib/quotes/refresh";

// INVENTED people, ids and addresses only: this repo is public.
const URL_ = "https://app.notion.com/p/447596a4505f81358b55f09e77e5dbf6";
const OTHER = "https://app.notion.com/p/547596a4505f81358b55f09e77e5dbf6";
const V = "recVERSION000000A";
const notionPage = (mark: string | null = ACCEPTANCE.waiting) => ({ id: "p1", url: URL_, properties: { ID: { unique_id: { prefix: "PP", number: 901 } }, [ACCEPTANCE.field]: { select: mark ? { name: mark } : null } } });
const opp = (o: object = {}) => ({ projectNumber: null, notionUrl: null, companyCamUrl: null, status: "open", createdAt: null, source: "Referral", assignedTo: "u1", ...o });
const quote = (link: object = {}, o: object = {}) => ({
  id: V, status: "Draft", customerName: "Jane Doe", siteAddress: "1 Example St", siteCity: "Testville", discountRate: 0, showHst: true, acceptance: null, options: [],
  link: { quoteRecordId: "recQUOTE00000000A", quoteNumber: "Q-9001", firstName: "Jane", lastName: "Doe", phone: null, email: null, addressStatus: "Unconfirmed", ghlContactId: "conJANE00001", ghlOpportunityId: "oppJANE00001", folderUrl: null, companyCamUrl: null, projectNumber: null, notionProjectUrl: null, contractVersionId: null, ...link },
  ...o,
});
const accepted = { acceptance: { totals: { total: 1896.2 } } };

beforeEach(() => {
  h.page = notionPage();
  h.opp = opp();
  h.saved = [];
  h.after = [];
  h.notion = [];
  h.found = [];
  h.quote = quote();
});

describe("Create Notion project before acceptance (2026-12-30)", () => {
  it("is offered on a GHL contact with no project and nothing accepted", () => {
    const q = { ghlContactId: "c", notionProjectUrl: null, projectNumber: null, accepted: false };
    expect(canMakeProject(q)).toBe(true);
    for (const x of [{ ghlContactId: null }, { notionProjectUrl: URL_ }, { projectNumber: "PP-1" }, { accepted: true }]) expect(canMakeProject({ ...q, ...x })).toBe(false);
  });

  it("puts the mark on the row, leaves blanks out and never adds a Sales Person name", () => {
    const p = { customer: "Jane Doe", street: null, city: null, phone: null, opportunityId: "o1", contactUrl: "https://example.com", quoteLink: null, camUrl: null, today: "2026-12-30", value: null, source: null, salesPerson: "Someone Else" };
    const out = newProjectProperties(p);
    expect(out[ACCEPTANCE.field]).toEqual({ select: { name: "Not accepted yet" } });
    expect(Object.keys(out)).not.toEqual(expect.arrayContaining(["Street Address"]));
    expect(out["Sales Person"]).toBeUndefined();
    expect(newProjectProperties({ ...p, salesPerson: "pourya lalee" })["Sales Person"]).toEqual({ select: { name: "Pourya Lalee" } });
  });

  it("reads the PP number, and leaves the value alone when the accepted total isn't known", () => {
    expect(ppOf({ ID: { unique_id: { number: 555 } } })).toBe("PP-555");
    expect(ppOf({})).toBeNull();
    expect(Object.keys(acceptedProperties({ total: null, quoteLink: null }))).toEqual([ACCEPTANCE.field]);
  });

  it("makes the project, links the page, and never saves a PP number or an unconfirmed address", async () => {
    const r = await createEarlyProject(V);
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toMatch(/^PP-901 is made\..*address was left out/);
    const post = h.notion.filter((x) => x.method === "POST");
    expect(post).toHaveLength(1);
    expect(JSON.stringify(post[0].body)).not.toContain("Example St");
    expect(h.saved).toHaveLength(1);
    expect(h.saved[0][2][QUOTE.notionProjectUrl]).toBe(URL_);
    expect(h.saved[0][2]).not.toHaveProperty(QUOTE.projectNumber);
    // The Titan Ledger's daily read matches these words and the email (titan-agents EARLY_PROJECT_RE).
    expect(h.saved[0][2][QUOTE.notes]).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z: Notion project PP-901 made before acceptance by sam@example\.com, from the quote app\.$/);
  });

  it("links a project already in Notion for the opportunity instead of making a second", async () => {
    h.found = [notionPage(null)];
    expect((await createEarlyProject(V)).message).toMatch(/already in Notion/);
    expect(h.notion.map((x) => x.method)).toEqual(["PATCH"]);
    h.found = [notionPage(), notionPage()];
    h.saved = [];
    expect((await createEarlyProject(V)).ok).toBe(false);
    expect(h.saved).toEqual([]);
  });

  it("refuses without an opportunity, once accepted, or once GHL has it won", async () => {
    h.quote = quote({ ghlOpportunityId: null });
    expect((await createEarlyProject(V)).ok).toBe(false);
    h.quote = quote({ contractVersionId: V });
    expect((await createEarlyProject(V)).ok).toBe(false);
    h.quote = quote();
    h.opp = opp({ status: "won" });
    expect((await createEarlyProject(V)).ok).toBe(false);
    expect(h.notion).toEqual([]);
  });

  it("before acceptance: shows the PP number, saves nothing, and Notion is left alone", async () => {
    const q = await refreshFromGhl(quote({ notionProjectUrl: URL_ }) as never);
    expect(q.link?.earlyProjectNumber).toBe("PP-901");
    expect(q.link?.projectNumber).toBeNull();
    expect(h.saved).toEqual([]);
    expect(h.after).toEqual([]);
  });

  it("on acceptance: the quote takes that project's PP number, is Won, and Notion says Accepted with the total", async () => {
    h.quote = quote({ notionProjectUrl: URL_, contractVersionId: V }, { status: "Accepted", ...accepted });
    await refreshFromGhl(h.quote as never);
    expect(h.saved.map((s) => s[2])).toEqual([{ [QUOTE.projectNumber]: "PP-901" }, { [VERSION.status]: "Won" }]);
    for (const f of h.after) await f();
    expect(h.notion.at(-1)).toMatchObject({ method: "PATCH", body: { properties: { [ACCEPTANCE.field]: { select: { name: "Accepted" } }, "Value Approx": { number: 1896.2 } } } });
  });

  it("keeps its own number when GHL names another project, even if Notion can't be read", async () => {
    h.opp = opp({ status: "won", projectNumber: "PP-999", notionUrl: OTHER });
    h.quote = quote({ notionProjectUrl: URL_, contractVersionId: V }, { status: "Accepted", ...accepted });
    await refreshFromGhl(h.quote as never);
    expect(h.saved[0][2]).toEqual({ [QUOTE.projectNumber]: "PP-901" });
    h.saved = [];
    h.page = null;
    await refreshFromGhl(h.quote as never);
    expect(h.saved).toEqual([]);
  });

  it("won in GHL without the app: the early project is taken too", async () => {
    h.opp = opp({ status: "won" });
    await refreshFromGhl(quote({ notionProjectUrl: URL_ }) as never);
    expect(h.saved[0][2]).toEqual({ [QUOTE.projectNumber]: "PP-901" });
  });
});
