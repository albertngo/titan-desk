import type { ReactNode } from "react";

/**
 * One area's choices in a box (Albert, 2026-12-17: "one space per area… the flooring and stair separation brings the
 * options"; vault 05_decisions/2026-12-17-quote-parts-are-areas-scope-splits): the area as its heading, its Flooring and
 * Stairs questions inside. With no area (an option left uncategorised, or one choice only) the questions stand alone.
 * Shared by the customer's Accept panel and the schedule at the bottom of the page.
 */
export function AreaBox({ area, children }: { area: string | null; children: ReactNode }) {
  if (!area) return <>{children}</>;
  return (
    <div className="acc-area" role="group" aria-label={area}>
      <h3 className="acc-area-h">{area}</h3>
      {children}
    </div>
  );
}
