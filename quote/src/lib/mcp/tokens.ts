import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Signed, stateless tokens for the Claude connector's sign-in (2026-12-12): client ids, the sign-in flow, codes,
 * access and refresh tokens, and the one-time confirm codes of guarded actions. Nothing is stored: each is a
 * base64url JSON body and an HMAC of it under QUOTE_MCP_SIGNING_KEY. Changing the key signs everyone out.
 */

export const ACCESS_TTL = 3600;
export const REFRESH_TTL = 30 * 24 * 3600;
export const CODE_TTL = 300;
export const FLOW_TTL = 600;
export const CONFIRM_TTL = 600;
export const CLIENT_TTL = 10 * 365 * 24 * 3600;

export type TokenType = "client" | "flow" | "code" | "access" | "refresh" | "confirm";

export const b64 = (buf: Buffer): string => buf.toString("base64url");
export const pkceChallenge = (verifier: string): string => b64(createHash("sha256").update(verifier).digest());
export const randomToken = (bytes = 48): string => b64(randomBytes(bytes));

export function signingKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const k = env.QUOTE_MCP_SIGNING_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k) : null;
}

function mac(key: Buffer, raw: string): string {
  return b64(createHmac("sha256", key).update(raw).digest());
}

export function sign(key: Buffer, typ: TokenType, payload: Record<string, unknown>, ttl: number, now = Date.now()): string {
  const raw = b64(Buffer.from(JSON.stringify({ ...payload, typ, exp: Math.floor(now / 1000) + ttl })));
  return `${raw}.${mac(key, raw)}`;
}

/** The payload of a valid, unexpired token of this type, else null. */
export function verify<T = Record<string, unknown>>(key: Buffer, typ: TokenType, token: unknown, now = Date.now()): (T & { exp: number }) | null {
  if (typeof token !== "string" || token.length > 8000) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const raw = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(mac(key, raw));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!body || body.typ !== typ || typeof body.exp !== "number" || body.exp < Math.floor(now / 1000)) return null;
  return body as T & { exp: number };
}
