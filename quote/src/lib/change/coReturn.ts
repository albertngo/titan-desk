/**
 * A +C/O credit's return sale in Lightspeed (Albert, 2026-12-06; vault 05_decisions/2026-12-06-pack-extras-returns-staff-rules):
 * boxes coming back on a credit ask Make ("Quote app -> Lightspeed C/O return (park)") to park a negative sale that copies the
 * job's pack sale: same customer, price and tax, `PP-####` in the note. Staff complete it when the boxes are in, as a refund or store
 * credit (Lightspeed won't put a return on account; Albert, 2026-12-06), and
 * the Lightspeed sync reads it as a RETURN. Pure rules; the request goes from src/lib/quotes/coReturn.ts.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The job number's digits from "PP-509" (or "PP 509", "pp509"); null when it isn't one. */
export function ppDigits(projectNumber: string | null | undefined): string | null {
  const m = /^\s*PP[\s-]?(\d{1,6})\s*$/i.exec(projectNumber ?? "");
  return m ? m[1] : null;
}

/** What goes in the sale's note after "C/O credit:": one line, no quotes or backslashes, 160 characters at most. */
export function returnWhat(what: string): string {
  return what.replace(/["\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
}

export type CoReturnInput = { projectNumber: string | null; lightspeedId: string | null; boxes: number; boxSf: number | null; what: string };
export type CoReturnRequest = { pp: string; product_id: string; sf: number; what: string };

/** The request Make takes, or why there is none (the RETURN post is used instead). */
export function coReturnRequest(x: CoReturnInput): { ok: true; req: CoReturnRequest } | { ok: false; why: string } {
  const pp = ppDigits(x.projectNumber);
  if (!pp) return { ok: false, why: "the job has no PP number yet" };
  const id = (x.lightspeedId ?? "").trim().toLowerCase();
  if (!UUID.test(id)) return { ok: false, why: "the product has no Lightspeed id in the catalogue" };
  if (!(x.boxSf && x.boxSf > 0)) return { ok: false, why: "the product has no box size" };
  if (!(Number.isInteger(x.boxes) && x.boxes > 0)) return { ok: false, why: "no whole boxes" };
  const sf = Math.round(x.boxes * x.boxSf * 100) / 100;
  if (sf > 5000) return { ok: false, why: "more than 5,000 sf" };
  const what = returnWhat(x.what);
  if (!what) return { ok: false, why: "the line has no words" };
  return { ok: true, req: { pp, product_id: id, sf, what } };
}

/** Make's "why" in staff words. */
export function whyWords(why: string): string {
  switch (why) {
    case "no job":
      return "no Titan Project has that PP number";
    case "no pack":
      return "the job's pack sale isn't in Project Costs yet";
    case "not on the pack":
      return "that product wasn't on the pack sale";
    default:
      return why;
  }
}
