import { NextResponse } from "next/server";
import { cronOk } from "@/lib/cron";
import { activityKeyOk, noteSentLinks, noteSummaries, recordActivity, recordTime } from "@/lib/quotes/activity";

/**
 * Open tracking (2026-10-27), called by the customer deployment and, once a day, Vercel's cron (since
 * 2026-12-13; vault `05_decisions/2026-12-13-vercel-cron-app-jobs-first`: GitHub's schedule dropped and
 * delayed runs), never by a browser. The proxy lets this path through without a sign-in; the shared key in
 * the x-quote-key header is checked here and again in every function it calls.
 *
 *   GET (Vercel's cron, `Authorization: Bearer <CRON_SECRET>`) → the three-day summary comments, with the activity key
 *
 *   POST {token, kind: "open" | "pdf", device}   → count it; the first open posts a GHL comment
 *   POST {token, kind: "time", visit, seconds, options, device} → the customer's time on the page (2026-11-28)
 *   POST {step: "summaries"}                      → the three-day summary comments
 *   POST {step: "sent-notes", versionIds: [...]}  → once, by hand: the send note for versions sent before 2026-11-05
 */

export const dynamic = "force-dynamic";
// The daily run posts up to ten comments, each a few GHL and Airtable calls.
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!cronOk(req.headers.get("authorization"))) return NextResponse.json({ ok: false, message: "Wrong or missing key." }, { status: 401 });
  try {
    const r = await noteSummaries(process.env.QUOTE_ACTIVITY_KEY ?? null);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });
  } catch (e) {
    console.error("activity", e);
    return NextResponse.json({ ok: false, message: "Activity step failed." }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const key = req.headers.get("x-quote-key");
  if (!activityKeyOk(key)) return NextResponse.json({ ok: false, message: "Wrong or missing key." }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send JSON." }, { status: 400 });
  }
  try {
    const step = (body as { step?: unknown })?.step;
    const r =
      step === "summaries" ? await noteSummaries(key)
      : step === "sent-notes" ? await noteSentLinks(key, (body as { versionIds?: unknown }).versionIds)
      : (body as { kind?: unknown })?.kind === "time" ? await recordTime(key, body)
      : await recordActivity(key, body);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });
  } catch (e) {
    console.error("activity", e);
    return NextResponse.json({ ok: false, message: "Activity step failed." }, { status: 502 });
  }
}
