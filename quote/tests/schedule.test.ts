import { describe, expect, it } from "vitest";
import { materialsDeposit, optionTotals, restageAmounts, stageAmountProblems, stageAmounts, type LineInput } from "../src/lib/calc";
import { autoReason, autoSchedule, MATERIAL_FIRST_WHEN, MATERIAL_WHEN, materialFirst, materialFirstSchedule, ruleBreaks, shareOfRest, withAddedStage, scheduleFlags, cleanSchedule, defaultSchedule, payWords, PRESETS, sameSchedule, scheduleField, scheduleProblems, shownStage, suggestsMaterialDeposit, type PaymentSchedule } from "../src/lib/pricing/schedule";
import { cleanEditorQuote, fingerprint, planSave } from "../src/lib/quotes/savePlan";
import { VERSION } from "../src/lib/airtable/fields";
import { blankQuote, setSchedule } from "../src/lib/editor/model";
import { acceptedFromAttempts, depositAmount, depositParts, depositSteps, paymentWords, smsDepositHow } from "../src/lib/send/plan";
import { stageNote, stagesOf, type CopyOption, type CopyStage } from "../src/lib/send/copy";

/* Invented numbers only (quote/CLAUDE.md rule 4). */

const L = (o: Partial<LineInput>): LineInput => ({
  lineType: "Install",
  section: "Install",
  include: true,
  qty: 100,
  waste: null,
  unitPrice: null,
  unitPriceSnap: 4,
  unitCostSnap: 2,
  costOverride: null,
  manualCost: null,
  minChargeSnap: null,
  hasSource: true,
  ...o,
});
const install = L({ qty: 500, unitPriceSnap: 3 }); // 1,500
const floor = L({ section: "Materials", lineType: "Material", qty: 500, unitPriceSnap: 4 }); // 2,000
const untaxedFloor = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 5, noHst: true }); // 500

describe("payment schedule: presets and checks", () => {
  it("the default is 35 / 35 / balance and passes its own checks", () => {
    const s = defaultSchedule();
    expect(s.stages.map((x) => x.part)).toEqual([{ kind: "share", pct: 35 }, { kind: "share", pct: 35 }, { kind: "balance" }]);
    expect(s.stages[0].pay).toBe("etransfer");
    expect(scheduleProblems(s)).toEqual([]);
  });

  it("every preset is a valid schedule ending in the balance", () => {
    for (const p of Object.values(PRESETS)) {
      const s = p.schedule();
      expect(scheduleProblems(s)).toEqual([]);
      expect(s.stages.at(-1)!.part.kind).toBe("balance");
    }
  });

  it("refuses shares that leave nothing for the balance, a balance that isn't last, and a material stage that isn't the deposit", () => {
    const s = (stages: PaymentSchedule["stages"]): PaymentSchedule => ({ preset: "custom", stages });
    const st = (pct: number) => ({ label: "Pay", when: "", pay: null, part: { kind: "share" as const, pct } });
    const bal = { label: "Final", when: "", pay: null, part: { kind: "balance" as const } };
    expect(scheduleProblems(s([st(60), st(40), bal])).join(" ")).toMatch(/100% or more/);
    expect(scheduleProblems(s([st(50), st(30)])).join(" ")).toMatch(/always the balance/);
    expect(scheduleProblems(s([bal, st(30), bal])).join(" ")).toMatch(/Only the last/);
    expect(scheduleProblems(s([st(30), { ...bal, part: { kind: "materials" } }, bal])).join(" ")).toMatch(/Only the deposit/);
    expect(scheduleProblems(s([st(0), bal])).join(" ")).toMatch(/more than 0%/);
    expect(scheduleProblems(s([{ ...st(30), label: " " }, bal])).join(" ")).toMatch(/needs a name/);
  });

  it("reads back what it wrote, and anything unreadable is the default (null)", () => {
    const s = PRESETS["25-25-25-25"].schedule();
    expect(cleanSchedule(scheduleField(s))).toEqual(s);
    expect(cleanSchedule("not json")).toBeNull();
    expect(cleanSchedule(JSON.stringify({ stages: [{ label: "x", part: { kind: "weird" } }] }))).toBeNull();
    expect(cleanSchedule({ preset: "nonsense", stages: [{ label: "Only", when: 3, part: { kind: "balance" }, pay: "cheque" }] })).toEqual({
      preset: "custom",
      stages: [{ label: "Only", when: "", part: { kind: "balance" }, pay: null }],
      round: 50,
    });
  });

  it("stores nothing for an untouched quote (it follows the automatic schedule), and a picked 35 / 35 / 30 as itself (2026-11-05)", () => {
    expect(scheduleField(null)).toBeNull();
    expect(scheduleField(defaultSchedule())).not.toBeNull();
    expect(scheduleField(PRESETS["50-50"].schedule())).not.toBeNull();
    expect(sameSchedule(null, null)).toBe(true);
    expect(sameSchedule(null, defaultSchedule())).toBe(false);
    expect(sameSchedule(defaultSchedule(), defaultSchedule())).toBe(true);
  });

  it("reads and checks the new stage kinds and ways to pay", () => {
    const s = PRESETS.materials.schedule();
    expect(cleanSchedule(scheduleField(s))).toEqual(s);
    expect(cleanSchedule(scheduleField(PRESETS.cash.schedule()))).toEqual(PRESETS.cash.schedule());
    expect(scheduleProblems(s)).toEqual([]);
    expect(scheduleProblems(PRESETS.cash.schedule())).toEqual([]);
    const bad: PaymentSchedule = { preset: "custom", stages: [s.stages[0], { ...s.stages[1], part: { kind: "topUp", pct: 120 } }, s.stages[3]] };
    expect(scheduleProblems(bad).join(" ")).toMatch(/percent of the total/);
  });
});

describe("payment schedule: the money (calc.ts)", () => {
  it("the default schedule is the old payment1, a second payment rounded to the nearest $50, and the rest (2026-11-26)", () => {
    for (const rate of [0, 0.1, 0.137]) {
      const lines = [install, floor];
      const t = optionTotals(lines, rate, true);
      const a = stageAmounts(defaultSchedule(), lines, rate, true, t.total);
      expect(a[0].amount).toBe(t.payment1);
      expect(a[1].amount).toBe(Math.round(t.payment2 / 50) * 50);
      expect(a.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(t.total, 2);
      // Without rounding (a copy sent before then), exactly the old split.
      const exact = stageAmounts({ ...defaultSchedule(), round: undefined }, lines, rate, true, t.total);
      expect(exact.map((x) => x.amount)).toEqual([t.payment1, t.payment2, t.paymentFinal]);
    }
  });

  it("25 x 4 and 50 / 50 always add up to the total, the balance taking the cents", () => {
    const lines = [install, floor, L({ qty: 3, unitPriceSnap: 33.33 })];
    const t = optionTotals(lines, 0.05, true);
    for (const key of ["25-25-25-25", "50-50"] as const) {
      const a = stageAmounts(PRESETS[key].schedule(), lines, 0.05, true, t.total);
      expect(Math.round(a.reduce((s, x) => s + x.amount, 0) * 100)).toBe(Math.round(t.total * 100));
    }
  });

  it("the material deposit is the HST-bearing material with its HST, after the discount", () => {
    // Labour untaxed (Charge HST off), material taxed: deposit = 2,000 less 10% = 1,800, plus 13% = 2,034.
    expect(materialsDeposit([install, floor], 0.1, false)).toBe(2034);
    // An untaxed material is left out while some material is taxed.
    expect(materialsDeposit([install, floor, untaxedFloor], 0.1, false)).toBe(2034);
    // No material carries HST: all of it, with nothing added.
    expect(materialsDeposit([install, untaxedFloor], 0, false)).toBe(500);
    expect(materialsDeposit([install], 0, false)).toBe(0);
  });

  it("with the material deposit over 35%, the deposit is the material alone, then up to 80% and a final 20% (2026-11-26)", () => {
    const lines = [install, floor];
    const t = optionTotals(lines, 0, false); // 1,500 untaxed + 2,000 + 260 HST = 3,760
    const a = stageAmounts(PRESETS.materials.schedule(), lines, 0, false, t.total);
    // 35% of 3,760 is 1,316: the material (2,260) already covers it, so the rest of the deposit is nothing; the second
    // payment brings it to 80% (3,008), rounded to the nearest $50 (750), and the final makes up the rest (750).
    expect(a.map((x) => x.amount)).toEqual([2260, 0, 750, 750]);
    expect(a.map((x) => x.pay)).toEqual(["etransfer", "instore", "onsite", "onsite"]);
    expect(a.map((x) => shownStage(x))).toEqual([true, false, true, true]);
  });

  it("with the material under 35%, the rest of the deposit is paid in store, then 35 / 45 / 20 (2026-11-26)", () => {
    const small = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 4 }); // 400 + 52 HST
    const big = L({ qty: 1000, unitPriceSnap: 5 }); // 5,000 untaxed
    const lines = [big, small];
    const t = optionTotals(lines, 0, false); // 5,452
    const a = stageAmounts(PRESETS.materials.schedule(), lines, 0, false, t.total);
    // 35% of 5,452 = 1,908.20: 452 for the material, 1,456.20 in store; up to 80% (2,453.40 more) on the first day,
    // rounded to 2,450; the final, about 20%, makes up the difference.
    expect(a.map((x) => x.amount)).toEqual([452, 1456.2, 2450, 1093.8]);
    expect(a[0].amount + a[1].amount).toBeCloseTo(t.total * 0.35, 2);
    expect(a[2].amount % 50).toBe(0);
    expect(Math.round(a.reduce((s, x) => s + x.amount, 0) * 100)).toBe(Math.round(t.total * 100));
  });

  it("with the material over 80%, it is paid in full, the second payment is nothing and the final is what is left (2026-11-26)", () => {
    const pricey = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 75 }); // 7,500 + 975 HST
    const lines = [L({ qty: 300, unitPriceSnap: 5 }), pricey]; // 1,500 untaxed
    const t = optionTotals(lines, 0, false); // 9,975
    const a = stageAmounts(PRESETS.materials.schedule(), lines, 0, false, t.total);
    expect(a.map((x) => x.amount)).toEqual([8475, 0, 0, 1500]);
    expect(a.map((x) => shownStage(x))).toEqual([true, false, false, true]);
  });

  it("fixed amounts keep their dollars and the balance takes the difference (a change after acceptance)", () => {
    const s: PaymentSchedule = {
      preset: "custom",
      stages: [
        { label: "Deposit", when: "", pay: "etransfer", part: { kind: "amount", amount: 1000 } },
        { label: "Second payment", when: "", pay: null, part: { kind: "amount", amount: 1000 } },
        { label: "Final payment", when: "", pay: null, part: { kind: "balance" } },
      ],
    };
    expect(stageAmounts(s, [install], 0, true, 3500).map((x) => x.amount)).toEqual([1000, 1000, 1500]);
    const credit = stageAmounts(s, [install], 0, true, 1800);
    expect(credit.at(-1)!.amount).toBe(-200);
    expect(stageAmountProblems(credit, "Option 1").join(" ")).toMatch(/final payment would be less than nothing/);
  });

  it("a material deposit on an option with no material is all paid in store, and nothing is refused (2026-11-05)", () => {
    const a = stageAmounts(PRESETS.materials.schedule(), [install], 0, false, 1500);
    expect(a.map((x) => x.amount)).toEqual([0, 525, 700, 275]);
    expect(stageAmountProblems(a, "Option 1")).toEqual([]);
    // Without a top-up after it, a deposit of nothing is still refused.
    const old: PaymentSchedule = { preset: "custom", stages: [PRESETS.materials.schedule().stages[0], { label: "Final payment", when: "", pay: null, part: { kind: "balance" } }] };
    expect(stageAmountProblems(stageAmounts(old, [install], 0, false, 1500), "Option 1").join(" ")).toMatch(/deposit would be nothing/);
  });

  it("picks the schedule by HST when the version has none (2026-11-05)", () => {
    // Nothing taxed anywhere: cash, never e-transfer.
    const cash = autoSchedule([{ lines: [install, untaxedFloor], showHst: false }]);
    expect(cash.preset).toBe("35-35-30");
    expect(cash.stages.map((x) => x.pay)).toEqual(["cash", "cashOnsite", "cashOnsite"]);
    // HST on the material only: the material first.
    expect(autoSchedule([{ lines: [install, floor], showHst: false }]).preset).toBe("materials");
    // Taxed throughout, the material under 35% of the total: 35 / 35 / 30 by e-transfer.
    const cheapFloor = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 4 }); // 400 of 1,900
    expect(autoSchedule([{ lines: [install, cheapFloor], showHst: true }])).toEqual(defaultSchedule());
    // Taxed throughout with the material at 35% or more: the material first (2026-11-06).
    expect(autoSchedule([{ lines: [install, floor], showHst: true }])).toEqual(materialFirstSchedule(false));
    // Nothing priced yet: the default.
    expect(autoSchedule([{ lines: [], showHst: false }])).toEqual(defaultSchedule());
    // One option taxed throughout and one with no HST at all: not every option is untaxed, so no cash.
    expect(autoSchedule([{ lines: [install], showHst: true }, { lines: [install], showHst: false }])).toEqual(defaultSchedule());
  });

  it("puts the material first when it costs the 35% deposit or more, with the words Albert gave (2026-11-06)", () => {
    const at35 = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 10.5 }); // 1,050 of 3,000 = 35%
    const big = L({ qty: 650, unitPriceSnap: 3 }); // 1,950 with at35 = 3,000
    const under = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 10 }); // 1,000 of 2,950
    expect(materialFirst([{ lines: [big, at35], showHst: true }])).toBe(true);
    expect(materialFirst([{ lines: [big, under], showHst: true }])).toBe(false);
    // The quote's discount is on both sides, so it never tips the rule.
    expect(materialFirst([{ lines: [big, at35], showHst: true, discountRate: 0.1 }])).toBe(true);
    // No material: never.
    expect(materialFirst([{ lines: [install], showHst: true }])).toBe(false);
    // Any one option is enough; the others still get their 35% through the top-up.
    expect(materialFirst([{ lines: [big, under], showHst: true }, { lines: [big, at35], showHst: true }])).toBe(true);

    const s = autoSchedule([{ lines: [big, at35], showHst: true }]);
    expect(s.preset).toBe("materials");
    expect(s.stages[0]).toMatchObject({ label: "Materials", when: MATERIAL_FIRST_WHEN, part: { kind: "materials" }, pay: "etransfer" });
    expect(MATERIAL_FIRST_WHEN).toBe("Purchasing of the flooring material is required first");
    expect(scheduleProblems(s)).toEqual([]);
    expect(autoReason(s)).toMatch(/purchasing it is required first/);
    // The material covers the deposit, so the top-up comes to nothing and is never shown.
    const amounts = stageAmounts(s, [big, at35], 0, true, optionTotals([big, at35], 0, true).total);
    expect(amounts.filter(shownStage).map((x) => x.label)).toEqual(["Materials", "Second payment", "Final payment"]);

    // Nothing on the quote carries HST: the material first, all in cash, never e-transfer.
    const untaxedBig = L({ section: "Materials", lineType: "Material", qty: 500, unitPriceSnap: 5, noHst: true }); // 2,500 of 4,000
    const cash = autoSchedule([{ lines: [install, untaxedBig], showHst: false }]);
    expect(cash.stages[0].when).toBe(MATERIAL_FIRST_WHEN);
    expect(cash.stages.map((x) => x.pay)).toEqual(["cash", "cash", "cashOnsite", "cashOnsite"]);
    expect(scheduleFlags(cash, [{ name: "Option 1", lines: [install, untaxedBig], showHst: false, discountRate: 0 }])).toEqual([]);
    // Still the cash rule's flags: a plain 35 / 35 / 30 by e-transfer is flagged, nothing about the material.
    expect(scheduleFlags(defaultSchedule(), [{ name: "Option 1", lines: [install, untaxedBig], showHst: false, discountRate: 0 }])).toEqual([
      '"Option 1": nothing carries HST, so the rule is to be paid in cash, but Deposit is set to e-transfer.',
    ]);
  });

  it("fits the material deposit only when some material carries HST and some work carries none", () => {
    expect(suggestsMaterialDeposit([install, floor], true)).toBe(false);
    expect(suggestsMaterialDeposit([install, floor], false)).toBe(true);
    expect(suggestsMaterialDeposit([install, floor, untaxedFloor], true)).toBe(true);
    expect(suggestsMaterialDeposit([install], false)).toBe(false);
    // No HST at all is cash now (2026-11-05), not a material deposit.
    expect(suggestsMaterialDeposit([install, untaxedFloor], false)).toBe(false);
  });
});

describe("payment schedule: saving", () => {
  it("writes the schedule only when it changed, and the default as blank", () => {
    const q = blankQuote();
    const withSched = setSchedule(q, PRESETS["50-50"].schedule());
    expect(planSave(q, withSched).version[VERSION.paymentSchedule]).toBe(scheduleField(PRESETS["50-50"].schedule()));
    expect(planSave(withSched, setSchedule(withSched, null)).version[VERSION.paymentSchedule]).toBeNull();
    expect(VERSION.paymentSchedule in planSave(q, q).version).toBe(false);
  });

  it("a quote with the default schedule keeps the fingerprint it had before schedules existed", () => {
    const q = blankQuote();
    expect(fingerprint(setSchedule(q, null))).toBe(fingerprint(q));
    expect(fingerprint(setSchedule(q, PRESETS["50-50"].schedule()))).not.toBe(fingerprint(q));
  });

  it("the browser's schedule is cleaned like everything else it sends", () => {
    const raw = { ...blankQuote(), schedule: { preset: "50-50", stages: [{ label: "Deposit", when: "Now", part: { kind: "share", pct: 50 }, pay: "etransfer", extra: "x" }, { label: "Final", when: "", part: { kind: "balance" }, pay: null }] } };
    expect(cleanEditorQuote(raw).schedule).toEqual({
      preset: "50-50",
      stages: [
        { label: "Deposit", when: "Now", part: { kind: "share", pct: 50 }, pay: "etransfer" },
        { label: "Final", when: "", part: { kind: "balance" }, pay: null },
      ],
      round: 50,
    });
  });
});

describe("payment schedule: in words", () => {
  const opt = (schedule: CopyOption["schedule"]): CopyOption => ({
    name: "Option 1",
    description: null,
    recommended: false,
    sections: [],
    exclusions: [],
    totals: { preDiscount: 1000, discount: 0, subtotal: 1000, hst: 130, total: 1130, payment1: 395.5, payment2: 395.5, paymentFinal: 339 },
    ...(schedule ? { schedule } : {}),
  });

  it("a copy frozen before schedules existed still reads 35 / 35 / balance", () => {
    expect(stagesOf(opt(undefined)).map((s) => [s.label, s.amount])).toEqual([
      ["Deposit", 395.5],
      ["Second payment", 395.5],
      ["Final payment", 339],
    ]);
  });

  it("says each stage, when and how, then that nothing is final until the deposit is in, and never mentions HST", () => {
    const words = paymentWords(
      opt([
        { label: "Deposit", when: "On acceptance, for your materials, to secure them and your dates", pay: "etransfer", amount: 2260, pct: 60, kind: "materials" },
        { label: "Second payment", when: "On the first day of work", pay: "onsite", amount: 750, pct: 20, kind: "share" },
        { label: "Final payment", when: "Within 48 hours of completion", pay: "onsite", amount: 750, pct: 20, kind: "balance" },
      ]),
    );
    expect(words).toBe(
      "A deposit of $2,260.00 for purchasing your flooring material before delivery on acceptance, by e-transfer; 20% second payment on the first day of work, handed to your project manager on site; and the balance within 48 hours of completion, handed to your project manager on site. Nothing is final until the deposit is in; once it is, your materials are ordered and your date is locked in.",
    );
    expect(words).not.toMatch(/HST|cash/i);
  });
});

/* ---------- cash and in store (Albert, 2026-11-05) ---------- */

const ctx = { etransfer: "pay@example.com", quoteNumber: "Q-1", showroom: "1 Example St, Exampletown" };
const st = (o: Partial<CopyStage>): CopyStage => ({ label: "Deposit", when: "", pay: null, amount: 0, pct: null, kind: "share", ...o });
const opt = (schedule: CopyStage[]): CopyOption => ({
  name: "Option 1",
  description: null,
  recommended: false,
  sections: [],
  exclusions: [],
  totals: { preDiscount: 1000, discount: 0, subtotal: 1000, hst: 0, total: 1000, payment1: 350, payment2: 350, paymentFinal: 300 },
  schedule,
});

describe("payment schedule: cash and in-store words", () => {
  it("never says e-transfer when nothing carries HST", () => {
    const words = paymentWords(
      opt([
        st({ label: "Deposit", when: "On acceptance, to secure your materials and your dates", pay: "cash", amount: 350, pct: 35 }),
        st({ label: "Second payment", when: "On the first day of work", pay: "cashOnsite", amount: 350, pct: 35 }),
        st({ label: "Final payment", when: "Within 48 hours of completion", pay: "cashOnsite", amount: 300, pct: 30, kind: "balance" }),
      ]),
    );
    expect(words).toMatch(/^35% deposit on acceptance, to secure your materials and your dates, in cash at our showroom; 35% second payment on the first day of work, in cash, handed to your project manager on site/);
    expect(words).not.toMatch(/e-transfer/i);
    expect(depositSteps([st({ pay: "cash", amount: 350 })], ctx)).toEqual(["Pay it in cash at our showroom, 1 Example St, Exampletown, and mention Q-1."]);
    expect(smsDepositHow([st({ pay: "cash", amount: 350 })], ctx)).toBe("Please pay it in cash at our showroom.");
    expect(payWords("cashOnsite")).toBe("in cash, handed to your project manager on site");
  });

  it("says what a material deposit is for: the note, a one-part deposit and its text (2026-11-22)", () => {
    expect(stageNote({ when: MATERIAL_WHEN, pay: "etransfer", kind: "materials" })).toBe("On acceptance, for purchasing your flooring material before delivery, by e-transfer");
    // Words staff typed, the material-first words, and other stages are left as they are.
    expect(stageNote({ when: "When we order", pay: "etransfer", kind: "materials" })).toBe("When we order, by e-transfer");
    expect(stageNote({ when: MATERIAL_FIRST_WHEN, pay: null, kind: "materials" })).toBe(MATERIAL_FIRST_WHEN);
    expect(stageNote({ when: MATERIAL_WHEN, pay: null, kind: "share" })).toBe(MATERIAL_WHEN);
    const one = [st({ label: "Materials", pay: "etransfer", amount: 2500, kind: "materials" }), st({ label: "Final payment", pay: "onsite", amount: 1000, kind: "balance" })];
    expect(smsDepositHow(one, ctx)).toBe("Please e-transfer it to pay@example.com and put Q-1 in the message. It is for purchasing your flooring material before delivery.");
    expect(smsDepositHow([st({ pay: "etransfer", amount: 350 })], ctx)).not.toContain("flooring material");
  });

  it("breaks a material deposit under 35% into the material by e-transfer and the rest in store", () => {
    const stages = [
      st({ label: "Materials", pay: "etransfer", amount: 452, kind: "materials" }),
      st({ label: "Rest of the deposit", pay: "instore", amount: 1456.2, kind: "topUp", target: 35 }),
      st({ label: "Second payment", pay: "onsite", amount: 1908.2, kind: "ofTotal", target: 35 }),
      st({ label: "Final payment", pay: "onsite", amount: 1635.6, kind: "balance" }),
    ];
    expect(depositParts(stages).map((s) => s.label)).toEqual(["Materials", "Rest of the deposit"]);
    expect(depositAmount(stages)).toBe(1908.2);
    expect(depositSteps(stages, ctx)).toEqual([
      "$452.00 for purchasing your flooring material before delivery: Send it by e-transfer to pay@example.com and put Q-1 in the message.",
      "$1,456.20 for the rest of your deposit: Pay it in store at our showroom, 1 Example St, Exampletown, and mention Q-1.",
    ]);
    const sms = smsDepositHow(stages, ctx);
    expect(sms).toBe("Please e-transfer $452.00 to pay@example.com and put Q-1 in the message, and pay the other $1,456.20 in store at our showroom. The $452.00 is for purchasing your flooring material before delivery.");
    // The text stays GSM-7 and never says cash for the in-store part.
    expect(sms).not.toMatch(/cash|[\u2018\u2019\u201c\u201d\u2013\u2014]/);
    const words = paymentWords(opt(stages));
    expect(words).toMatch(/; the rest of the deposit, \$1,456\.20, paid in store; /);
    // A top-up the material already covered is never shown.
    const covered = [stages[0], { ...stages[1], amount: 0 }, stages[2], stages[3]];
    expect(depositParts(covered).map((s) => s.label)).toEqual(["Materials"]);
    expect(paymentWords(opt(covered))).not.toMatch(/rest of the deposit/);
  });
});

describe("the won email's From line (2026-11-05)", () => {
  it("goes only from the person who sent the version, signed by them; with no sender, from the company", () => {
    expect(acceptedFromAttempts({ email: "pat@titanfloors.ca", firstName: "Pat" }, "hello@titanfloors.ca")).toEqual(["Pat @ Titan Flooring <pat@titanfloors.ca>", "pat@titanfloors.ca"]);
    expect(acceptedFromAttempts({ email: "pat@example.com", firstName: "Pat" }, "hello@titanfloors.ca")).toEqual([]);
    expect(acceptedFromAttempts(null, "hello@titanfloors.ca")).toEqual([null]);
  });
});

describe("flags a schedule that goes against the HST rules (2026-11-05)", () => {
  const o = (lines: LineInput[], showHst: boolean) => [{ name: "Option 1", lines, showHst, discountRate: 0 }];
  const small = L({ section: "Materials", lineType: "Material", qty: 100, unitPriceSnap: 4 }); // 452 with HST
  const big = L({ qty: 1000, unitPriceSnap: 5 }); // 5,000 untaxed

  it("says nothing when the schedule is the automatic one", () => {
    expect(scheduleFlags(autoSchedule(o([install, untaxedFloor], false)), o([install, untaxedFloor], false))).toEqual([]);
    expect(scheduleFlags(autoSchedule(o([big, small], false)), o([big, small], false))).toEqual([]);
    expect(scheduleFlags(defaultSchedule(), o([install, floor], true))).toEqual([]);
  });

  it("flags e-transfer on a quote with no HST at all", () => {
    expect(scheduleFlags(defaultSchedule(), o([install, untaxedFloor], false))).toEqual(['"Option 1": nothing carries HST, so the rule is to be paid in cash, but Deposit is set to e-transfer.']);
  });

  it("flags a quote with HST on the material only that doesn't start with the material", () => {
    expect(scheduleFlags(defaultSchedule(), o([install, floor], false))).toEqual([
      '"Option 1": HST is charged on the material only (the work carries none), so the rule is to take the material deposit first. This schedule starts with Deposit instead.',
    ]);
  });

  it("raises nothing for a schedule kept anyway (2026-11-26), and still says what it goes against", () => {
    const kept = { ...defaultSchedule(), override: true };
    expect(scheduleFlags(kept, o([install, floor], false))).toEqual([]);
    expect(ruleBreaks(kept, o([install, floor], false))).toHaveLength(1);
    // The override is saved and read back, and counts as a change.
    expect(cleanSchedule(scheduleField(kept))?.override).toBe(true);
    expect(sameSchedule(kept, defaultSchedule())).toBe(false);
  });

  it("flags a material under 35% with nothing after it bringing the deposit up to 35%", () => {
    const m = PRESETS.materials.schedule();
    const noTopUp: PaymentSchedule = { preset: "custom", stages: [m.stages[0], m.stages[2], m.stages[3]] };
    expect(scheduleFlags(noTopUp, o([big, small], false))).toEqual(["On Option 1 the material is 8% of the total, under 35%, and no payment after it brings the deposit up to 35% in store."]);
    // The material over 35% needs no top-up.
    expect(scheduleFlags(noTopUp, o([install, floor], false))).toEqual([]);
  });
});

describe("+ Add a payment (2026-11-28)", () => {
  const total = 10000;
  const run = (s: PaymentSchedule, material: number) =>
    // A material deposit of `material` dollars, frozen as acceptance freezes it.
    restageAmounts(s, s.stages.map((x) => ({ amount: x.part.kind === "materials" ? material : null })), total).map((x) => x.amount);

  it("on the material deposit, adds a paid-so-far row and keeps the final at 20%", () => {
    const base = PRESETS.materials.schedule();
    const s = { ...base, stages: withAddedStage(base.stages) };
    expect(s.stages.map((x) => x.part)).toEqual([{ kind: "materials" }, { kind: "topUp", pct: 35 }, { kind: "upTo", pct: 60 }, { kind: "upTo", pct: 80 }, { kind: "balance" }]);
    expect(s.stages[2].reset).toEqual({ kind: "upTo", pct: 80 });
    expect(s.stages[3].pay).toBe("onsite");
    expect(scheduleProblems(s)).toEqual([]);
    // Material 38%: nothing more for the deposit, then up to 60%, up to 80%, final 20%.
    expect(run(s, 3800)).toEqual([3800, 0, 2200, 2000, 2000]);
  });

  it("splits from the row the staff member already moved (55 then 80)", () => {
    const base = PRESETS.materials.schedule();
    const stages = base.stages.map((x) => (x.part.kind === "upTo" ? { ...x, part: { kind: "upTo" as const, pct: 55 } } : x));
    const s = { ...base, stages: withAddedStage(stages) };
    expect(s.stages.map((x) => x.part)).toEqual([{ kind: "materials" }, { kind: "topUp", pct: 35 }, { kind: "upTo", pct: 45 }, { kind: "upTo", pct: 55 }, { kind: "balance" }]);
  });

  it("with no room between targets, goes halfway to 100%", () => {
    const base = PRESETS.materials.schedule();
    const stages = base.stages.map((x) => (x.part.kind === "upTo" ? { ...x, part: { kind: "upTo" as const, pct: 37 } } : x));
    const s = withAddedStage(stages);
    expect(s.map((x) => x.part)).toEqual([{ kind: "materials" }, { kind: "topUp", pct: 35 }, { kind: "upTo", pct: 37 }, { kind: "upTo", pct: 70 }, { kind: "balance" }]);
  });

  it("a schedule of plain shares still gets a 10% share", () => {
    const s = withAddedStage(defaultSchedule().stages);
    expect(s.map((x) => x.part)).toEqual([{ kind: "share", pct: 35 }, { kind: "share", pct: 35 }, { kind: "share", pct: 10 }, { kind: "balance" }]);
    expect(s[2].label).toBe("Payment 3");
  });

  it("a share is of the rest only beside the material or a fixed amount", () => {
    expect(shareOfRest(defaultSchedule().stages)).toBe(false);
    expect(shareOfRest(PRESETS.materials.schedule().stages)).toBe(true);
  });
});

describe("where the HST is, under the HST line (2026-11-28)", () => {
  it("says which option and whether only its materials, and nothing when it needs no words", async () => {
    const { hstWhere } = await import("../src/lib/send/copy");
    expect(hstWhere([{ no: 1, on: "materials" }, { no: 3, on: null }])).toBe("on Option 1's materials only");
    expect(hstWhere([{ no: 1, on: "all" }, { no: 3, on: null }])).toBe("on Option 1 only");
    expect(hstWhere([{ no: 1, on: "all" }, { no: 3, on: "materials" }])).toBe("on Option 1 and Option 3's materials only");
    expect(hstWhere([{ no: 2, on: "part" }])).toBe("on part of Option 2 only");
    expect(hstWhere([{ no: 1, on: "all" }, { no: 3, on: "all" }])).toBeNull();
    expect(hstWhere([{ no: 1, on: null }])).toBeNull();
  });
});

describe("fewer presets, and the cash words follow the option (Albert, 2026-11-30)", () => {
  it("offers 35 / 35 / 30, the material deposit and paid on completion; the rest only still read", async () => {
    const { OFFERED_PRESETS } = await import("../src/lib/pricing/schedule");
    expect(OFFERED_PRESETS).toEqual(["35-35-30", "materials", "completion"]);
    expect(cleanSchedule(JSON.stringify(PRESETS["50-50"].schedule()))?.preset).toBe("50-50");
  });

  it("on a cash option every payment is in cash; on any other the cash words go back to the preset's own", async () => {
    const { payFollowsHst, payChoices } = await import("../src/lib/pricing/schedule");
    const cash = payFollowsHst(defaultSchedule(), true);
    expect(cash.stages.map((x) => x.pay)).toEqual(["cash", "cashOnsite", "cashOnsite"]);
    // The last payment in cash is due "Upon project completion" (2026-11-30); a typed "when" is kept.
    expect(cash.stages.map((x) => x.when).at(-1)).toBe("Upon project completion");
    const typed = { ...defaultSchedule(), stages: defaultSchedule().stages.map((x, i) => (i === 2 ? { ...x, when: "When the floor is done" } : x)) };
    expect(payFollowsHst(typed, true).stages[2].when).toBe("When the floor is done");
    expect(payFollowsHst(cash, false)).toEqual(defaultSchedule());
    // The material deposit: the deposit and its top-up in cash, then the PM on site in cash; and back.
    const m = payFollowsHst(PRESETS.materials.schedule(), true);
    expect(m.stages.map((x) => x.pay)).toEqual(["cash", "cash", "cashOnsite", "cashOnsite"]);
    expect(payFollowsHst(m, false)).toEqual(PRESETS.materials.schedule());
    // Paid on completion is one later payment, to the PM on site, and it stays one later payment once its words change.
    const done = payFollowsHst(PRESETS.completion.schedule(), true);
    expect(done.stages[0]).toMatchObject({ pay: "cashOnsite", when: "Upon project completion" });
    expect(payFollowsHst(done, true)).toBe(done);
    expect(payFollowsHst(done, false)).toEqual(PRESETS.completion.schedule());
    // A schedule saved as the old Cash preset reads as 35 / 35 / 30 either way.
    expect(payFollowsHst(PRESETS.cash.schedule(), true)).toEqual(cash);
    expect(payFollowsHst(PRESETS.cash.schedule(), false)).toEqual(defaultSchedule());
    // Kept against the rule on purpose: left as it is.
    const kept = { ...defaultSchedule(), override: true };
    expect(payFollowsHst(kept, true)).toBe(kept);
    // A custom one with nothing of its own to go back to: e-transfer for the deposit, the PM on site after it.
    expect(payFollowsHst({ ...cash, preset: "custom" }, false).stages.map((x) => x.pay)).toEqual(["etransfer", "onsite", "onsite"]);
    expect(payChoices(true)).toEqual(["cash", "cashOnsite", "instore"]);
    expect(payChoices(false)).toEqual(["etransfer", "onsite", "instore"]);
  });

  it("an option's own schedule follows its HST wherever it is read", async () => {
    const { optionPlan } = await import("../src/lib/pricing/schedule");
    const picked = PRESETS.materials.schedule();
    expect(optionPlan(null, picked, { lines: [install, untaxedFloor], showHst: false }).stages[0].pay).toBe("cash");
    expect(optionPlan(null, picked, { lines: [install, floor], showHst: true })).toEqual(picked);
  });
});
