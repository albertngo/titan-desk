"use client";

import type { PickDoc } from "@/lib/files/docs";

/**
 * Company files to tick (2026-12-07; vault `05_decisions/2026-12-07-quote-email-company-files`): the editor's Email
 * company files popup, the Send card and the customer's Accept all use this list. Nothing starts ticked. Staff see the
 * date each was saved and a warning on a WSIB certificate that's probably expired; a customer sees the names only.
 */
export function FilePicks({ docs, picked, onChange, disabled = false, staff = true }: { docs: PickDoc[]; picked: string[]; onChange: (kinds: string[]) => void; disabled?: boolean; staff?: boolean }) {
  const all = docs.length > 0 && docs.every((d) => picked.includes(d.kind));
  const flip = (kind: string, on: boolean) => onChange(on ? [...picked, kind] : picked.filter((k) => k !== kind));
  return (
    <div className="fpicks">
      {docs.length > 1 && (
        <button type="button" className="linkbtn fpicks-all" disabled={disabled} onClick={() => onChange(all ? [] : docs.map((d) => d.kind))}>
          {all ? "Clear all" : "Select all"}
        </button>
      )}
      {docs.map((d) => (
        <label key={d.kind} className={picked.includes(d.kind) ? "fpick on" : "fpick"}>
          <input type="checkbox" checked={picked.includes(d.kind)} disabled={disabled} onChange={(e) => flip(d.kind, e.target.checked)} />
          <span>
            <b>{d.title}</b>
            {staff ? <span className="sub">{d.note}</span> : null}
            {staff && d.stale ? <span className="sub fpick-warn">Saved over 90 days ago: a WSIB certificate this old has probably expired. Check it before sending.</span> : null}
          </span>
          {staff ? <span className="fpick-v">{d.chip}</span> : null}
        </label>
      ))}
    </div>
  );
}
