import "server-only";
import { newestTerms } from "@/lib/accept/live";
import { isAirtableFile } from "@/lib/accept/terms";
import { listRecords } from "@/lib/airtable/client";
import { COMPANY_FILES, COMPANY_FILES_TABLE } from "@/lib/airtable/fields";
import { isCustomerDeployment } from "@/lib/mode";
import { formatOf, listedAtAccept, liveDocs, type DocRow, type LiveDoc } from "./docs";

/**
 * The live Company files (2026-11-23): the Company Files table, which Make fills from OneDrive, plus the newest
 * Project Expectations. Staff deployment only, read only, kept for a minute so the top bar doesn't cost a read on
 * every page. Anything that can't be read reads as no files: the heading drops out and the site sheets stay.
 */

const MINUTE = 60_000;
let memo: { at: number; docs: LiveDoc[] } | null = null;

function rowOf(r: { id: string; fields: Record<string, unknown> }): DocRow {
  const f = r.fields;
  const files = Array.isArray(f[COMPANY_FILES.pdf]) ? (f[COMPANY_FILES.pdf] as { url?: unknown; type?: unknown }[]) : [];
  // A PDF, or (Product Specs, 2026-12-07) a JPG or PNG; any other kind of file is never offered.
  const file = files.find((x) => typeof x.url === "string" && isAirtableFile(x.url) && formatOf(x.type ?? "application/pdf"));
  return {
    id: r.id,
    fileName: typeof f[COMPANY_FILES.fileName] === "string" ? (f[COMPANY_FILES.fileName] as string) : "",
    modifiedAt: typeof f[COMPANY_FILES.modifiedAt] === "string" ? (f[COMPANY_FILES.modifiedAt] as string) : "",
    pdfUrl: file ? (file.url as string) : null,
    hidden: f[COMPANY_FILES.hidden] === true,
    folder: typeof f[COMPANY_FILES.folder] === "string" ? (f[COMPANY_FILES.folder] as string) : "",
    format: file ? (formatOf(file.type ?? "application/pdf") ?? "pdf") : "pdf",
  };
}

export async function companyDocs(): Promise<LiveDoc[]> {
  if (isCustomerDeployment()) return [];
  if (memo && Date.now() - memo.at < MINUTE) return memo.docs;
  try {
    const [records, terms] = await Promise.all([
      listRecords(COMPANY_FILES_TABLE, { fields: [COMPANY_FILES.fileName, COMPANY_FILES.modifiedAt, COMPANY_FILES.pdf, COMPANY_FILES.hidden, COMPANY_FILES.folder] }),
      newestTerms(),
    ]);
    const expectations = terms?.pdfUrl ? { id: terms.id, modifiedAt: `${terms.on}T12:00:00Z`, pdfUrl: terms.pdfUrl } : null;
    const docs = liveDocs(records.map(rowOf), expectations);
    memo = { at: Date.now(), docs };
    return docs;
  } catch {
    // Not remembered, so the next page tries again.
    return [];
  }
}

/**
 * What a customer may ask for at Accept (Albert, 2026-12-07: "quote when accepting for the client to select"): the
 * names of the live Warranty and Insurance documents and the underpad spec sheet, nothing else (no address, no row). Customer deployment only, for
 * the customer page's loader; the Project Expectations aren't listed, since the acceptance email always attaches them.
 * Product specs (2026-12-07) aren't offered here, except the underpad spec sheet since 2026-12-16 (`listedAtAccept()` in
 * `docs.ts`): the rest go from staff, in the popup and the Send card. Nor is the warranty since 2026-12-15
 * (`NOT_AT_ACCEPT` in `docs.ts`): staff send it when a customer asks.
 * Kept for a minute; anything that can't be read reads as none, and the page simply offers nothing.
 */
let choicesMemo: { at: number; docs: { kind: string; title: string }[] } | null = null;
export async function docChoices(): Promise<{ kind: string; title: string }[]> {
  if (!isCustomerDeployment()) return [];
  if (choicesMemo && Date.now() - choicesMemo.at < MINUTE) return choicesMemo.docs;
  try {
    const records = await listRecords(COMPANY_FILES_TABLE, { fields: [COMPANY_FILES.fileName, COMPANY_FILES.modifiedAt, COMPANY_FILES.pdf, COMPANY_FILES.hidden, COMPANY_FILES.folder] });
    const docs = liveDocs(records.map(rowOf), null)
      .filter(listedAtAccept)
      .map((d) => ({ kind: d.kind, title: d.title }));
    choicesMemo = { at: Date.now(), docs };
    return docs;
  } catch {
    return [];
  }
}

/** The one live document `/files/<kind>` may serve, or null (the kind is matched against this list, never used as a path). */
export async function companyDocFor(kind: string): Promise<LiveDoc | null> {
  return (await companyDocs()).find((d) => d.kind === kind) ?? null;
}
