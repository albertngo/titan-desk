import type { EditorLine } from "./model";

/**
 * Typed lines, labour + material (Albert, 2026-12-06: "when creating new manual typed lines I would like to have a more
 * 'modal' method. popup. With 'Labor Cost, Material Cost' 'Labor Price, Material Price' and its Contractor… so that we
 * can properly give the item its proper cost. Then on the editor, it will also show them, like the glue and install
 * way does already").
 *
 * Stored the way a Rate Card line's method + glue is (`materialSplit()` in model.ts), so Airtable needs no new number
 * field: Unit Price / Cost Override hold labour + material, Quote Lines → Material Unit Price / Cost hold the material.
 * The labour is the rest. A typed line saved before then has no material figure: all of it reads as labour. Pure.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

export type TypedFigures = {
  labourPrice: number | null;
  materialPrice: number | null;
  labourCost: number | null;
  materialCost: number | null;
};

/** The words of each box, as Albert named them. */
export const TYPED_LABELS = {
  labourCost: "Labor Cost",
  materialCost: "Material Cost",
  labourPrice: "Labor Price",
  materialPrice: "Material Price",
} as const;

/** A typed line with a price: a line of its own words and its own figures (never a text-only row or a discount). */
export function isTypedPriced(l: Pick<EditorLine, "sourceKind" | "lineType" | "section" | "qty">): boolean {
  if (l.sourceKind !== "manual") return false;
  if (l.lineType === "Note" || l.section === "Exclusions" || l.section === "Discounts") return false;
  return l.qty !== null;
}

/** One side (price or cost): labour + material = unit; null when nothing is typed on that side. */
function side(unit: number | null, material: number | undefined) {
  const mat = material ?? null;
  if (unit === null && mat === null) return { labour: null, material: null, unit: null };
  const u = unit ?? mat ?? 0;
  return { labour: round2(u - (mat ?? 0)), material: mat, unit: u };
}

/**
 * A typed line's labour and material, per unit, on both sides. `manualCost` (a whole-line cost typed before) is not a
 * per-unit figure, so a line carrying one shows its cost as typed and no split until the cost is typed again here.
 */
export function typedSplit(l: Pick<EditorLine, "unitPrice" | "costOverride" | "materialPrice" | "materialCost" | "manualCost">) {
  const p = side(l.unitPrice, l.materialPrice);
  const k = l.manualCost !== null && l.manualCost !== undefined && l.costOverride === null ? null : side(l.costOverride, l.materialCost);
  return {
    labourPrice: p.labour,
    materialPrice: p.material,
    unitPrice: p.unit,
    labourCost: k ? k.labour : null,
    materialCost: k ? k.material : null,
    unitCost: k ? k.unit : null,
  };
}

/**
 * Type one or more of the four boxes. Each side's unit becomes labour + material; a material of nothing is not kept
 * (the line is all labour). Typing a cost here replaces a whole-line cost typed before.
 */
export function setTypedFigures(l: EditorLine, patch: Partial<TypedFigures>): EditorLine {
  const now = typedSplit(l);
  const next: EditorLine = { ...l };
  const put = (labourIn: number | null | undefined, matIn: number | null | undefined, cur: { labour: number | null; material: number | null }) => {
    const labour = labourIn === undefined ? cur.labour : labourIn;
    const material = matIn === undefined ? cur.material : matIn;
    if (labour === null && material === null) return { unit: null, material: undefined };
    return { unit: round2((labour ?? 0) + (material ?? 0)), material: material === null || material === 0 ? undefined : material };
  };
  if (patch.labourPrice !== undefined || patch.materialPrice !== undefined) {
    const r = put(patch.labourPrice, patch.materialPrice, { labour: now.labourPrice, material: now.materialPrice });
    next.unitPrice = r.unit;
    if (r.material === undefined) delete next.materialPrice;
    else next.materialPrice = r.material;
  }
  if (patch.labourCost !== undefined || patch.materialCost !== undefined) {
    const r = put(patch.labourCost, patch.materialCost, { labour: now.labourCost, material: now.materialCost });
    next.costOverride = r.unit;
    next.manualCost = null;
    if (r.material === undefined) delete next.materialCost;
    else next.materialCost = r.material;
  }
  return next;
}

export type TypedForm = TypedFigures & {
  description: string;
  uom: string | null;
  qty: number | null;
  contractor: string | null;
  /** Note / source for the cost (2026-12-06), internal only; "" = none. */
  costSource?: string;
};

/** What the popup refuses, in words; null = it can be added. A cost is asked for unless the screen hides costs. */
export function typedFormProblem(f: TypedForm, costsShown: boolean): string | null {
  if (!f.description.trim()) return "Describe the work";
  if (f.labourPrice === null && f.materialPrice === null) return "Type a labor or material price";
  if (costsShown && f.labourCost === null && f.materialCost === null) return "Type our labor or material cost, so the margin is right";
  for (const v of [f.labourPrice, f.materialPrice, f.labourCost, f.materialCost]) if (v !== null && v < 0) return "Prices and costs can't be below zero here";
  if (f.qty !== null && f.qty < 0) return "The quantity can't be below zero";
  return null;
}

/** The popup's figures put on a new typed line (`manualLine()` gives the rest). */
export function fillTypedLine(line: EditorLine, f: TypedForm): EditorLine {
  const withFigures = setTypedFigures(
    { ...line, description: f.description.trim(), uom: f.uom, qty: f.qty, contractor: f.contractor?.trim() || null, ...(f.costSource?.trim() ? { costSource: f.costSource.trim().slice(0, 1000) } : {}) },
    { labourPrice: f.labourPrice, materialPrice: f.materialPrice, labourCost: f.labourCost, materialCost: f.materialCost },
  );
  return withFigures;
}

/**
 * A typed line's labour cost per unit, for the payout card (labour only, Albert 2026-11-22): the line's unit cost less
 * its material. Null when the line has no per-unit cost.
 */
export function typedLabourCost(l: { costOverride: number | null; materialCost?: number | null }): number | null {
  if (l.costOverride === null) return null;
  return round2(l.costOverride - (l.materialCost ?? 0));
}
