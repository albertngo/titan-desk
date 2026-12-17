"use client";

import { AreaBox } from "./AreaBox";
import { areaGroups } from "@/lib/quotes/scope";
import { useMemo, useRef, useState } from "react";
import { money } from "@/lib/format";
import { acceptPlan, acceptStages, depositSplit, shownStage, type PayHow } from "@/lib/pricing/schedule";
import { DepositParts } from "@/components/DepositParts";
import { useFollowViewed, useViewReport } from "@/components/ViewedOptions";
import { BUNDLE_LABEL, bundleTaken } from "@/lib/pricing/bundle";
import { offeredBundle, hstOn, hstWhere, leadPrice, optionNo, optionTitle, partKeys, partOf, partWords, rangeText, stageNote, stagesOf, type CopyOption, type CustomerCopy } from "@/lib/send/copy";

/**
 * The payment schedule once, at the end of the customer's page (Albert, 2026-11-26: "The payment option on the customer
 * view should only show at the END; when they are selecting options and the payment plan adjusts based on the option
 * they select; not show below each one"). For a page with no Accept panel (a preliminary, a link past its date): pick
 * an option per Part, as the Accept panel does, and the schedule follows, one option's own or the combined one.
 * On a range (a preliminary) it is said in shares, never in dollars.
 */
export function PlanAtEnd({ copy }: { copy: CustomerCopy }) {
  const options = useMemo(() => copy.options.map((o, index) => ({ o, index, part: partOf(o) })), [copy.options]);
  const parts = partKeys(options);
  const split = parts.length > 1;
  const [picks, setPicks] = useState<number[]>(() =>
    parts.flatMap((part) => {
      const mine = options.filter((x) => x.part === part);
      const rec = mine.find((x) => x.o.recommended);
      return rec ? [rec.index] : !split && mine[0] ? [mine[0].index] : [];
    }),
  );
  // The option on screen above is the one picked here (Albert, 2026-11-28), until the customer picks another here.
  // Picking here opens that option above too (2026-11-28), keeping this box where it is on screen.
  const viewing = useViewReport();
  const panel = useRef<HTMLElement>(null);
  useFollowViewed((part, index) => {
    if (!options.some((x) => x.index === index && x.part === part)) return;
    setPicks((now) => (now.includes(index) ? now : [...options.filter((x) => x.part !== part && now.includes(x.index)).map((x) => x.index), index]));
  });
  const chosen = options.filter((x) => picks.includes(x.index));
  const ranged = chosen.some((x) => x.o.range);
  // The bundle discount on what is chosen (2026-11-30); a preliminary's copy never has one.
  const taken = ranged ? null : bundleTaken(offeredBundle(copy), chosen.map((x) => ({ part: x.part, ref: x.o.ref ?? null, subtotal: x.o.totals.subtotal, hst: x.o.totals.hst, hstAll: hstOn(copy, x.o.totals) === "all" })));
  const total = chosen.reduce((a, x) => a + x.o.totals.total, 0) - (taken ? taken.money.amount + taken.money.hstOff : 0);
  const lines = useMemo((): { label: string; note: string; bare: string; figure: string; kind: string; pay: PayHow; amount: number | null }[] => {
    const picked = chosen.map((x) => ({ plan: x.o.plan, planFacts: x.o.planFacts, stages: stagesOf(x.o) }));
    if (!picked.length) return [];
    if (!ranged) return acceptStages(picked, copy.combinedPlan, copy.paymentSchedule, total).stages.filter(shownStage).map((s) => ({ label: s.label, note: stageNote(s), bare: stageNote({ when: s.when, pay: null, kind: s.kind }), figure: money(s.amount), kind: s.kind, pay: s.pay, amount: s.amount }));
    // A range: one option as it was frozen; several by the combined schedule's own words.
    if (picked.length === 1) return stagesOf(chosen[0].o).filter((s) => s.amount === null || shownStage(s)).map((s) => ({ label: s.label, note: stageNote(s), bare: stageNote({ when: s.when, pay: null, kind: s.kind }), figure: s.kind === "balance" ? "The balance" : s.kind === "materials" ? "Your materials" : s.target ? `Up to ${s.target}% in all` : s.pct !== null ? `${s.pct}%` : "", kind: s.kind, pay: s.pay, amount: null }));
    return acceptPlan(picked, copy.combinedPlan, copy.paymentSchedule).schedule.stages.map((s) => ({
      label: s.label,
      note: stageNote({ when: s.when, pay: s.pay, kind: s.part.kind }),
      bare: stageNote({ when: s.when, pay: null, kind: s.part.kind }),
      figure: s.part.kind === "balance" ? "The balance" : s.part.kind === "materials" ? "Your materials" : s.part.kind === "amount" ? money(s.part.amount) : s.part.kind === "share" || s.part.kind === "ofTotal" ? `${s.part.pct}%` : `Up to ${s.part.pct}% in all`,
      kind: s.part.kind,
      pay: s.pay,
      amount: null,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, ranged, total, copy.combinedPlan, copy.paymentSchedule]);
  const n = depositSplit(lines);
  const dep = n >= 2 ? lines.slice(0, n) : [];
  const withHst = chosen.some((x) => leadPrice(copy, x.o.totals).addsHst);
  // Each option's price beside its name, as on its tab, and what the chosen ones add up to before the schedule (Albert,
  // 2026-11-28: "add in the dollar cost next to the option names… show the addition of both -> total").
  const price = (o: CopyOption) => (o.range ? rangeText(o.range.low, o.range.high) : `${money(leadPrice(copy, o.totals).amount)} ${leadPrice(copy, o.totals).tag}`);
  const hst = chosen.reduce((a, x) => a + x.o.totals.hst, 0) - (taken?.money.hstOff ?? 0);
  // Which option the HST is on, and whether only on its materials (2026-11-28).
  const hstNote = hstWhere(chosen.map((x) => ({ no: optionNo(copy, x.index), on: hstOn(copy, x.o.totals) })));
  const sumRange = (k: "lowWithHst" | "highWithHst") => chosen.reduce((a, x) => a + (x.o.range ? x.o.range[k] : x.o.totals.total), 0);

  return (
    <section ref={panel} className="cq-card cq-plan" aria-labelledby="plan-h">
      <h2 id="plan-h">Payment schedule{ranged ? ", on the final price" : withHst ? ", with HST" : ""}</h2>
      {(split || options.length > 1) && <p className="cq-plan-note">It follows the options you choose.</p>}
      {areaGroups(parts).map((g) => (
        <AreaBox key={g.keys.join("|")} area={split ? g.area : null}>
        {g.keys.map((part) => {
        const mine = options.filter((x) => x.part === part);
        if (!split && mine.length < 2) return null;
        const words = partWords(part);
        const current = mine.find((x) => picks.includes(x.index))?.index ?? null;
        const choose = (index: number | null) => setPicks([...options.filter((x) => x.part !== part && picks.includes(x.index)).map((x) => x.index), ...(index === null ? [] : [index])]);
        return (
          <fieldset className="acc-opts" key={part}>
            <legend>{split ? words.which : "Which option?"}</legend>
            {mine.map((x) => (
              <label key={x.index} className={x.index === current ? "on" : undefined}>
                <input type="radio" name={`plan-option-${part}`} checked={x.index === current} onChange={() => {
                    choose(x.index);
                    viewing?.show(x.index, panel.current);
                  }} />
                <span className="nm">Option {optionNo(copy, x.index)}: {optionTitle(copy, x.index)}</span>
                <span className="amt">{price(x.o)}</span>
              </label>
            ))}
            {split && (
              <label className={current === null ? "on" : undefined}>
                <input type="radio" name={`plan-option-${part}`} checked={current === null} onChange={() => choose(null)} />
                <span className="nm">{words.none}</span>
              </label>
            )}
          </fieldset>
        );
        })}
        </AreaBox>
      ))}
      {chosen.length > 0 && (
        <dl className="acc-sum cq-plan-sum">
          {chosen.map((x) => (
            <div key={x.index}>
              <dt>
                Option {optionNo(copy, x.index)}: {optionTitle(copy, x.index)}
              </dt>
              <dd>{x.o.range ? rangeText(x.o.range.low, x.o.range.high) : money(x.o.totals.subtotal)}</dd>
            </div>
          ))}
          {taken && (
            <div className="acc-bundle">
              <dt>{BUNDLE_LABEL}</dt>
              <dd>&minus;{money(taken.money.amount)}</dd>
            </div>
          )}
          {!ranged && (
            <div>
              <dt>
                <span>
                HST{hstNote && <span className="hst-on"> {hstNote}</span>}
                </span>
              </dt>
              <dd>{hst ? money(hst) : "Not included"}</dd>
            </div>
          )}
          <div className="tot">
            <dt>{ranged ? "Total, with HST" : "Total"}</dt>
            <dd>{ranged ? rangeText(sumRange("lowWithHst"), sumRange("highWithHst")) : money(total)}</dd>
          </div>
        </dl>
      )}
      {lines.length === 0 ? (
        <p className="cq-plan-note">Choose an option to see its payment schedule.</p>
      ) : (
        <div className="cq-pay">
          {/* A deposit in parts (2026-11-26): one outlined Deposit, each part with how it is paid. */}
          {dep.length > 0 && (
            <DepositParts
              total={dep.every((s) => s.amount !== null) ? money(dep.reduce((a, s) => a + (s.amount ?? 0), 0)) : dep[dep.length - 1].figure}
              parts={dep.map((s) => ({ label: s.label, note: s.bare, figure: s.figure, pay: s.pay }))}
            />
          )}
          {lines.slice(dep.length).map((s, i) => (
            <div key={i}>
              <span>
                {s.label}
                {s.note && <span className="sub">{s.note}</span>}
              </span>
              <span>{s.figure}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
