/**
 * Delete quote, project and opportunity (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity:
 * "only available for Albert. And needs type 'Delete' to confirm"). Pure, safe for the browser: who may, the word to
 * type, and what the confirm box says. The work is src/lib/quotes/deleteQuote.ts.
 */

/** Albert alone, like the TOQ page: not the admin list, not Settings. */
export const DELETERS: readonly string[] = ["albert@titanfloors.ca"];
export const isDeleter = (email: unknown): boolean => typeof email === "string" && DELETERS.includes(email.trim().toLowerCase());

/** The word typed to confirm, exactly (spaces around it don't matter). */
export const CONFIRM_WORD = "Delete";
export const confirmOk = (typed: unknown): boolean => typeof typed === "string" && typed.trim() === CONFIRM_WORD;

/**
 * The job folder's name from its OneDrive link: the part after TITAN FILES/PROJECT FILES/, decoded. Null for anything
 * else (a folder somewhere other than PROJECT FILES, or a deeper path), so only a job folder is ever asked for.
 */
export function folderNameOf(url: string | null | undefined): string | null {
  const m = (url ?? "").match(/\/Documents\/TITAN%20FILES\/PROJECT%20FILES\/([^/?#]+)\/?(?:[?#].*)?$/i);
  if (!m) return null;
  let name: string;
  try {
    name = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return /^[^/\\:*?"<>|]{1,200}$/.test(name) && !name.includes("..") ? name : null;
}

/** What one part of the delete will do, as the confirm box lists it. */
export type DeletePart = { what: "opportunity" | "project" | "folder"; label: string; action: "delete" | "skip"; why?: string };

/** What the confirm box shows before anything happens. */
export type DeletePreview = {
  versionId: string;
  quoteNumber: string | null;
  customerName: string | null;
  versions: number;
  parts: DeletePart[];
  /** Allow, but warn (Albert, 2026-12-01): money on the quote is listed and Delete still goes ahead. */
  money: string[];
};

/** Each part's result after the delete. */
export type DeleteOutcome = { what: DeletePart["what"]; label: string; done: boolean; note: string };

export type DeletePreviewResult = { ok: true; preview: DeletePreview } | { ok: false; message: string };
export type DeleteResult = { ok: true; message: string; outcomes: DeleteOutcome[] } | { ok: false; message: string };

/** One dated line for Quotes → Deleted Log. */
export function logLine(at: Date, who: string, outcomes: DeleteOutcome[], money: string[]): string {
  const parts = outcomes.map((o) => `${o.label}: ${o.note}`).join("; ");
  return `${at.toISOString()}: deleted by ${who} from the quote app. ${parts || "Nothing elsewhere to remove"}.${money.length ? ` Money on the quote at the time: ${money.join("; ")}.` : ""}`;
}
