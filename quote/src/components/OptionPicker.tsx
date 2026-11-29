"use client";

import Link from "next/link";
import { useState } from "react";
import { pickerCount, pickerGroups } from "@/lib/phone/tabs";
import { Sheet } from "./Sheet";
import { BlendTick } from "./Blend";

export type PickerItem = {
  id: string;
  name: string;
  total: string;
  /** Staff only; null in Customer view. */
  margin: string | null;
  part?: string | null;
  /** Flooring or Stairs: the list puts a divider between them (Albert, 2026-11-29). */
  scope?: string | null;
  accepted?: boolean;
  notOffered?: boolean;
  /** The quote page links to each option; the editor switches in place with onPick. */
  href?: string;
};

/**
 * Options on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-phone-option-picker`: "For sharif, I
 * only see one option"). One full-width button says which option is on screen and how many there are; it opens a sheet
 * listing every option by its full name with its total (and margin for staff). Hidden on a computer, which keeps tabs.
 */
export function OptionPicker({ items, currentId, onPick, blendKey = null }: { items: PickerItem[]; currentId: string | null; onPick?: (id: string) => void; blendKey?: string | null }) {
  const [open, setOpen] = useState(false);
  const index = items.findIndex((i) => i.id === currentId);
  const current = index >= 0 ? items[index] : null;
  if (items.length === 0) return null;
  return (
    <>
      <button type="button" className="opick" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <span className="opick-t">
          <span className="opick-k">{pickerCount(index, items.length)}</span>
          <b>{current ? current.name || "Untitled" : "Pick an option"}</b>
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Options (${items.length})`}>
        {pickerGroups(items).map((g) => (
        <div className="opick-g" key={g.scope ?? "all"}>
        {g.scope && <div className="opick-gh">{g.scope}</div>}
        <ul className="opick-l">
          {g.items.map((it) => {
            const on = it.id === currentId;
            const notes = [it.part, it.accepted ? "✓ Accepted" : null, it.notOffered ? "Not offered" : null].filter(Boolean).join(" · ");
            const body = (
              <>
                <span className="opick-n">
                  <b>{it.name || "Untitled"}</b>
                  {notes && <span>{notes}</span>}
                </span>
                <span className="opick-v">
                  <b>{it.total}</b>
                  {it.margin && <span>{it.margin} margin</span>}
                </span>
                {/* With ticks on the left (blended Financials), the open option is a dot, not a second tick. */}
                <span className="opick-c" aria-hidden>{on ? (blendKey ? "●" : "✓") : ""}</span>
              </>
            );
            const cls = ["opick-i", on ? "on" : "", it.notOffered ? "off" : ""].filter(Boolean).join(" ");
            return (
              <li key={it.id} className={blendKey ? "opick-ticked" : undefined}>
                {/* Blended Financials (Albert, 2026-11-29): tick an option to add it in; staff only. */}
                {blendKey && <BlendTick blendKey={blendKey} option={{ id: it.id, notOffered: it.notOffered, accepted: it.accepted }} label={it.name || "this option"} />}
                {it.href ? (
                  <Link className={cls} href={it.href} aria-current={on ? "page" : undefined} onClick={() => setOpen(false)}>
                    {body}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={cls}
                    aria-current={on ? "true" : undefined}
                    onClick={() => {
                      onPick?.(it.id);
                      setOpen(false);
                    }}
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </div>
        ))}
      </Sheet>
    </>
  );
}
