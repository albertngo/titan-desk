import { DISCOUNTS_SECTION, priceSummary } from "@/lib/pricing/discounts";
import Link from "next/link";
import { sectionLinesInOrder, stairGroupLabel, stairGroups } from "@/lib/editor/stairGroups";
import {
  DEFAULT_PRIVATE_LABEL,
  PRIVATE_SECTION,
  privateRollup,
  SECTIONS,
  sectionOf,
  costUsed,
  isPriced,
  lineCost,
  lineFlags,
  lineTotal,
  parityDiffs,
  priceUsed,
  type OptionTotals,
  isTyped,
} from "@/lib/calc";
import { money, pct, rate } from "@/lib/format";
import type { QuoteLine, QuoteOption } from "@/lib/quotes/types";
import { optionScope, stairsOptionLines } from "@/lib/quotes/scope";
import { wordsOnly } from "@/lib/send/copy";
import { LineSheets } from "./LineSheets";

const LABEL: Record<keyof OptionTotals, string> = {
  preDiscount: "Pre-discount",
  discount: "Discount",
  subtotal: "Subtotal",
  cost: "Cost",
  profit: "Profit",
  marginPct: "Margin",
  hst: "HST",
  total: "Total",
  payment1: "Payment 1",
  payment2: "Payment 2",
  paymentFinal: "Final payment",
};


/**
 * Priced sections in work order; exclusions are not a table section, they go to the notes card.
 * In Customer view the Private section is left out and its total shows as one row in Other (2026-10-22).
 */
function sectionOrder(lines: QuoteLine[], customer: boolean, lump: boolean): string[] {
  const present = new Set(lines.filter((l) => isPriced(l) || l.lineType === "Note" || l.lineType === "Section").map(sectionOf));
  present.delete("Exclusions");
  present.delete(DISCOUNTS_SECTION);
  if (customer) {
    present.delete(PRIVATE_SECTION);
    // The roll-up row exists only on an itemised quote; a lump sum folds the amount into the one price.
    if (!lump && privateRollup(lines) > 0) present.add("Other");
  }
  const known: string[] = SECTIONS.filter((s) => present.has(s));
  if (present.has("Unsorted")) known.push("Unsorted");
  return known;
}

function Parity({ option, t }: { option: QuoteOption; t: OptionTotals }) {
  const diffs = parityDiffs(t, option.airtable);
  const lineDiffs = option.lines.filter(
    (l) =>
      isPriced(l) &&
      (Math.abs((lineTotal(l) ?? 0) - (l.airtableTotal ?? 0)) >= 0.005 ||
        Math.abs((lineCost(l) ?? 0) - (l.airtableCost ?? 0)) >= 0.005),
  );
  if (diffs.length === 0 && lineDiffs.length === 0)
    return <p className="banner ok">Airtable agrees with every figure on this option, to the cent.</p>;
  return (
    <div className="banner bad">
      <b>The app and Airtable disagree.</b> Trust neither until this is explained.
      <table>
        <tbody>
          {diffs.map((d) => (
            <tr key={d.key}>
              <td>{LABEL[d.key]}</td>
              <td>app {d.key === "marginPct" ? pct(d.app) : money(d.app)}</td>
              <td>Airtable {d.key === "marginPct" ? pct(d.airtable) : money(d.airtable)}</td>
            </tr>
          ))}
          {lineDiffs.map((l) => (
            <tr key={l.id}>
              <td>{l.description ?? "Line"}</td>
              <td>app {money(lineTotal(l))} / {money(lineCost(l))}</td>
              <td>Airtable {money(l.airtableTotal)} / {money(l.airtableCost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** `lump`: Customer view on a lump-sum quote (2026-10-22): no unit price, no line total. */
function Row({ l, n, customer, lump, stairsOpt = false, rateCol = !lump, prelim = false }: { l: QuoteLine; n: number | undefined; customer: boolean; lump: boolean; /** A stairs option (2026-11-06): no line is priced for the customer. */ stairsOpt?: boolean; /** The Unit price column is drawn (2026-11-07: a measured quote shows every rate, lump sum or not). */ rateCol?: boolean; /** Customer view of a preliminary (2026-11-07): only a material's rate, and no add-on price. */ prelim?: boolean }) {
  if (!isPriced(l)) {
    return (
      <tr>
        <td className="idx" />
        <td colSpan={!rateCol ? 2 : customer ? 4 : 7}>
          {l.description}
          {l.clientNote && <span className="sub">{l.clientNote}</span>}
        </td>
      </tr>
    );
  }
  const total = lineTotal(l);
  const cost = lineCost(l);
  const flags = lineFlags(l);
  const rateOvr = isTyped(l.unitPrice) && !!l.unitPriceSnap && l.unitPrice !== l.unitPriceSnap;
  const costOvr = isTyped(l.costOverride) && !!l.unitCostSnap && l.costOverride !== l.unitCostSnap;
  const margin = total && total > 0 && cost !== null ? ((total - cost) / total) * 100 : null;
  // Stairs are one price for the customer (2026-10-28): in Customer view an included stair line keeps its quantity, never a price.
  const stairPrice = customer && (sectionOf(l) === "Stairs" || stairsOpt) && l.include;
  // On a phone (2026-11-29) the line is one short row; a tap opens it, read only, with every figure below (LineSheets).
  const showsPrice = !(lump || stairPrice);
  const qtyWords = l.qty !== null ? `${rate(l.qty)}${l.uom ? ` ${l.uom}` : ""}${l.waste ? ` +${Math.round(l.waste * 100)}%` : ""}` : null;
  const meta = [qtyWords && rateCol && !stairPrice ? `${qtyWords} × ${money(priceUsed(l))}` : qtyWords, customer ? null : l.contractor].filter(Boolean).join(" · ");
  const amount = !l.include ? "optional" : showsPrice ? money(total) : "";
  return (
    <tr className={l.include ? undefined : "off"} data-line={l.id}>
      <td className="idx">{n ?? ""}</td>
      <td className="ph-sum">
        <button type="button" className="ph-row" data-line-open aria-label={`Details of ${l.description ?? "this line"}`}>
          <span className="ph-row-t">
            <b>{l.description ?? "No description"}</b>
            <span>{meta}</span>
          </span>
          <span className="ph-row-a">{amount}</span>
          <span className="ph-row-c" aria-hidden>›</span>
        </button>
      </td>
      <td className="ph-head">
        <b>{l.description ?? "Line"}</b>
        <button type="button" className="psheet-x" data-line-close aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </td>
      <td>
        {l.description ?? <span className="note">No description</span>}
        {(l.area || l.clientNote) && <span className="sub">{[l.area, l.clientNote].filter(Boolean).join(" · ")}</span>}
        {!customer && flags.length > 0 && <div>{flags.map((f) => <span key={f} className={`flag ${f}`}>{f}</span>)}</div>}
      </td>
      {!customer && <td className="muted" data-label="Contractor">{l.contractor ?? "-"}</td>}
      <td className="r" data-label="Quantity">
        {/* Quantities always show, every section, lump sum or not (Albert, 2026-11-04). */}
        {rate(l.qty)} <span className="faint">{l.uom ?? ""}</span>
        {/* A material always shows its rate (Albert, 2026-11-04), so on a lump sum, where there is no Unit price column,
            it sits beside the quantity, as on the customer's link. */}
        {!rateCol && sectionOf(l) === "Materials" && <span className="faint"> × {money(priceUsed(l))}</span>}
        {l.waste ? <span className="sub">+{Math.round(l.waste * 100)}% waste</span> : null}
      </td>
      {!customer && (
        <td className="r" data-label="Cost">
          <span className={costOvr || l.manualCost ? "chgd" : "muted"}>{money(cost)}</span>
          {costOvr && <span className="sub">card {money(l.unitCostSnap)}/unit, now {money(costUsed(l))}</span>}
          {isTyped(l.manualCost) && <span className="sub">manual line cost</span>}
        </td>
      )}
      {rateCol && (
        <td className="r" data-label="Unit price">
          {stairPrice ? null : (
            <>
              <span className={rateOvr && !customer ? "chgd" : undefined}>{money(priceUsed(l))}</span>
              {rateOvr && !customer && <span className="sub">card {money(l.unitPriceSnap)}</span>}
            </>
          )}
        </td>
      )}
      {!customer && <td className="r muted" data-label="Margin">{pct(margin, 0)}</td>}
      {lump || stairPrice ? (
        <td className="r amt" data-label="Line total">{l.include ? "" : <span className="note">{prelim ? "optional" : `optional · ${money(total)}`}</span>}</td>
      ) : (
        <td className="r amt" data-label="Line total">{l.include ? money(total) : <span className="note">optional</span>}</td>
      )}
      <td className="ph-foot">
        <span className="ph-foot-t">
          <span className="k">Line total</span>
          <b>{amount || "In the one price"}</b>
        </span>
        {!customer && margin !== null && total !== null && cost !== null && (
          <span className="ph-foot-m">
            {money(total - cost)} profit
            <br />
            {pct(margin, 1)} margin
          </span>
        )}
        <button type="button" className="btn primary" data-line-close>Done</button>
      </td>
    </tr>
  );
}

export function OptionSheet({
  option: given,
  t,
  discountRate,
  showHst,
  quoteNotes,
  editHref,
  customer,
  lumpSum,
  preliminary,
}: {
  option: QuoteOption;
  t: OptionTotals;
  discountRate: number;
  showHst: boolean;
  quoteNotes: string | null;
  /** Null on the accepted quote (2026-10-30): it changes only through Make a change. */
  editHref: string | null;
  /** Customer view: no cost, margin, contractor, card rate, flags or parity check. */
  customer: boolean;
  /** The version is a lump sum: in Customer view, no unit prices, line or section amounts (2026-10-22). */
  lumpSum?: boolean;
  /** The version is a preliminary: in Customer view a stairs option shows its words only (2026-11-07). */
  preliminary?: boolean;
}) {
  // A stairs option (Albert, 2026-11-06): lines saved in Other show under its Other heading, as stair lines; its Private
  // section (back the same day) is staff only, never shown to the customer, not even as a roll-up row.
  const stairsOpt = optionScope(given) === "Stairs";
  const folded = stairsOpt ? { ...given, lines: stairsOptionLines(given.lines) } : given;
  // Customer view drops unticked lines, as the customer's copy does (2026-11-07).
  const option = customer ? { ...folded, lines: folded.lines.filter((l) => l.include || !isPriced(l)) } : folded;
  // Customer view (2026-11-07): a preliminary is always a lump sum, and on any lump sum only a material shows its rate,
  // beside its quantity; a breakdown draws the Unit price column.
  const prelimView = customer && preliminary === true;
  const lump = prelimView || (customer && lumpSum === true);
  const rateCol = !lump;
  // A preliminary's stairs option goes as its words only (2026-11-07, `wordsOnly()` in copy.ts): Customer view shows no lines.
  const order = customer && wordsOnly(given, preliminary === true) ? [] : sectionOrder(option.lines, customer, lump || stairsOpt);
  const exclusions = option.lines.filter((l) => l.section === "Exclusions" && l.description);
  const nums = new Map<string, number>();
  let i = 0;
  for (const s of order) for (const l of sectionLinesInOrder(s, option.lines.filter((x) => sectionOf(x) === s))) if (isPriced(l) && l.include) nums.set(l.id, ++i);
  // Customer view: the Private section's total as one numbered row at the end of Other; not on a lump sum.
  const hidden = customer && !lump && !stairsOpt ? privateRollup(option.lines) : 0;

  return (
    <>
      <section className="card">
        <div className="ohead">
          <div className="oname">
            {option.name}
            {option.recommended && <span className="chip good">Recommended</span>}
            {!customer && option.serviceLevel === "Premium" && <span className="chip premium">Premium</span>}
            {!customer && option.serviceLevel === "Contractor" && <span className="chip">Contractor</span>}
            {!customer && option.crew && <span className="chip">Crew {option.crew}</span>}
          </div>
          {option.description ? <p className="odesc">{option.description}</p> : <p className="odesc note">No description yet.</p>}
        </div>
        {!customer && <Parity option={option} t={t} />}
        {order.length === 0 ? (
          customer && wordsOnly(given, preliminary === true) ? null : <p className="empty">This option has no lines yet.</p>
        ) : (
          <div className="tbl-wrap">
            <LineSheets>
            <table className="items">
              <thead>
                <tr>
                  <th className="idx">#</th>
                  <th>Item</th>
                  {!customer && <th>Contractor</th>}
                  <th className="r">Quantity</th>
                  {!customer && <th className="r">Cost</th>}
                  {rateCol && <th className="r">Unit price</th>}
                  {!customer && <th className="r">Margin</th>}
                  <th className="r">{lump ? "" : "Line total"}</th>
                </tr>
              </thead>
              <tbody>
                {order.flatMap((s) => {
                  const lines = option.lines.filter((l) => sectionOf(l) === s);
                  const rollup = s === "Other" && hidden > 0 ? hidden : 0;
                  const sum = lines.reduce((a, l) => a + (lineTotal(l) ?? 0), 0) + rollup;
                  return [
                    <tr className={s === PRIVATE_SECTION ? "sect priv" : "sect"} key={`s-${s}`}>
                      <td colSpan={!rateCol ? 3 : customer ? 4 : 7}>
                        {s === PRIVATE_SECTION ? <span className="priv-tag">Private</span> : s}
                        {s === PRIVATE_SECTION && <span className="sub">{stairsOpt ? " · never shown to the customer: inside the stairs price" : <> · not itemised for the customer: one row, “{option.privateLabel ?? DEFAULT_PRIVATE_LABEL}”</>}</span>}
                      </td>
                      {/* Customer view shows no section totals, as the customer's page and PDF (2026-11-07); staff keep them. */}
                      <td className="r">{lump || customer ? "" : money(sum)}</td>
                    </tr>,
                    // Stairs grouped by the Stair Item's Category (2026-10-28), a small heading over each group.
                    ...(s === "Stairs"
                      ? stairGroups(lines).flatMap((g) => [
                          ...(g.heading
                            ? [
                                <tr className="subsect" key={`g-${g.group ?? "other"}`}>
                                  <td colSpan={!rateCol ? 4 : customer ? 5 : 8}>{stairGroupLabel(g.group)}</td>
                                </tr>,
                              ]
                            : []),
                          ...g.lines.map((l) => <Row key={l.id} l={l} n={nums.get(l.id)} customer={customer} lump={lump} stairsOpt={stairsOpt} rateCol={rateCol} prelim={prelimView} />),
                        ])
                      : lines.map((l) => <Row key={l.id} l={l} n={nums.get(l.id)} customer={customer} lump={lump} stairsOpt={stairsOpt} rateCol={rateCol} prelim={prelimView} />)),
                    ...(rollup > 0
                      ? [
                          <tr key="private-rollup" className="rollup">
                            <td className="idx">{i + 1}</td>
                            <td>{option.privateLabel ?? DEFAULT_PRIVATE_LABEL}</td>
                            <td className="r">-</td>
                            {!lump && <td className="r">-</td>}
                            <td className="r">{lump ? "" : <b>{money(rollup)}</b>}</td>
                          </tr>,
                        ]
                      : []),
                  ];
                })}
              </tbody>
            </table>
            </LineSheets>
          </div>
        )}
        {/* Totals at the bottom of the lines, as on an invoice (Albert, 2026-11-01: "the totals should be at the bottom for intuitiveness"). */}
        <div className="ov-foot">
          <div className="ov-foot-in">
            {(() => {
              // Discount items (2026-11-04) as rows of their own, between the list price and the accepted price's discount.
              const ps = priceSummary(option.lines, discountRate, showHst);
              return (
                <>
                  <div className="ov-row"><span className="k">List price</span><span className="v">{money(ps.gross)}</span></div>
                  {ps.items.map((d, i) => (
                    <div className="ov-row" key={i}><span className="k">{d.label}</span><span className="v">{money(-d.amount)}</span></div>
                  ))}
                  {t.discount !== 0 && <div className="ov-row"><span className="k">Discount ({pct(discountRate * 100, 1)})</span><span className="v">{money(t.discount)}</span></div>}
                </>
              );
            })()}
            <div className="ov-row"><span className="k">Subtotal</span><span className="v">{money(t.subtotal)}</span></div>
            <div className="ov-row"><span className="k">HST{showHst ? " (13%)" : t.hst ? " (materials only)" : " (off)"}</span><span className="v">{money(t.hst)}</span></div>
            <div className="ov-total"><span>Total</span><span className="v">{money(t.total)}</span></div>
          </div>
        </div>
      </section>

      <div>
        <section className="card">
          <div className="card-h">Notes</div>
          <div className="card-b notes">
            <div>
              <h3>Exclusions</h3>
              {exclusions.length ? (
                <ul>{exclusions.map((l) => <li key={l.id}>{l.description}</li>)}</ul>
              ) : (
                <p className="faint">None listed.</p>
              )}
            </div>
            <div>
              <h3>Quote notes</h3>
              <p className={quoteNotes ? undefined : "faint"}>{quoteNotes ?? "None."}</p>
            </div>
          </div>
        </section>

      </div>

      {/* Sending is the Send card beside the sheet only; no second button here (Albert, 2026-10-31). */}
      {editHref && (
        <div className="actions">
          <Link className="btn" href={editHref}>Edit</Link>
        </div>
      )}
    </>
  );
}
