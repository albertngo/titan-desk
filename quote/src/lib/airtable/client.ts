import "server-only";
import { isCustomerDeployment } from "@/lib/mode";
import { acting } from "@/lib/mcp/acting";
import { BACKUP_KEY } from "@/lib/staff/backup";
import { BASE_ID, COPY_MARKS, QUOTE, RATE, RATE_TABLE, REVIEW_MARKS, REVIEW_TABLES, SETTING, T, VERSION, WRITABLE_TABLES } from "./fields";

/**
 * The ONLY file in quote/ that talks to Airtable, and the only one that reads
 * QUOTE_AIRTABLE_TOKEN. Server-only: the token never reaches a browser.
 *
 * Reads are GET. Writes (from milestone 3, 2026-10-14) are POST to create and PATCH to update,
 * and only ever to the four quote tables in WRITABLE_TABLES: `write()` refuses any other table
 * before a request leaves the server, and refuses everything on the customer deployment, whose
 * token is read-only anyway (src/lib/mode.ts). There is no delete and no PUT. tests/boundary.test.ts
 * enforces all of this, so a catalogue write can never ship.
 *
 * One exception (Albert, 2026-11-01): `createReviewRecord()` may CREATE a Rate Card or Stair Items row, and only one
 * switched off and marked Needs Review (REVIEW_MARKS), for a typed line on a sent quote. No update, no delete, and
 * nothing else in this file can reach those tables.
 *
 * One exception to "a read through Claude never writes" (Albert, 2026-12-23: "Keep a backup copy"):
 * `saveStaffBackup()` may save the staff list's backup copy, one App Settings row whose key is a `staffBackup.` key,
 * while a connector read runs, because the read that sees Notion is the one that can save it. Nothing else.
 */

const API = "https://api.airtable.com/v0";
/** Airtable's file-upload host (2026-10-28), used only by uploadAttachment(). */
const UPLOAD = "https://content.airtable.com/v0";

export type AirtableRecord = { id: string; createdTime: string; fields: Record<string, unknown> };

export class AirtableError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AirtableError";
  }
}

function token(): string {
  const t = process.env.QUOTE_AIRTABLE_TOKEN;
  if (!t) throw new AirtableError("QUOTE_AIRTABLE_TOKEN is not set for this deployment", 500);
  return t;
}

async function get(path: string, params: URLSearchParams): Promise<unknown> {
  params.set("returnFieldsByFieldId", "true");
  const res = await fetch(`${API}/${BASE_ID}/${path}?${params}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token()}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AirtableError(`Airtable ${res.status} on ${path}: ${body.slice(0, 200)}`, res.status);
  }
  return res.json();
}

async function write(method: "POST" | "PATCH", table: string, path: string, body: unknown, review = false, backup = false): Promise<unknown> {
  if (!WRITABLE_TABLES.includes(table) && !(review && method === "POST" && path === table && REVIEW_TABLES.includes(table))) throw new AirtableError(`Refused: the quote app never writes to ${table}`, 403);
  if (isCustomerDeployment()) throw new AirtableError("Refused: the customer deployment never writes", 403);
  // A Claude connector read (2026-12-12) never writes, whatever it calls; the staff list's backup copy alone may (2026-12-23).
  if (acting()?.scope === "read" && !(backup && table === T.settings)) throw new AirtableError("Refused: a read through Claude never writes", 403);
  const res = await fetch(`${API}/${BASE_ID}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new AirtableError(`Airtable ${res.status} on ${method} ${table}: ${text.slice(0, 200)}`, res.status);
  }
  return res.json();
}

/**
 * Attach one file to an attachment field of a record in a quote table (2026-10-28: the stair site sheet's
 * photos on Quotes). Airtable's upload host takes the file itself (base64, under 5 MB) and appends it to
 * the field; the same table and deployment checks as write() run first.
 */
export async function uploadAttachment(table: string, id: string, fieldId: string, file: { contentType: string; filename: string; base64: string }): Promise<void> {
  if (!WRITABLE_TABLES.includes(table)) throw new AirtableError(`Refused: the quote app never writes to ${table}`, 403);
  if (isCustomerDeployment()) throw new AirtableError("Refused: the customer deployment never writes", 403);
  if (acting()?.scope === "read") throw new AirtableError("Refused: a read through Claude never writes", 403);
  if (!/^rec[A-Za-z0-9]{14}$/.test(id) || !/^fld[A-Za-z0-9]{14}$/.test(fieldId)) throw new AirtableError("Not a record or field id", 404);
  const res = await fetch(`${UPLOAD}/${BASE_ID}/${id}/${fieldId}/uploadAttachment`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    // Airtable names the base64 data `file` (2026-11-05: sending it as `base64` was a bare 400 BAD_REQUEST on every upload).
    body: JSON.stringify({ contentType: file.contentType, file: file.base64, filename: file.filename }),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new AirtableError(`Airtable ${res.status} on upload to ${table}: ${text.slice(0, 200)}`, res.status);
  }
}

/** Create one record in a quote table. Select options are matched by name (typecast). Returns it with computed fields. */
export async function createRecord(table: string, fields: Record<string, unknown>): Promise<AirtableRecord> {
  return (await write("POST", table, table, { fields, typecast: true, returnFieldsByFieldId: true })) as AirtableRecord;
}

/**
 * Create one row in the Rate Card or Stair Items for review (2026-11-01): refused unless it is switched off and marked
 * Needs Review. No typecast, so a select value must already be one of Airtable's own. The only way into those tables.
 */
export async function createReviewRecord(table: string, fields: Record<string, unknown>): Promise<AirtableRecord> {
  const marks = REVIEW_MARKS[table];
  if (!REVIEW_TABLES.includes(table) || !marks) throw new AirtableError(`Refused: ${table} is not a review table`, 403);
  if (!marks.every(([f, v]) => fields[f] === v)) throw new AirtableError("Refused: a new card row must be switched off and marked Needs Review", 403);
  return (await write("POST", table, table, { fields, typecast: false, returnFieldsByFieldId: true }, true)) as AirtableRecord;
}

/**
 * Create a new contractor's Rate Card row (Albert, 2026-11-28): a copy of a row already on the card, switched on, marked
 * Needs Review, with Copied From set (`COPY_MARKS`). Typecast, so a Contractor name not yet a choice becomes one: the
 * one select the copy can add. Refused for any other table or any other marks. Never an update, never a delete.
 */
export async function createContractorRow(fields: Record<string, unknown>): Promise<AirtableRecord> {
  if (!COPY_MARKS.every(([f, v]) => fields[f] === v)) throw new AirtableError("Refused: a contractor's copy must be switched on and marked Needs Review", 403);
  const from = fields[RATE.copiedFrom];
  if (!Array.isArray(from) || from.length !== 1 || typeof from[0] !== "string" || !/^rec[A-Za-z0-9]{14}$/.test(from[0])) throw new AirtableError("Refused: a contractor's copy must say which row it was copied from", 403);
  if (typeof fields[RATE.contractor] !== "string" || !String(fields[RATE.contractor]).trim()) throw new AirtableError("Refused: a contractor's copy needs the contractor", 403);
  return (await write("POST", RATE_TABLE, RATE_TABLE, { fields, typecast: true, returnFieldsByFieldId: true }, true)) as AirtableRecord;
}

/**
 * Save the staff list's backup copy (2026-12-23): one App Settings row, keyed by a `staffBackup.` key, its Value and
 * Updated At only (never Updated By or Log, which are people's changes). Creates the row the first time. The one write
 * a connector read may make; refused for any other key.
 */
export async function saveStaffBackup(id: string | null, key: string, value: string): Promise<void> {
  if (!BACKUP_KEY.test(key)) throw new AirtableError("Refused: not a staff backup key", 403);
  if (value.length > 90_000) throw new AirtableError("Refused: the backup copy is too long", 413);
  const fields = { [SETTING.key]: key, [SETTING.value]: value, [SETTING.updatedAt]: new Date().toISOString() };
  if (id === null) await write("POST", T.settings, T.settings, { fields, typecast: false }, false, true);
  else if (/^rec[A-Za-z0-9]{14}$/.test(id)) await write("PATCH", T.settings, `${T.settings}/${id}`, { fields, typecast: false }, false, true);
  else throw new AirtableError("Not a record id", 404);
}

/** Change the given fields of one record in a quote table; every other field is left alone. */
export async function updateRecord(table: string, id: string, fields: Record<string, unknown>): Promise<AirtableRecord> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) throw new AirtableError("Not a record id", 404);
  return (await write("PATCH", table, `${table}/${id}`, { fields, typecast: true, returnFieldsByFieldId: true })) as AirtableRecord;
}

const BATCH = 10; // Airtable's limit per create/update request.

/**
 * Create many records in one quote table, ten per request, in order. Returns them in the same
 * order. `done` hears how many were written after each request, so a caller stopped part way
 * knows whether anything landed.
 */
export async function createRecords(table: string, rows: Record<string, unknown>[], done?: (n: number) => void): Promise<AirtableRecord[]> {
  const out: AirtableRecord[] = [];
  for (let i = 0; i < rows.length; i += BATCH) {
    const records = rows.slice(i, i + BATCH).map((fields) => ({ fields }));
    const page = (await write("POST", table, table, { records, typecast: true, returnFieldsByFieldId: true })) as { records: AirtableRecord[] };
    out.push(...page.records);
    done?.(page.records.length);
  }
  return out;
}

/** Change the given fields of many records in one quote table, ten per request. */
export async function updateRecords(table: string, rows: { id: string; fields: Record<string, unknown> }[], done?: (n: number) => void): Promise<void> {
  if (rows.some((r) => !/^rec[A-Za-z0-9]{14}$/.test(r.id))) throw new AirtableError("Not a record id", 404);
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await write("PATCH", table, table, { records: batch, typecast: true });
    done?.(batch.length);
  }
}

/**
 * Deleted quotes (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity): a quote or
 * version whose Deleted box is ticked is never read. Every list here leaves it out and a read by id answers 404, so the
 * list, the editor, customer links, acceptance, open tracking, follow-ups, bookings and every cron skip it without each
 * having to know. Unticking the box in Airtable brings it back.
 */
const HIDDEN: Readonly<Record<string, string>> = { [T.quotes]: QUOTE.deleted, [T.versions]: VERSION.deleted };

/** A list's formula with deleted rows left out (exported for tests/airtableDeleted.test.ts). */
export function withoutDeleted(table: string, formula: string | undefined): string | undefined {
  const h = HIDDEN[table];
  if (!h) return formula;
  return formula ? `AND(NOT({${h}}),${formula})` : `NOT({${h}})`;
}

export async function getRecord(table: string, id: string): Promise<AirtableRecord> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) throw new AirtableError("Not a record id", 404);
  const r = (await get(`${table}/${id}`, new URLSearchParams())) as AirtableRecord;
  const h = HIDDEN[table];
  if (h && r.fields?.[h] === true) throw new AirtableError(`${table}/${id} is deleted`, 404);
  return r;
}

export async function listRecords(
  table: string,
  opts: { fields?: string[]; filterByFormula?: string; includeDeleted?: boolean; maxRecords?: number; sort?: { field: string; direction: "asc" | "desc" }[] } = {},
): Promise<AirtableRecord[]> {
  const out: AirtableRecord[] = [];
  let offset: string | undefined;
  do {
    const p = new URLSearchParams({ pageSize: "100" });
    opts.fields?.forEach((f) => p.append("fields[]", f));
    // `includeDeleted` (2026-12-12): only the Claude connector's reads ask for deleted quotes, and only when a person
    // asked to see them (src/lib/mcp/read.ts); they come back marked, and nothing ever writes from them.
    const formula = opts.includeDeleted ? opts.filterByFormula : withoutDeleted(table, opts.filterByFormula);
    if (formula) p.set("filterByFormula", formula);
    if (opts.maxRecords) p.set("maxRecords", String(Math.max(1, Math.min(opts.maxRecords, 1000))));
    opts.sort?.forEach((s, i) => {
      p.set(`sort[${i}][field]`, s.field);
      p.set(`sort[${i}][direction]`, s.direction);
    });
    if (offset) p.set("offset", offset);
    const page = (await get(table, p)) as { records: AirtableRecord[]; offset?: string };
    out.push(...page.records);
    offset = page.offset;
  } while (offset);
  return out;
}

/** Fetch specific records by id, in chunks that keep the formula short. Ids are validated, never interpolated raw. */
export async function listByIds(table: string, ids: string[], fields?: string[], includeDeleted = false): Promise<AirtableRecord[]> {
  const valid = ids.filter((id) => /^rec[A-Za-z0-9]{14}$/.test(id));
  const out: AirtableRecord[] = [];
  for (let i = 0; i < valid.length; i += 40) {
    const chunk = valid.slice(i, i + 40);
    const formula = `OR(${chunk.map((id) => `RECORD_ID()='${id}'`).join(",")})`;
    out.push(...(await listRecords(table, { fields, filterByFormula: formula, includeDeleted })));
  }
  return out;
}
