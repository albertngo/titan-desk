import "server-only";
import { listRecords } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { requireQuoter } from "@/lib/auth";
import { calendarEvents, ghlConfigured } from "@/lib/ghl/client";
import { BOOKING_CALENDAR_IDS } from "@/lib/ghl/ids";
import { apptsByContact, retryableGhl, settleAsks, type ApptEvent, type QuoteAppts } from "./appts";
import { torontoDay } from "./group";
import { str } from "./values";

/**
 * Appointments on All quotes (Albert, 2026-11-26). Read only: the in-home and in-store booking calendars from a year
 * back to four months ahead, matched to each quote by its GHL contact. Asked by the list after it has drawn, so a slow
 * GHL never holds the page; kept five minutes so moving about the app doesn't ask again.
 *
 * Since 2026-12-06 (vault 05_decisions/2026-12-06-quote-list-won-count-and-ghl-appointments) the windows go a few at a
 * time with one retry each, a read missing a few windows still shows what came back (with a note), and when GHL doesn't
 * answer at all the last complete read is shown, marked with its age. Retry asks again, past the five minutes.
 */

const BACK_DAYS = 365;
const AHEAD_DAYS = 120;
/** GHL is asked in windows this long, both calendars side by side. */
const WINDOW_DAYS = 60;
const KEEP_MS = 5 * 60_000;
/** How many windows are asked at once, and the wait before a window's one retry. */
const AT_ONCE = 6;
const RETRY_WAIT_MS = 1_500;

export type QuoteApptsResult = { ok: true; byQuote: Record<string, QuoteAppts>; today: string; note?: string } | { ok: false; message: string };

/** The last read that had every window. */
let kept: { at: number; events: ApptEvent[] } | null = null;

const minutesAgo = (at: number) => {
  const m = Math.max(1, Math.round((Date.now() - at) / 60_000));
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

async function readEvents(now: Date, fresh: boolean): Promise<{ events: ApptEvent[]; note?: string }> {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return { events: kept.events };
  const day = 86_400_000;
  const from = now.getTime() - BACK_DAYS * day;
  const to = now.getTime() + AHEAD_DAYS * day;
  const asks: (() => Promise<ApptEvent[]>)[] = [];
  for (let a = from; a < to; a += WINDOW_DAYS * day) {
    const b = Math.min(a + WINDOW_DAYS * day, to);
    for (const cal of [BOOKING_CALENDAR_IDS.inHome, BOOKING_CALENDAR_IDS.inStore]) asks.push(() => calendarEvents(cal, new Date(a), new Date(b)));
  }
  const r = await settleAsks(asks, { concurrency: AT_ONCE, retryable: retryableGhl, wait: () => new Promise((ok) => setTimeout(ok, RETRY_WAIT_MS)) });
  // A visit on a window's edge can come back twice; the same visit counts once either way.
  const events = r.results.flat();
  if (r.failed === 0) {
    kept = { at: Date.now(), events };
    return { events };
  }
  console.error(`quoteAppointments: ${r.failed} of ${asks.length} calendar windows failed`, r.lastError);
  if (r.results.length > 0) return { events, note: "Some appointments may be missing: GHL didn't answer for part of the year." };
  if (kept) return { events: kept.events, note: `GHL didn't answer, so these are from ${minutesAgo(kept.at)}.` };
  throw r.lastError ?? new Error("GHL calendars couldn't be read");
}

export async function quoteAppointments({ fresh = false }: { fresh?: boolean } = {}): Promise<QuoteApptsResult> {
  await requireQuoter();
  if (!ghlConfigured()) return { ok: false, message: "GHL isn't set up here, so appointments can't be shown." };
  const now = new Date();
  let read: { events: ApptEvent[]; note?: string };
  try {
    read = await readEvents(now, fresh);
  } catch (e) {
    console.error("quoteAppointments calendars", e);
    return { ok: false, message: "Appointments couldn't be read from GHL. Try again in a moment." };
  }
  const byContact = apptsByContact(read.events, now, torontoDay, BOOKING_CALENDAR_IDS);
  const quotes = await listRecords(T.quotes, { fields: [QUOTE.ghlContactId] });
  const byQuote: Record<string, QuoteAppts> = {};
  for (const q of quotes) {
    const a = byContact.get(str(q.fields[QUOTE.ghlContactId]) ?? "");
    if (a) byQuote[q.id] = a;
  }
  return { ok: true, byQuote, today: torontoDay(now), ...(read.note ? { note: read.note } : {}) };
}
