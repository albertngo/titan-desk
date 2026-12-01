import { describe, expect, it } from "vitest";
import { planProgress } from "@/lib/calc";
import { finalAsk, requestAmount, requestLogWhat } from "@/lib/projects/request";
import { paymentRequestEmailMessage, paymentRequestSmsMessage, type PaymentAsk } from "@/lib/send/plan";
import type { CustomerCopy } from "@/lib/send/copy";

// The final request behind on the second payment (Albert, 2026-12-01). Invented numbers only.

const stage = (label: string, amount: number) => ({ label, when: "", pay: "etransfer" as const, amount });
const three = (paid: number) => planProgress([stage("Deposit", 350), stage("Second", 350), stage("Final", 300)], 1000, paid);
const two = (paid: number) => planProgress([stage("Deposit", 500), stage("Final", 500)], 1000, paid);
const money = (n: number) => `$${n.toFixed(2)}`;

describe("which final goes", () => {
  it("behind with an open work order asks only for what is behind", () => {
    expect(finalAsk(three(350), ["Notified Contractor"])).toEqual({ case: "workOrder", due: 350, behind: 350, held: 300, depositToo: false });
    expect(requestAmount("final", three(350), ["Sending...."])).toBe(350);
  });
  it("behind with no open work order asks for everything, shown apart", () => {
    expect(finalAsk(three(350), [])).toEqual({ case: "behind", due: 650, behind: 350, held: 300, depositToo: false });
    expect(finalAsk(three(350), ["Done", "Dropped"]).case).toBe("behind");
    expect(finalAsk(three(0), ["Notified Contractor"])).toMatchObject({ case: "workOrder", due: 700, depositToo: true });
  });
  it("up to date, or a 2-payment plan, asks for the balance as before", () => {
    expect(finalAsk(three(700), ["Notified Contractor"])).toEqual({ case: "upToDate", due: 300, behind: 0, held: 0, depositToo: false });
    expect(finalAsk(two(500), ["Notified Contractor"]).case).toBe("upToDate");
    expect(requestAmount("final", three(350))).toBe(650);
  });
  it("logs what was held", () => {
    expect(requestLogWhat({ kind: "final", amount: 350, held: 300, email: true, text: true, test: false, as: "office", cc: null }, money)).toContain(
      "Behind on the second payment with a work order open: $350.00 requested by email and text, $300.00 held as the final",
    );
  });
});

describe("what it says", () => {
  const copy = { quoteNumber: "Q-1000", company: { name: "Example Floors", email: "office@example.com", address: null } } as unknown as CustomerCopy;
  const to = { contactId: "c1", firstName: "Jane" };
  const base: PaymentAsk = { kind: "final", due: 350, total: 1000, paid: 350, count: 1, pay: "etransfer", doc: null, testFor: null };
  const sms = (a: PaymentAsk) => {
    const m = paymentRequestSmsMessage(copy, a, to, { etransfer: "pay@example.com" });
    return m.type === "SMS" ? m.message : "";
  };
  const html = (a: PaymentAsk) => {
    const m = paymentRequestEmailMessage(copy, a, to, { etransfer: "pay@example.com" });
    return m.type === "Email" ? m.html : "";
  };

  it("with a work order: the catch-up now, the rest held, no fix wording", () => {
    const a: PaymentAsk = { ...base, final: { case: "workOrder", behind: 350, held: 300 } };
    const t = sms(a);
    expect(t).toContain("We see you have an open work order, and we're looking after it");
    expect(t).toContain("Total owing now: $350.00");
    expect(t).toContain("Final, once the work order is complete: $300.00");
    const h = html(a);
    expect(h).toContain("The last $300.00 stays as your final payment, due once the work order is complete");
    expect(h).toContain("your second payment is due");
    expect(`${t}${h}`).not.toMatch(/\bfix/i);
  });

  it("without one: behind and the final shown apart, both due now", () => {
    const a: PaymentAsk = { ...base, due: 650, final: { case: "behind", behind: 350, held: 300 } };
    const t = sms(a);
    expect(t).toContain("Behind (second payment): $350.00");
    expect(t).toContain("Final payment: $300.00");
    expect(t).toContain("Total owing now: $650.00");
    expect(t).toContain("If anything still needs our attention, just let us know.");
    const h = html(a);
    expect(h).toContain("your second payment of $350.00 is still outstanding. Your final payment of $300.00 is also due now, for $650.00 in total.");
    expect(`${t}${h}`).not.toMatch(/\bfix/i);
  });

  it("up to date: as before", () => {
    expect(sms({ ...base, due: 300 })).toContain("Your project is complete. Thank you for choosing us! Your final payment is due now.");
  });
});
