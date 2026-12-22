import "server-only";
import { getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { projectIdOf } from "@/lib/companycam/photos";
import { camNeedsSite } from "@/lib/link/camSite";
import { makeConfigured, setCamAddress } from "@/lib/make/client";
import { camSiteFor } from "./companycam";
import { str } from "./values";

/**
 * A job's CompanyCam project takes the job's site (Albert, 2026-12-22: "yes both"; vault
 * 05_decisions/2026-12-22-companycam-follows-the-job). Run after the page has answered, when an address is confirmed in
 * the app (src/lib/quotes/link.ts) and when a won quote reads its Notion project's address (src/lib/quotes/refresh.ts).
 * The project is read first and nothing is sent when it already agrees (`camNeedsSite()`), so opening the quote again
 * sends nothing. One request through Make's `cam-address` route, then one dated line in the quote's Notes.
 */

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const appendNote = (old: unknown, line: string) => [str(old), `${today()}: ${line}`].filter(Boolean).join("\n");

export async function camFollowsSite(q: { quoteRecordId: string; companyCamUrl: string | null }, site: { address: string | null; city: string | null }, from: "confirmed" | "notion"): Promise<boolean> {
  const projectId = projectIdOf(q.companyCamUrl);
  if (!projectId || !makeConfigured() || !site.address?.trim()) return false;
  const now = await camSiteFor(q.companyCamUrl);
  if (!now || !camNeedsSite(now, site)) return false;

  await setCamAddress(projectId, site.address, site.city);

  const where = [site.address, site.city].filter(Boolean).join(", ");
  const was = [now.street, now.city].filter(Boolean).join(", ");
  const line = `CompanyCam project's address set to the ${from === "notion" ? "Notion project's" : "confirmed"} address: ${where}${was ? ` (was ${was})` : ""}.`;
  const current = await getRecord(T.quotes, q.quoteRecordId);
  await updateRecord(T.quotes, q.quoteRecordId, { [QUOTE.notes]: appendNote(current.fields[QUOTE.notes], line) });
  return true;
}
