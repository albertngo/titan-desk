import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isQuoter, quoterAllowlist } from "@/lib/access";
import { isCustomerDeployment } from "@/lib/mode";

/**
 * Pages a staff member reaches before signing in, the booking step Make calls, open tracking
 * (2026-10-27), which the customer deployment and the daily run call, and the accept step the customer
 * deployment calls (2026-10-27), the app's automatic follow-ups (2026-11-09, /api/followups) and Installer Project Week
 * (2026-11-24, /api/project-week: the Notion buttons and the nightly rebuild), and the QA dispatch (2026-12-11,
 * /api/qa-dispatch: the Notify Contractor button and the Sunday send). Each checks its own key. The
 * web app manifest (2026-11-29) too, so a phone can add the app to its home screen from the sign-in page. The Claude
 * connector (2026-12-12, `/mcp` and its sign-in metadata) checks its own signed Bearer token (src/lib/mcp/oauth.ts).
 */
const OPEN_ON_STAFF = /^\/(login|auth\/|denied|api\/booking|api\/activity|api\/accept|api\/followups|api\/project-week|api\/qa-dispatch|manifest\.webmanifest$|mcp(\/|$)|\.well-known\/oauth-)/;
/**
 * The only pages the customer deployment serves: customer links, job photo galleries for installers (2026-11-25) and
 * crew pages (2026-12-10, `/w/<installer>-<job>-<signature>`).
 */
const CUSTOMER_PAGES = /^\/(c\/[A-Za-z0-9]+(\/[^/]+)?|g\/\d{1,15}(~\d{1,15}(\.\d{1,15}){0,49})?-[0-9a-f]{32}|w\/[0-9a-f]{32}-[0-9a-f]{32}-[0-9a-f]{32})$/;
/** Company files sent by email (2026-12-07): a signed row and a PDF's name, nothing else. */
// 2026-12-17: also `u`, a quote's own uploaded file (the Quotes row and the attachment id).
const CUSTOMER_FILES = /^\/d\/([ct]rec[A-Za-z0-9]{14}|urec[A-Za-z0-9]{14}att[A-Za-z0-9]{14})-[0-9a-f]{32}\/[A-Za-z0-9-]{1,120}\.(pdf|jpg|png)$/;

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });

/**
 * Next 16 proxy. On the customer deployment it serves customer links and nothing else. On the
 * staff app it refreshes the Supabase session, sends anonymous visitors to /login and signed-in
 * people who are not on QUOTE_ALLOWED_EMAILS to /denied; customer links 404 there. The page
 * loaders check again (src/lib/auth.ts), so this is the first lock, not the only one.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (isCustomerDeployment()) return CUSTOMER_PAGES.test(path) || CUSTOMER_FILES.test(path) ? NextResponse.next() : notFound();
  if (path.startsWith("/c/") || path.startsWith("/g/") || path.startsWith("/d/") || path.startsWith("/w/")) return notFound();
  if (OPEN_ON_STAFF.test(path)) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const url = request.nextUrl.clone();
  if (!data?.claims) {
    url.pathname = "/login";
    url.search = request.nextUrl.pathname === "/" ? "" : `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (!isQuoter(data.claims.email, quoterAllowlist())) {
    url.pathname = "/denied";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Everything except static assets. Which paths need no sign-in is decided above, in code,
  // because it depends on which deployment this is. /brand/ holds the logo the quote email and
  // the link preview card load (2026-10-23): public by nature, served by both deployments. The
  // Project Expectations are served by the customer's own link, not as a public file (2026-10-27).
  // /icons/ holds the home-screen icons (2026-11-29): public by nature, like /brand/.
  matcher: ["/((?!_next/|brand/|icons/|favicon\\.ico|robots\\.txt).*)"],
};
