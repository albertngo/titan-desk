import { chargesHst, isPriced, materialsDeposit, optionTotals, PAYMENT_ROUND, PAYMENT_SPLIT, restageAmounts, sectionOf, type LineInput, type StageAmount } from "@/lib/calc";

/**
 * The payment schedule (Albert, 2026-10-27): editable per quote. 35 / 35 / 30 is the default, or
 * 25 / 25 / 25 / 25, or 50 / 50, and each stage's share and "when" can be changed. It belongs to the
 * version, so every option follows it, and it is frozen on the customer copy when the version is sent.
 * Pure, no I/O, and no money: the amounts are worked out in src/lib/calc.ts (`stageAmounts`), the
 * only place money is computed.
 *
 * How the stages add up:
 * - the first stage is always the deposit;
 * - the last stage is always "the balance", whatever is left, so the schedule always comes to 100%;
 * - a "share" stage is a percent of the total, or of what is left after a material deposit;
 * - a "materials" stage is the material the customer is billed HST on, with its HST (the suggestion
 *   for a quote where some of the work carries none, below);
 * - an "amount" stage is fixed dollars: a change after acceptance keeps the stages already agreed as
 *   they were and the difference lands on the balance;
 * - a "topUp" stage (2026-11-05) brings what is paid so far up to its percent of the total, and is nothing
 *   when the stages before it already reach that: the rest of a 35% deposit after the material;
 * - an "ofTotal" stage (2026-11-05) is its percent of the whole total, whatever came before, never more
 *   than what is left;
 * - an "upTo" stage (2026-11-26) brings what is paid so far up to its percent of the total, like a top-up, but it is a
 *   payment of its own and never part of the deposit: the second payment that leaves the final at 20%.
 *
 * `pay` says how a stage is paid, in words the customer sees: by e-transfer (to the address the
 * acceptance email gives, with the quote number in the message), handed to the project manager on
 * site, paid in store, in cash at the showroom, in cash to the project manager, or nothing said.
 *
 * With no schedule of its own a version follows `autoSchedule()` (Albert, 2026-11-05): cash when nothing on
 * it carries HST, the material first when only the material does, else 35 / 35 / 30. Since 2026-11-06 the material
 * also comes first whenever it costs as much as the 35% deposit or more (`materialFirst()`), worded "Purchasing of the
 * flooring material is required first".
 */

export type StagePart =
  | { kind: "share"; pct: number }
  | { kind: "materials" }
  | { kind: "amount"; amount: number }
  | { kind: "topUp"; pct: number }
  | { kind: "ofTotal"; pct: number }
  | { kind: "upTo"; pct: number }
  | { kind: "balance" };
/**
 * How a stage is paid. "instore", "cash" and "cashOnsite" since 2026-11-05 (Albert: with no HST "the suggested payment
 * method should never be e-transfer. and only cash"; the rest of a material deposit is paid "in-store but implying it is
 * cash").
 */
export type PayHow = "etransfer" | "onsite" | "instore" | "cash" | "cashOnsite" | null;
export const PAY_HOWS: readonly Exclude<PayHow, null>[] = ["etransfer", "onsite", "instore", "cash", "cashOnsite"];
/**
 * `reset` (2026-11-26): what the stage was before a percent or dollar figure was typed over it, so clearing the figure or
 * typing 0 puts it back (Albert: "each edit should adjust the rest. and clearing or 0 means reset").
 */
export type ScheduleStage = { label: string; when: string; part: StagePart; pay: PayHow; reset?: StagePart };
export type PresetKey = "35-35-30" | "25-25-25-25" | "50-50" | "full" | "completion" | "materials" | "cash" | "custom";
/**
 * `round` (2026-11-26): the payments between the deposit and the final are rounded to this many dollars, the final
 * taking the difference. Every preset and every schedule read from Airtable or the editor has it (50); a schedule frozen
 * on a copy sent before then has none and keeps its exact figures.
 */
export type PaymentSchedule = {
  preset: PresetKey;
  stages: ScheduleStage[];
  round?: number;
  /**
   * Kept against the HST rules on purpose (Albert, 2026-11-26: "Can we clarify why and have an override if we want to"):
   * `scheduleFlags()` then raises nothing for this schedule, so the send goes. `ruleBreaks()` still names what it goes
   * against, for the editor to show beside the Undo.
   */
  override?: boolean;
};

export const MAX_STAGES = 5;

/** The "when" words, from the Project Expectations guide's payment section (v2.1). */
export const WHEN = {
  acceptance: "On acceptance, to secure your materials and your dates",
  firstDay: "On the first day of work",
  midway: "Halfway through the work",
  completion: "Within 48 hours of completion",
} as const;

const stage = (label: string, when: string, part: StagePart, pay: PayHow = null): ScheduleStage => ({ label, when, part, pay });

/**
 * The last payment's "when" on a cash option (Albert, 2026-11-30: "The last payment wording 'if cash' should be 'upon
 * project completion'"; vault 05_decisions/2026-11-30-quote-cash-final-upon-completion): handed to the PM on site when the
 * job is done, so no 48-hour window. `payFollowsHst()` swaps it for WHEN.completion and back; a typed "when" is kept.
 */
export const CASH_FINAL_WHEN = "Upon project completion";

export const PRESETS: Record<Exclude<PresetKey, "custom">, { name: string; schedule: () => PaymentSchedule }> = {
  "35-35-30": {
    name: "35 / 35 / 30",
    schedule: () => ({
      preset: "35-35-30",
      round: PAYMENT_ROUND,
      stages: [
        stage("Deposit", WHEN.acceptance, { kind: "share", pct: 35 }, "etransfer"),
        stage("Second payment", WHEN.firstDay, { kind: "share", pct: 35 }),
        stage("Final payment", WHEN.completion, { kind: "balance" }),
      ],
    }),
  },
  "25-25-25-25": {
    name: "25 / 25 / 25 / 25",
    schedule: () => ({
      preset: "25-25-25-25",
      round: PAYMENT_ROUND,
      stages: [
        stage("Deposit", WHEN.acceptance, { kind: "share", pct: 25 }, "etransfer"),
        stage("Second payment", WHEN.firstDay, { kind: "share", pct: 25 }),
        stage("Third payment", WHEN.midway, { kind: "share", pct: 25 }),
        stage("Final payment", WHEN.completion, { kind: "balance" }),
      ],
    }),
  },
  "50-50": {
    name: "50 / 50",
    schedule: () => ({
      preset: "50-50",
      round: PAYMENT_ROUND,
      stages: [stage("Deposit", WHEN.acceptance, { kind: "share", pct: 50 }, "etransfer"), stage("Final payment", WHEN.completion, { kind: "balance" })],
    }),
  },
  /**
   * Paid in full (Albert, 2026-11-09: "allow for a full payment of 100% to be sent out as an option as well"): one
   * payment of the whole total on acceptance, by e-transfer. It is the balance stage, so it always comes to 100%.
   */
  full: {
    name: "100% (paid in full)",
    schedule: () => ({
      preset: "full",
      round: PAYMENT_ROUND,
      stages: [stage("Full payment", "On acceptance, to secure your materials and your dates", { kind: "balance" }, "etransfer")],
    }),
  },
  /**
   * Paid on completion (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-deposit-reminders-and-paid-on-completion:
   * "it is probably just best if we SELECT the payment plan that we expect this behaviour for (which si the payment upon
   * completion)"): one payment of the whole total within 48 hours of completion, nothing up front. For building managers
   * whose payment clears in one to two months. A contract on it gets no automatic payment messages, and the customer's
   * words say nothing is due until the work is done (`paidOnCompletion()`).
   */
  completion: {
    name: "Paid on completion",
    schedule: () => ({
      preset: "completion",
      round: PAYMENT_ROUND,
      stages: [stage("Payment in full", WHEN.completion, { kind: "balance" })],
    }),
  },
  /**
   * The material deposit (Albert, 2026-10-27; reworked 2026-11-05 and 2026-11-26): on a quote where some of the work carries no HST,
   * the material billed with HST comes first, by e-transfer. Since 2026-11-05 ("IF there is an HST on materials. then
   * the auto payment plan should go to 'Materials' first. Now; if the value of it is lower than the 35% original, we
   * should also include a breakdown in paying the remaining balance 'in-store'"): the rest of a 35% deposit is paid in
   * store, nothing when the material alone reaches 35%; then the second payment on the first day and the balance within
   * 48 hours of completion, handed to the project manager on site. The words say the amount and how to pay, and
   * nothing about HST. Since 2026-11-26 (Albert: "The very last one should be kept at 20%. so the second one is to
   * make up that difference"; vault 05_decisions/2026-11-26-quote-schedule-per-option-and-combined) the second payment
   * brings what is paid up to 80% (an `upTo` stage), so the final is 20%: 35 / 45 / 20 with a small material, 60 / 20 / 20
   * with a 60% one, and with the material over 80% the second is nothing and the final is what is left.
   */
  materials: {
    name: "Material deposit",
    schedule: () => ({
      preset: "materials",
      round: PAYMENT_ROUND,
      stages: [
        stage("Materials", MATERIAL_WHEN, { kind: "materials" }, "etransfer"),
        stage("Rest of the deposit", "On acceptance, to secure your dates", { kind: "topUp", pct: 35 }, "instore"),
        stage("Second payment", WHEN.firstDay, { kind: "upTo", pct: FINAL_AT }, "onsite"),
        stage("Final payment", WHEN.completion, { kind: "balance" }, "onsite"),
      ],
    }),
  },
  /**
   * Cash (Albert, 2026-11-05): "when there is no HST at all. The suggested payment method should never be e-transfer. and
   * only cash." 35 / 35 / 30, the deposit in cash at the showroom and the rest in cash to the project manager on site.
   */
  cash: {
    name: "Cash (35 / 35 / 30)",
    schedule: () => ({
      preset: "cash",
      round: PAYMENT_ROUND,
      stages: [
        stage("Deposit", WHEN.acceptance, { kind: "share", pct: 35 }, "cash"),
        stage("Second payment", WHEN.firstDay, { kind: "share", pct: 35 }, "cashOnsite"),
        stage("Final payment", WHEN.completion, { kind: "balance" }, "cashOnsite"),
      ],
    }),
  },
};

/**
 * The presets the editor offers (Albert, 2026-11-30: "Can we get rid: 35/35/30 (cash), 25/25/25/25, 50/50, 100% paid in
 * full"; vault 05_decisions/2026-11-30-quote-schedule-presets-trimmed-cash-automatic). The others stay in PRESETS only so a
 * schedule saved with one still reads; the editor names it "no longer offered". Cash is no preset of its own any more:
 * `payFollowsHst()` puts the cash words on whichever schedule a cash option has.
 */
export const OFFERED_PRESETS: readonly Exclude<PresetKey, "custom">[] = ["35-35-30", "materials", "completion"];

/** What is paid before the final on the material deposit (2026-11-26): the final is held at 20%. */
export const FINAL_AT = 80;

/** The default, for a version with no schedule of its own: exactly the old 35 / 35 / balance. */
export const defaultSchedule = (): PaymentSchedule => PRESETS["35-35-30"].schedule();

/**
 * The words on the material stage when the material costs as much as the deposit or more (Albert, 2026-11-06: "if the
 * material cost is above the 35% or above the deposit requirement amount; then the wording should be - purchasing of
 * the flooring material is required first. And the selected option of clearing material first is selected").
 */
export const MATERIAL_FIRST_WHEN = "Purchasing of the flooring material is required first";

/**
 * What a material deposit is for, in the customer's words (Albert, 2026-11-22: "If it is for material deposit. It should
 * say 'For purchasing of the Flooring material before delivery' or something similar"). The deposit lines, the text and
 * the schedule's note on a Materials stage say it.
 */
export const MATERIAL_PURPOSE = "for purchasing your flooring material before delivery";

/** The preset's own "when" on a Materials stage, which the customer now reads as MATERIAL_PURPOSE (2026-11-22). */
export const MATERIAL_WHEN = "On acceptance, for your materials, to secure them and your dates";

/**
 * The material deposit with the material-first words (2026-11-06). `cash` (nothing on the quote carries HST) pays every
 * stage in cash, as `PRESETS.cash` does, so it never asks for an e-transfer.
 */
export function materialFirstSchedule(cash: boolean): PaymentSchedule {
  const s = PRESETS.materials.schedule();
  return {
    preset: "materials",
    round: s.round,
    stages: s.stages.map((x, i) => ({
      ...x,
      when: i === 0 ? MATERIAL_FIRST_WHEN : x.when,
      pay: cash ? (i === 0 || x.part.kind === "topUp" ? "cash" : "cashOnsite") : x.pay,
    })),
  };
}

/**
 * Whether options are paid in cash (2026-11-05, the HST rule): something is priced and nothing priced carries HST.
 * With no HST "the suggested payment method should never be e-transfer. and only cash".
 */
export function isCash(options: { lines: LineInput[]; showHst: boolean }[]): boolean {
  const priced = options.map((o) => ({ showHst: o.showHst, lines: o.lines.filter((l) => isPriced(l) && l.include) }));
  return priced.some((o) => o.lines.length > 0) && !priced.some((o) => o.lines.some((l) => chargesHst(l, o.showHst)));
}

/** The same from the facts frozen on a copy (2026-11-26), for the combined schedule at acceptance. */
export const cashFromFacts = (facts: Pick<ScheduleFacts, "priced" | "taxed">[]): boolean => facts.some((f) => f.priced) && !facts.some((f) => f.taxed);

/**
 * How each payment is paid follows the option (Albert, 2026-11-30: "Cash wording selections should be auto applied when
 * the option is already cash/or not"). On a cash option: the deposit (the first payment and its top-ups) in cash at the
 * showroom, every later payment in cash to the PM on site; a payment said to be in store stays in store after the
 * deposit. On any other option the cash words go back to the preset's own for that payment, else e-transfer for the
 * deposit and the PM on site after it. A lone payment on completion counts as a later one. A schedule kept against the
 * HST rule on purpose (`override`) is left as it is. A schedule saved as the old Cash preset reads as 35 / 35 / 30.
 * Every reader of a schedule goes through this: `optionPlan()`, `combinedPlan()`, `acceptPlan()` and `scheduleFor()`.
 */
export function payFollowsHst(s: PaymentSchedule, cash: boolean): PaymentSchedule {
  if (s.override) return s;
  const preset: PresetKey = s.preset === "cash" ? "35-35-30" : s.preset;
  const own = preset !== "custom" ? PRESETS[preset].schedule().stages : [];
  // The first payment is the deposit, unless it is the one payment and it is due on completion.
  let depositEnd = s.stages.length === 1 && (s.stages[0].when === WHEN.completion || s.stages[0].when === CASH_FINAL_WHEN) ? -1 : 0;
  while (depositEnd >= 0 && s.stages[depositEnd + 1]?.part.kind === "topUp") depositEnd++;
  const last = s.stages.length - 1;
  const stages = s.stages.map((x, i): ScheduleStage => {
    const deposit = i <= depositEnd;
    // The last payment's words (2026-11-30): "Upon project completion" in cash, the 48-hour window otherwise.
    const when = i !== last ? x.when : cash && x.when === WHEN.completion ? CASH_FINAL_WHEN : !cash && x.when === CASH_FINAL_WHEN ? WHEN.completion : x.when;
    let pay: PayHow = x.pay;
    if (cash) pay = deposit ? "cash" : x.pay === "instore" || x.pay === "cash" ? x.pay : "cashOnsite";
    else if (x.pay === "cash" || x.pay === "cashOnsite") {
      const mine = own[i] && own[i].part.kind === x.part.kind ? own[i].pay : undefined;
      pay = mine !== undefined && mine !== "cash" && mine !== "cashOnsite" ? mine : deposit ? "etransfer" : "onsite";
    }
    return pay === x.pay && when === x.when ? x : { ...x, pay, when };
  });
  const same = preset === s.preset && stages.every((x, i) => x === s.stages[i]);
  return same ? s : { ...s, preset, stages };
}

/** The pay choices a stage may take on an option (2026-11-30): cash ones on a cash option, the others otherwise. */
export const payChoices = (cash: boolean): Exclude<PayHow, null>[] => (cash ? ["cash", "cashOnsite", "instore"] : ["etransfer", "onsite", "instore"]);

/**
 * Whether the material on any option costs at least the 35% deposit (2026-11-06): `materialsDeposit()` (the material,
 * after the discount, with its HST) against 35% of that option's total.
 */
export function materialFirst(options: { lines: LineInput[]; showHst: boolean; discountRate?: number }[]): boolean {
  return options.some((o) => {
    const rate = o.discountRate ?? 0;
    const total = optionTotals(o.lines, rate, o.showHst).total;
    const m = materialsDeposit(o.lines, rate, o.showHst);
    return total > 0 && m > 0 && m >= total * PAYMENT_SPLIT - 0.005;
  });
}

/** How a stage is paid, in the customer's words. Never says why. */
export const payWords = (pay: PayHow): string | null =>
  pay === "etransfer"
    ? "by e-transfer"
    : pay === "onsite"
      ? "handed to your project manager on site"
      : pay === "instore"
        ? "paid in store"
        : pay === "cash"
          ? "in cash at our showroom"
          : pay === "cashOnsite"
            ? "in cash, handed to your project manager on site"
            : null;

/** How a stage is paid, in the editor's short words. */
export const PAY_LABELS: Record<Exclude<PayHow, null>, string> = {
  etransfer: "By e-transfer",
  onsite: "To the PM on site",
  instore: "In store",
  cash: "Cash at the showroom",
  cashOnsite: "Cash to the PM on site",
};

/**
 * Whether the material deposit fits: some material on the quote is billed with HST while some priced work carries
 * none. A quote taxed throughout, or with no HST at all (that one is paid in cash, 2026-11-05), never gets it.
 */
export function suggestsMaterialDeposit(lines: LineInput[], showHst: boolean): boolean {
  const priced = lines.filter((l) => isPriced(l) && l.include);
  if (!priced.some((l) => sectionOf(l) === "Materials" && !l.notMaterial && chargesHst(l, showHst))) return false;
  return priced.some((l) => !chargesHst(l, showHst));
}

/** The schedule the HST rules alone give (2026-11-05), before the material-first rule; what `scheduleFlags()` checks. */
function hstSchedule(options: { lines: LineInput[]; showHst: boolean }[]): PaymentSchedule {
  // No HST: 35 / 35 / 30 with the cash words (2026-11-30; the Cash preset until then).
  if (isCash(options)) return payFollowsHst(defaultSchedule(), true);
  if (options.some((o) => suggestsMaterialDeposit(o.lines, o.showHst))) return PRESETS.materials.schedule();
  return defaultSchedule();
}

/**
 * The schedule a version gets when it has none of its own (Albert, 2026-11-05). Every option on it is looked at:
 * nothing priced on any of them carries HST → cash (`PRESETS.cash`); some option bills HST on its material while other
 * work carries none → the material first (`PRESETS.materials`); otherwise 35 / 35 / 30 with the deposit by e-transfer.
 * Since 2026-11-06, an option whose material costs the 35% deposit or more puts the material first whatever the HST
 * (`materialFirstSchedule()`, in cash when nothing carries HST). Staff can still pick any schedule in the editor, which
 * then stays.
 */
export function autoSchedule(options: { lines: LineInput[]; showHst: boolean; discountRate?: number }[]): PaymentSchedule {
  const byHst = hstSchedule(options);
  if (materialFirst(options)) return materialFirstSchedule(isCash(options));
  return byHst;
}

/** Why the automatic schedule is what it is, in the editor's words (2026-11-06). */
export function autoReason(auto: PaymentSchedule): string {
  if (auto.preset === "materials" && auto.stages[0]?.when === MATERIAL_FIRST_WHEN)
    return auto.stages[0].pay === "cash"
      ? "The material costs the 35% deposit or more, so purchasing it is required first, in cash: nothing on this quote carries HST."
      : "The material costs the 35% deposit or more, so purchasing it is required first, by e-transfer, then the rest of a 35% deposit in store if it falls short. The final payment is 20%.";
  if (auto.stages[0]?.pay === "cash") return "Nothing on this quote carries HST, so it is paid in cash: the deposit at the showroom, the rest to the PM on site.";
  if (auto.preset === "materials") return "HST is on the material only, so the material comes first by e-transfer, then the rest of a 35% deposit in store. The final payment is 20%.";
  return "Automatic: 35 / 35 / 30, the deposit by e-transfer.";
}

/**
 * Where a schedule goes against the HST rules (Albert, 2026-11-05: "it should FLAG us if the payment plan picked goes
 * against the rules for both"), said to staff; empty means it follows them. A flag never stops a save or a send.
 * - nothing on the quote carries HST: no stage may be paid by e-transfer (cash only);
 * - HST on the material only: the first stage is the material, and when the material comes to under 35% of an option's
 *   total, a stage right after it brings the deposit up to 35% (the rest, in store).
 * `options` carry their names and discount for the money: the material's share is `materialsDeposit()` over the total.
 */
export function scheduleFlags(s: PaymentSchedule, options: { name: string; lines: LineInput[]; showHst: boolean; discountRate: number }[]): string[] {
  return s.override ? [] : ruleBreaks(s, options);
}

const nameList = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * What a schedule goes against, whether or not it was kept anyway (2026-11-26): the editor shows these with the
 * override; `scheduleFlags()` is these unless the schedule is overridden. Each names the option it is about and why
 * (Albert, same day: "Why is this happening? … Can we clarify why").
 */
export function ruleBreaks(s: PaymentSchedule, options: { name: string; lines: LineInput[]; showHst: boolean; discountRate: number }[]): string[] {
  const auto = hstSchedule(options);
  const out: string[] = [];
  const named = (os: typeof options) => nameList(os.map((o) => `"${o.name || "an option"}"`));
  if (isCash(options)) {
    const et = s.stages.filter((x) => x.pay === "etransfer").map((x) => x.label || "a payment");
    if (et.length)
      out.push(`${named(options)}: nothing carries HST, so the rule is to be paid in cash, but ${et.join(" and ")} ${et.length === 1 ? "is" : "are"} set to e-transfer.`);
  }
  if (auto.preset === "materials") {
    const materialOnly = options.filter((o) => suggestsMaterialDeposit(o.lines, o.showHst));
    if (s.stages[0]?.part.kind !== "materials")
      out.push(
        `${named(materialOnly)}: HST is charged on the material only (the work carries none), so the rule is to take the material deposit first. This schedule starts with ${s.stages[0]?.label || "another payment"} instead.`,
      );
    else if (s.stages[1]?.part.kind !== "topUp") {
      for (const o of options) {
        const total = optionTotals(o.lines, o.discountRate, o.showHst).total;
        const m = materialsDeposit(o.lines, o.discountRate, o.showHst);
        if (total > 0 && m < total * 0.35 - 0.005)
          out.push(`On ${o.name || "an option"} the material is ${Math.round((m / total) * 100)}% of the total, under 35%, and no payment after it brings the deposit up to 35% in store.`);
      }
    }
  }
  return out;
}

/* ---------- per option, and the combined schedule (Albert, 2026-11-26) ---------- */

/**
 * What the automatic schedule needs to know about one option, frozen on the customer copy (2026-11-26) so the
 * combined schedule can be worked out at acceptance on the options actually chosen: whether anything is priced,
 * whether anything carries HST, whether HST is on the material only (`suggestsMaterialDeposit()`), the material
 * deposit (`materialsDeposit()`) and the option's total, both with HST.
 */
export type ScheduleFacts = { priced: boolean; taxed: boolean; materialHst: boolean; material: number; total: number };

export function scheduleFacts(o: { lines: LineInput[]; showHst: boolean; discountRate?: number }): ScheduleFacts {
  const rate = o.discountRate ?? 0;
  const priced = o.lines.filter((l) => isPriced(l) && l.include);
  return {
    priced: priced.length > 0,
    taxed: priced.some((l) => chargesHst(l, o.showHst)),
    materialHst: suggestsMaterialDeposit(o.lines, o.showHst),
    material: materialsDeposit(o.lines, rate, o.showHst),
    total: optionTotals(o.lines, rate, o.showHst).total,
  };
}

/**
 * The automatic schedule for options taken together, from their facts (2026-11-26): the same rules as `autoSchedule()`
 * on the whole. Nothing priced carries HST → cash; HST on the material only on any of them → the material deposit;
 * the material together costing 35% of the total together or more → the material first; else 35 / 35 / 30.
 */
export function autoFromFacts(facts: ScheduleFacts[]): PaymentSchedule {
  const anything = facts.some((f) => f.priced);
  const cash = anything && !facts.some((f) => f.taxed);
  const material = facts.reduce((a, f) => a + f.material, 0);
  const total = facts.reduce((a, f) => a + f.total, 0);
  if (total > 0 && material > 0 && material >= total * PAYMENT_SPLIT - 0.005) return materialFirstSchedule(cash);
  if (cash) return payFollowsHst(defaultSchedule(), true);
  if (facts.some((f) => f.materialHst)) return PRESETS.materials.schedule();
  return defaultSchedule();
}

/**
 * One option's schedule (Albert, 2026-11-26: "The payment schedule for option: _____ should always stay with that option
 * and not change the others"): its own, else the version-wide one a version saved before then carries, else the
 * automatic one for that option alone.
 */
export const optionPlan = (version: PaymentSchedule | null | undefined, own: PaymentSchedule | null | undefined, o: { lines: LineInput[]; showHst: boolean; discountRate?: number }): PaymentSchedule =>
  payFollowsHst(own ?? version ?? autoSchedule([o]), isCash([o]));

/** The combined schedule (2026-11-26) for options taken together: the version's own combined one, else automatic on them. */
export const combinedPlan = (combined: PaymentSchedule | null | undefined, options: { lines: LineInput[]; showHst: boolean; discountRate?: number }[]): PaymentSchedule =>
  payFollowsHst(combined ?? autoFromFacts(options.map(scheduleFacts)), isCash(options));

/**
 * The schedule a customer pays when accepting (2026-11-26), and its stages as frozen for `restageAmounts()`. One option:
 * its own schedule and stages, exactly as it was sent. Two or more: the combined schedule (the version's, else automatic
 * on the options chosen), its material stage the chosen options' material added up. A copy frozen before then (no
 * `plan` on its options) keeps the old way: the version's one schedule, its stages added up place by place.
 */
export function acceptPlan<S extends { amount: number | null; when?: string }>(
  picks: { plan?: PaymentSchedule; planFacts?: ScheduleFacts; stages: S[] }[],
  combined: PaymentSchedule | null | undefined,
  legacy: PaymentSchedule | null | undefined,
): { schedule: PaymentSchedule; frozen: { amount: number | null; when?: string }[] } {
  const fresh = picks.length > 0 && picks.every((p) => p.plan && p.planFacts);
  if (fresh && picks.length === 1) return { schedule: picks[0].plan!, frozen: picks[0].stages };
  if (fresh) {
    const facts = picks.map((p) => p.planFacts!);
    const schedule = payFollowsHst(combined ?? autoFromFacts(facts), cashFromFacts(facts));
    const material = Math.round(picks.reduce((a, p) => a + p.planFacts!.material, 0) * 100) / 100;
    return { schedule, frozen: schedule.stages.map((s) => ({ amount: s.part.kind === "materials" ? material : null, when: s.when })) };
  }
  const [first, ...rest] = picks.map((p) => p.stages);
  const frozen = (first ?? []).map((st, i) => ({ ...st, amount: st.amount === null ? null : Math.round((st.amount + rest.reduce((a, x) => a + (x[i]?.amount ?? 0), 0)) * 100) / 100 }));
  // A copy sent before 2026-11-26 is paid as it was shown: never rounded.
  return { schedule: legacy ?? exactDefault(), frozen };
}

/** 35 / 35 / 30 to the cent, as every copy frozen before rounding (2026-11-26) was worked out. */
const exactDefault = (): PaymentSchedule => ({ ...defaultSchedule(), round: undefined });

/**
 * `acceptPlan()` in dollars on the accepted total (add-ons included): what the Accept panel shows as the customer picks,
 * and what the acceptance records. A copy frozen before schedules existed has the default's three stages; a schedule
 * that doesn't line up with what was frozen is restaged as the default.
 */
export function acceptStages<S extends { amount: number | null; when?: string }>(
  picks: { plan?: PaymentSchedule; planFacts?: ScheduleFacts; stages: S[] }[],
  combined: PaymentSchedule | null | undefined,
  legacy: PaymentSchedule | null | undefined,
  total: number,
): { stages: StageAmount[]; frozen: { amount: number | null; when?: string }[] } {
  const { schedule, frozen } = acceptPlan(picks, combined, legacy);
  return { stages: restageAmounts(schedule.stages.length === frozen.length ? schedule : exactDefault(), frozen, total), frozen };
}

/** The schedule that applies: the version's own, else the automatic one. */
export const scheduleFor = (schedule: PaymentSchedule | null | undefined, options: { lines: LineInput[]; showHst: boolean; discountRate?: number }[]): PaymentSchedule =>
  payFollowsHst(schedule ?? autoSchedule(options), isCash(options));

/**
 * Whether a stage is shown to anyone (2026-11-05): a top-up the material already covered, or a material deposit on an
 * option with no material, comes to nothing and is left out of every page, PDF, email and text. It stays in the stored
 * stages, so restaging lines up.
 */
export const shownStage = (s: { kind: string; amount: number | null }) => !((s.kind === "topUp" || s.kind === "upTo" || s.kind === "materials") && s.amount !== null && Math.abs(s.amount) < 0.005);

/**
 * How many of the shown stages, from the first, make up the deposit (2026-11-26): the first and any top-ups right
 * after it. 1 = a deposit of one part; 2 or more = a deposit paid in parts the same day, shown together.
 */
/**
 * A plan with nothing up front (2026-11-28): its first payment is due on completion, as the "Paid on completion" preset
 * makes it. There is then no deposit: the customer's words say nothing is due until the work is done, and the app sends
 * no automatic payment message (src/lib/projects/request.ts).
 */
export const paidOnCompletion = (stages: { when: string }[]) => stages.length > 0 && /complet/i.test(stages[0].when);

export function depositSplit(shown: { kind: string }[]): number {
  if (!shown.length) return 0;
  let n = 1;
  while (shown[n]?.kind === "topUp") n++;
  return n;
}

/**
 * "+ Add a payment" (Albert, 2026-11-28; vault 05_decisions/2026-11-28-quote-added-payment-follows-paid-so-far): the
 * stages with one more payment put in just before the balance. On a schedule whose payments are "paid so far" rows (an
 * `upTo`, as the material deposit's second payment is), the new one is too: it takes the last row's target, so the final
 * stays where it was (20%), and that row moves halfway between the targets either side of it, rounded to 5% (35 / 80
 * becomes 35 / 60 / 80). With no room between them, the new row goes halfway from the last target to 100%. A schedule
 * of plain shares (35 / 35 / 30) gets a 10% share, as before. Before then every added payment was a share, and on a
 * material deposit a share is a percent of what is left after the material, not of the total: typed as 80 meaning
 * "80% paid", it took the whole balance and left the final at $0.
 */
export function withAddedStage(stages: ScheduleStage[]): ScheduleStage[] {
  const at = stages.length - 1;
  const label = `Payment ${at + 1}`;
  const before = stages.slice(0, at);
  const running = (p: StagePart) => p.kind === "topUp" || p.kind === "upTo";
  const lastRun = before.map((x) => x.part).findLastIndex(running);
  if (lastRun < 0 || !before.some((x) => x.part.kind === "upTo"))
    return [...before, { label, when: "", part: { kind: "share", pct: 10 }, pay: null }, stages[at]];
  const target = (before[lastRun].part as { pct: number }).pct;
  const pay = before[lastRun].pay;
  const prior = before.slice(0, lastRun).map((x) => x.part).findLast(running) as { pct: number } | undefined;
  const mid = Math.round(((prior?.pct ?? 0) + target) / 2 / 5) * 5;
  if (before[lastRun].part.kind === "upTo" && mid > (prior?.pct ?? 0) && mid < target) {
    const moved = before.map((x, k) => (k === lastRun ? { ...x, part: { kind: "upTo" as const, pct: mid }, reset: x.reset ?? x.part } : x));
    return [...moved, { label, when: "", part: { kind: "upTo", pct: target }, pay }, stages[at]];
  }
  const next = Math.min(95, Math.round((target + 100) / 2 / 5) * 5);
  if (next <= target) return [...before, { label, when: "", part: { kind: "share", pct: 10 }, pay: null }, stages[at]];
  return [...before, { label, when: "", part: { kind: "upTo", pct: next }, pay }, stages[at]];
}

/**
 * Whether a share on this schedule is a percent of what is left rather than of the total (2026-11-28): it is whenever a
 * stage is fixed dollars or the material, which come off the total first (`restageAmounts()` in src/lib/calc.ts).
 */
export const shareOfRest = (stages: ScheduleStage[]) => stages.some((x) => x.part.kind === "materials" || x.part.kind === "amount");

/* ---------- checking and reading ---------- */

/** What is wrong with a schedule, said to staff; empty means it may be saved and sent. */
export function scheduleProblems(s: PaymentSchedule): string[] {
  const out: string[] = [];
  const n = s.stages.length;
  if (n === 0) return ["The payment schedule has no stages."];
  if (n > MAX_STAGES) out.push(`A payment schedule has at most ${MAX_STAGES} stages.`);
  if (s.stages[n - 1].part.kind !== "balance") out.push("The last payment is always the balance.");
  if (s.stages.slice(0, -1).some((x) => x.part.kind === "balance")) out.push("Only the last payment can be the balance.");
  if (s.stages.slice(1).some((x) => x.part.kind === "materials")) out.push("Only the deposit can be the material.");
  const shares = s.stages.flatMap((x) => (x.part.kind === "share" ? [x.part.pct] : []));
  if (shares.some((p) => !(p > 0) || p >= 100)) out.push("Each share is more than 0% and less than 100%.");
  const ofTotal = s.stages.flatMap((x) => (x.part.kind === "topUp" || x.part.kind === "ofTotal" || x.part.kind === "upTo" ? [x.part.pct] : []));
  if (ofTotal.some((p) => !(p > 0) || p >= 100)) out.push("Each percent of the total is more than 0% and less than 100%.");
  if (shares.reduce((a, b) => a + b, 0) >= 100) out.push("The shares add up to 100% or more, which leaves nothing for the balance.");
  if (s.stages.some((x) => x.part.kind === "amount" && !(x.part.amount >= 0))) out.push("A fixed payment can't be negative.");
  if (s.stages.some((x) => !x.label.trim())) out.push("Every payment needs a name.");
  return out;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const PRESET_KEYS: readonly PresetKey[] = ["35-35-30", "25-25-25-25", "50-50", "full", "completion", "materials", "cash", "custom"];

function readPart(raw: unknown): StagePart | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (r.kind === "share") {
    const pct = num(r.pct);
    return pct === null ? null : { kind: "share", pct: Math.round(pct * 100) / 100 };
  }
  if (r.kind === "amount") {
    const amount = num(r.amount);
    return amount === null ? null : { kind: "amount", amount: Math.round(amount * 100) / 100 };
  }
  if (r.kind === "topUp" || r.kind === "ofTotal" || r.kind === "upTo") {
    const pct = num(r.pct);
    return pct === null ? null : { kind: r.kind, pct: Math.round(pct * 100) / 100 };
  }
  if (r.kind === "materials" || r.kind === "balance") return { kind: r.kind };
  return null;
}

/**
 * A schedule as the server will trust it, from the browser or from Airtable: types checked, sizes
 * capped, unknown keys dropped. Anything unreadable is null, which means the default; a readable one
 * that fails `scheduleProblems` is returned as is, for the editor to say what is wrong.
 */
export function cleanSchedule(raw: unknown): PaymentSchedule | null {
  if (typeof raw === "string") {
    if (!raw.trim()) return null;
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.stages)) return null;
  const stages: ScheduleStage[] = [];
  for (const x of r.stages.slice(0, MAX_STAGES)) {
    const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const part = readPart(s.part);
    if (!part) return null;
    const reset = s.reset ? readPart(s.reset) : null;
    stages.push({ label: text(s.label, 40), when: text(s.when, 120), part, pay: PAY_HOWS.includes(s.pay as Exclude<PayHow, null>) ? (s.pay as PayHow) : null, ...(reset ? { reset } : {}) });
  }
  if (stages.length === 0) return null;
  // Rounded to $50 unless it says otherwise (2026-11-26), so a schedule stored before then rounds too once it is sent again.
  const round = typeof r.round === "number" && Number.isFinite(r.round) && r.round >= 0 && r.round <= 1000 ? r.round : PAYMENT_ROUND;
  return { preset: PRESET_KEYS.includes(r.preset as PresetKey) ? (r.preset as PresetKey) : "custom", stages, round, ...(r.override === true ? { override: true } : {}) };
}

/**
 * What goes into Quote Versions → Payment Schedule: null for none, so an untouched quote stays blank and follows
 * `autoSchedule()`. Since 2026-11-05 a schedule picked in the editor is stored even when it is 35 / 35 / 30, since
 * blank no longer means that.
 */
export function scheduleField(s: PaymentSchedule | null | undefined): string | null {
  if (!s) return null;
  return JSON.stringify({ preset: s.preset, stages: s.stages, ...(s.round !== undefined ? { round: s.round } : {}), ...(s.override ? { override: true } : {}) });
}

/**
 * The combined schedule (2026-11-26), kept in the same Quote Versions → Payment Schedule field under `combined`, so a
 * version saved before then reads as having none. Null = automatic on the options chosen.
 */
export function cleanCombined(raw: unknown): PaymentSchedule | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const r = JSON.parse(raw) as Record<string, unknown> | null;
    return r && typeof r === "object" ? cleanSchedule(r.combined) : null;
  } catch {
    return null;
  }
}

/** What goes into Quote Versions → Payment Schedule (2026-11-26): the version-wide schedule, if any, and the combined one. */
export function versionScheduleField(s: PaymentSchedule | null | undefined, combined: PaymentSchedule | null | undefined): string | null {
  if (!s && !combined) return null;
  const one = (x: PaymentSchedule) => ({ preset: x.preset, stages: x.stages, ...(x.round !== undefined ? { round: x.round } : {}), ...(x.override ? { override: true } : {}) });
  return JSON.stringify({ ...(s ? one(s) : {}), ...(combined ? { combined: one(combined) } : {}) });
}

/** The same schedule, blank (automatic) only matching blank. */
export const sameSchedule = (a: PaymentSchedule | null | undefined, b: PaymentSchedule | null | undefined) =>
  JSON.stringify(a?.stages ?? null) === JSON.stringify(b?.stages ?? null) && !!a?.override === !!b?.override;

/** The deposit's share, for words like "35% deposit"; null when the deposit is the material or a fixed amount. */
export const depositPct = (s: PaymentSchedule): number | null => (s.stages[0]?.part.kind === "share" ? s.stages[0].part.pct : null);

/**
 * The schedule of a change after acceptance since 2026-10-30 (Albert: "just readjust it entirely… It should be on
 * the whole balance of the accepted quotes"; vault 05_decisions/2026-10-30-quote-contract-from-any-version): the
 * contract's own stages restaged on the new total. A share stays a share, a material deposit the material, a fixed
 * amount its amount, and the last stage is the balance. What has already been received counts toward it, on the
 * invoice or receipt. Staff can still edit it before sending.
 */
export function restagedSchedule(stages: { label: string; when: string; pay: PayHow; kind: string; pct: number | null; amount: number | null; target?: number | null }[]): PaymentSchedule {
  const last = stages.length - 1;
  return {
    preset: "custom",
    stages: stages.map((s, i) => ({
      label: s.label,
      when: s.when,
      pay: s.pay,
      part:
        i === last
          ? { kind: "balance" as const }
          : s.kind === "share" && s.pct !== null
            ? { kind: "share" as const, pct: s.pct }
            : s.kind === "materials"
              ? { kind: "materials" as const }
              : (s.kind === "topUp" || s.kind === "ofTotal" || s.kind === "upTo") && (s.target ?? s.pct) !== null
                ? { kind: s.kind, pct: (s.target ?? s.pct)! }
                : { kind: "amount" as const, amount: s.amount ?? 0 },
    })),
  };
}

/**
 * Before 2026-10-30, the schedule of a change after acceptance (Albert, 2026-10-27: the difference goes into the final
 * payment): every stage already agreed keeps its dollars, and the last stage is the balance, so a
 * change up or down lands on the final payment only. Staff can still edit it before sending.
 */
export function fixedSchedule(stages: { label: string; when: string; pay: PayHow; amount: number | null }[]): PaymentSchedule {
  const last = stages.length - 1;
  return {
    preset: "custom",
    stages: stages.map((s, i) => ({ label: s.label, when: s.when, pay: s.pay, part: i === last ? { kind: "balance" as const } : { kind: "amount" as const, amount: s.amount ?? 0 } })),
  };
}

