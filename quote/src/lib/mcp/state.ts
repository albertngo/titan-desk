import "server-only";
import { optionTotals } from "@/lib/calc";
import { fromQuote, type EditorQuote } from "@/lib/editor/model";
import { getQuote } from "@/lib/quotes/load";
import { fingerprint } from "@/lib/quotes/savePlan";
import { ToolError } from "./server";

/** The editor's view of one version, and the fingerprint a save or send must quote back. */
export async function editorState(versionId: string) {
  const q = await getQuote(versionId);
  if (!q) throw new ToolError("No such version (or it was deleted).");
  const editor = fromQuote(q);
  return { q, editor, base: fingerprint(editor) };
}

/** What a version adds up to, by the app's own calc, for an answer after an edit. */
export function optionSums(e: EditorQuote) {
  return e.options.map((o) => {
    const t = optionTotals(o.lines, e.discountRate, o.showHst ?? e.showHst);
    return { option_id: o.id, name: o.name, not_offered: o.notOffered === true || undefined, lines: o.lines.length, subtotal: t.subtotal, hst: t.hst, total: t.total, cost: t.cost, profit: t.profit, margin_pct: t.marginPct };
  });
}

