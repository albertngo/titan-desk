import { sameStreet } from "./booking";

/**
 * Whether a job's CompanyCam project needs the job's site (Albert, 2026-12-22: CompanyCam follows an address confirmed
 * in the app, and a won job's Notion address). Only when the site has a street, and the project's street or city is
 * another one or missing. Read loosely, like `sameStreet()`: case, punctuation and "Crt" / "Court" don't count.
 */
export function camNeedsSite(project: { street: string | null; city: string | null }, site: { address: string | null; city: string | null }): boolean {
  if (!site.address?.trim()) return false;
  if (!sameStreet(project.street, site.address)) return true;
  const want = site.city?.trim().toLowerCase() ?? "";
  return want !== "" && want !== (project.city?.trim().toLowerCase() ?? "");
}
