"use client";

import { useEffect, useRef } from "react";
import { STAFF_REPORT_SECONDS } from "@/lib/activity/time";
import { useActiveClock } from "@/components/useActiveClock";
import { logStaffTimeAction } from "@/app/q/[id]/edit/actions";

/**
 * Counts the signed-in person's active time on the version open in the editor (Albert, 2026-11-28) and reports it every
 * minute and when the tab is hidden (`logStaffTime()`). Stored only, for Albert to read or ask about later: it shows
 * nothing. Switching to another version reports the time counted on the one before first.
 */
export function StaffTimer({ versionId }: { versionId: string }) {
  const pending = useRef({ id: versionId, seconds: 0 });
  const report = () => {
    const { id, seconds } = pending.current;
    if (seconds < 1 || !/^rec/.test(id)) return;
    pending.current = { id, seconds: 0 };
    logStaffTimeAction(id, seconds).catch(() => undefined);
  };
  useEffect(() => {
    if (pending.current.id === versionId) return;
    report();
    pending.current = { id: versionId, seconds: 0 };
  }, [versionId]);
  useActiveClock({
    everySeconds: STAFF_REPORT_SECONDS,
    tick: () => {
      pending.current.seconds += 1;
    },
    flush: report,
  });
  return null;
}
