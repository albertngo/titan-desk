"use client";

import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewReport } from "@/components/ViewedOptions";

/**
 * "Choose your flooring" on the customer's page (Albert, 2026-11-26): an option offered in several floorings shows one
 * row per flooring with its price and how it compares with the first, and below it the chosen flooring's own details
 * (each one is a full option underneath, rendered by the page). On a preliminary each flooring keeps its own range, and
 * the headline runs from the lowest to the highest with which is which.
 */
export function FlooringChoices({
  labels,
  figures,
  diffs,
  headline,
  why,
  members,
  lone = false,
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
  children: ReactNode;
}) {
  const [on, setOn] = useState(0);
  const report = useViewReport();
  useEffect(() => {
    if (lone && report && members?.[0] !== undefined) report.view(members[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The other way (2026-11-28): a flooring picked at the bottom is the one shown here, without moving the page.
  const asked = useRef(false);
  useEffect(() => {
    if (!report || !members) return;
    return report.onShow((index) => {
      const i = members.indexOf(index);
      if (i < 0) return;
      report.choose(members[0], index);
      setOn((was) => {
        if (was !== i) asked.current = true;
        return i;
      });
    });
  }, [report, members]);
  useLayoutEffect(() => {
    if (!asked.current) return;
    asked.current = false;
    report?.settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const pick = (i: number) => {
    setOn(i);
    if (report && members?.[i] !== undefined) {
      report.choose(members[0], members[i]);
      report.view(members[i]);
    }
  };
  const blocks = Children.toArray(children);
  return (
    <div className="cq-choices">
      <section className="cq-card cq-choose" aria-labelledby="choose-h">
        <h3 id="choose-h">Choose your flooring</h3>
        {headline && <p className="cq-choose-head">{headline}</p>}
        {why && <p className="cq-choose-why">{why}</p>}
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
        <p className="cq-choose-note">You choose the flooring when you accept. Everything else in this option is the same for each.</p>
      </section>
      {blocks[on]}
    </div>
  );
}
