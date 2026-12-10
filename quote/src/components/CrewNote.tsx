"use client";

import { useState, useTransition } from "react";
import { saveInstructionsAction } from "@/app/q/[id]/actions";
import { crewNoteOf, MAX_TEXT, parseInstructions, withCrewNote } from "@/lib/instructions/model";

/**
 * A payout card's "Note for the crew" (Albert, 2026-12-10; vault
 * `05_decisions/2026-12-10-special-instructions-capture-then-review`): typed beside the pay, kept apart from it. It is
 * saved as a Special Instructions manual item for this card's installer alone (Quotes → Installer Instructions), so it
 * shows on the Instructions tab and in their Project Week dropdown, never on the card picture. `seen` is shared by
 * every card on the tab, so two notes saved one after the other don't refuse each other.
 */
export function CrewNote({
  quoteRecordId,
  cardId,
  installer,
  seen,
  onSaved,
}: {
  quoteRecordId: string;
  cardId: string;
  /** The card's Titan Team person; null until one is picked. */
  installer: { id: string; name: string } | null;
  seen: string;
  onSaved: (raw: string) => void;
}) {
  const stored = crewNoteOf(parseInstructions(seen), cardId);
  const [text, setText] = useState(stored);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const dirty = text.trim() !== stored;

  function save() {
    if (!installer) return;
    setError(null);
    start(async () => {
      const next = withCrewNote(parseInstructions(seen), cardId, text, installer);
      const r = await saveInstructionsAction(quoteRecordId, seen, next);
      if (r.ok) onSaved(r.saved);
      else setError(r.message);
    });
  }

  return (
    <div className="rm-f po-note po-crew">
      <span>Note for the crew · not on the card</span>
      <textarea
        className="in area"
        maxLength={MAX_TEXT}
        disabled={!installer || saving}
        placeholder={installer ? "e.g. Bring the long level; the hallway dips by the stairs" : "Pick the person from Titan Team first"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Note for the crew"
      />
      <div className="po-crew-f">
        <span className="faint">{installer ? `Goes to ${installer.name}'s Special instructions` : ""}</span>
        <button type="button" className="btn small" disabled={!installer || !dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save note"}
        </button>
      </div>
      {error && <p className="banner bad">{error}</p>}
    </div>
  );
}
