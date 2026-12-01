/**
 * Time on quotes (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-time-on-quotes-page): "admin access (just me)
 * to a viewable dashboard of 'times on quotes'", built in the app. Reads what `time.ts` stores on Quote Versions (staff
 * time before and after sending, the customer's time on the link) and sets it beside what followed: a new version soon
 * after, changes after acceptance, won or lost, to answer the question it was stored for (2026-11-28: "if it is rushed
 * or not. And whether mistakes come out because of it"). Pure; tested in tests/timeReport.test.ts.
 *
 * Albert only: `isTimeViewer()` is the page's gate and the only reason a menu shows its link. Not the admin list, which
 * can hold others, and never a word of it in What's new (2026-11-28: "I dont want staff to see evidence of this").
 */

import { readStaffTime, readViewTime, type StaffTime, type ViewTime } from "./time";

/** Who may open the page and see a link to it. */
export const TIME_VIEWERS: readonly string[] = ["albert@titanfloors.ca"];

export const isTimeViewer = (email: unknown): boolean => typeof email === "string" && TIME_VIEWERS.includes(email.trim().toLowerCase());

/** A version sent and then followed by another version of the same quote within this many days counts as revised. */
export const REVISED_DAYS = 7;

/** Bands of staff minutes before sending, all staff together. Upper bounds; the last is open. */
export const BANDS: readonly { label: string; under: number }[] = [
  { label: "Under 10 min", under: 10 },
  { label: "10 to 30 min", under: 30 },
  { label: "30 to 60 min", under: 60 },
  { label: "Over an hour", under: Infinity },
];

export type Outcome = "won" | "lost" | "open";

/** One Quote Versions row as the page needs it. */
export type TimeVersionIn = {
  id: string;
  quoteId: string | null;
  version: number | null;
  status: string | null;
  basis: string | null;
  sentAt: string | null;
  createdTime: string;
  changeNo: number | null;
  staffTime: string | null;
  viewTime: string | null;
  /** The frozen copy's option names, by index, when the customer's time has option figures. */
  optionNames?: string[];
};

export type TimeQuoteIn = { id: string; name: string; outcome: Outcome };

export type PersonOnVersion = { email: string; name: string; before: number; after: number; sittings: number };

export type TimeRow = {
  id: string;
  quoteId: string | null;
  quoteName: string;
  label: string;
  basis: string | null;
  status: string | null;
  sentAt: string | null;
  isChange: boolean;
  people: PersonOnVersion[];
  /** Minutes, all staff together. */
  before: number;
  after: number;
  sittings: number;
  customer: { minutes: number; visits: number; last: string | null; options: { name: string; minutes: number }[] };
  /** Days from sending to the next version of the quote being made, when that was within REVISED_DAYS. */
  revisedInDays: number | null;
  /** Changes made after acceptance, on the version that was accepted. */
  changes: number;
  outcome: Outcome;
};

export type PersonStat = {
  name: string;
  email: string;
  sent: number;
  medianBefore: number | null;
  medianSittings: number | null;
  totalBefore: number;
  revised: number;
  won: number;
  lost: number;
  /** Minutes on versions still a Draft. */
  drafting: number;
};

export type BandStat = { label: string; sent: number; revised: number; changed: number; won: number; lost: number; medianCustomer: number | null };

export type TimeReport = {
  since: string | null;
  sent: TimeRow[];
  drafts: TimeRow[];
  people: PersonStat[];
  /** The same per-person figures for measured and preliminary quotes apart, Measured first. */
  peopleByBasis: { basis: string; people: PersonStat[] }[];
  medianByBasis: { basis: string; sent: number; median: number | null }[];
  bands: { basis: string; rows: BandStat[] }[];
  customerByOutcome: { outcome: Outcome; quotes: number; medianMinutes: number | null }[];
};

const mins = (seconds: number) => Math.round((seconds / 60) * 10) / 10;

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10;
}

const ACCEPTED = new Set(["Accepted", "Won"]);

/** The report, from every version that has staff or customer time, the quotes they belong to, and a namer for emails. */
export function buildTimeReport(versions: TimeVersionIn[], quotes: TimeQuoteIn[], nameOf: (email: string) => string): TimeReport {
  const quoteOf = new Map(quotes.map((q) => [q.id, q]));
  const byQuote = new Map<string, TimeVersionIn[]>();
  for (const v of versions) if (v.quoteId) byQuote.set(v.quoteId, [...(byQuote.get(v.quoteId) ?? []), v]);

  const rows: TimeRow[] = [];
  let since: string | null = null;
  for (const v of versions) {
    const staff: StaffTime = readStaffTime(v.staffTime);
    const view: ViewTime = readViewTime(v.viewTime);
    const people = Object.entries(staff.people)
      .map(([email, p]) => ({ email, name: nameOf(email), before: mins(p.draft ?? 0), after: mins(p.after ?? 0), sittings: p.sittings ?? 0, first: p.first }))
      .filter((p) => p.before > 0 || p.after > 0);
    if (!people.length && !view.visits.length) continue;
    for (const at of [...people.map((p) => p.first), ...view.visits.map((x) => x.at)]) if (at && (!since || at < since)) since = at;

    const siblings = v.quoteId ? (byQuote.get(v.quoteId) ?? []) : [];
    const isChange = (v.changeNo ?? 0) > 0;
    // Revised: the next ordinary version of the quote made within REVISED_DAYS of this one being sent.
    let revisedInDays: number | null = null;
    if (v.sentAt && !isChange) {
      const sent = Date.parse(v.sentAt);
      const next = siblings
        .filter((s) => s.id !== v.id && !((s.changeNo ?? 0) > 0) && Date.parse(s.createdTime) > sent)
        .map((s) => Date.parse(s.createdTime))
        .sort((a, b) => a - b)[0];
      if (next !== undefined && next - sent <= REVISED_DAYS * 86_400_000) revisedInDays = Math.round(((next - sent) / 86_400_000) * 10) / 10;
    }
    const changes = !isChange && ACCEPTED.has(v.status ?? "") ? siblings.filter((s) => (s.changeNo ?? 0) > 0).length : 0;

    const optionSeconds = new Map<number, number>();
    for (const x of view.visits) for (const [k, s] of Object.entries(x.o ?? {})) optionSeconds.set(Number(k), (optionSeconds.get(Number(k)) ?? 0) + s);
    const lastVisit = view.visits.map((x) => x.last).sort().at(-1) ?? null;

    const q = v.quoteId ? quoteOf.get(v.quoteId) : undefined;
    rows.push({
      id: v.id,
      quoteId: v.quoteId,
      quoteName: q?.name ?? "A quote",
      label: isChange ? `Change ${v.changeNo}` : v.version ? `Version ${v.version}` : "Version",
      basis: v.basis,
      status: v.status,
      sentAt: v.sentAt,
      isChange,
      people: people.map((p) => ({ email: p.email, name: p.name, before: p.before, after: p.after, sittings: p.sittings })).sort((a, b) => b.before + b.after - (a.before + a.after)),
      before: Math.round(people.reduce((a, p) => a + p.before, 0) * 10) / 10,
      after: Math.round(people.reduce((a, p) => a + p.after, 0) * 10) / 10,
      sittings: people.reduce((a, p) => a + p.sittings, 0),
      customer: {
        minutes: mins(view.visits.reduce((a, x) => a + x.s, 0)),
        visits: view.visits.length,
        last: lastVisit,
        options: [...optionSeconds.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([i, s]) => ({ name: v.optionNames?.[i] ?? `Option ${i + 1}`, minutes: mins(s) })),
      },
      revisedInDays,
      changes,
      outcome: q?.outcome ?? "open",
    });
  }

  const sent = rows.filter((r) => r.sentAt).sort((a, b) => (b.sentAt as string).localeCompare(a.sentAt as string));
  const drafts = rows.filter((r) => !r.sentAt && r.status === "Draft" && r.people.length).sort((a, b) => b.before - a.before);
  // The comparisons use ordinary versions with staff time before sending: a change after acceptance is its own kind of work.
  const counted = sent.filter((r) => !r.isChange && r.before > 0);

  // Preliminary and measured apart (Albert, 2026-12-01: "preliminaries tend ot be shorter; while measured tend to be longer
  // to setup"): `people` is everyone across both, `peopleByBasis` the same figures for each type on its own.
  const people = personStats(counted, drafts);
  const bases = [...new Set([...counted, ...drafts].map(basisOf))].sort(byBasis);
  const peopleByBasis = bases.map((basis) => ({ basis, people: personStats(counted.filter((r) => basisOf(r) === basis), drafts.filter((r) => basisOf(r) === basis)) }));
  const medianByBasis = bases.map((basis) => ({ basis, sent: counted.filter((r) => basisOf(r) === basis).length, median: median(counted.filter((r) => basisOf(r) === basis).map((r) => r.before)) }));

  const bands = [...new Set(counted.map(basisOf))].sort(byBasis).map((basis) => ({
    basis,
    rows: BANDS.map((band, i) => {
      const lo = i ? BANDS[i - 1].under : 0;
      const inBand = counted.filter((r) => basisOf(r) === basis && r.before >= lo && r.before < band.under);
      return {
        label: band.label,
        sent: inBand.length,
        revised: inBand.filter((r) => r.revisedInDays !== null).length,
        changed: inBand.filter((r) => r.changes > 0).length,
        won: inBand.filter((r) => r.outcome === "won").length,
        lost: inBand.filter((r) => r.outcome === "lost").length,
        medianCustomer: median(inBand.filter((r) => r.customer.visits).map((r) => r.customer.minutes)),
      };
    }),
  }));

  // The customer's time against how the quote turned out: one figure per quote, its most-read version.
  const bestPerQuote = new Map<string, TimeRow>();
  for (const r of sent) {
    if (!r.customer.visits || !r.quoteId) continue;
    const was = bestPerQuote.get(r.quoteId);
    if (!was || r.customer.minutes > was.customer.minutes) bestPerQuote.set(r.quoteId, r);
  }
  const customerByOutcome = (["won", "lost", "open"] as const).map((outcome) => {
    const xs = [...bestPerQuote.values()].filter((r) => r.outcome === outcome).map((r) => r.customer.minutes);
    return { outcome, quotes: xs.length, medianMinutes: median(xs) };
  });

  return { since: since ? since.slice(0, 10) : null, sent, drafts, people, peopleByBasis, medianByBasis, bands, customerByOutcome };
}

/** A version's type as the page groups it: Measured, Preliminary, or Other when it has none. */
export const basisOf = (r: Pick<TimeRow, "basis">): string => r.basis ?? "Other";
const BASIS_ORDER = ["Measured", "Preliminary"];
const byBasis = (a: string, b: string) => (BASIS_ORDER.indexOf(a) + 1 || 9) - (BASIS_ORDER.indexOf(b) + 1 || 9) || a.localeCompare(b);

/** Per person, from sent versions with time before sending and drafts still being worked on. */
function personStats(counted: TimeRow[], drafts: TimeRow[]): PersonStat[] {
  const perPerson = new Map<string, { name: string; befores: number[]; sittings: number[]; revised: number; won: number; lost: number; drafting: number }>();
  const of = (email: string, name: string) => {
    if (!perPerson.has(email)) perPerson.set(email, { name, befores: [], sittings: [], revised: 0, won: 0, lost: 0, drafting: 0 });
    return perPerson.get(email) as NonNullable<ReturnType<typeof perPerson.get>>;
  };
  for (const r of counted)
    for (const p of r.people.filter((x) => x.before > 0)) {
      const s = of(p.email, p.name);
      s.befores.push(p.before);
      s.sittings.push(p.sittings);
      if (r.revisedInDays !== null) s.revised++;
      if (r.outcome === "won") s.won++;
      if (r.outcome === "lost") s.lost++;
    }
  for (const r of drafts) for (const p of r.people) of(p.email, p.name).drafting += p.before;
  return [...perPerson.entries()]
    .map(([email, s]) => ({
      name: s.name,
      email,
      sent: s.befores.length,
      medianBefore: median(s.befores),
      medianSittings: median(s.sittings),
      totalBefore: Math.round(s.befores.reduce((a, b) => a + b, 0) * 10) / 10,
      revised: s.revised,
      won: s.won,
      lost: s.lost,
      drafting: Math.round(s.drafting * 10) / 10,
    }))
    .sort((a, b) => b.sent - a.sent || a.name.localeCompare(b.name));
}
