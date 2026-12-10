import { LINE, OPTION, VERSION } from "@/lib/airtable/fields";
import { sectionOf } from "@/lib/calc";
import { boughtOf, changeKindOf } from "@/lib/costs/kinds";
import { cleanSchedule, sameSchedule, scheduleField, versionScheduleField } from "@/lib/pricing/schedule";
import { bundleField, cleanBundle, sameBundle } from "@/lib/pricing/bundle";
import { levelOf } from "@/lib/pricing/service";
import { partValue, scopeValue } from "./scope";
import type { EditorLine, EditorOption, EditorQuote } from "@/lib/editor/model";

/**
 * Saving a version: what to write to Airtable so it matches the editor. Pure, no I/O, and the
 * only place the editor's data is turned into Airtable fields (tests/save.test.ts).
 *
 * Rules:
 * - Only records that already belong to this version are ever updated. Anything else the
 *   browser sends, whatever id it carries, is created new: a tampered or stale id can never
 *   reach a record on another quote.
 * - Nothing is deleted (the app has no delete). A removed line or option is detached from the
 *   version, which takes it out of every total; the record stays in Airtable as history.
 * - Only what changed is written; an untouched line costs no request.
 */

export type Fields = Record<string, unknown>;

export type SavePlan = {
  version: Fields;
  /** `client` is the editor's own id for it (2026-11-05), so an autosave can tell the editor the record it became. */
  createOptions: { ref: string; client?: string; fields: Fields }[];
  updateOptions: { id: string; fields: Fields }[];
  detachOptions: string[];
  /** `option` is an existing option's id, or the `ref` of one in createOptions. */
  createLines: { option: string; client?: string; fields: Fields }[];
  updateLines: { id: string; option: string; fields: Fields }[];
  detachLines: string[];
};

export const isRecordId = (v: unknown): v is string => typeof v === "string" && /^rec[A-Za-z0-9]{14}$/.test(v);

const LIMITS = { options: 20, linesPerOption: 200, text: 1000 };

/**
 * Airtable's own choices for the three select fields a line writes. Writes use typecast, which
 * would quietly add a new choice for anything else, so a value off these lists is saved blank.
 */
/** Quote Lines → Section, Airtable's own choices; a value off this list is saved blank. "Private" added 2026-10-22, "Discounts" 2026-11-04 (Airtable gets it by typecast on the first save that uses it). */
export const LINE_SECTIONS = ["Removal", "Prep", "Materials", "Install", "Moulding", "Stairs", "Refinish", "Paint", "Sand", "Disposal", "Delivery", "Other", "Private", "Discounts", "Exclusions"] as const;
export const LINE_TYPES = ["Material", "Install", "Removal", "Stairs", "Disposal", "Delivery", "Moulding", "Other", "Note"] as const;
/** The four stair units (2026-11-04, `STAIR_UNITS`) are added to Airtable's list by typecast on the first save that uses each. */
export const LINE_UOMS = ["sqft", "linear ft", "each", "piece", "hour", "roll", "flat", "steps", "sets", "ft", "pcs"] as const;
const oneOf = <T extends string>(list: readonly T[], v: string | null): T | null => (v !== null && (list as readonly string[]).includes(v) ? (v as T) : null);

// ---------- what the browser sends, made safe ----------

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown, max = LIMITS.text): string => (typeof v === "string" ? v.slice(0, max) : "");
const nullableText = (v: unknown, max = 200): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : null);
const SOURCE_KINDS = ["rate", "stair", "product", "profile", "manual"] as const;

function cleanLine(raw: unknown, i: number): EditorLine {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind = SOURCE_KINDS.includes(r.sourceKind as never) ? (r.sourceKind as EditorLine["sourceKind"]) : "manual";
  const sourceId = kind !== "manual" && isRecordId(r.sourceId) ? r.sourceId : null;
  return {
    id: typeof r.id === "string" ? r.id.slice(0, 40) : `line_${i}`,
    sourceKind: sourceId ? kind : "manual",
    sourceId,
    labourType: nullableText(r.labourType),
    spec: nullableText(r.spec),
    description: text(r.description),
    contractor: nullableText(r.contractor),
    // A new contractor picked on the line (2026-11-28); made on save by src/lib/quotes/newContractor.ts.
    ...(kind === "rate" && sourceId && nullableText(r.newContractor, 80) ? { newContractor: nullableText(r.newContractor, 80)!.replace(/\s+/g, " ") } : {}),
    materialId: kind === "rate" && isRecordId(r.materialId) ? r.materialId : null,
    // A typed line keeps its material too (2026-12-06): labour + material, as a Rate Card line's method + glue.
    ...((kind === "rate" || !sourceId) && num(r.materialPrice) !== null ? { materialPrice: num(r.materialPrice)! } : {}),
    ...((kind === "rate" || !sourceId) && num(r.materialCost) !== null ? { materialCost: num(r.materialCost)! } : {}),
    // A typed line's internal note / source for its cost (2026-12-06).
    ...(!sourceId && text(r.costSource, 1000).trim() ? { costSource: text(r.costSource, 1000).trim() } : {}),
    // The line's installer note (2026-12-10): staff only, any line.
    ...(text(r.installerNote, 1000).trim() ? { installerNote: text(r.installerNote, 1000).trim() } : {}),
    area: text(r.area, 200),
    uom: oneOf(LINE_UOMS, nullableText(r.uom, 40)),
    clientNote: text(r.clientNote),
    lineType: oneOf(LINE_TYPES, nullableText(r.lineType, 40)),
    section: oneOf(LINE_SECTIONS, nullableText(r.section, 40)),
    include: r.include !== false,
    qty: num(r.qty),
    waste: num(r.waste),
    unitPrice: num(r.unitPrice),
    unitPriceSnap: num(r.unitPriceSnap),
    unitCostSnap: num(r.unitCostSnap),
    costOverride: num(r.costOverride),
    manualCost: num(r.manualCost),
    minChargeSnap: num(r.minChargeSnap),
    noHst: r.noHst === true,
    ...(r.choiceLine === true ? { choiceLine: true as const } : {}),
    ...(typeof r.link === "string" && /^[a-z0-9]{2,16}$/.test(r.link) ? { link: r.link } : {}),
    ...(r.glueByWidth === true ? { glueByWidth: true as const } : {}),
    ...(num(r.boxSf) !== null && num(r.boxSf)! > 0 ? { boxSf: num(r.boxSf)! } : {}),
    ...(r.choiceLine === true && typeof r.choiceKey === "string" && /^ck[a-z0-9]{4,16}$/.test(r.choiceKey) ? { choiceKey: r.choiceKey } : {}),
    ...(changeKindOf(r.changeKind) ? { changeKind: changeKindOf(r.changeKind)! } : {}),
    ...(boughtOf(r.bought) ? { bought: boughtOf(r.bought)! } : {}),
    hasSource: Boolean(sourceId),
  };
}

/** The editor's quote as the server will trust it: types checked, sizes capped, unknown keys dropped. */
export function cleanEditorQuote(raw: unknown): EditorQuote {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const options = (Array.isArray(r.options) ? r.options : []).slice(0, LIMITS.options).map((o, i): EditorOption => {
    const x = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
    return {
      id: typeof x.id === "string" ? x.id.slice(0, 40) : `opt_${i}`,
      name: text(x.name, 120).trim() || `Option ${i + 1}`,
      description: text(x.description, 4000),
      recommended: x.recommended === true,
      serviceLevel: levelOf({ serviceLevel: typeof x.serviceLevel === "string" ? x.serviceLevel : null }),
      crew: text(x.crew, 80).trim() || null,
      privateLabel: text(x.privateLabel, 120).trim() || null,
      scope: scopeValue(x.scope),
      ...(partValue(x.part) ? { part: partValue(x.part)! } : {}),
      ...(x.notOffered === true ? { notOffered: true as const } : {}),
      ...(typeof x.showHst === "boolean" ? { showHst: x.showHst } : {}),
      ...(typeof x.sqftOk === "string" && /^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(x.sqftOk) ? { sqftOk: x.sqftOk } : {}),
      ...(cleanSchedule(x.schedule) ? { schedule: cleanSchedule(x.schedule)! } : {}),
      ...(typeof x.choiceGroup === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(x.choiceGroup) ? { choiceGroup: x.choiceGroup } : {}),
      lines: (Array.isArray(x.lines) ? x.lines : []).slice(0, LIMITS.linesPerOption).map(cleanLine),
    };
  });
  const rate = num(r.discountRate) ?? 0;
  return {
    quoteRecordId: isRecordId(r.quoteRecordId) ? r.quoteRecordId : null,
    customerName: "",
    siteAddress: "",
    siteCity: "",
    ghlContactId: null,
    ghlOpportunityId: null,
    addressStatus: null,
    projectNumber: null,
    notionProjectUrl: null,
    discountRate: Math.min(1, Math.max(0, rate)),
    discountReason: nullableText(r.discountReason, 120),
    itemised: r.itemised === true,
    showHst: r.showHst !== false,
    schedule: cleanSchedule(r.schedule),
    ...(cleanSchedule(r.combined) ? { combined: cleanSchedule(r.combined) } : {}),
    ...(cleanBundle(r.bundle) ? { bundle: cleanBundle(r.bundle) } : {}),
    options,
  };
}

// ---------- editor → Airtable fields ----------

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());

/**
 * What Airtable's Description formula shows for a card line with no typed wording. Saving that
 * same text as an override would pin it, so it is saved blank and the formula keeps it.
 */
const cardWording = (l: EditorLine) =>
  // A Material line always keeps its own words (2026-11-19): Airtable's fallback for a Material line names a catalogue
  // product, so a Rate Card material saved blank read back as "Material |  |" after the next autosave.
  l.sourceKind === "rate" && l.labourType && l.spec && l.lineType !== "Material" ? `${l.labourType} | ${l.spec}` : null;

export function lineFields(l: EditorLine, sortOrder: number): Fields {
  const wording = orNull(l.description);
  return {
    [LINE.label]: wording ? wording.slice(0, 120) : null,
    [LINE.lineType]: oneOf(LINE_TYPES, l.lineType),
    [LINE.section]: oneOf(LINE_SECTIONS, l.section),
    [LINE.sortOrder]: sortOrder,
    [LINE.choiceLine]: l.choiceLine === true,
    [LINE.installLink]: l.link ?? null,
    [LINE.glueByWidth]: l.glueByWidth === true,
    [LINE.boxSf]: l.boxSf && l.boxSf > 0 ? l.boxSf : null,
    [LINE.choiceKey]: l.choiceLine === true && l.choiceKey ? l.choiceKey : null,
    [LINE.changeKind]: changeKindOf(l.changeKind),
    // Any line says where it comes from (2026-12-06); blank = Stock.
    [LINE.bought]: boughtOf(l.bought),
    [LINE.area]: orNull(l.area),
    [LINE.qty]: l.qty,
    [LINE.uom]: oneOf(LINE_UOMS, l.uom),
    [LINE.waste]: l.waste,
    [LINE.unitPrice]: l.unitPrice,
    [LINE.unitPriceSnap]: l.unitPriceSnap,
    [LINE.unitCostSnap]: l.unitCostSnap,
    [LINE.minChargeSnap]: l.minChargeSnap,
    [LINE.manualCost]: l.manualCost,
    [LINE.costOverride]: l.costOverride,
    [LINE.descriptionOverride]: wording === cardWording(l) ? null : wording,
    [LINE.clientNote]: orNull(l.clientNote),
    [LINE.include]: l.include,
    // Only a material chooses its own HST; anywhere else the box stays clear so it can't mislead.
    [LINE.noHst]: sectionOf(l) === "Materials" && l.noHst === true,
    [LINE.rateItem]: l.sourceKind === "rate" && l.sourceId ? [l.sourceId] : [],
    [LINE.stairItem]: l.sourceKind === "stair" && l.sourceId ? [l.sourceId] : [],
    [LINE.product]: l.sourceKind === "product" && l.sourceId ? [l.sourceId] : [],
    [LINE.stairProfile]: l.sourceKind === "profile" && l.sourceId ? [l.sourceId] : [],
    [LINE.installMaterial]: l.sourceKind === "rate" && l.materialId ? [l.materialId] : [],
    [LINE.materialPrice]: (l.sourceKind === "rate" || l.sourceKind === "manual") && l.materialPrice !== undefined ? l.materialPrice : null,
    [LINE.materialCost]: (l.sourceKind === "rate" || l.sourceKind === "manual") && l.materialCost !== undefined ? l.materialCost : null,
    // A typed line's own contractor (2026-12-06); a card line's comes from its row (a lookup), so this stays blank there.
    [LINE.typedContractor]: l.sourceKind === "manual" ? orNull(l.contractor ?? "") : null,
    [LINE.typedCostSource]: l.sourceKind === "manual" ? orNull(l.costSource ?? "") : null,
    [LINE.installerNote]: orNull(l.installerNote ?? ""),
  };
}

export function optionFields(o: EditorOption, sortOrder: number): Fields {
  return {
    [OPTION.name]: o.name,
    [OPTION.description]: orNull(o.description),
    [OPTION.sortOrder]: sortOrder,
    [OPTION.recommended]: o.recommended,
    [OPTION.serviceLevel]: levelOf(o),
    [OPTION.crew]: o.crew?.trim() || null,
    [OPTION.privateLabel]: o.privateLabel?.trim() || null,
    [OPTION.scope]: o.scope ?? null,
    [OPTION.part]: o.part ?? null,
    [OPTION.notOffered]: o.notOffered === true,
    [OPTION.sqftOk]: o.sqftOk ?? null,
    // Its own HST (2026-11-04); blank follows the version's Show HST, as every option did before.
    [OPTION.chargeHst]: o.showHst === undefined ? null : o.showHst ? "Charged" : "Off",
    // Its own payment schedule (2026-11-26); blank follows the version's, else automatic.
    [OPTION.paymentSchedule]: scheduleField(o.schedule),
    // Flooring choices (2026-11-26).
    [OPTION.choiceGroup]: o.choiceGroup ?? null,
  };
}

const same = (a: Fields, b: Fields) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `original` is the version as Airtable has it now (null for a brand-new version); `edited` is
 * what the editor holds. Returns the smallest set of writes that makes Airtable match.
 */
export function planSave(original: EditorQuote | null, edited: EditorQuote): SavePlan {
  const plan: SavePlan = { version: {}, createOptions: [], updateOptions: [], detachOptions: [], createLines: [], updateLines: [], detachLines: [] };

  if (!original || original.discountRate !== edited.discountRate) plan.version[VERSION.discountRate] = edited.discountRate;
  if (!original || original.showHst !== edited.showHst) plan.version[VERSION.showHst] = edited.showHst;
  if (!original || (original.discountReason ?? null) !== (edited.discountReason ?? null)) plan.version[VERSION.discountReason] = edited.discountReason ?? null;
  if (!original || !!original.itemised !== !!edited.itemised) plan.version[VERSION.itemised] = !!edited.itemised;
  // The default schedule is saved blank, so a quote nobody changed the schedule on stays blank (2026-10-27).
  // Since 2026-11-26 the same field also holds the combined schedule.
  const versionField = versionScheduleField(edited.schedule, edited.combined);
  if (original ? !sameSchedule(original.schedule, edited.schedule) || !sameSchedule(original.combined, edited.combined) : versionField !== null) plan.version[VERSION.paymentSchedule] = versionField;
  // The bundle discount (2026-11-30), its own field; blank when there is none. Locked option ids are renamed in carryOut().
  const bundle = bundleField(edited.bundle);
  if (original ? !sameBundle(original.bundle, edited.bundle) : bundle !== null) plan.version[VERSION.bundle] = bundle;

  const oldOptions = new Map((original?.options ?? []).map((o, i) => [o.id, { o, i }]));
  const oldLines = new Map((original?.options ?? []).flatMap((o) => o.lines.map((l, i) => [l.id, { l, i, option: o.id }] as const)));
  const keptOptions = new Set<string>();
  const keptLines = new Set<string>();

  edited.options.forEach((o, oi) => {
    const before = oldOptions.get(o.id);
    let optionRef: string;
    if (before) {
      keptOptions.add(o.id);
      optionRef = o.id;
      const now = optionFields(o, oi + 1);
      if (!same(now, optionFields(before.o, before.i + 1))) plan.updateOptions.push({ id: o.id, fields: now });
    } else {
      optionRef = `new:${oi}`;
      plan.createOptions.push({ ref: optionRef, client: o.id, fields: optionFields(o, oi + 1) });
    }

    o.lines.forEach((l, li) => {
      const now = lineFields(l, li + 1);
      const prev = oldLines.get(l.id);
      // A line counts as existing only if it was on this version, and was not already claimed.
      if (prev && !keptLines.has(l.id)) {
        keptLines.add(l.id);
        const moved = prev.option !== optionRef;
        if (moved || !same(now, lineFields(prev.l, prev.i + 1))) plan.updateLines.push({ id: l.id, option: optionRef, fields: now });
      } else {
        plan.createLines.push({ option: optionRef, client: l.id, fields: now });
      }
    });
  });

  for (const id of oldOptions.keys()) if (!keptOptions.has(id)) plan.detachOptions.push(id);
  for (const id of oldLines.keys()) if (!keptLines.has(id)) plan.detachLines.push(id);
  return plan;
}

/**
 * Whether Airtable already holds exactly what the editor sends, only under its own record ids
 * (2026-11-05): a save whose answer was lost on the way back (signal dropped) landed, and the
 * editor still has its own ids for what it created. Returns the editor id -> record id map when it
 * did, null when anything differs. Options and lines are paired in order, so a different number of
 * either is never the same.
 */
export function alreadySaved(original: EditorQuote, edited: EditorQuote): Record<string, string> | null {
  if (original.options.length !== edited.options.length) return null;
  if (edited.options.some((o, i) => o.lines.length !== original.options[i].lines.length)) return null;
  const ids: Record<string, string> = {};
  const paired: EditorQuote = {
    ...edited,
    options: edited.options.map((o, i) => {
      const was = original.options[i];
      if (o.id !== was.id) ids[o.id] = was.id;
      return {
        ...o,
        id: was.id,
        lines: o.lines.map((l, j) => {
          if (l.id !== was.lines[j].id) ids[l.id] = was.lines[j].id;
          return { ...l, id: was.lines[j].id };
        }),
      };
    }),
  };
  return planIsEmpty(planSave(original, paired)) ? ids : null;
}

export const planIsEmpty = (p: SavePlan) =>
  Object.keys(p.version).length === 0 &&
  p.createOptions.length + p.updateOptions.length + p.detachOptions.length + p.createLines.length + p.updateLines.length + p.detachLines.length === 0;

/**
 * A short fingerprint of a version's content. The editor is given the one for what it opened;
 * a save is refused if Airtable no longer matches it, so nobody's newer work is overwritten.
 */
export function fingerprint(q: EditorQuote): string {
  // A schedule joins the fingerprint only when it isn't the default, so versions saved before it existed keep theirs (2026-10-27).
  const sched = scheduleField(q.schedule);
  const combined = scheduleField(q.combined);
  // The bundle discount (2026-11-30) joins only when set, so versions saved before it keep their fingerprint.
  const bundle = bundleField(q.bundle);
  const s = JSON.stringify({ d: q.discountRate, h: q.showHst, r: q.discountReason ?? null, i: !!q.itemised, ...(sched ? { s: sched } : {}), ...(combined ? { c: combined } : {}), ...(bundle ? { b: bundle } : {}), o: q.options });
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(16).padStart(8, "0")}-${s.length.toString(16)}`;
}

/**
 * Changes after acceptance (2026-10-27, from Albert's test: pressing Make a change twice gave Change 1
 * and Change 2 with nothing sent). One change is open at a time: a draft change is reopened, never
 * duplicated. Numbers count only the changes the customer was sent, so a draft that was replaced or
 * thrown away leaves no gap.
 */
export function changeSlot(versions: { id: string; status: string | null; changeNo: number | null; sentAt: string | null }[]): { open: string | null; next: number } {
  const open = versions.find((v) => v.status === "Draft" && (v.changeNo ?? 0) > 0)?.id ?? null;
  const sent = versions.filter((v) => (v.changeNo ?? 0) > 0 && v.sentAt).map((v) => v.changeNo as number);
  return { open, next: Math.max(0, ...sent) + 1 };
}

/**
 * Why Save as new version is refused, or null. The agreed quote (accepted or won) and a change are
 * never copied into an ordinary version: a copy would go out as a fresh quote to accept, not as a
 * change for the record. They change only through Make a change.
 */
export function newVersionRefusal(from: { changeNo: number | null; agreed: boolean }): string | null {
  if (from.agreed) return "This is the accepted quote. To change it, use Make a change on the quote page.";
  if ((from.changeNo ?? 0) > 0) return "This is a change to the accepted quote. Save it here, or use Make a change on the quote page for the next one.";
  return null;
}

/**
 * Why a draft's basis can't be switched in place, or null (Albert, 2026-11-07: pick Preliminary or Measured on
 * the edit screen before it goes out). Only an ordinary Draft: a sent version keeps the basis it went out as, and
 * a change to the accepted quote is always Measured.
 */
/**
 * Measured quotes out with the customer before (Albert, 2026-11-07: "if 2 or more measured quotes have went out in the
 * past; there shouldn't be the option to switch to preliminary anymore"). At MEASURED_LOCK of them, a new or draft
 * version is Measured only. Counts ordinary versions (not changes) whose Basis is Measured and that went out: Sent At
 * set and no longer a Draft (Sent, Superseded, Accepted, Won, Lost, Expired).
 */
export const MEASURED_LOCK = 2;

export function measuredOut(versions: { basis: string | null; sentAt: string | null; status: string | null; changeNo: number | null }[]): number {
  return versions.filter((v) => v.basis === "Measured" && Boolean(v.sentAt) && v.status !== "Draft" && !((v.changeNo ?? 0) > 0)).length;
}

export const preliminaryLocked = (out: number) => out >= MEASURED_LOCK;

export const PRELIM_LOCKED_WORDS = `${MEASURED_LOCK} measured quotes have already gone out, so it can't go back to a preliminary.`;

/** Preliminary refused once the quote has had MEASURED_LOCK measured quotes out; null when it may be either. */
export const prelimRefusal = (basis: string, out: number) => (basis === "Preliminary" && preliminaryLocked(out) ? PRELIM_LOCKED_WORDS : null);

export function basisRefusal(v: { status: string | null; changeNo: number | null }, basis: string, out = 0): string | null {
  if (basis !== "Preliminary" && basis !== "Measured") return "Choose Preliminary or Measured.";
  const locked = prelimRefusal(basis, out);
  if (locked) return locked;
  if (v.status !== "Draft") return `This version is ${(v.status ?? "not a draft").toLowerCase()}, so it keeps the basis it went out as. Pick the next draft's basis beside Save as the next draft.`;
  if ((v.changeNo ?? 0) > 0) return "A change to the accepted quote is always measured.";
  return null;
}

/**
 * The quote's working draft (2026-10-30, vault 05_decisions/2026-10-30-quote-one-working-quote): staff work on one
 * quote and sending takes the snapshot, so there is at most one ordinary draft. The newest Draft that isn't a change,
 * other than `self`; null when there is none.
 */
export function workingDraft(versions: { id: string; status: string | null; changeNo: number | null; version: number | null }[], self?: string): { id: string; version: number | null } | null {
  const drafts = versions.filter((v) => v.id !== self && v.status === "Draft" && !((v.changeNo ?? 0) > 0)).sort((a, b) => (b.version ?? 0) - (a.version ?? 0));
  return drafts[0] ? { id: drafts[0].id, version: drafts[0].version } : null;
}
