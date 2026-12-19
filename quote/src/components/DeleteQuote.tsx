"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { deletePreviewAction, deleteQuoteAction } from "@/app/q/[id]/actions";
import { CONFIRM_WORD, confirmOk, type DeletePreview, type DeleteResult } from "@/lib/quotes/deletePlan";

/**
 * Delete quote, project and opportunity (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity):
 * the confirm box. It reads what the delete would do first (each part, and any money on the quote, "Allow, but warn"),
 * and the red button stays off until "Delete" is typed. The server checks the word and that it is Albert again.
 */
export function DeleteQuote({ versionId, onClose }: { versionId: string; onClose: () => void }) {
  const [preview, setPreview] = useState<DeletePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<DeleteResult | null>(null);
  const [busy, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    deletePreviewAction(versionId)
      .then((r) => {
        if (!live) return;
        if (r.ok) setPreview(r.preview);
        else setError(r.message);
      })
      .catch(() => live && setError("That couldn't be read. Try again in a moment."));
    return () => {
      live = false;
    };
  }, [versionId]);
  useEffect(() => {
    if (preview) input.current?.focus();
  }, [preview]);

  const done = result?.ok === true;
  const close = () => !busy && !done && onClose();
  const go = () => {
    if (!confirmOk(typed) || busy) return;
    start(async () => setResult(await deleteQuoteAction(versionId, typed).catch(() => ({ ok: false as const, message: "That didn't go through. Try again in a moment." }))));
  };

  // On document.body (2026-12-19): the editor's sticky header has a backdrop blur, which made it the box a fixed
  // popup is placed in, so the popup was cut off to the header and picked up its button styles.
  return createPortal(
    <div className="modal modal-top" role="dialog" aria-modal="true" aria-label="Delete quote, project and opportunity" onClick={close} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="modal-card del-q" onClick={(e) => e.stopPropagation()}>
        <div className="card-h">
          Delete quote, project and opportunity
          {!done && (
            <button type="button" className="linkbtn right" onClick={close} disabled={busy}>
              Cancel
            </button>
          )}
        </div>
        <div className="card-b">
          {error && <p className="note bad">{error}</p>}
          {!error && !preview && <p className="sub">Reading what this would delete…</p>}
          {preview && !done && (
            <>
              <p>
                <b>{preview.quoteNumber ?? "This quote"}</b>
                {preview.customerName ? ` for ${preview.customerName}` : ""}: the quote and its {preview.versions} version{preview.versions === 1 ? "" : "s"} are hidden everywhere in the app, and their customer links stop working. They stay in Airtable (untick Deleted to bring them back).
              </p>
              <ul className="del-parts">
                {preview.parts.map((p) => (
                  <li key={p.what} className={p.action}>
                    <b>{p.label}</b>: {p.action === "delete" ? (p.what === "opportunity" ? "deleted in GHL, for good (the contact stays)" : p.what === "project" ? "moved to Notion's Trash (30 days to restore)" : "moved to the OneDrive recycle bin") : p.why}
                  </li>
                ))}
              </ul>
              {preview.money.length > 0 && (
                <div className="del-money" role="note">
                  <b>Money on this quote</b>
                  <ul>
                    {preview.money.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                  <span>Deleting doesn&apos;t touch these. Sort them out separately.</span>
                </div>
              )}
              <label className="del-type">
                <span>
                  Type <b>{CONFIRM_WORD}</b> to confirm
                </span>
                <input ref={input} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} autoComplete="off" spellCheck={false} aria-label={`Type ${CONFIRM_WORD} to confirm`} disabled={busy} />
              </label>
              {result && !result.ok && <p className="note bad">{result.message}</p>}
              <div className="hst-all-acts">
                <button type="button" className="btn danger" disabled={!confirmOk(typed) || busy} onClick={go}>
                  {busy ? "Deleting…" : "Delete quote, project and opportunity"}
                </button>
                <button type="button" className="btn" onClick={close} disabled={busy}>
                  Cancel
                </button>
              </div>
            </>
          )}
          {done && result.ok && (
            <>
              <p className="note">{result.message}</p>
              <ul className="del-parts">
                {result.outcomes.map((o) => (
                  <li key={o.what} className={o.done ? "delete" : "skip"}>
                    <b>{o.label}</b>: {o.note}
                  </li>
                ))}
              </ul>
              <div className="hst-all-acts">
                <Link className="btn primary" href="/">
                  Back to All quotes
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
