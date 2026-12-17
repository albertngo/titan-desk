import { sectionOf } from "@/lib/calc";
import { quoteKind } from "@/lib/send/summary";
import type { Area, Part, Scope } from "./types";

/**
 * Scopes (Albert, 2026-10-28: "For stair quotes, generally I like to keep them separate from the
 * flooring quote. Basically, just create it as an option."). Every option is Flooring or Stairs, and
 * a customer accepts at most one option of each, on the same quote. Pure; tested in tests/scope.test.ts.
 *
 * Nobody has to choose: an option left blank is Stairs when every priced line on it is a stair line,
 * and Flooring otherwise. The editor's Scope picker sets it outright when that guess is wrong.
 */

/** Quote Options → Scope as stored: anything but the two names reads as blank. */
export const scopeValue = (v: unknown): Scope | null => (v === "Flooring" || v === "Stairs" ? v : null);

/**
 * Parts (Albert, 2026-10-30, vault 05_decisions/2026-10-30-quote-one-working-quote): the part of the home an
 * option covers. Since 2026-12-17 (Albert: "Shouldn't there just be one space per area… And the flooring and stair
 * separation brings the options"; vault 05_decisions/2026-12-17-quote-parts-are-areas-scope-splits) a Part is an
 * area only, Main floor, Upper floor or Basement, and the option's scope splits it: options sharing an area AND a
 * scope are alternatives, and a customer takes at most one of each. That pair is the option's space (`partKey()`):
 * the area for flooring ("Main floor"), the area's stairs for stairs ("Main stairs"), the scope alone with no area.
 * An option with no Part counts its scope as its space, so a quote made before Parts still takes one flooring and
 * one stairs option.
 *
 * Values stored before 2026-12-17 read as the new ones, keeping the scope they implied: Upstairs is Upper floor,
 * Main stairs and Basement stairs are Main floor and Basement on a stairs option. Their space is unchanged
 * (Upstairs's became "Upper floor"; a bundle rule naming it is read that way, `cleanBundle()`), so a copy frozen before reads the same.
 */
export const AREAS: Area[] = ["Main floor", "Upper floor", "Basement"];

/** The parts editors could pick before 2026-12-17, as area and the scope they implied. */
const LEGACY: Record<string, { area: Area; scope: Scope }> = {
  Upstairs: { area: "Upper floor", scope: "Flooring" },
  "Main stairs": { area: "Main floor", scope: "Stairs" },
  "Basement stairs": { area: "Basement", scope: "Stairs" },
};

/** Kept for readers of the old list; the editor offers `AREAS`. */
export const PARTS: { part: Part; scope: Scope | null }[] = [
  ...AREAS.map((part) => ({ part, scope: null })),
  ...Object.entries(LEGACY).map(([part, v]) => ({ part: part as Part, scope: v.scope })),
];

/** Quote Options → Part as stored: an area or a pre-2026-12-17 value; anything off the list reads as blank. */
export const partValue = (v: unknown): Part | null => PARTS.find((p) => p.part === v)?.part ?? null;

/** The area a stored Part names (an old value read as its area), or null. */
export const areaOf = (part: string | null | undefined): Area | null =>
  part ? ((AREAS as string[]).includes(part) ? (part as Area) : (LEGACY[part]?.area ?? null)) : null;

/** The scope an old stored Part implied (Main stairs → Stairs), or null for an area. */
const impliedScope = (part: string | null | undefined): Scope | null => (part ? (LEGACY[part]?.scope ?? null) : null);

const STAIRS_SPACE: Record<Area, string> = { "Main floor": "Main stairs", "Upper floor": "Upper stairs", Basement: "Basement stairs" };

/** The space of an area and a scope: "Main floor" / "Main stairs", or the scope alone with no area. */
export const spaceKey = (area: Area | null, scope: Scope): string => (area ? (scope === "Stairs" ? STAIRS_SPACE[area] : area) : scope);

/** A space read back as its area and scope (an unknown or old name falls back as it was read before). */
export function spaceOf(key: string): { area: Area | null; scope: Scope } {
  if (key === "Flooring" || key === "Stairs") return { area: null, scope: key };
  const stairs = (Object.entries(STAIRS_SPACE) as [Area, string][]).find(([, k]) => k === key);
  if (stairs) return { area: stairs[0], scope: "Stairs" };
  const area = areaOf(key);
  return { area, scope: impliedScope(key) ?? "Flooring" };
}

/** What an option is an alternative within (its space): its area and scope, else its scope. */
export const partKey = (o: { part?: Part | null } & Parameters<typeof optionScope>[0]): string => spaceKey(areaOf(o.part), optionScope(o));

/** The scope an option counts as: what was set, else what an old Part implied, else what its lines say. */
export function optionScope(o: Parameters<typeof quoteKind>[0] & { scope?: Scope | null; part?: Part | null }): Scope {
  return o.scope ?? impliedScope(o.part) ?? (quoteKind(o) === "stairs" ? "Stairs" : "Flooring");
}

/**
 * The spaces grouped by area for the customer's choices (2026-12-17): each area once, in `AREAS` order, its flooring
 * space then its stairs space; spaces with no area last, flooring first. Order only, nothing dropped.
 */
export function areaGroups(keys: string[]): { area: Area | null; keys: string[] }[] {
  const rank = (k: string) => {
    const s = spaceOf(k);
    return (s.area ? AREAS.indexOf(s.area) : AREAS.length) * 2 + (s.scope === "Stairs" ? 1 : 0);
  };
  const sorted = [...keys].sort((a, b) => rank(a) - rank(b));
  const out: { area: Area | null; keys: string[] }[] = [];
  for (const k of sorted) {
    const area = spaceOf(k).area;
    const last = out[out.length - 1];
    if (last && last.area === area && area !== null) last.keys.push(k);
    else out.push({ area, keys: [k] });
  }
  return out;
}

/**
 * An option's lines as the payment schedule reads them (Albert, 2026-11-26: the material warnings "should never take
 * into account the stairs material"): on a stairs option every line is marked `notMaterial`, whatever its section, so
 * it never counts toward a material deposit, the material-first rule or their checks. Prices and HST are unchanged.
 * Every schedule reader goes through this.
 */
export function scheduleLines<L extends Parameters<typeof quoteKind>[0]["lines"][number]>(o: { lines: L[]; scope?: Scope | null; part?: Part | null }): (L & { notMaterial?: boolean })[] {
  return optionScope(o) === "Stairs" ? o.lines.map((l) => ({ ...l, notMaterial: true })) : o.lines;
}

/**
 * The option tabs split by scope (Albert, 2026-10-30: "a separation from Stairs and Flooring. Flooring | Stair"):
 * flooring first, then stairs, each keeping its order. `split` is false when every option is one scope, and then
 * the tabs show no headings.
 */
export function scopeGroups<O extends Parameters<typeof optionScope>[0]>(options: O[]): { split: boolean; groups: { scope: Scope; options: O[] }[] } {
  const groups = (["Flooring", "Stairs"] as Scope[]).map((scope) => ({ scope, options: options.filter((o) => optionScope(o) === scope) })).filter((g) => g.options.length > 0);
  return { split: groups.length > 1, groups };
}

/**
 * The option a quote opens on (Albert, 2026-11-20: "When something is 'not offered' can we ensure only the next 'open'
 * option is selected as default? rather than the first one on the list"): the first offered one in tab order (flooring
 * first, then stairs), else the first tab when none is offered. Null with no options.
 */
export function firstOpenOption<O extends Parameters<typeof optionScope>[0] & { notOffered?: boolean | null }>(options: O[]): O | null {
  const tabs = scopeGroups(options).groups.flatMap((g) => g.options);
  return tabs.find((o) => !o.notOffered) ?? tabs[0] ?? null;
}

/**
 * A stairs option has one section, Stairs (Albert, 2026-11-06: "simply eliminate the PRIVATE logic in stairs altogether.
 * Only the OTHER section is visible. and Other section behaves like it does as any other section. just a header
 * separation"). Its "Other" is the heading inside Stairs for lines with no Stair Item category (typed lines), like
 * Steps or Landings. A line saved on a stairs option in Private or Other is read as a Stairs line with no category, so
 * it lands under that heading and follows the stair rules: quantity, never a rate for the customer. Display only; the
 * money is the same, since a section never enters a total.
 */
// Private came back on stairs options (Albert, 2026-11-06, later the same day: "Should we bring back the private
// section? Where for stairs only; explicitly says it will NEVER be shown to the customer"). Its lines are counted in the
// stairs price and never listed, not even as an "Additional work" row; its Delivery line sits there. Only Other folds.
export const STAIRS_FOLDED: readonly string[] = ["Other"];

export function stairsOptionLines<L extends { section: string | null }>(lines: L[]): L[] {
  return lines.map((l) => (STAIRS_FOLDED.includes(sectionOf(l)) ? { ...l, section: "Stairs" } : l));
}
