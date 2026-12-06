import "server-only";
import { coReturnRequest, packMarks, parsePackAnswer, ppDigits, whyWords, type PackCheck } from "@/lib/change/coReturn";
import { checkCoPack, coReturnConfigured, parkCoReturn } from "@/lib/make/client";
import { settings } from "@/lib/settings/settings";
import { productLightspeedIds } from "./load";

/**
 * The pack check for the +C/O credit picker (Albert, 2026-12-06; vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check):
 * which boxed lines are on the job's pack sale. Reads only, so it needs the Make hook and key but not the Settings switch.
 * Null when it can't be asked (not set up, no PP number, no boxed lines); never throws.
 */
export async function packCheck(projectNumber: string | null, lines: { key: string; boxed: boolean; lightspeedId: string | null }[]): Promise<PackCheck | null> {
  const pp = ppDigits(projectNumber);
  if (!pp || !coReturnConfigured() || !lines.some((l) => l.boxed)) return null;
  try {
    const answer = parsePackAnswer(await checkCoPack(pp));
    return answer ? packMarks(lines, answer) : null;
  } catch {
    return null;
  }
}

/**
 * A +C/O credit's boxes back as a parked Lightspeed return sale (Albert, 2026-12-06; rules in src/lib/change/coReturn.ts).
 * Called only from src/lib/quotes/quickChange.ts, after the change is saved. Off unless Settings' "C/O credits park a
 * Lightspeed return" is on and the Make hook and key are set. Never throws: a return that can't be parked keeps the
 * RETURN post, with the reason.
 */
export type CoReturnIn = { boxes: number; boxSf: number | null; sourceId: string | null; what: string };
export type CoReturnOut = { boxes: number; what: string; sale: string | null; why: string | null };

export async function parkReturns(projectNumber: string | null, returns: CoReturnIn[]): Promise<CoReturnOut[]> {
  const plain = (why: string | null) => returns.map((r) => ({ boxes: r.boxes, what: r.what, sale: null, why }));
  if (returns.length === 0) return [];
  try {
    if (!coReturnConfigured() || !(await settings()).lsCoReturns) return plain(null);
    const ids = await productLightspeedIds(returns.flatMap((r) => (r.sourceId ? [r.sourceId] : [])));
    const out: CoReturnOut[] = [];
    for (const r of returns) {
      const made = coReturnRequest({ projectNumber, lightspeedId: r.sourceId ? ids[r.sourceId] ?? null : null, boxes: r.boxes, boxSf: r.boxSf, what: r.what });
      if (!made.ok) {
        out.push({ boxes: r.boxes, what: r.what, sale: null, why: made.why });
        continue;
      }
      const res = await parkCoReturn(made.req).catch(() => ({ ok: false as const, why: "Make didn't answer" }));
      out.push(res.ok ? { boxes: r.boxes, what: r.what, sale: res.sale, why: null } : { boxes: r.boxes, what: r.what, sale: null, why: whyWords(res.why) });
    }
    return out;
  } catch {
    return plain("the Lightspeed return couldn't be asked for");
  }
}
