import { NextResponse } from "next/server";
import { cronOk } from "@/lib/cron";
import { followUpKeyOk, runAutoFollowUps } from "@/lib/quotes/followup";

/**
 * Stage 2 of the app's measured follow-ups (Albert, 2026-11-09), called hourly by Vercel's cron (quote/vercel.json,
 * since 2026-12-01; GitHub's schedule ran about twice a day), never by a browser. The proxy lets this path through
 * without a sign-in. It sends nothing unless Settings' Automatic follow-ups is on, which is Albert's switch.
 *
 *   GET      → Vercel's cron: `Authorization: Bearer <CRON_SECRET>`, then the same run with the follow-up key
 *   POST {}  → by hand (the workflow's Run button): the shared key in x-quote-key (QUOTE_FOLLOWUP_KEY)
 *
 * Either way runAutoFollowUps checks QUOTE_FOLLOWUP_KEY again and sends the routine follow-ups that pass every
 * guardrail (at most ten).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  if (!cronOk(req.headers.get("authorization"))) return NextResponse.json({ ok: false, message: "Wrong or missing key." }, { status: 401 });
  return run(process.env.QUOTE_FOLLOWUP_KEY ?? null);
}

export async function POST(req: Request) {
  const key = req.headers.get("x-quote-key");
  if (!followUpKeyOk(key)) return NextResponse.json({ ok: false, message: "Wrong or missing key." }, { status: 401 });
  return run(key);
}

async function run(key: string | null) {
  try {
    const r = await runAutoFollowUps(key);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });
  } catch (e) {
    console.error("followups", e);
    return NextResponse.json({ ok: false, message: "Follow-up run failed." }, { status: 502 });
  }
}
