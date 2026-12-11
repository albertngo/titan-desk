"use client";

import { useCallback, useState } from "react";
import { saveInstructionsAction } from "@/app/q/[id]/actions";
import { AutosaveStatus, useAutosave } from "./useAutosave";
import { crewNoteOf, MAX_TEXT, parseInstructions, withCrewNote } from "@/lib/instructions/model";

/**
 * A payout card's "Note for the crew" (Albert, 2026-12-10; vault
 * `05_decisions/2026-12-10-special-instructions-capture-then-review`): typed beside the pay, kept apart from it. It is
 * saved as a Special Instructions manual item for this card's installer alone (Quotes → Installer Instructions), so it
 * shows on the Instructions tab and in their Project Week dropdown, never on the card picture. `seen` is shared by
 * every card on the tab, so two notes saved one after the other don't refuse each other. Saves itself like the editor
 * (2026-12-11, `useAutosave`).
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
  const dirty = text.trim() !== stored;
  const write = useCallback(
    async (note: string) => {
      if (!installer) return { ok: true as const };
      const r = await saveInstructionsAction(quoteRecordId, seen, withCrewNote(parseInstructions(seen), cardId, note, installer));
      if (!r.ok) return r;
      onSaved(r.saved);
      return { ok: true as const };
    },
    [installer, quoteRecordId, seen, cardId, onSaved],
  );
  const { auto, error } = useAutosave({ value: text, dirty, save: write, enabled: installer !== null });

  return (
    <div className="rm-f po-note po-crew">
      <span>Note for the crew · not on the card</span>
      <textarea
        className="in area"
        maxLength={MAX_TEXT}
        disabled={!installer}
        placeholder={installer ? "e.g. Bring the long level; the hallway dips by the stairs" : "Pick the person from Titan Team first"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Note for the crew"
      />
      <div className="po-crew-f">
        <span className="faint">{installer ? `Goes to ${installer.name}'s Special instructions` : ""}</span>
        {installer && <AutosaveStatus auto={auto} dirty={dirty} />}
      </div>
      {error && <p className="banner bad">{error}</p>}
    </div>
  );
}
