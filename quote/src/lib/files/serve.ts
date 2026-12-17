import "server-only";
import { termsById } from "@/lib/accept/live";
import { isAirtableFile } from "@/lib/accept/terms";
import { getRecord } from "@/lib/airtable/client";
import { COMPANY_FILES, COMPANY_FILES_TABLE, QUOTE, T } from "@/lib/airtable/fields";
import { isCustomerDeployment } from "@/lib/mode";
import { formatOf, type DocFormat } from "./docs";
import { fileRef } from "./token";

/**
 * The file a signed file link opens (a PDF; since 2026-12-07 also a Product Specs JPG or PNG, matched to the link's extension) (2026-12-07, company files by email): customer deployment only, and only for a ref
 * this key signed. A Company Files row ticked Hidden opens nothing, so Albert can pull a document already emailed. Reads
 * one row; never writes. Its address is Airtable's, which expires within hours, so the route fetches it at once.
 */
export async function filePdfUrl(token: string, format: DocFormat = "pdf"): Promise<string | null> {
  if (!isCustomerDeployment()) return null;
  const ref = fileRef(token);
  if (!ref) return null;
  try {
    if (ref.table === "t") {
      if (format !== "pdf") return null;
      const url = (await termsById(ref.id))?.pdfUrl ?? null;
      return url && isAirtableFile(url) ? url : null;
    }
    if (ref.table === "u") {
      // A file uploaded by hand to email this quote's customer (2026-12-17): that one attachment on the quote, while it
      // is still there. Removing it in the app closes every link to it.
      const list = (await getRecord(T.quotes, ref.id)).fields[QUOTE.customerAttachments];
      const hit = (Array.isArray(list) ? (list as { id?: unknown; url?: unknown; type?: unknown }[]) : []).find((x) => x.id === ref.att);
      return hit && typeof hit.url === "string" && isAirtableFile(hit.url) && formatOf(hit.type) === format ? hit.url : null;
    }
    const f = (await getRecord(COMPANY_FILES_TABLE, ref.id)).fields;
    if (f[COMPANY_FILES.hidden] === true) return null;
    const files = Array.isArray(f[COMPANY_FILES.pdf]) ? (f[COMPANY_FILES.pdf] as { url?: unknown; type?: unknown }[]) : [];
    // The file of the kind the link names (a PDF, or a Product Specs picture, 2026-12-07), so it is served as what it is.
    const file = files.find((x) => typeof x.url === "string" && isAirtableFile(x.url) && formatOf(x.type ?? "application/pdf") === format);
    return file ? (file.url as string) : null;
  } catch {
    return null;
  }
}
