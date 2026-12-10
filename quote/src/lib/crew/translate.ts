import "server-only";
import { translateJson } from "@/lib/anthropic/client";
import { LANG_INFO, type Lang } from "./model";

/**
 * Translating a crew page's free text (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`).
 * Only the strings the cache doesn't hold go to Claude, so a rebuild translates only what changed. The caller passes
 * free text only (work lines, instructions, photo notes: `freeTexts()` in ./model); fixed labels are in code and names,
 * addresses and phones never come here. Writes nothing; the run stores the result through ./store.
 */

const BATCH = 60;

export function translatePrompt(lang: Lang, texts: string[]): string {
  return [
    `Translate each string below from English into ${LANG_INFO[lang].name} for a flooring installation crew in Ontario, Canada.`,
    "They are work lines and job instructions written by a flooring company's office. Keep it plain and short, the way a site lead would say it.",
    "Keep numbers, measurements (sf, ft, in, mm), product names, colour names, brand names, SKUs, people's names and street addresses exactly as written.",
    "Do not add, drop or explain anything. Never use an em dash.",
    `Answer with one JSON object only: {"t": [ ... ]}, the translations in the same order, exactly ${texts.length} strings.`,
    "",
    JSON.stringify(texts),
  ].join("\n");
}

/** The answer's translations, or null when it isn't a list of exactly `n` strings. Pure. */
export function readTranslations(answer: unknown, n: number): string[] | null {
  const t = (answer as { t?: unknown } | null)?.t;
  return Array.isArray(t) && t.length === n && t.every((x) => typeof x === "string") ? (t as string[]) : null;
}

/** English text to translation for every string in `texts`: from `cache`, else asked of Claude. Throws if Claude fails. */
export async function translateTexts(lang: Lang, texts: string[], cache: Record<string, string>): Promise<{ map: Record<string, string>; asked: number }> {
  const map: Record<string, string> = {};
  const missing: string[] = [];
  for (const s of texts) {
    if (typeof cache[s] === "string") map[s] = cache[s];
    else if (!missing.includes(s)) missing.push(s);
  }
  if (lang === "en" || !missing.length) return { map, asked: 0 };
  for (let i = 0; i < missing.length; i += BATCH) {
    const chunk = missing.slice(i, i + BATCH);
    const out = readTranslations(await translateJson(translatePrompt(lang, chunk)), chunk.length);
    if (!out) throw new Error("Claude's translation didn't match the strings sent.");
    chunk.forEach((s, n) => (map[s] = out[n].replace(/\u2014/g, ", ")));
  }
  return { map, asked: missing.length };
}
