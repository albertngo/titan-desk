import { cors, token } from "@/lib/mcp/oauth";

/** The Claude connector's tokens (2026-12-12): access for an hour, refresh for 30 days. */
export const POST = (req: Request) => token(req);
export const OPTIONS = () => new Response(null, { status: 204, headers: cors() });
