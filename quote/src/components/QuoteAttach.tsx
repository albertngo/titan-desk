"use client";

import { useRef, useState } from "react";
import { removeQuoteFileAction } from "@/app/q/[id]/actions";
import type { PickDoc } from "@/lib/files/docs";
import { UPLOAD_TYPES, uploadProblem } from "@/lib/files/uploads";

/**
 * The quote's own files to attach (Albert, 2026-12-17: "an additional manual upload in the 'attach' files send to
 * customer a custom attachement? Also an option to attach the quote as a PDF there too"; vault
 * `05_decisions/2026-12-17-quote-attach-upload-and-quote-pdf`): the quote as a PDF, files uploaded to this quote, and
 * an Upload button. Above the company files in the Email company files popup and on the Send card. Nothing starts ticked
 * except a file just uploaded.
 */
export function QuoteAttach({
  versionId,
  quotePdf,
  quotePdfNote,
  uploads,
  onUploads,
  picked,
  onChange,
  disabled = false,
}: {
  versionId: string;
  /** The quote's PDF as a tick, or null with `quotePdfNote` saying why it can't go. */
  quotePdf: PickDoc | null;
  quotePdfNote?: string | null;
  uploads: PickDoc[];
  onUploads: (uploads: PickDoc[]) => void;
  picked: string[];
  onChange: (kinds: string[]) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const flip = (kind: string, on: boolean) => onChange(on ? [...picked, kind] : picked.filter((k) => k !== kind));
  const off = disabled || busy !== null;

  async function upload(file: File) {
    setError(null);
    const problem = uploadProblem(file, uploads.length);
    if (problem) return setError(problem);
    setBusy("Uploading…");
    try {
      const body = new FormData();
      body.set("versionId", versionId);
      body.set("file", file);
      const res = await fetch("/api/attachment", { method: "POST", body });
      const r = (await res.json().catch(() => null)) as { ok: boolean; message?: string; uploads?: PickDoc[]; kind?: string } | null;
      if (!r?.ok || !r.uploads) return setError(r?.message ?? "The upload didn't go through. Try again.");
      onUploads(r.uploads);
      if (r.kind) onChange([...picked, r.kind]);
    } catch {
      setError("The upload didn't go through. Try again.");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(kind: string) {
    setError(null);
    setBusy("Removing…");
    try {
      const r = await removeQuoteFileAction(versionId, kind);
      if (!r.ok) return setError(r.message);
      onUploads(r.uploads);
      onChange(picked.filter((k) => k !== kind));
    } catch {
      setError("That didn't go through. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fpicks qa-files">
      {quotePdf ? (
        <label className={picked.includes(quotePdf.kind) ? "fpick on" : "fpick"}>
          <input type="checkbox" checked={picked.includes(quotePdf.kind)} disabled={off} onChange={(e) => flip(quotePdf.kind, e.target.checked)} />
          <span>
            <b>{quotePdf.title}</b>
            <span className="sub">{quotePdf.note}</span>
          </span>
          <span className="fpick-v">{quotePdf.chip}</span>
        </label>
      ) : quotePdfNote ? (
        <p className="sub qa-files-none">The quote as a PDF: {quotePdfNote}</p>
      ) : null}
      {uploads.map((d) => (
        <label key={d.kind} className={picked.includes(d.kind) ? "fpick on" : "fpick"}>
          <input type="checkbox" checked={picked.includes(d.kind)} disabled={off} onChange={(e) => flip(d.kind, e.target.checked)} />
          <span>
            <b>{d.title}</b>
            <span className="sub">
              {d.note} ·{" "}
              <button
                type="button"
                className="linkbtn"
                disabled={off}
                onClick={(e) => {
                  e.preventDefault();
                  remove(d.kind);
                }}
              >
                Remove
              </button>
            </span>
          </span>
          <span className="fpick-v">{d.chip}</span>
        </label>
      ))}
      <div className="qa-files-up">
        <input ref={input} type="file" accept={UPLOAD_TYPES.join(",")} hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button type="button" className="btn" disabled={off} onClick={() => input.current?.click()}>
          {busy ?? "Upload a file…"}
        </button>
        <span className="sub">PDF, JPG or PNG, up to 4 MB. Kept on this quote for next time.</span>
      </div>
      {error && <p className="note bad">{error}</p>}
    </div>
  );
}
