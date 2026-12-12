import "server-only";
import { createHash } from "node:crypto";
import { isTimeViewer } from "@/lib/activity/timeReport";
import { listByIds, listRecords, type AirtableRecord } from "@/lib/airtable/client";
import { LINE, OPTION, QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { ToolError, type Who } from "./server";

/**
 * What the Claude connector reads (Albert, 2026-12-12: "I want it to be able to do all this", the cost, margin,
 * payouts, installer instructions, customer time and customer link the read-only version left out). Every field of a
 * quote, its versions, options and lines, named as fields.ts names them. Two exceptions, both decided:
 * - staff time is only for Albert (`isTimeViewer`, vault `05_decisions/2026-11-28-quote-time-tracking-customer-and-staff`);
 * - deleted quotes and versions only when the person asked for them, and then marked.
 * Reads only. Runs with the connector's read scope, so the Airtable client refuses any write.
 */

const STAFF_TIME = new Set<string>([VERSION.staffTime, VERSION.staffMinutesBeforeSend]);
const LOG_LINES = 40;

function namesOf(map: Record<string, string>): Map<string, string> {
  return new Map(Object.entries(map).map(([k, id]) => [id, k]));
}
const NAMES: Record<string, Map<string, string>> = { [T.quotes]: namesOf(QUOTE), [T.versions]: namesOf(VERSION), [T.options]: namesOf(OPTION), [T.lines]: namesOf(LINE) };

/** Short fingerprint of a field's raw value, for the compare-and-swap a save makes ("seen"). */
export const seenHash = (raw: unknown): string => createHash("sha256").update(typeof raw === "string" ? raw : raw == null ? "" : JSON.stringify(raw)).digest("base64url").slice(0, 16);

function tidy(v: unknown, key: string): unknown {
  if (typeof v === "string") {
    const t = v.trim();
    if ((t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]"))) {
      try {
        return JSON.parse(t);
      } catch {
        // not JSON after all: the text as it is
      }
    }
    if (/log$/i.test(key) && t.includes("\n")) {
      const lines = t.split("\n").filter(Boolean);
      return lines.length > LOG_LINES ? { newest: lines.slice(-LOG_LINES), older_lines_not_shown: lines.length - LOG_LINES } : lines;
    }
    return v;
  }
  if (Array.isArray(v) && v.length && v.every((a) => a && typeof a === "object" && "url" in (a as object) && "filename" in (a as object))) {
    return v.map((a) => ({ filename: (a as { filename: string }).filename, url: (a as { url: string }).url }));
  }
  return v;
}

/** One record, every field by its fields.ts name (an id fields.ts doesn't know keeps its id), with the hidden ones out. */
export function named(table: string, r: AirtableRecord, who: Who): Record<string, unknown> {
  const names = NAMES[table];
  const out: Record<string, unknown> = { record_id: r.id };
  for (const [id, v] of Object.entries(r.fields)) {
    if (STAFF_TIME.has(id) && !isTimeViewer(who.email)) continue;
    const key = names?.get(id) ?? id;
    out[key] = tidy(v, key);
  }
  return out;
}

export function customerLink(token: unknown): string | null {
  const base = process.env.QUOTE_CUSTOMER_URL?.trim().replace(/\/+$/, "");
  return typeof token === "string" && /^[A-Za-z0-9]+$/.test(token) && base ? `${base}/c/${token}` : null;
}

export function appLink(versionId: string): string | null {
  const base = process.env.QUOTE_STAFF_URL?.trim().replace(/\/+$/, "");
  return base ? `${base}/q/${versionId}` : null;
}

const lit = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
const REC = /^rec[A-Za-z0-9]{14}$/;

/** A quote by Q-1234, PP-123, or a quote or version record id. */
export async function findQuoteRecord(ref: string, includeDeleted: boolean): Promise<AirtableRecord | null> {
  const r = ref.trim().replace(/\s+/g, "");
  let formula: string;
  const q = /^Q-?(\d{1,7})$/i.exec(r);
  const p = /^PP-?(\d{1,7})$/i.exec(r);
  if (q) formula = `{${QUOTE.quoteNumber}}='Q-${Number(q[1])}'`;
  else if (p) formula = `UPPER({${QUOTE.projectNumber}})='PP-${Number(p[1])}'`;
  else if (REC.test(r)) {
    const direct = await listByIds(T.quotes, [r], undefined, includeDeleted);
    if (direct[0]) return direct[0];
    const v = await listByIds(T.versions, [r], [VERSION.quote], includeDeleted);
    const qid = (v[0]?.fields[VERSION.quote] as string[] | undefined)?.[0];
    return qid ? ((await listByIds(T.quotes, [qid], undefined, includeDeleted))[0] ?? null) : null;
  } else throw new ToolError("Give a quote number (Q-1151), a project number (PP-547) or a record id. Use find_quotes to search by name, phone or address.");
  return (await listRecords(T.quotes, { filterByFormula: formula, includeDeleted, maxRecords: 1 }))[0] ?? null;
}

const num = (v: unknown) => (typeof v === "number" ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** One line about a quote, for lists. */
export function quoteSummary(q: AirtableRecord, latest: AirtableRecord | null) {
  const f = q.fields;
  return {
    record_id: q.id,
    quote_number: str(f[QUOTE.quoteNumber]),
    project_number: str(f[QUOTE.projectNumber]),
    name: str(f[QUOTE.displayName]),
    customer: [str(f[QUOTE.firstName]), str(f[QUOTE.lastName])].filter(Boolean).join(" ") || str(f[QUOTE.customerName]),
    phone: str(f[QUOTE.phone]),
    email: str(f[QUOTE.email]),
    site: [str(f[QUOTE.siteAddress]), str(f[QUOTE.siteCity])].filter(Boolean).join(", ") || null,
    description: str(f[QUOTE.description]),
    pipeline: str(f[QUOTE.pipeline]),
    deleted: f[QUOTE.deleted] === true ? true : undefined,
    latest: latest
      ? { version_id: latest.id, label: str(latest.fields[VERSION.label]), status: str(latest.fields[VERSION.status]), basis: str(latest.fields[VERSION.basis]), sent_at: str(latest.fields[VERSION.sentAt]), opened: num(latest.fields[VERSION.openedCount]), app_link: appLink(latest.id) }
      : null,
  };
}

function newest(versions: AirtableRecord[]): AirtableRecord | null {
  return [...versions].sort((a, b) => (num(b.fields[VERSION.version]) ?? 0) - (num(a.fields[VERSION.version]) ?? 0))[0] ?? null;
}

export async function findQuotes(query: string, limit: number, includeDeleted: boolean) {
  const qtext = query.trim();
  if (!qtext || qtext.length > 120) throw new ToolError("Give a name, phone, email, address, Q-number or PP-number.");
  let formula: string;
  const q = /^Q-?\s*(\d{1,7})$/i.exec(qtext);
  const p = /^PP-?\s*(\d{1,7})$/i.exec(qtext);
  if (q) formula = `{${QUOTE.quoteNumber}}='Q-${Number(q[1])}'`;
  else if (p) formula = `UPPER({${QUOTE.projectNumber}})='PP-${Number(p[1])}'`;
  else {
    const hay = [QUOTE.displayName, QUOTE.customerName, QUOTE.email, QUOTE.siteAddress, QUOTE.siteCity, QUOTE.description].map((id) => `{${id}}`).join("&' '&");
    const parts = [`SEARCH(LOWER(${lit(qtext)}),LOWER(${hay}))`];
    const digits = qtext.replace(/\D/g, "");
    if (digits.length >= 4) parts.push(`SEARCH(${lit(digits)},REGEX_REPLACE({${QUOTE.phone}}&'','[^0-9]',''))`);
    formula = `OR(${parts.join(",")})`;
  }
  const quotes = await listRecords(T.quotes, { filterByFormula: formula, includeDeleted, maxRecords: limit, sort: [{ field: QUOTE.quoteNumber, direction: "desc" }] });
  const vids = quotes.flatMap((r) => (r.fields[QUOTE.versions] as string[] | undefined) ?? []);
  const versions = await listByIds(T.versions, vids, [VERSION.label, VERSION.version, VERSION.status, VERSION.basis, VERSION.sentAt, VERSION.openedCount, VERSION.quote, VERSION.deleted], includeDeleted);
  return quotes.map((r) => quoteSummary(r, newest(versions.filter((v) => (v.fields[VERSION.quote] as string[] | undefined)?.[0] === r.id))));
}

/** Everything about one quote. Lines come for the versions asked: the newest by default, or "all", or a label. */
export async function getQuoteAll(ref: string, who: Who, linesFor: string, includeDeleted: boolean) {
  const q = await findQuoteRecord(ref, includeDeleted);
  if (!q) return { found: false, message: `No quote ${ref}${includeDeleted ? "" : " (deleted quotes are left out unless you ask for them)"}.` };
  const versions = (await listByIds(T.versions, (q.fields[QUOTE.versions] as string[] | undefined) ?? [], undefined, includeDeleted)).sort((a, b) => (num(b.fields[VERSION.version]) ?? 0) - (num(a.fields[VERSION.version]) ?? 0));
  const options = await listByIds(T.options, versions.flatMap((v) => (v.fields[VERSION.options] as string[] | undefined) ?? []));
  const want = (v: AirtableRecord, i: number) => linesFor === "all" || (linesFor === "latest" ? i === 0 : str(v.fields[VERSION.label]) === linesFor);
  const withLines = new Set(versions.filter(want).map((v) => v.id));
  const lineIds = options.filter((o) => withLines.has((o.fields[OPTION.version] as string[] | undefined)?.[0] ?? "")).flatMap((o) => (o.fields[OPTION.lines] as string[] | undefined) ?? []);
  const lines = await listByIds(T.lines, lineIds);
  const quote = named(T.quotes, q, who);
  return {
    found: true,
    note: "Every field, by the app's names. Costs, profit, margin and payouts are internal: never put them in anything a customer sees. Option totals are Airtable's own formulas; the contract is what the customer agreed to.",
    quote: { ...quote, deleted: q.fields[QUOTE.deleted] === true ? "DELETED in the app" : undefined },
    seen: { payouts: seenHash(q.fields[QUOTE.payouts]), installerInstructions: seenHash(q.fields[QUOTE.installerInstructions]), followUp: seenHash(q.fields[QUOTE.followUp]), description: seenHash(q.fields[QUOTE.description]), buildingType: seenHash(q.fields[QUOTE.buildingType]) },
    versions: versions.map((v) => ({
      ...named(T.versions, v, who),
      deleted: v.fields[VERSION.deleted] === true ? "DELETED in the app" : undefined,
      customer_link: customerLink(v.fields[VERSION.customerToken]),
      app_link: appLink(v.id),
      options: options
        .filter((o) => (o.fields[OPTION.version] as string[] | undefined)?.[0] === v.id)
        .sort((a, b) => (num(a.fields[OPTION.sortOrder]) ?? 0) - (num(b.fields[OPTION.sortOrder]) ?? 0))
        .map((o) => ({
          ...named(T.options, o, who),
          lines: withLines.has(v.id)
            ? lines.filter((l) => (l.fields[LINE.option] as string[] | undefined)?.[0] === o.id).sort((a, b) => (num(a.fields[LINE.sortOrder]) ?? 0) - (num(b.fields[LINE.sortOrder]) ?? 0)).map((l) => named(T.lines, l, who))
            : "not loaded: ask with lines_for set to this version's label or all",
        })),
    })),
  };
}

const STATUSES = ["Draft", "Sent", "Accepted", "Won", "Lost", "Expired", "Superseded"];

export async function listQuotes(status: string, days: number, limit: number, includeDeleted: boolean) {
  const st = STATUSES.find((s) => s.toLowerCase() === status.trim().toLowerCase());
  if (!st) throw new ToolError(`status must be one of: ${STATUSES.join(", ").toLowerCase()}`);
  const dateField = st === "Accepted" || st === "Won" ? VERSION.acceptedAt : VERSION.sentAt;
  const since = st === "Draft" ? "" : `,IS_AFTER({${dateField}},DATEADD(TODAY(),-${days},'days'))`;
  const versions = await listRecords(T.versions, {
    filterByFormula: `AND({${VERSION.status}}=${lit(st)}${since})`,
    fields: [VERSION.label, VERSION.version, VERSION.status, VERSION.basis, VERSION.sentAt, VERSION.acceptedAt, VERSION.openedCount, VERSION.lastOpenedAt, VERSION.validUntil, VERSION.quote, VERSION.deleted],
    includeDeleted,
    maxRecords: limit,
    sort: [{ field: st === "Draft" ? VERSION.lastEditedAt : dateField, direction: "desc" }],
  });
  const quotes = new Map((await listByIds(T.quotes, versions.map((v) => (v.fields[VERSION.quote] as string[] | undefined)?.[0] ?? ""), undefined, includeDeleted)).map((q) => [q.id, q]));
  return {
    status: st,
    days: st === "Draft" ? null : days,
    versions: versions.flatMap((v) => {
      const q = quotes.get((v.fields[VERSION.quote] as string[] | undefined)?.[0] ?? "");
      if (!q) return [];
      const s = quoteSummary(q, v);
      return [{ ...s.latest, accepted_at: str(v.fields[VERSION.acceptedAt]), valid_until: str(v.fields[VERSION.validUntil]), last_opened: str(v.fields[VERSION.lastOpenedAt]), quote_number: s.quote_number, project_number: s.project_number, customer: s.customer, phone: s.phone, site: s.site, description: s.description, deleted: v.fields[VERSION.deleted] === true || q.fields[QUOTE.deleted] === true ? true : undefined }];
    }),
  };
}
