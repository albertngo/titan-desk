import { quotePdf, type BillStamp } from "@/lib/send/pdf";
import { docTitle, shownTotals, type BillingSnapshot } from "./doc";

/** The invoice, statement or receipt as a PDF, drawn from its frozen snapshot only: the staff download and the emailed file are the same. */
export function billingPdf(s: BillingSnapshot): Uint8Array<ArrayBuffer> {
  const t = shownTotals(s);
  return quotePdf(s.copy, null, {
    // Statement until paid in full, then Receipt (2026-11-28), from what the document itself shows.
    title: docTitle(s.kind, t.balance).toUpperCase() as BillStamp["title"],
    number: s.number,
    issuedOn: s.issuedOn,
    asOf: s.asOf,
    project: s.project,
    hstNumber: s.hstNumber,
    payments: s.payments,
    total: t.total,
    paid: t.paid,
    balance: t.balance,
    credit: t.credit,
    itemised: t.itemised,
    replaces: s.replaces ?? [],
    voided: s.voided ?? null,
  });
}
