import { lineFlags, stageAmounts, type LineInput, type OptionTotals } from "@/lib/calc";
import { defaultSchedule, PAY_LABELS, payWords, shownStage, type PaymentSchedule } from "@/lib/pricing/schedule";
import { money, pct } from "@/lib/format";
import { MIN_MARGIN_PCT } from "@/lib/pricing/discounts";
import { Ring } from "./Ring";

/**
 * Right-hand sidebar for one option: the money, the payment schedule, and the checks.
 * `agrees` is the Airtable parity result; null in the editor, where nothing is saved yet.
 * In Customer view it shows the price only: no profit, cost or checks.
 */
export function Financials({
  lines,
  t,
  discountRate,
  showHst,
  agrees,
  customer,
  schedule = null,
  hideSchedule = false,
  title = null,
  parts = [],
}: {
  /** The version's payment schedule (2026-10-27); null = 35 / 35 / balance. */
  schedule?: PaymentSchedule | null;
  lines: LineInput[];
  t: OptionTotals;
  discountRate: number;
  showHst: boolean;
  agrees: boolean | null;
  customer: boolean;
  /** The editor (Albert, 2026-11-26: "the payment schedule for the right side card can be omitted"): its terms show it. */
  hideSchedule?: boolean;
  /**
   * Blended Financials (Albert, 2026-11-29): "Blended: N options" over the sum of the ticked options, and each one's
   * total and margin with the total they come to (Albert: "Give some more details but simple on the blended options").
   */
  title?: string | null;
  parts?: { name: string; total: number; margin: number | null }[];
}) {
  const costShare = t.subtotal > 0 ? (t.cost / t.subtotal) * 100 : null;
  const flags = lines.flatMap(lineFlags);
  const count = (f: string) => flags.filter((x) => x === f).length;
  // Gross profit is green at or above the 20% margin minimum, yellow below it (Albert, 2026-11-07).
  const gpTone = t.marginPct === null ? null : t.marginPct >= MIN_MARGIN_PCT ? "good" : "warn";

  return (
    <aside className="stack">
      <section className="card">
        <div className="card-h">{title ?? (customer ? "Price" : "Financials")}</div>
        {parts.length > 0 && (
          <ul className="fin-parts">
            {parts.map((p, i) => (
              <li key={i}>
                <span className="fin-parts-n">{p.name}</span>
                <span className="fin-parts-v">
                  {money(p.total)}
                  {!customer && p.margin !== null && <small>{pct(p.margin, 0)}</small>}
                </span>
              </li>
            ))}
            <li className="fin-parts-sum">
              <span className="fin-parts-n">Together, with HST</span>
              <span className="fin-parts-v">
                {money(t.total)}
                {!customer && t.marginPct !== null && <small>{pct(t.marginPct, 0)}</small>}
              </span>
            </li>
          </ul>
        )}
        <div className="fin">
          <div className="txt">
            <div className="k">Subtotal</div>
            <div className="s">After discount, before HST</div>
            <div className="v">{money(t.subtotal)}</div>
          </div>
        </div>
        <div className="fin">
          <div className="txt">
            <div className="k">Discount offered</div>
            <div className="s">{pct(discountRate * 100, 0)} of {money(t.preDiscount)}</div>
            <div className="v">{money(t.discount)}</div>
          </div>
          <Ring pct={discountRate * 100} />
        </div>
        {!customer && (
          <>
            <div className={`fin${gpTone ? ` ${gpTone}` : ""}`}>
              <div className="txt">
                <div className="k">Gross profit</div>
                <div className="s">Margin after the discount</div>
                <div className="v">{money(t.profit)}</div>
              </div>
              <Ring pct={t.marginPct} color={gpTone ? `var(--${gpTone})` : undefined} />
            </div>
            <div className="fin">
              <div className="txt">
                <div className="k">Cost</div>
                <div className="s">Share of the subtotal</div>
                <div className="v">{money(t.cost)}</div>
              </div>
              <Ring pct={costShare} />
            </div>
          </>
        )}
      </section>

      {!hideSchedule && (
      <section className="card">
        <div className="card-h">Payment schedule <span className="right">{showHst ? "incl. HST" : t.hst ? "HST on materials" : "HST off"}</span></div>
        {stageAmounts(schedule ?? defaultSchedule(), lines, discountRate, showHst, t.total).filter(shownStage).map((s, i) => (
          <div className="pay" key={i} title={[s.when, payWords(s.pay)].filter(Boolean).join(", ")}>
            <span>
              {s.label} · {s.pct}%{s.pay ? ` · ${PAY_LABELS[s.pay].toLowerCase()}` : ""}
            </span>
            <span className={`v${s.amount < 0 ? " bad" : ""}`}>{money(s.amount)}</span>
          </div>
        ))}
      </section>
      )}

      {!customer && (
        <section className="card">
          <div className="card-h">Checks</div>
          {agrees !== null && (
            <div className="check"><span className={`dot ${agrees ? "good" : "bad"}`} />{agrees ? "Airtable agrees to the cent" : "Airtable disagrees: see the red bar"}</div>
          )}
          <div className="check"><span className={`dot ${count("OVR") ? "warn" : "good"}`} />{count("OVR")} priced off the card</div>
          <div className="check"><span className={`dot ${count("NOSRC") ? "warn" : "good"}`} />{count("NOSRC")} with no rate source</div>
          <div className="check"><span className={`dot ${count("UNIT") ? "bad" : "good"}`} />{count("UNIT")} costing more than they charge</div>
        </section>
      )}
    </aside>
  );
}
