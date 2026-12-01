"use client";

import { useState, useTransition } from "react";
import { saveBuildingAction } from "@/app/q/[id]/actions";
import { BUILDINGS } from "@/lib/quick/plan";

/**
 * The quote's Building Type (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-building-type-field), beside the
 * description in the quote header: a small select that saves on change. Required on the new-quote screen; here it can be
 * set on an older quote or changed at the measure. The first-day text reads it for the arrival time. Staff only.
 */
export function QuoteBuilding({ quoteRecordId, initial }: { quoteRecordId: string; initial: string | null }) {
  const [seen, setSeen] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  const change = (next: string) => {
    if (!next || next === seen) return;
    setError(null);
    startSave(async () => {
      const r = await saveBuildingAction(quoteRecordId, seen, next);
      if (!r.ok) return setError(r.message);
      setSeen(r.saved);
    });
  };

  return (
    <span className={`qb${seen ? "" : " qb-missing"}`}>
      <select className="qb-in" value={seen} onChange={(e) => change(e.target.value)} disabled={saving} aria-label="Building type" title="Building type: the first-day text's arrival time follows it">
        {!seen && <option value="">Building type?</option>}
        {BUILDINGS.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
      {saving && <span className="faint"> Saving…</span>}
      {error && <span className="qd-err" role="alert"> {error}</span>}
    </span>
  );
}
