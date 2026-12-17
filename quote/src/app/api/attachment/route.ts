import { NextResponse, type NextRequest } from "next/server";
import { isQuoter, quoterAllowlist } from "@/lib/access";
import { signedInEmail } from "@/lib/auth";
import { UPLOAD_MAX_BYTES } from "@/lib/files/uploads";
import { isCustomerDeployment } from "@/lib/mode";
import { uploadQuoteFile } from "@/lib/quotes/companyFiles";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Upload a file to email the customer (Albert, 2026-12-17: "an additional manual upload in the 'attach' files"): a
 * signed-in quoter posts the version and one file as a form. A route, not a server action, because a file is larger than
 * a server action takes. Staff app only; `uploadQuoteFile()` checks the quoter, the type, the size and the bytes again.
 */
export async function POST(request: NextRequest) {
  if (isCustomerDeployment()) return new NextResponse("Not found", { status: 404 });
  const email = await signedInEmail();
  if (!email || !isQuoter(email, quoterAllowlist())) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const versionId = form?.get("versionId");
  if (!form || !(file instanceof File) || typeof versionId !== "string") return NextResponse.json({ ok: false, message: "That didn't come through. Try again." }, { status: 400 });
  if (file.size > UPLOAD_MAX_BYTES) return NextResponse.json({ ok: false, message: "That file is over 4 MB. Shrink it or save a smaller PDF." }, { status: 400 });
  const result = await uploadQuoteFile(versionId, { name: file.name, type: file.type, bytes: Buffer.from(await file.arrayBuffer()) });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
