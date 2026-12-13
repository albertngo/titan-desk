import { NextResponse } from "next/server";
import { cronOk } from "@/lib/cron";
import { followUpKeyOk, runRecheck } from "@/lib/quotes/followup";

/**
 * The twice-a-day recheck (Albert, 2026-11-13), never called by a browser. Since 2026-12-13 Vercel's cron calls it
 * (quote/vercel.json; vault `05_decisions/2026-12-13-vercel-cron-app-jobs-first`): GitHub's schedule dropped and delayed
 * runs. The proxy lets /api/followups through without a sign-in. It rewrites briefs and looks for prices given by text
 * or on a call. It sends nothing.
 *
 *   GET      → Vercel's cron: `Authorization: Bearer <CRON_SECRET>`, then the same run with the follow-up key
 *   POST {}  → by hand (.github/workflows/quote-recheck.yml's Run button): the key in x-quote-key (QUOTE_FOLLOWUP_KEY)
 *
 * Either way runRecheck checks QUOTE_FOLLOWUP_KEY again.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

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
    const r = await runRecheck(key);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });
  } catch (e) {
    console.error("recheck", e);
    return NextResponse.json({ ok: false, message: "Recheck failed." }, { status: 502 });
  }
}
