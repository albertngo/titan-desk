import { VERSION } from "@/lib/airtable/fields";
import type { SavePlan } from "./savePlan";

/**
 * Who worked on a version, and when (Albert, 2026-10-22: "editing and saving should also have a
 * history of the person working on the file at that time"). Pure; tested in tests/history.test.ts.
 *
 * Quote Versions carries Created By (app), Last Edited By, Last Edited At and an append-only
 * Edit Log, one line per save or send:
 *
 *   2026-10-22 14:05 · albert@titanfloors.ca · saved: 2 lines changed, 1 line added
 *
 * Airtable's own "last modified by" would name the app's token for every write, so the app
 * records the signed-in person itself, in the same update as the save.
 */

/** The signed-in person: the Microsoft account's email, and its display name when the sign-in carried one. */
export type Person = { email: string; name: string | null };

const LOG_LINES_KEPT = 300;

/** "2026-10-22 14:05", Toronto. */
export function stamp(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${p("year")}-${p("month")}-${p("day")} ${p("hour") === "24" ? "00" : p("hour")}:${p("minute")}`;
}

/**
 * What a line adds about how it was made (2026-12-12): " (via Claude)" while a Claude connector call runs, set by
 * src/lib/mcp/acting.ts on the server; "" everywhere else, so this file stays pure.
 */
let logMark: () => string = () => "";
export function setLogMark(fn: () => string): void {
  logMark = fn;
}

export function logLine(now: Date, who: string, what: string): string {
  return `${stamp(now)} · ${who} · ${(what + logMark()).replace(/\s+/g, " ").trim()}`;
}

/** The log with a line added at the end; the oldest lines go once it is very long, never the newest. */
export function appendLog(existing: string | null | undefined, line: string): string {
  const lines = (existing ?? "").split("\n").map((l) => l.trimEnd()).filter(Boolean);
  lines.push(line);
  return lines.slice(-LOG_LINES_KEPT).join("\n");
}

/** Newest first, for the page. */
export function logEntries(log: string | null | undefined): { when: string; who: string; what: string }[] {
  return (log ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [when, who, ...rest] = l.split(" · ");
      return rest.length ? { when, who, what: rest.join(" · ") } : { when: "", who: "", what: l };
    })
    .reverse();
}

/** "2 lines changed, 1 line added, 1 option removed": what a save plan does, for its log line. */
export function describePlan(plan: SavePlan): string {
  const n = (count: number, noun: string, verb: string) => (count ? [`${count} ${noun}${count === 1 ? "" : "s"} ${verb}`] : []);
  const parts = [
    ...n(plan.updateLines.length, "line", "changed"),
    ...n(plan.createLines.length, "line", "added"),
    ...n(plan.detachLines.length, "line", "removed"),
    ...n(plan.updateOptions.length, "option", "changed"),
    ...n(plan.createOptions.length, "option", "added"),
    ...n(plan.detachOptions.length, "option", "removed"),
  ];
  const { [VERSION.paymentSchedule]: schedule, ...terms } = plan.version;
  if (Object.keys(terms).length) parts.push("terms changed");
  if (schedule !== undefined) parts.push("payment schedule changed");
  return parts.join(", ") || "nothing changed";
}

/** The fields every save or send writes beside its own: who, when, and the log with this line on the end. */
export function authorFields(person: Person, now: Date, what: string, existingLog: string | null | undefined, created = false): Record<string, unknown> {
  return {
    ...(created ? { [VERSION.createdBy]: person.email } : {}),
    [VERSION.lastEditedBy]: person.email,
    [VERSION.lastEditedAt]: now.toISOString(),
    [VERSION.editLog]: appendLog(existingLog, logLine(now, person.email, what)),
  };
}

/** How an autosave's Edit Log line starts (2026-11-05). */
export const AUTOSAVE_WORDS = "autosaved";

/** Autosaves by one person less than this far apart are one sitting, with one Edit Log line. */
export const SITTING_MINUTES = 15;

/**
 * Whether an autosave writes its own Edit Log line (Albert, 2026-11-05: autosave without a line for
 * every few seconds of typing). It does unless the newest line is an autosave by the same person and
 * they last edited the version under `SITTING_MINUTES` ago; Last Edited At moves on every save, so a
 * sitting lasts while they keep working. A Save, a send or anyone else in between starts a new line.
 */
export function autosaveWritesLine(v: { lastEditedBy?: string | null; lastEditedAt?: string | null; editLog?: string | null }, person: Person, now: Date): boolean {
  const me = person.email.trim().toLowerCase();
  const newest = logEntries(v.editLog)[0];
  if (!newest || newest.who.trim().toLowerCase() !== me || !newest.what.startsWith(AUTOSAVE_WORDS)) return true;
  if ((v.lastEditedBy ?? "").trim().toLowerCase() !== me) return true;
  const at = v.lastEditedAt ? Date.parse(v.lastEditedAt) : NaN;
  const gap = now.getTime() - at;
  return !(Number.isFinite(gap) && gap >= 0 && gap < SITTING_MINUTES * 60_000);
}

/** "Albert", from the sign-in's display name, else from the address ("albert@…" → "Albert"); null for a shared box like info@. */
/**
 * Shared mailboxes that sign as a person (Albert, 2026-11-04: "the Front Desk (info@titanfloors.ca)
 * email's first name is 'Joey'"). Checked before the sign-in's display name, which for a shared box
 * is the box's name, not the person answering it.
 */
export const SHARED_MAILBOX_NAMES: Readonly<Record<string, string>> = { "info@titanfloors.ca": "Joey" };

export function firstNameOf(person: Person): string | null {
  const shared = SHARED_MAILBOX_NAMES[person.email.trim().toLowerCase()];
  if (shared) return shared;
  const fromName = (person.name ?? "").trim().split(/\s+/)[0];
  if (fromName && /^[\p{L}][\p{L}'’-]*$/u.test(fromName)) return fromName;
  const local = person.email.split("@")[0]?.split(/[._-]/)[0] ?? "";
  if (!/^[a-z]{2,}$/i.test(local) || /^(info|sales|office|hello|admin|quotes?|front ?desk|support|team)$/i.test(local)) return null;
  return local[0].toUpperCase() + local.slice(1).toLowerCase();
}
