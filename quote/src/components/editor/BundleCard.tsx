"use client";

import { useMemo, useState } from "react";
import { optionTotals } from "@/lib/calc";
import { money } from "@/lib/format";
import { bundleTaken, type BundleDiscount } from "@/lib/pricing/bundle";
import { partKey } from "@/lib/quotes/scope";
import { BundleRules } from "./BundleRules";
import { firstPicks, PartPicks, type PlanOption } from "./CombinedPlan";

/**
 * The bundle discount's own card (Albert, 2026-11-30: "put the combination discount as a separate card"; vault
 * 05_decisions/2026-11-30-quote-bundle-discount-own-card), under Combined options: the rules (`BundleRules`) and, with
 * its own ticks, which one a combination gets, what it comes to and the margin. Closed until opened; its header says what
 * is set. Shown only with two or more Parts. How it works is src/lib/pricing/bundle.ts.
 */
export function BundleCard({
  options,
  discountRate,
  bundle,
  measured,
  onChange,
}: {
  options: PlanOption[];
  discountRate: number;
  bundle: BundleDiscount | null;
  measured: boolean;
  onChange: (next: BundleDiscount | null) => void;
}) {
  const parts = useMemo(() => [...new Set(options.map((o) => partKey(o)))], [options]);
  const [picks, setPicks] = useState<string[]>(() => firstPicks(options, parts));
  if (parts.length < 2) return null;

  const chosen = options.filter((o) => picks.includes(o.id));
  const totalsOf = (o: PlanOption) => optionTotals(o.lines, discountRate, o.showHst);
  const taken = measured ? bundleTaken(bundle, chosen.map((o) => ({ part: partKey(o), ref: o.id, subtotal: totalsOf(o).subtotal, hst: totalsOf(o).hst, hstAll: o.showHst }))) : null;
  const listTotal = chosen.reduce((a, o) => a + totalsOf(o).total, 0);
  const sub0 = chosen.reduce((a, o) => a + totalsOf(o).subtotal, 0);
  const cost = chosen.reduce((a, o) => a + totalsOf(o).cost, 0);
  const marginAt = (s: number) => (s > 0 ? ((s - cost) / s) * 100 : null);
  const preview =
    new Set(chosen.map((o) => partKey(o))).size < 2
      ? null
      : { match: taken?.match ?? null, total: listTotal, after: taken ? listTotal - taken.money.amount - taken.money.hstOff : listTotal, margin: marginAt(sub0), marginAfter: marginAt(sub0 - (taken?.money.amount ?? 0)) };

  // What the header says is set: the default and how many combinations, or nothing yet.
  const set = [bundle?.any ? `${money(bundle.any)} default` : null, bundle?.rules.length ? `${bundle.rules.length} combination${bundle.rules.length === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ");

  return (
    <details className="card ed-bundle-card" open={Boolean(bundle)}>
      <summary className="card-h">
        <span className="ed-bundle-card-t">
          Bundle discount
          <span className="faint">{set ? `${set}${measured ? "" : ", not on a preliminary"}` : "None set: money off when they take two or more areas together"}</span>
        </span>
        <span className="ed-bundle-card-note">For the whole project</span>
      </summary>
      <div className="card-b">
        <BundleRules parts={parts} options={options.map((o) => ({ id: o.id, name: o.name, part: partKey(o) }))} bundle={bundle} measured={measured} preview={preview} onChange={onChange}>
          <p className="note">Tick a combination to see which bundle discount it gets.</p>
          <PartPicks name="bundle" options={options} parts={parts} picks={picks} onPicks={setPicks} discountRate={discountRate} />
        </BundleRules>
      </div>
    </details>
  );
}
