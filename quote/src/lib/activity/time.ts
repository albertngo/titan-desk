/**
 * Time spent on a quote (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-time-tracking-customer-and-staff):
 * "how long per staff spends on each quote before sending it out. To understand how long a quote takes, if it is rushed
 * or not. And whether mistakes come out because of it", and how long the customer spends on their link. Pure; tested
 * in tests/time.test.ts. Stored on Quote Versions as JSON for Albert to read or ask about later; since 2026-12-01 shown on
 * his Time on quotes page alone (src/lib/activity/timeReport.ts), and on no screen staff see.
 *
 * Only active time counts: the page on screen, and someone moving, scrolling or typing in the last few minutes
 * (`IDLE_AFTER_SECONDS`), so a tab left open overnight adds nothing.
 *
 * - The customer (Customer View Time, Customer Minutes Viewed): one entry per visit (a page load), its seconds and the
 *   seconds each option was open on screen, by option index in the frozen copy. The page reports running totals for its
 *   visit, so a report that arrives twice or late never counts twice: the larger figure stands.
 * - Staff (Quote Versions → Staff Time, Staff Minutes Before Send): per signed-in email, seconds while the version was a Draft (before it
 *   was sent) and after, how many sittings (a gap of `SITTING_GAP_MINUTES` starts a new one), first and last active.
 *   The editor reports what it counted since its last report, so each report adds.
 */

/** No movement, scroll or key for this long and the clock stops until the next one. */
export const IDLE_AFTER_SECONDS = 180;
/** A gap this long between staff reports starts a new sitting. */
export const SITTING_GAP_MINUTES = 15;
/** The customer page reports at most this often while it is counting, and again when it is hidden or closed. */
export const CUSTOMER_REPORT_SECONDS = 30;
/** The editor reports this often while it is counting, and again when it is hidden. */
export const STAFF_REPORT_SECONDS = 60;

const VISITS_KEPT = 100;
/** One report can't claim more than this: a visit of 12 hours, or 10 minutes from the editor. */
const MAX_VISIT_SECONDS = 12 * 3600;
const MAX_STAFF_REPORT_SECONDS = 600;
const VISIT_ID = /^[A-Za-z0-9]{6,32}$/;
const TOKEN = /^[A-Za-z0-9]{32}$/;

const whole = (v: unknown, max: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), max) : null);
const minutes = (seconds: number) => Math.round((seconds / 60) * 10) / 10;

/* ---------- the customer ---------- */

export type TimeReport = { token: string; visit: string; seconds: number; options: Record<string, number> };

/** A time report from the customer's page: {token, visit, seconds, options: {index: seconds}}. Anything else is refused. */
export function parseTimeReport(raw: unknown): TimeReport | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.token !== "string" || !TOKEN.test(r.token)) return null;
  if (typeof r.visit !== "string" || !VISIT_ID.test(r.visit)) return null;
  const seconds = whole(r.seconds, MAX_VISIT_SECONDS);
  if (seconds === null || seconds < 1) return null;
  const options: Record<string, number> = {};
  if (r.options && typeof r.options === "object") {
    for (const [k, v] of Object.entries(r.options as Record<string, unknown>).slice(0, 40)) {
      const s = whole(v, seconds);
      if (/^\d{1,2}$/.test(k) && s !== null && s > 0) options[k] = s;
    }
  }
  return { token: r.token, visit: r.visit, seconds, options };
}

export type Visit = { id: string; at: string; last: string; device: string; s: number; o: Record<string, number> };
export type ViewTime = { visits: Visit[] };

export function readViewTime(raw: string | null | undefined): ViewTime {
  try {
    const v = JSON.parse(raw ?? "") as ViewTime;
    return v && Array.isArray(v.visits) ? { visits: v.visits.filter((x) => x && typeof x.id === "string" && typeof x.s === "number") } : { visits: [] };
  } catch {
    return { visits: [] };
  }
}

/** The version's view time after one report, and its total in minutes. */
export function applyViewTime(raw: string | null | undefined, report: Omit<TimeReport, "token">, device: string, now: Date): { json: string; minutes: number } {
  const v = readViewTime(raw);
  const at = now.toISOString();
  const was = v.visits.find((x) => x.id === report.visit);
  const o: Record<string, number> = { ...(was?.o ?? {}) };
  for (const [k, s] of Object.entries(report.options)) o[k] = Math.max(o[k] ?? 0, s);
  const visit: Visit = { id: report.visit, at: was?.at ?? at, last: at, device: was?.device ?? device, s: Math.max(was?.s ?? 0, report.seconds), o };
  const visits = (was ? v.visits.map((x) => (x.id === visit.id ? visit : x)) : [...v.visits, visit]).slice(-VISITS_KEPT);
  return { json: JSON.stringify({ visits }), minutes: minutes(visits.reduce((a, x) => a + x.s, 0)) };
}

/* ---------- staff ---------- */

export type PersonTime = { draft: number; after: number; sittings: number; first: string; last: string };
export type StaffTime = { people: Record<string, PersonTime> };

export function readStaffTime(raw: string | null | undefined): StaffTime {
  try {
    const v = JSON.parse(raw ?? "") as StaffTime;
    return v && v.people && typeof v.people === "object" ? { people: v.people } : { people: {} };
  } catch {
    return { people: {} };
  }
}

/** Seconds the editor says it counted, as the server will trust them: whole, 1 to 600. Null = nothing to record. */
export const staffSeconds = (v: unknown): number | null => {
  const s = whole(v, MAX_STAFF_REPORT_SECONDS);
  return s !== null && s >= 1 ? s : null;
};

/**
 * The version's staff time after one report from `email`. `draft` is whether the version is still a Draft (not sent):
 * that time is "before sending". Also the minutes before sending, all staff together.
 */
export function addStaffTime(raw: string | null | undefined, email: string, seconds: number, draft: boolean, now: Date): { json: string; minutesBeforeSend: number } {
  const t = readStaffTime(raw);
  const at = now.toISOString();
  const was = t.people[email];
  const gap = was ? now.getTime() - Date.parse(was.last) : Infinity;
  const p: PersonTime = {
    draft: (was?.draft ?? 0) + (draft ? seconds : 0),
    after: (was?.after ?? 0) + (draft ? 0 : seconds),
    sittings: (was?.sittings ?? 0) + (!(gap < SITTING_GAP_MINUTES * 60_000) ? 1 : 0),
    first: was?.first ?? at,
    last: at,
  };
  const people = { ...t.people, [email]: p };
  return { json: JSON.stringify({ people }), minutesBeforeSend: minutes(Object.values(people).reduce((a, x) => a + (x.draft ?? 0), 0)) };
}
