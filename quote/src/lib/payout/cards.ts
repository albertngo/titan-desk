import { isPriced, isTyped, payoutAmount, payoutTotal, round2, sectionOf, SECTIONS } from "@/lib/calc";
import { picksOf } from "@/lib/accept/plan";
import { optionScope } from "@/lib/quotes/scope";
import type { Quote, QuoteLine, QuoteOption, RateCard, Scope } from "@/lib/quotes/types";
import { serializeWork, workFromItems } from "@/lib/projectWeek/work";
import { findPayee, nameKey, payeeList, type Payee } from "./team";

/**
 * Contractor payout cards (Albert, 2026-11-04: "we have to also send the contractor a payout form… select the final
 * sent options and summarize for the labor-only portions of each line item… multiple payout cards since there may be
 * different contractors for each line item… easily check for those said items, add any new lines, edit payout rates;
 * etc. and quickly push this to the companycam").
 *
 * Pure. The cards are built from the options picked as final: one card per contractor on their lines, each line at the
 * labour-only part of what Titan pays for it, then edited by staff and kept as JSON on the quote (Quotes → Payouts),
 * so every version shows the same cards. Money is `payoutAmount()` / `payoutTotal()` in calc.ts.
 *
 * What a card starts with (Albert, same day, from the choices offered):
 * - the labour sections ticked (`ON_SECTIONS`); Delivery, Other, Private and unsorted lines listed but unticked;
 *   Materials, Discounts and Exclusions never listed, since they are not labour;
 * - the rate is our labour cost on the line: a Rate Card line the row's Labor Cost only (2026-11-22), a Stair Item's
 *   Labor Cost without its Material Cost, else the line's cost (typed override, then the card snap);
 * - the quantity is the line's own, without waste: the contractor is paid for the floor they lay.
 */

export const PAYOUTS_VERSION = 1;
/** Ticked on a new card: the work a contractor does. */
export const ON_SECTIONS: ReadonlySet<string> = new Set(["Install", "Moulding", "Stairs", "Removal", "Prep", "Disposal"]);
/** Never on a card: not labour. */
export const OFF_LIMITS: ReadonlySet<string> = new Set(["Materials", "Discounts", "Exclusions"]);
/** What a typed line on a card is filed under. */
export const TYPED_SECTION = "Other";
export const MAX_CARDS = 20;
export const MAX_LINES = 150;
const TEXT_MAX = 160;
const NOTE_MAX = 1000;
const NUM_MAX = 1_000_000;

export type PayoutLine = {
  id: string;
  /** The Quote Lines record it came from; null for a line typed on the card. */
  ref: string | null;
  /** The option it came from, by name; null for a typed line. */
  option: string | null;
  section: string;
  description: string;
  area: string;
  uom: string;
  qty: number | null;
  /** The payout rate per unit, labour only. */
  rate: number | null;
  /** What the rate started at (our labour cost), so a typed rate shows as changed; null on a typed line. */
  cardRate: number | null;
  on: boolean;
  /**
   * Flooring or Stairs (2026-11-17): the scope of the option it came from, so the printout can split the two. Absent on
   * cards saved before, and on typed lines: then a Stairs-section line reads as Stairs, anything else as Flooring.
   */
  scope?: Scope;
};

/** A card line's scope: the one it was built with, else Stairs for a Stairs-section line, else Flooring. */
export const lineScope = (l: Pick<PayoutLine, "scope" | "section">): Scope => l.scope ?? (l.section === "Stairs" ? "Stairs" : "Flooring");

/**
 * One time a card was marked final: when, by whom, the total and a signature of what was on it. Server-written only.
 * Until 2026-11-24 a push went to CompanyCam (`camPhotoId`); since then it goes to the contractor's Notion Project Costs
 * line (`notionPageId`, Albert: "Yes on final and update own line").
 */
export type PayoutPush = { at: string; by: string; total: number; sig: string; file: string; camPhotoId: string | null; notionPageId?: string | null };

/**
 * `contractor` is the person's Titan Team Name as shown; `memberId` their Titan Team row (2026-11-28, Albert: "only a drop
 * down to choose so it less error-prone for the linking"), absent on cards saved before and on a card nobody is picked for.
 */
export type PayoutCard = { id: string; contractor: string; memberId?: string; note: string; lines: PayoutLine[]; pushes: PayoutPush[] };

/** Who a card is for, as the list gives it: the Titan Team Name and row id. */
export type Who = { name: string; id?: string | null };

/** Whether a card is this person's: by Titan Team id when both have one, else by name (any case). */
export const isCardOf = (c: Pick<PayoutCard, "contractor" | "memberId">, who: Who) => (c.memberId && who.id ? c.memberId === who.id : key(c.contractor) === key(who.name));

const whoFields = (who: Who) => ({ contractor: who.name.trim().slice(0, 80), ...(who.id ? { memberId: who.id } : {}) });

export type PayoutSet = {
  v: typeof PAYOUTS_VERSION;
  /** The version the cards were built from, and the Quote Options picked as final. */
  versionId: string | null;
  options: string[];
  cards: PayoutCard[];
  by: string | null;
  at: string | null;
};

export const emptySet = (): PayoutSet => ({ v: PAYOUTS_VERSION, versionId: null, options: [], cards: [], by: null, at: null });

/* ---------- which options are final ---------- */

const live = (q: Pick<Quote, "acceptance">) => (q.acceptance && !q.acceptance.cancelled ? q.acceptance : null);

/**
 * The options ticked when the tab opens: what the customer accepted on this version; on a change (sent for the record),
 * every option it offers; otherwise the recommended ones, else the first. Staff can tick others.
 */
export function defaultOptionIds(q: Pick<Quote, "acceptance" | "changeNo" | "options">): string[] {
  const ids = new Set(q.options.map((o) => o.id));
  const a = live(q);
  if (a) {
    const picked = picksOf(a).flatMap((p) => (p.ref && ids.has(p.ref) ? [p.ref] : []));
    if (picked.length) return picked;
  }
  const offered = q.options.filter((o) => !o.notOffered);
  if (q.changeNo) return offered.map((o) => o.id);
  const rec = offered.filter((o) => o.recommended).map((o) => o.id);
  return rec.length ? rec : offered.slice(0, 1).map((o) => o.id);
}

const key = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** An optional add-on (an unticked line) counts as work only when the customer took it on this version. */
function takenAddOns(q: Pick<Quote, "acceptance">): Set<string> {
  const a = live(q);
  return new Set((a?.addOns ?? []).map((x) => key(x.description)));
}

/* ---------- labour only ---------- */

/**
 * The labour-only rate Titan pays for one unit of a line, or null when nothing is known. A typed whole-line cost
 * (Manual Cost) is spread over the quantity.
 */
export function labourRate(l: QuoteLine, card: RateCard): number | null {
  // A Rate Card line pays the row's Labor Cost (Albert, 2026-11-22: "Simply ONLY use the rate card's labor cost for
  // labor payouts"), unless the line's cost was typed over (Albert, 2026-12-11: "the payout values use the rate card
  // values; even though there is an override… draw from the overrides"): then the typed method cost, glue left out.
  // A blank Labor Cost with nothing typed leaves the rate blank to type. Only a row no longer on the card (switched off
  // since) falls through to the line's own cost below.
  const rateRow = l.sourceKind === "rate" ? card.rates.find((r) => r.id === l.sourceId) : undefined;
  if (rateRow) return rateOverride(l, rateRow) ?? rateRow.labourCost ?? null;
  const qty = l.qty ?? 0;
  // A typed 0 is a cost of nothing, as in calc.ts (2026-11-21); only a blank box falls back.
  if (isTyped(l.manualCost)) return qty > 0 ? round2(l.manualCost / qty) : l.manualCost;
  // A typed line's labour (2026-12-06): its unit cost less the material typed beside it.
  if (l.sourceKind === "manual" && isTyped(l.costOverride) && isTyped(l.materialCost)) return Math.max(0, round2(l.costOverride - l.materialCost));
  const used = isTyped(l.costOverride) ? l.costOverride : l.unitCostSnap;
  if (l.sourceKind === "stair") {
    const row = card.stairs.find((s) => s.id === l.sourceId);
    const labour = row?.labourCost ?? null;
    if (row && labour !== null && row.cost !== null && row.cost !== labour && used !== null) {
      // Lines snapped before 2026-10-31 hold labour only already; later ones hold labour + material.
      if (Math.abs(used - labour) < 0.005) return used;
      return Math.max(0, round2(used - (row.cost - labour)));
    }
  }
  return used;
}

/**
 * The labour a Rate Card line's typed cost sets, or null when nothing typed changes the method (the card's Labor Cost
 * then stands). The line's Cost Override holds method + glue, and Material Unit Cost the glue as typed (`materialSplit()`
 * in the editor), so the method is the override less the glue. A line with a glue picked but no glue figure was typed
 * before the split: its method reads as the card's, as the editor shows it. A typed whole-line cost on a line with no
 * glue is spread over the quantity; with a glue it can't be split, so the card stands.
 */
function rateOverride(l: QuoteLine, row: RateCard["rates"][number]): number | null {
  const glue = !!l.materialId;
  if (isTyped(l.costOverride)) {
    let method: number | null;
    if (isTyped(l.materialCost)) method = round2(l.costOverride - l.materialCost);
    else method = glue ? null : l.costOverride;
    if (method === null || Math.abs(method - row.cost) < 0.005) return null;
    return Math.max(0, method);
  }
  if (isTyped(l.manualCost) && !glue) {
    const qty = l.qty ?? 0;
    return qty > 0 ? round2(l.manualCost / qty) : l.manualCost;
  }
  return null;
}

/* ---------- building the cards ---------- */

const sectionRank = (s: string) => {
  const i = (SECTIONS as readonly string[]).indexOf(s);
  return i < 0 ? SECTIONS.length : i;
};

/** Just the card line of a candidate. */
const lineOf = (c: PayoutLine): PayoutLine => ({ id: c.id, ref: c.ref, option: c.option, section: c.section, description: c.description, area: c.area, uom: c.uom, qty: c.qty, rate: c.rate, cardRate: c.cardRate, on: c.on, ...(c.scope ? { scope: c.scope } : {}) });

/** A line that can go on a card: the labour, with the contractor it is set to and the option it is on. */
export type Candidate = PayoutLine & { contractor: string; optionId: string };

/** Every line that can go on a card, from the options picked, in section order. */
export function payoutCandidates(q: Pick<Quote, "acceptance" | "options">, optionIds: string[], card: RateCard): Candidate[] {
  const picked = optionIds.flatMap((id) => q.options.filter((o) => o.id === id));
  const addOns = takenAddOns(q);
  const out: (Candidate & { rank: number; order: number })[] = [];
  let order = 0;
  for (const o of picked as QuoteOption[]) {
    const scope = optionScope(o);
    for (const l of o.lines) {
      if (!isPriced(l)) continue;
      const section = sectionOf(l);
      if (OFF_LIMITS.has(section)) continue;
      if (!l.include && !addOns.has(key(l.description))) continue;
      const rate = labourRate(l, card);
      out.push({
        id: "",
        ref: l.id,
        option: o.name,
        section,
        description: (l.description ?? "").trim() || [l.labourType, l.spec].filter(Boolean).join(" · ") || "Line",
        area: l.area ?? "",
        uom: l.uom ?? "",
        qty: l.qty,
        rate,
        cardRate: rate,
        on: ON_SECTIONS.has(section) && (rate ?? 0) > 0,
        scope,
        contractor: (l.contractor ?? "").trim(),
        optionId: o.id,
        rank: sectionRank(section),
        order: order++,
      });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || a.order - b.order).map((c): Candidate => ({ ...lineOf(c), contractor: c.contractor, optionId: c.optionId }));
}

/**
 * The cards for the options picked: one per contractor, in the order their first line comes, lines with no contractor
 * on a card of their own with no name yet. A rebuild keeps each contractor's push history (same Titan Team row, else the
 * same name, any case) so a card already final still says so.
 */
export function buildCards(q: Pick<Quote, "id" | "acceptance" | "options">, optionIds: string[], card: RateCard, before: PayoutSet | null, team: Payee[] = []): PayoutSet {
  return groupCards(payoutCandidates(q, optionIds, card), q.id, optionIds, before, team);
}

/** The cards from candidate lines (the tab regroups them in the browser when other options are ticked). */
export function groupCards(candidates: Candidate[], versionId: string | null, optionIds: string[], before: PayoutSet | null, team: Payee[] = []): PayoutSet {
  const picked = new Set(optionIds);
  const groups = new Map<string, { contractor: string; lines: PayoutLine[] }>();
  let n = 0;
  // Lines with nobody on them (Stair Items, typed lines) go to Roy when he is in Titan Team (Albert, 2026-12-01: "put the
  // installer default if Roy is an option to be the default for stairs and flooring"), else a card with no name, as before.
  const roys = payeeList(team).filter((p) => p.active && nameKey(p.name).split(" ")[0] === "roy");
  const fallback = roys.length === 1 ? roys[0].name : "";
  for (const c of candidates) {
    if (!picked.has(c.optionId)) continue;
    const who = c.contractor.trim() || fallback;
    const k = key(who);
    const g = groups.get(k) ?? { contractor: who, lines: [] };
    g.lines.push({ ...lineOf(c), id: `l${++n}` });
    groups.set(k, g);
  }
  const fresh = [...groups.values()].slice(0, MAX_CARDS).map((g, i): PayoutCard => ({ id: `c${i + 1}`, contractor: g.contractor, note: "", lines: g.lines.slice(0, MAX_LINES), pushes: [] }));
  // Each person keeps their push history (2026-11-28: by Titan Team row, else the same name), and the name it went out with.
  const old = linkCards({ ...emptySet(), cards: before?.cards ?? [] }, team).cards.filter((c) => c.contractor.trim() && c.pushes.length);
  const cards = linkCards({ ...emptySet(), cards: fresh }, team).cards.map((c) => {
    const was = c.contractor.trim() ? old.find((o) => isCardOf(o, { name: c.contractor, id: c.memberId })) : undefined;
    return was ? { ...c, contractor: was.contractor, pushes: was.pushes } : c;
  });
  const known = new Set(candidates.map((c) => c.optionId));
  return { v: PAYOUTS_VERSION, versionId, options: optionIds.filter((id) => known.has(id)), cards, by: null, at: null };
}

/** Pushes from several cards, oldest first, the last 20. */
const mergePushes = (...lists: PayoutPush[][]) => lists.flat().sort((a, b) => a.at.localeCompare(b.at)).slice(-20);

/**
 * One card per person (Albert, 2026-12-11: "There should never be 2 sections of the same contractor name. Changing the
 * contractor name on the top of the section should automatically merge it with the top most one"). Named cards that
 * are the same person (`isCardOf`: Titan Team row, else the name) fold into the topmost: its id, name and place, the
 * lower cards' lines after its own (up to MAX_LINES), notes joined, push history kept. Cards with no name stay apart.
 */
export function mergeSamePerson(set: PayoutSet): PayoutSet {
  const out: PayoutCard[] = [];
  let changed = false;
  for (const c of set.cards) {
    const top = c.contractor.trim() ? out.find((o) => o.contractor.trim() && isCardOf(o, { name: c.contractor, id: c.memberId })) : undefined;
    if (!top) {
      out.push(c);
      continue;
    }
    changed = true;
    const notes = [top.note.trim(), c.note.trim()].filter(Boolean);
    const merged: PayoutCard = {
      ...top,
      ...(!top.memberId && c.memberId ? { memberId: c.memberId } : {}),
      note: [...new Set(notes)].join("\n").slice(0, NOTE_MAX),
      lines: [...top.lines, ...c.lines].slice(0, MAX_LINES),
      pushes: mergePushes(top.pushes, c.pushes),
    };
    out[out.indexOf(top)] = merged;
  }
  return changed ? { ...set, cards: out } : set;
}

/**
 * Each card without a Titan Team row gets the one its name matches (Name, then the Old Card Name; exactly one), so
 * a card built from the Rate Card or saved before 2026-11-28 links by id from then on. A card never marked final also
 * takes the person's Titan Team Name; one already final keeps the name it went out with. No match = left as it is,
 * for staff to pick.
 */
export function linkCards(set: PayoutSet, team: Payee[]): PayoutSet {
  if (!team.length) return mergeSamePerson(set);
  return mergeSamePerson({
    ...set,
    cards: set.cards.map((c) => {
      if (c.memberId) return c;
      const m = findPayee(team, c);
      return m.ok ? { ...c, memberId: m.payee.id, contractor: c.pushes.length ? c.contractor : m.payee.name } : c;
    }),
  });
}

/* ---------- editing (the tab only calls these) ---------- */

function nextId(set: PayoutSet, prefix: "c" | "l"): string {
  const used = prefix === "c" ? set.cards.map((c) => c.id) : set.cards.flatMap((c) => c.lines.map((l) => l.id));
  const top = used.reduce((m, id) => Math.max(m, Number(id.slice(1)) || 0), 0);
  return `${prefix}${top + 1}`;
}

const mapCard = (set: PayoutSet, cardId: string, f: (c: PayoutCard) => PayoutCard): PayoutSet => ({ ...set, cards: set.cards.map((c) => (c.id === cardId ? f(c) : c)) });

export function addCard(set: PayoutSet, who: Who = { name: "" }): PayoutSet {
  if (set.cards.length >= MAX_CARDS) return set;
  return { ...set, cards: [...set.cards, { id: nextId(set, "c"), ...whoFields(who), note: "", lines: [], pushes: [] }] };
}

export function removeCard(set: PayoutSet, cardId: string): PayoutSet {
  return { ...set, cards: set.cards.filter((c) => c.id !== cardId) };
}

export function setCard(set: PayoutSet, cardId: string, patch: Partial<Pick<PayoutCard, "note">>): PayoutSet {
  return mapCard(set, cardId, (c) => ({ ...c, ...patch }));
}

/** Who a card is for, picked from the list: their Titan Team Name and row. */
export function setPayee(set: PayoutSet, cardId: string, who: Who): PayoutSet {
  return mapCard(set, cardId, (c) => {
    const { memberId: _old, ...rest } = c;
    void _old;
    return { ...rest, ...whoFields(who) };
  });
}

/** Who a card is for, then any other card for the same person folded into the topmost of them (2026-12-11). */
export const setPayeeMerged = (set: PayoutSet, cardId: string, who: Who): PayoutSet => mergeSamePerson(setPayee(set, cardId, who));

export type LinePatch = Partial<Pick<PayoutLine, "description" | "area" | "uom" | "qty" | "rate" | "on">>;

export function setLine(set: PayoutSet, cardId: string, lineId: string, patch: LinePatch): PayoutSet {
  return mapCard(set, cardId, (c) => ({ ...c, lines: c.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)) }));
}

/** A line typed on the card: ticked, no rate until one is typed. */
export function addLine(set: PayoutSet, cardId: string): PayoutSet {
  const id = nextId(set, "l");
  return mapCard(set, cardId, (c) => (c.lines.length >= MAX_LINES ? c : { ...c, lines: [...c.lines, { id, ref: null, option: null, section: TYPED_SECTION, description: "", area: "", uom: "", qty: 1, rate: null, cardRate: null, on: true }] }));
}

export function removeLine(set: PayoutSet, cardId: string, lineId: string): PayoutSet {
  return mapCard(set, cardId, (c) => ({ ...c, lines: c.lines.filter((l) => l.id !== lineId) }));
}

/** Give a line to another contractor's card: it goes to the end of that card, as it was. */
export function moveLine(set: PayoutSet, lineId: string, toCardId: string): PayoutSet {
  const from = set.cards.find((c) => c.lines.some((l) => l.id === lineId));
  const to = set.cards.find((c) => c.id === toCardId);
  if (!from || !to || from.id === to.id || to.lines.length >= MAX_LINES) return set;
  const line = from.lines.find((l) => l.id === lineId)!;
  return { ...set, cards: set.cards.map((c) => (c.id === from.id ? { ...c, lines: c.lines.filter((l) => l.id !== lineId) } : c.id === to.id ? { ...c, lines: [...c.lines, line] } : c)) };
}

/**
 * One contractor for a whole stairs option (Albert, 2026-11-17: "stairs option should be able to CHANGE the payout easily
 * through a whole select; since it is always one contractor that does it"). Every line from that option, on any card,
 * goes to that person's card (`isCardOf`). With no such card, an unnamed card holding only this option's lines is named
 * instead, else a new card is made. Cards left empty with no pushes and no note are dropped. Blank name = nothing changes.
 */
export function assignOption(set: PayoutSet, option: string, who: Who): PayoutSet {
  if (!who.name.trim() || !option) return set;
  const mine = (l: PayoutLine) => l.option === option;
  const moving = set.cards.flatMap((c) => c.lines.filter(mine));
  if (moving.length === 0) return set;
  let target = set.cards.find((c) => isCardOf(c, who));
  let cards = set.cards;
  if (!target) {
    const solo = set.cards.find((c) => !c.contractor.trim() && c.lines.length > 0 && c.lines.every(mine));
    if (solo) {
      target = { ...solo, ...whoFields(who) };
      cards = cards.map((c) => (c.id === solo.id ? target! : c));
    } else {
      if (set.cards.length >= MAX_CARDS) return set;
      target = { id: nextId(set, "c"), ...whoFields(who), note: "", lines: [], pushes: [] };
      cards = [...cards, target];
    }
  }
  const to = target.id;
  const kept = moving.filter((l) => !target!.lines.some((x) => x.id === l.id));
  cards = cards.map((c) => (c.id === to ? { ...c, lines: [...c.lines, ...kept].slice(0, MAX_LINES) } : { ...c, lines: c.lines.filter((l) => !mine(l)) }));
  return { ...set, cards: cards.filter((c) => c.id === to || c.lines.length > 0 || c.pushes.length > 0 || c.note.trim()) };
}

/** The stairs options on the cards, each with the contractor whose card holds all its lines ("" when split or unnamed). */
export function stairsOptions(set: PayoutSet): { option: string; contractor: string; memberId: string | null }[] {
  const names = [...new Set(set.cards.flatMap((c) => c.lines.filter((l) => l.option && lineScope(l) === "Stairs").map((l) => l.option as string)))];
  return names.map((option) => {
    const holders = set.cards.filter((c) => c.lines.some((l) => l.option === option));
    return { option, contractor: holders.length === 1 ? holders[0].contractor.trim() : "", memberId: holders.length === 1 ? (holders[0].memberId ?? null) : null };
  });
}

/**
 * Give a line to a person from the list (2026-11-17, picked from Titan Team since 2026-11-28): their card, else a new card
 * for them. Blank name or a full set = nothing changes.
 */
export function moveLineTo(set: PayoutSet, lineId: string, who: Who): PayoutSet {
  if (!who.name.trim() || !set.cards.some((c) => c.lines.some((l) => l.id === lineId))) return set;
  const found = set.cards.find((c) => isCardOf(c, who));
  if (found) return moveLine(set, lineId, found.id);
  if (set.cards.length >= MAX_CARDS) return set;
  const made = addCard(set, who);
  return moveLine(made, lineId, made.cards[made.cards.length - 1].id);
}

/** Back to the rate the line started at. */
export const resetRate = (set: PayoutSet, cardId: string, lineId: string): PayoutSet =>
  mapCard(set, cardId, (c) => ({ ...c, lines: c.lines.map((l) => (l.id === lineId && l.cardRate !== null ? { ...l, rate: l.cardRate } : l)) }));

/* ---------- reading a card ---------- */

export const cardTotal = (c: Pick<PayoutCard, "lines">) => payoutTotal(c.lines);
/** A card's ticked total split into Flooring and Stairs; `split` when it has ticked lines of both. */
export function scopeTotals(c: Pick<PayoutCard, "lines">): { split: boolean; flooring: number; stairs: number } {
  const of = (s: Scope) => payoutTotal(c.lines.filter((l) => lineScope(l) === s));
  const on = c.lines.filter((l) => l.on);
  return { split: on.some((l) => lineScope(l) === "Stairs") && on.some((l) => lineScope(l) === "Flooring"), flooring: of("Flooring"), stairs: of("Stairs") };
}
/**
 * Lines on one card that look like the same work twice (Albert, 2026-12-11: "there has been times when we accidently
 * double up on multiple payouts to one card… a simple flag if you see multiple of the same items with similar
 * quantities"). Ticked lines only. Two lines match when their work reads the same (any case or punctuation), their
 * quantities are within 10% (or 1 unit) of each other, and they don't name different areas or units. A flag only:
 * it never stops a card going final. Returns each flagged line's id with the other lines it matches.
 */
export const DUP_QTY_SHARE = 0.1;
export function duplicateLines(c: Pick<PayoutCard, "lines">): Map<string, string[]> {
  const on = c.lines.filter((l) => l.on && key(l.description));
  const differ = (a: string, b: string) => !!key(a) && !!key(b) && key(a) !== key(b);
  const near = (a: number | null, b: number | null) => {
    if (a === null || b === null) return a === b;
    return Math.abs(a - b) <= Math.max(1, DUP_QTY_SHARE * Math.max(Math.abs(a), Math.abs(b)));
  };
  const out = new Map<string, string[]>();
  for (let i = 0; i < on.length; i++) {
    for (let j = i + 1; j < on.length; j++) {
      const a = on[i];
      const b = on[j];
      if (key(a.description) !== key(b.description) || differ(a.area, b.area) || differ(a.uom, b.uom) || !near(a.qty, b.qty)) continue;
      out.set(a.id, [...(out.get(a.id) ?? []), b.id]);
      out.set(b.id, [...(out.get(b.id) ?? []), a.id]);
    }
  }
  return out;
}

export const rateChanged = (l: Pick<PayoutLine, "rate" | "cardRate">) => l.cardRate !== null && l.rate !== null && Math.abs(l.rate - l.cardRate) >= 0.005;

/** What is on the card as the contractor sees it: two cards that read the same have the same signature. */
export function cardSig(c: Pick<PayoutCard, "contractor" | "note" | "lines">): string {
  const lines = c.lines.filter((l) => l.on).map((l) => [l.option ?? "", l.description, l.area, l.uom, l.qty ?? 0, l.rate ?? 0].join("|"));
  const text = [c.contractor.trim(), c.note.trim(), ...lines].join("\n");
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Where a card stands: never marked final, final and the same since, or changed since it was last marked final. */
export function pushState(c: PayoutCard): { kind: "never" } | { kind: "current" | "changed"; last: PayoutPush } {
  const last = c.pushes[c.pushes.length - 1];
  if (!last) return { kind: "never" };
  return { kind: last.sig === cardSig(c) ? "current" : "changed", last };
}

/** Why a card can't be marked final yet, or null. */
export function pushProblem(c: PayoutCard): string | null {
  if (!c.contractor.trim()) return "Pick who this card is for.";
  const on = c.lines.filter((l) => l.on);
  if (!on.length) return "Tick at least one line.";
  const blank = on.find((l) => l.rate === null || l.qty === null || !l.description.trim());
  if (blank) return `Give "${blank.description.trim() || "the typed line"}" a description, quantity and rate, or untick it.`;
  return null;
}

/* ---------- the image (drawn in the browser, src/components/PayoutCards.tsx) ---------- */

export type CardHeader = { quoteNumber: string | null; projectNumber: string | null; customer: string | null; site: string | null; date: string };

export type CardSheet = {
  title: string;
  ref: string;
  rows: [string, string][];
  /**
   * Lines grouped: by Flooring and Stairs when the card has both (2026-11-17, each with its subtotal), else by option
   * when the card covers more than one. `option` is the group's heading.
   */
  groups: { option: string | null; lines: { description: string; detail: string; amount: string }[]; subtotal?: string }[];
  total: string;
  /** "Total payout", or "Total payout, flooring and stairs" when the card has both. */
  totalLabel: string;
  note: string;
  footer: string;
};

const dollars = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtyText = (n: number | null) => (n === null ? "" : Number.isInteger(n) ? String(n) : String(round2(n)));

/** The card's words and figures, laid out top to bottom, ticked lines only. */
export function cardSheet(c: PayoutCard, h: CardHeader): CardSheet {
  const on = c.lines.filter((l) => l.on);
  const row = (l: PayoutLine, withOption: boolean) => ({
    description: l.description.trim(),
    detail: [withOption ? (l.option ?? "") : "", l.area.trim(), `${qtyText(l.qty)}${l.uom ? ` ${l.uom}` : ""} × ${dollars(l.rate ?? 0)}`].filter(Boolean).join(" · "),
    amount: dollars(payoutAmount(l)),
  });
  const scopes = { split: on.some((l) => lineScope(l) === "Stairs") && on.some((l) => lineScope(l) === "Flooring") };
  let groups: CardSheet["groups"];
  if (scopes.split) {
    // Flooring, then Stairs, each with its subtotal; the option names the line when its scope covers two (2026-11-17).
    groups = (["Flooring", "Stairs"] as Scope[]).map((s) => {
      const ls = on.filter((l) => lineScope(l) === s);
      const many = new Set(ls.map((l) => l.option).filter(Boolean)).size > 1;
      return { option: s, lines: ls.map((l) => row(l, many)), subtotal: dollars(payoutTotal(ls)) };
    });
  } else {
    const options = [...new Set(on.map((l) => l.option))];
    const split = options.filter((o) => o !== null).length > 1;
    groups = (split ? options : [null]).map((option) => ({ option, lines: on.filter((l) => !split || l.option === option).map((l) => row(l, false)) }));
  }
  return {
    title: "Contractor payout",
    ref: [h.projectNumber, h.quoteNumber].filter(Boolean).join(" · "),
    rows: [
      ["Contractor", c.contractor.trim()],
      ["Customer", h.customer ?? ""],
      ["Site", h.site ?? ""],
      ["Date", h.date],
    ].filter((r): r is [string, string] => Boolean(r[1])),
    groups,
    total: dollars(cardTotal(c)),
    totalLabel: scopes.split ? "Total payout, flooring and stairs" : "Total payout",
    note: c.note.trim(),
    footer: "Labour only. Materials are not part of this payout.",
  };
}

/** The image's file name in Airtable: who, which job, when (to the minute), so each push is its own file. */
export function cardFileName(contractor: string, h: Pick<CardHeader, "quoteNumber" | "projectNumber">, isoNow: string): string {
  const stamp = isoNow.slice(0, 16).replace("T", " ").replace(":", "");
  const words = ["Payout", contractor.trim() || "Contractor", h.projectNumber ?? h.quoteNumber ?? "", stamp].filter(Boolean).join(" - ");
  return `${words.replace(/[^A-Za-z0-9 ._-]+/g, "").replace(/\s+/g, " ").trim().slice(0, 120)}.jpg`;
}

/** The CompanyCam photo's description: the card in one line, so the timeline and its search say what it is. */
export function camDescription(c: PayoutCard, h: Pick<CardHeader, "quoteNumber" | "projectNumber">, by: string): string {
  const ref = h.projectNumber ?? h.quoteNumber;
  return `Payout card: ${c.contractor.trim()}, ${dollars(cardTotal(c))} labour${ref ? ` (${ref})` : ""}. Sent from the quote app by ${by}.`;
}

/**
 * The work on a card, in the standard shape the installer's Project Week page shows (Albert, 2026-11-25), as stored text
 * (JSON): the ticked lines' section, description, quantity and unit. Empty when there is nothing to show.
 */
export function cardScope(c: Pick<PayoutCard, "lines">): string {
  const w = workFromItems(c.lines.filter((l) => l.on).map((l) => ({ section: l.section, description: [l.description, l.area.trim() ? `(${l.area.trim()})` : ""].filter(Boolean).join(" "), qty: l.qty, uom: l.uom })));
  return w ? serializeWork(w) : "";
}

/* ---------- storing ---------- */

export function payoutsRaw(v: unknown): string {
  return typeof v === "string" ? v : "";
}

const text = (v: unknown, max: number, lines = false) => {
  const s = typeof v === "string" ? v : "";
  const one = lines ? s.replace(/\r\n?/g, "\n") : s.replace(/\s+/g, " ");
  return one.trim().slice(0, max);
};

function amount(v: unknown, min: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*-?\d*\.?\d+\s*$/.test(v) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || Math.abs(n) > NUM_MAX) return null;
  return Math.round(n * 1000) / 1000;
}

const ID = /^[cl]\d{1,4}$/;
const MEMBER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REC = /^rec[A-Za-z0-9]{14}$/;

function cleanLine(v: unknown): PayoutLine | null {
  if (!v || typeof v !== "object") return null;
  const l = v as Record<string, unknown>;
  if (typeof l.id !== "string" || !ID.test(l.id) || !l.id.startsWith("l")) return null;
  const qty = amount(l.qty, 0);
  const rate = amount(l.rate, -NUM_MAX);
  const cardRate = amount(l.cardRate, -NUM_MAX);
  return {
    id: l.id,
    ref: typeof l.ref === "string" && REC.test(l.ref) ? l.ref : null,
    option: l.option == null ? null : text(l.option, TEXT_MAX) || null,
    section: text(l.section, 40) || TYPED_SECTION,
    description: text(l.description, TEXT_MAX),
    area: text(l.area, TEXT_MAX),
    uom: text(l.uom, 20),
    qty: qty === null ? null : round2(qty),
    rate: rate === null ? null : round2(rate),
    cardRate: cardRate === null ? null : round2(cardRate),
    on: l.on === true,
    ...(l.scope === "Flooring" || l.scope === "Stairs" ? { scope: l.scope } : {}),
  };
}

function cleanPush(v: unknown): PayoutPush | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  if (typeof p.at !== "string" || typeof p.sig !== "string") return null;
  return { at: p.at, by: text(p.by, TEXT_MAX), total: amount(p.total, -NUM_MAX) ?? 0, sig: p.sig.slice(0, 20), file: text(p.file, 200), camPhotoId: typeof p.camPhotoId === "string" ? p.camPhotoId.slice(0, 40) : null, notionPageId: typeof p.notionPageId === "string" && /^[0-9a-f-]{32,36}$/i.test(p.notionPageId) ? p.notionPageId : null };
}

/**
 * The cards as the browser sent them, cleaned: text trimmed and capped, numbers checked, at most MAX_CARDS cards and
 * MAX_LINES lines each, unique ids. Push history is never made in the browser: each card keeps the pushes the
 * stored copy has for the same card id, plus any stored push the browser moved onto it by merging cards (2026-12-11).
 */
export function cleanPayouts(input: unknown, stored: PayoutSet | null): PayoutSet {
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const pushes = new Map((stored?.cards ?? []).map((c) => [c.id, c.pushes]));
  const seen = new Set<string>();
  const cards: PayoutCard[] = [];
  for (const raw of Array.isArray(o.cards) ? o.cards : []) {
    if (cards.length >= MAX_CARDS || !raw || typeof raw !== "object") continue;
    const c = raw as Record<string, unknown>;
    if (typeof c.id !== "string" || !ID.test(c.id) || !c.id.startsWith("c") || seen.has(c.id)) continue;
    seen.add(c.id);
    const lines: PayoutLine[] = [];
    for (const l of Array.isArray(c.lines) ? c.lines : []) {
      const line = cleanLine(l);
      if (line && !seen.has(line.id) && lines.length < MAX_LINES) {
        seen.add(line.id);
        lines.push(line);
      }
    }
    const memberId = typeof c.memberId === "string" && MEMBER.test(c.memberId) ? c.memberId : null;
    cards.push({ id: c.id, contractor: text(c.contractor, 80), ...(memberId ? { memberId } : {}), note: text(c.note, NOTE_MAX, true), lines, pushes: pushes.get(c.id) ?? [] });
  }
  // A card merged into another in the browser (one card per person, 2026-12-11) brings its push history with it: a push
  // the browser lists is kept only when it is one already stored (same time and signature), so none can be made up.
  const known = new Map((stored?.cards ?? []).flatMap((c) => c.pushes.map((p) => [`${p.at}|${p.sig}`, p] as const)));
  const rawCards = new Map((Array.isArray(o.cards) ? o.cards : []).flatMap((c) => (c && typeof c === "object" && typeof (c as { id?: unknown }).id === "string" ? [[(c as { id: string }).id, c as Record<string, unknown>]] : [])));
  for (const c of cards) {
    const listed = rawCards.get(c.id)?.pushes;
    const carried = (Array.isArray(listed) ? listed : []).flatMap((p) => {
      const x = p && typeof p === "object" ? (p as Record<string, unknown>) : {};
      const hit = known.get(`${String(x.at)}|${String(x.sig)}`);
      return hit && !c.pushes.includes(hit) ? [hit] : [];
    });
    if (carried.length) c.pushes = mergePushes(c.pushes, carried);
  }
  const options = (Array.isArray(o.options) ? o.options : []).filter((x): x is string => typeof x === "string" && REC.test(x)).slice(0, 20);
  const versionId = typeof o.versionId === "string" && REC.test(o.versionId) ? o.versionId : null;
  return { v: PAYOUTS_VERSION, versionId, options, cards, by: null, at: null };
}

/** What is stored, read back; text the app didn't write reads as no cards (and saving replaces it). */
export function parsePayouts(raw: string): PayoutSet | null {
  if (!raw.trim()) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (o.v !== PAYOUTS_VERSION) return null;
    const base = cleanPayouts(o, null);
    const byId = new Map((Array.isArray(o.cards) ? o.cards : []).flatMap((c) => (c && typeof c === "object" && typeof (c as { id?: unknown }).id === "string" ? [[(c as { id: string }).id, c as Record<string, unknown>]] : [])));
    for (const c of base.cards) c.pushes = (Array.isArray(byId.get(c.id)?.pushes) ? (byId.get(c.id)!.pushes as unknown[]) : []).flatMap((p) => cleanPush(p) ?? []);
    return { ...base, by: typeof o.by === "string" ? o.by : null, at: typeof o.at === "string" ? o.at : null };
  } catch {
    return null;
  }
}

export function serializePayouts(set: PayoutSet, by: string, at: string): string {
  return JSON.stringify({ ...set, v: PAYOUTS_VERSION, by, at });
}

/** The set with one more push on a card. */
export function withPush(set: PayoutSet, cardId: string, push: PayoutPush): PayoutSet {
  return mapCard(set, cardId, (c) => ({ ...c, pushes: [...c.pushes, push].slice(-20) }));
}

/** Whether two sets hold the same cards (who saved them and when aside). */
export function samePayouts(a: PayoutSet | null, b: PayoutSet | null): boolean {
  const strip = (x: PayoutSet | null) => JSON.stringify(x ? { ...x, by: null, at: null } : emptySet());
  return strip(a) === strip(b);
}
