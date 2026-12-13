import { timingSafeEqual } from "node:crypto";
import { isCustomerDeployment } from "@/lib/mode";

/**
 * Vercel's cron (2026-12-01; vault `05_decisions/2026-12-01-follow-up-run-on-vercel-cron`): it calls a path with GET
 * and `Authorization: Bearer <CRON_SECRET>`. Constant-time; an unset secret turns every cron off, never opens it, and
 * the customer deployment answers no cron.
 */
export function cronOk(authorization: string | null): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !authorization || isCustomerDeployment()) return false;
  const a = Buffer.from(authorization);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Which scheduled run a cron call asks for (2026-12-13; vault `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`):
 * the `?scope=` in its vercel.json path, else the schedule Vercel names in `x-vercel-cron-schedule` (Vercel's docs don't
 * promise a path's query string is kept), else null. Only read after cronOk; each route still accepts only its own
 * scheduled scopes.
 */
export function cronScope(params: URLSearchParams, headers: Headers, bySchedule: Record<string, string>): string | null {
  const asked = params.get("scope");
  if (asked !== null) return asked;
  const schedule = headers.get("x-vercel-cron-schedule")?.trim() ?? "";
  return Object.hasOwn(bySchedule, schedule) ? bySchedule[schedule] : null;
}
