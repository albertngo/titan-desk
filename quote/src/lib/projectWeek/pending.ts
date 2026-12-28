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

/** The details line when something is waiting to be sent, or null when the installer is up to date. */
export function pendingDetails(p: PendingInput, now: Date): string | null {
  const first = p.changes === null;
  if (first ? p.jobs === 0 : p.changes!.length === 0) return null;
  // Someone never texted and with no channel isn't on Project Week by text at all.
  if (first && !p.hasChannel) return null;
  const at = p.hasChannel ? nextAutoSend(p, now) : null;
  // Nothing on their page and no text due: neither a button nor a schedule would send anything.
  if (!at && p.jobs === 0 && p.ready === 0) return null;
  const what = first ? "First text" : p.changes!.join(", ");
  if (at) return `Sends automatically ${at}. ${what}.`;
  return `${p.hasChannel ? "No automatic text is due. Press Send Project Week to send it" : "Won't send: no Project Week Channels set"}. ${what}.`;
}

type RowNow = { sendStatus?: string | null; sendDetails?: string | null; lastSentOn?: string | null };

/**
 * What to change on the row, or null when it already says so. Sending..... and Needs Manual are never touched: a run or
 * a person moves those on.
 */
export function rowUpdate(row: RowNow, details: string | null): { status: string | null; details: string } | null {
  if (row.sendStatus === "Sending....." || row.sendStatus === "Needs Manual") return null;
  const status = details ? UPDATES : row.sendStatus === UPDATES ? (row.lastSentOn ? "Sent Successfully" : "Nothing to Send") : null;
  const change = status !== null && status !== row.sendStatus ? status : null;
  if (!change && (row.sendDetails ?? "") === (details ?? "")) return null;
  return { status: change, details: details ?? "" };
}
