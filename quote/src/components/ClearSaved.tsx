"use client";

import { useEffect } from "react";
import { clearSaved } from "@/lib/device/savedReads";

/** Someone without quoting access (2026-12-06): any reads saved on this computer go, as on signing out. */
export function ClearSaved() {
  useEffect(() => clearSaved(), []);
  return null;
}
