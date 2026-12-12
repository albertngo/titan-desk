import "server-only";
import { SECTIONS } from "@/lib/calc";
import {
  addDiscount,
  addLine,
  addOption,
  duplicateOption,
  exclusionLine,
  lineFromEntry,
  manualLine,
  productLine,
  removeLine,
  setContractor,
  setCrew,
  setOptionHst,
  setServiceLevel,
  setTerms,
  updateLine,
  updateOption,
  type CardEntry,
  type EditorLine,
  type EditorQuote,
} from "@/lib/editor/model";
import { SERVICE_LEVELS, type ServiceLevel } from "@/lib/pricing/service";
import { searchProducts } from "@/lib/quotes/load";
import { ToolError } from "./server";

/**
 * edit_quote's operations (2026-12-12): each one is an editor function from src/lib/editor/model.ts, the same the
 * editor's buttons call, so the app's own rules run (contractor and material picks, service level repricing, HST per
 * option, kept accepted prices). Pure apart from reading the catalogue for a product line. Removing a line or an
 * option here detaches it from the draft, as the editor does; nothing in Airtable is deleted.
 */

export const EDIT_OPS =
  "add_option {name?, description?}; duplicate_option {option_id}; update_option {option_id, name?, description?, recommended?, not_offered?}; " +
  "add_rate_line {option_id, section, entry_key (from search_rate_card), contractor?, qty?, area?, waste?, unit_price?}; " +
  "add_product_line {option_id, record_id or sku (from search_products), qty?, waste?, area?, unit_price?}; " +
  "add_manual_line {option_id, section, description, qty?, uom?, unit_price, unit_cost?, area?}; add_exclusion {option_id, text}; " +
  "update_line {option_id, line_id, qty?, waste?, unit_price? (null = back to the card), unit_cost?, description?, client_note?, installer_note?, area?, include?}; " +
  "set_line_contractor {option_id, line_id, contractor}; remove_line {option_id, line_id}; set_crew {option_id, contractor or null}; " +
  "set_service_level {option_id, level: Contractor|Standard|Premium}; set_option_hst {option_id, on}; add_discount {option_id, label, amount}; " +
  "set_terms {discount_rate? (0.05 = 5%), discount_reason?, itemised?}.";

type Op = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown, max = 500): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

function need<T>(v: T | null | undefined, what: string, i: number): T {
  if (v === null || v === undefined || v === "") throw new ToolError(`Op ${i + 1}: ${what} is needed.`);
  return v;
}

function optionOf(q: EditorQuote, op: Op, i: number) {
  const id = need(text(op.option_id, 60), "option_id", i);
  const o = q.options.find((x) => x.id === id);
  if (!o) throw new ToolError(`Op ${i + 1}: no option ${id} on this version. Read it again with get_editor_quote.`);
  return o;
}

function lineOf(q: EditorQuote, op: Op, i: number) {
  const o = optionOf(q, op, i);
  const id = need(text(op.line_id, 60), "line_id", i);
  const l = o.lines.find((x) => x.id === id);
  if (!l) throw new ToolError(`Op ${i + 1}: no line ${id} in option ${o.name}.`);
  return { o, l };
}

function section(op: Op, i: number, dflt?: string): string {
  const s = text(op.section, 30) ?? dflt;
  if (!s || !(SECTIONS as readonly string[]).includes(s)) throw new ToolError(`Op ${i + 1}: section must be one of ${SECTIONS.join(", ")}.`);
  return s;
}

/** The optional figures any new or changed line may carry. A typed unit_price is the override the editor marks. */
function figures(op: Op): Partial<EditorLine> {
  const p: Partial<EditorLine> = {};
  if (num(op.qty) !== null) p.qty = num(op.qty);
  if (num(op.waste) !== null) p.waste = num(op.waste);
  if ("unit_price" in op) p.unitPrice = op.unit_price === null ? null : num(op.unit_price);
  if ("unit_cost" in op) p.costOverride = op.unit_cost === null ? null : num(op.unit_cost);
  if (text(op.area, 120) !== null) p.area = text(op.area, 120)!;
  return p;
}

const lastLineId = (q: EditorQuote, optionId: string) => q.options.find((o) => o.id === optionId)?.lines.at(-1)?.id ?? null;

export async function applyEdits(start: EditorQuote, ops: unknown[], entries: CardEntry[]): Promise<{ quote: EditorQuote; notes: string[] }> {
  if (ops.length === 0) throw new ToolError("No ops: nothing to change.");
  let q = start;
  const notes: string[] = [];
  for (const [i, raw] of ops.entries()) {
    if (!raw || typeof raw !== "object") throw new ToolError(`Op ${i + 1} isn't an object.`);
    const op = raw as Op;
    const kind = text(op.op, 40);
    switch (kind) {
      case "add_option": {
        q = addOption(q, text(op.name, 120) ?? undefined);
        const o = q.options.at(-1)!;
        if (text(op.description, 2000)) q = updateOption(q, o.id, { description: text(op.description, 2000)! });
        notes.push(`added option ${o.name} (${o.id})`);
        break;
      }
      case "duplicate_option": {
        const o = optionOf(q, op, i);
        q = duplicateOption(q, o.id);
        notes.push(`copied option ${o.name} as ${q.options.at(-1)?.id}`);
        break;
      }
      case "update_option": {
        const o = optionOf(q, op, i);
        q = updateOption(q, o.id, {
          ...(text(op.name, 120) ? { name: text(op.name, 120)! } : {}),
          ...(typeof op.description === "string" ? { description: op.description.slice(0, 2000) } : {}),
          ...(typeof op.recommended === "boolean" ? { recommended: op.recommended } : {}),
          ...(typeof op.not_offered === "boolean" ? { notOffered: op.not_offered } : {}),
        });
        break;
      }
      case "add_rate_line": {
        const o = optionOf(q, op, i);
        const key = need(text(op.entry_key, 200), "entry_key", i);
        const entry = entries.find((e) => e.key === key);
        if (!entry) throw new ToolError(`Op ${i + 1}: no Rate Card or Stair Item entry ${key}. Use search_rate_card.`);
        const contractor = text(op.contractor, 80) ?? undefined;
        if (contractor && entry.kind === "rate" && !entry.contractors.some((c) => c.name === contractor)) {
          throw new ToolError(`Op ${i + 1}: ${contractor} has no rate for ${entry.labourType} ${entry.spec}. They do: ${entry.contractors.map((c) => c.name).join(", ")}.`);
        }
        const line = { ...lineFromEntry(entry, section(op, i, entry.kind === "stair" ? "Stairs" : "Install"), contractor ?? o.crew ?? undefined, o.serviceLevel ?? "Standard"), ...figures(op) };
        q = addLine(q, o.id, line);
        notes.push(`added ${line.description} (${lastLineId(q, o.id)})${line.unitPrice != null ? ", price overridden" : ""}`);
        break;
      }
      case "add_product_line": {
        const o = optionOf(q, op, i);
        const want = text(op.record_id, 40) ?? text(op.sku, 60);
        need(want, "record_id or sku", i);
        const hits = await searchProducts(want!);
        const p = hits.find((h) => h.recordId === want || h.sku.toUpperCase() === want!.toUpperCase());
        if (!p) throw new ToolError(`Op ${i + 1}: no catalogue product ${want}. Use search_products.`);
        const line = { ...productLine(p, section(op, i, "Materials")), ...figures(op) };
        q = addLine(q, o.id, line);
        notes.push(`added ${line.description} (${lastLineId(q, o.id)})${line.unitPrice != null ? ", price overridden" : ""}`);
        break;
      }
      case "add_manual_line": {
        const o = optionOf(q, op, i);
        const sec = section(op, i);
        const line: EditorLine = { ...manualLine(sec, need(text(op.description, 500), "description", i)), ...figures(op) };
        if (text(op.uom, 20)) line.uom = text(op.uom, 20);
        if (sec !== "Exclusions" && sec !== "Discounts" && line.unitPrice == null) throw new ToolError(`Op ${i + 1}: a typed line needs unit_price (and unit_cost, our cost, so the margin is right).`);
        q = addLine(q, o.id, line);
        notes.push(`added typed line ${line.description} (${lastLineId(q, o.id)})${line.costOverride == null ? ", no cost given: the margin counts it as free" : ""}`);
        break;
      }
      case "add_exclusion": {
        const o = optionOf(q, op, i);
        q = addLine(q, o.id, exclusionLine(need(text(op.text, 500), "text", i)));
        break;
      }
      case "update_line": {
        const { o, l } = lineOf(q, op, i);
        const patch: Partial<EditorLine> = figures(op);
        if (typeof op.description === "string") patch.description = op.description.slice(0, 500);
        if (typeof op.client_note === "string") patch.clientNote = op.client_note.slice(0, 1000);
        if (typeof op.installer_note === "string") patch.installerNote = op.installer_note.slice(0, 1000);
        if (typeof op.include === "boolean") patch.include = op.include;
        q = updateLine(q, o.id, l.id, patch);
        if ("unit_price" in op) notes.push(op.unit_price === null ? `${l.description}: back to the card price` : `${l.description}: price overridden to ${op.unit_price}`);
        break;
      }
      case "set_line_contractor": {
        const { o, l } = lineOf(q, op, i);
        q = setContractor(q, o.id, l.id, need(text(op.contractor, 80), "contractor", i), entries);
        break;
      }
      case "remove_line": {
        const { o, l } = lineOf(q, op, i);
        q = removeLine(q, o.id, l.id);
        notes.push(`took ${l.description} off ${o.name}`);
        break;
      }
      case "set_crew": {
        const o = optionOf(q, op, i);
        const r = setCrew(q, o.id, text(op.contractor, 80), entries);
        q = r.quote;
        if (r.cannot.length) notes.push(`the crew has no rate for: ${r.cannot.map((x) => x.description).join("; ")}`);
        break;
      }
      case "set_service_level": {
        const o = optionOf(q, op, i);
        const level = text(op.level, 20);
        if (!level || !(SERVICE_LEVELS as readonly string[]).includes(level)) throw new ToolError(`Op ${i + 1}: level must be ${SERVICE_LEVELS.join(", ")}.`);
        const r = setServiceLevel(q, o.id, level as ServiceLevel, entries);
        q = r.quote;
        if (r.notRepriced.length) notes.push(`not repriced (typed or overridden): ${r.notRepriced.map((x) => x.description).join("; ")}`);
        break;
      }
      case "set_option_hst": {
        const o = optionOf(q, op, i);
        q = setOptionHst(q, o.id, op.on === true);
        break;
      }
      case "add_discount": {
        const o = optionOf(q, op, i);
        const amount = num(op.amount);
        if (!amount || amount <= 0) throw new ToolError(`Op ${i + 1}: amount must be dollars above 0.`);
        q = addDiscount(q, o.id, text(op.label, 120) ?? "Discount", amount);
        break;
      }
      case "set_terms": {
        const rate = num(op.discount_rate);
        if (rate !== null && (rate < 0 || rate >= 1)) throw new ToolError(`Op ${i + 1}: discount_rate is a fraction, 0.05 for 5%.`);
        q = setTerms(q, {
          ...(rate !== null ? { discountRate: rate } : {}),
          ...(typeof op.discount_reason === "string" ? { discountReason: op.discount_reason.slice(0, 200) } : {}),
          ...(typeof op.itemised === "boolean" ? { itemised: op.itemised } : {}),
        });
        break;
      }
      default:
        throw new ToolError(`Op ${i + 1}: unknown op ${String(op.op)}. Ops: ${EDIT_OPS}`);
    }
  }
  return { quote: q, notes };
}
