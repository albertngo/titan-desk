import "server-only";
import { createHash } from "node:crypto";
import { isQuoter, quoterAllowlist } from "@/lib/access";
import { AirtableError } from "@/lib/airtable/client";
import { NotAllowed, runAs } from "./acting";
import { CONFIRM_TTL, sign, verify } from "./tokens";
import type { StaffLookup } from "@/lib/staff/playbook";
import { writeRefusal } from "@/lib/staff/playbook";
import type { StaffEvent } from "@/lib/ledger/client";

/**
 * The Quotes connector's MCP server (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`): JSON-RPC over one POST, stateless.
 *
 * Every tool says what it is:
 * - `read`: anyone the connector lets in. Runs with scope read, so the Airtable client refuses any write.
 * - `write`: a quoter. Runs the app's own lib function as that person (requireQuoter checks again inside).
 * - `guarded`: a quoter, and twice. The first call (no `confirm`) changes nothing and answers a preview with a
 *   one-time `confirm` code, valid 10 minutes and only for the same person, tool and arguments. The second call,
 *   with that code, does it. Customer sends, accept, lost and marking a payout card final are guarded.
 *
 * There is no delete tool and none may be added: deleting stays Albert's, in the app (hard rule 2h).
 */

export type Who = { email: string; name: string | null };
export type ToolKind = "read" | "write" | "guarded";
export type Args = Record<string, unknown>;

export type Tool = {
  name: string;
  kind: ToolKind;
  description: string;
  inputSchema: Record<string, unknown>;
  /** read and write: the answer. guarded: called only after the confirm code checks out. */
  run: (args: Args, who: Who) => Promise<unknown>;
  /** guarded only: what will happen, changing nothing; `null` refusal text when it can't go ahead. */
  preview?: (args: Args, who: Who) => Promise<{ ok: true; preview: unknown } | { ok: false; message: string }>;
};

export class ToolError extends Error {}

/**
 * The staff list (Albert, 2026-12-12; vault `05_decisions/2026-12-12-staff-duet-admin-control`): who is on Staff Roles,
 * and where a listed person's changes are logged. Without it the server behaves as before.
 */
export type StaffHooks = {
  lookup: (email: string) => Promise<StaffLookup>;
  log: (e: StaffEvent) => Promise<void>;
};

export const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS =
  "Titan Flooring's Quotes App. Read any quote: customer, versions, options with price, cost and margin, lines, " +
  "payouts, installer instructions, the contract and the customer link. People on the Quotes App's list can also " +
  "start quotes, edit details and lines, save new versions and make change orders, all through the app's own rules. " +
  "Sending to a customer, payment requests, invoices, accepting, marking lost and marking a payout card final are " +
  "two steps: call once for a preview, show it to the person, and only if they say yes call again with the confirm " +
  "code. Never confirm on your own, and never in a scheduled or proactive run: only after the person says yes in this " +
  "chat. Nothing here can delete a quote. Every change is logged as made via Claude. If you are working for a Titan " +
  "staff member, call staff_playbook before anything else and at the start of every routine: its rules are Albert's " +
  "and override your memory; if it says paused, stop.";

/** The arguments a confirm code is bound to: everything but the code itself, in a stable order. */
export function argsDigest(tool: string, args: Args): string {
  const { confirm: _c, ...rest } = args;
  void _c;
  const stable = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, stable((v as Args)[k])])) : v;
  return createHash("sha256").update(JSON.stringify([tool, stable(rest)])).digest("base64url");
}

const ok = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const err = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const text = (value: unknown, isError = false) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], isError });

export class McpServer {
  constructor(
    readonly tools: Tool[],
    readonly key: Buffer,
    readonly staff: StaffHooks | null = null,
  ) {
    const names = new Set<string>();
    for (const t of tools) {
      if (names.has(t.name)) throw new Error(`two tools named ${t.name}`);
      names.add(t.name);
      if (/delete|remove|trash|destroy|purge|undelete|restore/i.test(t.name)) throw new Error(`no delete tools: ${t.name}`);
      if (t.kind === "guarded" && !t.preview) throw new Error(`${t.name} is guarded and has no preview`);
    }
  }

  list(): unknown[] {
    return this.tools.map((t) => {
      const schema = t.kind === "guarded" ? withConfirm(t.inputSchema) : t.inputSchema;
      return {
        name: t.name,
        description: t.kind === "guarded" ? `${t.description} Two steps: without confirm it only previews; show the preview and call again with its confirm code only after the person says yes.` : t.description,
        inputSchema: schema,
        annotations: { readOnlyHint: t.kind === "read", destructiveHint: false, idempotentHint: t.kind === "read", openWorldHint: t.kind === "guarded" },
      };
    });
  }

  async call(name: string, args: Args, who: Who): Promise<ReturnType<typeof text>> {
    const t = this.tools.find((x) => x.name === name);
    if (!t) throw new ToolError(`unknown tool: ${name}`);
    if (t.kind !== "read" && !isQuoter(who.email, quoterAllowlist())) {
      return text(`${who.email} can read quotes but isn't on the Quotes App's list, so it can't change them.`, true);
    }
    const code = t.kind === "guarded" && typeof args.confirm === "string" ? args.confirm : "";
    // A preview changes nothing: it runs as a read, so the Airtable client refuses any write it might reach.
    const scope = t.kind === "read" || (t.kind === "guarded" && !code) ? "read" : "write";
    // Staff Roles (2026-12-12): a paused person, or a list that can't be read, changes nothing through Claude.
    const staff = scope === "write" && this.staff ? await this.staff.lookup(who.email) : null;
    const refusal = staff ? writeRefusal(staff) : null;
    if (refusal) return text(refusal, true);
    const logged = async (out: unknown) => {
      if (staff?.kind === "listed") {
        await this.staff!.log({ slug: staff.entry.slug, role: staff.entry.role, tool: t.name, quoteId: typeof args.quote_id === "string" ? args.quote_id : null, versionId: typeof args.version_id === "string" ? args.version_id : null, confirmed: t.kind === "guarded" });
      }
      return text(out);
    };
    return runAs({ email: who.email, name: who.name, scope, via: "Claude" }, async () => {
      try {
        if (t.kind !== "guarded") return scope === "write" ? logged(await t.run(args, who)) : text(await t.run(args, who));
        const digest = argsDigest(t.name, args);
        if (!code) {
          const p = await t.preview!(args, who);
          if (!p.ok) return text(p.message, true);
          const confirm = sign(this.key, "confirm", { t: t.name, d: digest, e: who.email }, CONFIRM_TTL);
          return text({ preview: p.preview, confirm, next: "Show this preview to the person. Only if they say yes, call this tool again with the same arguments and this confirm code. It expires in 10 minutes." });
        }
        const c = verify<{ t: string; d: string; e: string }>(this.key, "confirm", code);
        if (!c || c.t !== t.name || c.e !== who.email) return text("That confirm code is not valid or has expired. Call again without it for a fresh preview.", true);
        if (c.d !== digest) return text("The arguments changed since the preview. Call again without confirm for a fresh preview of what you now mean.", true);
        return logged(await t.run(args, who));
      } catch (e) {
        if (e instanceof ToolError || e instanceof NotAllowed) return text(e.message, true);
        if (e instanceof AirtableError) return text(`Airtable: ${e.message.slice(0, 300)}`, true);
        // A redirect() from a lib function means the person failed a check the app makes on its pages.
        if (e instanceof Error && e.message === "NEXT_REDIRECT") return text("Not allowed for this account.", true);
        throw e;
      }
    });
  }

  async handle(msg: unknown, who: Who): Promise<unknown | null> {
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return err(null, -32600, "invalid request");
    const { id, method, params } = msg as { id?: unknown; method?: unknown; params?: Args };
    if (id === undefined || id === null) return null; // a notification
    if (method === "initialize") {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return ok(id, { protocolVersion: SUPPORTED_PROTOCOLS.includes(asked) ? asked : SUPPORTED_PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "titan-quotes", version: "2.0.0" }, instructions: INSTRUCTIONS });
    }
    if (method === "ping") return ok(id, {});
    if (method === "tools/list") return ok(id, { tools: this.list() });
    if (method === "tools/call") {
      const name = typeof params?.name === "string" ? params.name : "";
      const args = params?.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? (params.arguments as Args) : {};
      if (!this.tools.some((t) => t.name === name)) return err(id, -32602, `unknown tool: ${name}`);
      try {
        return ok(id, await this.call(name, args, who));
      } catch (e) {
        console.error(`mcp: ${name} failed`, e);
        return ok(id, text(`Something went wrong in the Quotes App (${e instanceof Error ? e.message.slice(0, 200) : "error"}). Nothing more was done after that point; check the quote before trying again.`, true));
      }
    }
    return err(id, -32601, `method not found: ${String(method)}`);
  }

  async handlePayload(payload: unknown, who: Who): Promise<unknown | null> {
    if (Array.isArray(payload)) {
      const out = (await Promise.all(payload.slice(0, 20).map((m) => this.handle(m, who)))).filter((r) => r !== null);
      return out.length ? out : null;
    }
    return this.handle(payload, who);
  }
}

function withConfirm(schema: Record<string, unknown>): Record<string, unknown> {
  const props = (schema.properties as Record<string, unknown>) ?? {};
  return { ...schema, properties: { ...props, confirm: { type: "string", description: "The confirm code from this tool's preview. Leave out to preview." } } };
}
