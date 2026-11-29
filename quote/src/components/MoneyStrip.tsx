"use client";

import { useState, type ReactNode } from "react";
import { Sheet } from "./Sheet";

/**
 * The option's money on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-page-phone-tabs`): pinned
 * under the option switch, the total with HST and, for staff, the margin and profit. A tap opens the option's full
 * Financials and payment schedule in a sheet. Every figure is worked out on the server, from the same totals the
 * computer's Financials card shows; this only lays them out.
 */
export function MoneyStrip({ name, total, margin, profit, children }: { name: string; total: string; margin: string | null; profit: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="mstrip" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <span className="mstrip-t">
          <span className="mstrip-k">{name}</span>
          <b>{total}</b>
        </span>
        {margin && (
          <span className="mstrip-m">
            <b>{margin}</b>
            <span>margin</span>
          </span>
        )}
        {profit && (
          <span className="mstrip-m">
            <b>{profit}</b>
            <span>profit</span>
          </span>
        )}
        <span className="mstrip-c" aria-hidden>›</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${name}: money`}>
        <div className="mstrip-sheet">{children}</div>
      </Sheet>
    </>
  );
}
