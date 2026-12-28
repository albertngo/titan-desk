import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { cronOk, cronScope } from "@/lib/cron";
import { isCustomerDeployment } from "@/lib/mode";
import { runProjectWeek, type RunScope } from "@/lib/projectWeek/run";

export const runtime = "nodejs";
// 800 is Vercel Pro's most (2026-12-28): every page is built, then each text waits two minutes (projectWeek/settle.ts).
export const maxDuration = 800;

/**
 * Installer Project Week (Albert, 2026-11-24; vault `05_decisions/2026-11-24-installer-project-week-boards`). A path
 * without a sign-in, like /api/followups: the Notion buttons and the nightly cron call it, and every call checks
 * QUOTE_PROJECT_WEEK_KEY first (constant-time; unset = off).
 *
 * - POST `?scope=all`: the Send Project Week button on Project Preparation. Rebuilds every page, texts everyone with
 *   upcoming jobs and something new since their last text, or a first text (2026-11-25).
 * - POST `?scope=one`: the Send my week button on a Titan Team row. Notion sends that row as `data`; only its id is
 *   used, and it must be a Titan Team row.
 * - GET `?scope=weekly` / `?scope=headsup` (2026-11-25): the Friday 3 pm send and the hourly 3-day heads-up. Since
 *   2026-12-13 Vercel's cron calls them (`quote/vercel.json`, `Authorization: Bearer <CRON_SECRET>`; vault
 *   `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`), because GitHub Actions dropped and delayed the scheduled
 *   runs. The run checks the Toronto clock itself.
 * - POST `?scope=weekly` / `?scope=headsup`: the same, by hand with the key (`.github/workflows/quote-project-week.yml`,
 *   now a Run button only).
 * - GET with no scope: the nightly rebuild (Vercel cron). Texts nobody. The button scopes are never accepted on GET.
 *
 * Notion's button sends the key in the `x-project-week-key` header (set on the button's webhook action). A run reads
 * several databases one request at a time, longer than Notion's button waits, so a POST answers 202 at once and runs
 * after the reply (2026-11-24: "button failed to execute"); what it did is in the function's log.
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
  let scope: RunScope;
  if (what === "all") scope = { kind: "all" };
  // The Friday 3 pm send and the 3-day heads-up (2026-11-25) by hand; Vercel's cron calls them on GET. The run checks
  // the Toronto clock itself.
  else if (what === "weekly") scope = { kind: "weekly" };
  else if (what === "headsup") scope = { kind: "headsup" };
  else if (what === "one") {
    const body = (await request.json().catch(() => null)) as { data?: { id?: unknown } } | null;
    const id = typeof body?.data?.id === "string" ? body.data.id : "";
    if (!id) return NextResponse.json({ ok: false, message: "No Titan Team row in the request." }, { status: 400 });
    scope = { kind: "one", memberId: id };
  } else return NextResponse.json({ ok: false, message: "scope must be all, one, weekly or headsup." }, { status: 400 });
  after(async () => {
    try {
      console.log("project-week", JSON.stringify(await runProjectWeek(scope)));
    } catch (e) {
      console.error("project-week failed", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    }
  });
  return NextResponse.json({ ok: true, started: scope.kind }, { status: 202 });
}

/** The scheduled runs in quote/vercel.json, in case Vercel drops a path's query string. The nightly rebuild has no scope. */
const CRON_SCOPES: Record<string, string> = { "5 19,20 * * 5": "weekly", "35 12-23 * * *": "headsup" };

export async function GET(request: NextRequest) {
  if (isCustomerDeployment()) return new NextResponse("Not found", { status: 404 });
  if (!cronOk(request.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  const what = cronScope(request.nextUrl.searchParams, request.headers, CRON_SCOPES);
  if (what === null) {
    const result = await runProjectWeek({ kind: "rebuild" });
    return NextResponse.json(result, { status: result.ok ? 200 : 500 });
  }
  if (what !== "weekly" && what !== "headsup") return NextResponse.json({ ok: false, message: "A cron runs only weekly or headsup." }, { status: 400 });
  const result = await runProjectWeek({ kind: what });
  console.log("project-week", JSON.stringify(result));
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
