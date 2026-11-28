"use client";

import { useState } from "react";

/**
 * + New contractor in the editor (Albert, 2026-11-28: "The 'New contractor' technically should come from the quoting
 * side", then "once it saves it creates the Titan Team Row and Selects in Airtable with the copied rates from the line
 * item"). Only the name is asked here; nothing is made until the quote saves (src/lib/quotes/newContractor.ts).
 */
export function NewContractorForm({ forWhat, onUse, onCancel }: { forWhat: string; onUse: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const clean = name.trim().replace(/\s+/g, " ");
  return (
    <form
      className="new-contractor"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean.length >= 2) onUse(clean.slice(0, 80));
      }}
    >
      <p className="nc-h">New contractor for {forWhat}</p>
      <label className="nc-f">
        <span>Their name, as it should read in Notion, the Rate Card and the payout card</span>
        <input className="in" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <p className="muted nc-note">When the quote saves, they get a Titan Team row in Notion and their own Rate Card rows, copied from the rates on these lines and marked Needs Review. Until you review them, their rates follow the rows they were copied from.</p>
      <div className="nc-acts">
        <button type="submit" className="btn small primary" disabled={clean.length < 2}>Use {clean || "them"}</button>
        <button type="button" className="btn small" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
