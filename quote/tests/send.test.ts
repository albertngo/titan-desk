import { describe, expect, it } from "vitest";
import { addDays, copyRange, copyState, customerCopy, discountLabel, discountRows, hstOf, hstRow, hstWord, leadPrice, isRange, longDate, offersPdf, parseCopy, pdfName, prelimNote, priceRange, rangeText, rangeWhy, serializeCopy, torontoToday, type CustomerCopy, type Letterhead } from "../src/lib/send/copy";
import { companyFilesEmailMessage, noNumberWords, chooseOptions, chosenWords, customerLinks, e164, emailFromFor, fromTheirNumber, textFromFor, emailMessage, fromAttempts, greetingName, isToken, newToken, optionProblem, parseOptionIds, parseResend, resendEmailMessage, resendKind, resendProblems, resendSmsMessage, sendProblems, smsMessage, type SendInput } from "../src/lib/send/plan";
import { encode, textWidth, wrap } from "../src/lib/send/pdfDoc";
import { quotePdf } from "../src/lib/send/pdf";
import { billingKind } from "../src/lib/billing/doc";
import { fromQuote } from "../src/lib/editor/model";
import { fingerprint } from "../src/lib/quotes/savePlan";
import { optionTotals } from "../src/lib/calc";
import { defaultSchedule, PRESETS } from "../src/lib/pricing/schedule";
import type { Quote, QuoteLine, QuoteOption } from "../src/lib/quotes/types";

/* Invented numbers and people only (quote/CLAUDE.md rule 4). */

let seq = 0;
const line = (p: Partial<QuoteLine>): QuoteLine => ({
  id: `recLINE${String(++seq).padStart(10, "0")}`,
  lineType: "Install",
  section: "Install",
  include: true,
  qty: 100,
  waste: null,
  unitPrice: null,
  unitPriceSnap: 2,
  unitCostSnap: 1.2,
  costOverride: null,
  manualCost: null,
  minChargeSnap: null,
  hasSource: true,
  sourceKind: "rate",
  sourceId: "recRATE0000000001",
  labourType: "Click install",
  spec: "Standard",
  description: "Click install",
  area: null,
  uom: "sqft",
  contractor: "Crew Alpha",
  clientNote: null,
  sortOrder: seq,
  airtableTotal: null,
  airtableCost: null,
  ...p,
});

/** These fixtures are labour only: OK'd as customer-supplied flooring for 200 sf (the no-material check, 2026-12-16). */
const NO_MATERIAL_OK = "200/0";

/** An option whose Airtable rollups agree with the app, as a healthy quote's do. */
function option(name: string, lines: QuoteLine[], discountRate = 0.1, hst = true, p: Partial<QuoteOption> = {}): QuoteOption {
  const t = optionTotals(lines, discountRate, hst);
  return { id: `recOPT${name.replace(/\W/g, "").padEnd(11, "0").slice(0, 11)}`, name, description: null, sortOrder: 1, recommended: false, serviceLevel: null, crew: null, lines, airtable: { ...t }, sqftOk: NO_MATERIAL_OK, ...p };
}

function quote(p: Partial<Quote> = {}): Quote {
  return {
    id: "recVERSION0000001",
    quoteId: "Q-9001 v1",
    version: 1,
    status: "Draft",
    basis: "Measured",
    showHst: true,
    // Itemised by default in these fixtures: the lump-sum tests opt out (lump sum is the app default since 2026-10-22).
    itemised: true,
    discountRate: 0.1,
    validUntil: null,
    sentAt: null,
    sendBlock: null,
    customerToken: null,
    sentBy: null,
    sentTo: null,
    notes: "Internal: customer is price sensitive",
    customerName: "Pat Example",
    siteAddress: "1 Sample Street",
    siteCity: "Testville",
    link: {
      quoteRecordId: "recQUOTE000000001",
      quoteNumber: "Q-9001",
      displayName: "Pat Example - 1026 - Q-9001",
      firstName: "Pat",
      lastName: "Example",
      phone: "+15550000000",
      email: "pat@example.com",
      addressStatus: "Confirmed",
      linkStatus: "Linked",
      projectTiming: null,
      ghlContactId: "contactAbc123",
      ghlOpportunityId: "oppAbc123",
      folderUrl: null,
      companyCamUrl: null,
      projectNumber: null,
      notionProjectUrl: null,
    },
    options: [
      option("Vinyl plank", [
        line({ section: "Removal", lineType: "Removal", description: "Carpet removal", qty: 200, unitPriceSnap: 1, unitCostSnap: 0.6, contractor: "Crew Beta" }),
        line({ description: "Click install", qty: 200, waste: 0.1, unitPriceSnap: 2, area: "Living room" }),
        line({ section: "Delivery", lineType: "Delivery", description: "Delivery", qty: 1, uom: "flat", unitPriceSnap: 50, minChargeSnap: 120, unitCostSnap: 40 }),
        line({ section: "Install", lineType: "Note", description: "Furniture moved by the homeowner", qty: null }),
        line({ section: "Other", lineType: "Other", description: "Stair nosing", qty: 4, uom: "piece", unitPrice: 30, unitPriceSnap: 25, include: false, clientNote: "if wanted" }),
        line({ section: "Exclusions", lineType: "Note", description: "Painting", qty: null }),
      ]),
    ],
    legacyLineCount: 0,
    ...p,
  };
}

const COMPANY: Letterhead = { name: "Titan Flooring", address: "1 Example Road, Testville", phone: "555-000-0000", email: "hello@example.com", website: null };
const AT = { sentOn: "2026-10-15", validUntil: "2026-11-14", company: COMPANY };

describe("customer copy", () => {
  const q = quote();
  const copy = customerCopy(q, AT);
  const o = copy.options[0];

  it("carries the customer's numbers, matching calc.ts to the cent", () => {
    const t = optionTotals(q.options[0].lines, 0.1, true);
    expect(o.totals).toEqual({ preDiscount: t.preDiscount, discount: t.discount, subtotal: t.subtotal, hst: t.hst, total: t.total, payment1: t.payment1, payment2: t.payment2, paymentFinal: t.paymentFinal, hstCharged: true });
    // 200 + 440 (200 × 1.1 × 2) + 120 (minimum) = 760; −76; 684; HST 88.92; 772.92
    expect(o.totals.total).toBe(772.92);
  });

  it("never carries a cost, a margin, a contractor, a card rate or an internal note", () => {
    const text = serializeCopy(copy);
    for (const leak of ["Crew Alpha", "Crew Beta", "price sensitive", "cost", "Cost", "margin", "profit", "contractor", "Snap", "recLINE", "recRATE", "Standard"]) {
      expect(text).not.toContain(leak);
    }
    // An unticked line is dropped from what the customer sees (2026-11-07): the old add-on never reaches the copy.
    expect(text).not.toContain("Stair nosing");
  });

  it("shows quantity with waste included, so quantity × price is the amount", () => {
    const install = o.sections.find((s) => s.name === "Install")!.lines.find((l) => l.kind === "item")!;
    expect(install).toMatchObject({ qty: 220, unitPrice: 2, amount: 440, wastePct: 10, note: "Living room" });
  });

  it("says when a minimum charge sets the amount, instead of a price that doesn't multiply out", () => {
    const delivery = o.sections.find((s) => s.name === "Delivery")!.lines[0];
    expect(delivery).toMatchObject({ minimum: true, unitPrice: null, amount: 120 });
  });

  it("numbers included lines only, keeps text rows, and lists exclusions apart", () => {
    const items = o.sections.flatMap((s) => s.lines).filter((l) => l.kind === "item");
    expect(items.map((l) => (l.kind === "item" ? l.n : null))).toEqual([1, 2, 3]);
    expect(o.sections.flatMap((s) => s.lines).some((l) => l.kind === "text" && l.text === "Furniture moved by the homeowner")).toBe(true);
    expect(o.exclusions).toEqual(["Painting"]);
    expect(o.sections.map((s) => s.name)).toEqual(["Install", "Removal", "Delivery"]);
    // Other held only the unticked add-on, so it is gone (2026-11-07).
    expect(o.sections.some((s) => s.name === "Other")).toBe(false);
  });

  it("says where a material's HST differs from the quote's (2026-10-16)", () => {
    const floor = (p: Partial<QuoteLine>) => line({ section: "Materials", lineType: "Material", sourceKind: "product", description: "Oak plank", qty: 100, unitPriceSnap: 5, ...p });
    const items = (c: ReturnType<typeof customerCopy>) => c.options[0].sections.flatMap((s) => s.lines).filter((l) => l.kind === "item");
    // Quote charges HST; one material doesn't.
    const on = customerCopy(quote({ options: [option("A", [line({}), floor({ noHst: true })])] }), AT);
    expect(items(on).map((l) => (l.kind === "item" ? l.hst ?? null : null))).toEqual([null, "none"]);
    expect(hstRow(on, on.options[0].totals).label).toBe("HST (13%)");
    // Quote's HST off; the material still charges it.
    const off = customerCopy(quote({ showHst: false, discountRate: 0, options: [option("A", [line({}), floor({})], 0, false)] }), AT);
    expect(items(off).map((l) => (l.kind === "item" ? l.hst ?? null : null))).toEqual([null, "plus"]);
    expect(off.options[0].totals.hst).toBe(65); // 500 × 13%, the labour untaxed
    expect(hstRow(off, off.options[0].totals)).toEqual({ label: "HST (13%) on materials", amount: 65 });
    expect(hstWord(off, off.options[0].totals)).toBe("incl. HST on materials");
    expect(new TextDecoder("latin1").decode(quotePdf(off))).toContain("plus HST");
  });

  it("round-trips through Airtable text, and refuses anything else", () => {
    expect(parseCopy(serializeCopy(copy))).toEqual(copy);
    expect(parseCopy("{")).toBeNull();
    expect(parseCopy(JSON.stringify({ ...copy, v: 2 }))).toBeNull();
    expect(parseCopy(null)).toBeNull();
  });
});

describe("before sending", () => {
  const q = quote();
  const ok: SendInput = { base: fingerprint(fromQuote(q)), validUntil: "2026-11-14", channels: { email: true, sms: true } };
  const ctx = { today: "2026-10-15", fingerprint: fingerprint(fromQuote(q)) };

  it("lets a healthy draft go", () => {
    expect(sendProblems(q, ok, ctx)).toEqual([]);
  });

  it("refuses a schedule that goes against the HST rules (2026-11-05: \"flag and block the send\")", () => {
    // Nothing taxed: an e-transfer schedule picked by hand takes the cash words on its own (2026-11-30), so it goes, as does
    // the automatic one. Only one kept against the rule on purpose keeps its e-transfer, and that goes too.
    const noHst = (schedule: Quote["schedule"]) => {
      const opt = q.options.map((o) => option(o.name, o.lines, 0.1, false));
      const v = quote({ showHst: false, options: opt, schedule });
      return sendProblems(v, { ...ok, base: fingerprint(fromQuote(v)) }, { ...ctx, fingerprint: fingerprint(fromQuote(v)) });
    };
    expect(noHst(defaultSchedule())).toEqual([]);
    expect(noHst(null)).toEqual([]);
    expect(noHst(PRESETS.cash.schedule())).toEqual([]);
    // Kept anyway (2026-11-26): the send goes.
    expect(noHst({ ...defaultSchedule(), override: true })).toEqual([]);
    // A combined schedule picked by hand is its own override (2026-11-26): it never blocks, the options keep their rules.
    const combined = (c: Quote["schedule"]) => {
      const opt = q.options.map((o) => option(o.name, o.lines, 0.1, false));
      const v = quote({ showHst: false, options: [...opt, ...opt.map((o) => ({ ...o, id: `${o.id}b` }))], schedule: null, combined: c });
      return sendProblems(v, { ...ok, base: fingerprint(fromQuote(v)) }, { ...ctx, fingerprint: fingerprint(fromQuote(v)) });
    };
    expect(combined(defaultSchedule()).join(" ")).not.toMatch(/HST/);
  });

  it("a text goes only from the sender's own number, as an email only from their address", () => {
    expect(noNumberWords("desk@example.com")).toMatch(/^The text can't go from desk@example.com: their GHL user has no number of its own/);
  });

  it("only ever sends a draft, and only what the person saw", () => {
    expect(sendProblems(quote({ status: "Sent" }), ok, ctx)[0]).toMatch(/This version is Sent/);
    expect(sendProblems(q, { ...ok, base: "changed" }, ctx)).toEqual(["This version changed since the page opened. Reload it and check it before sending."]);
  });

  it("honours Airtable's own block on a preliminary once a measured version exists", () => {
    const block = "Blocked: a measured version exists for this quote. Send that one, or mark this version measured.";
    expect(sendProblems(quote({ sendBlock: block }), ok, ctx)).toContain(block);
  });

  it("refuses an empty option, a parity disagreement, and old-format lines", () => {
    const empty = option("Empty", [line({ lineType: "Note", description: "tbc" })]);
    expect(sendProblems(quote({ options: [...q.options, empty] }), ok, { ...ctx, fingerprint: fingerprint(fromQuote(quote({ options: [...q.options, empty] }))) })).toContain("Empty has nothing priced in it.");
    const off = { ...q.options[0], airtable: { ...q.options[0].airtable, total: 1 } };
    const bad = quote({ options: [off] });
    expect(sendProblems(bad, ok, ctx)).toContain("The app and Airtable disagree on Vinyl plank. Fix that before sending.");
    expect(sendProblems(quote({ legacyLineCount: 2 }), ok, ctx)[0]).toMatch(/old A\/B\/C format/);
  });

  it("needs a contact, a valid date in the next year, and a channel GHL can reach", () => {
    const noEmail = quote({ link: { ...q.link!, email: null } });
    expect(sendProblems(noEmail, ok, ctx)).toEqual(["GHL has no email for this customer."]);
    expect(sendProblems(noEmail, { ...ok, channels: { email: false, sms: true } }, ctx)).toEqual([]);
    expect(sendProblems(quote({ link: { ...q.link!, ghlContactId: null } }), ok, ctx)[0]).toMatch(/no GHL contact/);
    expect(sendProblems(q, { ...ok, channels: { email: false, sms: false } }, ctx)).toEqual(["Choose email, text, or both."]);
    expect(sendProblems(q, { ...ok, validUntil: "2026-10-14" }, ctx)).toEqual(["The valid-until date is in the past."]);
    expect(sendProblems(q, { ...ok, validUntil: "2027-12-01" }, ctx)).toEqual(["The valid-until date is more than a year away."]);
    expect(sendProblems(q, { ...ok, validUntil: "next month" }, ctx)).toEqual(["Choose the date the quote is good until."]);
  });
});

describe("the messages", () => {
  const copy = customerCopy(quote(), AT);
  const to = { contactId: "contactAbc123", firstName: "Pat", ...customerLinks("https://view.example.com/", "A".repeat(32), pdfName(copy)) };

  it("emails the link through the customer's GHL contact, never with the PDF attached (2026-10-27)", () => {
    const m = emailMessage(copy, to);
    expect(m).toMatchObject({ type: "Email", contactId: "contactAbc123", subject: "Your flooring quote Q-9001 from Titan Flooring" });
    // The PDF is never attached. Not offered (the default): the email says nothing about one.
    expect(copy.pdf).toBe(false);
    expect("attachments" in m).toBe(false);
    expect(m.type === "Email" && m.html).not.toMatch(/PDF/);
    // Offered: the quote page has it, and the email says so; still no attachment.
    const offered = emailMessage(customerCopy(quote(), { ...AT, pdf: true }), to);
    expect("attachments" in offered).toBe(false);
    expect(offered.type === "Email" && offered.html).toContain("You can download a PDF from the quote page.");
    if (m.type !== "Email") throw new Error();
    expect(m.html).toContain(`href="https://view.example.com/c/${"A".repeat(32)}"`);
    expect(m.html).toContain("Hi Pat,");
    // No price before acceptance (Albert, 2026-12-15): it is behind the link. The quote number stays.
    expect(m.html).not.toMatch(/\$\d/);
    expect(m.html).toContain("Q-9001");
    expect(m.html).toContain("November 14, 2026");
  });

  it("never attaches company files: ticked on the Send card they go as a second email with nothing about the quote (Albert, 2026-12-07: \"easy for clients to forward\")", () => {
    expect("attachments" in emailMessage(copy, to)).toBe(false);
    const files = [{ title: "WSIB Clearance Certificate", url: "https://view.example.com/d/x/Titan-WSIB.pdf" }, { title: "Installation Labor Warranty", url: "https://view.example.com/d/y/Titan-Warranty.pdf" }];
    const m = companyFilesEmailMessage(copy, files, { contactId: to.contactId, firstName: to.firstName }, { withQuote: true, quoteNumber: "Q-1" });
    if (m.type !== "Email") throw new Error();
    expect(m.attachments).toEqual(files.map((f) => f.url));
    expect(m.html).toContain("are our company documents.");
    expect(m.html).not.toContain("you asked for");
    expect(m.html).not.toContain("Q-1");
    expect(m.html).not.toContain(to.link);
  });

  it("names one option, no price, and sends them to the page for the price and what it includes (2026-10-31, no price since 2026-12-15)", () => {
    const q = quote({ basis: "Preliminary", link: { ...quote().link!, projectTiming: "Within 1 month" } });
    q.options[0].lines.push(line({ section: "Stairs", lineType: "Stairs", sourceKind: "manual", sourceId: null, hasSource: false, description: "Townhome – Vinyl treads", uom: "flat", qty: 1, unitPrice: 1500, unitPriceSnap: null, unitCostSnap: null, contractor: null }));
    q.options[0].description = "* Townhome – Vinyl treads We'll install waterproof vinyl treads.";
    q.options[0].airtable = { ...optionTotals(q.options[0].lines, 0.1, true) };
    const c = customerCopy(q, AT);
    // The copy (page and PDF) keeps everything; only the email leaves it to the page.
    expect(c.timing).toBe("Within 1 month");
    expect(c.options[0].sections.map((s) => s.name)).toContain("Stairs");
    const m = emailMessage(c, to);
    if (m.type !== "Email") throw new Error();
    expect(m.subject).toBe("Your flooring and stairs estimate Q-9001 from Titan Flooring");
    expect(m.html).toContain(">Your estimate</td>");
    expect(m.html).toContain("Your price range, what&rsquo;s included, the materials and the payment schedule are on your quote page.");
    expect(m.html).not.toMatch(/Carpet removal|Click install|sq ft|Vinyl treads|Within 1 month|>Timing</);
    expect(m.html).not.toMatch(/\$\d|With HST|Estimated range/);
    const measured = emailMessage(customerCopy(quote(), AT), to);
    expect(measured.type === "Email" && measured.html).toContain(">Your quote</td>");
    expect(measured.type === "Email" && measured.html).toContain("Your price, what&rsquo;s included, the materials and the payment schedule are on your quote page.");
    const t = smsMessage(c, to);
    expect(t.type === "SMS" ? t.message : "").toContain("Your flooring and stairs estimate is ready.");
    expect(t.type === "SMS" ? t.message : "").not.toContain("$");
    // The link sits alone on its line, after the label, with a blank line before the reply line; no phone number (2026-10-24).
    expect(t.type === "SMS" ? t.message : "").toMatch(/\n\nSee your estimate here:\nhttps:\/\/\S+\n\n/);
    expect(t.type === "SMS" ? t.message : "").not.toMatch(/call|555-000-0000/);
  });

  it("is tried only from the person sending, named then bare, never GHL's default (2026-11-04)", () => {
    const albert = { email: "Albert@Example.com", firstName: "Albert" };
    expect(fromAttempts(albert, "hello@example.com")).toEqual(["Albert @ Titan Flooring <albert@example.com>", "albert@example.com"]);
    expect(fromAttempts({ email: "info@example.com", firstName: "Joey" }, "hello@example.com")).toEqual(["Joey @ Titan Flooring <info@example.com>", "info@example.com"]);
    // Off the company's domain: no stand-in sender, so nothing to try and the email does not go.
    expect(fromAttempts({ email: "albert@gmail.example", firstName: "Albert" }, "hello@example.com")).toEqual([]);
    expect(fromAttempts(null, "hello@example.com")).toEqual([]);
  });

  it("is sent from the signed-in quoter on the company's domain, and from nobody else (2026-10-22, 2026-11-04)", () => {
    const albert = { email: "Albert@Example.com", firstName: "Albert" };
    expect(emailFromFor(albert, "hello@example.com", true)).toBe("Albert @ Titan Flooring <albert@example.com>");
    expect(emailFromFor(albert, "hello@example.com", false)).toBe("albert@example.com");
    expect(emailFromFor({ email: "info@example.com", firstName: null }, "hello@example.com", true)).toBe("info@example.com");
    // A quoter signed in on another domain: GHL can only send from a verified one, so there is no From line.
    expect(emailFromFor({ email: "albert@gmail.example", firstName: "Albert" }, "hello@example.com", true)).toBeNull();
    // No letterhead email configured: nothing to check the domain against, so the quoter's address is used.
    expect(emailFromFor(albert, null, false)).toBe("albert@example.com");
    expect(emailFromFor(null, "hello@example.com", true)).toBeNull();
    const m = emailMessage(copy, to, albert);
    expect(m.type === "Email" && m.emailFrom).toBe("Albert @ Titan Flooring <albert@example.com>");
    expect(m.type === "Email" && m.html).toContain("Albert &middot; Titan Flooring");
    expect(m.type === "Email" && m.html).toContain("Ask for Albert.");
    const plain = emailMessage(copy, to);
    expect(plain.type === "Email" && "emailFrom" in plain).toBe(false);
    expect(plain.type === "Email" && plain.html).toContain("The Titan Flooring team");
    // The send can force a particular From (the bare address, or none) on a retry.
    expect(emailMessage(copy, to, albert, { emailFrom: null }).type === "Email" && "emailFrom" in emailMessage(copy, to, albert, { emailFrom: null })).toBe(false);
  });

  it("is a framed, email-safe document: tables, inline styles, the logo when there is one, the letterhead in the footer", () => {
    const m = emailMessage(copy, to);
    if (m.type !== "Email") throw new Error();
    expect(m.html.startsWith("<!doctype html>")).toBe(true);
    expect(m.html).not.toContain("<img"); // no logo configured: the name is set as a wordmark
    expect(m.html).toContain(">Titan Flooring</p>");
    expect(m.html).toContain("1 Example Road, Testville");
    // No HST number anywhere (Albert, 2026-10-27: an estimate, not a formal invoice).
    expect(m.html).not.toContain("HST #");
    expect(m.html).not.toMatch(/<link|<script|unsubscribe/i);
    const withLogo = emailMessage(customerCopy(quote(), { ...AT, company: { ...COMPANY, logoUrl: "https://cdn.example.com/logo.png" } }), to);
    expect(withLogo.type === "Email" && withLogo.html.match(/<img /g)?.length).toBe(1);
    expect(withLogo.type === "Email" && withLogo.html).toContain('src="https://cdn.example.com/logo.png"');
    // Two options: each is a card with its name, the recommended one marked, and the button says compare.
    const two = customerCopy(quote({ options: [quote().options[0], option("Engineered oak", quote().options[0].lines, 0.1, true, { recommended: true })] }), AT);
    const mm = emailMessage(two, to);
    expect(mm.type === "Email" && mm.html).toContain(">Recommended</span>");
    expect(mm.type === "Email" && mm.html).toContain("View and compare your quote");
    expect(mm.type === "Email" && mm.html).toContain("There are 2 options for you to take a look at. Open the quote to see each price");
    expect(mm.type === "Email" && mm.html).not.toMatch(/\$\d/);
  });

  it("puts no amount in the email before acceptance, HST or not, only the way to the page (Albert, 2026-12-15)", () => {
    const m = emailMessage(copy, to);
    if (m.type !== "Email") throw new Error();
    // From 2026-10-24 the card set the price before HST large with the HST and the total under it; since 2026-12-15 none of it.
    expect(m.html).not.toMatch(/\$\d|\+ HST|HST \(13%\)|With HST|class="total"/);
    expect(m.html).toContain("Your price and payment schedule, ready to view · good until"); // the preheader, no price (2026-11-22)
    const off = customerCopy(quote({ showHst: false, options: [option("Vinyl plank", quote().options[0].lines, 0.1, false)] }), AT);
    const om = emailMessage(off, to);
    expect(om.type === "Email" && om.html).not.toMatch(/\$\d|With HST|\+ HST|before HST/);
    const ot = smsMessage(off, to);
    // A measured text names no price, HST or not (2026-11-22): the price is behind the link.
    expect(ot.type === "SMS" && ot.message).not.toMatch(/\$|HST/);
    // Two options: the text says how many, still no price.
    const pricier = option("Oak", quote().options[0].lines.map((l) => ({ ...l, unitPrice: l.unitPrice === null ? null : l.unitPrice * 2, unitPriceSnap: l.unitPriceSnap === null ? null : l.unitPriceSnap * 2 })));
    pricier.airtable = optionTotals(pricier.lines, 0.1, true);
    const two = smsMessage(customerCopy(quote({ options: [pricier, quote().options[0]] }), AT), to);
    expect(two.type === "SMS" && two.message).toContain("Your flooring quote is ready, with 2 options side by side, good until");
    expect(two.type === "SMS" && two.message).not.toContain("$");
  });

  it("always opens a preliminary generically: a preliminary is before any visit (2026-10-27)", () => {
    const c = customerCopy(quote({ basis: "Preliminary" }), AT);
    const m = emailMessage(c, to);
    // Since 2026-10-27 a preliminary is a range: "a price range" where it said "a rough number".
    expect(m.type === "Email" && m.html).toContain("Thanks for telling us about your project. Your price range is on your quote page, based on what you&rsquo;ve described.");
    expect(m.type === "Email" && m.html).not.toContain("having us over");
    // A measured quote says neither.
    const measured = emailMessage(copy, to);
    expect(measured.type === "Email" && measured.html).not.toMatch(/having us over|telling us about/);
  });

  it("offers both bookings on a preliminary, each on its own step (2026-10-23; the extra button gone 2026-10-27)", () => {
    const c = customerCopy(quote({ basis: "Preliminary" }), AT);
    const booking = { inStore: "https://book.example/store", inHome: "https://book.example/home" };
    const m = emailMessage(c, to, null, { booking });
    if (m.type !== "Email") throw new Error();
    expect(m.html).toContain('href="https://book.example/store"');
    expect(m.html).toContain("Book a showroom visit");
    expect(m.html).toContain('href="https://book.example/home"');
    expect(m.html).toContain("Book a measurement");
    expect(m.html).not.toContain("Book an in-store visit");
    expect(m.html.match(/book\.example\/store/g)?.length).toBe(1); // the step link only
    // A measured quote has no bookings in it; without the links a preliminary simply shows none.
    const measured = emailMessage(copy, to, null, { booking });
    expect(measured.type === "Email" && measured.html).not.toContain("book.example");
    const bare = emailMessage(c, to);
    expect(bare.type === "Email" && bare.html).not.toContain("Book a");
  });

  it("escapes what staff typed", () => {
    const evil = '<img src=x onerror="alert(1)">';
    const two = customerCopy(quote({ options: [option(evil, quote().options[0].lines), option("Plain", quote().options[0].lines)] }), AT);
    const m = emailMessage(two, { ...to, firstName: "<b>Pat</b>" });
    if (m.type !== "Email") throw new Error();
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(m.html).not.toContain("<b>Pat</b>");
    const bad = emailMessage(copy, { ...to, link: 'https://x.example/" onclick="alert(1)' });
    expect(bad.type === "Email" && bad.html).toContain("href=\"https://x.example/&quot; onclick=&quot;alert(1)\"");
  });

  it("texts who is writing, the one number, the link on its own line, and says preliminary when it is (2026-10-22)", () => {
    const me = { email: "albert@example.com", firstName: "Albert" };
    const m = smsMessage(customerCopy(quote({ basis: "Preliminary" }), AT), to, me);
    expect(m).toEqual({
      type: "SMS",
      contactId: "contactAbc123",
      // A preliminary carries no good-until date (2026-10-22), and always opens generically (2026-10-27).
      // Since 2026-12-15 with no price (it went as a range from 2026-10-27): the range is behind the link.
      message: `Hi Pat, it's Albert from Titan Flooring. Thanks for telling us about your project. Your flooring estimate is ready.\n\nSee your estimate here:\nhttps://view.example.com/c/${"A".repeat(32)}\n\nWe confirm the final price once we've measured. Any questions, just reply.`,
    });
    const measured = smsMessage(customerCopy(quote(), AT), to, me);
    expect(measured.type === "SMS" && measured.message).toBe(
      // No price in a measured quote's text (Albert, 2026-11-22): it is behind the link, so the open is tracked.
      `Hi Pat, it's Albert from Titan Flooring. Your flooring quote is ready, good until Nov 14.\n\nSee your price and the full details here:\nhttps://view.example.com/c/${"A".repeat(32)}\n\nReply here if anything needs changing.`,
    );
    const two = customerCopy(quote({ options: [quote().options[0], option("Oak", quote().options[0].lines)] }), AT);
    const pair = smsMessage(two, to, me);
    expect(pair.type === "SMS" && pair.message).toContain("Your flooring quote is ready, with 2 options side by side, good until Nov 14.\n\nSee your price and the full details here:\n");
    // No curly quotes or emoji anywhere: one would switch the text to UCS-2 and halve each segment.
    for (const t of [m, measured]) expect(t.type === "SMS" && /^[\x20-\x7e\n]*$/.test(t.message)).toBe(true);
  });

  it("greets by first name only when there is a real one, and signs with the company when the sender has none", () => {
    expect(greetingName("Pat")).toBe("Pat");
    expect(greetingName(" Mary Ann ")).toBe("Mary");
    expect(greetingName("Zoë")).toBe("Zoë");
    expect(greetingName("")).toBeNull();
    expect(greetingName("123")).toBeNull();
    const anon = smsMessage(copy, { ...to, firstName: null });
    expect(anon.type === "SMS" ? anon.message : "").toMatch(/^Hi, it's Titan Flooring\. Your flooring quote is ready/);
    const shared = smsMessage(copy, to, { email: "info@example.com", firstName: null });
    expect(shared.type === "SMS" ? shared.message : "").toMatch(/^Hi Pat, it's Titan Flooring\./);
  });
});

describe("the link", () => {
  it("makes long random tokens, and recognises only those", () => {
    const a = newToken();
    expect(isToken(a)).toBe(true);
    expect(a).not.toBe(newToken());
    expect(isToken("short")).toBe(false);
    expect(isToken(`${"a".repeat(31)}'`)).toBe(false);
    // Every byte that is kept maps evenly onto the alphabet.
    expect(newToken(() => new Uint8Array(48).fill(0))).toBe("A".repeat(32));
  });

  it("shows a version only once it was really sent, and says what changed since", () => {
    expect(copyState("Draft", "2026-11-14", "2026-10-15")).toBe("hidden");
    expect(copyState(null, null, "2026-10-15")).toBe("hidden");
    expect(copyState("Sent", "2026-11-14", "2026-11-14")).toBe("open");
    expect(copyState("Sent", "2026-11-14", "2026-11-15")).toBe("expired");
    expect(copyState("Expired", "2026-11-14", "2026-10-20")).toBe("closed");
    expect(copyState("Lost", null, "2026-10-20")).toBe("closed");
    expect(copyState("Won", "2026-11-14", "2027-01-01")).toBe("accepted");
    expect(copyState("Superseded", "2026-11-14", "2026-10-20")).toBe("replaced");
  });

  it("names the PDF after the quote", () => {
    expect(pdfName({ quoteNumber: "Q-9001", version: 2 })).toBe("Titan-Flooring-Quote-Q-9001-v2.pdf");
    expect(pdfName({ quoteNumber: "Q/9 001", version: null })).toBe("Titan-Flooring-Quote-Q-9-001.pdf");
  });
});

describe("dates", () => {
  it("uses Toronto's day, not the server's", () => {
    expect(torontoToday(new Date("2026-10-16T03:30:00Z"))).toBe("2026-10-15");
    expect(addDays("2026-10-15", 30)).toBe("2026-11-14");
    expect(addDays("2026-12-15", 30)).toBe("2027-01-14");
    expect(longDate("2026-11-14")).toBe("November 14, 2026");
  });
});

describe("the PDF", () => {
  it("numbers an option offered in several floorings once, each flooring titled with it (2026-11-27)", () => {
    const a = option("Main floor", [line({ description: "Oak Natural", choiceLine: true })], 0.1, true, { choiceGroup: "cg_test0001" });
    const b = option("Main floor B", [line({ description: "Vinyl Grey", choiceLine: true })], 0.1, true, { id: "recOPTMAINFLOORB2", name: "Main floor", choiceGroup: "cg_test0001" });
    const c = option("Basement", [line({})]);
    const text = Buffer.from(quotePdf(customerCopy(quote({ options: [a, b, c] }), AT))).toString("latin1");
    expect(text).toContain("Option 1: Main floor: Oak Natural");
    expect(text).toContain("Option 1: Main floor: Vinyl Grey");
    expect(text).toContain("Option 2: Basement");
    expect(text).not.toContain("Option 3");
    expect(text).toContain("One of 2 floorings to choose from");
  });

  it("is a well-formed PDF whose cross-reference table points at every object", () => {
    const bytes = quotePdf(customerCopy(quote(), AT));
    const text = Buffer.from(bytes).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const xref = Number(text.match(/startxref\n(\d+)\n/)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    for (const s of text.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const start = s.index! + s[0].length;
      expect(text.slice(start + Number(s[1]), start + Number(s[1]) + 10)).toBe("\nendstream");
    }
  });

  it("prints the customer's figures and none of the internal ones", () => {
    const text = Buffer.from(quotePdf(customerCopy(quote(), AT))).toString("latin1");
    // Leads before HST (2026-10-24): the bar is the subtotal "+ HST"; the tax and the total with it follow.
    for (const s of ["(Subtotal before HST)", "($684.00)", "(HST \\(13%\\))", "($88.92)", "(Total with HST)", "($772.92)", "(PAYMENT SCHEDULE, WITH HST)", "(PREPARED FOR)", "(Pat Example)", "(Living room \\267 includes 10% waste allowance)", "(minimum charge)"]) expect(text).toContain(s);
    expect(text).not.toContain("HST #");
    // A copy frozen before 2026-10-27 still carries the number; it is never drawn.
    const old = { ...customerCopy(quote(), AT), company: { ...COMPANY, hstNumber: "123456789 RT0001" } } as CustomerCopy;
    expect(Buffer.from(quotePdf(old)).toString("latin1")).not.toContain("123456789");
    const mail = emailMessage(old, { contactId: "c", firstName: "Sam", link: "https://quote.example/c/x" });
    expect(mail.type === "Email" && mail.html.includes("123456789")).toBe(false);
    for (const s of ["Crew Alpha", "price sensitive", "$1.20", "Margin"]) expect(text).not.toContain(s);
  });

  it("turns the page for a long option and numbers every page", () => {
    const many = Array.from({ length: 60 }, (_, i) => line({ description: `Room ${i + 1} install with a long description that wraps onto a second line in the table`, qty: 10 + i }));
    const text = Buffer.from(quotePdf(customerCopy(quote({ options: [option("Big job", many)] }), AT))).toString("latin1");
    const pages = Number(text.match(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/)![1]);
    expect(pages).toBeGreaterThan(2);
    expect(text).toContain(`(Q-9001  \\267  Page ${pages} of ${pages})`);
    expect(text).toContain("(Item \\(continued\\))");
  });
});

describe("PDF text", () => {
  it("encodes accents, dashes and quotes, and prints the rest as ?", () => {
    expect(encode("é – ’ • ✓")).toEqual([0xe9, 32, 0x96, 32, 0x92, 32, 0x95, 32, 63]);
  });

  it("measures with the standard metrics and wraps within the width", () => {
    expect(textWidth("Hello", "R", 10)).toBeCloseTo(22.78, 2);
    expect(textWidth("Hello", "B", 10)).toBeCloseTo(24.45, 2);
    const lines = wrap("one two three four five six seven eight nine ten", "R", 10, 60);
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect(textWidth(l, "R", 10)).toBeLessThanOrEqual(60);
    expect(wrap("Supercalifragilisticexpialidocious", "R", 10, 40).every((l) => textWidth(l, "R", 10) <= 40)).toBe(true);
  });
});

describe("the Private section (2026-10-22)", () => {
  // INVENTED numbers. Two private lines: one priced (a rep's fee the customer is billed for but not shown), one cost only.
  const priv = (p: Partial<QuoteLine>) => line({ section: "Private", lineType: "Other", sourceKind: "manual", contractor: null, unitPriceSnap: null, unitCostSnap: null, ...p });
  const lines = [line({}), priv({ description: "Rep referral fee", qty: 1, uom: "flat", unitPrice: 500, costOverride: 300 }), priv({ description: "Contingency, cost only", qty: 1, uom: "flat", unitPrice: 0, costOverride: 150 })];

  it("rolls the priced private lines into one row in Other, named by the option, with no quantity or unit price", () => {
    const c = customerCopy(quote({ discountRate: 0, options: [option("A", lines, 0, true, { privateLabel: "Site preparation and sundries" })] }), AT);
    const o = c.options[0];
    expect(o.sections.map((s) => s.name)).toEqual(["Install", "Other"]);
    const other = o.sections.find((s) => s.name === "Other")!;
    expect(other.lines).toEqual([{ kind: "item", n: 2, description: "Site preparation and sundries", note: null, qty: null, uom: null, wastePct: null, unitPrice: null, minimum: false, amount: 500, optional: false }]);
    expect(other.total).toBe(500);
    // The lines still add up to the subtotal: 200 + 500, no discount.
    expect(o.sections.reduce((a, s) => a + (s.total ?? 0), 0)).toBe(o.totals.subtotal);
    expect(o.totals.subtotal).toBe(700);
  });

  it("a preliminary's stairs option goes as its words only, no line at all (2026-11-07)", () => {
    const words = "* Main stairs – Sand & stain We will sand your existing wooden steps down to bare wood.";
    const step = line({ section: "Stairs", lineType: "Stairs", sourceKind: "stair", description: "Step", customerWording: "Step", qty: 13, uom: "steps", unitPriceSnap: 100 });
    const addOn = line({ section: "Stairs", lineType: "Stairs", sourceKind: "stair", description: "New posts", include: false, qty: 2, uom: "pcs", unitPriceSnap: 150 });
    const stairs = option("Main stairs", [step, addOn], 0, true, { scope: "Stairs", description: words });
    const floor = option("Install Vinyl", [line({ description: "Click install" })], 0, true);
    const c = customerCopy(quote({ basis: "Preliminary", discountRate: 0, options: [floor, stairs] }), AT);
    const st = c.options.find((o) => o.scope === "Stairs")!;
    expect(st.sections).toEqual([]);
    expect(st.description).toBe(words);
    expect(st.totals.subtotal).toBe(1300);
    // The price is the calculated one (13 steps × $100 = $1,300), as a range of 3% under to 10% over:
    // $1,261 to $1,430, each end rounded outward to $50 (over $1,000): $1,250 to $1,450.
    expect(st.range).toMatchObject({ low: 1250, high: 1450 });
    // The flooring option on the same preliminary keeps its lines.
    expect(c.options.find((o) => o.scope !== "Stairs")!.sections.length).toBeGreaterThan(0);
    // Exact price too: still words only.
    expect(customerCopy(quote({ basis: "Preliminary", discountRate: 0, options: [stairs] }), { ...AT, range: false }).options[0].sections).toEqual([]);
    // A measured quote's stairs option keeps its lines.
    expect(customerCopy(quote({ discountRate: 0, options: [stairs] }), AT).options[0].sections.map((s) => s.name)).toEqual(["Stairs"]);
    // A preliminary stairs option with no words keeps its lines, so it never goes out saying nothing.
    const bare = option("Main stairs", [step], 0, true, { scope: "Stairs" });
    expect(customerCopy(quote({ basis: "Preliminary", discountRate: 0, options: [bare] }), AT).options[0].sections.length).toBe(1);
    // The PDF draws it.
    expect(quotePdf(c).length).toBeGreaterThan(0);
  });

  it("on a stairs option: Other goes as stair lines, quantity and no rate; Private is never shown at all (2026-11-06)", () => {
    const stair = line({ section: "Stairs", lineType: "Other", sourceKind: "stair", description: "Keep Existing Steps (Sand + Stain)", qty: 13, uom: "steps", unitPriceSnap: 100 });
    const haul = priv({ description: "Haul away old carpet", qty: 2, uom: "trips", unitPrice: 50, costOverride: 20 });
    const other = line({ section: "Other", lineType: "Other", sourceKind: "manual", description: "Move the piano", qty: 1, uom: "flat", unitPrice: 80, unitPriceSnap: null });
    const c = customerCopy(quote({ discountRate: 0, options: [option("Stairs", [stair, haul, other, lines[1]], 0, true, { scope: "Stairs" })] }), AT);
    const o = c.options[0];
    expect(o.sections.map((s) => s.name)).toEqual(["Stairs"]);
    const st = o.sections[0];
    expect(st.total).toBeNull();
    expect(st.lines.map((l) => (l.kind === "item" ? [l.description, l.qty, l.unitPrice, l.amount] : null))).toEqual([
      ["Keep Existing Steps (Sand + Stain)", 13, null, null],
      ["Move the piano", 1, null, null],
    ]);
    expect(serializeCopy(c)).not.toContain("Additional work");
    expect(serializeCopy(c)).not.toContain("Haul away");
    expect(serializeCopy(c)).not.toContain("Rep referral");
    // The price is still the whole option's: 1,300 + 100 + 80 + 500.
    expect(o.totals.subtotal).toBe(1980);
    // A flooring option still rolls Private up, unchanged.
    expect(customerCopy(quote({ discountRate: 0, options: [option("A", lines, 0, true)] }), AT).options[0].sections.find((s) => s.name === "Other")!.lines).toEqual([
      expect.objectContaining({ description: "Additional work", amount: 500 }),
    ]);
  });

  it("defaults the row's name, and never lets a private line's own words or cost reach the customer", () => {
    const c = customerCopy(quote({ options: [option("A", lines, 0, true)] }), AT);
    const text = serializeCopy(c);
    expect(text).toContain("Additional work");
    for (const leak of ["Rep referral fee", "Contingency", "300", "150", "Private"]) expect(text).not.toContain(leak);
    expect(new TextDecoder("latin1").decode(quotePdf(c))).not.toContain("Rep referral");
  });

  it("shows nothing at all when the private lines carry cost only, and counts an excluded one for nothing", () => {
    const costOnly = customerCopy(quote({ options: [option("A", [line({}), priv({ description: "Contingency", qty: 1, uom: "flat", unitPrice: 0, costOverride: 150 })], 0, true)] }), AT);
    expect(costOnly.options[0].sections.map((s) => s.name)).toEqual(["Install"]);
    const excluded = customerCopy(quote({ options: [option("A", [line({}), priv({ description: "Maybe", qty: 1, uom: "flat", unitPrice: 500, include: false })], 0, true)] }), AT);
    expect(excluded.options[0].sections.map((s) => s.name)).toEqual(["Install"]);
  });
});

describe("the discount on every page and PDF (Albert, 2026-11-03)", () => {
  const money = (n: number) => `$${n.toFixed(2)}`;
  it("shows the price before the discount and the discount on an itemised quote and a lump sum alike", () => {
    const itemised = customerCopy(quote({ itemised: true, discountReason: "Fall promotion" }), AT);
    const lump = customerCopy(quote({ itemised: false, discountReason: "Fall promotion" }), AT);
    const t = lump.options[0].totals;
    expect(t.discount).toBeLessThan(0);
    expect(discountRows(lump, lump.options[0], money)).toEqual([
      { label: "Price before discount", value: money(t.preDiscount), disc: false },
      { label: "Discount (10%) · Fall promotion", value: money(t.discount), disc: true },
    ]);
    expect(discountRows(itemised, itemised.options[0], money).map((d) => d.label)).toEqual(["Subtotal before discount", "Discount (10%) · Fall promotion"]);
  });

  it("gives a range the rate and the reason only, never an exact figure", () => {
    const c = customerCopy(quote({ basis: "Preliminary", discountReason: "Fall promotion" }), AT);
    expect(c.options[0].range).toBeDefined();
    expect(discountRows(c, c.options[0], money)).toEqual([{ label: "Discount (10%) · Fall promotion", value: "Included in the range", disc: true }]);
  });

  it("shows each discount item as its own row, never as a line, and the price before them all (2026-11-04)", () => {
    const work = line({ qty: 100, unitPriceSnap: 10 });
    const senior = line({ section: "Discounts", lineType: "Other", sourceKind: "manual", description: "Senior discount", qty: 1, uom: "flat", unitPrice: -100, unitPriceSnap: null, unitCostSnap: null });
    const c = customerCopy(quote({ itemised: true, discountRate: 0.1, discountReason: null, options: [option("A", [work, senior], 0.1, true)] }), AT);
    const o = c.options[0];
    expect(o.sections.map((x) => x.name)).toEqual(["Install"]);
    expect(o.discounts).toEqual([{ label: "Senior discount", amount: -100 }]);
    expect(discountRows(c, o, money)).toEqual([
      { label: "Subtotal before discount", value: money(1000), disc: false },
      { label: "Senior discount", value: money(-100), disc: true },
      { label: "Discount (10%)", value: money(-90), disc: true },
    ]);
    expect(o.totals.subtotal).toBe(810);
    // No discount rate: the items alone.
    const only = customerCopy(quote({ itemised: false, discountRate: 0, options: [option("A", [work, senior], 0, true)] }), AT);
    expect(discountRows(only, only.options[0], money).map((d) => d.label)).toEqual(["Price before discount", "Senior discount"]);
    // A range names them, never their amount.
    const pre = customerCopy(quote({ basis: "Preliminary", discountRate: 0, options: [option("A", [work, senior], 0, true)] }), AT);
    expect(discountRows(pre, pre.options[0], money)).toEqual([{ label: "Senior discount", value: "Included in the range", disc: true }]);
  });

  it("shows an option's accepted price discount on that option only, with its own reason (2026-11-04)", () => {
    const work = line({ qty: 100, unitPriceSnap: 10 });
    const senior = line({ section: "Discounts", lineType: "Other", sourceKind: "manual", description: "Senior discount", qty: 1, uom: "flat", unitPrice: -100, unitPriceSnap: null, unitCostSnap: null });
    const accepted = line({ section: "Discounts", lineType: "Other", sourceKind: "manual", description: "Accepted price discount", clientNote: "Fall promotion", qty: 1, uom: "flat", unitPrice: -90, unitPriceSnap: null, unitCostSnap: null });
    const c = customerCopy(quote({ itemised: true, discountRate: 0, discountReason: null, options: [option("A", [work, senior, accepted], 0, true), option("B", [work], 0)] }), AT);
    expect(discountRows(c, c.options[0], money)).toEqual([
      { label: "Subtotal before discount", value: money(1000), disc: false },
      { label: "Senior discount", value: money(-100), disc: true },
      { label: "Discount · Fall promotion", value: money(-90), disc: true },
    ]);
    expect(c.options[0].totals.subtotal).toBe(810);
    expect(discountRows(c, c.options[1], money)).toEqual([]);
  });

  it("shows nothing when there is no discount", () => {
    const c = customerCopy(quote({ discountRate: 0, itemised: false, options: [option("A", [line({})], 0)] }), AT);
    expect(discountRows(c, c.options[0], money)).toEqual([]);
  });

  it("wraps a long reason in the PDF instead of running it into the amount", () => {
    const reason = "Returning customer, referred by a neighbour, and booked during the fall promotion window";
    const pdf = new TextDecoder("latin1").decode(quotePdf(customerCopy(quote({ itemised: false, discountReason: reason }), AT)));
    expect(pdf).not.toContain(reason);
    expect(pdf).toContain("window");
  });
});

describe("discount reason (2026-10-22)", () => {
  it("prints beside the Discount row on the page and the PDF when one was given, and is absent otherwise", () => {
    const withReason = customerCopy(quote({ discountReason: "  Fall promotion " }), AT);
    expect(withReason.discountReason).toBe("Fall promotion");
    expect(discountLabel(withReason)).toBe("Discount (10%) · Fall promotion");
    expect(new TextDecoder("latin1").decode(quotePdf(withReason))).toContain("Fall promotion");
    const without = customerCopy(quote(), AT);
    expect("discountReason" in without).toBe(false);
    expect(discountLabel(without)).toBe("Discount (10%)");
    expect(parseCopy(serializeCopy(withReason))).toEqual(withReason);
  });
});

describe("lump sum (2026-10-22)", () => {
  it("keeps what the work includes, no rate but a material's and no amount (Albert, 2026-11-07: lump sum = material rates only)", () => {
    const c = customerCopy(quote({ itemised: false }), AT);
    expect(c.pricing).toBe("lump");
    const o = c.options[0];
    const items = o.sections.flatMap((s) => s.lines).filter((l): l is Extract<typeof l, { kind: "item" }> => l.kind === "item");
    // A measured lump sum shows no rate outside Materials ("Measured lumpsum should ONLY show material section rates.
    // NEVER other sections"), and no amount.
    for (const l of items.filter((x) => !x.optional)) expect([l.unitPrice, l.amount, l.minimum]).toEqual([null, null, false]);
    expect(items.some((x) => x.optional)).toBe(false);
    // Quantities always show, every section (Albert, 2026-11-04), replacing the scope-sections-only rule of 2026-10-22.
    const qtyBySection = o.sections.map((s) => [s.name, s.lines.filter((l) => l.kind === "item" && !l.optional).map((l) => (l.kind === "item" ? [l.qty, l.uom] : null))]);
    expect(qtyBySection).toEqual([
      ["Install", [[220, "sqft"]]],
      ["Removal", [[200, "sqft"]]],
      ["Delivery", [[1, "flat"]]],
    ]);
    expect(o.sections.every((s) => s.total === null)).toBe(true);
    expect(o.totals).toEqual(customerCopy(quote(), AT).options[0].totals);
    const pdf = new TextDecoder("latin1").decode(quotePdf(c));
    expect(pdf).not.toContain("Unit price");
    // The discount shows on a lump sum too (Albert, 2026-11-03): the price before it, then the discount.
    expect(pdf).toContain("(Price before discount)");
    expect(pdf).toMatch(/Discount \\?\(10%\\?\)/);
    expect(pdf).toContain("(Price before HST)"); // leads before HST, like the email (2026-10-24)
    expect(pdf).toContain("(Total with HST)");
    expect(pdf).toContain("one sum for the project");
    expect(parseCopy(serializeCopy(c))).toEqual(c);
    expect(customerCopy(quote(), AT).pricing).toBe("itemised");
  });

  it("always shows a material's rate, on a lump sum and a preliminary too, never its amount (Albert, 2026-11-04)", () => {
    const mat = line({ section: "Materials", lineType: "Material", sourceKind: "product", description: "Oak plank", qty: 200, uom: "sqft", unitPriceSnap: 4.5 });
    for (const q of [quote({ itemised: false, options: [option("A", [line({}), mat], 0, true)] }), quote({ itemised: true, basis: "Preliminary", options: [option("A", [line({}), mat], 0, true)] })]) {
      const c = customerCopy(q, AT);
      const materials = c.options[0].sections.find((s) => s.name === "Materials");
      expect(materials?.lines[0]).toMatchObject({ kind: "item", qty: 200, unitPrice: 4.5, amount: null });
      // Labour on the same lump sum shows no rate and no amount, measured or preliminary (2026-11-07).
      expect(c.options[0].sections.find((s) => s.name === "Install")?.lines[0]).toMatchObject({ unitPrice: null, amount: null });
    }
  });

  it("shows no row for the Private section: its amount is already inside the one price", () => {
    const priv = line({ section: "Private", lineType: "Other", sourceKind: "manual", description: "Rep fee", qty: 1, uom: "flat", unitPrice: 500, unitPriceSnap: null, unitCostSnap: null });
    const lump = customerCopy(quote({ itemised: false, options: [option("A", [line({}), priv], 0, true)] }), AT);
    expect(lump.options[0].sections.map((s) => s.name)).toEqual(["Install"]);
    expect(serializeCopy(lump)).not.toContain("Additional work");
    expect(lump.options[0].totals.preDiscount).toBe(700); // 200 + the 500 private line, inside the price
    const itemised = customerCopy(quote({ itemised: true, options: [option("A", [line({}), priv], 0, true)] }), AT);
    expect(itemised.options[0].sections.map((s) => s.name)).toEqual(["Install", "Other"]);
    // Nothing said = the default = lump sum.
    expect(customerCopy({ ...quote(), itemised: undefined }, AT).pricing).toBe("lump");
  });

  it("keeps stairs one price on a breakdown: only the flooring is itemised (Albert, 2026-10-28)", () => {
    const step = line({ section: "Stairs", lineType: "Stairs", sourceKind: "stair", description: "Step", qty: 12, uom: "piece", unitPriceSnap: 100 });
    const c = customerCopy(quote({ itemised: true, options: [option("A", [line({}), step], 0, true)] }), AT);
    const [install, stairs] = c.options[0].sections;
    expect(install.total).not.toBeNull();
    expect(install.lines[0]).toMatchObject({ kind: "item", amount: expect.any(Number) });
    expect(stairs).toMatchObject({ name: "Stairs", total: null });
    // Never a price, always the quantity (Albert, 2026-11-04), on a breakdown, a lump sum and a preliminary alike.
    expect(stairs.lines[0]).toMatchObject({ kind: "item", description: "Step", qty: 12, uom: "piece", unitPrice: null, amount: null });
    for (const q of [quote({ itemised: false, options: [option("A", [line({}), step], 0, true)] }), quote({ basis: "Preliminary", options: [option("A", [line({}), step], 0, true)] })]) {
      const st = customerCopy(q, AT).options[0].sections.find((x) => x.name === "Stairs")!;
      expect(st.total).toBeNull();
      expect(st.lines[0]).toMatchObject({ qty: 12, uom: "piece", unitPrice: null, amount: null });
    }
    const pdf = new TextDecoder("latin1").decode(quotePdf(c));
    expect(pdf).toContain("(12 piece)");
  });

  it("shows step pieces that share a Customer Wording as one line, quantities and add-on amounts added (Albert, 2026-11-02)", () => {
    const st = (p: Partial<QuoteLine>) => line({ section: "Stairs", lineType: "Stairs", sourceKind: "stair", uom: "piece", area: "Main stairs", ...p });
    const lines = [
      st({ id: "a", description: "Step (2 Side Close)", customerWording: "Solid red oak tread caps", qty: 9, unitPriceSnap: 160 }),
      st({ id: "b", description: "Step (Left Side Open)", customerWording: "Solid red oak tread caps", qty: 2, unitPriceSnap: 205 }),
      st({ id: "c", description: "Pie Shape Step (Left)", customerWording: " solid red oak TREAD caps ", qty: 2, unitPriceSnap: 205 }),
      st({ id: "d", description: "Riser", qty: 13, unitPriceSnap: 12 }),
      // Another staircase stays its own line; so does an add-on.
      st({ id: "e", description: "Step (2 Side Close)", customerWording: "Solid red oak tread caps", qty: 5, unitPriceSnap: 160, area: "Basement" }),
      st({ id: "f", description: "Step (2 Side Open)", customerWording: "Solid red oak tread caps", qty: 1, unitPriceSnap: 250, include: false }),
      st({ id: "g", description: "Step (Right Side Open)", customerWording: "Solid red oak tread caps", qty: 1, unitPriceSnap: 205, include: false }),
    ];
    const stairs = customerCopy(quote({ options: [option("A", lines, 0, true)] }), AT).options[0].sections.find((x) => x.name === "Stairs")!;
    expect(stairs.lines.map((l) => (l.kind === "item" ? [l.description, l.note, l.n, l.qty, l.amount, l.optional] : null))).toEqual([
      ["Solid red oak tread caps", "Main stairs", 1, 13, null, false],
      ["Riser", "Main stairs", 2, 13, null, false],
      ["Solid red oak tread caps", "Basement", 3, 5, null, false],
    ]);
    // A shared wording in another unit stays its own line: steps and feet are never added together.
    const nosing = st({ id: "h", description: "Nosing", customerWording: "Solid red oak tread caps", uom: "ft", qty: 6, unitPriceSnap: 30 });
    const apart = customerCopy(quote({ options: [option("A", [...lines.slice(0, 2), nosing], 0, true)] }), AT).options[0].sections.find((x) => x.name === "Stairs")!;
    expect(apart.lines.map((l) => (l.kind === "item" ? [l.qty, l.uom] : null))).toEqual([
      [11, "piece"],
      [6, "ft"],
    ]);
    expect(stairs.lines).toHaveLength(3);
    // Flooring is never merged, wording or not.
    const floor = customerCopy(quote({ options: [option("A", [line({ id: "x", customerWording: "Same" }), line({ id: "y", customerWording: "Same" })], 0, true)] }), AT);
    expect(floor.options[0].sections[0].lines).toHaveLength(2);
  });
});

describe("a preliminary goes as a range (Albert, 2026-10-27)", () => {
  const to = { contactId: "contactAbc123", firstName: "Pat", link: "https://view.example.com/c/x", pdfUrl: "https://view.example.com/c/x/q.pdf" };
  const prelim = () => quote({ basis: "Preliminary" });
  const pdfText = (c: ReturnType<typeof customerCopy>) => new TextDecoder("latin1").decode(quotePdf(c));

  it("runs from 3% under the price to 10% over it, the top at most $3,000 over, rounded outward", () => {
    // $10 steps under $1,000, $50 under $10,000, $100 above.
    expect(priceRange(684)).toEqual({ low: 660, high: 760 });
    expect(priceRange(2000)).toEqual({ low: 1900, high: 2200 });
    expect(priceRange(4930)).toEqual({ low: 4750, high: 5450 });
    expect(priceRange(6000)).toEqual({ low: 5800, high: 6600 });
    expect(priceRange(12345)).toEqual({ low: 11900, high: 13600 });
    expect(priceRange(15000)).toEqual({ low: 14500, high: 16500 });
    // The cap starts at $30,000, where 10% is $3,000.
    expect(priceRange(30000)).toEqual({ low: 29100, high: 33000 });
    expect(priceRange(60000)).toEqual({ low: 58200, high: 63000 });
    // A round price stays round: 1,000 × 1.1 is 1,100, not a float a hair over it rounded up a step.
    expect(priceRange(1000)).toEqual({ low: 950, high: 1100 });
    expect(priceRange(0)).toEqual({ low: 0, high: 0 });
    for (const n of [99.99, 684, 999, 1234.56, 9999, 25000, 31000, 250000]) {
      const r = priceRange(n);
      expect(r.low).toBeLessThan(n);
      expect(r.low).toBeLessThanOrEqual(Math.round(n * 97) / 100);
      expect(r.high).toBeGreaterThanOrEqual(Math.round((n + Math.min(n * 0.1, 3000)) * 100) / 100);
    }
    expect(rangeText(4400, 5450)).toBe("$4,400 – $5,450");
    expect(rangeText(610, 760, " to ")).toBe("$610 to $760");
  });

  it("puts the HST on the range itself, so the two ranges agree even where the cap applies", () => {
    // $60,000 + 13%: the range with HST is $58,200 × 1.13 to $63,000 × 1.13, rounded outward.
    expect(copyRange({ subtotal: 60000, total: 67800 })).toEqual({ low: 58200, high: 63000, lowWithHst: 65700, highWithHst: 71200 });
    // No HST at all: the same range twice.
    expect(copyRange({ subtotal: 6000, total: 6000 })).toEqual({ low: 5800, high: 6600, lowWithHst: 5800, highWithHst: 6600 });
  });

  it("freezes the range on a preliminary's copy, before HST and with it, and keeps the exact totals underneath", () => {
    const c = customerCopy(prelim(), AT);
    // $684 before HST, $772.92 with it (the fixture's numbers).
    expect(c.options[0].range).toEqual({ low: 660, high: 760, lowWithHst: 740, highWithHst: 860 });
    expect(c.options[0].totals.subtotal).toBe(684);
    expect(isRange(c)).toBe(true);
    expect(parseCopy(serializeCopy(c))?.options[0].range).toEqual(c.options[0].range);
    // A measured quote is never a range.
    const m = customerCopy(quote(), AT);
    expect(m.options[0].range).toBeUndefined();
    expect(isRange(m)).toBe(false);
  });

  it("emails neither the range nor an exact figure: the range is on the page (no amounts since 2026-12-15)", () => {
    const m = emailMessage(customerCopy(prelim(), AT), to);
    if (m.type !== "Email") throw new Error();
    expect(m.html).not.toMatch(/\$\d|Estimated range|With HST|Rough total/);
    expect(m.html).toContain("Your price range, ready to view"); // the preheader
    expect(m.html).toContain("Your price range is on your quote page");
    // What the range means, in Albert's words; it never promises the price may come down.
    expect(m.html).toContain("decides where in it you land.");
    expect(m.html).not.toContain("bring it down");
  });

  it("lists several options by name, with no ranges and no \"from as low as\" (2026-12-15)", () => {
    const lines = quote().options[0].lines;
    const three = customerCopy(quote({ basis: "Preliminary", options: [option("A", lines), option("B", lines), option("C", lines)] }), AT);
    const m = emailMessage(three, to);
    if (m.type !== "Email") throw new Error();
    expect(m.html).not.toMatch(/\$\d|from as low as/);
    expect(m.html).toContain("Each option&rsquo;s price range, what it includes");
    expect(m.html).toContain("3 options, side by side, ready to view");
    expect(m.html).toContain("There are 3 options for you to take a look at, based on what you&rsquo;ve described.");
  });

  it("texts several options as how many, with no price (2026-10-31, no price since 2026-12-15)", () => {
    const lines = quote().options[0].lines;
    const pricier = lines.map((l) => ({ ...l, unitPrice: l.unitPrice === null ? null : l.unitPrice * 2, unitPriceSnap: l.unitPriceSnap === null ? null : l.unitPriceSnap * 2 }));
    const t = smsMessage(customerCopy(quote({ basis: "Preliminary", options: [option("Oak", pricier), option("Vinyl", lines)] }), AT), to);
    if (t.type !== "SMS") throw new Error();
    expect(t.message).toContain("Thanks for telling us about your project. Your 2 options are ready.");
    expect(t.message).not.toContain("$");
    expect(t.message).toContain("Each option shows its price range. Any questions, just reply.");
    expect(t.message).toMatch(/^[\x20-\x7e\n]*$/);
  });

  it("texts a preliminary in GSM-7 with no range in it (2026-12-15)", () => {
    const t = smsMessage(customerCopy(prelim(), AT), to);
    if (t.type !== "SMS") throw new Error();
    expect(t.message).toContain("Your flooring estimate is ready.");
    expect(t.message).not.toContain("$");
    expect(/^[\x20-\x7e\n]*$/.test(t.message)).toBe(true);
    // Still two segments (2026-10-24) with a full-length link and a longer name than the fixture's.
    const long = smsMessage(customerCopy(prelim(), AT), { ...to, firstName: "Jordan", link: `https://quote.titanfloors.example/c/${"A".repeat(32)}` }, { email: "albert@example.com", firstName: "Albert" });
    expect(long.type === "SMS" && long.message.length).toBeLessThanOrEqual(306);
  });

  it("draws the range in the PDF, with the payment schedule in shares and the discount as a rate", () => {
    // The fixtures carry a 10% discount: a measured PDF shows it in dollars, a preliminary's as its rate only (2026-11-03).
    const pdf = pdfText(customerCopy(prelim(), AT));
    expect(pdf).toContain("Estimated range before HST");
    expect(pdf).toContain("On the final price");
    expect(pdf).toContain("PAYMENT SCHEDULE, ON THE FINAL PRICE");
    expect(pdf).toContain("The balance");
    expect(pdf).toContain("can be expected to fall"); // the note wraps, so only its opening is on one line
    expect(pdf).not.toContain("before discount");
    expect(pdf).toContain("Included in the range");
    expect(pdf).not.toContain("772.92");
    expect(pdfText(customerCopy(quote(), AT))).toContain("Subtotal before discount");
  });

  it("names stair things on a stairs-only preliminary", () => {
    const stairs = option("Stairs", [line({ section: "Stairs", lineType: "Stairs", sourceKind: "manual", sourceId: null, hasSource: false, description: "Main stairs – Sand & stain", uom: "flat", qty: 1, unitPrice: 2000, unitPriceSnap: null, unitCostSnap: null, contractor: null })]);
    const c = customerCopy(quote({ basis: "Preliminary", options: [stairs] }), AT);
    expect(rangeWhy(c)).toContain("the exact step count and the condition of the stairs");
    expect(rangeWhy(customerCopy(prelim(), AT))).toContain("the exact square footage and the condition of the subfloor");
  });

  it("is always a lump sum, even when the breakdown is asked for (2026-10-27)", () => {
    // The fixture asks for the breakdown (itemised: true); a preliminary ignores it, a measured quote keeps it.
    const c = customerCopy(prelim(), AT);
    expect(c.pricing).toBe("lump");
    const items = c.options[0].sections.flatMap((s) => s.lines).filter((l) => l.kind === "item" && !l.optional);
    expect(items.length).toBeGreaterThan(0);
    for (const l of items) expect(l).toMatchObject({ unitPrice: null, amount: null });
    expect(c.options[0].sections.every((s) => s.total === null)).toBe(true);
    expect(customerCopy(quote(), AT).pricing).toBe("itemised");
  });

  it("goes as the exact price when the sender picks it, and as the range when nothing is said (2026-10-27)", () => {
    const exact = customerCopy(prelim(), { ...AT, range: false });
    expect(exact.options[0].range).toBeUndefined();
    expect(isRange(exact)).toBe(false);
    expect(exact.pricing).toBe("lump"); // still a lump sum
    const m = emailMessage(exact, to);
    expect(m.type === "Email" && m.html).not.toMatch(/\$\d|Rough total/);
    expect(m.type === "Email" && m.html).toContain("Your rough price is on your quote page, based on what you&rsquo;ve described.");
    const t = smsMessage(exact, to);
    expect(t.type === "SMS" && t.message).toContain("Your flooring estimate is ready.\n\nSee your estimate here:");
    expect(t.type === "SMS" && t.message).not.toContain("$");
    expect(prelimNote(exact)).not.toContain("range");
    // The default, and an explicit true, are the range.
    expect(customerCopy(prelim(), AT).options[0].range).toBeDefined();
    expect(customerCopy(prelim(), { ...AT, range: true }).options[0].range).toBeDefined();
    // A measured quote never has one, whatever is passed.
    expect(customerCopy(quote(), { ...AT, range: true }).options[0].range).toBeUndefined();
  });

  it("leaves a preliminary frozen before the range as it was sent: one rough number", () => {
    const c = customerCopy(prelim(), AT);
    const old = { ...c, options: c.options.map((o) => ({ ...o, range: undefined })) };
    expect(isRange(old)).toBe(false);
    expect(prelimNote(old)).toBe("This is a preliminary estimate, based on what we know so far. We confirm the final price once we have measured the space.");
    const m = emailMessage(old, to);
    expect(m.type === "Email" && m.html).not.toMatch(/\$\d/);
    const t = smsMessage(old, to);
    expect(t.type === "SMS" && t.message).not.toContain("$");
    expect(pdfText(old)).not.toContain("Estimated range");
  });
});

describe("a preliminary has no good-until date (2026-10-22)", () => {
  const prelim = quote({ basis: "Preliminary" });
  const NO_DATE = { ...AT, validUntil: null };

  it("sends without a date and ignores one; a measured quote still needs one", () => {
    const ctx = { today: "2026-10-15", fingerprint: fingerprint(fromQuote(prelim)) };
    expect(sendProblems(prelim, { base: ctx.fingerprint, validUntil: null, channels: { email: true, sms: false } }, ctx)).toEqual([]);
    expect(sendProblems(prelim, { base: ctx.fingerprint, validUntil: "2020-01-01", channels: { email: true, sms: false } }, ctx)).toEqual([]);
    const measured = quote();
    const mctx = { today: "2026-10-15", fingerprint: fingerprint(fromQuote(measured)) };
    expect(sendProblems(measured, { base: mctx.fingerprint, validUntil: null, channels: { email: true, sms: false } }, mctx)).toEqual(["Choose the date the quote is good until."]);
  });

  it("carries no date in the copy, the PDF, the email or the text, and its link never expires", () => {
    const c = customerCopy(prelim, AT);
    expect(c.validUntil).toBeNull();
    expect(customerCopy(prelim, NO_DATE).validUntil).toBeNull();
    expect(new TextDecoder("latin1").decode(quotePdf(c))).not.toContain("Valid until");
    const mail = emailMessage(c, { contactId: "c1", firstName: "Jane", link: "https://example.test/c/x" });
    expect(mail.type === "Email" && mail.html).not.toContain("good until");
    expect(mail.type === "Email" && mail.html).toContain("Preliminary estimate");
    expect(mail.type === "Email" && mail.html).toContain("The link doesn&rsquo;t expire.");
    const text = smsMessage(c, { contactId: "c1", firstName: "Jane", link: "https://example.test/c/x" });
    expect(text.type === "SMS" && text.message).not.toContain("good until");
    expect(text.type === "SMS" && text.message).toContain("estimate");
    expect(copyState("Sent", null, "2030-01-01")).toBe("open");
    // A measured quote keeps its date.
    expect(customerCopy(quote(), AT).validUntil).toBe("2026-11-14");
  });
});

describe("choosing which options go to the customer (2026-10-24)", () => {
  // Option ids in the fixtures are names; real ones are record ids, which is what parseOptionIds accepts.
  const A = "recOptionAAAAAAAA", B = "recOptionBBBBBBBB", C = "recOptionCCCCCCCC";
  const to = { contactId: "contactAbc123", firstName: "Pat", link: "https://view.example.com/c/x", pdfUrl: "https://view.example.com/c/x/q.pdf" };
  const lines = quote().options[0].lines;
  const three = () => {
    const opts = [option("Vinyl plank", lines), option("Oak", lines, 0.1, true, { recommended: true }), option("Draft idea", [line({ lineType: "Note", description: "tbc" })])];
    opts[0].id = A; opts[1].id = B; opts[2].id = C;
    return quote({ options: opts });
  };

  it("reads a list of record ids, and anything else as all", () => {
    expect(parseOptionIds([A, "nope", A, C])).toEqual([A, C]);
    expect(parseOptionIds(`${A},${B}`)).toEqual([A, B]);
    expect(parseOptionIds(undefined)).toBeNull();
    expect(parseOptionIds("")).toEqual([]);
  });

  it("keeps the chosen options in the editor's order, and says which went", () => {
    const q = three();
    expect(chooseOptions(q, [C, A]).options.map((o) => o.id)).toEqual([A, C]);
    expect(chooseOptions(q, null).options).toHaveLength(3);
    expect(chosenWords(q, [A, B])).toBe("options 1 and 2");
    expect(chosenWords(q, [B])).toBe("option 2 only");
    expect(chosenWords(q, [A, B, C])).toBeNull();
    expect(chosenWords(q, null)).toBeNull();
  });

  it("checks only what goes: an unticked half-built option no longer blocks the send", () => {
    const q = three();
    const ctx = { today: "2026-10-15", fingerprint: fingerprint(fromQuote(q)) };
    const input: SendInput = { base: ctx.fingerprint, validUntil: "2026-11-14", channels: { email: true, sms: false } };
    expect(sendProblems(q, input, ctx)).toEqual(["Draft idea has nothing priced in it."]);
    expect(sendProblems(q, { ...input, optionIds: [A, B] }, ctx)).toEqual([]);
    expect(sendProblems(q, { ...input, optionIds: [] }, ctx)).toEqual(["Choose at least one option to send."]);
    expect(sendProblems(q, { ...input, optionIds: [A, "recGoneGoneGoneGo"] }, ctx)).toContain("An option you chose is no longer on this version. Reload the page.");
    // The Send card applies the per-option checks itself, to whatever is ticked.
    expect(sendProblems(q, input, { ...ctx, skipOptions: true })).toEqual([]);
    expect(optionProblem(q, q.options[2])).toBe("Draft idea has nothing priced in it.");
    expect(optionProblem(q, q.options[0])).toBeNull();
  });

  it("stops a send while a glue-down line has no glue picked (never a default, 2026-11-06)", () => {
    const q = three();
    const o = q.options[0];
    const first = o.lines[0];
    const noGlue = { ...o, lines: [{ ...first, sourceKind: "rate" as const, materialGroup: "Glue - Full Spread", materialId: null, description: "Install | FULL GLUE" }, ...o.lines.slice(1)] };
    expect(optionProblem(q, noGlue)).toBe(`${o.name}: pick the glue on "Install | FULL GLUE" in the editor.`);
    const picked = { ...noGlue, lines: [{ ...noGlue.lines[0], materialId: "recGlueA000000000" }, ...noGlue.lines.slice(1)] };
    expect(optionProblem(q, picked)).toBeNull();
  });

  it("stops a measured flooring option with install and no flooring material until OK'd (2026-12-16)", () => {
    const q = three();
    const o = q.options[0];
    const inst = { ...o.lines[0], section: "Install", labourType: "Install", spec: "T&G", uom: "sqft", qty: 500, include: true };
    const bare = option(o.name, [inst], 0.1, true, { scope: "Flooring", sqftOk: null });
    const measured = { ...q, basis: "Measured", options: [bare] };
    expect(optionProblem(measured, bare)).toBe(`${o.name}: No flooring material on 500 sf of install. Add the flooring, or press OK in the editor if the customer supplies it.`);
    expect(optionProblem(measured, { ...bare, sqftOk: "500/0" })).toBeNull();
    expect(optionProblem({ ...measured, basis: "Preliminary" }, bare)).toBeNull();
    expect(optionProblem({ ...measured, changeNo: 1 }, bare)).toBeNull();
  });

  it("draws everything the customer gets from the chosen options only", () => {
    const c = customerCopy(chooseOptions(three(), [B]), AT);
    expect(c.options.map((o) => o.name)).toEqual(["Oak"]);
    const m = emailMessage(c, to);
    expect(m.type === "Email" && m.html).not.toMatch(/Vinyl plank|Draft idea/);
    const t = smsMessage(c, to);
    expect(t.type === "SMS" && t.message).toContain("Your flooring quote is ready");
  });

  it("lists two or more options compactly in the email: names only, the prices and detail on the page (two since 2026-10-31; no prices since 2026-12-15)", () => {
    const q = three();
    q.options[2] = { ...option("Engineered hardwood", lines), id: C };
    const m = emailMessage(customerCopy(q, AT), to);
    if (m.type !== "Email") throw new Error();
    expect(m.html).toContain("Your 3 options");
    expect(m.html).toContain("Option 3</span><br>Engineered hardwood");
    expect(m.html).toContain(">Recommended</span>");
    expect(m.html).toContain("Each option&rsquo;s price, what it includes, the materials and the payment schedule are on your quote page.");
    expect(m.html).not.toMatch(/\$\d/);
    expect(m.html).not.toContain("What&rsquo;s included");
    expect(m.html).not.toContain(">With HST</td>");
    // Two options are listed the same way (2026-10-31), no longer a full card each.
    const two = emailMessage(customerCopy(chooseOptions(q, [A, B]), AT), to);
    expect(two.type === "Email" && two.html).toContain("Your 2 options");
    expect(two.type === "Email" && two.html).not.toContain(">With HST</td>");
  });
});

describe("the PDF is offered on the quote page only when ticked (Albert, 2026-10-27)", () => {
  it("freezes the choice on the copy: off by default, on when ticked, and a copy from before keeps its PDF", () => {
    const off = customerCopy(quote(), AT);
    const on = customerCopy(quote(), { ...AT, pdf: true });
    expect(offersPdf(off)).toBe(false);
    expect(offersPdf(on)).toBe(true);
    expect(parseCopy(serializeCopy(off))?.pdf).toBe(false);
    const before = JSON.parse(serializeCopy(on));
    delete before.pdf;
    expect(offersPdf(parseCopy(JSON.stringify(before))!)).toBe(true);
  });
});

describe("send again (2026-10-30)", () => {
  const copy = customerCopy(quote(), AT);
  const to = { contactId: "c1", firstName: "Sam", link: "https://q.example/c/" + "a".repeat(32), pdfUrl: null as string | null };
  const sender = { email: "pat@example.com", firstName: "Pat" };
  const today = "2026-10-30";
  const both = { channels: { email: true, sms: true }, pdf: true };
  const contact = { email: "sam@example.com", phone: "+15555550100" };

  it("reads what the browser sends, and nothing else", () => {
    expect(parseResend({ channels: { email: true }, pdf: true })).toEqual({ channels: { email: true, sms: false }, pdf: true });
    expect(parseResend({ channels: { sms: "yes" } })).toEqual({ channels: { email: false, sms: false }, pdf: false });
    expect(parseResend(null)).toBeNull();
  });

  it("only a version still out with the customer goes again, by a channel the contact has", () => {
    expect(resendProblems({ status: "Sent", validUntil: "2026-11-30" }, both, contact, today)).toEqual([]);
    expect(resendProblems({ status: "Sent", validUntil: null }, both, contact, today)).toEqual([]);
    expect(resendProblems({ status: "Draft", validUntil: null }, both, contact, today)[0]).toMatch(/Sent|out with/);
    // Accepted and won quotes go again too (2026-10-30), whatever their good-until date.
    expect(resendProblems({ status: "Accepted", validUntil: "2026-10-01" }, both, contact, today)).toEqual([]);
    expect(resendProblems({ status: "Won", validUntil: null }, both, contact, today)).toEqual([]);
    expect(resendProblems({ status: "Lost", validUntil: null }, both, contact, today)).toHaveLength(1);
    expect(resendProblems({ status: "Superseded", validUntil: null }, both, contact, today)).toHaveLength(1);
    expect(resendProblems({ status: "Sent", validUntil: "2026-10-29" }, both, contact, today)[0]).toMatch(/good-until/);
    expect(resendProblems({ status: "Sent", validUntil: null }, { channels: { email: false, sms: false }, pdf: false }, contact, today)[0]).toMatch(/Choose/);
    expect(resendProblems({ status: "Sent", validUntil: null }, both, { email: null, phone: null }, today)).toHaveLength(2);
  });

  it("with the PDF: its link and the quote's, never an attachment", () => {
    const pdfUrl = `${to.link}/${pdfName(copy)}`;
    const e = resendEmailMessage(copy, { ...to, pdfUrl }, sender);
    expect(e.type).toBe("Email");
    if (e.type !== "Email") return;
    expect(e.subject).toMatch(/as a PDF/);
    expect(e.html).toContain(pdfUrl);
    expect(e.html).toContain(to.link);
    expect(e.attachments).toBeUndefined();
    const t = resendSmsMessage(copy, { ...to, pdfUrl }, sender);
    expect(t.type === "SMS" && t.message).toContain(`PDF:\n${pdfUrl}\n`);
    expect(t.type === "SMS" && t.message).toMatch(/^Hi Sam, it's Pat from /);
  });

  it("without the PDF: the quote's link again, and no PDF anywhere", () => {
    const e = resendEmailMessage(copy, to, sender);
    expect(e.type === "Email" && e.html).not.toMatch(/\.pdf/);
    expect(e.type === "Email" && e.html).toContain("here&rsquo;s your quote again.");
    const t = resendSmsMessage(copy, to, sender);
    expect(t.type === "SMS" && t.message).toMatch(/Here's your quote .* again:\n/);
    expect(t.type === "SMS" && /^[\x20-\x7E\n]*$/.test(t.message)).toBe(true);
  });

  // 2026-10-31: accepted and changed quotes say what they are, in one short line.
  it("an accepted quote and a change each say so", () => {
    const e = resendEmailMessage(copy, { ...to, pdfUrl: `${to.link}/x-accepted.pdf`, kind: "accepted" }, sender);
    expect(e.type === "Email" && e.subject).toMatch(/accepted quote .* as a PDF/);
    expect(e.type === "Email" && e.html).toContain("here&rsquo;s your accepted quote again, with the PDF.");
    const t = resendSmsMessage(copy, { ...to, pdfUrl: null, kind: "accepted" }, sender);
    expect(t.type === "SMS" && t.message).toMatch(/Here's your accepted quote .* again:\n/);
    const c = resendSmsMessage(copy, { ...to, pdfUrl: null, kind: "change" }, sender);
    expect(c.type === "SMS" && c.message).toMatch(/Here's your updated quote .* again:\n/);
    expect(c.type === "SMS" && /^[\x20-\x7E\n]*$/.test(c.message)).toBe(true);
  });

  it("works out what is being sent again", () => {
    expect(resendKind("Sent", {})).toBe("quote");
    expect(resendKind("Sent", { change: {} })).toBe("change");
    expect(resendKind("Accepted", {})).toBe("accepted");
    expect(resendKind("Won", { change: {} })).toBe("accepted");
  });
});

describe("HST per option (Albert, 2026-11-04: \"ONLY apply for the option it is on\")", () => {
  it("charges each option its own HST; one never set follows the version, as before", () => {
    const work = (id: string) => [line({ id, qty: 100, unitPriceSnap: 10 })];
    const q = quote({ discountRate: 0, showHst: true, options: [option("A", work("a"), 0, true), option("B", work("b"), 0, false, { showHst: false })] });
    const c = customerCopy(q, AT);
    const [a, b] = c.options;
    expect([a.totals.hst, a.totals.hstCharged]).toEqual([130, true]);
    expect([b.totals.hst, b.totals.hstCharged]).toEqual([0, false]);
    expect(c.showHst).toBe(false); // not every option charges it
    // Each option's words follow its own HST.
    expect(hstRow(c, a.totals).label).toBe("HST (13%)");
    expect(hstRow(c, b.totals)).toEqual({ label: "HST", amount: null });
    expect(leadPrice(c, a.totals).tag).toBe("+ HST");
    expect(leadPrice(c, b.totals).tag).toBe("before HST");
    // A copy frozen before (no hstCharged) still reads the copy's own switch.
    expect(hstOf({ showHst: true }, { hstCharged: undefined })).toBe(true);
    expect(parseCopy(serializeCopy(c))).toEqual(c);
  });

  it("is an invoice only when every option charges HST", () => {
    const work = (id: string) => [line({ id, qty: 100, unitPriceSnap: 10 })];
    const both = customerCopy(quote({ discountRate: 0, options: [option("A", work("a"), 0, true), option("B", work("b"), 0, true)] }), AT);
    expect(billingKind(both)).toBe("invoice");
    const mixed = customerCopy(quote({ discountRate: 0, options: [option("A", work("a"), 0, true), option("B", work("b"), 0, false, { showHst: false })] }), AT);
    expect(billingKind(mixed)).toBe("receipt");
  });
});

describe("texts go from the sender's own GHL number (Albert, 2026-11-04)", () => {
  // Invented numbers only.
  const users = [
    { email: "pat@example.com", number: "(555) 010-0001" },
    { email: "info@example.com", number: "+15550100002" },
    { email: "lee@example.com", number: null },
  ];
  it("finds the signed-in person's GHL user by email, any case, and keeps the number as E.164", () => {
    expect(textFromFor("Pat@Example.com", users)).toBe("+15550100001");
    expect(textFromFor("info@example.com", users)).toBe("+15550100002");
    // No number of their own, no GHL user, or no sign-in: GHL's main number, as before.
    expect(textFromFor("lee@example.com", users)).toBeNull();
    expect(textFromFor("nobody@example.com", users)).toBeNull();
    expect(textFromFor(null, users)).toBeNull();
    expect(e164("555-0100")).toBeNull();
  });

  it("puts the number on a text only, never on an email", () => {
    const sms = { type: "SMS" as const, contactId: "c1", message: "hi" };
    expect(fromTheirNumber(sms, "+15550100001")).toEqual({ ...sms, fromNumber: "+15550100001" });
    expect(fromTheirNumber(sms, null)).toEqual(sms);
    const email = { type: "Email" as const, contactId: "c1", subject: "s", html: "h" };
    expect(fromTheirNumber(email, "+15550100001")).toEqual(email);
  });
});

describe("a flooring material's rate always reaches the customer (2026-11-04, checked 2026-11-07)", () => {
  it("keeps the Materials rate on a breakdown, a lump sum, a preliminary range and a preliminary exact price, never its amount on a lump sum", () => {
    const mat = line({ section: "Materials", lineType: "Material", sourceKind: "product", description: "Oak plank", qty: 500, waste: 0.1, uom: "sqft", unitPriceSnap: 4.5 });
    const install = line({ description: "Click install", qty: 500, unitPriceSnap: 2 });
    const opt = option("Oak", [install, mat], 0, true);
    const rateOf = (c: CustomerCopy) => {
      const l = c.options[0].sections.find((s) => s.name === "Materials")!.lines[0];
      return l.kind === "item" ? [l.unitPrice, l.amount] : null;
    };
    expect(rateOf(customerCopy(quote({ discountRate: 0, itemised: true, options: [opt] }), AT))).toEqual([4.5, 2475]);
    expect(rateOf(customerCopy(quote({ discountRate: 0, itemised: false, options: [opt] }), AT))).toEqual([4.5, null]);
    expect(rateOf(customerCopy(quote({ discountRate: 0, basis: "Preliminary", options: [opt] }), AT))).toEqual([4.5, null]);
    expect(rateOf(customerCopy(quote({ discountRate: 0, basis: "Preliminary", options: [opt] }), { ...AT, range: false }))).toEqual([4.5, null]);
    // The install line (2026-11-07): no rate on any lump sum, measured or preliminary.
    const instOf = (c: CustomerCopy) => c.options[0].sections.find((s) => s.name === "Install")!.lines[0];
    const inst = instOf(customerCopy(quote({ discountRate: 0, itemised: false, options: [opt] }), AT));
    expect(inst.kind === "item" && [inst.unitPrice, inst.amount]).toEqual([null, null]);
    const pInst = instOf(customerCopy(quote({ discountRate: 0, basis: "Preliminary", options: [opt] }), AT));
    expect(pInst.kind === "item" && [pInst.unitPrice, pInst.amount]).toEqual([null, null]);
    // The PDF heads the column Rate and prints it.
    const pdf = Buffer.from(quotePdf(customerCopy(quote({ discountRate: 0, basis: "Preliminary", options: [opt] }), AT))).toString("latin1");
    // Only the material has a rate on a preliminary, so it sits with the quantity and there is no Rate column (2026-11-07).
    expect(pdf).not.toContain("(Rate)");
    expect(pdf).toContain("(550 sqft \\327 $4.50)");
    // A measured lump sum the same: the material's rate with its quantity, the install's quantity alone, no Rate column.
    const lumpPdf = Buffer.from(quotePdf(customerCopy(quote({ discountRate: 0, itemised: false, options: [opt] }), AT))).toString("latin1");
    expect(lumpPdf).not.toContain("(Rate)");
    expect(lumpPdf).toContain("(550 sqft \\327 $4.50)");
    expect(lumpPdf).not.toContain("\\327 $2.00");
  });
});

describe("flooring rates by basis (Albert, 2026-11-07)", () => {
  it("drops an unticked line from what the customer sees, preliminary or measured (2026-11-07)", () => {
    const unticked = line({ description: "Stair nosing upgrade", section: "Install", include: false, qty: 4, uom: "ft", unitPriceSnap: 30 });
    const opt = option("A", [line({}), unticked], 0, true);
    for (const q of [quote({ discountRate: 0, basis: "Preliminary", options: [opt] }), quote({ discountRate: 0, itemised: false, options: [opt] }), quote({ discountRate: 0, itemised: true, options: [opt] })]) {
      const c = customerCopy(q, AT);
      expect(serializeCopy(c)).not.toContain("Stair nosing upgrade");
      expect(Buffer.from(quotePdf(c)).toString("latin1")).not.toContain("Stair nosing upgrade");
    }
  });

  it("a measured breakdown shows every rate and amount, as before", () => {
    const c = customerCopy(quote({ discountRate: 0, itemised: true, options: [option("A", [line({})], 0, true)] }), AT);
    expect(c.options[0].sections[0].lines[0]).toMatchObject({ unitPrice: 2, amount: 200 });
  });
});

describe("a breakdown PDF with nothing to price (2026-11-07)", () => {
  it("draws no Unit price or Amount column for a stairs-only breakdown, and keeps both when a line is priced", () => {
    const st = line({ section: "Stairs", lineType: "Stairs", sourceKind: "stair", description: "Step", qty: 12, uom: "steps", unitPriceSnap: 160 });
    const stairsOnly = Buffer.from(quotePdf(customerCopy(quote({ discountRate: 0, itemised: true, options: [option("Main stairs", [st], 0, true, { scope: "Stairs" })] }), AT))).toString("latin1");
    expect(stairsOnly).not.toContain("(Unit price)");
    expect(stairsOnly).not.toContain("(Amount)");
    expect(stairsOnly).toContain("(12 steps)");
    const floor = Buffer.from(quotePdf(customerCopy(quote({ discountRate: 0, itemised: true, options: [option("A", [line({})], 0, true)] }), AT))).toString("latin1");
    expect(floor).toContain("(Unit price)");
    expect(floor).toContain("(Amount)");
  });
});

describe("linked materials and wide planks reach the send and the customer (2026-11-30)", () => {
  // Invented products and figures only. Vault 05_decisions/2026-11-30-quote-wide-plank-glue-and-linked-materials.
  const install = (p: Partial<QuoteLine>) => line({ spec: "ENGINEERED HARDWOOD - T&G", description: "Engineered hardwood install", labourType: "Install", ...p });
  const floor = (description: string, p: Partial<QuoteLine> = {}) => line({ section: "Materials", lineType: "Material", sourceKind: "product", sourceId: "recPRODUCT0000001", labourType: null, spec: null, description, waste: 0.1, unitPriceSnap: 5, unitCostSnap: 3, ...p });

  it("stops a send when a material is linked to an install it doesn't fit", () => {
    const q = quote({ options: [option("Main floor", [install({ link: "k1main" }), floor("Vinyl plank SPC (SPC-1)", { link: "k1main" })], 0.1)] });
    expect(optionProblem(q, q.options[0])).toMatch(/^Main floor: "Vinyl plank SPC \(SPC-1\)" vinyl doesn't go on Engineered hardwood install\./);
    const ok = quote({ options: [option("Main floor", [install({ link: "k1main" }), floor("Engineered oak (ENG-1)", { link: "k1main" })], 0.1)] });
    expect(optionProblem(ok, ok.options[0])).toBeNull();
  });

  it("freezes one flooring per install for the customer, and the glue the width rule added", () => {
    const main = (f: string, glue = false) => install({ link: "k1main", area: "Main floor", glueByWidth: glue, ...(glue ? { spec: "ENGINEERED HARDWOOD - T&G (Nail + Glue Assist)" } : {}) });
    const base = () => line({ spec: "VINYL / LAMINATE - Click", description: "Vinyl click install", link: "k2base", area: "Basement" });
    const combo = (name: string, oak: string, wide: boolean, vinyl: string) =>
      option(name, [main(oak, wide), base(), floor(oak, { link: "k1main", choiceLine: true }), floor(vinyl, { link: "k2base", choiceLine: true })], 0.1, true, { name: "Whole home", choiceGroup: "cg_two001" });
    const q = quote({
      options: [
        { ...combo("A", "Oak 5in", false, "Vinyl X"), id: "recOPTComboA00001", recommended: true },
        { ...combo("B", "Oak 7.5in", true, "Vinyl X"), id: "recOPTComboB00001" },
        { ...combo("C", "Oak 5in", false, "Vinyl Y"), id: "recOPTComboC00001" },
        { ...combo("D", "Oak 7.5in", true, "Vinyl Y"), id: "recOPTComboD00001" },
      ],
    });
    const c = customerCopy(q, AT);
    expect(c.options[1].choiceLabel).toBe("Oak 7.5in + Vinyl X");
    expect(c.options[1].choiceSlots).toEqual([
      { install: "Engineered hardwood install (Main floor)", label: "Oak 7.5in" },
      { install: "Vinyl click install (Basement)", label: "Vinyl X" },
    ]);
    expect(c.options.map((o) => o.widthGlue === true)).toEqual([false, true, false, true]);
  });
});
