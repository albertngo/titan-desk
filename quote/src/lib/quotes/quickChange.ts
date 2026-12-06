import "server-only";
import { optionHst, optionTotals, priceUsed, round2, sectionOf } from "@/lib/calc";
import { requireQuoterPerson } from "@/lib/auth";
import { buildCatalogue, discountLine, fromQuote, lineFromEntry, manualLine, type EditorLine, type EditorQuote } from "@/lib/editor/model";
import { coLineProblem, creditTakeOff, discountWords, type CoLine, type CreditLine } from "@/lib/change/quick";
import type { PackCheck } from "@/lib/change/coReturn";
import { keyId } from "@/lib/costs/external";
import { fingerprint } from "./savePlan";
import { optionScope } from "./scope";
import { loadContract } from "./contract";
import { contractOptions } from "./externalCosts";
import { packCheck, parkReturns, type CoReturnIn, type CoReturnOut } from "./coReturn";
import { getQuote, getRateCard, productCodes, productFacts } from "./load";
import { makeChange, saveVersion } from "./save";

/**
 * +C/O, the quick change order (Albert, 2026-11-27; vault 05_decisions/2026-11-27-quote-change-order-label): a few lines
 * added to a won project from All quotes, without opening the editor. It goes the way a change always goes: Make a change
 * (the open change is reopened, else the next one is started from the contract as it stands, `makeChange()`), the lines
 * are added to it and it is saved as the editor saves (`saveVersion()`, same checks and refusals). It stays a Draft:
 * staff review it on the quote page and send it for the record there, as any change (Changes after acceptance).
 *
 * Three kinds since 2026-12-02 (rules: src/lib/change/quick.ts):
 * - Work: a Rate Card row or Stair Item (priced from the card, the rate typed over it when it differs) or a typed line
 *   with what it costs us. Change Kind = Work.
 * - Credit: lowers a contract line (the line is found again on the change by its option, source and words) by whole boxes
 *   or its own unit, so price and cost come down together; or a typed "Credit: ..." line at a negative price with an
 *   optional cost. The reason goes in Client Note. Change Kind = Credit.
 * - Discount: a Discounts line, "Discount · reason", no cost. Not through the editor's addDiscount(), so the customer's
 *   price moves (an accepted price would otherwise hold it). Change Kind = Discount.
 * Writes nothing itself: save.ts does.
 */

export type QuickChangeInput = { lines: CoLine[] };
export type QuickChangeResult =
  | { ok: true; versionId: string; before: number | null; after: number; added: number; returns: CoReturnOut[] }
  | { ok: false; message: string };

const words = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
type Keyed = Pick<EditorLine, "section" | "sourceKind" | "sourceId" | "description">;
/** A line's key on the credit form: its option, section, source and words, the same on the contract and on the change. */
const creditKey = (option: string, l: Keyed) => keyId(`${words(option)}|${sectionOf(l)}|${l.sourceKind}:${l.sourceId ?? ""}|${words(l.description)}`);
/** A line a credit can lower: included, priced above zero, with a quantity; not a discount, note or private line. */
const creditable = (l: Pick<EditorLine, "section" | "include" | "qty"> & Parameters<typeof priceUsed>[0]) =>
  l.include && (l.qty ?? 0) > 0 && priceUsed(l) > 0 && !["Discounts", "Exclusions", "Private"].includes(sectionOf(l));

export async function quickChange(versionId: string, input: QuickChangeInput): Promise<QuickChangeResult> {
  await requireQuoterPerson();
  const lines = Array.isArray(input?.lines) ? input.lines.slice(0, 20) : [];
  if (lines.length === 0) return { ok: false, message: "Add at least one line." };
  for (const l of lines) {
    const bad = coLineProblem(l);
    if (bad) return { ok: false, message: bad };
  }
  const any = await getQuote(versionId);
  const contractId = any?.link?.contractVersionId;
  if (!any?.link || !contractId) return { ok: false, message: "This quote has no contract yet, so there is nothing to change." };

  // The change: reopened if one is open, else started from the contract as it stands.
  const made = await makeChange(contractId);
  if (!made.ok) return { ok: false, message: made.message };
  const change = await getQuote(made.versionId);
  if (!change) return { ok: false, message: "The change couldn't be read back." };
  if (change.status !== "Draft") return { ok: false, message: `The open change is ${change.status ?? "not a draft"}, so lines can't be added here. Open it on the quote page.` };

  const original = fromQuote(change);
  const offered = original.options.filter((o) => !o.notOffered);
  if (offered.length === 0) return { ok: false, message: "The change has no option to add lines to." };
  // Stairs lines go on the stairs option and everything else on the first other one, when the project has both.
  const target = (section: string) => (section === "Stairs" ? offered.find((o) => optionScope(o) === "Stairs") : offered.find((o) => optionScope(o) !== "Stairs")) ?? offered[0];
  const picked = lines.some((l) => l.kind === "work" && l.entryKey);
  const entries = picked ? await getRateCard().then((c) => buildCatalogue(c.rates, c.stairs, c.materials ?? [])) : [];
  const boxes = lines.some((l) => l.target?.boxes) ? await boxSizes(original) : {};

  let edited: EditorQuote = original;
  const added: { option: string; line: EditorLine }[] = [];
  const returns: CoReturnIn[] = [];
  for (const l of lines) {
    const reason = l.reason?.trim() ?? "";
    if (l.kind === "discount") {
      added.push({ option: offered[0].id, line: { ...discountLine(discountWords(reason), l.rate), changeKind: "Discount" } });
      continue;
    }
    if (l.kind === "credit" && l.target) {
      const t = l.target;
      const at = edited.options.flatMap((o) => o.lines.filter((x) => creditable(x) && creditKey(o.name, x) === t.key).map((x) => ({ o, x })));
      if (at.length !== 1) return { ok: false, message: at.length ? `"${l.description}" is on the change twice, so the credit can't tell which. Lower it in the full editor.` : `"${l.description}" isn't on the change any more. Open the change in the full editor.` };
      const { o, x } = at[0];
      const off = creditTakeOff({ qty: x.qty ?? 0, waste: x.waste ?? 0, boxSf: x.boxSf ?? boxes[x.sourceId ?? ""] ?? null }, t);
      if (!off) return { ok: false, message: `That takes more off "${l.description}" than the change has (${x.qty} ${x.uom ?? ""}).`.replace(" )", ")") };
      edited = { ...edited, options: edited.options.map((p) => (p.id !== o.id ? p : { ...p, lines: p.lines.map((y) => (y.id !== x.id ? y : { ...y, qty: round2((y.qty ?? 0) - off.qty), changeKind: "Credit", clientNote: reason.slice(0, 200) })) })) };
      if (t.boxes) returns.push({ boxes: t.boxes, what: x.description, boxSf: x.boxSf ?? boxes[x.sourceId ?? ""] ?? null, sourceId: x.sourceKind === "product" ? x.sourceId ?? null : null });
      continue;
    }
    const entry = l.kind === "work" && l.entryKey ? entries.find((e) => e.key === l.entryKey) : undefined;
    if (l.kind === "work" && l.entryKey && !entry) return { ok: false, message: `"${l.description}" is no longer on the Rate Card. Type it as a line instead.` };
    const base = entry ? lineFromEntry(entry, l.section) : manualLine(l.section, l.description.trim());
    const credit = l.kind === "credit";
    const rate = credit ? -Math.abs(l.rate) : l.rate;
    const own = !entry && l.ourCost != null ? (credit ? -Math.abs(l.ourCost) : l.ourCost) : null;
    added.push({ option: target(l.section).id, line: {
      ...base,
      description: credit ? `Credit: ${l.description.trim()}` : entry && l.description.trim() ? l.description.trim() : base.description,
      qty: l.qty,
      uom: l.uom?.trim() || base.uom,
      // The card's price stays the snapshot; a different typed rate is an override, as in the editor. A typed line has no card.
      unitPrice: entry && base.unitPriceSnap !== null && round2(base.unitPriceSnap) === round2(rate) ? null : rate,
      // What it costs us (2026-12-02): a typed line's own figure per unit, so its margin is true.
      ...(own !== null ? { costOverride: own } : {}),
      waste: null,
      changeKind: credit ? "Credit" : "Work",
      ...(reason ? { clientNote: reason.slice(0, 200) } : {}),
    } });
  }
  edited = { ...edited, options: edited.options.map((o) => ({ ...o, lines: [...o.lines, ...added.filter((b) => b.option === o.id).map((b) => b.line)] })) };
  const saved = await saveVersion(change.id, edited, fingerprint(original));
  if (!saved.ok) return { ok: false, message: saved.message };

  const after = round2(edited.options.filter((o) => !o.notOffered).reduce((a, o) => a + optionTotals(o.lines, edited.discountRate, optionHst(edited, o)).total, 0));
  const contract = await loadContract(any.link.quoteRecordId).catch(() => null);
  // Boxes back (2026-12-06): a parked Lightspeed return sale each when Settings has it on, else the RETURN post as before.
  const parked = await parkReturns(any.link.projectNumber ?? null, returns);
  return { ok: true, versionId: change.id, before: contract?.contract.totals.total ?? null, after, added: lines.length, returns: parked };
}

/** Square feet per box for the catalogue products on a quote, by record id. */
async function boxSizes(q: EditorQuote): Promise<Record<string, number>> {
  const ids = q.options.flatMap((o) => o.lines.filter((l) => l.sourceKind === "product" && l.sourceId).map((l) => l.sourceId!));
  const facts = await productFacts(ids);
  return Object.fromEntries(Object.entries(facts).flatMap(([id, f]) => (f.boxSf ? [[id, f.boxSf]] : [])));
}

/** The contract's lines a credit can lower, with the catalogue facts the picker and the pack check need. */
async function creditRows(versionId: string) {
  const any = await getQuote(versionId);
  if (!any?.link?.contractVersionId) return null;
  const options = await contractOptions(any.link.quoteRecordId);
  const lines = fromQuote({ ...any, options }).options.flatMap((o) => o.lines.map((l) => ({ o: o.name, l })));
  const ids = lines.filter(({ l }) => l.sourceKind === "product" && l.sourceId).map(({ l }) => l.sourceId!);
  const [facts, codes] = ids.length ? await Promise.all([productFacts(ids), productCodes(ids)]) : [{}, {}] as const;
  const rows = lines.filter(({ l }) => creditable(l)).slice(0, 80).map(({ o, l }) => {
    const code = l.sourceKind === "product" && l.sourceId ? (codes as Partial<Awaited<ReturnType<typeof productCodes>>>)[l.sourceId] : undefined;
    const fact = l.sourceId ? (facts as Partial<Awaited<ReturnType<typeof productFacts>>>)[l.sourceId] : undefined;
    const line: CreditLine = {
      key: creditKey(o, l),
      option: o,
      section: sectionOf(l),
      description: l.description,
      uom: l.uom,
      qty: l.qty ?? 0,
      waste: l.waste ?? 0,
      price: priceUsed(l),
      boxSf: sectionOf(l) === "Materials" ? (l.boxSf ?? fact?.boxSf ?? null) : null,
      sku: code?.sku ?? null,
    };
    return { line, lightspeedId: code?.lightspeedId ?? null };
  });
  return { projectNumber: any.link.projectNumber ?? null, rows };
}

/** For the +C/O card's Credit: the contract's lines a credit can lower, with their box size and SKU. */
export async function coCreditLines(versionId: string): Promise<CreditLine[]> {
  await requireQuoterPerson();
  return (await creditRows(versionId))?.rows.map((r) => r.line) ?? [];
}

/**
 * For the +C/O card's Credit (2026-12-06; vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check): each boxed line on or
 * off the job's Lightspeed pack sale, read through Make in check mode. Null when it can't be told.
 */
export async function coPackCheck(versionId: string): Promise<PackCheck | null> {
  await requireQuoterPerson();
  const got = await creditRows(versionId);
  if (!got) return null;
  return packCheck(got.projectNumber, got.rows.map((r) => ({ key: r.line.key, boxed: !!r.line.boxSf, lightspeedId: r.lightspeedId })));
}

/** For the +C/O card: the Rate Card rows and Stair Items to pick from, by name, with their unit and price. */
export type CoPick = { key: string; label: string; uom: string | null; rate: number | null; stairs: boolean };

export async function coPicks(): Promise<CoPick[]> {
  await requireQuoterPerson();
  const card = await getRateCard();
  return buildCatalogue(card.rates, card.stairs, card.materials ?? []).map((e) =>
    e.kind === "stair"
      ? { key: e.key, label: e.name, uom: e.unit ?? null, rate: e.rate, stairs: true }
      : { key: e.key, label: e.wording || `${e.labourType} | ${e.spec}`, uom: e.uom, rate: lineFromEntry(e, "Install").unitPriceSnap, stairs: false },
  );
}
