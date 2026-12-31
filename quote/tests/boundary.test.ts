import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COPY_MARKS, RATE, RATE_TABLE, REVIEW_MARKS, REVIEW_TABLES, STAIR, STAIR_TABLE, T, WRITABLE_TABLES } from "../src/lib/airtable/fields";

/**
 * Structural rules for the quoting app, checked on the source text so a mistake fails CI
 * before it can ever deploy. See quote/CLAUDE.md.
 */

const SRC = path.resolve(__dirname, "../src");
const CLIENT = "lib/airtable/client.ts";
const GHL = "lib/ghl/client.ts";
/** The only files allowed to create or update Airtable records. Adding one is a reviewed decision. */
const WRITERS = ["lib/quotes/start.ts", "lib/quotes/save.ts", "lib/quotes/refresh.ts", "lib/quotes/records.ts", "lib/quotes/booking.ts", "lib/quotes/link.ts", "lib/quotes/send.ts", "lib/quotes/rooms.ts", "lib/quotes/describe.ts", "lib/quotes/address.ts", "lib/quotes/activity.ts", "lib/accept/record.ts", "lib/quotes/sitesheet.ts", "lib/quotes/billing.ts", "lib/quotes/customItems.ts", "lib/quotes/payouts.ts", "lib/quotes/followup.ts", "lib/quotes/outside.ts", "lib/quotes/jobFiles.ts", "lib/settings/settings.ts", "lib/quotes/pos.ts", "lib/quotes/paymentRequest.ts", "lib/quotes/staffTime.ts", "lib/quotes/wonContact.ts", "lib/quotes/deleteQuote.ts", "lib/quotes/companyFiles.ts", "lib/crew/store.ts", "lib/quotes/camAddress.ts", "lib/quotes/earlyProject.ts"];
const CATALOGUE = "tblfLXD3zkSdNQGbS";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const all = files(SRC).map((p) => ({ rel: path.relative(SRC, p).split(path.sep).join("/"), text: readFileSync(p, "utf8") }));
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("Airtable boundary", () => {
  it("has exactly one file that talks to Airtable", () => {
    const callers = all.filter((f) => code(f.text).includes("api.airtable.com")).map((f) => f.rel);
    expect(callers).toEqual([CLIENT]);
  });

  it("reads the Airtable token in that file only", () => {
    const readers = all.filter((f) => code(f.text).includes("QUOTE_AIRTABLE_TOKEN")).map((f) => f.rel);
    expect(readers).toEqual([CLIENT]);
  });

  it("never deletes or replaces: the Airtable client knows GET, POST and PATCH only", () => {
    const client = code(all.find((f) => f.rel === CLIENT)!.text);
    for (const verb of ["PUT", "DELETE"]) expect(client).not.toMatch(new RegExp(`["'\`]${verb}["'\`]`));
    // Every write goes through write(), which refuses any table outside WRITABLE_TABLES.
    // write() refuses any table outside WRITABLE_TABLES, except a review-only POST of a whole new record (2026-11-01).
    expect(client).toMatch(/if \(!WRITABLE_TABLES\.includes\(table\) && !\(review && method === "POST" && path === table && REVIEW_TABLES\.includes\(table\)\)\) throw/);
    // The customer deployment never writes, whatever its token allows.
    expect(client).toMatch(/if \(isCustomerDeployment\(\)\) throw/);
    // Three requests in the whole file: get(), write() and, since 2026-10-28, uploadAttachment() (the site
    // sheet's photos), which runs the same table and deployment checks first. A fourth would bypass them.
    expect(client.match(/\bfetch\(/g)?.length).toBe(3);
    expect(client).toMatch(/export async function uploadAttachment\([^)]*\)[^{]*\{\s*if \(!WRITABLE_TABLES\.includes\(table\)\) throw[^\n]*\n\s*if \(isCustomerDeployment\(\)\) throw/);
    // Airtable's upload host is named in the client only.
    expect(all.filter((f) => code(f.text).includes("content.airtable.com")).map((f) => f.rel)).toEqual([CLIENT]);
  });

  it("writes to the four quote tables and Invoices / Receipts (2026-10-30) only, never the catalogue, Rate Card or Stair Items", () => {
    // App Settings (2026-11-10): the Settings page's one table, written only by lib/settings/settings.ts.
    // Crew Pages (2026-12-10): the Project Week run's crew links, written only by lib/crew/store.ts (its own block below).
    expect([...WRITABLE_TABLES].sort()).toEqual([T.quotes, T.versions, T.options, T.lines, T.invoices, T.receipts, T.settings, T.crewPages].sort());
    for (const t of [RATE_TABLE, STAIR_TABLE, CATALOGUE]) expect(WRITABLE_TABLES).not.toContain(t);
  });

  it("creates Rate Card / Stair Items rows for review only: switched off, Needs Review, from one file, never an update (2026-11-01)", () => {
    expect([...REVIEW_TABLES].sort()).toEqual([RATE_TABLE, STAIR_TABLE].sort());
    expect(REVIEW_TABLES).not.toContain(CATALOGUE);
    expect(REVIEW_MARKS[RATE_TABLE]).toEqual([[RATE.active, false], [RATE.importStatus, "Needs Review"]]);
    expect(REVIEW_MARKS[STAIR_TABLE]).toEqual([[STAIR.active, false], [STAIR.reviewStatus, "Needs Review"]]);
    const client = code(all.find((f) => f.rel === CLIENT)!.text);
    // The one function that passes review = true: it checks the table and the marks before anything leaves.
    // Two since 2026-11-28: createReviewRecord and createContractorRow (its own block below).
    expect(client.match(/, true\)\) as AirtableRecord/g)?.length).toBe(2);
    expect(client).toMatch(/export async function createReviewRecord\([^)]*\)[^{]*\{\s*const marks = REVIEW_MARKS\[table\];\s*if \(!REVIEW_TABLES\.includes\(table\) \|\| !marks\) throw[^\n]*\n\s*if \(!marks\.every\(\(\[f, v\]\) => fields\[f\] === v\)\) throw[^\n]*\n\s*return \(await write\("POST", table, table, /);
    const callers = all.filter((f) => f.rel !== CLIENT && /\bcreateReviewRecord\(/.test(code(f.text))).map((f) => f.rel);
    expect(callers).toEqual(["lib/quotes/customItems.ts"]);
    expect(all.find((f) => f.rel === "lib/quotes/customItems.ts")!.text).toMatch(/^import "server-only";/m);
  });

  it("a new contractor's Rate Card row (2026-11-28): a switched-on, Needs Review copy of one row, from one file, never an update", () => {
    expect(COPY_MARKS).toEqual([[RATE.active, true], [RATE.importStatus, "Needs Review"]]);
    const client = code(all.find((f) => f.rel === CLIENT)!.text);
    expect(client).toMatch(/export async function createContractorRow\(fields: Record<string, unknown>\): Promise<AirtableRecord> \{\s*if \(!COPY_MARKS\.every\(\(\[f, v\]\) => fields\[f\] === v\)\) throw[^\n]*\n\s*const from = fields\[RATE\.copiedFrom\];\s*if \(!Array\.isArray\(from\) \|\| from\.length !== 1[^\n]*throw[^\n]*\n\s*if \([^\n]*RATE\.contractor[^\n]*throw[^\n]*\n\s*return \(await write\("POST", RATE_TABLE, RATE_TABLE, /);
    expect(all.filter((f) => f.rel !== CLIENT && /\bcreateContractorRow\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/newContractor.ts"]);
    expect(all.find((f) => f.rel === "lib/quotes/newContractor.ts")!.text).toMatch(/^import "server-only";/m);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/newContractor["']|from ["']\.\/newContractor["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/save.ts"]);
  });

  it("creates and updates records from the allowed files only", () => {
    const writers = all
      .filter((f) => f.rel !== CLIENT && /\b(createRecords?|updateRecords?)\(/.test(code(f.text)))
      .map((f) => f.rel)
      .sort();
    expect(writers.every((w) => WRITERS.includes(w))).toBe(true);
    expect(writers).toContain("lib/quotes/save.ts");
  });

  it("writes the contract (Quotes → Contract, 2026-10-30) from acceptance and a sent change only", () => {
    const writes = all.filter((f) => /\[QUOTE\.contract\]:/.test(code(f.text))).map((f) => f.rel).sort();
    expect(writes).toEqual(["lib/accept/record.ts", "lib/quotes/send.ts"]);
    expect(all.filter((f) => /serializeContract\(/.test(code(f.text)) && !f.rel.startsWith("lib/contract/")).map((f) => f.rel).sort()).toEqual(writes);
  });

  it("keeps the client, the loaders and the auth check server-only", () => {
    for (const rel of [CLIENT, GHL, "lib/quotes/load.ts", "lib/quotes/start.ts", "lib/quotes/save.ts", "lib/quotes/refresh.ts", "lib/quotes/records.ts", "lib/quotes/booking.ts", "lib/quotes/link.ts", "lib/quotes/send.ts", "lib/quotes/rooms.ts", "lib/quotes/describe.ts", "lib/quotes/customer.ts", "lib/quotes/conversation.ts", "lib/quotes/address.ts", "lib/quotes/activity.ts", "lib/activity/relay.ts", "lib/quotes/acceptClient.ts", "lib/accept/record.ts", "lib/accept/accept.ts", "lib/accept/staff.ts", "lib/accept/live.ts", "lib/quotes/sitesheet.ts", "lib/anthropic/client.ts", "lib/quotes/billing.ts", "lib/notion/payments.ts", "lib/companycam/client.ts", "lib/quotes/companycam.ts", "lib/quotes/payouts.ts", "lib/quotes/followup.ts", "lib/quotes/past.ts", "lib/quotes/appointments.ts", "lib/quotes/projects.ts", "lib/notion/projectStatus.ts", "lib/quotes/paymentRequest.ts", "lib/quotes/quickChange.ts", "lib/quotes/jobFiles.ts", "lib/quotes/jobToken.ts", "lib/quotes/wonContact.ts", "lib/quotes/camAddress.ts", "lib/quotes/deleteQuote.ts", "lib/quotes/externalCosts.ts", "lib/quotes/changesLoad.ts", "lib/quotes/projectCost.ts", "lib/notion/projectCostsRead.ts", "lib/notion/projectFill.ts", "lib/quotes/wonFill.ts", "lib/notion/projectCreate.ts", "lib/quotes/earlyProject.ts", "lib/crew/store.ts", "lib/crew/load.ts", "lib/crew/translate.ts", "lib/auth.ts"]) {
      expect(all.find((f) => f.rel === rel)!.text).toMatch(/^import "server-only";/m);
    }
  });

  it("never imports Airtable code into a browser component", () => {
    const leaks = all
      .filter((f) => /^["']use client["'];?/m.test(f.text))
      .filter((f) => /^import (?!type )[^;]*from ["']@\/lib\/(airtable|quotes\/load|quotes\/start|quotes\/save|quotes\/refresh|quotes\/records|quotes\/booking|quotes\/link|quotes\/send|quotes\/rooms|quotes\/customer|quotes\/conversation|quotes\/address|quotes\/activity|activity\/relay|quotes\/acceptClient|accept\/record|accept\/accept|accept\/staff|accept\/live|quotes\/sitesheet|quotes\/payouts|quotes\/billing|quotes\/companycam|quotes\/past|quotes\/appointments|quotes\/projects|quotes\/paymentRequest|quotes\/quickChange|notion\/projectStatus|quotes\/jobFiles|quotes\/earlyProject|notion\/projectCreate|quotes\/jobToken|quotes\/wonContact|quotes\/deleteQuote|quotes\/externalCosts|quotes\/changesLoad|quotes\/projectCost|notion\/projectCostsRead|notion\/projectCosts|companycam\/client|notion\/payments|anthropic\/client|ghl\/client|make\/client|auth)/m.test(f.text))
      .map((f) => f.rel);
    expect(leaks).toEqual([]);
  });

  it("never exposes an Airtable setting to the browser", () => {
    expect(all.filter((f) => /NEXT_PUBLIC_[A-Z_]*(AIRTABLE|GHL|MAKE|ANTHROPIC|NOTION|COMPANYCAM)/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });

  it("checks the quoter allowlist in both the proxy and every loader", () => {
    expect(all.find((f) => f.rel === "proxy.ts")!.text).toContain("isQuoter(");
    for (const rel of ["lib/quotes/load.ts", "lib/quotes/start.ts", "lib/quotes/save.ts", "lib/quotes/refresh.ts", "lib/quotes/link.ts", "lib/quotes/send.ts", "lib/quotes/rooms.ts", "lib/quotes/conversation.ts", "lib/quotes/address.ts", "lib/quotes/sitesheet.ts", "lib/quotes/billing.ts", "lib/quotes/companycam.ts", "lib/quotes/payouts.ts", "lib/quotes/followup.ts", "lib/quotes/past.ts", "lib/quotes/jobFiles.ts", "lib/quotes/paymentRequest.ts", "lib/quotes/quickChange.ts", "lib/quotes/externalCosts.ts", "lib/quotes/changesLoad.ts", "lib/quotes/projectCost.ts", "lib/quotes/wonFill.ts", "lib/quotes/earlyProject.ts"]) {
      const text = all.find((f) => f.rel === rel)!.text;
      const exported = text.match(/export async function \w+/g) ?? [];
      const guarded = text.match(/export async function \w+[^{]*\{\s*(const \w+ = )?await requireQuoter(Person)?\(\);/g) ?? [];
      // The one exception (2026-11-09): the Stage 2 follow-up run, key-gated instead (its own block below).
      // And the twice-a-day recheck (2026-11-13), key-gated the same way.
      const keyed: string[] = rel === "lib/quotes/followup.ts" ? (text.match(/export async function (runAutoFollowUps|runRecheck)\(key: string \| null\)[^{]*\{\s*if \(!followUpKeyOk\(key\)\) return/g) ?? []) : [];
      // And (2026-11-24) the job's embed feed link for the key-gated Project Week run; only run.ts calls it (CompanyCam block).
      if (rel === "lib/quotes/companycam.ts") keyed.push(...(text.match(/export async function embedFeedFor\(/g) ?? []));
      // And (2026-12-10) Special Instructions' photo list for the same run (ids, tags and notes; no image download).
      if (rel === "lib/quotes/companycam.ts") keyed.push(...(text.match(/export async function instructionPhotosFor\(/g) ?? []));
      // And (2026-12-17) when a job's CompanyCam project was made, for the key-gated booking step; only booking.ts calls it.
      if (rel === "lib/quotes/companycam.ts") keyed.push(...(text.match(/export async function bookingCamMadeAt\(/g) ?? []));
      // And (2026-12-22) the project's street and city, read after a quoter's request has answered; only camAddress.ts calls it.
      if (rel === "lib/quotes/companycam.ts") keyed.push(...(text.match(/export async function camSiteFor\(/g) ?? []));
      // And (2026-11-27) the automatic payment reminder, key-gated by the follow-ups' key (Payment requests block).
      if (rel === "lib/quotes/paymentRequest.ts") keyed.push(...(text.match(/export async function runPaymentReminders\(key: string \| null\)[^{]*\{\s*if \(!followUpKeyOk\(key\)\) return/g) ?? []));
      expect(exported.length).toBeGreaterThan(0);
      expect(guarded.length + keyed.length).toBe(exported.length);
    }
  });
});

describe("booking step (Make, no sign-in)", () => {
  it("starts the booked run from one quoter-guarded file, through the Make client, signed with the booking key (2026-11-16)", () => {
    expect(all.filter((f) => /QUOTE_MAKE_BOOKING_HOOK/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/make/client.ts"]);
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bstartBookedRun\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/jobFiles.ts"]);
    // The signature is made and checked in one file, keyed with the booking key; booking.ts only checks it.
    expect(all.filter((f) => /from ["']\.\/jobToken["']|from ["']@\/lib\/quotes\/jobToken["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/quotes/booking.ts", "lib/quotes/jobFiles.ts"]);
    expect(code(all.find((f) => f.rel === "lib/quotes/booking.ts")!.text)).not.toMatch(/\bjobToken\(/);
    // It writes only the quote's Notes.
    const writes = code(all.find((f) => f.rel === "lib/quotes/jobFiles.ts")!.text).match(/\bupdateRecord\([^\n]*/g) ?? [];
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatch(/^updateRecord\(T\.quotes, link\.quoteRecordId, \{ \[QUOTE\.notes\]:/);
  });

  const BOOKING = "lib/quotes/booking.ts";
  const ROUTE = "app/api/booking/route.ts";

  it("checks the shared key before anything else, in the route and in every function it calls", () => {
    const route = code(all.find((f) => f.rel === ROUTE)!.text);
    expect(route).toMatch(/export async function POST\(req: Request\) \{\s*const key = req\.headers\.get\("x-quote-key"\);\s*if \(!bookingKeyOk\(key\)\) return/);
    const text = code(all.find((f) => f.rel === BOOKING)!.text);
    const exported = text.match(/export async function \w+/g) ?? [];
    const guarded = text.match(/export async function \w+[^{]*\{\s*if \(!bookingKeyOk\(key\)\) return/g) ?? [];
    expect(exported.length).toBeGreaterThan(0);
    expect(guarded.length).toBe(exported.length);
    // A missing key turns the step off; it never opens it.
    expect(text).toMatch(/if \(!want \|\| !given\) return false;/);
  });

  it("is one of the three paths the staff app lets through without a sign-in, besides signing in", () => {
    const proxy = all.find((f) => f.rel === "proxy.ts")!.text;
    // /icons/ (2026-11-29) is the home-screen icons, static like /brand/; the manifest is the one page added, exact match only.
    expect(proxy).toContain('matcher: ["/((?!_next/|brand/|icons/|favicon\\\\.ico|robots\\\\.txt).*)"]');
    expect(proxy).toContain("const OPEN_ON_STAFF = /^\\/(login|auth\\/|denied|api\\/booking|api\\/activity|api\\/accept|api\\/followups|api\\/project-week|api\\/qa-dispatch|manifest\\.webmanifest$|mcp(\\/|$)|\\.well-known\\/oauth-)/;");
    // Open tracking and acceptance (2026-10-27) are the other two key-gated routes; see their own blocks below.
    // Report a bug and Upload site sheet (2026-10-28) and Mark a payout card final (2026-11-04) are the API routes that are NOT open: the proxy signs people in first.
    // Project Week (2026-11-24) and the QA dispatch (2026-12-11) are key-gated; see their own blocks below.
    expect(all.filter((f) => f.rel.startsWith("app/api/")).map((f) => f.rel).sort()).toEqual(["app/api/accept/route.ts", "app/api/activity/route.ts", "app/api/attachment/route.ts", ROUTE, "app/api/bug/route.ts", "app/api/followups/payments/route.ts", "app/api/followups/recheck/route.ts", "app/api/followups/route.ts", "app/api/payout/route.ts", "app/api/project-week/route.ts", "app/api/qa-dispatch/route.ts", "app/api/sitesheet/route.ts"]);
  });

  it("keeps the shared quote helpers away from pages and actions", () => {
    const importers = all.filter((f) => /from ["']\.\/records["']|from ["']@\/lib\/quotes\/records["']/.test(f.text)).map((f) => f.rel).sort();
    expect(importers).toEqual([BOOKING, "lib/quotes/link.ts", "lib/quotes/start.ts"]);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/booking["']/.test(f.text)).map((f) => f.rel)).toEqual([ROUTE]);
  });
});

describe("Claude boundary (2026-10-28: reading the stair site sheet)", () => {
  const CLAUDE = "lib/anthropic/client.ts";
  it("has exactly one file that talks to Claude, and it alone reads the key", () => {
    expect(all.filter((f) => code(f.text).includes("api.anthropic.com")).map((f) => f.rel)).toEqual([CLAUDE]);
    expect(all.filter((f) => code(f.text).includes("QUOTE_ANTHROPIC_KEY")).map((f) => f.rel)).toEqual([CLAUDE]);
    expect(code(all.find((f) => f.rel === CLAUDE)!.text).match(/\bfetch\(/g)?.length).toBe(1);
  });

  it("is reached only from the site sheet writer, which writes the Quotes table only", () => {
    // Crew page translation (2026-12-10) is the third caller: free text only, it writes nothing (crew block below).
    expect(all.filter((f) => /from ["']@\/lib\/anthropic\/client["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/crew/translate.ts", "lib/quotes/followup.ts", "lib/quotes/sitesheet.ts"]);
    const text = code(all.find((f) => f.rel === "lib/quotes/sitesheet.ts")!.text);
    for (const m of text.matchAll(/\b(?:updateRecord|uploadAttachment)\((T\.\w+)/g)) expect(m[1]).toBe("T.quotes");
    expect(text).not.toMatch(/\bcreateRecords?\(|updateRecords\(/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/sitesheet["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/api/sitesheet/route.ts", "app/q/[id]/actions.ts", "app/q/[id]/page.tsx"]);
  });

  it("never runs on the customer deployment: the route answers 404 there and the client refuses", () => {
    expect(code(all.find((f) => f.rel === "app/api/sitesheet/route.ts")!.text)).toMatch(/export async function POST\(request: NextRequest\) \{\s*if \(isCustomerDeployment\(\)\) return/);
    expect(code(all.find((f) => f.rel === CLAUDE)!.text)).toMatch(/if \(!key \|\| isCustomerDeployment\(\)\) throw/);
  });
});

describe("CompanyCam boundary (2026-10-30: the job's photos on the quote page)", () => {
  const CAM = "lib/companycam/client.ts";
  const LOADER = "lib/quotes/companycam.ts";

  it("has exactly one file that talks to CompanyCam, and it alone reads the token", () => {
    expect(all.filter((f) => code(f.text).includes("api.companycam.com")).map((f) => f.rel)).toEqual([CAM]);
    expect(all.filter((f) => code(f.text).includes("QUOTE_COMPANYCAM_TOKEN")).map((f) => f.rel).sort()).toEqual([CAM]);
  });

  it("only reads (2026-11-24: payout cards no longer go to CompanyCam): one request, always a GET, never on the customer deployment", () => {
    const client = code(all.find((f) => f.rel === CAM)!.text);
    for (const verb of ["POST", "PATCH", "PUT", "DELETE"]) expect(client).not.toMatch(new RegExp(`["'\`]${verb}["'\`]`));
    expect(client).toMatch(/method: "GET"/);
    expect(client).not.toMatch(/addProjectPhoto|body:/);
    expect(client.match(/\bfetch\(/g)?.length).toBe(1);
    // Since 2026-11-25 the token also reads on the customer deployment, for the installer photo gallery only (below);
    // the quote page's loaders stay staff only.
    expect(client).toMatch(/if \(!token\) throw/);
    expect(client).toMatch(/export const companyCamConfigured = \(\) => !isCustomerDeployment\(\) && /);
    expect(all.filter((f) => /addPayoutPhoto|addProjectPhoto/.test(code(f.text))).map((f) => f.rel)).toEqual([]);
  });

  it("downloads a site sheet photo without the token (2026-11-03): the token goes to the API only", () => {
    const client = code(all.find((f) => f.rel === CAM)!.text);
    // The one request sends the token only when it is an API call, built from BASE; an image address gets nothing but Accept.
    expect(client).toMatch(/headers: api \? \{ Authorization: `Bearer \$\{token\}`, Accept: "application\/json" \} : \{ Accept: "image\/jpeg, image\/png, image\/webp" \}/);
    expect(client).toMatch(/request\(`\$\{BASE\}\$\{path\}/);
    expect(client.match(/request\([^)]*, true\)/g)?.length).toBe(1);
    // The loader downloads only the addresses CompanyCam gave for a photo on the quote's own project.
    const loader = code(all.find((f) => f.rel === LOADER)!.text);
    // Since 2026-11-03 the original (shrunk on the server when large), then the small web copy as a last resort.
    expect(loader.match(/imageBytes\(([^)]*)\)/g)?.sort()).toEqual(["imageBytes(p.plain.original)", "imageBytes(p.plain.web)"]);
  });

  it("is read live and stored nowhere, reached only from the loader, and the loader only from the quote page", () => {
    expect(all.filter((f) => /from ["']@\/lib\/companycam\/client["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/gallery/load.ts", LOADER]);
    const loader = code(all.find((f) => f.rel === LOADER)!.text);
    expect(loader).not.toMatch(/airtable|createRecord|updateRecord|make\/client|sendToGhl/);
    // The quote page's Photos tab and, since 2026-11-03, the site sheet reader (picking and downloading sheet photos).
    // The payout cards writer used it from 2026-11-04 to 2026-11-24. Since 2026-11-24 the Project Week run reads a job's
    // embed feed link through it (embedFeedFor, behind QUOTE_PROJECT_WEEK_EMBED). Since 2026-12-17 opening a quote reads
    // when the opportunity's CompanyCam project was made (camProjectCreatedAt), so an earlier job's project isn't taken.
    expect(all.filter((f) => /^import (?!type )[^;]*from ["'](@\/lib\/quotes\/|\.\/|\.\.\/quotes\/)companycam["']/m.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/q/[id]/page.tsx", "lib/projectWeek/run.ts", "lib/quotes/booking.ts", "lib/quotes/camAddress.ts", "lib/quotes/refresh.ts", "lib/quotes/sitesheet.ts"]);
    // The project's address is read only to decide whether CompanyCam follows the site (2026-12-22); Make writes it.
    expect(all.filter((f) => /\bcamSiteFor\(/.test(code(f.text)) && f.rel !== LOADER).map((f) => f.rel)).toEqual(["lib/quotes/camAddress.ts"]);
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bsetCamAddress\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/camAddress.ts"]);
    // And the key-gated booking step reads the same date (bookingCamMadeAt), only from booking.ts.
    expect(all.filter((f) => /\bbookingCamMadeAt\(/.test(code(f.text)) && f.rel !== LOADER).map((f) => f.rel)).toEqual(["lib/quotes/booking.ts"]);
    expect(all.filter((f) => /\bcamProjectCreatedAt\(/.test(code(f.text)) && f.rel !== LOADER).map((f) => f.rel)).toEqual(["lib/quotes/refresh.ts"]);
    expect(all.filter((f) => /\bembedFeedFor\(/.test(code(f.text)) && f.rel !== LOADER).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
    // Special Instructions' photo list (2026-12-10): key-gated like the embed feed, so only the run may call it. Pinned
    // photos are never downloaded or put on a Notion page (Albert, same day: "First in the gallery").
    expect(all.filter((f) => /\binstructionPhotosFor\(/.test(code(f.text)) && f.rel !== LOADER).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
    expect(all.filter((f) => /instructionPhotoJpeg/.test(f.text)).map((f) => f.rel)).toEqual([]);
    // Staff only: the tab is never drawn in Customer view.
    expect(all.find((f) => f.rel === "app/q/[id]/page.tsx")!.text).toMatch(/const showPhotos = opt === "photos" && !customer/);
  });
});

describe("GHL boundary", () => {
  it("has exactly one file that talks to GHL, and it alone reads the token", () => {
    // lib/ghl/ids.ts may spell the host once, for the public booking page a preliminary's email links
    // (2026-10-23): a constant, no request. The client is still the only file that fetches from it.
    expect(all.filter((f) => code(f.text).includes("leadconnectorhq.com")).map((f) => f.rel).sort()).toEqual([GHL, "lib/ghl/ids.ts"].sort());
    const ids = code(all.find((f) => f.rel === "lib/ghl/ids.ts")!.text);
    expect(ids).not.toMatch(/\bfetch\(|import .* from/);
    expect(ids).toMatch(/widget\/booking\//);
    expect(all.filter((f) => code(f.text).includes("QUOTE_GHL_TOKEN")).map((f) => f.rel)).toEqual([GHL]);
  });

  it("only reads: no write verb in the GHL client", () => {
    const client = code(all.find((f) => f.rel === GHL)!.text);
    for (const verb of ["POST", "PATCH", "PUT", "DELETE"]) expect(client).not.toMatch(new RegExp(`["'\`]${verb}["'\`]`));
    // One request function, GET, and every call goes through it.
    expect(client).toMatch(/method: "GET"/);
    expect(client.match(/\bfetch\(/g)?.length).toBe(1);
  });

  it("the conversation is read live, stored nowhere, and shown only to a quoter on the staff app", () => {
    const loader = code(all.find((f) => f.rel === "lib/quotes/conversation.ts")!.text);
    // Never written to Airtable: the loader knows no Airtable function at all.
    expect(loader).not.toMatch(/airtable|createRecord|updateRecord/);
    // Only the conversation reads: no contact search, no opportunity change.
    expect(loader).not.toMatch(/make\/client|sendToGhl/);
    // The pages leave it out in Customer view, and the customer pages never import it.
    // One screen (2026-11-29; step 2 the same day): the quote page draws the editor for every version and leaves the
    // drawer out in Customer view; /q/<id>/edit only forwards there.
    const quotePage = all.find((f) => f.rel === "app/q/[id]/page.tsx")!.text;
    expect(quotePage.match(/\{!customer && quote\.link\?\.ghlContactId && <ConversationDrawer/g)?.length).toBe(1);
    expect(quotePage.match(/<ConversationDrawer/g)?.length).toBe(1);
    expect(all.find((f) => f.rel === "app/new/page.tsx")!.text).toMatch(/conversation=\{!customer\}/);
    const importers = all.filter((f) => /from ["'](@\/app\/actions\/conversation|@\/lib\/quotes\/conversation|@\/components\/Conversation|\.\/Conversation)["']/.test(f.text)).map((f) => f.rel).sort();
    // All quotes (2026-12-07): a row's Conversation button opens the same drawer. The staff home page only (requireQuoter);
    // All quotes has no Customer view, and the customer deployment serves /c/ alone.
    expect(importers).toEqual(["app/actions/conversation.ts", "app/q/[id]/page.tsx", "components/Conversation.tsx", "components/FollowUpList.tsx", "components/NewQuote.tsx", "components/QuoteList.tsx"]);
  });
});

describe("Make boundary", () => {
  it("has exactly one file that sends to Make, and it alone reads the hook and key", () => {
    expect(all.filter((f) => /QUOTE_MAKE_GHL_(HOOK|KEY)/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/make/client.ts"]);
    expect(all.filter((f) => /hook\.[a-z0-9]+\.make\.com|make\.com\//.test(code(f.text))).map((f) => f.rel)).toEqual([]);
  });

  it("is server-only and only reached from starting, booking, linking, sending and tracking a quote, Address arrived, and acceptance", () => {
    expect(all.find((f) => f.rel === "lib/make/client.ts")!.text).toMatch(/^import "server-only";/m);
    const callers = all.filter((f) => f.rel !== "lib/make/client.ts" && /from ["']@\/lib\/make\/client["']/.test(f.text)).map((f) => f.rel);
    expect(callers.sort()).toEqual(["lib/accept/record.ts", "lib/quotes/activity.ts", "lib/quotes/address.ts", "lib/quotes/billing.ts", "lib/quotes/booking.ts", "lib/quotes/coReturn.ts", "lib/quotes/companyFiles.ts", "lib/quotes/deleteQuote.ts", "lib/quotes/followup.ts", "lib/quotes/jobFiles.ts", "lib/quotes/link.ts", "lib/quotes/paymentRequest.ts", "lib/quotes/pos.ts", "lib/quotes/send.ts", "lib/quotes/start.ts", "lib/quotes/wonContact.ts", "lib/quotes/camAddress.ts", "lib/projectWeek/run.ts", "lib/qaDispatch/run.ts", "lib/mcp/guarded.ts"].sort());
  });

  it("the sender on the contact (2026-12-07) is set from send.ts alone, with the owner.ts bodies only", () => {
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bsetContactOwner\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/send.ts"]);
    const send = code(all.find((f) => f.rel === "lib/quotes/send.ts")!.text);
    expect(send.match(/setContactOwner\(/g)?.length).toBe(1);
    expect(send).toMatch(/assignBody\(step\.userId\) : followBody\(step\.userId\)/);
    const make = code(all.find((f) => f.rel === "lib/make/client.ts")!.text);
    expect(make).toMatch(/mode: "assign", contactId, assignBody: step\.body/);
    expect(make).toMatch(/mode: "follow", contactId, followBody: step\.body/);
  });

  it("Address arrived fills only the contact in GHL and only the Quotes table in Airtable", () => {
    const text = code(all.find((f) => f.rel === "lib/quotes/address.ts")!.text);
    // Its one GHL request puts the street on the contact; the opportunity gets a site only from Confirm address.
    expect(text.match(/sendToGhl\(/g)?.length).toBe(1);
    expect(text).toMatch(/sendToGhl\(\s*buildContactAddress\(/);
    expect(text).not.toMatch(/buildLinkJob|buildGhlRequest|buildBookingOpportunity|sendMessage/);
    const writes = text.match(/\b(createRecords?|updateRecords?)\([^,]+/g) ?? [];
    expect(writes.length).toBeGreaterThan(0);
    for (const call of writes) expect(call).toMatch(/\(T\.quotes$/);
    expect(text).not.toMatch(/\bcreateRecords?\(/);
  });

  it("a won job's contact address (2026-11-29): one request onto the contact, only the quote's Notes in Airtable, reached only from the refresh", () => {
    const text = code(all.find((f) => f.rel === "lib/quotes/wonContact.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect(text.match(/sendToGhl\(/g)?.length).toBe(1);
    expect(text).toMatch(/sendToGhl\(buildWonContactAddress\(/);
    expect(text).not.toMatch(/buildLinkJob|buildGhlRequest|buildBookingOpportunity|buildContactAddress\(|sendMessage/);
    const writes = text.match(/\b(createRecords?|updateRecords?)\([^,]+/g) ?? [];
    expect(writes).toEqual(["updateRecord(T.quotes"]);
    expect(text).toMatch(/updateRecord\(T\.quotes, q\.quoteRecordId, \{ \[QUOTE\.notes\]: [^}]*\}\)/);
    expect(all.filter((f) => /from ["'](@\/lib\/quotes\/|\.\/)wonContact["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/refresh.ts"]);
  });
});

describe("customer links (no sign-in, customer deployment only)", () => {
  const LOADER = "lib/quotes/customer.ts";
  const text = () => code(all.find((f) => f.rel === LOADER)!.text);

  it("answers only on the customer deployment and only for a well-formed token, before touching Airtable", () => {
    const exported = text().match(/export async function \w+/g) ?? [];
    const guarded = text().match(/export async function \w+\(token: string(?:, \w+: string)?\)[^{]*\{\s*if \(!isCustomerDeployment\(\) \|\| !isToken\(token\)\) return null;/g) ?? [];
    // customerQuote and, since 2026-10-30, customerBilling (the invoice or receipt snapshot).
    expect(exported.length).toBe(2);
    expect(guarded.length).toBe(2);
  });

  it("reads only: no write, no sign-in code, and it returns the frozen copy, not live lines", () => {
    expect(text()).not.toMatch(/\b(createRecords?|updateRecords?)\(/);
    expect(text()).not.toMatch(/requireQuoter|@\/lib\/auth|getQuote|VERSION\.(lines|options|notes)|T\.(lines|options)/);
    expect(text()).toMatch(/parseCopy\(/);
  });

  it("is reached from the customer pages only, and they reach nothing else that reads Airtable", () => {
    const importers = all.filter((f) => /from ["']@\/lib\/quotes\/customer["']/.test(f.text)).map((f) => f.rel).sort();
    expect(importers).toEqual(["app/c/[token]/[file]/route.ts", "app/c/[token]/page.tsx"]);
    // Acceptance (2026-10-27) adds pure rules and settings, and the one keyed client to the staff app; nothing that reads Airtable.
    const allowed = ["quotes/customer", "send/copy", "send/pdf", "activity/relay", "accept/plan", "accept/terms", "accept/settings", "pricing/schedule", "quotes/acceptClient", "billing/doc", "billing/pdf"];
    for (const f of all.filter((x) => x.rel.startsWith("app/c/"))) {
      const lib = [...f.text.matchAll(/from ["']@\/lib\/([^"']+)["']/g)].map((m) => m[1]);
      expect(lib.filter((l) => !allowed.includes(l))).toEqual([]);
    }
  });

  it("the proxy serves customer links only on the customer deployment, and 404s them on the staff app", () => {
    const proxy = code(all.find((f) => f.rel === "proxy.ts")!.text);
    expect(proxy).toMatch(/export async function proxy\(request: NextRequest\) \{\s*const path = request\.nextUrl\.pathname;\s*if \(isCustomerDeployment\(\)\) return CUSTOMER_PAGES\.test\(path\) \|\| CUSTOMER_FILES\.test\(path\) \? NextResponse\.next\(\) : notFound\(\);\s*if \(path\.startsWith\("\/c\/"\) \|\| path\.startsWith\("\/g\/"\) \|\| path\.startsWith\("\/d\/"\) \|\| path\.startsWith\("\/w\/"\)\) return notFound\(\);/);
  });
});

describe("acceptance (2026-10-27): the one write path from a customer link", () => {
  const ROUTE = "app/api/accept/route.ts";
  const ACCEPT = "lib/accept/accept.ts";
  const STAFF = "lib/accept/staff.ts";
  const CLIENTSIDE = "lib/quotes/acceptClient.ts";
  const text = (rel: string) => code(all.find((f) => f.rel === rel)!.text);
  const importers = (mod: string) => all.filter((f) => new RegExp(`from ["']@/lib/${mod}["']|from ["']\\./${mod.split("/").pop()}["']`).test(f.text)).map((f) => f.rel).sort();

  it("checks the shared key before anything else, in the route and in every function it calls", () => {
    expect(text(ROUTE)).toMatch(/export async function POST\(req: Request\) \{\s*const key = req\.headers\.get\("x-quote-key"\);\s*if \(!acceptKeyOk\(key\)\) return/);
    const exported = text(ACCEPT).match(/export async function \w+/g) ?? [];
    const guarded = text(ACCEPT).match(/export async function \w+[^{]*\{\s*if \(!acceptKeyOk\(key\)\) return/g) ?? [];
    expect(exported.length).toBeGreaterThan(0);
    expect(guarded.length).toBe(exported.length);
    // A missing key turns acceptance off; it never opens it.
    expect(text(ACCEPT)).toMatch(/if \(!want \|\| !given\) return false;/);
  });

  it("the staff side checks the signed-in quoter first in every export", () => {
    const exported = text(STAFF).match(/export async function \w+/g) ?? [];
    const guarded = text(STAFF).match(/export async function \w+[^{]*\{\s*(const \w+ = )?await requireQuoter(Person)?\(\);/g) ?? [];
    expect(exported.length).toBeGreaterThan(0);
    expect(guarded.length).toBe(exported.length);
  });

  it("the writes are reached only through the keyed step and the signed-in staff side", () => {
    expect(importers("accept/record")).toEqual([ACCEPT, STAFF]);
    expect(importers("accept/accept")).toEqual([ROUTE]);
    expect(importers("accept/staff")).toEqual(["app/q/[id]/actions.ts", "app/q/[id]/page.tsx", "lib/mcp/guarded.ts"]);
    // Nothing the request says about money is used: the acceptance is built from the frozen copy.
    expect(text(ACCEPT)).toMatch(/buildAcceptance\(target\.copy, input,/);
  });

  it("the customer deployment holds only the key: one reader, no Airtable, reached only from the customer page's action", () => {
    expect(all.filter((f) => /QUOTE_ACCEPT_KEY/.test(code(f.text))).map((f) => f.rel).sort()).toEqual([ACCEPT, CLIENTSIDE]);
    expect(text(CLIENTSIDE)).not.toMatch(/airtable|createRecord|updateRecord|make\/client/);
    expect(text(CLIENTSIDE)).toMatch(/isCustomerDeployment\(\)/);
    expect(importers("quotes/acceptClient")).toEqual(["app/c/[token]/actions.ts", "app/c/[token]/page.tsx"]);
  });

  it("the switch and the Project Expectations are read in one file, which never writes, and fail closed", () => {
    const live = text("lib/accept/live.ts");
    expect(live).not.toMatch(/\b(createRecords?|updateRecords?)\(/);
    expect(all.filter((f) => /SETTINGS\.onlineAcceptance|TERMS\.pdf/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/accept/live.ts"]);
    // lib/files/live.ts (2026-11-23) offers the newest Project Expectations in Company files, on the staff app.
    // lib/files/serve.ts (2026-12-07) reads one Terms Versions row for an emailed Project Expectations link.
    // (lib/files/attach.ts imports files' own "./live", which this pattern also matches.)
    expect(importers("accept/live").sort()).toEqual(["lib/accept/record.ts", "lib/files/attach.ts", "lib/files/live.ts", "lib/files/serve.ts", "lib/quotes/customer.ts", "lib/quotes/send.ts"]);
    // Anything that can't be read reads as off.
    expect(live).toMatch(/acceptanceSwitchedOn\(\): Promise<boolean> \{\s*return remembered\([\s\S]*?,\s*false,\s*\);/);
    // Neither is ever written: Quote Settings and Terms Versions are not quote tables.
    expect(WRITABLE_TABLES).not.toContain("tbl87nxBec8uKta8V");
    expect(WRITABLE_TABLES).not.toContain("tblYN4djj4SmQWvkJ");
  });

  it("live Company files (2026-11-23): read only, staff only, served only from Airtable's file host by a listed kind", () => {
    const live = text("lib/files/live.ts");
    expect(live).not.toMatch(/\b(createRecords?|updateRecords?|write|uploadAttachment|createReviewRecord)\(/);
    expect(live).toMatch(/if \(isCustomerDeployment\(\)\) return \[\];/);
    // 2026-12-07: serve.ts reads one row for an emailed file's link (customer deployment, signed refs only).
    expect(all.filter((f) => /COMPANY_FILES_TABLE/.test(code(f.text))).map((f) => f.rel).sort()).toEqual(["lib/airtable/fields.ts", "lib/files/live.ts", "lib/files/serve.ts"]);
    // 2026-12-07: the attachments, the Send card and the customer's choices at Accept (names only, docChoices()).
    expect(all.filter((f) => /from ["']@\/lib\/files\/live["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/files/[kind]/route.ts", "components/TopBar.tsx", "lib/quotes/companyFiles.ts", "lib/quotes/customer.ts", "lib/quotes/sendCard.ts"]);
    expect(all.filter((f) => f.rel.startsWith("lib/files/") && /from ["']\.\/live["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/files/attach.ts"]);
    expect(live).toMatch(/export async function docChoices\(\): Promise<\{ kind: string; title: string \}\[\]> \{\s*if \(!isCustomerDeployment\(\)\) return \[\];/);
    expect(WRITABLE_TABLES).not.toContain("tbl9eTGa4RM7DLUeB");
    const route = text("app/files/[kind]/route.ts");
    expect(route).toMatch(/if \(isCustomerDeployment\(\)\) return new NextResponse\("Not found", \{ status: 404 \}\);/);
    expect(route).toMatch(/if \(!doc \|\| !isAirtableFile\(doc\.pdfUrl\)\) return new NextResponse\("Not found", \{ status: 404 \}\);/);
  });

  it("the Project Expectations PDF is served by the customer's link, fetched only from Airtable's file host", () => {
    const route = text("app/c/[token]/[file]/route.ts");
    expect(route).toMatch(/if \(file === TERMS_PDF\) return projectExpectations\(found\.terms\?\.pdfUrl \?\? null\);/);
    expect(route).toMatch(/if \(!url \|\| !isAirtableFile\(url\)\) return new Response\("Not found", \{ status: 404 \}\);/);
    expect(route.match(/\bfetch\(/g)?.length).toBe(1);
  });

  it("the customer loader still only reads, and returns the frozen acceptance with the frozen copy", () => {
    const loader = text("lib/quotes/customer.ts");
    expect(loader).not.toMatch(/\b(createRecords?|updateRecords?)\(/);
    expect(loader).toMatch(/parseAcceptance\(/);
  });
});

describe("automatic follow-ups (2026-11-09: no sign-in, key-gated, off unless Albert's switch is on)", () => {
  const ROUTE = "app/api/followups/route.ts";
  const FU = "lib/quotes/followup.ts";

  it("checks the key first in the route and in the run, and a missing key turns it off", () => {
    const route = code(all.find((f) => f.rel === ROUTE)!.text);
    expect(route).toMatch(/export async function POST\(req: Request\) \{\s*const key = req\.headers\.get\("x-quote-key"\);\s*if \(!followUpKeyOk\(key\)\) return/);
    expect(route).not.toMatch(/sendMessage|sendFollowUp\(/);
    const text = code(all.find((f) => f.rel === FU)!.text);
    expect(text).toMatch(/export async function runAutoFollowUps\(key: string \| null\)[^{]*\{\s*if \(!followUpKeyOk\(key\)\) return/);
    expect(text).toMatch(/const want = process\.env\.QUOTE_FOLLOWUP_KEY;\s*if \(!want \|\| !given\) return false;/);
    // Albert's switch: exactly "on", read in one place.
    // Albert's switch: since 2026-11-10 on the Settings page (admins only), the Vercel variable only its default.
    expect(text).toMatch(/const autoSwitchOn = \(st: Settings\) => st\.autoFollowUps;/);
    expect(text).not.toMatch(/QUOTE_AUTO_FOLLOWUPS/);
    // The run sends only what passed every guardrail, and checks the draft again before it goes.
    expect(text).toMatch(/r\.autoWhy === null/);
    expect(text).toMatch(/checkDraft\(\{ text: b\.draft/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/followup["']/.test(f.text) && /runAutoFollowUps/.test(f.text)).map((f) => f.rel)).toEqual([ROUTE]);
  });

  it("Vercel's cron (2026-12-01) calls GET with CRON_SECRET, then the same key-checked run", () => {
    const route = code(all.find((f) => f.rel === ROUTE)!.text);
    expect(route).toMatch(/export async function GET\(req: Request\) \{\s*if \(!cronOk\(req\.headers\.get\("authorization"\)\)\) return [^\n]*\n\s*return run\(process\.env\.QUOTE_FOLLOWUP_KEY \?\? null\);/);
    const cron = code(all.find((f) => f.rel === "lib/cron.ts")!.text);
    expect(cron).toMatch(/const secret = process\.env\.CRON_SECRET\?\.trim\(\);\s*if \(!secret \|\| !authorization \|\| isCustomerDeployment\(\)\) return false;/);
    expect(cron).toMatch(/timingSafeEqual\(a, b\)/);
    expect(all.filter((f) => /from ["']@\/lib\/cron["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/api/activity/route.ts", "app/api/followups/payments/route.ts", "app/api/followups/recheck/route.ts", ROUTE, "app/api/project-week/route.ts", "app/api/qa-dispatch/route.ts"].sort());
  });

  it("sends only texts and emails to the customer, never a GHL write of any other kind", () => {
    const text = code(all.find((f) => f.rel === FU)!.text);
    const deliver = text.slice(text.indexOf("async function deliver("), text.indexOf("async function recordSend("));
    expect(deliver.match(/sendMessage\(/g)?.length).toBe(2);
    expect(deliver).toMatch(/type: "SMS"/);
    expect(deliver).toMatch(/type: "Email"/);
    expect(deliver).not.toMatch(/sendToGhl|setFollowUpTags|setOpportunityStatus/);
  });
});

describe("open tracking (2026-10-27: no sign-in, key-gated, the customer deployment still never writes)", () => {
  const ROUTE = "app/api/activity/route.ts";
  const TRACK = "lib/quotes/activity.ts";
  const RELAY = "lib/activity/relay.ts";

  it("checks the shared key before anything else, in the route and in every function it calls", () => {
    const route = code(all.find((f) => f.rel === ROUTE)!.text);
    expect(route).toMatch(/export async function POST\(req: Request\) \{\s*const key = req\.headers\.get\("x-quote-key"\);\s*if \(!activityKeyOk\(key\)\) return/);
    const text = code(all.find((f) => f.rel === TRACK)!.text);
    const exported = text.match(/export async function \w+/g) ?? [];
    const guarded = text.match(/export async function \w+[^{]*\{\s*if \(!activityKeyOk\(key\)\) return/g) ?? [];
    expect(exported.length).toBeGreaterThan(0);
    expect(guarded.length).toBe(exported.length);
    // A missing key turns tracking off; it never opens it.
    expect(text).toMatch(/if \(!want \|\| !given\) return false;/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/activity["']/.test(f.text)).map((f) => f.rel)).toEqual([ROUTE]);
  });

  it("writes only the tracking fields on Quote Versions, and posts only internal comments", () => {
    const text = code(all.find((f) => f.rel === TRACK)!.text);
    expect(text).not.toMatch(/createRecords?\(|updateRecords\(/);
    for (const m of text.matchAll(/updateRecord\(T\.(\w+)/g)) expect(m[1]).toBe("versions");
    const written = [...text.matchAll(/\[VERSION\.(\w+)\]:/g)].map((m) => m[1]);
    // The customer's time on the page (2026-11-28) is tracking too.
    const tracking = ["openedCount", "firstOpenedAt", "lastOpenedAt", "pdfDownloads", "activityLog", "firstOpenNotedAt", "summaryNotedAt", "customerViewTime", "customerMinutesViewed"];
    expect(written.every((w) => tracking.includes(w))).toBe(true);
    expect(text.match(/sendMessage\(\{ type: "(\w+)"/g)).toEqual(['sendMessage({ type: "InternalComment"']);
    expect(text).not.toMatch(/setFollowUpTags|sendToGhl/);
    // Informative only, tagging nobody (Albert, 2026-11-05: "No need on any of them"); the send's own note too.
    expect(text).toMatch(/type: "InternalComment", contactId: about\.contactId, message: words\(about\.info\), mentions: \[\] \}/);
    // The send's comment and matching contact note (Albert, 2026-11-05): tagging nobody, right after the email or text.
    const send = code(all.find((f) => f.rel === "lib/quotes/send.ts")!.text);
    expect(send).toMatch(/type: "InternalComment", contactId, message: staffNote, mentions: \[\] \}/);
    expect(send).toMatch(/addContactNote\(contactId, staffNote\)/);
    expect(send.indexOf("const staffNote = sentComment(")).toBeGreaterThan(send.indexOf("Nothing was sent, and the version is still a draft"));
    expect(send.indexOf("addContactNote(contactId, staffNote)")).toBeLessThan(send.indexOf("Airtable didn't record how it was sent"));
    // The one-off step adds only the contact note.
    expect(text.match(/addContactNote\(/g)?.length).toBe(1);
  });

  it("the customer deployment only reports: the relay reads no Airtable and runs only there", () => {
    const relay = code(all.find((f) => f.rel === RELAY)!.text);
    expect(relay).not.toMatch(/airtable|createRecord|updateRecord|make\/client|ghl\/client/);
    expect(relay).toMatch(/if \(!isCustomerDeployment\(\) \|\|/);
    // The staff app's address is read on the customer deployment by the relay and, since 2026-10-27, by the accept client;
    // since 2026-10-28 also by accept/settings, on the staff app only, for the Notion project's Quote Link.
    expect(all.filter((f) => /QUOTE_STAFF_URL/.test(code(f.text))).map((f) => f.rel).sort()).toEqual(["lib/accept/settings.ts", "lib/quotes/acceptClient.ts", RELAY, "lib/mcp/oauth.ts"].sort());
    // Since 2026-12-13 the route reads it too, for Vercel's daily summaries run (GET, behind CRON_SECRET).
    expect(all.filter((f) => /QUOTE_ACTIVITY_KEY/.test(code(f.text))).map((f) => f.rel).sort()).toEqual([ROUTE, RELAY, TRACK].sort());
    const importers = all.filter((f) => /from ["']@\/lib\/activity\/relay["']/.test(f.text)).map((f) => f.rel).sort();
    expect(importers).toEqual(["app/c/[token]/[file]/route.ts", "app/c/[token]/seen/route.ts", "app/c/[token]/time/route.ts"]);
  });

  it("staff opening a customer link from the Send card are never counted", () => {
    expect(all.find((f) => f.rel === "components/SendQuote.tsx")!.text).toContain("href={`${link}#staff`}");
    expect(all.find((f) => f.rel === "components/SeenBeacon.tsx")!.text).toMatch(/if \(window\.location\.hash === "#staff"\) return;/);
  });
});

describe("the PDF on the customer's page (2026-10-27: only when the sender offered it, never in the email)", () => {
  it("the page shows no button and the file answers 404 unless the copy offers it", () => {
    expect(all.find((f) => f.rel === "app/c/[token]/page.tsx")!.text).toMatch(/pdfHref=\{offersPdf\(copy\) \?/);
    // The stamped accepted PDF (2026-10-27) is the record of what was agreed: served whatever the tick, and only on an accepted link.
    expect(code(all.find((f) => f.rel === "app/c/[token]/[file]/route.ts")!.text)).toMatch(/if \(!accepted && \(!offersPdf\(found\.copy\) \|\|/);
  });

  it("the email never carries an attachment, except the acceptance email (Albert, 2026-10-27: \"attach for acceptance only\")", () => {
    const plan = code(all.find((f) => f.rel === "lib/send/plan.ts")!.text);
    const fns = plan.split(/\nexport function /).slice(1);
    const attaching = fns.filter((f) => /attachments\s*[:}]|\{ attachments \}/.test(f)).map((f) => f.match(/^\w+/)![0]);
    // And the invoice or receipt email (Albert, 2026-10-30: attach the PDF).
    // And the final payment request (Albert, 2026-11-27: the invoice attached to the request), only when it carries one.
    // And company files (Albert, 2026-12-07: "PDFs"): the acceptance email and their own email, which is also how the
    // Send card sends them, after the quote's and apart from it ("easy for clients to forward").
    expect(attaching.sort()).toEqual(["acceptedEmailMessage", "billingEmailMessage", "companyFilesEmailMessage", "paymentRequestEmailMessage"]);
  });
});

describe("Staff playbook and roles (2026-12-12, staff Duet: read-only Notion, append-only ledger)", () => {
  const READER = "lib/notion/staffPlaybook.ts";
  const LEDGER = "lib/ledger/client.ts";
  it("one file reads the staff token, and it only reads: a query of Staff Roles and a role page's blocks", () => {
    expect(all.filter((f) => code(f.text).includes("QUOTE_NOTION_STAFF_TOKEN")).map((f) => f.rel)).toEqual([READER]);
    const text = code(all.find((f) => f.rel === READER)!.text);
    expect(text.match(/\bfetch\(/g)?.length).toBe(1);
    expect([...text.matchAll(/notionGet\(`([^`]+)`/g)].map((m) => m[1].split("?")[0])).toEqual(["/data_sources/${rolesSource()}/query", "/blocks/${id}/children", "/pages/${teamId}"]);
    expect(text).not.toMatch(/PATCH|DELETE/);
    expect(all.filter((f) => /from ["']@\/lib\/notion\/staffPlaybook["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/mcp/tools.ts"]);
  });

  it("the backup copy (2026-12-23): one file keeps it, in App Settings rows with staffBackup. keys only, the one write a Claude read may make", () => {
    const client = code(all.find((f) => f.rel === CLIENT)!.text);
    expect(client).toMatch(/if \(acting\(\)\?\.scope === "read" && !\(backup && table === T\.settings\)\) throw/);
    // Only saveStaffBackup() passes backup, and it checks the key first and writes App Settings alone.
    expect(client.match(/, false, true\)/g)?.length).toBe(2);
    expect(client).toMatch(/export async function saveStaffBackup\([^)]*\)[^{]*\{\s*if \(!BACKUP_KEY\.test\(key\)\) throw/);
    const save = client.slice(client.indexOf("export async function saveStaffBackup("), client.indexOf("export async function updateRecord("));
    expect(save.match(/write\("(POST|PATCH)", T\.settings,/g)?.length).toBe(2);
    expect(save).not.toMatch(/SETTING\.(log|updatedBy)/);
    expect(all.filter((f) => f.rel !== CLIENT && /\bsaveStaffBackup\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/staff/backupStore.ts"]);
    expect(all.filter((f) => /from ["']@\/lib\/staff\/backupStore["']/.test(f.text)).map((f) => f.rel)).toEqual([READER]);
    expect(all.find((f) => f.rel === "lib/staff/backupStore.ts")!.text).toMatch(/^import "server-only";/m);
  });

  it("one file writes the ledger, one append_event request, never an email", () => {
    expect(all.filter((f) => /QUOTE_LEDGER_(URL|ANON|JWT)/.test(code(f.text))).map((f) => f.rel)).toEqual([LEDGER]);
    const text = code(all.find((f) => f.rel === LEDGER)!.text);
    expect(text.match(/\bfetch\(/g)?.length).toBe(1);
    expect(text).toMatch(/\/rest\/v1\/rpc\/append_event`/);
    expect(all.filter((f) => /from ["']@\/lib\/ledger\/client["']/.test(f.text) && !/^import type/m.test(f.text.match(/^.*@\/lib\/ledger\/client.*$/m)![0])).map((f) => f.rel).sort()).toEqual(["lib/mcp/tools.ts", "lib/projectWeek/run.ts", "lib/qaDispatch/run.ts"]);
    // The scheduled-send guards (2026-12-13) only claim; the runs use nothing else from the ledger.
    for (const rel of ["lib/projectWeek/run.ts", "lib/qaDispatch/run.ts"]) expect(all.find((f) => f.rel === rel)!.text).toMatch(/^import \{ claimScheduledText \} from "@\/lib\/ledger\/client";$/m);
  });

  it("the scheduled-send guards (2026-12-13) claim each live scheduled text before it goes, and a duplicate skips it", () => {
    const qa = code(all.find((f) => f.rel === "lib/qaDispatch/run.ts")!.text);
    const qaGuard = qa.indexOf('if (scope.kind === "weekly" && sendsLive() && messages.length) {');
    expect(qaGuard).toBeGreaterThan(0);
    expect(qaGuard).toBeLessThan(qa.indexOf("for (const m of messages)"));
    expect(qa.slice(qaGuard, qa.indexOf("for (const m of messages)"))).toMatch(/claimScheduledText\(\{ send: "qa_sunday", memberId: c\.id, date: today \}, now\);\s*if \(claim === "duplicate"\) \{\n[^\n]*\n\s*continue;\s*\}/);
    const pw = code(all.find((f) => f.rel === "lib/projectWeek/run.ts")!.text);
    const pwGuard = pw.indexOf('if (sendsLive() && (scope.kind === "weekly" || scope.kind === "headsup")) {');
    expect(pwGuard).toBeGreaterThan(0);
    expect(pwGuard).toBeLessThan(pw.indexOf("for (const m of messages)"));
    expect(pw.slice(pwGuard, pw.indexOf("for (const m of messages)"))).toMatch(/claimScheduledText\(\{ send: scope\.kind === "weekly" \? "pw_friday" : "pw_headsup", memberId: member\.id, date: today \}, now\);\s*if \(claim === "duplicate"\) \{\n[^\n]*\n\s*continue;\s*\}/);
    // Button presses (Send all, Send my week, Notify Contractor) are never guarded.
    expect(pw.match(/claimScheduledText\(/g)?.length).toBe(1);
    expect(qa.match(/claimScheduledText\(/g)?.length).toBe(1);
  });
});

describe("Notion payments (2026-10-30: read-only, for invoices and receipts)", () => {
  const READER = "lib/notion/payments.ts";
  it("one file reads the payments token, and it only queries the Master Payments Log", () => {
    expect(all.filter((f) => code(f.text).includes("QUOTE_NOTION_PAYMENTS_TOKEN")).map((f) => f.rel)).toEqual([READER]);
    expect(all.filter((f) => code(f.text).includes("api.notion.com")).map((f) => f.rel).sort()).toEqual(["lib/bug/notion.ts", READER, "lib/notion/payoutApi.ts", "lib/notion/staffPlaybook.ts"].sort());
    const text = code(all.find((f) => f.rel === READER)!.text);
    expect(text.match(/\bfetch\(/g)?.length).toBe(1);
    expect(text).toMatch(/fetch\(`\$\{API\}\/data_sources\/\$\{PAYMENTS_LOG\}\/query`/);
    expect(text).not.toMatch(/\/pages|PATCH|DELETE/);
  });

  it("is reached only from the invoice and receipt writer, the sender (a change's paid-so-far, 2026-10-31) and the Won and Complete views (2026-11-27)", () => {
    expect(all.filter((f) => /from ["']@\/lib\/notion\/payments["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/quotes/billing.ts", "lib/quotes/deleteQuote.ts", "lib/quotes/paymentRequest.ts", "lib/quotes/projects.ts", "lib/quotes/send.ts"]);
  });

  // TABLE[d.kind]: voiding the other kind's document when the contract's HST changed (2026-10-31), still Invoices / Receipts.
  it("the billing writer writes Invoices, Receipts and the version's history only", () => {
    const text = code(all.find((f) => f.rel === "lib/quotes/billing.ts")!.text);
    for (const m of text.matchAll(/\b(?:createRecord|updateRecord)\(([^,]+)/g)) expect(["TABLE[c.kind]", "TABLE[r.snap.kind]", "TABLE[d.kind]", "T.versions"]).toContain(m[1].trim());
    for (const m of text.matchAll(/updateRecord\(T\.versions[^)]*authorFields/g)) expect(m[0]).toContain("authorFields");
    expect(text).not.toMatch(/createRecords|updateRecords\(/);
  });
});

describe("Payment requests (2026-11-27)", () => {
  const text = () => code(all.find((f) => f.rel === "lib/quotes/paymentRequest.ts")!.text);
  it("writes only Quotes → Payment Requests and the version's history, and sends only through Make's message route", () => {
    const writes = [...text().matchAll(/updateRecord\((T\.\w+), [^,]+, (\{ \[(\w+\.\w+)\]|authorFields)/g)].map((m) => `${m[1]} ${m[3] ?? "authorFields"}`);
    expect([...new Set(writes)].sort()).toEqual(["T.quotes QUOTE.paymentRequests", "T.versions authorFields"]);
    expect(text()).not.toMatch(/createRecords?\(|updateRecords\(/);
    expect(text()).not.toMatch(/sendToGhl|setOpportunityStatus|addContactNote|sendDispatchMessage|sendAlert/);
    expect(all.filter((f) => /\bQUOTE\.paymentRequests\b/.test(code(f.text)) && /updateRecord\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/paymentRequest.ts"]);
  });
  it("checks the quoter, works the amount out on the server, and goes to the customer only with the Settings switch on", () => {
    expect(text()).toMatch(/const actor = await requireQuoterPerson\(\);/);
    // Since 2026-12-01 the final follows the project's work orders, read on the server too.
    expect(text()).toMatch(/const amount = requestAmount\(kind, plan, workOrders\);/);
    expect(text()).toMatch(/const facts = await projectFacts\(link\.notionProjectUrl\)/);
    expect(text()).toMatch(/const live = \(await settings\(\)\)\.paymentRequestsLive;/);
    expect(text()).toMatch(/if \(live\) \{[\s\S]{0,160}contactId: link\.ghlContactId/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/paymentRequest["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/actions/paymentRequest.ts", "app/api/followups/payments/route.ts", "lib/mcp/guarded.ts"]);
  });
  it("the automatic reminder (2026-11-27) is key-gated, goes only as the office, and to customers only with the switch on", () => {
    const route = code(all.find((f) => f.rel === "app/api/followups/payments/route.ts")!.text);
    expect(route).toMatch(/if \(!followUpKeyOk\(key\)\) return NextResponse\.json/);
    expect(route).toMatch(/export async function GET\(req: Request\) \{\s*if \(!cronOk\(req\.headers\.get\("authorization"\)\)\) return [^\n]*\n\s*return run\(process\.env\.QUOTE_FOLLOWUP_KEY \?\? null\);/);
    const run = text().slice(text().indexOf("export async function runPaymentReminders"));
    expect(run).toMatch(/^export async function runPaymentReminders\(key: string \| null\)[^{]*\{\s*if \(!followUpKeyOk\(key\)\) return/);
    expect(run).toMatch(/if \(!st\.autoPaymentReminders\) return/);
    expect(run).toMatch(/const live = st\.paymentRequestsLive;/);
    expect(run).toMatch(/sender: \{ email: office, name: null \}, asOffice: true/);
    expect(run).toMatch(/const to = live \? [\s\S]{0,200}: testTo;/);
    expect(run).not.toMatch(/billingForRequest/);
  });
});

describe("+C/O, the quick change order (2026-11-27)", () => {
  it("writes nothing itself: a change goes through Make a change and the editor's save, and stays a Draft to send", () => {
    const text = code(all.find((f) => f.rel === "lib/quotes/quickChange.ts")!.text);
    expect(text).not.toMatch(/createRecords?\(|updateRecords?\(|sendMessage|sendQuote|markQuoteSent/);
    expect(text).toMatch(/const made = await makeChange\(contractId\);/);
    expect(text).toMatch(/const saved = await saveVersion\(change\.id, edited, fingerprint\(original\)\);/);
    expect(text).toMatch(/if \(change\.status !== "Draft"\) return/);
    // Only Work takes a card line; a typed credit is a typed line at a negative price, never a card line a minimum charge
    // could turn positive (2026-12-02: three kinds).
    expect(text).toMatch(/const entry = l\.kind === "work" && l\.entryKey \?/);
    // A discount moves the customer's price: never through the editor's addDiscount(), which an accepted price would hold.
    expect(text).not.toMatch(/addDiscount\(/);
    expect(text).toMatch(/discountLine\(discountWords\(reason\), l\.rate\)/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/quickChange["']/.test(f.text) && !/^import type /m.test(f.text.split("\n").find((x) => x.includes("lib/quotes/quickChange")) ?? "")).map((f) => f.rel)).toEqual(["app/actions/quickChange.ts"]);
  });
});

describe("Follow up (2026-11-07)", () => {
  const text = () => code(all.find((f) => f.rel === "lib/quotes/followup.ts")!.text);
  it("writes only the quote's Follow Up, and the sent version's History line and Lost status", () => {
    const writes = [...text().matchAll(/updateRecord\((T\.\w+), [^,]+, \{ \[(\w+\.\w+)\]/g)].map((m) => `${m[1]} ${m[2]}`);
    expect([...new Set(writes)].sort()).toEqual(["T.quotes QUOTE.followUp", "T.versions VERSION.editLog"]);
    expect(text()).not.toMatch(/createRecords?\(|updateRecords\(/);
  });
  it("adds a price given outside the app in one file: one option and one line, on a Draft, from the recheck only (2026-11-13)", () => {
    const out = code(all.find((f) => f.rel === "lib/quotes/outside.ts")!.text);
    expect([...out.matchAll(/createRecord\((T\.\w+)/g)].map((m) => m[1])).toEqual(["T.options", "T.lines"]);
    expect(out).not.toMatch(/updateRecords?\(|createRecords\(/);
    expect(out).toMatch(/!== "Draft"\) return null/);
    expect(all.filter((f) => /addOutsideOption\(/.test(code(f.text))).map((f) => f.rel).sort()).toEqual(["lib/quotes/followup.ts", "lib/quotes/outside.ts"]);
    expect(code(text())).not.toMatch(/deliver\([^)]*\)[\s\S]{0,40}runRecheck/);
  });
  it("reaches GHL only through Make's link, status, untag and message routes, and comments tag nobody", () => {
    expect(text()).toMatch(/mentions: \[\]/);
    expect(text()).not.toMatch(/mentions: \[[^\]]/);
  });
});

describe("Installer Project Week (2026-11-24: Project Costs lines and each installer's own page)", () => {
  const API_FILE = "lib/notion/payoutApi.ts";
  const ROUTE_FILE = "app/api/project-week/route.ts";

  it("one file reads the token, makes the one request and refuses anything it isn't for", () => {
    expect(all.filter((f) => code(f.text).includes("QUOTE_NOTION_PAYOUT_TOKEN")).map((f) => f.rel)).toEqual([API_FILE]);
    const text = code(all.find((f) => f.rel === API_FILE)!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect(text.match(/\bfetch\(`\$\{API\}/g)?.length).toBe(1);
    expect(text).toMatch(/if \(!t \|\| isCustomerDeployment\(\)\) throw/);
    expect(text).toMatch(/if \(!allowed\(method, path\)\) throw/);
    // Never a database or data source changed, never a page moved.
    expect(text).not.toMatch(/\/databases|\/move/);
  });

  it("is reached only from the Project Costs writer and the Project Week run", () => {
    expect(all.filter((f) => /from ["'](@\/lib\/notion\/|\.\/)payoutApi["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/notion/financialsRead.ts", "lib/notion/projectCosts.ts", "lib/notion/projectCostsRead.ts", "lib/notion/projectCreate.ts", "lib/notion/projectFill.ts", "lib/notion/projectStatus.ts", "lib/notion/team.ts", "lib/projectWeek/links.ts", "lib/projectWeek/log.ts", "lib/projectWeek/pendingSync.ts", "lib/projectWeek/run.ts", "lib/qaDispatch/log.ts", "lib/qaDispatch/run.ts"].sort());
    // Payout cards; since 2026-12-02 materials bought outside and +Cost (the import of a type alone doesn't count).
    expect(all.filter((f) => /^import (?!type )[^;]*from ["']@\/lib\/notion\/projectCosts["']/m.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/quotes/externalCosts.ts", "lib/quotes/payouts.ts", "lib/quotes/projectCost.ts"]);
    expect(all.filter((f) => /from ["']@\/lib\/projectWeek\/run["']/.test(f.text)).map((f) => f.rel).sort()).toEqual([ROUTE_FILE, "lib/quotes/payouts.ts"]);
  });

  it("Project Financials (2026-12-07) is only queried, for profit and margin, never commission", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/financialsRead.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect(text).not.toMatch(/notionPayout|appendBlocks|uploadJpeg|childrenOf|"PATCH"|"DELETE"|"POST"/);
    expect([...text.matchAll(/queryAll\(([^,]+)/g)].map((m) => m[1])).toEqual(["DS.projectFinancials"]);
    // Vault 05_decisions/2026-12-07-quote-final-numbers-no-commission: no commission field is named, so none is read.
    expect(text).not.toMatch(/[Cc]ommission|Override/);
    expect(all.filter((f) => f.rel !== "lib/notion/payoutApi.ts" && /DS\.projectFinancials/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/notion/financialsRead.ts"]);
    expect(all.filter((f) => /from ["']@\/lib\/notion\/financialsRead["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/changesLoad.ts"]);
  });

  it("the Won and Complete views and payment requests (2026-11-27) only read: Titan Projects, Titan Team and one project page", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/projectStatus.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect(text).not.toMatch(/appendBlocks|uploadJpeg|childrenOf|"PATCH"|"DELETE"|"POST"/);
    expect([...text.matchAll(/queryAll\(([^,]+)/g)].map((m) => m[1]).sort()).toEqual(["DS.titanProjects", "DS.titanTeam"]);
    expect([...text.matchAll(/notionPayout\("(\w+)", `([^`]+)`/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(["GET /pages/${id}"]);
    expect(all.filter((f) => /from ["']@\/lib\/notion\/projectStatus["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/quotes/paymentRequest.ts", "lib/quotes/projects.ts", "lib/quotes/refresh.ts"]);
    const loader = code(all.find((f) => f.rel === "lib/quotes/projects.ts")!.text);
    expect(loader).toMatch(/await requireQuoter\(\);/);
    expect(loader).not.toMatch(/createRecords?\(|updateRecords?\(|notionPayout|\bfetch\(/);
  });

  it("Titan Team (2026-11-28): one query, and one write that only creates a row there, for a contractor named on a quote", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/team.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect([...text.matchAll(/queryAll\(([^,]+)/g)].map((m) => m[1])).toEqual(["DS.titanTeam"]);
    expect([...text.matchAll(/notionPayout\("(\w+)", "([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(["POST /pages"]);
    expect(text).toMatch(/parent: \{ type: "data_source_id", data_source_id: DS\.titanTeam \}/);
    expect(text).not.toMatch(/appendBlocks|uploadJpeg|childrenOf|"PATCH"|"DELETE"/);
    const reaches = (f: { rel: string; text: string }) => /from ["']@\/lib\/notion\/team["']/.test(f.text) || (f.rel.startsWith("lib/notion/") && /from ["']\.\/team["']/.test(f.text));
    expect(all.filter(reaches).map((f) => f.rel).sort()).toEqual(["lib/notion/projectCosts.ts", "lib/notion/projectFill.ts", "lib/quotes/newContractor.ts", "lib/quotes/payouts.ts"]);
    // The payout card never makes anyone (Albert, 2026-11-28: "Without the create on the payout card").
    expect(code(all.find((f) => f.rel === "lib/quotes/payouts.ts")!.text)).not.toMatch(/ensurePayee/);
  });

  it("Crew Schedule (2026-12-02) is only ever queried, by the Project Week run", () => {
    const uses = all.filter((f) => /DS\.crewSchedule/.test(code(f.text)));
    expect(uses.map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
    const run = code(uses[0].text);
    expect(run.match(/DS\.crewSchedule/g)?.length).toBe(1);
    expect(run).toMatch(/queryAll\(DS\.crewSchedule,/);
  });

  it("outside materials and +Cost (2026-12-02): their own marks, never an installer's payout, never Cost from the quote", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/projectCosts.ts")!.text);
    const tail = text.slice(text.indexOf("export async function syncExternalLines"));
    expect(tail.length).toBeGreaterThan(100);
    // Never Assigned To or Calculated (1/3): no installer's payout or Project Week page counts them.
    expect(tail).not.toMatch(/COST\.assignedTo|COST\.calculated/);
    // The quote moves Quoted Cost only: the receipt's Cost is a person's, never overwritten.
    const ext = tail.slice(0, tail.indexOf("export async function addProjectCost"));
    expect(ext).not.toMatch(/\[COST\.cost\]/);
    expect(ext).toMatch(/rich_text: \{ contains: `\$\{EXTERNAL_MARK\}\$\{x\.quoteRecordId\}\/` \}/);
    expect(text).not.toMatch(/"DELETE"/);
    // The reader only reads: one query of Project Costs.
    const read = code(all.find((f) => f.rel === "lib/notion/projectCostsRead.ts")!.text);
    expect(read).not.toMatch(/notionPayout|appendBlocks|"PATCH"|"POST"|"DELETE"/);
    expect([...read.matchAll(/queryAll\(([^,]+)/g)].map((m) => m[1])).toEqual(["DS.projectCosts"]);
    expect(all.filter((f) => /from ["']@\/lib\/notion\/projectCostsRead["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/changesLoad.ts"]);
    const add = code(all.find((f) => f.rel === "lib/quotes/projectCost.ts")!.text);
    // Every quoter since 2026-12-06 (vault 05_decisions/2026-12-06-quote-cost-open-to-all-quoters): the quoter check stays, and the name goes with it.
    expect(add).toMatch(/export async function addCost\([^)]*\)[^{]*\{\s*const person = await requireQuoterPerson\(\);/);
    expect(add).toMatch(/by: person\.name \?\? person\.email/);
    // Fix and Remove (2026-12-07, vault 05_decisions/2026-12-07-quote-cost-fix-and-remove): only the app's own +Cost lines
    // for this quote, on this project, never paid out, only for whoever added it or an admin, and never a delete.
    const change = text.slice(text.indexOf("export async function changeAddedCost"));
    expect(change).toMatch(/notes\.startsWith\(`\$\{COST_MARK\}\$\{x\.quoteRecordId\}\/`\)/);
    expect(change).toMatch(/if \(paidOf\(p\)\) return \{ ok: false/);
    expect(change).toMatch(/if \(!x\.may\(who\)\) return \{ ok: false/);
    expect(change).not.toMatch(/COST\.assignedTo|COST\.calculated|"DELETE"/);
    expect(add).toMatch(/export async function changeCost\([^)]*\)[^{]*\{\s*const person = await requireQuoterPerson\(\);/);
    expect(add).toMatch(/may: \(addedBy\) => mayChangeCost\(person, addedBy, admins\)/);
  });

  it("writes only lines it made: found by the card's mark, refused once paid", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/projectCosts.ts")!.text);
    expect(text).toMatch(/rich_text: \{ contains: mark \}/);
    expect(text).toMatch(/if \(paidOut \|\| paidRef\) return \{ ok: false/);
    expect(text).not.toMatch(/"DELETE"/);
  });

  it("deletes blocks only on an installer's page under the boards page, and texts only on a Send press", () => {
    const run = code(all.find((f) => f.rel === "lib/projectWeek/run.ts")!.text);
    expect(run.match(/"DELETE"/g)?.length).toBe(1);
    expect(run).toMatch(/if \(under === parent && !found\.archived && !found\.in_trash\) page = found;/);
    // Nothing is texted until the page is published (2026-11-24: boards sit under Contractor Boards, published one by one).
    expect(run).toMatch(/if \(!page\.publicUrl\) \{/);
    // Texts go on a Send press, and since 2026-11-25 on the Friday 3 pm send and the 3-day heads-up, which check the
    // Toronto clock themselves; the nightly rebuild and a card going final never text.
    expect(run).toMatch(/const send = scope\.kind === "all" \|\| scope\.kind === "one" \|\| scope\.kind === "weekly" \|\| scope\.kind === "headsup";/);
    expect(run).toMatch(/if \(scope\.kind === "weekly" && !\(clock\.weekday === 5 && clock\.hour === 15\)\) return/);
    expect(run).toMatch(/if \(scope\.kind === "headsup" && \(clock\.hour < 8 \|\| clock\.hour >= 19\)\) return/);
    // Until Albert flips it, every text goes to the test phone.
    expect(run).toMatch(/const sendsLive = \(\) => process\.env\.QUOTE_PROJECT_WEEK_SEND\?\.trim\(\) === "live";/);
  });

  it("the route checks its key first, and 404s on the customer deployment", () => {
    const route = code(all.find((f) => f.rel === ROUTE_FILE)!.text);
    expect(route).toMatch(/export async function POST\(request: NextRequest\) \{\s*if \(isCustomerDeployment\(\)\) return[^\n]*\n\s*if \(!keyOk\(request\)\) return/);
    expect(route).toMatch(/export async function GET\(request: NextRequest\) \{\s*if \(isCustomerDeployment\(\)\) return[^\n]*\n\s*if \(!cronOk\(request\.headers\.get\("authorization"\)\)\) return/);
    expect(route).toMatch(/if \(!key\) return false;/);
  });

  it("Vercel's cron (2026-12-13) runs only the rebuild, the Friday send and the heads-up on GET; the buttons stay POST with the key", () => {
    const route = code(all.find((f) => f.rel === ROUTE_FILE)!.text);
    const get = route.slice(route.indexOf("export async function GET"));
    expect(get).toMatch(/if \(what === null\) \{\s*const result = await runProjectWeek\(\{ kind: "rebuild" \}\);/);
    expect(get).toMatch(/if \(what !== "weekly" && what !== "headsup"\) return [^\n]*status: 400/);
    expect(get).not.toMatch(/"all"|"one"|keyOk/);
    expect(route).toMatch(/const CRON_SCOPES: Record<string, string> = \{ "5 19,20 \* \* 5": "weekly", "35 12-23 \* \* \*": "headsup" \};/);
  });

  it("the send log only sets Project Week Status and adds lines on a Titan Team row, and only after a Send (2026-11-25)", () => {
    const log = code(all.find((f) => f.rel === "lib/projectWeek/log.ts")!.text);
    expect(log.match(/notionPayout\(/g)?.length).toBe(3);
    expect(log).toMatch(/\[TEAM\.sendStatus\]: \{ status: \{ name: "Nothing to Send" \} \}/);
    // The snapshot column's rename (2026-11-28): one read of the same row, only to see which name the column has.
    expect(log.match(/notionPayout\("GET"/g)?.length).toBe(1);
    expect(log).toMatch(/const col = keepIt \? snapshotKey\(\(await notionPayout\("GET", `\/pages\/\$\{memberId\}`\)\)\.properties/);
    // Lines go into the Project Week column only; the columns are made once (appendBlocks on the page) when missing.
    expect(log.match(/appendBlocks\(/g)?.length).toBe(2);
    expect(log).toMatch(/appendBlocks\(memberId, dispatchLogBlocks\(\)\)/);
    expect(log).toMatch(/appendBlocks\(\s*column,/);
    expect(log).toMatch(/notionPayout\("PATCH", `\/pages\/\$\{memberId\}`, \{ properties: \{ \[TEAM\.sendStatus\]: \{ status: \{ name: status \} \}, \.\.\.sent, \.\.\.keep \} \}\)/);
    expect(log).toMatch(/const keepIt = status === "Sent Successfully" && list\.every\(\(e\) => !e\.test\) && snap;/);
    expect(log).toMatch(/const keep = keepIt \? \{ \[col\]: \{ rich_text: chunks\(snap\) \} \} : \{\};/);
    expect(log).toMatch(/const sent = status === "Sent Successfully" \? \{ \[TEAM\.sentDate\]: \{ date: \{ start: at\.toISOString\(\) \} \} \} : \{\};/);
    expect(log).not.toMatch(/"DELETE"|"POST"/);
    expect(all.filter((f) => /from ["']@\/lib\/projectWeek\/log["']/.test(f.text) || (f.rel.startsWith("lib/projectWeek/") && /from ["']\.\/log["']/.test(f.text))).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
    const run = code(all.find((f) => f.rel === "lib/projectWeek/run.ts")!.text);
    expect(run).toMatch(/if \(send && log\.length\) \{/);
  });

  it("Updates Available (2026-12-28) sets only Project Week Status and Project Week Details, from the run alone", () => {
    const sync = code(all.find((f) => f.rel === "lib/projectWeek/pendingSync.ts")!.text);
    expect(sync.match(/notionPayout\(/g)?.length).toBe(2);
    expect(sync.match(/\[TEAM\.\w+\]/g)).toEqual(["[TEAM.sendStatus]", "[TEAM.sendDetails]"]);
    expect(sync).not.toMatch(/"DELETE"|"POST"/);
    expect(all.filter((f) => /from ["'](@\/lib\/projectWeek\/|\.\/)pendingSync["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
  });

  it("no text goes before its page has settled (2026-12-28)", () => {
    const run = code(all.find((f) => f.rel === "lib/projectWeek/run.ts")!.text);
    expect(run.indexOf("await pageSettled(")).toBeGreaterThan(run.indexOf("await publish("));
    expect(run.indexOf("await pageSettled(")).toBeLessThan(run.indexOf("claimScheduledText({"));
    expect(run.indexOf("if (!settled) {")).toBeLessThan(run.indexOf("await sendDispatchMessage("));
  });

  it("on Titan Projects it fills only CompanyCam Link (when empty) and Quote Link (when not the app's page), 2026-11-25", () => {
    const links = code(all.find((f) => f.rel === "lib/projectWeek/links.ts")!.text);
    expect(links.match(/notionPayout\(/g)?.length).toBe(1);
    expect(links).toMatch(/notionPayout\("PATCH", `\/pages\/\$\{jobId\}`, \{ properties \}\)/);
    expect(links).toMatch(/if \(!job\.camUrl\?\.trim\(\) && facts\.camUrl\) out\[PROJECT\.camUrl\] = facts\.camUrl;/);
    expect(links).toMatch(/if \(facts\.quoteLink && !isApp && job\.quoteLink !== facts\.quoteLink\) out\[PROJECT\.quoteLink\] = facts\.quoteLink;/);
    expect(all.filter((f) => /from ["'](@\/lib\/projectWeek\/|\.\/)links["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
  });

  it("a won job's project (2026-12-06): one page read and one update of that page, from the quote only", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/projectFill.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect([...text.matchAll(/notionPayout\("(\w+)", `([^`]+)`/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(["GET /pages/${id}", "PATCH /pages/${id}"]);
    expect(text).not.toMatch(/queryAll|appendBlocks|uploadJpeg|childrenOf|ensurePayee|"POST"|"DELETE"/);
    // Only the fields the plan allows, each only when empty (a relation also on a change order's swap).
    expect(text).toMatch(/const \{ properties, notes \} = fillPlan\(now, facts, team, previous\);/);
    expect(all.filter((f) => /from ["']@\/lib\/notion\/projectFill["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/wonFill.ts"]);
    expect(all.filter((f) => /from ["'](@\/lib\/quotes\/|\.\/)wonFill["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/quotes/earlyProject.ts", "lib/quotes/refresh.ts", "lib/quotes/send.ts"]);
    const plan = code(all.find((f) => f.rel === "lib/projects/wonFill.ts")!.text);
    expect(new Set([...plan.matchAll(/properties\[(PROJECT\.\w+|r\.field)\]/g)].map((m) => m[1]))).toEqual(new Set(["r.field", "PROJECT.type", "PROJECT.street", "PROJECT.city", "PROJECT.quoteLink", "PROJECT.camUrl"]));
  });

  it("a project made before acceptance (2026-12-30): looked for first, one create in Titan Projects, and the mark, from a quoter's press or the quote's own refresh", () => {
    const text = code(all.find((f) => f.rel === "lib/notion/projectCreate.ts")!.text);
    expect([...text.matchAll(/queryAll\(([^,]+)/g)].map((m) => m[1])).toEqual(["DS.titanProjects"]);
    expect(text.indexOf("queryAll(")).toBeLessThan(text.indexOf('notionPayout("POST"'));
    expect(text.match(/notionPayout\("POST"/g)?.length).toBe(1);
    expect(text).toMatch(/notionPayout\("POST", "\/pages", \{ parent: \{ type: "data_source_id", data_source_id: DS\.titanProjects \}/);
    // Acceptance changes a page only while it still carries the early mark.
    expect(text).toMatch(/!== ACCEPTANCE\.waiting\) return;\s*await notionPayout\("PATCH"/);
    expect(text).not.toMatch(/appendBlocks|uploadJpeg|childrenOf|"DELETE"/);
    expect(all.filter((f) => /import \{[^}]*\b(findOrMakeProject|markProjectAccepted)\b/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/earlyProject.ts"]);
    // It never writes the PP number: a saved one means won everywhere.
    const early = code(all.find((f) => f.rel === "lib/quotes/earlyProject.ts")!.text);
    expect(early).not.toMatch(/QUOTE\.projectNumber|sendToGhl|sendMessage|VERSION\./);
    expect(early.match(/updateRecord\(/g)?.length).toBe(1);
  });

  it("the Make sender for it is the dispatch hook alone", () => {
    expect(all.filter((f) => code(f.text).includes("QUOTE_MAKE_DISPATCH_HOOK")).map((f) => f.rel)).toEqual(["lib/make/client.ts"]);
  });

  it("reads the accepted quote's scope from Airtable, and only reads (2026-11-25)", () => {
    const text = code(all.find((f) => f.rel === "lib/projectWeek/quoteScope.ts")!.text);
    expect(text).toMatch(/^import "server-only";/m);
    expect(text).not.toMatch(/createRecord|updateRecord|uploadAttachment|write\(/);
    expect(all.filter((f) => /from ["'](@\/lib\/projectWeek\/|\.\/)quoteScope["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
  });
});

describe("installer photo gallery (2026-11-25: no sign-in, customer deployment only, reads CompanyCam only)", () => {
  const LOAD = "lib/gallery/load.ts";
  const TOKEN = "lib/gallery/token.ts";

  it("answers only on the customer deployment and only for a signed token, before asking CompanyCam anything", () => {
    const load = code(all.find((f) => f.rel === LOAD)!.text);
    expect(load).toMatch(/export async function loadGallery\(token: string\)[^{]*\{\s*if \(!isCustomerDeployment\(\)\) return null;\s*const ref = galleryRef\(token\);\s*if \(!ref\) return null;/);
    expect((load.match(/export async function/g) ?? []).length).toBe(1);
  });

  it("reads only: one project and its photos, no Airtable, Notion, GHL, Make or sign-in, no image download", () => {
    const load = code(all.find((f) => f.rel === LOAD)!.text);
    expect([...load.matchAll(/from ["']([^"']+)["']/g)].map((m) => m[1]).sort()).toEqual(["./token", "@/lib/companycam/client", "@/lib/companycam/photos", "@/lib/mode"]);
    expect(all.find((f) => f.rel === LOAD)!.text).toMatch(/^import "server-only";/);
    expect(load).toMatch(/import \{ getProject, projectPhotos \} from "@\/lib\/companycam\/client";/);
    expect(load).not.toMatch(/imageBytes|fetch\(/);
  });

  it("the key is read in one file, the loader is reached only from the gallery page, and the page reaches nothing else", () => {
    // lib/files/token.ts (2026-12-07) signs company file links with the same key, under its own "file:" prefix.
    expect(all.filter((f) => code(f.text).includes("QUOTE_GALLERY_KEY")).map((f) => f.rel).sort()).toEqual(["lib/files/token.ts", TOKEN]);
    expect(all.filter((f) => /from ["']@\/lib\/gallery\/load["']/.test(f.text)).map((f) => f.rel)).toEqual(["app/g/[token]/page.tsx"]);
    // The staff app makes links (the Project Week run); only it imports the token file besides the loader.
    // (lib/files/ has its own token.ts since 2026-12-07; its "./token" imports are files', not the gallery's.)
    // lib/crew/load.ts (2026-12-10) checks crew links, signed by the same key under their own "crew:" prefix.
    expect(all.filter((f) => !f.rel.startsWith("lib/files/") && /from ["'](@\/lib\/gallery\/token|\.\/token)["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["lib/crew/load.ts", LOAD, "lib/projectWeek/run.ts"]);
    for (const f of all.filter((x) => x.rel.startsWith("app/g/"))) {
      const lib = [...f.text.matchAll(/from ["']@\/lib\/([^"']+)["']/g)].map((m) => m[1]);
      expect(lib.filter((l) => !["gallery/load", "companycam/photos"].includes(l))).toEqual([]);
    }
  });

  it("the proxy serves only a well-formed gallery link on the customer deployment", () => {
    const proxy = code(all.find((f) => f.rel === "proxy.ts")!.text);
    expect(proxy).toContain("const CUSTOMER_PAGES = /^\\/(c\\/[A-Za-z0-9]+(\\/[^/]+)?|g\\/\\d{1,15}(~\\d{1,15}(\\.\\d{1,15}){0,49})?-[0-9a-f]{32}|w\\/[0-9a-f]{32}-[0-9a-f]{32}-[0-9a-f]{32})$/;");
  });
});

describe("company files by email (2026-12-07: signed links on the customer deployment, attachments only)", () => {
  const SERVE = "lib/files/serve.ts";
  const ROUTE = "app/d/[token]/[file]/route.ts";
  const SENDER = "lib/quotes/companyFiles.ts";

  it("a file link answers only on the customer deployment and only for a signed ref, before reading Airtable", () => {
    const serve = code(all.find((f) => f.rel === SERVE)!.text);
    expect(all.find((f) => f.rel === SERVE)!.text).toMatch(/^import "server-only";/);
    expect(serve).toMatch(/export async function filePdfUrl\(token: string, format: DocFormat = "pdf"\)[^{]*\{\s*if \(!isCustomerDeployment\(\)\) return null;\s*const ref = fileRef\(token\);\s*if \(!ref\) return null;/);
    expect(serve).not.toMatch(/\b(createRecords?|updateRecords?|uploadAttachment|createReviewRecord|write)\(/);
    // A row ticked Hidden opens nothing, and only Airtable's file host is ever fetched.
    expect(serve).toMatch(/if \(f\[COMPANY_FILES\.hidden\] === true\) return null;/);
    expect(serve.match(/isAirtableFile\(/g)?.length).toBe(3);
    // An uploaded file (2026-12-17) opens only while that attachment is still on its quote.
    expect(serve).toMatch(/if \(ref\.table === "u"\) \{[\s\S]*?getRecord\(T\.quotes, ref\.id\)\)\.fields\[QUOTE\.customerAttachments\]/);
  });

  it("the route reaches only the file reader and the token's name rule", () => {
    const route = all.find((f) => f.rel === ROUTE)!.text;
    expect([...route.matchAll(/from ["']@\/lib\/([^"']+)["']/g)].map((m) => m[1]).sort()).toEqual(["files/serve", "files/token"]);
    expect(all.filter((f) => /from ["']@\/lib\/files\/serve["']/.test(f.text)).map((f) => f.rel)).toEqual([ROUTE]);
  });

  it("the proxy serves a file link only on the customer deployment, in one shape", () => {
    const proxy = code(all.find((f) => f.rel === "proxy.ts")!.text);
    expect(proxy).toContain("const CUSTOMER_FILES = /^\\/d\\/([ct]rec[A-Za-z0-9]{14}|urec[A-Za-z0-9]{14}att[A-Za-z0-9]{14})-[0-9a-f]{32}\\/[A-Za-z0-9-]{1,120}\\.(pdf|jpg|png)$/;");
  });

  it("the standalone email is signed in, sends only an email and a contact note, and writes only the Edit Log, a sent copy's PDF switch and the quote's uploads", () => {
    const text = code(all.find((f) => f.rel === SENDER)!.text);
    expect(all.find((f) => f.rel === SENDER)!.text).toMatch(/^import "server-only";/);
    for (const fn of text.match(/export async function \w+[^{]*\{\s*(const \w+ = )?await requireQuoterPerson\(\);/g) ?? []) expect(fn).toBeTruthy();
    expect((text.match(/export async function/g) ?? []).length).toBe((text.match(/export async function \w+[^{]*\{\s*(const \w+ = )?await requireQuoterPerson\(\);/g) ?? []).length);
    expect(text).toMatch(/import \{ addContactNote, makeConfigured, sendMessage \} from "@\/lib\/make\/client";/);
    // 2026-12-17: the sent copy's PDF switch (as Send again does) and Quotes → Customer Attachments, nothing else.
    expect([...new Set(text.match(/updateRecord\(T\.(\w+)/g))].sort()).toEqual(["updateRecord(T.quotes", "updateRecord(T.versions"]);
    expect([...text.matchAll(/updateRecord\(T\.quotes, [^,]+, \{ \[QUOTE\.(\w+)\]/g)].map((m) => m[1])).toEqual(["customerAttachments"]);
    expect([...text.matchAll(/uploadAttachment\(T\.(\w+), [^,]+, QUOTE\.(\w+)/g)].map((m) => `${m[1]}.${m[2]}`)).toEqual(["quotes.customerAttachments"]);
    expect(text).not.toMatch(/createRecords?\(|updateRecords\(/);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/companyFiles["']/.test(f.text)).map((f) => f.rel).sort()).toEqual(["app/api/attachment/route.ts", "app/q/[id]/actions.ts"]);
  });

  it("the signing key is read in one file for files, and a gallery signature can't open a file", () => {
    const token = code(all.find((f) => f.rel === "lib/files/token.ts")!.text);
    expect(token).toMatch(/update\(`file:\$\{ref\}`\)/);
    expect(all.filter((f) => /from ["']@\/lib\/files\/token["']/.test(f.text) || (f.rel.startsWith("lib/files/") && /from ["']\.\/token["']/.test(f.text))).map((f) => f.rel).sort()).toEqual([ROUTE, "lib/files/attach.ts", SERVE]);
  });
});

describe("staff time (2026-11-28: stored only, for Albert)", () => {
  const rel = "lib/quotes/staffTime.ts";
  const text = () => code(all.find((f) => f.rel === rel)!.text);

  it("is server-only, signed in, and writes only the two staff time fields on Quote Versions", () => {
    expect(all.find((f) => f.rel === rel)!.text).toMatch(/^import "server-only";/m);
    expect(text()).toMatch(/const person = await requireQuoterPerson\(\);/);
    expect(text()).not.toMatch(/createRecords?\(|updateRecords\(/);
    expect(text().match(/updateRecord\(T\.(\w+)/g)).toEqual(["updateRecord(T.versions"]);
    expect([...text().matchAll(/\[VERSION\.(\w+)\]:/g)].map((m) => m[1]).sort()).toEqual(["staffMinutesBeforeSend", "staffTime"]);
  });

  it("is reached only from the editor's server action, and read only by Albert's Time on quotes page (2026-12-01)", () => {
    expect(all.filter((f) => /@\/lib\/quotes\/staffTime/.test(f.text)).map((f) => f.rel)).toEqual(["app/q/[id]/edit/actions.ts"]);
    expect(all.filter((f) => /VERSION\.staff(Time|MinutesBeforeSend)/.test(code(f.text))).map((f) => f.rel).sort()).toEqual([rel, "lib/mcp/read.ts", "lib/quotes/timeOnQuotes.ts"].sort());
  });
});

describe("Time on quotes (Albert, 2026-12-01: \"just me\")", () => {
  const rel = "lib/quotes/timeOnQuotes.ts";
  const text = () => code(all.find((f) => f.rel === rel)!.text);

  it("is server-only, turns away anyone but Albert before reading anything, and writes nothing", () => {
    expect(all.find((f) => f.rel === rel)!.text).toMatch(/^import "server-only";/m);
    const t = text();
    const gate = t.indexOf("if (!isTimeViewer(person.email)) notFound();");
    expect(gate).toBeGreaterThan(t.indexOf("const person = await requireQuoterPerson();"));
    expect(t.indexOf("listRecords(")).toBeGreaterThan(gate);
    expect(t).not.toMatch(/createRecords?\(|updateRecords?\(|write\(|uploadAttachment\(/);
    expect(all.find((f) => f.rel === "lib/activity/timeReport.ts")!.text).toMatch(/TIME_VIEWERS: readonly string\[\] = \["albert@titanfloors\.ca"\];/);
  });

  it("is reached only from its page, and only the server-side top bar names the link", () => {
    expect(all.filter((f) => /@\/lib\/quotes\/timeOnQuotes/.test(f.text)).map((f) => f.rel)).toEqual(["app/toq/page.tsx"]);
    expect(all.filter((f) => /isTimeViewer\(/.test(code(f.text))).map((f) => f.rel).sort()).toEqual(["components/TopBar.tsx", "lib/mcp/read.ts", "lib/quotes/timeOnQuotes.ts"].sort());
    // Called TOQ on screen and at /toq (Albert, 2026-12-01: "so staff doesnt easily see I have the option"): the full name is
    // in comments only, never in words a screen shows.
    expect(all.filter((f) => /Time on quotes/i.test(code(f.text))).map((f) => f.rel)).toEqual([]);
    expect(code(all.find((f) => f.rel === "components/TopBar.tsx")!.text)).toMatch(/\{ href: "\/toq", label: "TOQ" \}/);
    expect(all.some((f) => f.rel.startsWith("app/time/"))).toBe(false);
    expect(all.find((f) => f.rel === "components/TopBar.tsx")!.text).not.toMatch(/^\s*"use client"/);
  });
});


describe("Delete quote, project and opportunity (Albert, 2026-12-01: Albert only, type Delete)", () => {
  const DEL = "lib/quotes/deleteQuote.ts";
  it("one file reads the delete hook and key, and one file asks Make to delete", () => {
    expect(all.filter((f) => /QUOTE_MAKE_DELETE_(HOOK|KEY)/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/make/client.ts"]);
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bdeleteElsewhere\(/.test(code(f.text))).map((f) => f.rel)).toEqual([DEL]);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/deleteQuote["']/.test(f.text)).map((f) => f.rel)).toEqual(["app/q/[id]/actions.ts"]);
  });
  it("checks Albert and the typed word on the server before anything", () => {
    const text = code(all.find((f) => f.rel === DEL)!.text);
    const body = text.slice(text.indexOf("export async function deleteQuote"));
    expect(body.indexOf("isDeleter(")).toBeGreaterThan(-1);
    expect(body.indexOf("confirmOk(")).toBeGreaterThan(body.indexOf("isDeleter("));
    expect(body.indexOf("confirmOk(")).toBeLessThan(body.indexOf("deleteElsewhere("));
    expect(text).toMatch(/export async function deletePreview[\s\S]*?isDeleter\(/);
  });
  it("only ticks Deleted (and writes Deleted Log) in Airtable, never deletes a record", () => {
    const text = code(all.find((f) => f.rel === DEL)!.text);
    const writes = text.match(/\b(createRecords?|updateRecords?)\([^)]*\)/g) ?? [];
    expect(writes.length).toBe(2);
    expect(text).toMatch(/updateRecords\(T\.versions, t\.versionIds\.map\(\(id\) => \(\{ id, fields: \{ \[VERSION\.deleted\]: true \} \}\)\)\)/);
    expect(text).toMatch(/updateRecord\(T\.quotes, t\.quote\.id, \{ \[QUOTE\.deleted\]: true, \[QUOTE\.deletedLog\]:/);
    expect(text).not.toMatch(/createRecord/);
  });
  it("the Airtable client hides deleted quotes and versions on every read", () => {
    const text = code(all.find((f) => f.rel === CLIENT)!.text);
    // The one way round it (2026-12-12): the Claude connector's reads, only when the person asked for deleted quotes.
    expect(text).toMatch(/const formula = opts\.includeDeleted \? opts\.filterByFormula : withoutDeleted\(table, opts\.filterByFormula\)/);
    expect(all.filter((f) => /includeDeleted: *(true|bool|includeDeleted)|, *includeDeleted\)/.test(code(f.text)) && f.rel !== CLIENT).map((f) => f.rel)).toEqual(["lib/mcp/read.ts"]);
    expect(text).toMatch(/if \(h && r\.fields\?\.\[h\] === true\) throw new AirtableError/);
  });
});


describe("A +C/O credit's Lightspeed return (2026-12-06): its own hook and key, one caller, parking only", () => {
  it("one file reads the return hook and key, one file asks Make, and only quickChange reaches it", () => {
    expect(all.filter((f) => /QUOTE_MAKE_LSRETURN_(HOOK|KEY)/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/make/client.ts"]);
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bparkCoReturn\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/coReturn.ts"]);
    expect(all.filter((f) => /from ["']@\/lib\/quotes\/coReturn["']|from ["']\.\/coReturn["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/quotes/quickChange.ts"]);
    expect(all.find((f) => f.rel === "lib/quotes/coReturn.ts")!.text).toMatch(/^import "server-only";/m);
  });
  it("sends only the PP digits, the product, the square feet and the words: never a price, customer or status", () => {
    const text = code(all.find((f) => f.rel === "lib/make/client.ts")!.text);
    const body = text.slice(text.indexOf("export async function parkCoReturn"), text.indexOf("export async function checkCoPack"));
    expect(body).toMatch(/JSON\.stringify\(\{ key, pp: req\.pp, product_id: req\.product_id, sf: String\(req\.sf\), what: req\.what \}\)/);
    expect(body).not.toMatch(/price|customer_id|status:/);
  });
  it("the pack check (2026-12-06) sends only the PP digits in check mode, from coReturn.ts alone", () => {
    const text = code(all.find((f) => f.rel === "lib/make/client.ts")!.text);
    const body = text.slice(text.indexOf("export async function checkCoPack"), text.indexOf("export const deleteConfigured"));
    expect(body).toMatch(/JSON\.stringify\(\{ key, pp, check: "1" \}\)/);
    expect(body).not.toMatch(/product_id|sf:|what:|dry/);
    expect(all.filter((f) => f.rel !== "lib/make/client.ts" && /\bcheckCoPack\(/.test(code(f.text))).map((f) => f.rel)).toEqual(["lib/quotes/coReturn.ts"]);
  });
  it("is off until the Settings switch says so", () => {
    const text = code(all.find((f) => f.rel === "lib/quotes/coReturn.ts")!.text);
    expect(text).toMatch(/!coReturnConfigured\(\) \|\| !\(await settings\(\)\)\.lsCoReturns/);
  });
});

describe("Special Instructions (2026-12-10)", () => {
  it("only the payouts writer writes Quotes → Installer Instructions, compare-and-swap, as a quoter", () => {
    const writers = all.filter((f) => /\bQUOTE\.installerInstructions\b/.test(code(f.text)) && /updateRecords?\(/.test(code(f.text))).map((f) => f.rel);
    expect(writers).toEqual(["lib/quotes/payouts.ts"]);
    const text = code(all.find((f) => f.rel === "lib/quotes/payouts.ts")!.text);
    expect(text).toMatch(/export async function saveInstructions\([^)]*\)[^{]*\{\s*const email = await requireQuoter\(\);/);
    expect(text).toMatch(/if \(current !== seen\) return \{ ok: false, message: INSTRUCTIONS_CHANGED, conflict: true \};/);
  });
  it("never reaches the customer: the copy, the customer pages and the customer loader don't read it", () => {
    for (const f of all.filter((f) => f.rel.startsWith("app/c/") || f.rel.startsWith("app/g/") || f.rel.startsWith("lib/send/") || f.rel === "lib/quotes/customer.ts"))
      expect([f.rel, /installerInstructions|installerNote|instructions\/model/.test(code(f.text))]).toEqual([f.rel, false]);
  });
  it("a line's installer note (2026-12-10) is read only by the loader, the editor's save and the contract's note reader", () => {
    const readers = all.filter((f) => /\bLINE\.installerNote\b/.test(code(f.text))).map((f) => f.rel).sort();
    expect(readers).toEqual(["lib/quotes/contract.ts", "lib/quotes/load.ts", "lib/quotes/savePlan.ts"]);
  });
});

describe("crew links (2026-12-10: one job for the crew, no pay, customer deployment only)", () => {
  const LOAD = "lib/crew/load.ts";
  const STORE = "lib/crew/store.ts";
  const TRANSLATE = "lib/crew/translate.ts";
  const MODEL = "lib/crew/model.ts";

  it("a crew page answers only on the customer deployment and only for a signed link, before reading Airtable", () => {
    const load = code(all.find((f) => f.rel === LOAD)!.text);
    expect(load).toMatch(/export async function loadCrewPage\(token: string\)[^{]*\{\s*if \(!isCustomerDeployment\(\)\) return null;\s*const ref = crewRef\(token\);\s*if \(!ref\) return null;/);
    expect((load.match(/export async function/g) ?? []).length).toBe(1);
    // One read of its own row's Page field, by the key the signature covers; never a write.
    expect(load).toMatch(/listRecords\(T\.crewPages, \{ fields: \[CREW_PAGE\.page\], filterByFormula: `\{\$\{CREW_PAGE\.key\}\}='\$\{key\}'` \}\)/);
    expect(load).not.toMatch(/createRecord|updateRecord|uploadAttachment|getRecord|listByIds/);
    expect([...load.matchAll(/from ["']([^"']+)["']/g)].map((m) => m[1]).sort()).toEqual(["./model", "@/lib/airtable/client", "@/lib/airtable/fields", "@/lib/gallery/token", "@/lib/mode"]);
  });

  it("the loader is reached only from the crew page, which reaches nothing else", () => {
    expect(all.filter((f) => /from ["']@\/lib\/crew\/load["']/.test(f.text) || (f.rel.startsWith("lib/crew/") && /from ["']\.\/load["']/.test(f.text))).map((f) => f.rel)).toEqual(["app/w/[token]/page.tsx"]);
    for (const f of all.filter((x) => x.rel.startsWith("app/w/"))) {
      const lib = [...f.text.matchAll(/from ["']@\/lib\/([^"']+)["']/g)].map((m) => m[1]);
      expect([f.rel, lib.filter((l) => !["crew/load", "crew/model"].includes(l))]).toEqual([f.rel, []]);
    }
  });

  it("Crew Pages is written only by the store, only that table, reached only from the Project Week run", () => {
    const store = code(all.find((f) => f.rel === STORE)!.text);
    for (const m of store.matchAll(/\b(?:createRecords?|updateRecords?)\((T\.\w+)/g)) expect(m[1]).toBe("T.crewPages");
    expect(store).not.toMatch(/uploadAttachment|DELETE/);
    expect(all.filter((f) => f.rel !== "lib/airtable/fields.ts" && /\bT\.crewPages\b/.test(code(f.text))).map((f) => f.rel).sort()).toEqual([LOAD, STORE]);
    expect(all.filter((f) => /from ["']@\/lib\/crew\/store["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
  });

  it("translation sends free text only, writes nothing, and is reached only from the run", () => {
    const tr = code(all.find((f) => f.rel === TRANSLATE)!.text);
    expect(tr).toMatch(/import \{ translateJson \} from "@\/lib\/anthropic\/client";/);
    expect(tr).not.toMatch(/airtable|notion|createRecord|updateRecord|fetch\(/i);
    expect(all.filter((f) => /from ["']@\/lib\/crew\/translate["']/.test(f.text)).map((f) => f.rel)).toEqual(["lib/projectWeek/run.ts"]);
    // Only translateJson leaves the client for it, and only translate.ts calls translateJson.
    expect(all.filter((f) => f.rel !== "lib/anthropic/client.ts" && /\btranslateJson\(/.test(code(f.text))).map((f) => f.rel)).toEqual([TRANSLATE]);
  });

  it("the crew page model has no place for pay", () => {
    const model = code(all.find((f) => f.rel === MODEL)!.text);
    const page = /export type CrewPage = \{([\s\S]*?)\n\};/.exec(model)![1];
    expect(page).not.toMatch(/pay|deal|card|ready|total|amount/i);
    const build = /export function crewPageOf[\s\S]*?\n\}/.exec(model)![0];
    expect(build).not.toMatch(/payout|deal|cardLineIds|ready/);
  });
});

describe("the QA dispatch in the app (Albert, 2026-12-11; vault 05_decisions/2026-12-11-qa-board-in-quote-app)", () => {
  const RUN = "lib/qaDispatch/run.ts";
  const LOG = "lib/qaDispatch/log.ts";
  const ROUTE = "app/api/qa-dispatch/route.ts";
  const text = (rel: string) => code(all.find((f) => f.rel === rel)!.text);

  it("is reached only from its route, and its log and address lookup only from the run", () => {
    expect(all.filter((f) => /from ["']@\/lib\/qaDispatch\/run["']/.test(f.text)).map((f) => f.rel)).toEqual([ROUTE]);
    expect(all.filter((f) => /from ["']@\/lib\/qaDispatch\/log["']/.test(f.text) || (f.rel.startsWith("lib/qaDispatch/") && /from ["']\.\/log["']/.test(f.text))).map((f) => f.rel)).toEqual([RUN]);
    expect(all.filter((f) => /from ["'](@\/lib\/qaDispatch\/|\.\/)geo["']/.test(f.text)).map((f) => f.rel)).toEqual([RUN]);
    for (const f of [RUN, LOG, "lib/qaDispatch/geo.ts"]) expect(all.find((x) => x.rel === f)!.text).toMatch(/^import "server-only";/m);
    // The model is pure: no requests.
    expect(text("lib/qaDispatch/model.ts")).not.toMatch(/\bfetch\(|notionPayout|server-only/);
  });

  it("the route checks the key first, and 404s on the customer deployment", () => {
    const route = text(ROUTE);
    expect(route).toMatch(/export async function POST\(request: NextRequest\) \{\s*if \(isCustomerDeployment\(\)\) return[^\n]*\n\s*if \(!keyOk\(request\)\) return/);
    expect(route).toMatch(/if \(!key\) return false;/);
    // Vercel's cron (2026-12-13): the Sunday send only, after CRON_SECRET; notify stays POST with the key.
    expect(route).toMatch(/export async function GET\(request: NextRequest\) \{\s*if \(isCustomerDeployment\(\)\) return[^\n]*\n\s*if \(!cronOk\(request\.headers\.get\("authorization"\)\)\) return/);
    const get = route.slice(route.indexOf("export async function GET"));
    expect(get).toMatch(/!== "weekly"\) return [^\n]*status: 400/);
    expect(get).toMatch(/await runQaDispatch\(\{ kind: "weekly" \}\)/);
    expect(get).not.toMatch(/notify|keyOk/);
    expect(route).toMatch(/const CRON_SCOPES: Record<string, string> = \{ "5 14,15 \* \* 0": "weekly" \};/);
  });

  it("looks addresses up only at Nominatim, and nothing else fetches", () => {
    const geo = text("lib/qaDispatch/geo.ts");
    expect(geo.match(/\bfetch\(/g)?.length).toBe(1);
    expect(geo).toMatch(/const URL_BASE = "https:\/\/nominatim\.openstreetmap\.org\/search";/);
    expect(text(RUN)).not.toMatch(/\bfetch\(/);
    expect(text(LOG)).not.toMatch(/\bfetch\(/);
  });

  it("deletes blocks only on a board under the boards page, creates pages only there, and texts only live or to the test phone", () => {
    const run = text(RUN);
    expect(run.match(/"DELETE"/g)?.length).toBe(1);
    expect(run).toMatch(/if \(under === parent && !found\.archived && !found\.in_trash\) page = found;/);
    expect(run.match(/notionPayout\("POST"/g)?.length).toBe(1);
    expect(run).toMatch(/parent: \{ type: "page_id", page_id: parent \}/);
    // On Titan Team the run itself sets only Work Orders Link, and only to a published address.
    expect(run.match(/notionPayout\("PATCH"/g)?.length).toBe(1);
    expect(run).toMatch(/if \(publicUrl && publicUrl !== c\.boardUrl\) await notionPayout\("PATCH", `\/pages\/\$\{c\.id\}`, \{ properties: \{ \[QA_TEAM\.boardUrl\]: \{ url: publicUrl \} \} \}\);/);
    expect(run).toMatch(/const sendsLive = \(\) => process\.env\.QUOTE_QA_DISPATCH_SEND\?\.trim\(\) === "live";/);
    expect(run).toMatch(/if \(!page\.publicUrl\) \{/);
    // The Sunday send: the Toronto clock, and nothing at all until QA texts are live (the routine still sends).
    expect(run).toMatch(/if \(scope\.kind === "weekly" && !\(clock\.weekday === 7 && clock\.hour === 10\)\) return/);
    expect(run).toMatch(/if \(scope\.kind === "weekly" && !sendsLive\(\)\) return/);
    // A press acts only on a QA Work Order still on Sending...., and is never left there.
    expect(run).toMatch(/if \(ds !== DS\.workOrders\) return/);
    expect(run).toMatch(/if \(pressed\.status !== SENDING\) return/);
    expect(run).toMatch(/if \(pressed && !finished\) \{/);
    // The customer's balance is never read.
    expect(run + text("lib/qaDispatch/model.ts")).not.toMatch(/Balance Owing|Payment Status/);
  });

  it("the log sets only the QA fields on Titan Team and only Status, Contractor Notified Date and Sent History on a work order", () => {
    const log = text(LOG);
    expect(log.match(/notionPayout\(/g)?.length).toBe(2);
    expect(log).toMatch(/notionPayout\("PATCH", `\/pages\/\$\{memberId\}`, \{ properties: \{ \[QA_TEAM\.status\]: \{ select: \{ name: status \} \}, \.\.\.sent, \.\.\.keep \} \}\)/);
    expect(log).toMatch(/notionPayout\("PATCH", `\/pages\/\$\{woId\}`, \{ properties: \{ \[QA_WO\.status\]: \{ status: \{ name: status \} \}, \.\.\.notified, \[QA_WO\.history\]: \{ rich_text: chunks\(all\) \} \} \}\)/);
    expect(log).toMatch(/const keepIt = status === "Sent Successfully" && list\.every\(\(e\) => !e\.test\) && snap;/);
    expect(log).toMatch(/return cols\[1\]\.id;/);
    expect(log).not.toMatch(/"DELETE"|"POST"|TEAM\.sendStatus|Done Manually/);
  });
});

describe("the scheduled sends run on Vercel's cron only (2026-12-13; vault 05_decisions/2026-12-13-quote-schedules-on-vercel-cron)", () => {
  const vercel = JSON.parse(readFileSync(path.resolve(__dirname, "../vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] };
  const workflow = (name: string) => readFileSync(path.resolve(__dirname, "../../.github/workflows", name), "utf8");

  it("vercel.json runs the QA Sunday send, the Friday send and the heads-up, twice across a time change, and the routes map the same schedules", () => {
    expect(vercel.crons).toEqual(
      expect.arrayContaining([
        { path: "/api/project-week", schedule: "15 8 * * *" },
        { path: "/api/project-week?scope=weekly", schedule: "5 19,20 * * 5" },
        { path: "/api/project-week?scope=headsup", schedule: "35 12-23 * * *" },
        { path: "/api/qa-dispatch?scope=weekly", schedule: "5 14,15 * * 0" },
      ]),
    );
    expect(vercel.crons.filter((c) => /^\/api\/(project-week|qa-dispatch)/.test(c.path))).toHaveLength(4);
  });

  it("vercel.json runs the recheck and the activity summaries too (2026-12-13; vault 05_decisions/2026-12-13-vercel-cron-app-jobs-first), each GET behind CRON_SECRET", () => {
    expect(vercel.crons).toEqual(
      expect.arrayContaining([
        { path: "/api/followups/recheck", schedule: "5 13,19 * * *" },
        { path: "/api/activity", schedule: "23 14 * * *" },
      ]),
    );
    const recheck = code(all.find((f) => f.rel === "app/api/followups/recheck/route.ts")!.text);
    expect(recheck).toMatch(/export async function GET\(req: Request\) \{\s*if \(!cronOk\(req\.headers\.get\("authorization"\)\)\) return [^\n]*\n\s*return run\(process\.env\.QUOTE_FOLLOWUP_KEY \?\? null\);/);
    const activity = code(all.find((f) => f.rel === "app/api/activity/route.ts")!.text);
    expect(activity).toMatch(/export async function GET\(req: Request\) \{\s*if \(!cronOk\(req\.headers\.get\("authorization"\)\)\) return [^\n]*\n\s*try \{\s*const r = await noteSummaries\(process\.env\.QUOTE_ACTIVITY_KEY \?\? null\);/);
  });

  it("the GitHub workflows have no schedule, so no contractor or installer is texted twice; each keeps its Run button", () => {
    for (const name of ["quote-qa-dispatch.yml", "quote-project-week.yml", "quote-recheck.yml", "quote-activity-summaries.yml"]) {
      const text = workflow(name).replace(/^\s*#.*$/gm, "");
      expect(text).not.toMatch(/^\s*schedule:/m);
      expect(text).not.toMatch(/cron:/);
      expect(text).toMatch(/^\s*workflow_dispatch:/m);
    }
  });
});
