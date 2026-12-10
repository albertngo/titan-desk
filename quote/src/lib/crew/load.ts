import "server-only";
import { listRecords } from "@/lib/airtable/client";
import { CREW_PAGE, T } from "@/lib/airtable/fields";
import { crewRef } from "@/lib/gallery/token";
import { isCustomerDeployment } from "@/lib/mode";
import { parseCrewPage, type CrewPage } from "./model";

/**
 * One crew page (2026-12-10): customer deployment only, and only for a link QUOTE_GALLERY_KEY signed, checked before
 * Airtable is asked anything. Reads that one Crew Pages row's Page field and nothing else; never writes.
 */
export async function loadCrewPage(token: string): Promise<CrewPage | "error" | null> {
  if (!isCustomerDeployment()) return null;
  const ref = crewRef(token);
  if (!ref) return null;
  try {
    const key = `${ref.memberId}:${ref.projectId}`;
    const recs = await listRecords(T.crewPages, { fields: [CREW_PAGE.page], filterByFormula: `{${CREW_PAGE.key}}='${key}'` });
    return parseCrewPage(recs[0]?.fields[CREW_PAGE.page]);
  } catch (e) {
    console.error("loadCrewPage", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    return "error";
  }
}
