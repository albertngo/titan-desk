import { TopBar } from "@/components/TopBar";
import { TimeOnQuotes } from "@/components/TimeOnQuotes";
import { requireQuoter } from "@/lib/auth";
import { loadTimeOnQuotes } from "@/lib/quotes/timeOnQuotes";

export const dynamic = "force-dynamic";

/**
 * Time on quotes (Albert, 2026-12-01: "admin access (just me) to a viewable dashboard of 'times on quotes'"; "yes build it
 * in the app"). Albert only: `loadTimeOnQuotes()` answers not found to anyone else, and only his menu links here. Reads,
 * never writes. Called TOQ on screen and at /toq (2026-12-01), so a glance at his screen names nothing. Staff time stays out of everything staff see, What's new included (2026-11-28).
 */
export default async function TimeOnQuotesPage() {
  const email = await requireQuoter();
  const data = await loadTimeOnQuotes();
  return (
    <>
      <TopBar email={email} />
      <TimeOnQuotes data={data} />
    </>
  );
}
