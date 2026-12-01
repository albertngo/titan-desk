/**
 * The front page's money and follow-up (Albert, 2026-11-07: "Build value, follow up filter and summary
 * strip"). Pure, no I/O. What a quote is worth and which sent quotes want a nudge are decided in
 * group.ts (the list sorts and filters on them); this words the Value column and adds up the strip.
 *
 * Money is in dollars, as Airtable's option Total formula gives it (the same number the customer sees).
 * Margin and cost never reach the list: only what the customer is quoted.
 */
import { followUpReasons, inFilter, quoteValue, torontoDay, valueAmount, type QuoteGroup, type QuoteValue } from "./group";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "$9,640"; "$12.4k" when `short` (ranges and the strip). */
export function money(n: number, short = false): string {
  if (short && Math.abs(n) >= 1000) {
    const k = n / 1000;
    return `$${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `$${Math.round(n).toLocaleString("en-CA")}`;
}

/** The Value column's words: the headline and the quiet line under it. */
export function valueWords(v: QuoteValue | null): { main: string; sub: string | null; title: string } | null {
  if (!v) return null;
  if (v.kind === "contract") return { main: money(v.total), sub: "Contract", title: `Contract total ${money(v.total)}` };
  const opts = `${v.options} option${v.options === 1 ? "" : "s"}`;
  if (v.low === v.high) return { main: money(v.likely), sub: v.options > 1 ? opts : null, title: `${opts}, ${money(v.likely)}` };
  return {
    main: `${money(v.low, true)}–${money(v.high, true)}`,
    sub: v.recommended ? `Rec. ${money(v.likely, true)}` : opts,
    title: `${opts}: ${money(v.low)} to ${money(v.high)}${v.recommended ? `, recommended ${money(v.likely)}` : ""}`,
  };
}

// ---------- periods (2026-12-01) ----------

/**
 * The strip's period (Albert, 2026-12-01: "more of a history in the card with Accepted in ___ and out with customers…
 * a filter showing by month, week, etc"). A calendar week (Monday first), month, quarter or year in Toronto days, or
 * all time; `back` steps into the past (0 is the current one).
 */
export type PeriodUnit = "week" | "month" | "quarter" | "year" | "all";
export const PERIOD_UNITS: { key: PeriodUnit; label: string }[] = [
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" },
  { key: "year", label: "Year" },
  { key: "all", label: "All time" },
];
export const isPeriodUnit = (v: unknown): v is PeriodUnit => PERIOD_UNITS.some((u) => u.key === v);

/** `start` is its first Toronto day and `end` the day after its last (YYYY-MM-DD, so plain string order works). */
export type Period = { unit: PeriodUnit; back: number; start: string; end: string };

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
const DAY = 86_400_000;
const monthStart = (y: number, m0: number) => ymd(Date.UTC(y, m0, 1));

/** The period `back` steps before the one holding `today` (a Toronto day). */
export function periodOf(unit: PeriodUnit, today: string, back = 0): Period {
  const [y, m, d] = today.split("-").map(Number);
  const b = Math.max(0, Math.floor(back));
  switch (unit) {
    case "week": {
      const t = Date.UTC(y, m - 1, d);
      const dow = (new Date(t).getUTCDay() + 6) % 7;
      const s = t - (dow + 7 * b) * DAY;
      return { unit, back: b, start: ymd(s), end: ymd(s + 7 * DAY) };
    }
    case "month":
      return { unit, back: b, start: monthStart(y, m - 1 - b), end: monthStart(y, m - b) };
    case "quarter": {
      const q0 = Math.floor((m - 1) / 3) * 3 - 3 * b;
      return { unit, back: b, start: monthStart(y, q0), end: monthStart(y, q0 + 3) };
    }
    case "year":
      return { unit, back: b, start: `${y - b}-01-01`, end: `${y - b + 1}-01-01` };
    case "all":
      return { unit, back: 0, start: "0000-01-01", end: "9999-12-31" };
  }
}

export const inPeriod = (day: string | null | undefined, p: Period): boolean => Boolean(day) && (p.unit === "all" || (day! >= p.start && day! < p.end));

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)} ${Number(day.slice(8, 10))}`;

/**
 * A period in words: `title` for the picker ("November 2026", "Nov 30 – Dec 6"), `short` under a bar ("Nov", "Q4"),
 * and `phrase` after a verb ("this week", "in November", "in Q3 2025", "" for all time). The year shows only when it
 * isn't this one.
 */
export function periodWords(p: Period, today: string): { title: string; short: string; phrase: string } {
  const year = p.start.slice(0, 4);
  const thisYear = year === today.slice(0, 4);
  switch (p.unit) {
    case "week": {
      const last = ymd(Date.parse(p.end) - DAY);
      const range = `${shortDay(p.start)} – ${shortDay(last)}${thisYear ? "" : `, ${year}`}`;
      const phrase = p.back === 0 ? "this week" : p.back === 1 ? "last week" : `in the week of ${shortDay(p.start)}${thisYear ? "" : `, ${year}`}`;
      return { title: range, short: shortDay(p.start), phrase };
    }
    case "month": {
      const name = MONTHS[Number(p.start.slice(5, 7)) - 1];
      return { title: `${name} ${year}`, short: name.slice(0, 3), phrase: `in ${name}${thisYear ? "" : ` ${year}`}` };
    }
    case "quarter": {
      const q = `Q${Math.floor((Number(p.start.slice(5, 7)) - 1) / 3) + 1}`;
      return { title: `${q} ${year}`, short: q, phrase: `in ${q}${thisYear ? "" : ` ${year}`}` };
    }
    case "year":
      return { title: year, short: year, phrase: `in ${year}` };
    case "all":
      return { title: "All time", short: "All", phrase: "" };
  }
}

// ---------- the summary strip ----------

/** When a quote's current version went out, and when the customer said yes (Toronto days), as the strip counts them. */
export const sentDay = (g: QuoteGroup): string | null => (g.versions[0]?.sentAt ? torontoDay(g.versions[0].sentAt) : null);
export function yesDay(g: QuoteGroup): string | null {
  const yes = g.versions.find((v) => v.acceptedAt && (v.status === "Accepted" || v.status === "Won"));
  return yes?.acceptedAt ? torontoDay(yes.acceptedAt) : null;
}

/** Still out with the customer (the Sent filter) and sent in the period; all time is every one out. */
export const outIn = (g: QuoteGroup, p: Period): boolean => inFilter(g, "sent") && (p.unit === "all" || inPeriod(sentDay(g), p));
/** Said yes in the period, whatever happened after (Accepted, Won or Complete); a cancelled one (Lost) never counts. */
export const yesIn = (g: QuoteGroup, p: Period): boolean => inPeriod(yesDay(g), p);

export type Tally = { count: number; value: number; unpriced: number };
const tally = (gs: QuoteGroup[]): Tally => {
  const t: Tally = { count: 0, value: 0, unpriced: 0 };
  for (const g of gs) {
    t.count++;
    const n = valueAmount(quoteValue(g));
    if (n == null) t.unpriced++;
    else t.value += n;
  }
  t.value = round2(t.value);
  return t;
};

export type Pulse = {
  /** Sent and waiting on the customer (the Sent filter) and sent in the period: how many, their likely value, and how many have no price. */
  out: Tally;
  /** Every quote out with customers now, whatever the period. */
  outAll: Tally;
  followUp: number;
  /** Quotes the customer said yes to in the period, and what they are worth. */
  accepted: Tally;
  linking: number;
};

/** The strip's numbers, over every quote (the search and filter never change them). The period defaults to this month. */
export function pulse(groups: QuoteGroup[], now: Date, period: Period = periodOf("month", torontoDay(now))): Pulse {
  return {
    out: tally(groups.filter((g) => outIn(g, period))),
    outAll: tally(groups.filter((g) => inFilter(g, "sent"))),
    followUp: groups.filter((g) => followUpReasons(g, now).length > 0).length,
    accepted: tally(groups.filter((g) => yesIn(g, period))),
    linking: groups.filter((g) => inFilter(g, "linking")).length,
  };
}

/**
 * The cards' history: the `n` periods of `unit` ending `back` steps ago, oldest first, with what was sent then and is
 * still out, and what was accepted then. All time has no steps of its own, so it reads by month.
 */
export function history(groups: QuoteGroup[], unit: PeriodUnit, today: string, back = 0, n = 6): { period: Period; out: Tally; accepted: Tally }[] {
  const u: PeriodUnit = unit === "all" ? "month" : unit;
  const b = unit === "all" ? 0 : back;
  return Array.from({ length: n }, (_, i) => {
    const period = periodOf(u, today, b + n - 1 - i);
    return { period, out: tally(groups.filter((g) => outIn(g, period))), accepted: tally(groups.filter((g) => yesIn(g, period))) };
  });
}
