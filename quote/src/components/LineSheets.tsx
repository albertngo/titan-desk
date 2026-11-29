"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The quote page's lines on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-page-phone-tabs`): each
 * line is one short row (`td.ph-sum`, drawn on the server in OptionSheet); a tap turns that row into a read-only sheet
 * from the bottom with every figure the computer shows. Done, the close button, a tap outside or Escape closes it.
 * Rows are found by `data-line`; nothing here reads or changes money.
 */
export function LineSheets({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const box = root.current;
    if (!box || !open) return;
    const row = box.querySelector<HTMLElement>(`tr[data-line="${CSS.escape(open)}"]`);
    row?.classList.add("ph-open");
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", esc);
    return () => {
      row?.classList.remove("ph-open");
      html.style.overflow = was;
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const onClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-line-close]")) return setOpen(null);
    const btn = t.closest("[data-line-open]");
    if (btn) setOpen(btn.closest("tr")?.getAttribute("data-line") ?? null);
  };

  return (
    // The rows' own buttons carry the keyboard; this only hears their clicks.
    <div ref={root} className="lsheets" onClick={onClick}>
      {open && <div className="ph-shade" aria-hidden onClick={() => setOpen(null)} />}
      {children}
    </div>
  );
}
