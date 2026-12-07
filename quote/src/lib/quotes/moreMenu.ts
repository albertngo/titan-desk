/** The editor header's ⋯ menu (Albert, 2026-11-30): which items it holds. Pure; `src/components/QuoteMore.tsx` draws it. */
export type QuoteMoreItem = "duplicate" | "jobFiles" | "emailFiles" | "delete";

/** Which items the menu holds: Duplicate when the version has options, Create CompanyCam + folder when the quote is on a GHL contact and has neither its folder nor its CompanyCam project. */
export function quoteMoreItems(q: { optionCount: number; ghlContactId: string | null; folderUrl: string | null; companyCamUrl: string | null; canDelete?: boolean }): QuoteMoreItem[] {
  const out: QuoteMoreItem[] = [];
  if (q.optionCount > 0) out.push("duplicate");
  if (q.ghlContactId && !q.folderUrl && !q.companyCamUrl) out.push("jobFiles");
  // Email company files (Albert, 2026-12-07): any quote on a GHL contact.
  if (q.ghlContactId) out.push("emailFiles");
  // Delete quote, project and opportunity (Albert, 2026-12-01): Albert only (`isDeleter`, worked out on the server), last.
  if (q.canDelete) out.push("delete");
  return out;
}
