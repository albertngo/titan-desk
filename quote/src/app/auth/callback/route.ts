import { NextResponse, type NextRequest } from "next/server";
import { callback, connectorFlow, FLOW_COOKIE, mcpConfig } from "@/lib/mcp/oauth";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * PKCE code exchange. Only relative `next` targets are honoured. A sign-in the Claude connector started (2026-12-12)
 * carries its own signed `mcp_flow` cookie and finishes in src/lib/mcp/oauth.ts instead: no app session is made.
 */
export async function GET(request: NextRequest) {
  const cfg = mcpConfig();
  const flow = connectorFlow(request.cookies.get(FLOW_COOKIE)?.value, cfg);
  if (flow && cfg) return callback(request, flow, cfg);

  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
  }
  const description = searchParams.get("error_description") ?? "Sign-in was cancelled";
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(description)}`);
}
