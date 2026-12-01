"use client";

import { useId, type ReactNode } from "react";

/**
 * An (i) with detail on hover, focus or tap (Albert, 2026-12-01: "NOT move the screen or cards. So either it is scrrollable
 * or in an 'i' hover. Keep this rules for all aspects of the app"). The detail floats over the page, so nothing around it
 * moves. `align` "right" opens it leftwards, for something at a card's right edge.
 */
export function Info({ label, children, align = "center" }: { label: string; children: ReactNode; align?: "center" | "right" }) {
  const id = useId();
  return (
    <span className={`pc-tip info${align === "right" ? " info-r" : ""}`}>
      <button type="button" className="pc-i" aria-describedby={id} aria-label={label}>
        i
      </button>
      <span role="tooltip" id={id} className="pc-tipbox">
        {children}
      </span>
    </span>
  );
}
