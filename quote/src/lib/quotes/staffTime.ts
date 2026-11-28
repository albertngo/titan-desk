import "server-only";
import { listByIds, updateRecord } from "@/lib/airtable/client";
import { T, VERSION } from "@/lib/airtable/fields";
import { addStaffTime, staffSeconds } from "@/lib/activity/time";
import { requireQuoterPerson } from "@/lib/auth";
import { str } from "./values";

/**
 * Staff time on a version (Albert, 2026-11-28: "how long per staff spends on each quote before sending it out… if it is
 * rushed or not. And whether mistakes come out because of it"; "only store the data so I can look at it later"). The
 * editor reports the active seconds it counted (`StaffTimer`); they are added to the signed-in person's time on the
 * version, as before sending while it is a Draft and after once it is not (`addStaffTime()`). Writes Quote Versions →
 * Sync Data and Sync Total only (renamed from Staff Time and Staff Minutes Before Send, 2026-11-28), and nothing else; no screen shows them. A report that fails is dropped.
 */
export async function logStaffTime(versionId: string, seconds: unknown, now = new Date()): Promise<{ ok: boolean }> {
  const person = await requireQuoterPerson();
  const s = staffSeconds(seconds);
  if (!s || !/^rec[A-Za-z0-9]{14}$/.test(versionId)) return { ok: false };
  try {
    const [row] = await listByIds(T.versions, [versionId], [VERSION.status, VERSION.staffTime]);
    if (!row) return { ok: false };
    const draft = (str(row.fields[VERSION.status]) ?? "Draft") === "Draft";
    const next = addStaffTime(str(row.fields[VERSION.staffTime]), person.email.toLowerCase(), s, draft, now);
    await updateRecord(T.versions, versionId, { [VERSION.staffTime]: next.json, [VERSION.staffMinutesBeforeSend]: next.minutesBeforeSend });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
