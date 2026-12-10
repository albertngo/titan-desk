import "server-only";
import { createRecord, listRecords, updateRecord } from "@/lib/airtable/client";
import { CREW_PAGE, T } from "@/lib/airtable/fields";

/**
 * The Crew Pages table (Albert, 2026-12-10; vault `05_decisions/2026-12-10-crew-pages-app-and-airtable`): one row per
 * installer and job, keyed `<Titan Team id>:<Titan Projects id>`. The only file that writes it, reached only from the
 * Project Week run. It creates and updates rows, never deletes; a row whose page didn't change isn't written.
 */

export type CrewRow = { id: string; page: string | null; translations: string | null };

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** Every row, by key. */
export async function readCrewRows(): Promise<Map<string, CrewRow>> {
  const recs = await listRecords(T.crewPages, { fields: [CREW_PAGE.key, CREW_PAGE.page, CREW_PAGE.translations] });
  const out = new Map<string, CrewRow>();
  for (const r of recs) {
    const k = str(r.fields[CREW_PAGE.key]);
    if (k) out.set(k, { id: r.id, page: str(r.fields[CREW_PAGE.page]), translations: str(r.fields[CREW_PAGE.translations]) });
  }
  return out;
}

/** Saves one page and its cache: a new row, or an update when either changed. True when it wrote. */
export async function saveCrewRow(key: string, existing: CrewRow | undefined, row: { installer: string; language: string; page: string; translations: string; updated: string }): Promise<boolean> {
  if (!/^[0-9a-f]{32}:[0-9a-f]{32}$/.test(key)) throw new Error("Not a crew page key");
  if (existing && existing.page === row.page && existing.translations === row.translations) return false;
  const fields = { [CREW_PAGE.key]: key, [CREW_PAGE.installer]: row.installer, [CREW_PAGE.language]: row.language, [CREW_PAGE.page]: row.page, [CREW_PAGE.translations]: row.translations, [CREW_PAGE.updated]: row.updated };
  if (existing) await updateRecord(T.crewPages, existing.id, fields);
  else await createRecord(T.crewPages, fields);
  return true;
}
