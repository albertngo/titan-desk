import { needsHeadsUp, torontoClock, type Snapshot } from "./changes";
import { dayLabel, torontoToday } from "./model";

/**
 * Updates not sent yet (Albert, 2026-12-28: "a status… if there are updates unsent to the contractor", "the status saying
 * 'updates available'", "the details will say when it will be sent out auto"; vault
 * `05_decisions/2026-12-28-project-week-updates-available`). Works out what an installer's Titan Team row should say from
 * the same comparison the texts use, so the row and the next text can't disagree. Pure; `pendingSync.ts` writes it.
 */

export const UPDATES = "Updates Available";

/** The automatic sends (quote/vercel.json): the heads-up at :35 from 8 am to 6 pm, Friday's at 3:05 pm, Toronto. */
const HEADS_UP = { minute: 35, from: 8, to: 18 };
const FRIDAY = { hour: 15, minute: 5 };

const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** The text lands about five minutes after the run starts: the pages are built, then it waits for them (settle.ts). */
const LAG = 5;
const clockLabel = (hour: number, minute: number) => `${hour % 12 || 12}:${String(minute + LAG).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;

export type PendingInput = {
  prev: Snapshot | null;
  snap: Snapshot;
  /** `changesSince()`, or null before a first live text. */
  changes: string[] | null;
  jobs: number;
  ready: number;
  hasChannel: boolean;
  lastSentOn: string | null;
};

/** When the next automatic text to this person goes, or null when none would. */
export function nextAutoSend(p: PendingInput, now: Date): string | null {
  const today = torontoToday(now);
  const { weekday, hour } = torontoClock(now);
  const minute = now.getUTCMinutes();
  const before = (h: number, m: number) => hour < h || (hour === h && minute < m);
  for (let n = 0; n <= 7; n++) {
    const day = plusDays(today, n);
    const friday = ((weekday - 1 + n) % 7) + 1 === 5 && p.jobs > 0 && (n > 0 || before(FRIDAY.hour, FRIDAY.minute));
    let headsUp: number | null = null;
    if (p.prev && p.lastSentOn !== day && needsHeadsUp(p.prev, p.snap, day)) {
      const next = n > 0 ? HEADS_UP.from : Math.max(HEADS_UP.from, minute < HEADS_UP.minute ? hour : hour + 1);
      if (next <= HEADS_UP.to) headsUp = next;
    }
    if (headsUp !== null && (!friday || headsUp < FRIDAY.hour)) return `${dayLabel(day)}, about ${clockLabel(headsUp, HEADS_UP.minute)}`;
    if (friday) return `${dayLabel(day)}, about ${clockLabel(FRIDAY.hour, FRIDAY.minute)}`;
  }
  return null;
}

/** What a row's details line says when nothing is waiting (Albert, 2026-12-28: "should the details say nothing new"). */
export const NOTHING_NEW = "Nothing new since the last text.";
export const NO_JOBS = "Nothing to send: no upcoming jobs.";
export const NO_CHANNELS = "Won't send: no Project Week Channels set.";
export const DIDNT_GO = "Didn't go out. The reason is in the Dispatch Log on this person's page.";

export type Details = { pending: boolean; text: string };

/** The details line, and whether something is waiting to be sent. */
export function pendingDetails(p: PendingInput, now: Date): Details {
  const first = p.changes === null;
  const calm = (text: string): Details => ({ pending: false, text });
  // Someone never texted and with no channel isn't on Project Week by text at all.
  if (first && !p.hasChannel) return calm(NO_CHANNELS);
  if (first && p.jobs === 0) return calm(NO_JOBS);
  if (!first && p.changes!.length === 0) return calm(NOTHING_NEW);
  const at = p.hasChannel ? nextAutoSend(p, now) : null;
  // Nothing on their page and no text due: neither a button nor a schedule would send anything.
  if (!at && p.jobs === 0 && p.ready === 0) return calm(NO_JOBS);
  const what = first ? "First text" : p.changes!.join(", ");
  if (at) return { pending: true, text: `Sends automatically ${at}. ${what}.` };
  return { pending: true, text: `${p.hasChannel ? "No automatic text is due. Press Send Project Week to send it." : NO_CHANNELS} ${what}.` };
}

type RowNow = { sendStatus?: string | null; sendDetails?: string | null; lastSentOn?: string | null };

/**
 * What to change on the row, or null when it already says so. Sending..... is never touched, and a Needs Manual stays
 * until a person or a run moves it on; its details say where the reason is.
 */
export function rowUpdate(row: RowNow, want: Details): { status: string | null; details: string } | null {
  if (row.sendStatus === "Sending.....") return null;
  const manual = row.sendStatus === "Needs Manual";
  const details = manual ? DIDNT_GO : want.text;
  const status = manual ? null : want.pending ? UPDATES : row.sendStatus === UPDATES ? (row.lastSentOn ? "Sent Successfully" : "Nothing to Send") : null;
  const change = status !== null && status !== row.sendStatus ? status : null;
  return !change && (row.sendDetails ?? "") === details ? null : { status: change, details };
}
