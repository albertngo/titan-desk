"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A bottom sheet for phones (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-app-installable-phone-shell`):
 * slides up from the bottom, a grab handle on top, the content scrolling inside, an optional footer pinned at the
 * bottom above the home bar. Closes on Escape, a tap on the shade, the close button, or a swipe down on the handle
 * or the heading. Drawn into <body> so nothing on the page can clip it, and a `.modal` opened from inside it (Report
 * a bug) still covers the screen. The page behind does not scroll while it is open.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  label,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** The sheet's name for a screen reader when the title isn't plain words. */
  label?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", esc);
      html.style.overflow = was;
      back?.focus?.();
    };
  }, [open, onClose]);

  // A sheet only ever opens on a tap, so it never draws on the server.
  if (!open || typeof document === "undefined") return null;

  // Swipe down to close: the panel follows the finger; past 90px it closes, otherwise it springs back.
  const down = (e: React.PointerEvent) => {
    start.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
  };
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > 90) onClose();
    setDrag(0);
  };

  return createPortal(
    <div className="psheet" role="presentation">
      <div className="psheet-shade" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        className={`psheet-panel${drag ? " dragging" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? (typeof title === "string" ? title : undefined)}
        tabIndex={-1}
        style={drag ? { translate: `0 ${drag}px` } : undefined}
      >
        <div className="psheet-top" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="psheet-grab" aria-hidden />
          {title && <div className="psheet-h">{title}</div>}
          <button type="button" className="psheet-x" aria-label="Close" onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="psheet-b">{children}</div>
        {footer && <div className="psheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
