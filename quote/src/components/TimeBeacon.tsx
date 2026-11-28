"use client";

import { useRef, useState } from "react";
import { CUSTOMER_REPORT_SECONDS } from "@/lib/activity/time";
import { useViewReport } from "@/components/ViewedOptions";
import { useActiveClock } from "@/components/useActiveClock";

/**
 * How long the customer spends on their quote (Albert, 2026-11-28), and on each option: counted only while the page is
 * on screen and they are there (`useActiveClock`), per visit (a page load). The page posts its visit's running totals
 * to `path` (/c/<token>/time), which the customer deployment passes to the staff app like an open. Staff opening the
 * link with #staff are never counted, as with opens (SeenBeacon). Inside `ViewedOptions`, for the option on screen.
 */
export function TimeBeacon({ path }: { path: string }) {
  const viewing = useViewReport();
  const [visit] = useState(() => Math.random().toString(36).slice(2, 12).padEnd(8, "0"));
  const seconds = useRef(0);
  const options = useRef<Record<string, number>>({});
  const sentAt = useRef(0);
  const [off] = useState(() => typeof window !== "undefined" && window.location.hash === "#staff");

  useActiveClock({
    off,
    everySeconds: CUSTOMER_REPORT_SECONDS,
    tick: () => {
      seconds.current += 1;
      for (const { index } of Object.values(viewing?.viewed ?? {})) options.current[index] = (options.current[index] ?? 0) + 1;
    },
    flush: () => {
      if (seconds.current < 2 || seconds.current === sentAt.current) return;
      sentAt.current = seconds.current;
      const body = JSON.stringify({ visit, seconds: seconds.current, options: options.current });
      const blob = new Blob([body], { type: "application/json" });
      if (!navigator.sendBeacon?.(path, blob)) fetch(path, { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => undefined);
    },
  });
  return null;
}
