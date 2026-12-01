import "server-only";
import { notFound } from "next/navigation";
import { listByIds, listRecords } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { buildTimeReport, isTimeViewer, type Outcome, type TimeReport, type TimeVersionIn } from "@/lib/activity/timeReport";
import { readViewTime } from "@/lib/activity/time";
import { requireQuoterPerson } from "@/lib/auth";
import { parseState } from "@/lib/followup/plan";
import { parseCopy } from "@/lib/send/copy";
import { firstNameOf } from "./history";
import { ids, num, str } from "./values";

/**
 * The Time on quotes page (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-time-on-quotes-page). Albert only
 * (`isTimeViewer()`): anyone else gets the app's not found, as if the page didn't exist. Read only: it writes nothing.
 * The figures are in src/lib/activity/timeReport.ts.
 */
export async function loadTimeOnQuotes(): Promise<TimeReport> {
  const person = await requireQuoterPerson();
  if (!isTimeViewer(person.email)) notFound();

  // Every version, small fields only: a version without time still tells whether the one before it was revised.
  const versions = await listRecords(T.versions, {
    fields: [VERSION.quote, VERSION.version, VERSION.status, VERSION.basis, VERSION.sentAt, VERSION.changeNo, VERSION.staffTime, VERSION.customerViewTime],
  });
  const timed = versions.filter((v) => str(v.fields[VERSION.staffTime]) || str(v.fields[VERSION.customerViewTime]));
  const quoteIds = [...new Set(timed.map((v) => ids(v.fields[VERSION.quote])[0]).filter((q): q is string => Boolean(q)))];

  // Option names, only for versions whose customer time has option figures.
  const withOptions = timed.filter((v) => readViewTime(str(v.fields[VERSION.customerViewTime])).visits.some((x) => Object.keys(x.o ?? {}).length)).map((v) => v.id);
  const [quotes, copies] = await Promise.all([
    listByIds(T.quotes, quoteIds, [QUOTE.customerName, QUOTE.displayName, QUOTE.quoteNumber, QUOTE.description, QUOTE.projectNumber, QUOTE.followUp]),
    withOptions.length ? listByIds(T.versions, withOptions, [VERSION.customerCopy]) : Promise.resolve([]),
  ]);
  const optionNames = new Map(copies.map((c) => [c.id, parseCopy(str(c.fields[VERSION.customerCopy]))?.options.map((o) => o.name) ?? []]));

  const rows: TimeVersionIn[] = versions.map((v) => ({
    id: v.id,
    quoteId: ids(v.fields[VERSION.quote])[0] ?? null,
    version: num(v.fields[VERSION.version]),
    status: str(v.fields[VERSION.status]),
    basis: str(v.fields[VERSION.basis]),
    sentAt: str(v.fields[VERSION.sentAt]),
    createdTime: v.createdTime,
    changeNo: num(v.fields[VERSION.changeNo]),
    staffTime: str(v.fields[VERSION.staffTime]),
    viewTime: str(v.fields[VERSION.customerViewTime]),
    optionNames: optionNames.get(v.id),
  }));

  const statusesOf = new Map<string, (string | null)[]>();
  for (const r of rows) if (r.quoteId) statusesOf.set(r.quoteId, [...(statusesOf.get(r.quoteId) ?? []), r.status]);
  const quoteRows = quotes.map((q) => {
    const statuses = statusesOf.get(q.id) ?? [];
    const won = Boolean(str(q.fields[QUOTE.projectNumber])) || statuses.some((s) => s === "Accepted" || s === "Won");
    const lost = !won && (Boolean(parseState(str(q.fields[QUOTE.followUp])).lost) || statuses.includes("Lost"));
    const who = str(q.fields[QUOTE.customerName]) ?? str(q.fields[QUOTE.displayName]) ?? str(q.fields[QUOTE.quoteNumber]) ?? "A quote";
    const what = str(q.fields[QUOTE.description]);
    return { id: q.id, name: what ? `${who} · ${what}` : who, outcome: (won ? "won" : lost ? "lost" : "open") as Outcome };
  });

  return buildTimeReport(rows, quoteRows, (email) => firstNameOf({ email, name: null }) ?? email.split("@")[0]);
}
