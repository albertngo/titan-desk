import "server-only";
import { listByIds, getRecord } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { requireQuoter, requireQuoterPerson } from "@/lib/auth";
import { isRemoved, mayChangeCost } from "@/lib/costs/plusCost";
import { settings } from "@/lib/settings/settings";
import { changeItems, entryTotals, type InternalCost, type LogEntry, type LogOption } from "@/lib/change/log";
import { projectCostLines } from "@/lib/notion/projectCostsRead";
import { parseCopy } from "@/lib/send/copy";
import { getQuote } from "./load";
import { contractOptions } from "./externalCosts";
import type { Quote } from "./types";
import { ids, num, str } from "./values";

/**
 * The Changes log on a Won or Complete project (Albert, 2026-12-02). Reads only: the quote's change versions (newest ten),
 * each measured against the version it was made from, and the project's Project Costs lines the app made or that carry a
 * Why?. Rules: src/lib/change/log.ts. Never on a customer copy.
 */
export type ChangesLog = { entries: LogEntry[]; internal: InternalCost[] | null };

const optionsOf = (q: Quote | null): LogOption[] => (q ? q.options.filter((o) => !o.notOffered).map((o) => ({ name: o.name, lines: o.lines })) : []);

export async function loadChanges(quoteRecordId: string): Promise<ChangesLog> {
  await requireQuoter();
  if (!/^rec[A-Za-z0-9]{14}$/.test(quoteRecordId)) return { entries: [], internal: null };
  const quote = await getRecord(T.quotes, quoteRecordId);
  const versions = await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.changeNo, VERSION.status, VERSION.sentAt, VERSION.supersedes, VERSION.customerCopy]);
  const changes = versions
    .filter((v) => (num(v.fields[VERSION.changeNo]) ?? 0) > 0 || (str(v.fields[VERSION.status]) === "Draft" && ids(v.fields[VERSION.supersedes]).length > 0 && versions.some((x) => x.id === ids(v.fields[VERSION.supersedes])[0] && str(x.fields[VERSION.status]) !== "Draft")))
    .sort((a, b) => (num(b.fields[VERSION.changeNo]) ?? 999) - (num(a.fields[VERSION.changeNo]) ?? 999))
    .slice(0, 10);
  const entries: LogEntry[] = [];
  for (const v of changes) {
    const after = await getQuote(v.id);
    if (!after) continue;
    const from = after.fromVersionId ? await getQuote(after.fromVersionId) : null;
    // The first change is measured against the contract as accepted; a later one against the change it was made from.
    const before = from && (from.changeNo ?? 0) > 0 ? optionsOf(from) : await contractBefore(quoteRecordId, from);
    const items = changeItems(before, optionsOf(after));
    const copy = parseCopy(str(v.fields[VERSION.customerCopy]));
    entries.push({ no: after.changeNo ?? 0, versionId: v.id, status: after.status, sentOn: after.sentAt ? after.sentAt.slice(0, 10) : null, items, ...entryTotals(items), difference: after.sentAt && copy?.change ? copy.change.difference : null });
  }
  const internal = await projectCostLines(str(quote.fields[QUOTE.notionProjectUrl])).catch(() => null);
  return { entries, internal };
}

/**
 * The costs already on a project (2026-12-06), for +C/O's Cost tab so nobody adds one twice: the same Project Costs lines
 * as the log, newest first. Every quoter (2026-12-06). Null when they can't be read.
 */
export async function costsOnFile(versionId: string): Promise<CostOnFile[] | null> {
  const person = await requireQuoterPerson();
  const link = (await getQuote(versionId))?.link;
  if (!link?.notionProjectUrl) return null;
  const rows = await projectCostLines(link.notionProjectUrl);
  if (!rows) return null;
  const admins = (await settings()).adminEmails;
  const ref = link.projectNumber ?? link.quoteNumber;
  const suffix = ref ? ` (${ref})` : "";
  const plain = (name: string) => (suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name);
  // Fix and Remove (2026-12-07): the app's own lines, not removed, for whoever added it or an admin. The write checks again.
  return [...rows]
    .sort((a, b) => (b.on ?? "").localeCompare(a.on ?? ""))
    .map((c) => ({ ...c, note: plain(c.name), removed: isRemoved(c.name), canChange: c.made === "added" && !!c.id && !isRemoved(c.name) && mayChangeCost(person, c.by ?? null, admins) }));
}

/** `note` is the name without the job number the app adds, as the Fix form shows it. */
export type CostOnFile = InternalCost & { note: string; removed: boolean; canChange: boolean };

/** The accepted options, before any change: the version accepted, its offered options (a close enough base for change 1). */
async function contractBefore(quoteRecordId: string, from: Quote | null): Promise<LogOption[]> {
  if (from?.acceptance) {
    const refs = new Set([from.acceptance.option?.ref, ...(from.acceptance.picks ?? []).map((p) => p.ref)].filter(Boolean));
    const names = new Set([...(from.acceptance.picks ?? []).map((p) => p.name), from.acceptance.option?.name].filter(Boolean));
    const opts = from.options.filter((o) => refs.has(o.id) || (!refs.size && names.has(o.name)));
    if (opts.length) return opts.map((o) => ({ name: o.name, lines: o.lines.filter((l) => l.include) }));
  }
  return (await contractOptions(quoteRecordId)).map((o) => ({ name: o.name, lines: o.lines }));
}
