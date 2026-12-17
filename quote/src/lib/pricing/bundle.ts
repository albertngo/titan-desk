import { bundleMoney, type BundleMoney, type BundleTake } from "@/lib/calc";

/**
 * The bundle discount (Albert, 2026-11-30; vault 05_decisions/2026-11-30-quote-bundle-discount): a dollar amount off the
 * whole project when the customer takes options from two or more Parts together ("if the client picks the two options,
 * what bulk discount can be applied to the overall project"). Pure, no I/O, no money maths: what the rules are, which
 * one fits a set of picks, and the customer's words. The money (the shares and their HST) is `bundleMoney()` in calc.ts.
 * Tested in tests/bundle.test.ts.
 *
 * The rules, from that day:
 * - set by hand on each quote, in dollars, never filled in for anyone ("Set dollar amount but manually set. never auto set");
 * - `any` is the default, for any two or more Parts; `rules` are specific combinations of Parts, each of which may be
 *   locked to one option within a Part (`pins`, Part to option id: the editor's option, the Quote Options record on a copy);
 * - exactly one applies, never stacked: the rule covering the most Parts the picks fully cover, a locked one before an
 *   unlocked one at the same Parts, then the larger. A specific rule wins even when it is smaller than the default (or
 *   $0, for a pairing that gets nothing); anything no rule fits takes the default ("anything falling out of that is to
 *   the default option"). A blank amount is no rule at all;
 * - never on a preliminary ("No combined discount for Preliminaries"): a preliminary's copy never carries it.
 */

/** One specific combination: its Parts (two or more), the option it is locked to in any of them, and its dollars (null = blank). */
export type BundleRule = { parts: string[]; pins?: Record<string, string>; amount: number | null };

/** Quote Versions → Bundle Discount: the default for any two or more Parts (null = blank) and the specific rules. */
export type BundleDiscount = { any: number | null; rules: BundleRule[] };

/** As frozen on a customer copy: the same, with the names of the options a rule is locked to, for the customer's words. */
export type CopyBundle = BundleDiscount & { names?: Record<string, string> };

/** What the customer reads (Albert, 2026-11-30: "Bundle Discount is good"). */
export const BUNDLE_LABEL = "Bundle discount";

/** The most rules one quote may hold, and the most a bundle may take off. */
export const BUNDLE_RULES_MAX = 12;
export const BUNDLE_MAX = 100_000;

const PART_NAME = /^[A-Za-z][A-Za-z ]{0,39}$/;
const OPTION_ID = /^[A-Za-z0-9_-]{1,40}$/;

const dollars = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(BUNDLE_MAX, Math.round(n * 100) / 100) : null;
};

/** A bundle as this code will trust it, from the field or a draft; null when there is nothing in it. */
/** A space saved before 2026-12-17 as it reads now (src/lib/quotes/scope.ts): only Upstairs changed, to Upper floor. */
const space = (k: string) => (k === "Upstairs" ? "Upper floor" : k);

export function cleanBundle(raw: unknown): BundleDiscount | null {
  const r = typeof raw === "string" ? parseJson(raw) : raw;
  if (!r || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  const rules: BundleRule[] = (Array.isArray(o.rules) ? o.rules : []).flatMap((x): BundleRule[] => {
    if (!x || typeof x !== "object") return [];
    const y = x as Record<string, unknown>;
    const parts = [...new Set((Array.isArray(y.parts) ? y.parts : []).filter((p): p is string => typeof p === "string" && PART_NAME.test(p)).map(space))];
    if (parts.length < 2) return [];
    const pins = Object.fromEntries(
      Object.entries(y.pins && typeof y.pins === "object" ? (y.pins as Record<string, unknown>) : {}).map(([k, v]) => [space(k), v] as const).filter(([k, v]) => parts.includes(k) && typeof v === "string" && OPTION_ID.test(v)),
    ) as Record<string, string>;
    return [{ parts, ...(Object.keys(pins).length ? { pins } : {}), amount: dollars(y.amount) }];
  }).slice(0, BUNDLE_RULES_MAX);
  const any = dollars(o.any);
  if (any === null && rules.length === 0) return null;
  return { any, rules };
}

/** A copy's bundle as frozen: a clean bundle and the names of the options it is locked to. */
export function cleanCopyBundle(raw: unknown): CopyBundle | null {
  const b = cleanBundle(raw);
  if (!b) return null;
  const n = raw && typeof raw === "object" ? (raw as { names?: unknown }).names : undefined;
  const names = Object.fromEntries(Object.entries(n && typeof n === "object" ? (n as Record<string, unknown>) : {}).filter((e): e is [string, string] => typeof e[1] === "string").map(([k, v]) => [k, v.slice(0, 120)]));
  return Object.keys(names).length ? { ...b, names } : b;
}

function parseJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/** What goes into Quote Versions → Bundle Discount: null for nothing, so an untouched quote stays blank. */
export function bundleField(b: BundleDiscount | null | undefined): string | null {
  const c = cleanBundle(b ?? null);
  return c ? JSON.stringify(c) : null;
}

/** Two bundles that save the same. */
export const sameBundle = (a: BundleDiscount | null | undefined, b: BundleDiscount | null | undefined) => bundleField(a) === bundleField(b);

/** The option ids a bundle is locked to, renamed (an autosave's new records, a new version's copies). */
export function renameBundle<T extends BundleDiscount>(b: T, ids: Readonly<Record<string, string>>): T {
  if (!b.rules.some((r) => r.pins && Object.values(r.pins).some((v) => ids[v]))) return b;
  return { ...b, rules: b.rules.map((r) => (r.pins ? { ...r, pins: Object.fromEntries(Object.entries(r.pins).map(([k, v]) => [k, ids[v] ?? v])) } : r)) };
}

/* ---------- which one fits ---------- */

/** One option taken, or offered: its Part and its id (the Quote Options record on a copy). */
export type BundlePick = { part: string; ref: string | null };

/** The bundle that fits: its dollars and the rule it came from (null = the default). */
export type BundleMatch = { amount: number; rule: BundleRule | null };

/**
 * The one bundle discount a set of picks gets (2026-11-30), or null: fewer than two Parts, nothing set, or a rule that
 * fits at $0. One pick per Part (the Accept panel's rule); a second pick for a Part already taken is ignored.
 */
export function bundleFor(b: BundleDiscount | null | undefined, picks: BundlePick[]): BundleMatch | null {
  if (!b) return null;
  const byPart = new Map<string, string | null>();
  for (const p of picks) if (!byPart.has(p.part)) byPart.set(p.part, p.ref);
  if (byPart.size < 2) return null;
  const fits = b.rules.filter((r) => r.amount !== null && r.parts.every((p) => byPart.has(p)) && Object.entries(r.pins ?? {}).every(([part, id]) => byPart.get(part) === id));
  fits.sort((x, y) => y.parts.length - x.parts.length || Object.keys(y.pins ?? {}).length - Object.keys(x.pins ?? {}).length || (y.amount ?? 0) - (x.amount ?? 0));
  const best = fits[0];
  if (best) return best.amount! > 0 ? { amount: best.amount!, rule: best } : null;
  return b.any !== null && b.any > 0 ? { amount: b.any, rule: null } : null;
}

/** An option the customer could take: its Part, its id and its name. */
export type BundleOffer = BundlePick & { name: string };

/** Adding one more option to the picks: the Part, the option's name when only some of that Part's options get it, and the bundle. */
export type BundleStep = { part: string; name: string | null; amount: number };

/**
 * The biggest bundle one more Part would give (2026-11-30), when it is more than the picks get now: the Accept panel's
 * "Add Upstairs and save $900", and each option's "Save $500 when you add Main stairs". Null when nothing beats now.
 */
export function nextStep(b: BundleDiscount | null | undefined, picks: BundlePick[], offers: BundleOffer[]): BundleStep | null {
  if (!b) return null;
  const now = bundleFor(b, picks)?.amount ?? 0;
  const taken = new Set(picks.map((p) => p.part));
  let best: BundleStep | null = null;
  for (const part of [...new Set(offers.map((o) => o.part))].filter((p) => !taken.has(p))) {
    const mine = offers.filter((o) => o.part === part);
    const each = mine.map((o) => bundleFor(b, [...picks, o])?.amount ?? 0);
    const top = Math.max(...each);
    if (!(top > now) || (best && best.amount >= top)) continue;
    const reach = mine.filter((_, i) => each[i] === top);
    best = { part, name: reach.length === mine.length ? null : reach.map((o) => o.name).join(" or "), amount: top };
  }
  return best;
}

/** An option taken, as sent: what `bundleTaken()` needs. */
export type BundleTaken = BundlePick & BundleTake;

/**
 * The bundle discount on what was taken (2026-11-30): the rule that fits and its money, or null. The Accept panel shows
 * it and buildAcceptance() records it, from the same frozen copy, so the two always agree.
 */
export function bundleTaken(b: BundleDiscount | null | undefined, taken: BundleTaken[]): { match: BundleMatch; money: BundleMoney } | null {
  const match = bundleFor(b, taken);
  const money = match ? bundleMoney(match.amount, taken) : null;
  return match && money ? { match, money } : null;
}

/* ---------- frozen on a copy ---------- */

/**
 * The bundle a copy carries (2026-11-30): only on a measured quote whose options cover two or more Parts, only the rules
 * whose Parts (and locked options) were all sent, with the locked options' names. Null when nothing could ever apply.
 */
export function copyBundle(b: BundleDiscount | null | undefined, basis: string | null, offers: BundleOffer[]): CopyBundle | null {
  if (!b || basis === "Preliminary") return null;
  const parts = new Set(offers.map((o) => o.part));
  if (parts.size < 2) return null;
  const sent = (part: string, id: string) => offers.some((o) => o.part === part && o.ref === id);
  const rules = b.rules.filter((r) => r.amount !== null && r.parts.every((p) => parts.has(p)) && Object.entries(r.pins ?? {}).every(([p, id]) => sent(p, id)));
  const any = b.any !== null && b.any > 0 ? b.any : null;
  if (any === null && !rules.some((r) => (r.amount ?? 0) > 0)) return null;
  const pinned = new Set(rules.flatMap((r) => Object.values(r.pins ?? {})));
  const names = Object.fromEntries(offers.filter((o) => o.ref && pinned.has(o.ref)).map((o) => [o.ref!, o.name]));
  return { any, rules, ...(Object.keys(names).length ? { names } : {}) };
}

/* ---------- the customer's words ---------- */

const money0 = (n: number) => `$${(Math.round(n * 100) / 100).toLocaleString("en-CA", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** A Part as the customer reads it in a sentence: "stairs", "flooring", "Main floor". */
export const areaName = (part: string) => (part === "Flooring" || part === "Stairs" ? part.toLowerCase() : part);

const listed = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A rule's Parts in words, a locked option named after its Part: "Main floor (Vidar Oak) and Main stairs". */
export function ruleWords(r: BundleRule, names: Record<string, string> = {}, start = true): string {
  const words = listed(r.parts.map((p) => (r.pins?.[p] && names[r.pins[p]] ? `${areaName(p)} (${names[r.pins[p]]})` : areaName(p))));
  return start ? capital(words) : words;
}

/**
 * The note above the options (2026-11-30: "the wording that allows for them to know there are combo discounts when they
 * do more than one with us"). Null when the copy has no bundle.
 */
export function bundleNote(b: CopyBundle | null | undefined): { title: string; body: string; list: string[] } | null {
  if (!b) return null;
  const rules = b.rules.filter((r) => (r.amount ?? 0) > 0);
  const amounts = [...rules.map((r) => r.amount!), ...(b.any ? [b.any] : [])];
  if (!amounts.length) return null;
  const top = Math.max(...amounts);
  const title = "Doing more than one area with us?";
  if (rules.length === 0) return { title, body: `Choose two or more areas together and save ${money0(b.any!)} on your project.`, list: [] };
  if (rules.length === 1 && !b.any) return { title, body: `Choose ${ruleWords(rules[0], b.names, false)} together and save ${money0(rules[0].amount!)} on your project.`, list: [] };
  const list = [...rules].sort((x, y) => x.parts.length - y.parts.length || x.amount! - y.amount!).map((r) => `${ruleWords(r, b.names)}: save ${money0(r.amount!)}`);
  if (b.any) list.push(`Any other two or more areas: save ${money0(b.any)}`);
  const same = new Set(amounts).size === 1;
  return { title, body: `Choose more than one area together and save ${same ? "" : "up to "}${money0(top)} on your project.`, list };
}

/** "Add Main stairs and save $500.", "Add Upstairs (Oak) and save $900 instead of $500." */
export function stepWords(step: BundleStep, now: number): string {
  const what = step.name ? `${areaName(step.part)} (${step.name})` : areaName(step.part);
  return `Add ${what} and save ${money0(step.amount)}${now > 0 ? ` instead of ${money0(now)}` : ""}.`;
}

/** Under an option's price: "Save $500 when you add Main stairs." */
export function optionStepWords(step: BundleStep): string {
  const what = step.name ? `${areaName(step.part)} (${step.name})` : areaName(step.part);
  return `Save ${money0(step.amount)} when you add ${what}.`;
}

/** The email's one line (Albert, 2026-11-30, "Yes"): the biggest saving, no list. */
export function bundleEmailLine(b: CopyBundle | null | undefined): string | null {
  const note = bundleNote(b);
  if (!note || !b) return null;
  const amounts = [...b.rules.filter((r) => (r.amount ?? 0) > 0).map((r) => r.amount!), ...(b.any ? [b.any] : [])];
  const top = Math.max(...amounts);
  return `Doing more than one area with us? Save ${new Set(amounts).size > 1 ? "up to " : ""}${money0(top)} when you choose two or more together.`;
}
