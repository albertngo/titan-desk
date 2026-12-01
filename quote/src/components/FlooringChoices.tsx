"use client";

import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewReport } from "@/components/ViewedOptions";
import { Toast, Toasts } from "@/components/Toast";
import { money } from "@/lib/format";

/** One install's floorings (2026-11-30): its name, its floorings, and which of them each member has. */
export type ChoiceSlot = { title: string; labels: string[]; pick: number[] };

/** The customer's words when a flooring brings in, or takes out, the wide-plank glue (Albert, 2026-11-30: a "popup"). */
export const GLUE_ADDED = "Planks 7 in and wider are nailed and glued for a flat, quiet floor, so glue assist is now included in this price.";
export const GLUE_REMOVED = "This plank is narrower than 7 in, so it's nailed down without glue assist. The price no longer includes it.";

/**
 * "Choose your flooring" on the customer's page (Albert, 2026-11-26): an option offered in several floorings shows one
 * row per flooring with its price and how it compares with the first, and below it the chosen flooring's own details
 * (each one is a full option underneath, rendered by the page). On a preliminary each flooring keeps its own range, and
 * the headline runs from the lowest to the highest with which is which.
 *
 * Several installs (2026-11-30): with `slots`, one row of floorings per install; each flooring says what it adds or takes
 * off against the one picked, the others staying as they are, and the combination picked is the member shown. A pick
 * that brings in or takes out the wide-plank glue says so in a popup (`glue`).
 */
export function FlooringChoices({
  labels,
  figures,
  diffs,
  headline,
  why,
  members,
  lone = false,
  slots,
  amounts,
  glue,
  children,
}: {
  labels: string[];
  /** Each flooring's price ("$5,082.84" or "$4,700 to $5,700"). */
  figures: string[];
  /** Against the first: "Included", "+ $596.64", "- $120.00"; empty on a preliminary. */
  diffs: string[];
  /** A preliminary's "From $4,700 (Laminate) to $8,600 (Engineered oak)". */
  headline?: string;
  why?: string;
  /** The option index of each flooring, so the schedule at the end follows the one picked here (2026-11-28). */
  members?: number[];
  /** Not inside an option tab (the page's only option): it reports itself from the start, as a tab row would. */
  lone?: boolean;
  /** Choices on several installs (2026-11-30): one picker per install. */
  slots?: ChoiceSlot[];
  /** Each member's price, for the differences between combinations; absent on a preliminary (ranges). */
  amounts?: number[];
  /** Whether each member's install has the wide-plank glue (2026-11-30). */
  glue?: boolean[];
  children: ReactNode;
}) {
  const [on, setOn] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const report = useViewReport();
  /** The glue popup when the member shown moves from `from` to `to` and only one of them has the glue. */
  const tellGlue = (from: number, to: number) => {
    if (!glue || from === to || !!glue[from] === !!glue[to]) return;
    setNote(glue[to] ? GLUE_ADDED : GLUE_REMOVED);
  };
  useEffect(() => {
    if (lone && report && members?.[0] !== undefined) report.view(members[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The other way (2026-11-28): a flooring picked at the bottom is the one shown here, without moving the page.
  const asked = useRef(false);
  const onRef = useRef(0);
  useEffect(() => {
    onRef.current = on;
  }, [on]);
  useEffect(() => {
    if (!report || !members) return;
    return report.onShow((index) => {
      const i = members.indexOf(index);
      if (i < 0) return;
      report.choose(members[0], index);
      tellGlue(onRef.current, i);
      setOn((was) => {
        if (was !== i) asked.current = true;
        return i;
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, members]);
  useLayoutEffect(() => {
    if (!asked.current) return;
    asked.current = false;
    report?.settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const pick = (i: number) => {
    tellGlue(on, i);
    setOn(i);
    if (report && members?.[i] !== undefined) {
      report.choose(members[0], members[i]);
      report.view(members[i]);
    }
  };
  /** The member with flooring `alt` on install `s` and the current one's floorings on the others (else the first with it). */
  const memberFor = (s: number, alt: number) => {
    const cur = slots!.map((x) => x.pick[on]);
    const want = cur.map((c, k) => (k === s ? alt : c));
    const exact = labels.findIndex((_, m) => slots!.every((x, k) => x.pick[m] === want[k]));
    return exact >= 0 ? exact : labels.findIndex((_, m) => slots![s].pick[m] === alt);
  };
  const blocks = Children.toArray(children);
  return (
    <div className="cq-choices">
      <section className="cq-card cq-choose" aria-labelledby="choose-h">
        <h3 id="choose-h">Choose your flooring</h3>
        {headline && <p className="cq-choose-head">{headline}</p>}
        {why && <p className="cq-choose-why">{why}</p>}
        {slots ? (
          slots.map((x, s) => (
            <div key={s} className="cq-choose-slot">
              <h4 id={`choose-h-${s}`}>{x.title}</h4>
              <div className="cq-choose-l" role="radiogroup" aria-labelledby={`choose-h-${s}`}>
                {x.labels.map((l, alt) => {
                  const m = memberFor(s, alt);
                  const mine = x.pick[on] === alt;
                  const d = amounts && m >= 0 ? amounts[m] - amounts[on] : null;
                  const diff = mine ? "Selected" : d === null ? "" : `${d >= 0 ? "+" : "-"} ${money(Math.abs(d))}`;
                  return (
                    <label key={alt} className={`cq-floor${mine ? " on" : ""}`}>
                      <input type="radio" name={`cq-floor-${s}`} checked={mine} onChange={() => m >= 0 && pick(m)} />
                      <span className="t">{l}</span>
                      <span className="d">{diff || (m >= 0 ? figures[m] : "")}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))
        ) : (
          <div className="cq-choose-l" role="radiogroup" aria-labelledby="choose-h">
            {labels.map((l, i) => (
              <label key={i} className={`cq-floor${i === on ? " on" : ""}`}>
                <input type="radio" name="cq-floor" checked={i === on} onChange={() => pick(i)} />
                <span className="t">{l}</span>
                <span className="d">
                  {diffs[i] || figures[i]}
                  {diffs[i] && <small>{figures[i]}</small>}
                </span>
              </label>
            ))}
          </div>
        )}
        {slots && <p className="cq-choose-head">{figures[on]}</p>}
        <p className="cq-choose-note">
          {slots ? "You choose the floorings when you accept. Everything else in this option is the same for each." : "You choose the flooring when you accept. Everything else in this option is the same for each."}
        </p>
      </section>
      {blocks[on]}
      {note && (
        <Toasts>
          <Toast key={note} onDone={() => setNote(null)}>
            {note}
          </Toast>
        </Toasts>
      )}
    </div>
  );
}
