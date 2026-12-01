/**
 * Materials linked to their install, and glue for wide planks (Albert, 2026-11-30; vault
 * 05_decisions/2026-11-30-quote-wide-plank-glue-and-linked-materials). Pure, no I/O.
 *
 * Linked materials ("When there is MULTIPLE material installations; the material(s) multiple options should have a
 * select to link to the install in question. Changing the install sqft should also adjust the linked material(s) sqft"):
 * an Install line and the Materials lines tied to it share a short key, `link` (Quote Lines → Install Link). A material
 * takes its install's square feet when it is linked and every time the install's square feet change (`followInstall()`);
 * its waste stays its own. Each linked flooring offered in several choices is its own group of choices (choices.ts).
 *
 * Wrong type ("vinyl in a engineer T&G install… flag and/or not allow"; Albert chose "Block it"): an install names what
 * it lays (`installKind()`, from its Rate Card specification) and a material what it is (`floorType()`, from the
 * catalogue's Category, else its words). A material that doesn't fit can't be linked there (`fits()`); one that slipped
 * through is flagged and stops a send (`linkProblems()`). Solid and engineered hardwood both go on either hardwood T&G.
 *
 * Wide planks ("When the hardwood/engineer flooring option reaches width 7in+. The installation should always have a
 * glue option"; Albert chose "Nail + glue assist, same glue"): a solid or engineered hardwood 7 in or wider (catalogue
 * Width) linked to a Nail-down hardwood T&G install moves that install to Nail + Glue Assist (`glueForWidth()`), with the
 * glue already picked on another assist line of the option's floorings, else the row's standard assist glue. The line is
 * marked `glueByWidth`; with a narrower flooring it goes back to Nail down. A method picked by hand (any glue method) is
 * never touched: it is locked (Albert, same day: "Is there a way to 'lock' the install method").
 */
import { lineTotal, sectionOf } from "@/lib/calc";
import { levelOf, type ServiceLevel } from "@/lib/pricing/service";
import { bestContractor, lineFromEntry, sameCrew, type CardEntry, type EditorLine, type EditorOption, type EditorQuote } from "./model";

/** What the editor knows about a catalogue product on a line (2026-11-30), by record id. */
export type ProductFacts = { boxSf: number | null; category: string | null; widthIn: number | null; profile: string | null };
export type FactsMap = Readonly<Record<string, ProductFacts | null | undefined>>;

/** A plank this wide or wider gets glue (Albert: "width 7in+"). */
export const WIDE_PLANK_IN = 7;

// ---------- what an install lays, and what a material is ----------

export type InstallKind = "hardwood-tg" | "engineered-click" | "resilient-click" | "click-any" | "herringbone-wood" | "herringbone-click" | "vinyl-glue" | "tile";
export type FloorType = "solid" | "engineered" | "lvp" | "laminate" | "tile" | "carpet";
export type Profile = "tg" | "click";

const NOT_INSTALL = /^(refinish|sand|paint|moulding)$/i;
/**
 * Install work that lies under or beside a floor rather than laying one: subfloor, a stand-alone glue add-on ("GLUE ASSIST
 * - Hardwood", "GLUE - Hardwood Full Gluedown (WITH Nail)"), cork underlayment, screws. A method's own glue ("(Nail + Glue
 * Assist)", "(Staple + Glue Assist)") is part of laying the floor and doesn't count.
 */
const NOT_A_FLOOR = /subfloor|^\s*glue assist|^\s*glue - hardwood|cork|screws/i;

/** A line as the editor holds it, or as Airtable gives it to the server (words may be null there). */
type Words = { spec: string | null; description: string | null };
type Source = Words & Pick<EditorLine, "sourceKind" | "sourceId">;
/** What the send check needs of a line (2026-11-30): an editor line or a saved Quote Line. */
export type LinkLine = Source & Pick<EditorLine, "id" | "section" | "lineType" | "uom" | "labourType" | "include"> & { link?: string | null; area?: string | null };

const words = (l: Words) => `${l.spec ?? ""} ${l.description ?? ""}`;

/** An Install line a material can be linked to: square feet of a floor being laid. */
export function isLinkableInstall(l: Pick<EditorLine, "section" | "lineType" | "uom" | "labourType"> & Words): boolean {
  if (sectionOf(l) !== "Install") return false;
  if (l.uom && l.uom !== "sqft") return false;
  if (l.labourType && NOT_INSTALL.test(l.labourType)) return false;
  return !NOT_A_FLOOR.test(l.spec ?? "") && !NOT_A_FLOOR.test(l.spec ? "" : (l.description ?? ""));
}

/** What an install lays, from its Rate Card specification (else its words); null = not known, so nothing is checked. */
export function installKind(l: Words): InstallKind | null {
  const t = (l.spec || l.description || "").toLowerCase();
  if (/herringbone/.test(t)) return /click/.test(t) ? "herringbone-click" : "herringbone-wood";
  // Every click install lays any click floor, vinyl, laminate or engineered (Albert, 2026-12-01: "fold in vinyl laminate
  // click install to include engineer as well, as they will be the same, so that it will accept all types of click").
  if (/click/.test(t)) return "click-any";
  if (/hardwood/.test(t) && /t&g|tongue/.test(t)) return "hardwood-tg";
  if (/vinyl/.test(t) && /glue ?down|gluedown/.test(t)) return "vinyl-glue";
  if (/\btiles?\b/.test(t)) return "tile";
  return null;
}

const CATEGORY: Record<string, FloorType> = {
  "solid hardwood": "solid",
  "engineered hardwood": "engineered",
  lvp: "lvp",
  lvt: "lvp",
  laminate: "laminate",
  "tile / stone": "tile",
  stone: "tile",
  carpet: "carpet",
};

/** What a material is: the catalogue's Category for a product, else read from its words (a Rate Card material row, a typed line). */
export function floorType(l: Source, facts: FactsMap): FloorType | null {
  const f = l.sourceKind === "product" && l.sourceId ? facts[l.sourceId] : null;
  const cat = f?.category ? CATEGORY[f.category.trim().toLowerCase()] : undefined;
  if (cat) return cat;
  const t = words(l).toLowerCase();
  if (/vinyl|\blvp\b|\blvt\b|\bspc\b/.test(t)) return "lvp";
  if (/laminate/.test(t)) return "laminate";
  if (/\btiles?\b|porcelain|ceramic|marble|travertine|slate/.test(t)) return "tile";
  if (/carpet/.test(t)) return "carpet";
  if (/engineer|\beng\b/.test(t)) return "engineered";
  if (/hardwood|\bsolid\b/.test(t)) return "solid";
  return null;
}

/** How a material joins: the catalogue's Install profile, else its words; null = not known. */
export function profileOf(l: Source, facts: FactsMap): Profile | null {
  const f = l.sourceKind === "product" && l.sourceId ? facts[l.sourceId] : null;
  const p = (f?.profile ?? "").toLowerCase();
  if (/click/.test(p)) return "click";
  if (/t&g|tongue/.test(p)) return "tg";
  const t = words(l).toLowerCase();
  if (/click/.test(t)) return "click";
  if (/t&g|tongue/.test(t)) return "tg";
  return null;
}

const TYPE_WORDS: Record<FloorType, string> = { solid: "Solid hardwood", engineered: "Engineered hardwood", lvp: "Vinyl", laminate: "Laminate", tile: "Tile", carpet: "Carpet" };
const KIND_TYPES: Record<InstallKind, FloorType[]> = {
  "hardwood-tg": ["solid", "engineered"],
  "engineered-click": ["engineered"],
  "resilient-click": ["lvp", "laminate"],
  "click-any": ["lvp", "laminate", "engineered"],
  "herringbone-wood": ["solid", "engineered"],
  "herringbone-click": ["lvp", "laminate", "engineered"],
  "vinyl-glue": ["lvp"],
  tile: ["tile"],
};
/** A click install never lays a T&G plank, and a hardwood T&G install never a click one. */
const KIND_PROFILE: Partial<Record<InstallKind, Profile>> = { "hardwood-tg": "tg", "engineered-click": "click", "resilient-click": "click", "click-any": "click", "herringbone-click": "click" };

/**
 * Whether a material fits an install: `ok` false with the reason when it plainly doesn't ("Vinyl doesn't go on Engineered
 * Hardwood T&G install"). Not knowing what either is counts as fitting: nothing is checked on a guess.
 */
export function fits(install: Words, material: Source, facts: FactsMap): { ok: boolean; why: string | null } {
  const kind = installKind(install);
  const type = floorType(material, facts);
  if (!kind || !type) return { ok: true, why: null };
  const name = installName(install);
  if (!KIND_TYPES[kind].includes(type)) return { ok: false, why: `${TYPE_WORDS[type]} doesn't go on ${name}.` };
  const want = KIND_PROFILE[kind];
  const has = profileOf(material, facts);
  if (want && has && want !== has) return { ok: false, why: `A ${has === "click" ? "click" : "T&G"} ${TYPE_WORDS[type].toLowerCase()} doesn't go on ${name}.` };
  return { ok: true, why: null };
}

/** An install's short name for the link select and the flags: its words up to the glue, with its area when it has one. */
export function installName(l: Words & { area?: string | null }): string {
  const base = (l.description || l.spec || "Install").split(" · ")[0].trim();
  return l.area?.trim() ? `${base} (${l.area.trim()})` : base;
}

// ---------- links ----------

const keyOf = () => Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, "x").padEnd(6, "0");

/** A material's install on its option, or null. */
export const installOf = <L extends LinkLine>(o: { lines: L[] }, m: { link?: string | null }): L | null => (m.link ? (o.lines.find((l) => l.link === m.link && isLinkableInstall(l)) ?? null) : null);

/** The materials linked to an install on its option, in order. */
export const materialsOf = (o: Pick<EditorOption, "lines">, install: Pick<EditorLine, "link">) =>
  install.link ? o.lines.filter((l) => l.link === install.link && sectionOf(l) === "Materials") : [];

/** The installs a material line can be linked to on its option, each with whether this material fits it. */
export function linkTargets(o: Pick<EditorOption, "lines">, m: EditorLine, facts: FactsMap): { line: EditorLine; name: string; ok: boolean; why: string | null }[] {
  return o.lines.filter(isLinkableInstall).map((line) => ({ line, name: installName(line), ...fits(line, m, facts) }));
}

/** Copy `fn`'s change to every option of `o`'s flooring choices group (or just `o`). */
const groupOf = (q: EditorQuote, o: EditorOption) => (o.choiceGroup ? q.options.filter((x) => x.choiceGroup === o.choiceGroup) : [o]);

/**
 * Link a Materials line to an install on its option, or unlink it (`installLineId` null). The material takes the
 * install's square feet. A flooring offered in several choices is linked on every one of them (they share the install).
 * Refused, with the reason, when the material doesn't fit the install or another of the option's flooring choices is
 * already linked there.
 */
export function linkMaterial(q: EditorQuote, optionId: string, materialLineId: string, installLineId: string | null, facts: FactsMap): { quote: EditorQuote; refused: string | null } {
  const o = q.options.find((x) => x.id === optionId);
  const m = o?.lines.find((l) => l.id === materialLineId);
  if (!o || !m) return { quote: q, refused: null };
  const group = groupOf(q, o);
  // Each option of the group holds the same lines in the same order (syncChoices), so a line is found again by its place.
  const at = o.lines.indexOf(m);
  const slotLines = (x: EditorOption) => (m.choiceLine ? x.lines.filter((l) => l.choiceLine && (l.link ?? "") === (m.link ?? "")) : [x.lines[at]].filter(Boolean));
  if (installLineId === null) {
    if (m.choiceLine && group.some((x) => x.lines.some((l) => l.choiceLine && !l.link && l !== m && (l.link ?? "") !== (m.link ?? "")))) {
      return { quote: q, refused: "Another flooring choice on this option is already unlinked. Each set of choices needs its own install." };
    }
    return { quote: { ...q, options: q.options.map((x) => (group.includes(x) ? { ...x, lines: x.lines.map((l) => (slotLines(x).includes(l) ? drop(l, "link") : l)) } : x)) }, refused: null };
  }
  const install = o.lines.find((l) => l.id === installLineId);
  if (!install || !isLinkableInstall(install)) return { quote: q, refused: null };
  for (const x of group) {
    for (const l of slotLines(x)) {
      const f = fits(install, l, facts);
      if (!f.ok) return { quote: q, refused: f.why };
    }
  }
  const key = install.link ?? uniqueKey(group);
  if (m.choiceLine && key !== m.link && group.some((x) => x.lines.some((l) => l.choiceLine && l.link === key))) {
    return { quote: q, refused: "Another set of flooring choices on this option is already linked to that install. Each install takes one set." };
  }
  const installAt = o.lines.indexOf(install);
  const options = q.options.map((x) => {
    if (!group.includes(x)) return x;
    const targets = slotLines(x);
    const inst = x.lines[installAt];
    return {
      ...x,
      lines: x.lines.map((l) => {
        if (l === inst) return { ...l, link: key };
        if (targets.includes(l)) return { ...l, link: key, ...(install.qty !== null ? { qty: install.qty } : {}) };
        return l;
      }),
    };
  });
  return { quote: { ...q, options }, refused: null };
}

function uniqueKey(options: EditorOption[]): string {
  const taken = new Set(options.flatMap((o) => o.lines.flatMap((l) => (l.link ? [l.link] : []))));
  let k = keyOf();
  while (taken.has(k)) k = keyOf();
  return k;
}

function drop<T extends object, K extends keyof T>(x: T, k: K): Omit<T, K> {
  const { [k]: _d, ...rest } = x;
  void _d;
  return rest;
}

/**
 * The install a new Materials line goes to, when the option has exactly one (2026-11-30): linked there if it fits.
 * With more than one, staff pick from the line's select. `refused` says why a material wasn't linked to the only install.
 */
export function autoLink(o: Pick<EditorOption, "lines">, m: EditorLine, facts: FactsMap): { install: EditorLine | null; refused: string | null } {
  const installs = o.lines.filter(isLinkableInstall);
  if (installs.length !== 1 || sectionOf(m) !== "Materials" || m.uom !== "sqft") return { install: null, refused: null };
  const f = fits(installs[0], m, facts);
  return f.ok ? { install: installs[0], refused: null } : { install: null, refused: f.why };
}

/**
 * Square feet follow the install (Albert: "Changing the install sqft should also adjust the linked material(s) sqft"):
 * on every option, an install whose square feet changed since `prev` puts its linked materials on them. A material's own
 * waste stays, and a flooring rounded to whole boxes stays rounded until the install changes again.
 */
export function followInstall(prev: EditorQuote, next: EditorQuote): EditorQuote {
  const before = new Map(prev.options.map((o) => [o.id, o]));
  let changed = false;
  const options = next.options.map((o) => {
    const was = before.get(o.id);
    if (!was) return o;
    const moved = new Map<string, number | null>();
    for (const l of o.lines) {
      if (!l.link || !isLinkableInstall(l)) continue;
      const old = was.lines.find((x) => x.link === l.link && isLinkableInstall(x));
      if (old && old.qty !== l.qty) moved.set(l.link, l.qty);
    }
    if (!moved.size) return o;
    changed = true;
    return { ...o, lines: o.lines.map((l) => (l.link && moved.has(l.link) && sectionOf(l) === "Materials" ? { ...l, qty: moved.get(l.link)! } : l)) };
  });
  return changed ? { ...next, options } : next;
}

/** Materials linked to an install that no longer fits them, or to an install that is gone: a flag on the line, and no send. */
export function linkProblems(o: { lines: LinkLine[] }, facts: FactsMap): { lineId: string; why: string }[] {
  const out: { lineId: string; why: string }[] = [];
  for (const m of o.lines) {
    if (!m.link || sectionOf(m) !== "Materials" || !m.include) continue;
    const install = installOf(o, m);
    if (!install) {
      out.push({ lineId: m.id, why: "Its install is no longer on this option. Link it to another install." });
      continue;
    }
    const f = fits(install, m, facts);
    if (!f.ok) out.push({ lineId: m.id, why: `${f.why} Link it to the right install, or change the material.` });
  }
  return out;
}

// ---------- wide planks ----------

/** A plank's width: the catalogue's Width (in), else a width written in its words ("7.5\"", "7-1/2 in"); never a thickness ("3/4\""). */
export function plankWidth(l: Source, facts: FactsMap): number | null {
  const f = l.sourceKind === "product" && l.sourceId ? facts[l.sourceId] : null;
  if (f?.widthIn) return f.widthIn;
  const t = words(l);
  const frac = t.match(/(?<![\d/.])(\d{1,2})[- ](\d)\/(\d)\s*(?:"|''|in\b|inch)/i);
  if (frac) return Number(frac[1]) + Number(frac[2]) / Number(frac[3]);
  const dec = t.match(/(?<![\d/.])(\d{1,2}(?:\.\d+)?)\s*(?:"|''|in\b|inch)/i);
  const n = dec ? Number(dec[1]) : NaN;
  return n >= 2 && n <= 14 ? n : null;
}

/** Whether a material needs glue: solid or engineered hardwood 7 in or wider. */
export function needsGlue(l: Source, facts: FactsMap): boolean {
  const type = floorType(l, facts);
  if (type !== "solid" && type !== "engineered") return false;
  const w = plankWidth(l, facts);
  return w !== null && w >= WIDE_PLANK_IN - 1e-9;
}

const NAIL_DOWN = /^((?:solid|engineered) hardwood - t&g)$/i;
const ASSIST = /^((?:solid|engineered) hardwood - t&g) \(nail \+ glue assist\)$/i;
/** The Nail-down hardwood T&G row's specification ("SOLID HARDWOOD - T&G"), the one the width rule moves. */
export const isNailDown = (l: Pick<EditorLine, "sourceKind" | "spec">) => l.sourceKind === "rate" && NAIL_DOWN.test((l.spec ?? "").trim());
export const isAssist = (l: Pick<EditorLine, "sourceKind" | "spec">) => l.sourceKind === "rate" && ASSIST.test((l.spec ?? "").trim());

type RateEntry = Extract<CardEntry, { kind: "rate" }>;
const entryBySpec = (catalogue: CardEntry[], labourType: string | null, spec: string) =>
  catalogue.find((e): e is RateEntry => e.kind === "rate" && e.spec.trim().toLowerCase() === spec.toLowerCase() && (!labourType || e.labourType === labourType));

/** The fields that make a line's method: its row, words, contractor, glue and prices. Quantity, area, note and tick are the line's own. */
const METHOD_KEYS = ["sourceId", "labourType", "spec", "description", "contractor", "materialId", "materialPrice", "materialCost", "uom", "unitPriceSnap", "unitCostSnap", "minChargeSnap", "unitPrice", "costOverride"] as const;

function withMethod(l: EditorLine, from: Partial<EditorLine>): EditorLine {
  const out: EditorLine = { ...l };
  for (const k of METHOD_KEYS) {
    if (from[k] === undefined) delete (out as Partial<EditorLine>)[k];
    else (out as Record<string, unknown>)[k] = from[k];
  }
  return out;
}

/** The line moved to the row with `spec` (same labour type), at the line's contractor when it has the row, else the cheapest. */
function moveTo(l: EditorLine, spec: string, catalogue: CardEntry[], level: ServiceLevel, materialId: string | null): EditorLine | null {
  const e = entryBySpec(catalogue, l.labourType, spec);
  if (!e) return null;
  const c = e.contractors.find((x) => sameCrew(x.name, l.contractor)) ?? bestContractor(e);
  const fresh = lineFromEntry(e, l.section ?? "Install", c.name, level, c.material ? materialId : null);
  return withMethod(l, {
    sourceId: fresh.sourceId,
    labourType: fresh.labourType,
    spec: fresh.spec,
    description: fresh.description,
    contractor: fresh.contractor,
    materialId: fresh.materialId ?? null,
    uom: fresh.uom,
    unitPriceSnap: fresh.unitPriceSnap,
    unitCostSnap: fresh.unitCostSnap,
    minChargeSnap: fresh.minChargeSnap,
    unitPrice: null,
    costOverride: null,
  });
}

/**
 * The standard assist glue for wide planks (Albert, 2026-11-30: "standard is the bona sausage"): the assist group's Bona
 * R850T sausage, read by its name, since the Rate Card's Default Material on the T&G assist rows is the plain wood glue.
 */
export const STANDARD_ASSIST = /sausage|r850t/i;

/**
 * The glue for a line moved to assist: one already picked on an assist line of these options, else the Bona sausage
 * (`STANDARD_ASSIST`), else the row's Default Material.
 */
function assistGlue(options: EditorOption[], spec: string, contractor: string | null, catalogue: CardEntry[]): string | null {
  const e = entryBySpec(catalogue, null, spec);
  const c = e && (e.contractors.find((x) => sameCrew(x.name, contractor)) ?? bestContractor(e));
  const m = c?.material;
  if (!m) return null;
  for (const o of options) for (const l of o.lines) if (isAssist(l) && l.materialId && m.choices.some((x) => x.id === l.materialId)) return l.materialId;
  return (m.choices.find((x) => STANDARD_ASSIST.test(x.name) || STANDARD_ASSIST.test(x.wording ?? "")) ?? m.default).id;
}

/** What the width rule did on one option's install, for the popups. */
export type GlueNotice = {
  optionId: string;
  lineId: string;
  added: boolean;
  flooring: string;
  install: string;
  glue: string | null;
  /** What the install line comes to now, less what it came to before (null on an option that is new). */
  change: number | null;
};

/**
 * The width rule on every linked install (after each edit and when the catalogue facts arrive): a Nail-down hardwood T&G
 * install whose linked flooring needs glue moves to Nail + Glue Assist and is marked `glueByWidth`; a marked install
 * whose flooring no longer needs glue goes back to Nail down. An install moved back to where it was in `prev` gets its
 * method there back as it was (its glue and any typed price), so flicking between floorings loses nothing. Lines whose
 * method was picked by hand are left alone. `notices` lists only options whose state changed since `prev`.
 */
export function glueForWidth(prev: EditorQuote, next: EditorQuote, catalogue: CardEntry[], facts: FactsMap): { quote: EditorQuote; notices: GlueNotice[] } {
  const before = new Map(prev.options.map((o) => [o.id, o]));
  const notices: GlueNotice[] = [];
  let changed = false;
  const options = next.options.map((o) => {
    let touched = false;
    const level = levelOf(o);
    const was = before.get(o.id);
    const lines = o.lines.map((l) => {
      if (!l.link || !isLinkableInstall(l)) return l;
      const mats = o.lines.filter((m) => m.link === l.link && sectionOf(m) === "Materials" && m.include);
      const wide = mats.find((m) => needsGlue(m, facts));
      const old = was?.lines.find((x) => x.link === l.link && isLinkableInstall(x));
      let out = l;
      // Marked by the rule but moved off its assist row by hand (2026-12-01, a mark the merge used to keep): it is the
      // person's method now, so the mark goes and the rule leaves it alone.
      if (l.glueByWidth && !isAssist(l)) out = drop(l, "glueByWidth");
      else if (wide && isNailDown(l)) {
        const base = NAIL_DOWN.exec((l.spec ?? "").trim())![1];
        const spec = `${base} (Nail + Glue Assist)`;
        const moved = old && isAssist(old) && old.glueByWidth ? withMethod(l, old) : moveTo(l, spec, catalogue, level, assistGlue(groupOf(next, o), spec, l.contractor, catalogue));
        if (moved) out = { ...moved, glueByWidth: true };
      } else if (!wide && l.glueByWidth) {
        if (isAssist(l)) {
          const base = ASSIST.exec((l.spec ?? "").trim())![1];
          const back = old && isNailDown(old) ? withMethod(l, old) : moveTo(l, base, catalogue, level, null);
          out = back ? drop(back, "glueByWidth") : drop(l, "glueByWidth");
        } else out = drop(l, "glueByWidth");
      }
      if (out !== l) touched = true;
      if (!!old?.glueByWidth !== !!out.glueByWidth && (old || out.glueByWidth)) {
        const flooring = (wide ?? mats.find((m) => m.choiceLine) ?? mats[0])?.description ?? "";
        const glue = out.glueByWidth ? (out.description.split(" · ").slice(1).join(" · ") || null) : null;
        const change = old ? Math.round(((lineTotal(out) ?? 0) - (lineTotal(old) ?? 0)) * 100) / 100 : null;
        notices.push({ optionId: o.id, lineId: l.id, added: !!out.glueByWidth, flooring, install: installName(out), glue, change });
      }
      return out;
    });
    if (!touched) return o;
    changed = true;
    return { ...o, lines };
  });
  return { quote: changed ? { ...next, options } : next, notices };
}

/**
 * An install's method in a few words, for the flooring lists (Albert, 2026-12-01: "It should just display what install
 * style is currently on that particular install and the pricing"): the Rate Card row's "(…)" part ("Full Gluedown",
 * "Nail + Glue Assist"), "Nail down" for the plain hardwood T&G row, else the line's own words up to the glue.
 */
export function methodLabel(l: Pick<EditorLine, "sourceKind" | "spec" | "description">): string {
  const spec = (l.spec ?? "").trim();
  const inParens = /\(([^)]+)\)\s*$/.exec(spec)?.[1];
  if (inParens) return inParens;
  if (isNailDown(l)) return "Nail down";
  // The line's own words: "Engineered T&G install · Full gluedown · Glue: …" says its method second.
  const parts = (l.description || "").split(" · ").map((p) => p.trim());
  const method = parts.slice(1).find((p) => p && !/^glue:/i.test(p));
  return method ?? (parts[0] || spec || "Install");
}

/** The width rule's words on the install line: what it did, or that the method is the one picked. */
export function glueChip(o: Pick<EditorOption, "lines">, l: EditorLine, facts: FactsMap): { tone: "auto" | "hand"; text: string; title: string } | null {
  if (!l.link || !isLinkableInstall(l) || installKind(l) !== "hardwood-tg") return null;
  if (l.glueByWidth && isAssist(l)) return { tone: "auto", text: "Glue set by plank width", title: `A linked flooring is ${WIDE_PLANK_IN} in or wider, so this install is nailed with glue assist. A narrower flooring puts Nail down back. Pick another method to lock one in.` };
  const wide = o.lines.some((m) => m.link === l.link && sectionOf(m) === "Materials" && needsGlue(m, facts));
  // Albert, 2026-12-01: "alongside the method picked by hand, it should say… locked to all flooring selections linked".
  if (!isNailDown(l)) return { tone: "hand", text: "Method picked by hand · locked to every flooring linked to this install", title: wide ? "Kept for every flooring: the plank-width rule never changes a method someone picked. Reset hands it back to the rule." : "Kept for every flooring, whatever the plank width. Reset hands it back to the rule." };
  return null;
}

/**
 * Reset a method picked by hand (Albert, 2026-11-30: "What about 'reseting it'"): the install goes back to Nail down, so
 * the plank-width rule decides again, flooring by flooring (glue assist on a 7 in+ plank, Nail down on a narrower one).
 * Its quantity, area, note and tick stay; a typed price goes, as on any method change. Only a hardwood T&G install.
 */
export function resetMethod(q: EditorQuote, optionId: string, lineId: string, catalogue: CardEntry[]): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  const l = o?.lines.find((x) => x.id === lineId);
  if (!o || !l || l.sourceKind !== "rate" || isNailDown(l) || installKind(l) !== "hardwood-tg") return q;
  const base = /^((?:solid|engineered) hardwood - t&g)/i.exec((l.spec ?? "").trim())?.[1];
  const moved = base ? moveTo(l, base, catalogue, levelOf(o), null) : null;
  if (!moved) return q;
  const out = drop(moved, "glueByWidth");
  return { ...q, options: q.options.map((x) => (x !== o ? x : { ...x, lines: x.lines.map((y) => (y === l ? out : y)) })) };
}
