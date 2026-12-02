/**
 * Two words a Quote Line can carry for the project's costs (Albert, 2026-12-02; vault
 * 05_decisions/2026-12-02-quote-change-kind-and-bought-fields). Pure, no I/O.
 *
 * - Change Kind: what a +C/O line is. Work = added or reduced work; Credit = money back that lowers a contract line, or
 *   a typed credit; Discount = money off with no cost. Absent = not from a +C/O.
 * - Bought: where a Materials line's material comes from. Absent = the rule in src/lib/costs/external.ts (a catalogue
 *   SKU is stock; a Rate Card or typed material is bought outside); Stock or Outside overrides it.
 */

export const CHANGE_KINDS = ["Work", "Credit", "Discount"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export const BOUGHT = ["Stock", "Outside"] as const;
export type Bought = (typeof BOUGHT)[number];

export const changeKindOf = (v: unknown): ChangeKind | null => (CHANGE_KINDS.includes(v as ChangeKind) ? (v as ChangeKind) : null);
export const boughtOf = (v: unknown): Bought | null => (BOUGHT.includes(v as Bought) ? (v as Bought) : null);
