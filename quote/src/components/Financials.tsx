import { Info } from "./Info";
import { lineFlags, stageAmounts, type LineInput, type OptionTotals } from "@/lib/calc";
import { defaultSchedule, PAY_LABELS, payWords, shownStage, type PaymentSchedule } from "@/lib/pricing/schedule";
import { money, pct } from "@/lib/format";
import { discountOffered, MIN_MARGIN_PCT } from "@/lib/pricing/discounts";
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
  picks = null,
  rangeOf = null,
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
  parts?: { name: string; total: number; margin: number | null; /** Its floorings, one per install (2026-12-01), behind an (i). */ detail?: string[] }[];
  /** Floorings on several installs (Albert, 2026-11-30): the floorings open, and what every pick of them runs. */
  picks?: { rows: { install: string; flooring: string }[] } | null;
  /**
   * Every pick of an option offered in several floorings (2026-12-01: "a hoverable 'i' next to each total… Calcalated
   * ($x---$X) Discounts ($X----$X) Profit ($X-----$X)"): each figure's range across them, behind an (i).
   */
  rangeOf?: { lines: LineInput[]; t: OptionTotals }[] | null;
}) {
  const costShare = t.subtotal > 0 ? (t.cost / t.subtotal) * 100 : null;
  // What came off the list price: the options' own discount lines, not only an old version-wide rate (2026-11-29).
  const off = discountOffered(lines, t);
  const flags = lines.flatMap(lineFlags);
  const count = (f: string) => flags.filter((x) => x === f).length;
  // Gross profit is green at or above the 20% margin minimum, yellow below it (Albert, 2026-11-07).
  const span = (f: (x: { lines: LineInput[]; t: OptionTotals }) => number) => {
    if (!rangeOf || rangeOf.length < 2) return null;
    const v = rangeOf.map(f);
    return { lo: Math.min(...v), hi: Math.max(...v), n: rangeOf.length };
  };
  const rCalc = span((x) => discountOffered(x.lines, x.t).before);
  const rDisc = span((x) => discountOffered(x.lines, x.t).amount);
  const rProfit = customer ? null : span((x) => x.t.profit);
  const across = (r: { lo: number; hi: number; n: number } | null, what: string, neg = false) =>
    r && (
      <Info label={`${what} across every pick`} align="right">
        Across the {r.n} picks: <b>{neg && r.lo > 0 ? "−" : ""}{money(r.lo)}</b> to <b>{neg && r.hi > 0 ? "−" : ""}{money(r.hi)}</b>
      </Info>
    );
  const gpTone = t.marginPct === null ? null : t.marginPct >= MIN_MARGIN_PCT ? "good" : "warn";

  return (
    <aside className="stack">
      <section className="card">
        <div className="card-h">{title ?? (customer ? "Price" : "Financials")}</div>
        {picks && (
          <ul className="fin-parts fin-picks" aria-label="Floorings shown">
            {/* One line each, the full name on hover (2026-12-01): a longer name never makes the card taller. */}
            {picks.rows.map((r, i) => (
              <li key={i} className="fin-pick" title={`${r.install}: ${r.flooring}`}>
                <span className="fin-parts-n">{r.install}</span>
                <span className="fin-parts-v">{r.flooring}</span>
              </li>
            ))}
          </ul>
        )}
        {parts.length > 0 && (
          <ul className="fin-parts">
            {parts.map((p, i) => (
              <li key={i} title={p.name}>
                {/* One line, the full name on hover, and its floorings behind an (i) (2026-12-01): the card never grows. */}
                <span className="fin-parts-n fin-name">
                  <span className="fin-one">{p.name}</span>
                  {p.detail && p.detail.length > 1 && (
                    <Info label={`Floorings in ${p.name}`}>
                      {p.detail.map((d, k) => (
                        <span key={k} className="info-line">
                          {d}
                        </span>
                      ))}
                    </Info>
                  )}
                </span>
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
        {/* The sequence (Albert, 2026-11-29: "Calculated Total -> Discounts Offered -> Gross Profit -> Cost… showing the
            entire sequence"): the price before discounts, what came off it, and the rest split into profit and cost. */}
        <div className="fin">
          <div className="txt">
            <div className="k">Calculated total {across(rCalc, "Calculated total")}</div>
            <div className="s">Before discounts and HST</div>
            <div className="v">{money(off.before)}</div>
          </div>
        </div>
        <div className="fin">
          <div className="txt">
            <div className="k">Discount offered {across(rDisc, "Discount offered", true)}</div>
            <div className="s">{off.pct === null ? "Nothing priced yet" : `${pct(off.pct, off.pct > 0 && off.pct < 1 ? 1 : 0)} of the calculated total`}</div>
            <div className="v">{off.amount > 0 ? `−${money(off.amount)}` : money(0)}</div>
          </div>
          <Ring pct={off.pct} />
        </div>
        {/* Customer view hides profit and cost, so the sequence ends on what they pay. */}
        {customer && (
          <div className="fin">
            <div className="txt">
              <div className="k">Total</div>
              <div className="s">{t.hst ? "After discounts, with HST" : "After discounts, no HST"}</div>
              <div className="v">{money(t.total)}</div>
            </div>
          </div>
        )}
        {!customer && (
          <>
            <div className={`fin${gpTone ? ` ${gpTone}` : ""}`}>
              <div className="txt">
                <div className="k">Gross profit {across(rProfit, "Gross profit")}</div>
                <div className="s">Margin after discounts</div>
                <div className="v">{money(t.profit)}</div>
              </div>
              <Ring pct={t.marginPct} color={gpTone ? `var(--${gpTone})` : undefined} />
            </div>
            {/* Cost in red (Albert, 2026-11-29: "Lets make cost a red color instead"), one small line so it's out of the way
                (same day: "Should we put cost a smaller font so its out of the way?" … "yes do it"). */}
            <div className="fin-cost">
              <span className="k">Cost</span>
              <span className="v">{money(t.cost)}</span>
              {costShare !== null && <span className="s">· {pct(costShare, 0)} of the price</span>}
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
