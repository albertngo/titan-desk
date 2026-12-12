import { cors, register } from "@/lib/mcp/oauth";

/** The Claude connector's client registration (2026-12-12): a signed client id, nothing stored. */
export const POST = (req: Request) => register(req);
export const OPTIONS = () => new Response(null, { status: 204, headers: cors() });
