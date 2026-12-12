import "server-only";
import { isQuoter, parseAllowlist, quoterAllowlist } from "@/lib/access";
import { ACCESS_TTL, CLIENT_TTL, CODE_TTL, FLOW_TTL, REFRESH_TTL, pkceChallenge, randomToken, sign, signingKey, verify } from "./tokens";

/**
 * Sign-in for the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`): OAuth 2.1 as claude.ai's custom connectors
 * expect it, in front of the app's own Microsoft sign-in.
 *
 *   claude.ai  /mcp/register   a client id (signed, nothing stored)
 *   claude.ai  /mcp/authorize  to Supabase's Azure sign-in (PKCE), the same one the app uses
 *   Supabase   /auth/callback  the app's own callback; the `mcp_flow` cookie says the sign-in is the connector's
 *              then back to claude.ai with a 5-minute code, bound to claude.ai's PKCE
 *   claude.ai  /mcp/token      access token (1 h) and refresh token (30 days)
 *   claude.ai  /mcp            Bearer token checked, the email checked again on every call
 *
 * Who gets in: QUOTE_MCP_READERS (comma-separated emails, or `@titanfloors.ca` for the domain) to read, and
 * QUOTE_ALLOWED_EMAILS, the app's own list, to change anything (checked again inside every write by requireQuoter).
 * Empty lists let nobody in. QUOTE_MCP_SIGNING_KEY signs everything; unset, the connector answers 503.
 */

export const FLOW_COOKIE = "mcp_flow";
const FLOW_PATH = "/auth/callback";
const REDIRECT_OK = [
  /^https:\/\/claude\.ai\/api\/mcp\/auth_callback$/,
  /^https:\/\/claude\.com\/api\/mcp\/auth_callback$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/[A-Za-z0-9/_-]*$/,
];
export const SCOPE = "quotes";
export const TITLE = "Titan Quotes";

type Env = Record<string, string | undefined>;

export type McpConfig = { base: string; key: Buffer; supabaseUrl: string; supabaseAnon: string };

export function mcpConfig(env: Env = process.env): McpConfig | null {
  // The staff app's own address: QUOTE_STAFF_URL when set, else the production domain Vercel gives this project, as
  // staffUrl() in src/lib/accept/settings.ts reads it.
  const host = (env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  const base = ((env.QUOTE_STAFF_URL ?? "").trim() || (/^[a-z0-9.-]+$/i.test(host) ? `https://${host}` : "")).replace(/\/+$/, "");
  const key = signingKey(env);
  const supabaseUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const supabaseAnon = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!/^https?:\/\//.test(base) || !key || !supabaseUrl || !supabaseAnon) return null;
  return { base, key, supabaseUrl, supabaseAnon };
}

/** May this person use the connector at all (read)? An exact email, or any address at a listed `@domain`. */
export function isReader(email: unknown, env: Env = process.env): boolean {
  if (typeof email !== "string") return false;
  const e = email.trim().toLowerCase();
  const at = e.indexOf("@");
  if (at < 1 || at !== e.lastIndexOf("@")) return false;
  const list = new Set((env.QUOTE_MCP_READERS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
  return list.has(e) || list.has(e.slice(at)) || isQuoter(e, env === process.env ? quoterAllowlist() : parseAllowlist(env.QUOTE_ALLOWED_EMAILS));
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(), ...headers } });

export const cors = (): Record<string, string> => ({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export function page(status: number, title: string, text: string, headers: Record<string, string> = {}): Response {
  const doc = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>${esc(title)}</title><body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1a2a44"><h1 style="color:#1e6fff">${esc(title)}</h1><p>${esc(text)}</p>`;
  return new Response(doc, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}

const notConfigured = () => json(503, { error: "not configured" });
const oauthError = (error: string, description: string, status = 400) => json(status, { error, error_description: description });

export function resourceMetadata(cfg: McpConfig | null = mcpConfig()): Response {
  if (!cfg) return notConfigured();
  return json(200, { resource: `${cfg.base}/mcp`, authorization_servers: [cfg.base], bearer_methods_supported: ["header"], resource_name: TITLE });
}

export function serverMetadata(cfg: McpConfig | null = mcpConfig()): Response {
  if (!cfg) return notConfigured();
  const b = cfg.base;
  return json(200, {
    issuer: b,
    authorization_endpoint: `${b}/mcp/authorize`,
    token_endpoint: `${b}/mcp/token`,
    registration_endpoint: `${b}/mcp/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [SCOPE],
  });
}

export async function register(req: Request, cfg: McpConfig | null = mcpConfig()): Promise<Response> {
  if (!cfg) return notConfigured();
  let body: { redirect_uris?: unknown; client_name?: unknown };
  try {
    body = JSON.parse((await req.text()).slice(0, 20_000) || "{}");
  } catch {
    return oauthError("invalid_client_metadata", "body must be JSON");
  }
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
  if (!uris.length || uris.length > 5 || !uris.every((u) => typeof u === "string" && REDIRECT_OK.some((p) => p.test(u)))) {
    return oauthError("invalid_redirect_uri", "only Claude's own callback addresses are accepted");
  }
  const name = String(body.client_name ?? "Claude").slice(0, 80);
  const clientId = sign(cfg.key, "client", { uris, name }, CLIENT_TTL);
  return json(201, { client_id: clientId, client_name: name, redirect_uris: uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
}

function back(redirectUri: string, state: string | null | undefined, params: Record<string, string>, headers: Record<string, string> = {}): Response {
  const q = new URLSearchParams(params);
  if (state) q.set("state", state);
  return new Response(null, { status: 302, headers: { Location: `${redirectUri}${redirectUri.includes("?") ? "&" : "?"}${q}`, "Cache-Control": "no-store", ...headers } });
}

type Flow = { client_id: string; redirect_uri: string; state: string | null; challenge: string; verifier: string };

export function authorize(req: Request, cfg: McpConfig | null = mcpConfig()): Response {
  if (!cfg) return notConfigured();
  const q = new URL(req.url).searchParams;
  const clientId = q.get("client_id") ?? "";
  const client = verify<{ uris: string[] }>(cfg.key, "client", clientId);
  const redirectUri = q.get("redirect_uri") ?? "";
  // Never send anyone to an address the client id doesn't carry.
  if (!client || !client.uris.includes(redirectUri)) return page(400, "Sign-in can't start", "This connector link is not valid. Remove the connector in Claude and add it again.");
  const challenge = q.get("code_challenge") ?? "";
  if (q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" || !challenge) {
    return back(redirectUri, q.get("state"), { error: "invalid_request", error_description: "PKCE with S256 is required" });
  }
  const verifier = randomToken();
  const flow = sign(cfg.key, "flow", { client_id: clientId, redirect_uri: redirectUri, state: q.get("state"), challenge, verifier } satisfies Flow, FLOW_TTL);
  const target = `${cfg.supabaseUrl}/auth/v1/authorize?${new URLSearchParams({ provider: "azure", redirect_to: `${cfg.base}${FLOW_PATH}`, scopes: "email openid profile", code_challenge: pkceChallenge(verifier), code_challenge_method: "s256" })}`;
  return new Response(null, {
    status: 302,
    headers: { Location: target, "Cache-Control": "no-store", "Set-Cookie": `${FLOW_COOKIE}=${flow}; Path=${FLOW_PATH}; Max-Age=${FLOW_TTL}; HttpOnly; Secure; SameSite=Lax` },
  });
}

const CLEAR = `${FLOW_COOKIE}=; Path=${FLOW_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export type Exchange = (cfg: McpConfig, code: string, verifier: string) => Promise<{ email: string; name: string | null }>;

/** Supabase PKCE code to the person signed in. The only outbound call here, and only to the app's own Supabase. */
export const supabaseExchange: Exchange = async (cfg, code, verifier) => {
  const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=pkce`, {
    method: "POST",
    headers: { apikey: cfg.supabaseAnon, "Content-Type": "application/json" },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const body = (await res.json()) as { user?: { email?: string; user_metadata?: Record<string, unknown> } };
  const email = (body.user?.email ?? "").trim().toLowerCase();
  if (!email) throw new Error("sign-in returned no email");
  const meta = body.user?.user_metadata ?? {};
  const name = [meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim() && !String(v).includes("@"));
  return { email, name: typeof name === "string" ? name.trim() : null };
};

/** The connector's flow, if this /auth/callback belongs to it: a valid `mcp_flow` cookie. Null = the app's own sign-in. */
export function connectorFlow(cookie: string | undefined, cfg: McpConfig | null = mcpConfig()): Flow | null {
  if (!cfg || !cookie) return null;
  return verify<Flow>(cfg.key, "flow", cookie);
}

/** The second half of the connector's sign-in, at the app's own /auth/callback. */
export async function callback(req: Request, flow: Flow, cfg: McpConfig, exchange: Exchange = supabaseExchange): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const clear = { "Set-Cookie": CLEAR };
  const code = q.get("code");
  if (!code) return back(flow.redirect_uri, flow.state, { error: "access_denied", error_description: q.get("error_description") ?? "sign-in was cancelled" }, clear);
  let who: { email: string; name: string | null };
  try {
    who = await exchange(cfg, code, flow.verifier);
  } catch (e) {
    console.error(`mcp: sign-in exchange failed: ${e instanceof Error ? e.message : e}`);
    return page(502, "Sign-in failed", "Microsoft sign-in did not complete. Start again from Claude.", clear);
  }
  if (!isReader(who.email)) {
    console.warn(`mcp: refused ${who.email}`);
    return page(403, "Not on the list", `${who.email} is signed in but isn't allowed to use the Quotes connector. Ask Albert to add you.`, clear);
  }
  const issued = sign(cfg.key, "code", { email: who.email, name: who.name, client_id: flow.client_id, redirect_uri: flow.redirect_uri, challenge: flow.challenge }, CODE_TTL);
  console.info(`mcp: signed in ${who.email}`);
  return back(flow.redirect_uri, flow.state, { code: issued }, clear);
}

export async function token(req: Request, cfg: McpConfig | null = mcpConfig()): Promise<Response> {
  if (!cfg) return notConfigured();
  const form = new URLSearchParams((await req.text()).slice(0, 20_000));
  const grant = form.get("grant_type");
  let email: string;
  let name: string | null;
  let clientId: string;
  if (grant === "authorization_code") {
    const c = verify<{ email: string; name: string | null; client_id: string; redirect_uri: string; challenge: string }>(cfg.key, "code", form.get("code"));
    if (!c || c.client_id !== form.get("client_id") || c.redirect_uri !== form.get("redirect_uri") || pkceChallenge(form.get("code_verifier") ?? "") !== c.challenge) {
      return oauthError("invalid_grant", "code invalid, expired, or PKCE mismatch");
    }
    ({ email, name, client_id: clientId } = c);
  } else if (grant === "refresh_token") {
    const r = verify<{ email: string; name: string | null; client_id: string }>(cfg.key, "refresh", form.get("refresh_token"));
    if (!r || (form.get("client_id") && form.get("client_id") !== r.client_id)) return oauthError("invalid_grant", "refresh token invalid or expired");
    ({ email, name, client_id: clientId } = r);
  } else {
    return oauthError("unsupported_grant_type", "authorization_code or refresh_token");
  }
  if (!isReader(email)) return oauthError("invalid_grant", "no longer allowed");
  return json(200, {
    access_token: sign(cfg.key, "access", { email, name, aud: `${cfg.base}/mcp` }, ACCESS_TTL),
    token_type: "Bearer",
    expires_in: ACCESS_TTL,
    scope: SCOPE,
    refresh_token: sign(cfg.key, "refresh", { email, name, client_id: clientId }, REFRESH_TTL),
  });
}

/** The person behind a /mcp call's Bearer token, checked against the lists now, or null. */
export function bearer(req: Request, cfg: McpConfig): { email: string; name: string | null } | null {
  const auth = req.headers.get("authorization") ?? "";
  const t = verify<{ email: string; name: string | null; aud: string }>(cfg.key, "access", auth.startsWith("Bearer ") ? auth.slice(7) : "");
  if (!t || t.aud !== `${cfg.base}/mcp` || !isReader(t.email)) return null;
  return { email: t.email, name: t.name ?? null };
}

export function unauthorised(req: Request, cfg: McpConfig): Response {
  const challenge = `Bearer resource_metadata="${cfg.base}/.well-known/oauth-protected-resource"${req.headers.get("authorization") ? ', error="invalid_token"' : ""}`;
  return json(401, { error: "unauthorised" }, { "WWW-Authenticate": challenge });
}

export { json as jsonResponse, notConfigured };
