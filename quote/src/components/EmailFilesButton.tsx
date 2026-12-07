"use client";

import { useState } from "react";
import { EmailFiles } from "./EmailFiles";

/** Email company files on a phone (2026-12-07): the Job card's button for the popup the computer opens from the ⋯ menu. */
export function EmailFilesButton({ versionId }: { versionId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} title="Email the contact the WSIB certificate, insurance, warranty or other company files, attached as PDFs">
        Email company files
      </button>
      {open && <EmailFiles versionId={versionId} onClose={() => setOpen(false)} />}
    </>
  );
}
