import { NextResponse } from "next/server";
import { cronOk } from "@/lib/cron";
import { followUpKeyOk } from "@/lib/quotes/followup";
import { runPaymentReminders } from "@/lib/quotes/paymentRequest";

/**
 * The automatic payment reminder (Albert, 2026-11-27, step 2b), called hourly by Vercel's cron (quote/vercel.json,
 * since 2026-12-01), never by a browser. The proxy lets /api/followups through without a sign-in.
 *
 *   GET      → Vercel's cron: `Authorization: Bearer <CRON_SECRET>`, then the same run with the follow-up key
 *   POST {}  → by hand (the workflow's Run button): the key in x-quote-key (QUOTE_FOLLOWUP_KEY)
 *
 * Either way runPaymentReminders checks QUOTE_FOLLOWUP_KEY again and sends the reminders due now.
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
    const r = await runPaymentReminders(key);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });
  } catch (e) {
    console.error("payment reminders", e);
    return NextResponse.json({ ok: false, message: "Payment reminders failed." }, { status: 502 });
  }
}
