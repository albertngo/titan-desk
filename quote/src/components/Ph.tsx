import type { ReactNode } from "react";
import type { QuoteTab } from "@/lib/phone/tabs";

/**
 * A block of the quote page tagged with its tab on a phone (Albert, 2026-11-29; vault
 * `05_decisions/2026-11-29-quote-page-phone-tabs`). On a computer the wrapper is `display: contents`, so the page is
 * laid out exactly as before; at 640px or less phone.css shows only the blocks of the tab picked in QuoteTabs, and
 * `order` sets the Send tab's order. "none" hides a block on a phone (its copy lives elsewhere there); `only` blocks
 * never show on a computer.
 */
export function Ph({ tab, order, only = false, children }: { tab: QuoteTab | "none"; order?: number; only?: boolean; children: ReactNode }) {
  if (children === null || children === undefined || children === false) return null;
  return (
    <div className={only ? "ph-wrap ph-only" : "ph-wrap"} data-ph={tab} data-ph-o={order}>
      {children}
    </div>
  );
}
