"use client";

import { useCallback, useRef, useState } from "react";
import { saveDescriptionAction } from "@/app/q/[id]/actions";
import { cleanDescription, DESCRIPTION_MAX } from "@/lib/quotes/group";
import { AutosaveStatus, useAutosave } from "./useAutosave";

/**
 * The quote's description (Albert, 2026-11-03), under the customer's name in the quote page header: a short
 * staff-only label ("Unit 1204 · kitchen + hall") that All quotes shows under the name, so several quotes for one
 * customer at one address can be told apart. Click to edit; it saves itself like the editor (2026-12-11, `useAutosave`),
 * Enter or Done saves now and closes, Escape closes without what wasn't saved yet; an empty box clears it.
 * Staff only: the page leaves it out in Customer view, and the customer copy never carries it.
 */
export function QuoteDescription({ quoteRecordId, initial }: { quoteRecordId: string; initial: string | null }) {
  const [seen, setSeen] = useState(initial ?? "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial ?? "");
  const [closing, setClosing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dirty = editing && (cleanDescription(draft) ?? "") !== (cleanDescription(seen) ?? "");
  const write = useCallback(
    async (text: string) => {
      const r = await saveDescriptionAction(quoteRecordId, seen, text);
      if (!r.ok) return r;
      setSeen(r.saved ?? "");
      return { ok: true as const };
    },
    [quoteRecordId, seen],
  );
  const { auto, saving, error, flush } = useAutosave({ value: draft, dirty, save: write, enabled: editing });

  const open = () => {
    setDraft(seen);
    setClosing(false);
    setEditing(true);
    requestAnimationFrame(() => input.current?.select());
  };
  const cancel = () => setEditing(false);
  /** Done: save what is waiting now, then close; a refused save keeps the box open with the reason. */
  const done = () => {
    setClosing(true);
    void flush();
  };
  // Done pressed and nothing left to save: the box is closed.
  const shown = editing && !(closing && !saving && !dirty);

  if (!shown) {
    return seen ? (
      <button type="button" className="qd qd-show" onClick={open} title="Edit the description">
        <span className="qd-text">{seen}</span>
        <span className="qd-edit" aria-hidden>Edit</span>
      </button>
    ) : (
      <button type="button" className="qd qd-add" onClick={open}>+ Add a description (unit, rooms…)</button>
    );
  }

  return (
    <div className="qd qd-form">
      <input
        ref={input}
        type="text"
        value={draft}
        maxLength={DESCRIPTION_MAX}
        onChange={(e) => {
          setClosing(false);
          setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            done();
          } else if (e.key === "Escape") cancel();
        }}
        placeholder="e.g. Unit 1204 · kitchen + hall"
        aria-label="Quote description, staff only"
        autoFocus
      />
      <button type="button" className="btn small primary" onClick={done} disabled={saving}>Done</button>
      <button type="button" className="btn small" onClick={cancel} disabled={saving}>Cancel</button>
      <AutosaveStatus auto={auto} dirty={dirty} />
      {error && <p className="qd-err" role="alert">{error}</p>}
      <p className="qd-hint">Staff only. Shows under the name on All quotes; the customer never sees it.</p>
    </div>
  );
}
