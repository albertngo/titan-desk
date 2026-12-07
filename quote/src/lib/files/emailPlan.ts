import { readKinds } from "./docs";

/**
 * Emailing company files (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-email-company-files`): what the
 * editor's popup sends, as the server will trust it. Pure; `src/lib/quotes/companyFiles.ts` sends it.
 */

export const NOTE_MAX = 600;
export const CC_MAX = 3;

const EMAIL = /^[^\s@<>,;"]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export type FilesEmailInput = { kinds: string[]; cc: string[]; note: string | null };

/** Cc addresses typed into one box: split on commas, semicolons or spaces, lower-cased, once each. Bad ones are returned apart. */
export function readCc(raw: unknown): { cc: string[]; bad: string[] } {
  const parts = (typeof raw === "string" ? raw : Array.isArray(raw) ? raw.filter((x) => typeof x === "string").join(",") : "")
    .split(/[\s,;]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const cc = [...new Set(parts.filter((x) => EMAIL.test(x)))];
  return { cc, bad: parts.filter((x) => !EMAIL.test(x)) };
}

/** The request, or the reason it can't go. */
export function readFilesEmail(raw: unknown): { ok: true; input: FilesEmailInput } | { ok: false; message: string } {
  if (!raw || typeof raw !== "object") return { ok: false, message: "That request didn't make sense. Reload the page." };
  const r = raw as Record<string, unknown>;
  const kinds = readKinds(r.kinds);
  if (kinds.length === 0) return { ok: false, message: "Tick at least one file to send." };
  const { cc, bad } = readCc(r.cc);
  if (bad.length) return { ok: false, message: `${bad[0]} isn't an email address. Fix it or clear the Cc box.` };
  if (cc.length > CC_MAX) return { ok: false, message: `Cc at most ${CC_MAX} addresses.` };
  const note = typeof r.note === "string" ? r.note.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, NOTE_MAX).trim() : "";
  return { ok: true, input: { kinds, cc, note: note || null } };
}

/** The contact note and Edit Log words: "Emailed company files: WSIB Clearance Certificate and Installation Labor Warranty, cc office@x.ca". */
export function sentWords(titles: readonly string[], cc: readonly string[], where = "company files"): string {
  const list = titles.length > 1 ? `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}` : (titles[0] ?? "");
  return `Emailed ${where}: ${list}${cc.length ? `, cc ${cc.join(", ")}` : ""}`;
}
