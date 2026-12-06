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

/**
 * The pack check (Albert, 2026-12-06; vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check): before anything is saved,
 * the credit picker marks each boxed line on or off the job's pack sale, so a credit on the wrong product shows while it can
 * still be fixed. Make answers in check mode with the pack's products; it never parks anything then.
 */
export type PackAnswer = { ok: true; pack: string; products: string[] } | { ok: false; why: string };

/** Make's check-mode answer, or null when it isn't one. */
export function parsePackAnswer(d: unknown): PackAnswer | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (o.ok === false && typeof o.why === "string") return { ok: false, why: o.why };
  if (o.ok !== true || o.check !== true || typeof o.products !== "string") return null;
  const products = [...new Set(o.products.split(",").map((s) => s.trim().toLowerCase()).filter((s) => UUID.test(s)))];
  return { ok: true, pack: typeof o.pack === "string" ? o.pack : "", products };
}

/** One line's mark: on the pack, off it, or no Lightspeed id to tell. */
export type PackMark = "on" | "off" | "no-id";
export type PackCheck = { pack: string | null; why: string | null; marks: Record<string, PackMark> };

/** Each boxed line's mark against the pack's products. Lines that aren't boxed material get none. */
export function packMarks(lines: { key: string; boxed: boolean; lightspeedId: string | null }[], answer: PackAnswer): PackCheck {
  if (!answer.ok) return { pack: null, why: whyWords(answer.why), marks: {} };
  const on = new Set(answer.products);
  const marks: Record<string, PackMark> = {};
  for (const l of lines) {
    if (!l.boxed) continue;
    const id = (l.lightspeedId ?? "").trim().toLowerCase();
    marks[l.key] = !UUID.test(id) ? "no-id" : on.has(id) ? "on" : "off";
  }
  return { pack: answer.pack || null, why: null, marks };
}
