import type { FileGroup } from "./sheets";

/**
 * Company files, live from OneDrive (Albert, 2026-11-23: "Yes and the WSIB as well. All from the onedrive"; vault
 * `05_decisions/2026-11-23-company-files-live-from-onedrive`). Make "Warranty and Insurance -> Company Files" (5062776)
 * saves each new save of each file in OneDrive `TITAN FILES/Warranty and Insurance` as a PDF on a row of the Company
 * Files table; this offers the newest row of each document. The Project Expectations come the same way, from Terms
 * Versions. Pure: rows in, menu entries out; `live.ts` reads them.
 *
 * A document is told by its file name, so a renewal saved under a new name ("WSIB… Feb 2027.pdf") replaces the old
 * one. A file that matches none is offered under its own name. A row with Hidden ticked, or with no PDF yet (Make
 * attaches it a moment after making the row), is never offered.
 */

export type DocRow = {
  id: string;
  fileName: string;
  modifiedAt: string;
  /** The file's address on Airtable: a PDF, or (Product Specs, 2026-12-07) a JPG or PNG picture. */
  pdfUrl: string | null;
  hidden: boolean;
  /** Its OneDrive folder (Company Files → Folder, 2026-12-07): blank for Warranty and Insurance, "Product Specs" for spec sheets. */
  folder?: string;
  /** What the attachment is, from Airtable's own type: "pdf", "jpg" or "png". Anything else is never offered. */
  format?: DocFormat;
};

/** What a live document is (2026-12-07): a PDF, or a picture saved as it is in the Product Specs folder. */
export type DocFormat = "pdf" | "jpg" | "png";

/** Airtable's attachment type as a format, or null for one the app won't serve. */
export function formatOf(type: unknown): DocFormat | null {
  if (type === "application/pdf") return "pdf";
  if (type === "image/jpeg") return "jpg";
  if (type === "image/png") return "png";
  return null;
}

/** What each format is served as: fixed here, never taken from upstream. */
export const CONTENT_TYPE: Record<DocFormat, string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" };

/** A served file name's format, from its extension, or null. */
export function formatOfName(name: string): DocFormat | null {
  const m = /\.(pdf|jpg|png)$/.exec(name);
  return m ? (m[1] as DocFormat) : null;
}

export type LiveDoc = {
  /** Its address, `/files/<kind>`: a known kind, or `doc-<file name>` for any other file. */
  kind: string;
  title: string;
  note: string;
  group: FileGroup;
  /** When it was last saved, "Nov 23" this year or "Mar 2025" before: what the menu shows in place of a version. */
  chip: string;
  downloadName: string;
  /** Airtable's address for the file: expires within hours, fetched only by our server. */
  pdfUrl: string;
  /** A PDF, or a picture (Product Specs, 2026-12-07). */
  format: DocFormat;
  /**
   * The row it came from (2026-12-07, for emailing it): `c` and a Company Files row id, or `t` and a Terms Versions row
   * id for the Project Expectations. A signed file link names this, never the document's address.
   */
  ref: string;
  /** When it was saved (ISO), for the WSIB warning. */
  savedAt: string;
};

/** A document as the pickers show it (2026-12-07): no address, nothing to sign. */
export type PickDoc = { kind: string; title: string; note: string; chip: string; stale: boolean; group?: FileGroup };

/** A WSIB clearance certificate lasts about 90 days, so one saved longer ago than this is flagged before it goes out. */
export const WSIB_FRESH_DAYS = 90;

/** The documents a picker offers: every live one, the WSIB certificate flagged when it is likely expired. */
export function pickable(docs: readonly LiveDoc[], now: number = Date.now()): PickDoc[] {
  return docs.map((d) => ({
    kind: d.kind,
    title: d.title,
    note: d.note,
    chip: d.chip,
    stale: d.kind === "wsib" && now - new Date(d.savedAt).getTime() > WSIB_FRESH_DAYS * 86_400_000,
    group: d.group,
  }));
}

/**
 * The kinds asked for, as the server will trust them: known shapes only, no repeats, at most 12. Since 2026-12-17 also
 * `up-att…`, a file uploaded to the quote by hand (`src/lib/files/uploads.ts`).
 */
export function readKinds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((k): k is string => typeof k === "string" && (/^[a-z0-9-]{1,80}$/.test(k) || /^up-att[A-Za-z0-9]{14}$/.test(k))))].slice(0, 12);
}

/**
 * Never offered at Accept (Albert, 2026-12-15: "Id actually not want the warranty to send out automatically. keep it
 * private until asked for"; vault `05_decisions/2026-12-15-warranty-off-accept-page`). The warranty goes to a customer
 * only when staff send it, from the ⋯ menu's popup or the Send card. Both the Accept page's list and the server that
 * attaches what the customer ticked go through `offeredAtAccept()`, so a hand-made request can't ask for it either.
 */
export const NOT_AT_ACCEPT: readonly string[] = ["warranty"];

/** The kinds a customer may have at Accept: anything asked for minus `NOT_AT_ACCEPT`. */
export function offeredAtAccept(kinds: readonly string[]): string[] {
  return kinds.filter((k) => !NOT_AT_ACCEPT.includes(k));
}

/**
 * The underpad spec sheet is offered at Accept (Albert, 2026-12-16: "The acceptance page should also show the underpad
 * if they want that sent to them as well"; vault `05_decisions/2026-12-16-underpad-spec-at-accept`). Told by its file
 * name, so a new save under another name ("Underpad Specs IIC74.jpg") is still offered. The other product specs (the
 * Floorway vinyl test reports) stay staff-sent.
 */
export const UNDERPAD = /underpad|underlay/i;

/** Whether the Accept page lists a live document: warranty, insurance & terms minus `NOT_AT_ACCEPT`, plus the underpad spec sheet. */
export function listedAtAccept(d: Pick<LiveDoc, "kind" | "title" | "group">): boolean {
  if (NOT_AT_ACCEPT.includes(d.kind)) return false;
  if (d.group === LIVE_GROUP) return true;
  return d.group === SPECS_GROUP && UNDERPAD.test(d.title);
}

/** The live documents for the kinds asked for, in menu order; a kind no longer offered is dropped. */
export function docsFor(docs: readonly LiveDoc[], kinds: readonly string[]): LiveDoc[] {
  return docs.filter((d) => kinds.includes(d.kind));
}

/** "WSIB Clearance Certificate, Titan Care and Commercial Insurance Policy". */
export function titlesList(titles: readonly string[]): string {
  return titles.length > 1 ? `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}` : (titles[0] ?? "");
}

export const LIVE_GROUP: FileGroup = "Warranty, insurance & terms";

/**
 * Product specs (Albert, 2026-12-07: "add this folder route... for the underpad specs; and the Floorway vinyl test
 * reports to be available in the company files sending as well"; vault `05_decisions/2026-12-07-quote-company-files-product-specs`).
 * Make 5091983 saves OneDrive `TITAN FILES/Product Specs` onto the same Company Files table with Folder = "Product Specs".
 * Each file is its own document under its own name: never matched against the warranty and insurance names, so a
 * spec sheet with "warranty" in its name never replaces Titan's warranty.
 */
export const SPECS_GROUP: FileGroup = "Product specs";
export const SPECS_FOLDER = "Product Specs";

const isSpecs = (r: Pick<DocRow, "folder">) => (r.folder ?? "").trim().toLowerCase() === SPECS_FOLDER.toLowerCase();

/**
 * The known documents, in menu order, each with the words its file name carries. The labour warranty is Titan Care
 * (Albert, 2026-12-19: "Lets change the \"Labor Warranty\" to Titan Care"; vault `05_decisions/2026-12-19-labor-warranty-renamed-titan-care`):
 * its OneDrive file is `Titan_Flooring_Titan_Care.docx` from v1.3, and older saves named "...Labor_Warranty..." still count.
 */
const KNOWN: { kind: string; match: RegExp; title: string; note: string }[] = [
  { kind: "warranty", match: /warrant|titan.?care/i, title: "Titan Care", note: "Our 12-month workmanship warranty" },
  { kind: "insurance", match: /commercial/i, title: "Commercial Insurance Policy", note: "Co-operators: liability, property and stock" },
  { kind: "auto", match: /\bauto\b/i, title: "Auto Insurance Policy", note: "Our vehicles' policy" },
  { kind: "wsib", match: /wsib/i, title: "WSIB Clearance Certificate", note: "Proof we're in good standing with WSIB" },
];

export const EXPECTATIONS = { kind: "expectations", title: "Project Expectations", note: "The terms a customer accepts" };

const ORDER = [EXPECTATIONS.kind, ...KNOWN.map((k) => k.kind)];

/** The file name without its extension. */
const bare = (name: string) => name.replace(/\.[A-Za-z0-9]+$/, "").trim();

const slugOf = (fileName: string) => bare(fileName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "file";

/** Which document a file is: its known kind, or `doc-<its name>` (letters, digits and dashes only); a Product Specs file is `spec-<its name>`. */
export function kindOf(fileName: string, folder?: string): string {
  if (isSpecs({ folder })) return `spec-${slugOf(fileName)}`;
  const known = KNOWN.find((k) => k.match.test(fileName));
  if (known) return known.kind;
  return `doc-${slugOf(fileName)}`;
}

/** "Nov 23" when saved this year, "Mar 2025" before, in Toronto: short enough for the chip. Null for anything that isn't a date. */
export function savedOn(iso: string, now: number = Date.now()): string | null {
  const d = new Date(iso);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(iso) || Number.isNaN(d.getTime())) return null;
  const year = (t: Date) => t.toLocaleDateString("en-US", { timeZone: "America/Toronto", year: "numeric" });
  return year(d) === year(new Date(now))
    ? d.toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric" })
    : d.toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", year: "numeric" });
}

const torontoDay = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

function entry(kind: string, title: string, note: string, group: FileGroup, format: DocFormat, modifiedAt: string, pdfUrl: string, ref: string, now: number): LiveDoc | null {
  const chip = savedOn(modifiedAt, now);
  if (!chip) return null;
  const name = title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);
  // "Titan-Care-…", not "Titan-Titan-Care-…".
  const base = /^titan-/i.test(name) ? name : `Titan-${name}`;
  return { kind, title, note, group, format, chip, pdfUrl, ref, savedAt: modifiedAt, downloadName: `${base}-${torontoDay(modifiedAt)}.${format}` };
}

/** The groups in menu order: warranty and insurance first, then product specs. */
const GROUPS: FileGroup[] = [LIVE_GROUP, SPECS_GROUP];

/** The newest offerable row of each document: Warranty, insurance & terms (the Project Expectations first, then the known ones, then the rest by name), then Product specs by name. */
export function liveDocs(rows: readonly DocRow[], expectations: { id: string; modifiedAt: string; pdfUrl: string } | null, now: number = Date.now()): LiveDoc[] {
  const best = new Map<string, DocRow>();
  for (const r of rows) {
    if (r.hidden || !r.pdfUrl || !savedOn(r.modifiedAt)) continue;
    // A picture is offered from Product Specs only; the warranty and insurance stay PDFs.
    const format = r.format ?? "pdf";
    if (format !== "pdf" && !isSpecs(r)) continue;
    const kind = kindOf(r.fileName, r.folder);
    const now = best.get(kind);
    if (!now || r.modifiedAt > now.modifiedAt) best.set(kind, r);
  }
  const out: LiveDoc[] = [];
  if (expectations) {
    const e = entry(EXPECTATIONS.kind, EXPECTATIONS.title, EXPECTATIONS.note, LIVE_GROUP, "pdf", expectations.modifiedAt, expectations.pdfUrl, `t${expectations.id}`, now);
    if (e) out.push(e);
  }
  for (const [kind, r] of best) {
    const specs = isSpecs(r);
    const known = specs ? undefined : KNOWN.find((k) => k.kind === kind);
    const note = specs ? "From the Product Specs folder" : (known?.note ?? "From the Warranty and Insurance folder");
    const e = entry(kind, known?.title ?? bare(r.fileName), note, specs ? SPECS_GROUP : LIVE_GROUP, r.format ?? "pdf", r.modifiedAt, r.pdfUrl as string, `c${r.id}`, now);
    if (e) out.push(e);
  }
  const rank = (k: string) => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length);
  return out.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || rank(a.kind) - rank(b.kind) || a.title.localeCompare(b.title));
}
