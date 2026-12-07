import "server-only";
import { termsById } from "@/lib/accept/live";
import { isAirtableFile } from "@/lib/accept/terms";
import { getRecord } from "@/lib/airtable/client";
import { COMPANY_FILES, COMPANY_FILES_TABLE } from "@/lib/airtable/fields";
import { isCustomerDeployment } from "@/lib/mode";
import { fileRef } from "./token";

/**
 * The PDF a signed file link opens (2026-12-07, company files by email): customer deployment only, and only for a ref
 * this key signed. A Company Files row ticked Hidden opens nothing, so Albert can pull a document already emailed. Reads
 * one row; never writes. Its address is Airtable's, which expires within hours, so the route fetches it at once.
 */
export async function filePdfUrl(token: string): Promise<string | null> {
  if (!isCustomerDeployment()) return null;
  const ref = fileRef(token);
  if (!ref) return null;
  try {
    if (ref.table === "t") {
      const url = (await termsById(ref.id))?.pdfUrl ?? null;
      return url && isAirtableFile(url) ? url : null;
    }
    const f = (await getRecord(COMPANY_FILES_TABLE, ref.id)).fields;
    if (f[COMPANY_FILES.hidden] === true) return null;
    const files = Array.isArray(f[COMPANY_FILES.pdf]) ? (f[COMPANY_FILES.pdf] as { url?: unknown }[]) : [];
    const url = files.map((x) => x.url).find((u): u is string => typeof u === "string" && isAirtableFile(u));
    return url ?? null;
  } catch {
    return null;
  }
}
