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
