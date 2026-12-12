import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { setLogMark } from "@/lib/quotes/history";

/**
 * Who a Claude connector call is acting as (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`).
 *
 * The Quotes connector (`/mcp`) has no browser cookie: it signs people in with the same Microsoft
 * sign-in and carries their email in a signed token. `runAs()` holds that person for one tool call,
 * and `src/lib/auth.ts` reads it, so every lib function that checks the quoter allowlist still does,
 * for the real person, and every Edit Log line names them.
 *
 * Two scopes:
 * - `read`: anyone the connector lets in (QUOTE_MCP_READERS, @titanfloors.ca). The quoter check passes
 *   for loading, and the Airtable client refuses every write while a read is running.
 * - `write`: only a quoter (QUOTE_ALLOWED_EMAILS), checked again by requireQuoter as in the app.
 *
 * Only `src/lib/mcp/server.ts` calls `runAs`, for a person `src/app/mcp/route.ts` has verified from the token. Nothing a
 * browser sends can set it.
 */

export type Acting = { email: string; name: string | null; scope: "read" | "write"; via: "Claude" };

const store = new AsyncLocalStorage<Acting>();

export function runAs<T>(who: Acting, fn: () => Promise<T>): Promise<T> {
  return store.run(Object.freeze({ ...who, email: who.email.trim().toLowerCase() }), fn);
}

/** The person a connector call is acting as, or null for an ordinary page or action. */
export const acting = (): Acting | null => store.getStore() ?? null;

/** " (via Claude)" on Edit Log lines and GHL notes while a connector call runs; "" otherwise. */
export const viaMark = (): string => (store.getStore() ? " (via Claude)" : "");
setLogMark(viaMark);

/** Thrown in place of redirect() when a connector call fails the quoter check: a tool error, not a page. */
export class NotAllowed extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAllowed";
  }
}
