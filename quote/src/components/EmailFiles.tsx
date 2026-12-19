"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { companyFilesPickAction, emailCompanyFilesAction } from "@/app/q/[id]/actions";
import { CC_MAX, NOTE_MAX } from "@/lib/files/emailPlan";
import type { PickDoc } from "@/lib/files/docs";
import { FilePicks } from "./FilePicks";
import { QuoteAttach } from "./QuoteAttach";

/**
 * Email company files (Albert, 2026-12-07: "outside on main edit screen (popup modal)"; vault
 * `05_decisions/2026-12-07-quote-email-company-files`): tick the WSIB certificate, insurance, warranty or anything else
 * in Company files' "Warranty, insurance & terms" (and since 2026-12-07 "Product specs"), and they go to the quote's
 * contact as attachments, from the office. Opened from the editor's ⋯ menu, and on a phone from the Customer tab.
 */
export function EmailFiles({ versionId, onClose }: { versionId: string; onClose: () => void }) {
  const [docs, setDocs] = useState<PickDoc[] | null>(null);
  // The quote's own files (2026-12-17): its PDF and files uploaded to it by hand.
  const [uploads, setUploads] = useState<PickDoc[]>([]);
  const [quotePdf, setQuotePdf] = useState<{ pick: PickDoc | null; why: string | null }>({ pick: null, why: null });
  const [to, setTo] = useState<{ name: string | null; email: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [cc, setCc] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    let live = true;
    companyFilesPickAction(versionId)
      .then((r) => {
        if (!live) return;
        if (r.ok) {
          setDocs(r.docs);
          setUploads(r.uploads);
          setQuotePdf({ pick: r.quotePdf, why: r.quotePdfWhy });
          setTo(r.to);
        } else setError(r.message);
      })
      .catch(() => live && setError("The files couldn't be read. Try again in a moment."));
    return () => {
      live = false;
    };
  }, [versionId]);

  const done = result?.ok === true;
  const close = () => !busy && onClose();
  const go = () => {
    if (busy || picked.length === 0 || !to?.email) return;
    setResult(null);
    start(async () => setResult(await emailCompanyFilesAction(versionId, { kinds: picked, cc, note }).catch(() => ({ ok: false, message: "That didn't go through. Try again in a moment." }))));
  };

  // On document.body (2026-12-19): the editor's sticky header has a backdrop blur, which made it the box a fixed
  // popup is placed in, so the popup was cut off to the header and picked up its button styles.
  return createPortal(
    <div className="modal modal-top" role="dialog" aria-modal="true" aria-label="Email company files" onClick={close} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="modal-card ef" onClick={(e) => e.stopPropagation()}>
        <div className="card-h">
          Email company files
          <button type="button" className="linkbtn right" onClick={close} disabled={busy}>
            {done ? "Close" : "Cancel"}
          </button>
        </div>
        <div className="card-b">
          {error && <p className="note bad">{error}</p>}
          {!error && !docs && <p className="sub">Reading the company files…</p>}
          {docs && to && !done && (
            <>
              <p className="ef-to">
                <span className="faint">To</span> <b>{to.name ?? "This contact"}</b> {to.email ? <span className="faint">{to.email}</span> : <span className="ef-bad">has no email address in GHL. Add one there first.</span>}
              </p>
              <label className="ef-field">
                <span>
                  Cc <span className="faint">optional, up to {CC_MAX}, e.g. the builder&apos;s office</span>
                </span>
                <input type="text" inputMode="email" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="name@company.ca" autoComplete="off" spellCheck={false} disabled={busy} />
              </label>
              <div className="ef-group">
                <span className="ef-h">This quote</span>
                <QuoteAttach versionId={versionId} quotePdf={quotePdf.pick} quotePdfNote={quotePdf.why} uploads={uploads} onUploads={setUploads} picked={picked} onChange={setPicked} disabled={busy} />
              </div>
              <div className="ef-group">
                <span className="ef-h">{docs.some((d) => d.group === "Product specs") ? "Company files" : "Warranty, insurance & terms"}</span>
                {docs.length ? <FilePicks docs={docs} picked={picked} onChange={setPicked} disabled={busy} /> : <p className="sub">The company files can&apos;t be read right now. Try again in a minute.</p>}
              </div>
              <label className="ef-field">
                <span>
                  Note <span className="faint">optional, shown in the email</span>
                </span>
                <textarea rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
              </label>
              <p className="sub">They get each file as an attachment (a PDF, or a picture for a spec sheet or upload saved as one), from the office email, with you cc&apos;d. A note goes on the GHL contact.</p>
              {result && !result.ok && <p className="note bad">{result.message}</p>}
              <div className="hst-all-acts">
                <button type="button" className="btn primary" disabled={busy || picked.length === 0 || !to.email} onClick={go}>
                  {busy ? "Sending…" : picked.length === 0 ? "Tick a file to send" : `Send ${picked.length} file${picked.length === 1 ? "" : "s"}`}
                </button>
                <button type="button" className="btn" onClick={close} disabled={busy}>
                  Cancel
                </button>
              </div>
            </>
          )}
          {done && <p className="note">{result.message}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
