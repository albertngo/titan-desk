/**
 * Flooring choices (Albert, 2026-11-26: "is there an option; where the client is interested in multiple flooring options
 * for a particular project that doesn't change the labor items. Can there be a 'select' option that would allow the staff
 * to give options for particular flooring options"; vault 05_decisions/2026-11-26-quote-flooring-choices). Pure, no I/O.
 *
 * Under the hood every flooring is a real option, so totals, the Airtable check, acceptance, the contract, payouts and the
 * payment schedule work unchanged. Options sharing a `choiceGroup` are one option offered in several floorings:
 * - the first of them in the quote's order is shown first (the lead); it holds the shared lines and the editor shows only it;
 * - each option has one flooring line (`choiceLine`), the only line that differs between them;
 * - every other line, and the option's name, words, Part, scope, service level, crew, HST and schedule, follow the lead
 *   (`syncChoices()`, after every edit);
 * - the square feet and the waste are shared (Albert: waste "shared"); each flooring may be rounded up to its own whole
 *   boxes (`roundChoices()`), and typing new square feet on the lead puts every flooring back on them.
 * At most MAX_CHOICES floorings an option.
 *
 * Several groups (Albert, 2026-11-30: "we can have multiple groups of multiple selects"; he chose "Every combination,
 * picked per install"): an option can offer choices on more than one flooring, each linked to its own install (links.ts).
 * Each such flooring is a slot, keyed by its Install Link (`slotOf()`); every option of the group holds one choice line per
 * slot, and the group is every combination of the slots' floorings, so each combination is still a real option underneath.
 * The customer picks one flooring per install. At most MAX_CHOICES floorings a slot and MAX_COMBOS combinations an option.
 * The square feet and waste are shared within a slot. A group with one slot works exactly as before.
 */
import { isAcceptedLine, isAdjustmentLine, isContractorLine, isDiscountLine } from "@/lib/pricing/discounts";
import { fullBoxes, newId, type EditorLine, type EditorOption, type EditorQuote } from "./model";

export const MAX_CHOICES = 4;
/** Combinations an option may come to across all its slots (Albert, 2026-11-30: "at most 8"). */
export const MAX_COMBOS = 8;

/** The options of each flooring-choice group, in the quote's order. */
export function choiceGroups(q: Pick<EditorQuote, "options">): Map<string, EditorOption[]> {
  const out = new Map<string, EditorOption[]>();
  for (const o of q.options) if (o.choiceGroup) out.set(o.choiceGroup, [...(out.get(o.choiceGroup) ?? []), o]);
  return out;
}

/** The options of `o`'s group, the lead first; just `o` when it has none. */
export function choicesOf<O extends { id: string; choiceGroup?: string | null }>(q: { options: O[] }, o: { id: string; choiceGroup?: string | null }): O[] {
  if (!o.choiceGroup) return q.options.filter((x) => x.id === o.id);
  return q.options.filter((x) => x.choiceGroup === o.choiceGroup);
}

/** Whether `o` is a flooring choice that follows its group's lead (and so has no tab of its own). */
export const isFollower = (q: { options: { id: string; choiceGroup?: string | null }[] }, o: { id: string; choiceGroup?: string | null }) =>
  !!o.choiceGroup && choicesOf(q, o)[0]?.id !== o.id;

export const choiceLineOf = (o: Pick<EditorOption, "lines">) => o.lines.find((l) => l.choiceLine);
/** Every flooring line of an option, one per slot, in the option's order. */
export const choiceLinesOf = (o: Pick<EditorOption, "lines">) => o.lines.filter((l) => l.choiceLine);
/** The slot a flooring line belongs to: its install's link, or "" for the one unlinked set of choices. */
export const slotOf = (l: Pick<EditorLine, "link">) => l.link ?? "";
/**
 * Which flooring a line is, so the same flooring is recognised in each combination: its Choice Key (2026-11-30), else (a
 * choice made before then) its source and words. Albert, same day: the standard material "can be in different lines with
 * different prices as they represent different skus", so the words alone never decide it for a new choice.
 */
export const altKey = (l: Pick<EditorLine, "sourceKind" | "sourceId" | "description" | "choiceKey">) => l.choiceKey ?? `${l.sourceKind}:${l.sourceId ?? ""}:${l.description.trim().toLowerCase()}`;
const choiceKeyNew = () => `ck${Math.random().toString(36).slice(2, 10)}`;

/**
 * Every flooring line of a group gets its Choice Key before the group changes shape (2026-11-30). A line without one was
 * made before keys: in a group with one set each option is its own flooring, so each gets its own key; with several
 * sets, lines that read the same share one.
 */
function keyed(q: EditorQuote, groupKey: string): EditorQuote {
  const group = q.options.filter((o) => o.choiceGroup === groupKey);
  if (group.every((o) => choiceLinesOf(o).every((l) => l.choiceKey))) return q;
  const single = slotsOf(group).length <= 1;
  const byWords = new Map<string, string>();
  const keyFor = (l: EditorLine) => {
    if (l.choiceKey) return l.choiceKey;
    if (single) return choiceKeyNew();
    const k = altKey(l);
    if (!byWords.has(k)) byWords.set(k, choiceKeyNew());
    return byWords.get(k)!;
  };
  return { ...q, options: q.options.map((o) => (o.choiceGroup !== groupKey ? o : { ...o, lines: o.lines.map((l) => (l.choiceLine ? { ...l, choiceKey: keyFor(l) } : l)) })) };
}

/** The flooring's name for the staff and the customer: its line's wording, each slot's joined with " + ". */
export const choiceLabel = (o: Pick<EditorOption, "lines" | "name">) =>
  choiceLinesOf(o)
    .map((l) => l.description.trim())
    .filter(Boolean)
    .join(" + ") || o.name;

/** A group's slots in the lead's order, each with its floorings in the order they first appear. */
export function slotsOf(group: Pick<EditorOption, "lines">[]): { slot: string; alts: { key: string; line: EditorLine }[] }[] {
  const lead = group[0];
  if (!lead) return [];
  return choiceLinesOf(lead).map((first) => {
    const slot = slotOf(first);
    const alts: { key: string; line: EditorLine }[] = [];
    for (const o of group) {
      const l = choiceLinesOf(o).find((x) => slotOf(x) === slot);
      if (l && !alts.some((a) => a.key === altKey(l))) alts.push({ key: altKey(l), line: l });
    }
    return { slot, alts };
  });
}

/** How many an option offers, for its tab: "3 floorings", or "4 combinations" across two installs (2026-11-30). */
export const choiceCount = (group: Pick<EditorOption, "lines">[]) => `${group.length} ${slotsOf(group).length > 1 ? "combinations" : "floorings"}`;

/** The flooring line an option has in a slot. */
export const inSlot = (o: Pick<EditorOption, "lines">, slot: string) => choiceLinesOf(o).find((l) => slotOf(l) === slot);

/** A line that is no longer a flooring choice: no choice mark and no Choice Key (2026-11-30). */
const plainLine = (l: EditorLine): EditorLine => {
  const { choiceLine: _c, choiceKey: _k, ...rest } = l;
  void _c;
  void _k;
  return rest;
};

const groupKey = () => `cg_${Math.random().toString(36).slice(2, 10)}`;

const without = <T extends object, K extends keyof T>(x: T, k: K): Omit<T, K> => {
  const { [k]: _drop, ...rest } = x;
  void _drop;
  return rest;
};

/**
 * Why `lineId` can't start a set of choices on its option, or null when it can. On an option with no choices yet any
 * Materials line can. With choices already, a second set needs its own install (2026-11-30): the line must be linked, to an
 * install no other set uses, and the sets already there must be linked too.
 */
export function startProblem(q: EditorQuote, optionId: string, lineId: string): string | null {
  const o = q.options.find((x) => x.id === optionId);
  const l = o?.lines.find((x) => x.id === lineId);
  if (!o || !l) return "Not found.";
  if (!o.choiceGroup) return null;
  if (l.choiceLine) return "This flooring already has choices.";
  if (!l.link) return "Link this flooring to its install first: each set of choices goes with its own install.";
  const slots = slotsOf(choicesOf(q, o));
  if (slots.some((s) => s.slot === "")) return "Link the flooring that already has choices to its install first.";
  if (slots.some((s) => s.slot === l.link)) return "That install already has a set of flooring choices.";
  return null;
}

/**
 * Offer floorings on `optionId`: `lineId` (a Materials line) becomes the flooring line of a new group of one, or, on an
 * option with choices already, a new slot on every combination (one flooring to start). See `startProblem()`.
 */
export function startChoices(q: EditorQuote, optionId: string, lineId: string): EditorQuote {
  const at = q.options.find((x) => x.id === optionId);
  if (at?.choiceGroup) {
    if (startProblem(q, optionId, lineId)) return q;
    // Every option of the group holds the shared lines in the same order (syncChoices), so the line is found by its place.
    const i = at.lines.findIndex((l) => l.id === lineId);
    const k0 = choiceKeyNew();
    const ready = keyed(q, at.choiceGroup);
    return { ...ready, options: ready.options.map((o) => (o.choiceGroup !== at.choiceGroup || !o.lines[i] ? o : { ...o, lines: o.lines.map((l, k) => (k === i ? { ...l, choiceLine: true as const, choiceKey: k0 } : l)) })) };
  }
  return {
    ...q,
    options: q.options.map((o) =>
      o.id !== optionId ? o : { ...o, choiceGroup: o.choiceGroup ?? groupKey(), lines: o.lines.map((l) => (l.id === lineId ? { ...l, choiceLine: true as const, choiceKey: l.choiceKey ?? choiceKeyNew() } : plainLine(l))) },
    ),
  };
}

/**
 * Why another flooring can't be added to `slot` of the lead's group, or null. At most MAX_CHOICES in a slot and
 * MAX_COMBOS combinations in all (2026-11-30).
 */
export function addProblem(q: EditorQuote, leadId: string, slot?: string, line?: EditorLine): string | null {
  const lead = q.options.find((o) => o.id === leadId);
  if (!lead?.choiceGroup || !choiceLineOf(lead)) return "Not found.";
  const slots = slotsOf(choicesOf(q, lead));
  const s = slots.find((x) => x.slot === (slot ?? slots[0]?.slot)) ?? slots[0];
  if (!s) return "Not found.";
  // The same catalogue product twice in one set (2026-11-30). A standard material may be offered more than once, at
  // different prices: each stands for a different SKU (Albert, same day).
  if (line?.sourceKind === "product" && line.sourceId && s.alts.some((a) => a.line.sourceKind === "product" && a.line.sourceId === line.sourceId)) {
    return `${line.description || "That product"} is already offered for this install.`;
  }
  if (s.alts.length >= MAX_CHOICES) return `At most ${MAX_CHOICES} floorings for one install.`;
  const combos = slots.reduce((n, x) => n * (x === s ? x.alts.length + 1 : x.alts.length), 1);
  if (combos > MAX_COMBOS) return `That would make ${combos} combinations; ${MAX_COMBOS} at most on one option.`;
  return null;
}

/**
 * Another flooring on the lead's group, in `slot` (the first slot when not given): for every combination of the other
 * slots' floorings, a copy of the first option with it with `line` (the product picked) as that slot's flooring, on its
 * square feet, waste and install link. Placed after the group's last option. Refused per `addProblem()`. With one slot
 * this is the one copy of the lead it always was.
 */
export function addChoice(q: EditorQuote, leadId: string, line: EditorLine, slot?: string): EditorQuote {
  const lead = q.options.find((o) => o.id === leadId);
  if (!lead || !choiceLineOf(lead) || !lead.choiceGroup || addProblem(q, leadId, slot, line)) return q;
  q = keyed(q, lead.choiceGroup);
  const group = choicesOf(q, lead);
  const fresh = choiceKeyNew();
  const slots = slotsOf(group);
  const s = slots.find((x) => x.slot === (slot ?? slots[0].slot)) ?? slots[0];
  const others = slots.filter((x) => x !== s);
  const sig = (o: EditorOption) => others.map((x) => { const l = inSlot(o, x.slot); return l ? altKey(l) : ""; }).join("|");
  const reps: EditorOption[] = [];
  for (const o of group) if (!reps.some((r) => sig(r) === sig(o))) reps.push(o);
  // With several installs (2026-11-30) a new combination starts with no accepted price: there is no pricing per combination.
  const multi = slots.length > 1;
  const made = reps.map((rep): EditorOption => ({
    ...rep,
    id: newId("opt"),
    recommended: false,
    lines: rep.lines.filter((l) => !(multi && (isAcceptedLine(l) || isAdjustmentLine(l)))).map((l) => {
      if (!(l.choiceLine && slotOf(l) === s.slot)) return { ...l, id: newId("line") };
      const { link: _link, ...bare } = line;
      void _link;
      return { ...bare, id: newId("line"), section: l.section, qty: l.qty, waste: l.waste, choiceLine: true as const, choiceKey: fresh, ...(l.link ? { link: l.link } : {}) };
    }),
  }));
  const at = q.options.indexOf(group[group.length - 1]) + 1;
  return { ...q, options: [...q.options.slice(0, at), ...made, ...q.options.slice(at)] };
}

/**
 * Stop offering one flooring of a slot (2026-11-30): every combination with it goes. A slot left with one flooring is
 * an ordinary line again on every combination; a group left with one option is an ordinary option. The first
 * combination's Recommended passes to the next one when it goes.
 */
export function removeAlternative(q: EditorQuote, groupKey: string, slot: string, key: string): EditorQuote {
  const group = q.options.filter((o) => o.choiceGroup === groupKey);
  const victims = new Set(group.filter((o) => { const l = inSlot(o, slot); return l && altKey(l) === key; }).map((o) => o.id));
  if (!victims.size || victims.size === group.length) {
    // The slot's only flooring: stop offering choices on it, keeping the flooring.
    const single = slotsOf(group).find((x) => x.slot === slot)?.alts.length === 1;
    if (!single) return q;
    return unslot(q, groupKey, slot);
  }
  const lead = group[0];
  const rest = group.filter((o) => !victims.has(o.id));
  let next: EditorQuote = {
    ...q,
    options: q.options.filter((o) => !victims.has(o.id)).map((o) => (victims.has(lead.id) && o.id === rest[0].id ? { ...o, recommended: lead.recommended } : o)),
  };
  if (slotsOf(rest).find((x) => x.slot === slot)?.alts.length === 1) next = unslot(next, groupKey, slot);
  return next;
}

/** A slot's flooring lines become ordinary lines on every option of the group; no slot left = an ordinary option. */
function unslot(q: EditorQuote, groupKey: string, slot: string): EditorQuote {
  const group = q.options.filter((o) => o.choiceGroup === groupKey);
  const left = slotsOf(group).filter((x) => x.slot !== slot);
  return {
    ...q,
    options: q.options.map((o) => {
      if (o.choiceGroup !== groupKey) return o;
      const plain = plainLine;
      const lines = o.lines.map((l) => (l.choiceLine && slotOf(l) === slot ? plain(l) : l));
      return left.length && group.length > 1 ? { ...o, lines } : { ...without(o, "choiceGroup"), lines: lines.map(plain) };
    }),
  };
}

/** Drop one flooring. The last one left is an ordinary option again. */
export function removeChoice(q: EditorQuote, optionId: string): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  if (!o?.choiceGroup) return q;
  const left = q.options.filter((x) => x.id !== optionId);
  const rest = left.filter((x) => x.choiceGroup === o.choiceGroup);
  const lead = choicesOf(q, o)[0];
  return {
    ...q,
    options: left.map((x) => {
      if (x.choiceGroup !== o.choiceGroup) return x;
      // Removing the lead hands its Recommended to the next flooring.
      const rec = lead.id === o.id && x.id === rest[0]?.id ? { recommended: o.recommended } : {};
      return rest.length === 1 ? { ...without(x, "choiceGroup"), ...rec, lines: x.lines.map((l) => plainLine(l)) } : { ...x, ...rec };
    }),
  };
}

/** Show `optionId`'s flooring first: it takes the lead's place (and its Recommended), the old lead takes its place. */
export function showFirst(q: EditorQuote, optionId: string): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  if (!o?.choiceGroup) return q;
  const lead = choicesOf(q, o)[0];
  if (lead.id === o.id) return q;
  const i = q.options.indexOf(lead);
  const j = q.options.indexOf(o);
  const options = [...q.options];
  options[i] = { ...o, recommended: lead.recommended };
  options[j] = { ...lead, recommended: false };
  return { ...q, options };
}

/**
 * Put a group's floorings in this order (Albert, 2026-12-01: "make the ordering of the flooring options a 'drag and
 * droppable' instead. and no tick"): `ids` are the group's options, first shown first. They take the places the group
 * held in the quote, and the first one's Recommended passes to the new first. Ids not in the group are ignored; options
 * left out keep their order after the ones named.
 */
export function orderOptions(q: EditorQuote, groupKey: string, ids: string[]): EditorQuote {
  const group = q.options.filter((o) => o.choiceGroup === groupKey);
  if (group.length < 2) return q;
  const named = ids.flatMap((id) => group.filter((o) => o.id === id));
  const order = [...named, ...group.filter((o) => !named.includes(o))];
  if (order.every((o, i) => o === group[i])) return q;
  const rec = group[0].recommended;
  let k = 0;
  return {
    ...q,
    options: q.options.map((o) => {
      if (o.choiceGroup !== groupKey) return o;
      const next = order[k++];
      return { ...next, recommended: k === 1 ? rec : false };
    }),
  };
}

/**
 * Order one install's floorings on a group with several installs (2026-12-01): `keys` are that set's floorings
 * (`altKey()`), first shown first. The combinations are sorted by each install's order in turn, so each install's top
 * flooring is in the first combination and every set lists in its own order (the customer's page and the editor).
 */
export function orderAlternatives(q: EditorQuote, groupKey: string, slot: string, keys: string[]): EditorQuote {
  const ready = keyed(q, groupKey);
  const group = ready.options.filter((o) => o.choiceGroup === groupKey);
  const sets = slotsOf(group).map((x) => {
    const own = x.alts.map((a) => a.key);
    const want = x.slot === slot ? [...keys.filter((k) => own.includes(k)), ...own.filter((k) => !keys.includes(k))] : own;
    return { slot: x.slot, rank: new Map(want.map((k, i) => [k, i])) };
  });
  const rankOf = (o: EditorOption) => sets.map((x) => { const l = inSlot(o, x.slot); return l ? (x.rank.get(altKey(l)) ?? 99) : 99; });
  const sorted = [...group].sort((a, b) => {
    const ra = rankOf(a);
    const rb = rankOf(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  });
  return orderOptions(ready, groupKey, sorted.map((o) => o.id));
}

/**
 * Round floorings up to their whole boxes (`fullBoxes()`), each on its own box size: only their own quantity changes.
 * `boxSf` is each product's square feet a box, by record id.
 */
export function roundChoices(q: EditorQuote, optionIds: string[], boxSf: Readonly<Record<string, number | null | undefined>>): EditorQuote {
  return {
    ...q,
    options: q.options.map((o) => {
      if (!optionIds.includes(o.id)) return o;
      return {
        ...o,
        lines: o.lines.map((l) => {
          if (!l.choiceLine || !l.sourceId) return l;
          const fb = fullBoxes(l, boxSf[l.sourceId]);
          return fb && !fb.whole ? { ...l, qty: fb.qty } : l;
        }),
      };
    }),
  };
}

/**
 * Lines each flooring keeps as its own (Albert, 2026-11-26: "we should still be able to edit the pricing as usual on the
 * other options as well separately"): its flooring line and its price card's lines (discount items, the accepted price
 * and its adjustment, the contractor 10%). Every other line is shared.
 */
export const ownLine = (l: EditorLine) => !!l.choiceLine || isDiscountLine(l) || isAdjustmentLine(l) || isAcceptedLine(l) || isContractorLine(l);

/**
 * Choices across several installs have no pricing per combination (Albert, 2026-11-30: "i dont need price per flooring. i
 * jsut need to set the price rate or keep them at standard. No 'combo' pricing for each flooring option"): a flooring's
 * rate is set once and is the same in every combination with it, and the discount items are the whole option's, shared
 * like any line. The contractor 10% (worked out per option) stays each one's own. There is no accepted price there: one
 * set before goes at the next edit (same day: its lock asked on every change to hold a price the picks no longer had).
 * With one set, every price-card line is the option's own, as before (`ownLine()`).
 */
const ownMulti = (l: EditorLine) => !!l.choiceLine || isContractorLine(l);
const acceptedPart = (l: EditorLine) => isAcceptedLine(l) || isAdjustmentLine(l);
const ownerFor = (multi: boolean) => (multi ? ownMulti : ownLine);
const methodless = ({ id: _i, ...l }: EditorLine) => (void _i, JSON.stringify(l));

const sharedSig = (o: EditorOption, own: (l: EditorLine) => boolean = ownLine) =>
  JSON.stringify({
    l: o.lines.filter((l) => !own(l)).map(({ id: _i, ...l }) => (void _i, l)),
    f: [o.name, o.description, o.serviceLevel, o.crew, o.privateLabel, o.scope, o.part, o.notOffered, o.showHst, o.schedule],
  });

/**
 * Every flooring follows the one just edited (`prev` is the quote before the edit): its shared lines and its option's
 * name, words, Part, scope, service level, crew, HST and schedule reach the others, whichever flooring it was. Each keeps
 * its own options id, its own lines (`ownLine()`) and its shared lines' ids where it can (matched in order). The square
 * feet and waste are shared: typed on one flooring, they reach every flooring, unless `keepQty` (a rounding to whole
 * boxes, a new lead). Only the first flooring may be Recommended. A group whose first flooring has no flooring line comes
 * apart into ordinary options.
 */
export function syncChoices(prev: EditorQuote, next: EditorQuote, keepQty = false): EditorQuote {
  const groups = choiceGroups(next);
  if (!groups.size) return next;
  const before = new Map(prev.options.map((o) => [o.id, o]));
  const replaced = new Map<string, EditorOption>();
  for (const os of groups.values()) {
    const lead = os[0];
    if (!choiceLineOf(lead)) {
      for (const o of os) replaced.set(o.id, { ...without(o, "choiceGroup"), lines: o.lines.map((l) => plainLine(l)) });
      continue;
    }
    // Several installs (2026-11-30): a flooring's rate is set once, so its line follows it into every combination.
    const multi = slotsOf(os).length > 1;
    const own = ownerFor(multi);
    // The flooring whose shared part changed is the source; with none, the first.
    const source = os.find((o) => before.has(o.id) && sharedSig(before.get(o.id)!, own) !== sharedSig(o, own)) ?? lead;
    // The flooring line as last edited anywhere (its rate typed, or back to the standard).
    const floorEdit = new Map<string, EditorLine>();
    if (multi) {
      for (const o of os) {
        const was = before.get(o.id);
        for (const l of choiceLinesOf(o)) {
          const old = was?.lines.find((x) => x.id === l.id);
          if (l.choiceKey && old && methodless(old) !== methodless(l) && !floorEdit.has(l.choiceKey)) floorEdit.set(l.choiceKey, l);
        }
      }
    }
    // Square feet or waste typed on one flooring reach every flooring of its slot (2026-11-30: one set per install).
    const typed = new Map<string, { qty?: number | null; waste?: number | null }>();
    for (const o of os) {
      const was = before.get(o.id);
      if (!was) continue;
      for (const now of choiceLinesOf(o)) {
        const old = was.lines.find((l) => l.id === now.id) ?? (choiceLinesOf(was).length === 1 && choiceLinesOf(o).length === 1 ? choiceLineOf(was) : undefined);
        if (!old) continue;
        const t = typed.get(slotOf(now)) ?? {};
        if (old.waste !== now.waste && t.waste === undefined) t.waste = now.waste;
        if (!keepQty && old.qty !== now.qty && t.qty === undefined) t.qty = now.qty;
        typed.set(slotOf(now), t);
      }
    }
    for (const o of os) {
      const mine = new Map(choiceLinesOf(o).map((l) => [slotOf(l), l]));
      const ids = o.lines.filter((l) => !own(l)).map((l) => l.id);
      let k = 0;
      const lines: EditorLine[] = [];
      // The shared lines and each slot's flooring where the source has them, then the option's own price-card lines.
      for (const l of source.lines) {
        if (l.choiceLine) {
          const mineNow = mine.get(slotOf(l));
          const edited = mineNow?.choiceKey ? floorEdit.get(mineNow.choiceKey) : undefined;
          const floor = mineNow ? (edited ? { ...edited, id: mineNow.id } : mineNow) : { ...l, id: newId("line") };
          const t = typed.get(slotOf(l)) ?? {};
          lines.push({ ...floor, ...(t.waste !== undefined ? { waste: t.waste } : {}), ...(t.qty !== undefined ? { qty: t.qty } : {}), choiceLine: true as const });
        } else if (!own(l)) lines.push(o.id === source.id ? l : { ...l, id: ids[k++] ?? newId("line") });
      }
      lines.push(...o.lines.filter((l) => own(l) && !l.choiceLine));
      if (multi) for (let i = lines.length - 1; i >= 0; i--) if (acceptedPart(lines[i])) lines.splice(i, 1);
      const base: EditorOption = {
        ...o,
        name: source.name,
        description: source.description,
        serviceLevel: source.serviceLevel,
        crew: source.crew,
        privateLabel: source.privateLabel,
        scope: source.scope,
        recommended: o.id === lead.id ? o.recommended : false,
        lines,
      };
      for (const key of ["part", "notOffered", "showHst", "schedule"] as const) {
        if (source[key] === undefined) delete (base as Partial<EditorOption>)[key];
        else (base as Record<string, unknown>)[key] = source[key];
      }
      replaced.set(o.id, base);
    }
  }
  return { ...next, options: next.options.map((o) => replaced.get(o.id) ?? o) };
}

/**
 * An option's name on the staff screens that list every option (the Send card, the quote page): a flooring of an option
 * offered in several reads "Main floor: Vinyl SPC (SKU)", so the floorings are told apart. Others: the name.
 */
export function staffName(
  options: { id: string; choiceGroup?: string | null }[],
  o: { id: string; name: string; choiceGroup?: string | null; lines: { choiceLine?: boolean; description: string | null }[] },
): string {
  if (!o.choiceGroup || options.filter((x) => x.choiceGroup === o.choiceGroup).length < 2) return o.name;
  // Every flooring it is offered in, one per install (2026-12-01: "The combinations aren't showing visibly the words for
  // the second flooring selection option").
  const floor = o.lines
    .filter((l) => l.choiceLine)
    .map((l) => l.description?.trim())
    .filter(Boolean)
    .join(" + ");
  return floor ? `${o.name}: ${floor}` : o.name;
}
