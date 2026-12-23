import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { acting, runAs, viaMark } from "../src/lib/mcp/acting";
import { authorize, bearer, callback, connectorFlow, isReader, mcpConfig, register, token, type McpConfig } from "../src/lib/mcp/oauth";
import { argsDigest, McpServer, ToolError, type Tool } from "../src/lib/mcp/server";
import { pkceChallenge, sign, verify } from "../src/lib/mcp/tokens";
import { logLine } from "../src/lib/quotes/history";

// INVENTED people and ids only: this repo is public.
const QUOTER = "quoter@titan.test";
const READER = "reader@titan.test";
const KEY = Buffer.from("k".repeat(48));
const ENV = {
  QUOTE_STAFF_URL: "https://quotes.example.test",
  QUOTE_MCP_SIGNING_KEY: "k".repeat(48),
  NEXT_PUBLIC_SUPABASE_URL: "https://sb.example.test",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  QUOTE_MCP_READERS: "@titan.test",
  QUOTE_ALLOWED_EMAILS: QUOTER,
};

beforeEach(() => {
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
});
afterEach(() => vi.unstubAllEnvs());

describe("tokens", () => {
  it("verify takes back only its own type, unexpired, unaltered", () => {
    const t = sign(KEY, "access", { email: QUOTER }, 60, 1_000_000);
    expect(verify(KEY, "access", t, 1_000_000)?.email).toBe(QUOTER);
    expect(verify(KEY, "refresh", t, 1_000_000)).toBeNull();
    expect(verify(KEY, "access", t, 1_000_000 + 61_000)).toBeNull();
    expect(verify(Buffer.from("x".repeat(48)), "access", t, 1_000_000)).toBeNull();
    expect(verify(KEY, "access", t.replace(/^./, (c) => (c === "a" ? "b" : "a")), 1_000_000)).toBeNull();
  });
  it("is not configured without a long signing key", () => {
    expect(mcpConfig({ ...ENV, QUOTE_MCP_SIGNING_KEY: "short" })).toBeNull();
    expect(mcpConfig(ENV)).not.toBeNull();
    expect(mcpConfig({ ...ENV, QUOTE_STAFF_URL: "", VERCEL_PROJECT_PRODUCTION_URL: "quotes.example.test" })?.base).toBe("https://quotes.example.test");
  });
});

describe("sign-in (claude.ai OAuth through the app's Microsoft sign-in)", () => {
  const cfg = mcpConfig(ENV) as McpConfig;
  const redirect = "https://claude.ai/api/mcp/auth_callback";

  it("registers only Claude's own callback addresses", async () => {
    const bad = await register(new Request("https://x/mcp/register", { method: "POST", body: JSON.stringify({ redirect_uris: ["https://evil.test/cb"] }) }), cfg);
    expect(bad.status).toBe(400);
    const ok = await register(new Request("https://x/mcp/register", { method: "POST", body: JSON.stringify({ redirect_uris: [redirect] }) }), cfg);
    expect(ok.status).toBe(201);
  });

  it("runs the whole flow, PKCE checked, and lets in readers only", async () => {
    const reg = (await (await register(new Request("https://x/mcp/register", { method: "POST", body: JSON.stringify({ redirect_uris: [redirect] }) }), cfg)).json()) as { client_id: string };
    const verifier = "v".repeat(50);
    const a = authorize(new Request(`https://x/mcp/authorize?${new URLSearchParams({ client_id: reg.client_id, redirect_uri: redirect, response_type: "code", code_challenge: pkceChallenge(verifier), code_challenge_method: "S256", state: "s1" })}`), cfg);
    expect(a.status).toBe(302);
    expect(a.headers.get("location")).toMatch(/^https:\/\/sb\.example\.test\/auth\/v1\/authorize\?provider=azure/);
    const cookie = /mcp_flow=([^;]+)/.exec(a.headers.get("set-cookie") ?? "")![1];
    const flow = connectorFlow(cookie, cfg)!;
    expect(flow.redirect_uri).toBe(redirect);

    const outsider = await callback(new Request("https://x/auth/callback?code=c"), flow, cfg, async () => ({ email: "someone@else.test", name: null }));
    expect(outsider.status).toBe(403);

    const back = await callback(new Request("https://x/auth/callback?code=c"), flow, cfg, async () => ({ email: READER, name: "Reader" }));
    const loc = new URL(back.headers.get("location")!);
    expect(loc.searchParams.get("state")).toBe("s1");
    const code = loc.searchParams.get("code")!;

    const wrong = await token(new Request("https://x/mcp/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: redirect, code_verifier: "w".repeat(50) }) }), cfg);
    expect(wrong.status).toBe(400);
    const t = (await (await token(new Request("https://x/mcp/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: redirect, code_verifier: verifier }) }), cfg)).json()) as { access_token: string; refresh_token: string };
    expect(bearer(new Request("https://x/mcp", { headers: { authorization: `Bearer ${t.access_token}` } }), cfg)).toEqual({ email: READER, name: "Reader" });
    const r = await token(new Request("https://x/mcp/token", { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh_token }) }), cfg);
    expect(r.status).toBe(200);
  });

  it("readers are the listed domain or the quoters", () => {
    expect(isReader(READER, ENV)).toBe(true);
    expect(isReader(QUOTER, { ...ENV, QUOTE_MCP_READERS: "" })).toBe(true);
    expect(isReader("a@b@titan.test", ENV)).toBe(false);
    expect(isReader("x@other.test", ENV)).toBe(false);
  });
});

describe("acting as the person", () => {
  it("holds the person for one call only, and marks the Edit Log via Claude", async () => {
    expect(acting()).toBeNull();
    expect(viaMark()).toBe("");
    await runAs({ email: "Quoter@Titan.test", name: null, scope: "read", via: "Claude" }, async () => {
      expect(acting()?.email).toBe(QUOTER);
      expect(viaMark()).toBe(" (via Claude)");
      expect(logLine(new Date("2026-12-12T15:00:00Z"), "Q", "saved: 1 line")).toMatch(/saved: 1 line \(via Claude\)$/);
    });
    expect(acting()).toBeNull();
  });
});

describe("the server", () => {
  const ran: string[] = [];
  const tools: Tool[] = [
    { name: "look", kind: "read", description: "", inputSchema: { type: "object" }, run: async () => ({ scope: acting()?.scope }) },
    { name: "change", kind: "write", description: "", inputSchema: { type: "object" }, run: async () => (ran.push("change"), { scope: acting()?.scope }) },
    {
      name: "send",
      kind: "guarded",
      description: "",
      inputSchema: { type: "object", properties: { to: { type: "string" } } },
      preview: async (a) => (a.to === "nobody" ? { ok: false, message: "no" } : { ok: true, preview: { to: a.to, scope: acting()?.scope } }),
      run: async (a) => (ran.push(`send ${a.to}`), { sent: a.to, scope: acting()?.scope }),
    },
    { name: "boom", kind: "read", description: "", inputSchema: { type: "object" }, run: async () => { throw new ToolError("refused here"); } },
  ];
  const server = new McpServer(tools, KEY);
  const body = (r: { content: { text: string }[] }) => JSON.parse(r.content[0].text);

  it("never takes a delete tool, or a guarded tool without a preview", () => {
    for (const name of ["delete_quote", "remove_line", "trash", "restore_quote", "undelete"]) {
      expect(() => new McpServer([{ name, kind: "write", description: "", inputSchema: {}, run: async () => null }], KEY)).toThrow();
    }
    expect(() => new McpServer([{ name: "go", kind: "guarded", description: "", inputSchema: {}, run: async () => null }], KEY)).toThrow();
  });

  it("reads run in read scope; writes only for a quoter, in write scope", async () => {
    expect(body(await server.call("look", {}, { email: READER, name: null }))).toEqual({ scope: "read" });
    const refused = await server.call("change", {}, { email: READER, name: null });
    expect(refused.isError).toBe(true);
    expect(ran).toEqual([]);
    expect(body(await server.call("change", {}, { email: QUOTER, name: null }))).toEqual({ scope: "write" });
  });

  it("a guarded tool previews in read scope, then does it only with a code for the same person and arguments", async () => {
    ran.length = 0;
    const first = body(await server.call("send", { to: "jane" }, { email: QUOTER, name: null }));
    expect(first.preview).toEqual({ to: "jane", scope: "read" });
    expect(ran).toEqual([]);
    const other = await server.call("send", { to: "john", confirm: first.confirm }, { email: QUOTER, name: null });
    expect(other.isError).toBe(true);
    const hijack = await server.call("send", { to: "jane", confirm: first.confirm }, { email: "other@titan.test", name: null });
    expect(hijack.isError).toBe(true);
    const forged = await server.call("send", { to: "jane", confirm: sign(KEY, "confirm", { t: "send", d: "x", e: QUOTER }, 600) }, { email: QUOTER, name: null });
    expect(forged.isError).toBe(true);
    expect(ran).toEqual([]);
    expect(body(await server.call("send", { to: "jane", confirm: first.confirm }, { email: QUOTER, name: null }))).toEqual({ sent: "jane", scope: "write" });
    expect(ran).toEqual(["send jane"]);
    expect((await server.call("send", { to: "nobody" }, { email: QUOTER, name: null })).isError).toBe(true);
  });

  it("binds the code to the arguments in any key order, never to the code itself", () => {
    expect(argsDigest("send", { a: 1, b: { c: 2, d: 3 } })).toBe(argsDigest("send", { b: { d: 3, c: 2 }, a: 1, confirm: "x" }));
    expect(argsDigest("send", { a: 1 })).not.toBe(argsDigest("other", { a: 1 }));
  });

  it("speaks MCP: initialize, tools/list with confirm on guarded tools, errors as tool errors, notifications unanswered", async () => {
    const who = { email: QUOTER, name: null };
    const init = (await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, who)) as { result: { protocolVersion: string } };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list = (await server.handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }, who)) as { result: { tools: { name: string; inputSchema: { properties?: Record<string, unknown> } }[] } };
    expect(list.result.tools.find((t) => t.name === "send")!.inputSchema.properties).toHaveProperty("confirm");
    const boom = (await server.handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "boom", arguments: {} } }, who)) as { result: { isError: boolean; content: { text: string }[] } };
    expect(boom.result).toMatchObject({ isError: true, content: [{ text: "refused here" }] });
    expect(await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" }, who)).toBeNull();
  });
});

describe("the staff list (2026-12-12, staff Duet)", () => {
  const ran: string[] = [];
  const logs: unknown[] = [];
  const tools: Tool[] = [
    { name: "look", kind: "read", description: "", inputSchema: { type: "object" }, run: async () => "seen" },
    { name: "change", kind: "write", description: "", inputSchema: { type: "object" }, run: async () => (ran.push("change"), "done") },
    { name: "send", kind: "guarded", description: "", inputSchema: { type: "object" }, preview: async () => ({ ok: true, preview: "p" }), run: async () => (ran.push("send"), "sent") },
  ];
  const entries: Record<string, { paused: boolean }> = { [QUOTER]: { paused: false } };
  let unreadable = false;
  const server = new McpServer(tools, KEY, {
    lookup: async (email) => (unreadable ? { kind: "unreadable", message: "Notion 500" } : entries[email] ? { kind: "listed", entry: { email, slug: "desk", role: "office", paused: entries[email].paused, teamId: null } } : { kind: "unlisted" }),
    log: async (e) => void logs.push(e),
  });
  const who = { email: QUOTER, name: null };

  it("logs a listed person's change, and a confirmed send, but never a read or a preview", async () => {
    await server.call("look", {}, who);
    await server.call("change", { quote_id: "recAAAAAAAAAAAAA1" }, who);
    const p = JSON.parse((await server.call("send", {}, who)).content[0].text);
    expect(logs).toHaveLength(1);
    await server.call("send", { confirm: p.confirm }, who);
    expect(logs).toEqual([
      { slug: "desk", role: "office", tool: "change", quoteId: "recAAAAAAAAAAAAA1", versionId: null, confirmed: false },
      { slug: "desk", role: "office", tool: "send", quoteId: null, versionId: null, confirmed: true },
    ]);
  });

  it("a paused person, or an unreadable list, reads but changes nothing", async () => {
    ran.length = 0;
    entries[QUOTER].paused = true;
    expect((await server.call("change", {}, who)).isError).toBe(true);
    expect((await server.call("look", {}, who)).isError).toBe(false);
    entries[QUOTER].paused = false;
    unreadable = true;
    expect((await server.call("change", {}, who)).isError).toBe(true);
    unreadable = false;
    expect(ran).toEqual([]);
    expect((await server.call("change", {}, who)).isError).toBe(false);
    expect(ran).toEqual(["change"]);
  });
});

describe("the staff list from its saved copy (2026-12-23)", () => {
  const ran: string[] = [];
  const tools: Tool[] = [{ name: "change", kind: "write", description: "", inputSchema: { type: "object" }, run: async () => (ran.push("change"), "done") }];
  let paused = false;
  const server = new McpServer(tools, KEY, {
    lookup: async (email) => ({ kind: "listed", entry: { email, slug: "desk", role: "office", paused, teamId: null }, backupAt: new Date("2026-12-23T12:00:00Z") }),
    log: async () => undefined,
  });

  it("a copy that answers lets a listed person change things, and keeps a paused one paused", async () => {
    expect((await server.call("change", {}, { email: QUOTER, name: null })).isError).toBe(false);
    paused = true;
    expect((await server.call("change", {}, { email: QUOTER, name: null })).isError).toBe(true);
    expect(ran).toEqual(["change"]);
  });
});

describe("the connector's tools (2026-12-12)", () => {
  it("lists every planned tool, none of them a delete, guarded where it reaches a customer or can't be quietly undone", async () => {
    const { allTools } = await import("../src/lib/mcp/tools");
    const tools = allTools();
    const kinds = Object.fromEntries(tools.map((t) => [t.name, t.kind]));
    expect(kinds).toEqual({
      staff_playbook: "read",
      find_quotes: "read",
      get_quote: "read",
      list_quotes: "read",
      get_editor_quote: "read",
      search_rate_card: "read",
      search_products: "read",
      get_quick_form: "read",
      search_customers: "read",
      start_quote: "write",
      edit_quote: "write",
      set_basis: "write",
      make_change: "write",
      save_description: "write",
      save_building: "write",
      save_payouts: "write",
      save_instructions: "write",
      follow_up_note: "write",
      send_quote: "guarded",
      request_payment: "guarded",
      issue_billing: "guarded",
      email_billing: "guarded",
      accept_for_customer: "guarded",
      mark_lost: "guarded",
      payout_mark_final: "guarded",
    });
    expect(() => new McpServer(tools, KEY)).not.toThrow();
  });
});
