import { filePdfUrl } from "@/lib/files/serve";
import { CONTENT_TYPE, FILE_NAME, formatOfName } from "@/lib/files/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A company file sent by email (2026-12-07): `/d/<ref>-<signature>/<file name>` on the customer deployment, the address
 * the email's attachment points at. The signature decides which row; the file name is only what it is called.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params;
  const format = formatOfName(file);
  if (!FILE_NAME.test(file) || !format) return new Response("Not found", { status: 404 });
  const url = await filePdfUrl(token, format);
  if (!url) return new Response("Not found", { status: 404 });
  const res = await fetch(url, { cache: "no-store" }).catch(() => null);
  if (!res?.ok || !res.body) return new Response("This file can't be opened right now. Try again in a minute.", { status: 502 });
  return new Response(res.body, {
    headers: {
      "Content-Type": CONTENT_TYPE[format],
      "Content-Disposition": `inline; filename="${file}"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
