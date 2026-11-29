"use client";

import { useEffect } from "react";

/**
 * Financials stay in view on a computer (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-desktop-financials-sticky`).
 * The right-hand column sticks just under the page's pinned bar (the header, or the amber band on a change), so it never
 * slides behind it. This measures that bar and keeps `--pin-h` on the document; globals.css reads it. Draws nothing.
 * The editor draws its page in the browser after a placeholder, so this waits for a pinned bar to appear.
 */
export function PinOffset() {
  useEffect(() => {
    const root = document.documentElement;
    let bar: HTMLElement | null = null;
    const set = () => root.style.setProperty("--pin-h", `${bar && bar.isConnected ? Math.ceil(bar.getBoundingClientRect().height) : 0}px`);
    const sizes = new ResizeObserver(set);
    const find = () => {
      const found = [...document.querySelectorAll<HTMLElement>(".page > .change-band, .page > .ed-head")].find((el) => getComputedStyle(el).position === "sticky") ?? null;
      if (found && found !== bar) {
        if (bar) sizes.unobserve(bar);
        bar = found;
        sizes.observe(bar);
      }
      set();
      return Boolean(found);
    };
    const wait = new MutationObserver(() => {
      if (find()) wait.disconnect();
    });
    if (!find()) wait.observe(document.body, { childList: true, subtree: true });
    // A window narrowed to one column (or a phone) changes what is sticky.
    const again = () => find();
    window.addEventListener("resize", again);
    return () => {
      wait.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", again);
      root.style.removeProperty("--pin-h");
    };
  }, []);
  return null;
}
