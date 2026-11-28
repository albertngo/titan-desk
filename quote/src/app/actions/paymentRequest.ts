"use server";

import { requestDocKind, requestPayment, type RequestInput, type RequestResult } from "@/lib/quotes/paymentRequest";
import { officeSendsFrom, sendAsForCard } from "@/lib/quotes/send";

/** Request payment on All quotes (2026-11-27). The amount is worked out on the server; checks the quoter inside. */
export async function requestPaymentAction(versionId: string, input: RequestInput): Promise<RequestResult> {
  if (typeof versionId !== "string" || !versionId) return { ok: false, message: "No quote." };
  return requestPayment(versionId, input).catch((e) => {
    console.error("requestPaymentAction", e);
    return { ok: false as const, message: "The request couldn't be sent. Try again in a moment." };
  });
}

/**
 * Who a payment request may go out as (2026-11-27): the office first and by default, then the Send card's people. Each
 * with the address its email would go from and the number its text would go from (2026-11-28), for the dropdown.
 */
export type SendFrom = { emailFrom: string | null; textFrom: string | null };
export type PaymentSendAs = { office: (SendFrom & { email: string }) | null; people: (SendFrom & { email: string; label: string })[] };

export async function paymentSendAsAction(): Promise<PaymentSendAs> {
  const [card, office] = await Promise.all([sendAsForCard(null).catch(() => null), officeSendsFrom().catch(() => null)]);
  return {
    office: office?.email ? { email: office.email, emailFrom: office.emailFrom, textFrom: office.textFrom } : null,
    people: card ? card.choices.map((c) => ({ email: c.email, label: c.label, emailFrom: c.emailFrom, textFrom: c.textFrom })) : [],
  };
}

/** Invoice or statement project (2026-11-28), for which channels the Request payment card starts with. */
export async function paymentDocKindAction(versionId: string): Promise<"invoice" | "receipt" | null> {
  if (typeof versionId !== "string" || !versionId) return null;
  return requestDocKind(versionId).catch(() => null);
}
