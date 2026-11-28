import { after } from "next/server";
import { relayTime } from "@/lib/activity/relay";

/**
 * The customer's quote page reports how long it has been on screen (2026-11-28; `TimeBeacon`): its visit's running
 * totals, passed on to the staff app after the answer, as an open is (../seen). Customer deployment only. Always 204,
 * whatever was sent: the page has nothing to do with the answer.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ua = req.headers.get("user-agent");
  let body: unknown = null;
  try {
    const text = await req.text();
    if (text.length <= 4000) body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (body && typeof body === "object") after(() => relayTime(token, body as Record<string, unknown>, ua));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
