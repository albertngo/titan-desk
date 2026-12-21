"use client";

import { useEffect, useState } from "react";
import { finalNumbersAction } from "@/app/actions/changes";
import type { ChangesLog } from "@/lib/quotes/changesLoad";
import { money as cad } from "@/lib/format";
import { FinalNumbers } from "./FinalNumbers";

/**
 * Final profit on the won quote itself (Albert, 2026-12-21; vault 05_decisions/2026-12-21-quote-final-profit-on-the-quote).
 * Financials above it keeps what was sold; this is what Notion says the job made, read live and never saved in the app, so
 * there is nothing to keep in step. Same rule as the Won list: no figure until the job is finished and its costs are
 * complete. Read after the page draws. Staff only, on the contract version.
 */
export function FinalProfit({ quoteRecordId }: { quoteRecordId: string }) {
  const [numbers, setNumbers] = useState<ChangesLog["numbers"] | undefined>(undefined);
  useEffect(() => {
    let live = true;
    finalNumbersAction(quoteRecordId)
      .then((r) => live && setNumbers(r))
      .catch(() => live && setNumbers(null));
    return () => {
      live = false;
    };
  }, [quoteRecordId]);
  const ready = numbers && "ready" in numbers ? numbers.ready : null;
  return (
    <section className="card" aria-labelledby="fp-h">
      <div className="card-h" id="fp-h">
        Final profit <span className="right">from Notion</span>
      </div>
      {ready ? (
        <>
          <div className={`fin ${ready.difference.profit < 0 ? "warn" : "good"}`}>
            <div className="txt">
              <div className="k">What the job made</div>
              <div className="s">
                {ready.difference.profit === 0 ? "Same as quoted" : `${cad(Math.abs(ready.difference.profit))} ${ready.difference.profit < 0 ? "less" : "more"} than first quoted`}
                {ready.final.margin !== null ? ` · ${ready.final.margin.toFixed(1)}% margin` : ""}
              </div>
              <div className="v">{cad(ready.final.profit)}</div>
            </div>
          </div>
          <div className="card-b">
            {ready.uncounted.length > 0 && (
              <p className="pj-bad" role="status">
                {ready.uncounted.length} {ready.uncounted.length === 1 ? "cost isn't" : "costs aren't"} in this number yet ({cad(ready.uncounted.reduce((a, c) => a + c.amount, 0))}).
              </p>
            )}
            <details className="fp-more">
              <summary>Quoted against final, and why it moved</summary>
              <FinalNumbers n={ready} />
            </details>
          </div>
        </>
      ) : (
        <div className="card-b">
          <p className="faint">{numbers === undefined ? "Reading Notion…" : numbers && "waiting" in numbers ? numbers.waiting : "The numbers couldn't be read from Notion."}</p>
        </div>
      )}
    </section>
  );
}
