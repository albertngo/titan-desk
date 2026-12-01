"use client";

import { useMemo, useState } from "react";
import { optionTotals, type LineInput } from "@/lib/calc";
import { money } from "@/lib/format";
import { acceptStages, autoFromFacts, cashFromFacts, payFollowsHst, PRESETS, ruleBreaks, scheduleFacts, type PaymentSchedule, type PresetKey } from "@/lib/pricing/schedule";
import { partKey, scheduleLines } from "@/lib/quotes/scope";
import type { Part, Scope } from "@/lib/quotes/types";
import type { EditorLine } from "@/lib/editor/model";
import { ScheduleEditor } from "./ScheduleEditor";
import { bundleTaken, type BundleDiscount } from "@/lib/pricing/bundle";

export type PlanOption = { id: string; name: string; recommended: boolean; part?: Part; scope?: Scope | null; lines: (LineInput & { sourceKind: EditorLine["sourceKind"] })[]; showHst: boolean };

/**
 * The combined schedule (Albert, 2026-11-26: "preview this with a panel below the customer terms. Where it will let me
 * select the multiple options as if the client is going to accept them. And then let me choose a payment plan based on
 * that combination"). Tick one option per Part, as the customer would, and see what they would pay for them together.
 * The schedule picked here is saved on the version (`combined`) and used whenever two or more options are accepted,
 * worked out on the ones actually chosen; left automatic, it is the material deposit rules on those options together.
 * It never changes an option's own schedule (that is the "Payment schedule for option" above).
 */
export function CombinedPlan({
  options,
  discountRate,
  combined,
  onChange,
  bundle = null,
  measured = true,
}: {
  options: PlanOption[];
  discountRate: number;
  combined: PaymentSchedule | null;
  onChange: (next: PaymentSchedule | null) => void;
  /** The bundle discount (2026-11-30): set in its own card (BundleCard.tsx), taken off this total and schedule too. */
  bundle?: BundleDiscount | null;
  measured?: boolean;
}) {
  const parts = useMemo(() => [...new Set(options.map((o) => partKey(o)))], [options]);
  const [picks, setPicks] = useState<string[]>(() => firstPicks(options, parts));
  const chosen = options.filter((o) => picks.includes(o.id));
  // Stairs never count as material (2026-11-26).
  const facts = chosen.map((o) => scheduleFacts({ lines: scheduleLines(o), showHst: o.showHst, discountRate }));
  const totalsOf = (o: PlanOption) => optionTotals(o.lines, discountRate, o.showHst);
  const listTotal = chosen.reduce((a, o) => a + totalsOf(o).total, 0);
  // The bundle discount on these picks (2026-11-30), exactly as the customer's Accept would take it; never on a preliminary.
  const taken = measured ? bundleTaken(bundle, chosen.map((o) => ({ part: partKey(o), ref: o.id, subtotal: totalsOf(o).subtotal, hst: totalsOf(o).hst, hstAll: o.showHst }))) : null;
  const total = taken ? listTotal - taken.money.amount - taken.money.hstOff : listTotal;
  const material = facts.reduce((a, f) => a + f.material, 0);
  const auto = autoFromFacts(facts);
  const plan = payFollowsHst(combined ?? auto, cashFromFacts(facts));
  const amounts = chosen.length > 1 ? acceptStages(chosen.map((o, i) => ({ plan, planFacts: facts[i], stages: [] })), plan, null, total).stages : [];
  const flags = chosen.length > 1 ? ruleBreaks(plan, chosen.map((o) => ({ name: o.name, lines: scheduleLines(o), showHst: o.showHst, discountRate }))) : [];

  if (options.length < 2) return null;
  return (
    <details className="card ed-combined">
      <summary className="card-h">
        <span className="ed-combined-t">
          Combined payment schedule
          <span className="faint">
            {combined ? `${PRESETS[combined.preset as Exclude<PresetKey, "custom">]?.name ?? "Custom"}, picked by hand` : "Automatic on what they choose"}
          </span>
        </span>
        <span className="ed-combined-note">Not for one option</span>
      </summary>
      <div className="card-b">
        <p className="note">Tick the options as if the customer is accepting them together. The schedule below is what they would pay for that combination.</p>
        <PartPicks name="combined" options={options} parts={parts} picks={picks} onPicks={setPicks} discountRate={discountRate} />
        {chosen.length < 2 ? (
          <p className="note">Pick two or more options to see their combined schedule. One option alone pays by its own.</p>
        ) : (
          <>
            <p className="ed-combined-sum">
              Together: <b>{money(total)}</b> with HST{taken ? <>, after the bundle discount</> : null}{material > 0 ? <>, of which material <b>{money(material)}</b></> : null}
            </p>
            <ScheduleEditor
              title="Combined payment schedule"
              pickIsOverride
              schedule={combined}
              auto={auto}
              cash={cashFromFacts(facts)}
              flags={flags}
              onChange={onChange}
              amounts={amounts}
              autoTip="Automatic: worked out on whichever options the customer accepts together, the material first when it is due."
            />
          </>
        )}
      </div>
    </details>
  );
}

/** What starts ticked: the recommended option of each Part, else its first. */
export function firstPicks(options: PlanOption[], parts: string[]): string[] {
  return parts.flatMap((p) => {
    const mine = options.filter((o) => partKey(o) === p);
    const first = mine.find((o) => o.recommended) ?? mine[0];
    return first ? [first.id] : [];
  });
}

/** One option per Part, as the customer would pick them, or None for a Part (2026-11-26; shared with BundleCard, 2026-11-30). */
export function PartPicks({ name, options, parts, picks, onPicks, discountRate }: { name: string; options: PlanOption[]; parts: string[]; picks: string[]; onPicks: (next: string[]) => void; discountRate: number }) {
  return (
    <div className="ed-combined-picks">
      {parts.map((p) => {
        const mine = options.filter((o) => partKey(o) === p);
        const current = mine.find((o) => picks.includes(o.id))?.id ?? null;
        const choose = (id: string | null) => onPicks([...picks.filter((x) => !mine.some((o) => o.id === x)), ...(id ? [id] : [])]);
        return (
          <fieldset key={p}>
            <legend>{p}</legend>
            {mine.map((o) => (
              <label key={o.id} className="check-in">
                <input type="radio" name={`${name}-${p}`} checked={current === o.id} onChange={() => choose(o.id)} />
                <span>{o.name || "Unnamed option"}</span>
                <span className="faint">{money(optionTotals(o.lines, discountRate, o.showHst).total)}</span>
              </label>
            ))}
            {parts.length > 1 && (
              <label className="check-in">
                <input type="radio" name={`${name}-${p}`} checked={current === null} onChange={() => choose(null)} />
                <span className="faint">None</span>
              </label>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
