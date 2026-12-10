import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CrewView } from "./CrewView";
import { loadCrewPage } from "@/lib/crew/load";

/**
 * A crew page (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`): one job for the crew an
 * installer forwards the link to. Customer deployment only. No pay of any kind: the stored page has no place for it.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Job details · Titan Flooring" },
  description: "Job details from Titan Flooring.",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function CrewPageRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await loadCrewPage(token);
  if (!page) notFound();
  if (page === "error") {
    return (
      <main className="gal crew-page">
        <header className="gal-head">
          <div className="cq-logo">Titan Flooring</div>
          <h1>Job details</h1>
          <p className="muted">This page didn&apos;t load. Try again in a minute.</p>
        </header>
      </main>
    );
  }
  return <CrewView page={page} />;
}
