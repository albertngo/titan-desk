import { bearer, cors, jsonResponse, mcpConfig, notConfigured, unauthorised } from "@/lib/mcp/oauth";
import { quotesServer } from "@/lib/mcp/tools";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The Claude connector (Albert, 2026-12-12; vault `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`):
 * MCP over one POST. The Bearer token names the person; the tools run as them (src/lib/mcp/server.ts).
 */
export async function POST(req: Request): Promise<Response> {
  const cfg = mcpConfig();
  if (!cfg) return notConfigured();
  const who = bearer(req, cfg);
  if (!who) return unauthorised(req, cfg);
  let payload: unknown;
  try {
    payload = JSON.parse((await req.text()).slice(0, 2_000_000) || "null");
  } catch {
    return jsonResponse(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } });
  }
  const one = payload as { method?: unknown; params?: { name?: unknown } } | null;
  if (one && one.method === "tools/call") console.info(`mcp: ${who.email} ${String(one.params?.name ?? "")}`);
  const reply = await quotesServer(cfg.key).handlePayload(payload, who);
  if (reply === null) return new Response(null, { status: 202, headers: cors() });
  return jsonResponse(200, reply);
}

export const GET = () => new Response("Use POST", { status: 405, headers: { Allow: "POST", ...cors() } });
export const OPTIONS = () => new Response(null, { status: 204, headers: cors() });
