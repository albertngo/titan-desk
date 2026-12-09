import { round2 } from "@/lib/calc";
import { hstOf, type CustomerCopy } from "@/lib/send/copy";

/**
 * Invoices and receipts (Albert, 2026-10-30). One numbered document per won project, for the customer:
 *
 * - an **invoice** (INV-82571, INV-82572…) when the contract charges HST on every line;
 * - a **receipt** (REC-10260, REC-10261…; R- before 2026-12-09) when it charges HST on part of it (the floor material) or on none.
 *
 * Both show the contract as accepted (or as last changed), HST as charged, every payment received so far from
 * Notion's Master Payments Log, and the balance owing. Exporting again keeps the number and shows newer payments.
 * They are customer documents only: Lightspeed stays the sale of record and the A/R, and nothing here posts to
 * QuickBooks or Lightspeed. Pure; tested in tests/billing.test.ts.
 *
 * Two rules added 2026-10-31 (Albert):
 *
 * - **The HST flips after a number was issued.** A fluid switch, back and forth: each kind keeps its one number on
 *   file, and the contract's HST decides which is current. A document the customer was emailed is marked void once
 *   the other kind replaces it ("void, replaced by R-…", and the receipt says "Replaces INV-… (void)"); one never
 *   emailed just stays in the background. Flipping back brings the old number back. See `billingPlan()`.
 * - **An overpayment can be shown as Paid in full.** Staff choose per document whether the customer sees the credit;
 *   when they don't, the document shows no payment amounts, only that the project is paid in full. See `shownTotals()`.
 */

export type BillingKind = "invoice" | "receipt";

/** One payment as it goes on the document. Who sent it, their message and staff notes are never read. */
export type Payment = { date: string | null; amount: number; method: string | null; reference: string | null };

/** The document as last exported, frozen on its Invoices / Receipts row; the customer's PDF is drawn from it. */
export type BillingSnapshot = {
  v: 1;
  kind: BillingKind;
  number: string;
  /** YYYY-MM-DD, Toronto: the day the number was issued. */
  issuedOn: string;
  /** YYYY-MM-DD: the day the payments were read. */
  asOf: string;
  copy: CustomerCopy;
  payments: Payment[];
  hstNumber: string | null;
  /** The project number once won (PP-509), else null. */
  project: string | null;
  /**
   * Whether an overpayment is shown as a credit (2026-10-31). False: the document says Paid in full and lists no
   * payment amounts. Missing on documents exported before then, which showed the credit, so missing reads as true.
   */
  creditShown?: boolean;
  /** The emailed documents this one replaced when the contract's HST changed (2026-10-31): their numbers, each now void. */
  replaces?: string[];
  /** Set once this document is void: replaced by another number after the contract's HST changed. */
  voided?: Voided | null;
};

export type Voided = { on: string; by: string; replacedBy: string };

/**
 * Invoice or receipt: an invoice only when the quote's Charge HST is on and no included line is marked as
 * carrying none (a material ticked No HST). Anything less is a receipt.
 */
export function billingKind(copy: Pick<CustomerCopy, "showHst" | "options">): BillingKind {
  // Each option its own HST (2026-11-04): an invoice only when every option on it charges HST.
  if (!copy.options.every((o) => hstOf(copy, o.totals))) return "receipt";
  const untaxed = copy.options.some((o) => o.sections.some((s) => s.lines.some((l) => l.kind === "item" && !l.optional && l.hst === "none")));
  return untaxed ? "receipt" : "invoice";
}

/** Why it is the one it is, for staff. */
export const kindReason = (k: BillingKind, copy: Pick<CustomerCopy, "showHst" | "options">) =>
  k === "invoice" ? "HST is charged on every line." : copy.options.some((o) => hstOf(copy, o.totals)) ? "Some lines carry no HST." : "HST is charged on the materials only, or not at all.";

/** The kind's word in its file name (Invoice-INV-…, Receipt-R-…), kept as it was so a link the customer has never breaks. */
export const kindTitle = (k: BillingKind) => (k === "invoice" ? "Invoice" : "Receipt");

export type DocTitle = "Invoice" | "Statement" | "Receipt";

/**
 * What the document is called (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-statement-until-paid-then-receipt:
 * "call it a statement until paid in full, then receipt."). The R- document is a **Statement** while anything is owing
 * and a **Receipt** once the balance is nothing; a balance not known (the payments couldn't be read) is a Statement, since
 * a receipt says it was paid. The invoice is always an Invoice. The number and the file name don't change with it.
 */
export const docTitle = (k: BillingKind, balance: number | null): DocTitle => (k === "invoice" ? "Invoice" : balance !== null && balance <= 0 ? "Receipt" : "Statement");

/**
 * The number as Airtable's formula makes it: INV-82571, REC-10260. Anything else is refused.
 * Receipts were R- until 2026-12-09 (Albert: "R- is for LS and it can get confusing"; vault
 * 05_decisions/2026-12-09-quote-receipt-prefix-rec). The formula keeps R- on the rows already issued, so both are read.
 */
export const isBillingNumber = (k: BillingKind, n: unknown): n is string => typeof n === "string" && (k === "invoice" ? /^INV-\d{3,9}$/ : /^(REC|R)-\d{3,9}$/).test(n);

/** Which kind a number is, from its prefix: a receipt's REC- (or an older R-), else an invoice. */
export const numberKind = (number: string): BillingKind => (/^(REC|R)-/.test(number) ? "receipt" : "invoice");

/** The file name: Invoice-INV-82571.pdf, Receipt-REC-10260.pdf (Receipt-R-10245.pdf before 2026-12-09). */
export const billingFile = (k: BillingKind, number: string) => `${kindTitle(k)}-${number}.pdf`;
export const BILLING_FILE = /^(Invoice-INV-\d{3,9}|Receipt-(REC|R)-\d{3,9})\.pdf$/;

/**
 * The contract the document is for, from the contract's joined copy (src/lib/contract/model.ts: the picks joined,
 * ticked add-ons added; after a change, that change's option). The "what changed" box belongs to the change email, not the invoice, and an optional
 * add-on that wasn't taken is left off.
 */
export function contractCopy(c: CustomerCopy): CustomerCopy {
  const { change: _change, ...rest } = c;
  void _change;
  // An add-on nobody took isn't on an invoice: acceptance already drops those, a change's copy can still carry one.
  const options = c.options.slice(0, 1).map((o) => ({
    ...o,
    sections: o.sections.map((sec) => ({ ...sec, lines: sec.lines.filter((l) => l.kind !== "item" || !l.optional) })).filter((sec) => sec.lines.some((l) => l.kind === "item")),
  }));
  return { ...rest, options };
}

/** What was paid and what is left. An overpayment shows as a credit, never a negative balance. */
export function billingTotals(s: Pick<BillingSnapshot, "copy" | "payments">): { total: number; paid: number; balance: number; credit: number } {
  const total = s.copy.options[0]?.totals.total ?? 0;
  const paid = round2(s.payments.reduce((a, p) => a + p.amount, 0));
  const left = round2(total - paid);
  return { total, paid, balance: Math.max(0, left), credit: Math.max(0, -left) };
}

/**
 * What the customer's document says (2026-10-31). With the credit hidden, an overpaid project reads as exactly paid:
 * no credit, nothing owing, and no payment amounts listed (`itemised` false), so the document is a plain record that
 * the project was paid in full. Staff still see the real credit on the quote page.
 */
export function shownTotals(s: Pick<BillingSnapshot, "copy" | "payments" | "creditShown">): { total: number; paid: number; balance: number; credit: number; itemised: boolean } {
  const t = billingTotals(s);
  if (t.credit > 0 && s.creditShown === false) return { total: t.total, paid: t.total, balance: 0, credit: 0, itemised: false };
  return { ...t, itemised: true };
}

/** One of the project's Invoices or Receipts rows, as far as the plan needs it. */
export type BillingRow = { kind: BillingKind; id: string; voided: boolean; emailed: boolean };

/**
 * Which row is the contract's document, and what happens to the other kind (Albert, 2026-10-31: "a fluid switch, back
 * and forth. Whatever we email through, we'll include. Whatever we don't, stay in the background.").
 *
 * - `live`: the contract's kind's row, kept on file and reused, void or not (a voided one comes back when the HST
 *   flips back). None: a number is issued.
 * - `replaces`: every emailed row of the other kind. The customer holds those, so the live document names them.
 * - `toVoid`: those of them not already marked void.
 *
 * A row of the other kind that was never emailed is left alone: it stays on file in the background.
 */
export function billingPlan<R extends BillingRow>(kind: BillingKind, rows: R[]): { live: R | null; replaces: R[]; toVoid: R[] } {
  const replaces = rows.filter((r) => r.kind !== kind && r.emailed);
  return { live: rows.find((r) => r.kind === kind) ?? null, replaces, toVoid: replaces.filter((r) => !r.voided) };
}

/** Payments in date order, undated last; amounts of zero or less are dropped (a refund is a person's call). */
export function cleanPayments(rows: Payment[]): Payment[] {
  return rows
    .filter((p) => Number.isFinite(p.amount) && p.amount > 0)
    .map((p) => ({ ...p, amount: round2(p.amount) }))
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
}

export function serializeSnapshot(s: BillingSnapshot): string {
  return JSON.stringify(s);
}

export function parseSnapshot(raw: string | null | undefined): BillingSnapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as BillingSnapshot;
    if (s?.v !== 1 || (s.kind !== "invoice" && s.kind !== "receipt") || !isBillingNumber(s.kind, s.number) || !s.copy?.options?.length || !Array.isArray(s.payments)) return null;
    return s;
  } catch {
    return null;
  }
}

/** One line for the row's Log and the version's Edit Log. */
export const billingLogWhat = (s: Pick<BillingSnapshot, "kind" | "number" | "payments">, did: "exported" | "emailed", voided: string[] = []) =>
  `${s.kind} ${s.number} ${did}, ${s.payments.length} payment${s.payments.length === 1 ? "" : "s"}${voided.length ? `; ${voided.join(", ")} void, replaced by it` : ""}`;

/** The Log line on a document that was voided. */
export const unvoidLogWhat = (k: BillingKind, number: string) => `${k} ${number} current again: the contract's HST changed back`;

export const voidLogWhat = (k: BillingKind, number: string, replacedBy: string) =>
  `${k} ${number} void: the contract's HST changed, so it is replaced by ${numberKind(replacedBy)} ${replacedBy}`;
