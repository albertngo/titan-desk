import "server-only";
import { listRecords, saveStaffBackup } from "@/lib/airtable/client";
import { SETTING, T } from "@/lib/airtable/fields";
import { decodePage, decodeRoles, encodePage, encodeRoles, pageBackupKey, ROLES_KEY, shouldSave } from "./backup";
import type { PageKey, StaffEntry } from "./playbook";

/**
 * Where the staff list's backup copy is kept (Albert, 2026-12-23: "Keep a backup copy"; vault
 * `05_decisions/2026-12-23-quote-staff-list-backup-copy`): App Settings rows in Airtable, the store the app already uses
 * for its Settings, keyed `staffBackup.roles` and `staffBackup.page.<all|office|pm|admin>`. They aren't settings, so the
 * Settings page never shows or saves them (`checkValue` refuses an unknown key). Airtable, not Notion, so a Notion
 * problem can't take the copy with it.
 *
 * Saved after a good Notion read when the list changed, or every six hours when it didn't, so a busy connector writes a
 * row a few times a day at most. A failed save is logged and never stops the read. Read back only when Notion fails.
 */

type Saved = { sig: string; at: number; id: string | null };
const saved = new Map<string, Saved>();

async function rowsFor(key: string): Promise<{ id: string; value: string }[]> {
  const recs = await listRecords(T.settings, { fields: [SETTING.key, SETTING.value], filterByFormula: `{${SETTING.key}}='${key}'` });
  return recs.map((r) => ({ id: r.id, value: String(r.fields[SETTING.value] ?? "") }));
}

async function keep(key: string, sig: string, encode: (now: Date) => string): Promise<void> {
  const now = Date.now();
  const before = saved.get(key) ?? null;
  if (!shouldSave(before, sig, now)) return;
  try {
    const id = before?.id ?? (await rowsFor(key))[0]?.id ?? null;
    await saveStaffBackup(id, key, encode(new Date(now)));
    saved.set(key, { sig, at: now, id: id ?? (await rowsFor(key))[0]?.id ?? null });
  } catch (e) {
    console.error("staff backup save", key, e instanceof Error ? e.message : e);
  }
}

/** The newest copy saved under a key, or null. Rows the app didn't write in its own shape are ignored. */
async function newest<T extends { at: Date }>(key: string, decode: (raw: string) => T | null): Promise<T | null> {
  const copies = (await rowsFor(key)).map((r) => decode(r.value)).filter((c): c is T => c !== null);
  return copies.sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null;
}

export const keepRoles = (entries: StaffEntry[]) => keep(ROLES_KEY, JSON.stringify(entries), (now) => encodeRoles(entries, now));
export const keepPage = (k: PageKey, text: string) => keep(pageBackupKey(k), text, (now) => encodePage(text, now));

/** The saved staff list, however old; the caller decides whether it is young enough. Throws when Airtable can't be read. */
export const rolesCopy = () => newest(ROLES_KEY, decodeRoles);
export const pageCopy = (k: PageKey) => newest(pageBackupKey(k), decodePage);
