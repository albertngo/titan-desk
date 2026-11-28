import { describe, expect, it } from "vitest";
import { lastSendRows, sentAtWords, sentStatus, type PaymentRequest } from "../src/lib/projects/request";

/* Invented people only (quote/CLAUDE.md rule 4). */

const cad = (n: number) => `$${n.toFixed(2)}`;
const req = (p: Partial<PaymentRequest>): PaymentRequest => ({ at: "2026-11-28T19:14:00.000Z", by: "pat.quoter@example.com", as: "office", cc: null, kind: "final", amount: 1000, email: true, text: true, test: false, ...p });

describe("the last payment request, in words (2026-11-28)", () => {
  it("says when it went, in Toronto time", () => {
    expect(sentAtWords("2026-11-28T19:14:00.000Z")).toMatch(/^Nov\.? 28, 2:14\s?p\.?m\.?$/i);
    expect(sentAtWords("nonsense")).toBe("");
  });

  it("puts the newest send of the kind under the button, test or not", () => {
    expect(sentStatus([], "final")).toBeNull();
    expect(sentStatus([req({ test: true })], "final")).toMatch(/^Test sent Nov/);
    expect(sentStatus([req({ test: true }), req({ at: "2026-11-29T15:00:00.000Z" })], "final")).toMatch(/^Sent Nov\.? 29/);
    expect(sentStatus([req({ auto: true, kind: "second" })], "second")).toMatch(/^Auto-sent/);
    expect(sentStatus([req({ kind: "second" })], "final")).toBeNull();
  });

  it("lists whom, how, when and as whom for the card", () => {
    const rows = lastSendRows([req({}), req({ at: "2026-11-29T15:00:00.000Z", email: false, as: null, cc: "lee.pm@example.com", amount: 2500 })], "final", cad);
    expect(Object.fromEntries(rows.map((r) => [r.label, r.value]))).toMatchObject({
      To: "The customer",
      How: "Text",
      "Sent as": "pat.quoter@example.com",
      By: "pat.quoter@example.com",
      CC: "lee.pm@example.com",
      Amount: "$2500.00",
      "Asked before": "2 times in all",
    });
    const test = lastSendRows([req({ test: true, auto: false })], "final", cad);
    expect(test.find((r) => r.label === "To")!.value).toMatch(/own GHL contact/);
    expect(test.find((r) => r.label === "Sent as")!.value).toBe("The office");
    expect(lastSendRows([], "final", cad)).toEqual([]);
  });
});

describe("Send as, in the dropdown (2026-11-28)", () => {
  it("shows what the ticked channels go from", async () => {
    const { sendAsLabel, phoneWords } = await import("../src/lib/projects/request");
    const office = { emailFrom: "office@example.com", textFrom: "+19055550123" };
    expect(phoneWords("+19055550123")).toBe("905-555-0123");
    expect(sendAsLabel("Office", office, { email: true, text: true })).toBe("Office (office@example.com, 905-555-0123)");
    expect(sendAsLabel("Office", office, { email: false, text: true })).toBe("Office (905-555-0123)");
    expect(sendAsLabel("Office", office, { email: true, text: false })).toBe("Office (office@example.com)");
    expect(sendAsLabel("Pat", { emailFrom: "pat@example.com", textFrom: null }, { email: false, text: true })).toBe("Pat (no text number)");
    expect(sendAsLabel("Office", null, { email: true, text: true })).toBe("Office");
  });
});
