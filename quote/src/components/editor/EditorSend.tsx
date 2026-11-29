"use client";

import { createContext, type ReactNode } from "react";

/**
 * The Send card inside the editor (Albert, 2026-11-06: "Send option card WITHIN the 'edit' screen is also
 * available"). The editor knows its own unsaved changes, which a same-tab storage read cannot see, so it tells
 * the card here; null outside the editor, where the card reads this device's storage as before.
 *
 * `basis` (2026-11-29) is the editor's Goes out as switch, drawn as the card's first row so the basis is checked before
 * sending; null when the version can't switch (sent, or a change).
 */
export const EditorSend = createContext<{ unsavedAt: string | null; basis?: ReactNode } | null>(null);
