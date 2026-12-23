/**
 * The staff list's backup copy (Albert, 2026-12-23: "Keep a backup copy"; vault
 * `05_decisions/2026-12-23-quote-staff-list-backup-copy`). Pure: no fetch, no secrets, so it is tested on its own.
 *
 * Staff Roles and the playbook stay in Notion, where Albert edits them. Every time the connector reads them there, the
 * app keeps the last good copy in an App Settings row (`src/lib/staff/backupStore.ts`). When Notion can't be read, the
 * copy answers instead, so a moved page or an expired key doesn't stop quote changes through Claude. A paused person in
 * the copy stays paused. A copy older than `BACKUP_MAX_AGE_MS` is refused and the list fails closed, as it always did.
 */

import { ROLES, slugOf, type PageKey, type Role, type StaffEntry } from "./playbook";

/** How old a copy may be and still answer for Notion: seven days, long enough to cover a weekend and a fix. */
export const BACKUP_MAX_AGE_MS = 7 * 24 * 3_600_000;
/** An unchanged list is saved again after this long, so the copy's date shows Notion was read recently. */
export const BACKUP_REFRESH_MS = 6 * 3_600_000;
/** The longest page text kept; Airtable's long text holds 100,000 characters and `blocksToText` stops at 20,000. */
const MAX_TEXT = 20_000;

export const ROLES_KEY = "staffBackup.roles";
export const pageBackupKey = (k: PageKey) => `staffBackup.page.${k}`;
/** The only App Settings keys the backup may write (checked again in the Airtable client). */
export const BACKUP_KEY = /^staffBackup\.(roles|page\.(all|office|pm|admin))$/;

const HEX32 = /^[0-9a-f]{32}$/i;

export function encodeRoles(entries: StaffEntry[], at: Date): string {
  return JSON.stringify({ v: 1, at: at.toISOString(), entries });
}

/** A saved copy → its entries and date, or null when it is missing or not in the shape the app wrote. */
export function decodeRoles(raw: unknown): { at: Date; entries: StaffEntry[] } | null {
  const j = parse(raw);
  if (!j || !Array.isArray(j.entries)) return null;
  const entries: StaffEntry[] = [];
  for (const x of j.entries as Record<string, unknown>[]) {
    if (!x || typeof x !== "object") return null;
    const email = typeof x.email === "string" ? x.email.trim().toLowerCase() : "";
    const slug = typeof x.slug === "string" ? x.slug : "";
    const role = x.role as Role;
    const teamId = x.teamId === null || (typeof x.teamId === "string" && HEX32.test(x.teamId)) ? (x.teamId as string | null) : undefined;
    // One bad row and the whole copy is refused: a half-read copy could leave a paused person out.
    if (!email.includes("@") || slugOf(slug) !== slug || !ROLES.includes(role) || typeof x.paused !== "boolean" || teamId === undefined) return null;
    entries.push({ email, slug, role, paused: x.paused, teamId });
  }
  return { at: j.at, entries };
}

export function encodePage(text: string, at: Date): string {
  return JSON.stringify({ v: 1, at: at.toISOString(), text: text.slice(0, MAX_TEXT) });
}

export function decodePage(raw: unknown): { at: Date; text: string } | null {
  const j = parse(raw);
  return j && typeof j.text === "string" ? { at: j.at, text: j.text.slice(0, MAX_TEXT) } : null;
}

function parse(raw: unknown): ({ at: Date } & Record<string, unknown>) | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    if (!j || j.v !== 1 || typeof j.at !== "string") return null;
    const at = new Date(j.at);
    return Number.isNaN(at.getTime()) ? null : { ...j, at };
  } catch {
    return null;
  }
}

/** Young enough to answer for Notion. A date more than an hour ahead of now is not trusted either. */
export function fresh(at: Date, now: Date): boolean {
  const age = now.getTime() - at.getTime();
  return age >= -3_600_000 && age <= BACKUP_MAX_AGE_MS;
}

/** Should this read be saved over the copy? When it differs, or the copy is getting old. */
export function shouldSave(saved: { sig: string; at: number } | null, sig: string, now: number): boolean {
  return !saved || saved.sig !== sig || now - saved.at >= BACKUP_REFRESH_MS;
}

/** The copy's date as people read it, Toronto time: "Dec 23, 7:41 AM". */
export function shownDate(at: Date): string {
  return at.toLocaleString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).replace(/[\u202f\u00a0]/g, " ");
}

/** Why the copy can't answer: missing, unreadable or too old. Goes after the Notion error in the refusal. */
export function noCopyReason(at: Date | null): string {
  return at ? `the saved copy from ${shownDate(at)} is more than 7 days old` : "there is no saved copy yet";
}
