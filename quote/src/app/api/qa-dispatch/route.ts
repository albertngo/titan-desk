import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { cronOk, cronScope } from "@/lib/cron";
import { isCustomerDeployment } from "@/lib/mode";
import { runQaDispatch, type QaScope } from "@/lib/qaDispatch/run";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * The QA dispatch (Albert, 2026-12-11: "move it into the app like Project Week"; vault
 * `05_decisions/2026-12-11-qa-board-in-quote-app`). A path without a sign-in, like /api/project-week, with the same key
 * (QUOTE_PROJECT_WEEK_KEY in the `x-project-week-key` header; constant-time; unset = off).
 *
 * - POST `?scope=notify`: the Notify Contractor button on a QA Work Order. Notion sends the work order as `data`; only
 *   its id is used, and the run checks it is a QA Work Order still on Sending.....
 * - GET `?scope=weekly`: the Sunday send. Since 2026-12-13 Vercel's cron calls it (`quote/vercel.json`,
 *   `Authorization: Bearer <CRON_SECRET>`; vault `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`), because
 *   GitHub Actions never ran it on schedule. The run checks the Toronto clock itself and does nothing until QA texts
 *   are live.
 * - POST `?scope=weekly`: the same, by hand with the key (`.github/workflows/quote-qa-dispatch.yml`, now a Run button
 *   only). A GET never accepts `notify`.
 *
 * A run reads several databases one request at a time, longer than Notion's button waits, so it answers 202 at once and
 * runs after the reply; what it did is in the function's log and, for a press, the work order's Sent History.
 */

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function keyOk(request: NextRequest): boolean {
  const key = process.env.QUOTE_PROJECT_WEEK_KEY?.trim();
  if (!key) return false;
  return same(request.headers.get("x-project-week-key") ?? "", key);
}

export async function POST(request: NextRequest) {
  if (isCustomerDeployment()) return new NextResponse("Not found", { status: 404 });
  if (!keyOk(request)) return NextResponse.json({ ok: false }, { status: 401 });
  const what = request.nextUrl.searchParams.get("scope");
  let scope: QaScope;
  if (what === "weekly") scope = { kind: "weekly" };
  else if (what === "notify") {
    const body = (await request.json().catch(() => null)) as { data?: { id?: unknown } } | null;
    const id = typeof body?.data?.id === "string" ? body.data.id : "";
    if (!id) return NextResponse.json({ ok: false, message: "No work order in the request." }, { status: 400 });
    scope = { kind: "notify", workOrderId: id };
  } else return NextResponse.json({ ok: false, message: "scope must be notify or weekly." }, { status: 400 });
  after(async () => {
    try {
      console.log("qa-dispatch", JSON.stringify(await runQaDispatch(scope)));
    } catch (e) {
      console.error("qa-dispatch failed", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    }
  });
  return NextResponse.json({ ok: true, started: scope.kind }, { status: 202 });
}

/** The Sunday run in quote/vercel.json, in case Vercel drops a path's query string. */
const CRON_SCOPES: Record<string, string> = { "5 14,15 * * 0": "weekly" };

export async function GET(request: NextRequest) {
  if (isCustomerDeployment()) return new NextResponse("Not found", { status: 404 });
  if (!cronOk(request.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  if (cronScope(request.nextUrl.searchParams, request.headers, CRON_SCOPES) !== "weekly") return NextResponse.json({ ok: false, message: "A cron runs only weekly." }, { status: 400 });
  const result = await runQaDispatch({ kind: "weekly" });
  console.log("qa-dispatch", JSON.stringify(result));
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
