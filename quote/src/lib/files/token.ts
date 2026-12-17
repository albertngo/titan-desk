import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Company files by email (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-email-company-files`). An email
 * attaches each document by address, so each needs one that lasts: `/d/<ref>-<signature>/<file name>` on the customer
 * deployment. The ref is the row the document came from (`c` and a Company Files row id, `t` and a Terms Versions row
 * id); the signature is an HMAC of it keyed by QUOTE_GALLERY_KEY, which both deployments already hold for job photo
 * galleries, under its own `file:` prefix so a gallery signature never opens a file. The staff app signs; the customer
 * deployment checks and serves that row's PDF, fetched fresh from Airtable. Nothing is stored: a link opens its
 * document until the key changes or the row is ticked Hidden.
 */

/** What a served file is, from its extension (2026-12-07): the file route's one way to the format rule. */
export { CONTENT_TYPE, formatOfName } from "./docs";

const LENGTH = 32;
/**
 * A ref is `c`/`t` and a row id, or (2026-12-17, a file uploaded by hand to email the customer) `u`, the Quotes row id
 * and the attachment's own id on Quotes → Customer Attachments.
 */
const REF = /^(?:[ct]rec[A-Za-z0-9]{14}|urec[A-Za-z0-9]{14}att[A-Za-z0-9]{14})$/;
export const FILE_TOKEN = /^([ct]rec[A-Za-z0-9]{14}|urec[A-Za-z0-9]{14}att[A-Za-z0-9]{14})-([0-9a-f]{32})$/;
/** The file name at the end of the link: what the attachment is called. Letters, digits and dashes, then .pdf (or, for a Product Specs picture, 2026-12-07, .jpg or .png). */
export const FILE_NAME = /^[A-Za-z0-9-]{1,120}\.(pdf|jpg|png)$/;

const key = () => process.env.QUOTE_GALLERY_KEY?.trim() || null;
const sign = (k: string, ref: string) => createHmac("sha256", k).update(`file:${ref}`).digest("hex").slice(0, LENGTH);

/** The row a token names, or null when it isn't one this key signed. */
export function fileRef(token: string): { table: "c" | "t"; id: string } | { table: "u"; id: string; att: string } | null {
  const m = FILE_TOKEN.exec(token);
  const k = key();
  if (!m || !k) return null;
  const a = Buffer.from(m[2]);
  const b = Buffer.from(sign(k, m[1]));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (m[1][0] === "u") return { table: "u", id: m[1].slice(1, 18), att: m[1].slice(18) };
  return { table: m[1][0] as "c" | "t", id: m[1].slice(1) };
}

/** The lasting address of one document, or null when the key, the customer address or a well-formed ref is missing. */
export function fileLink(doc: { ref: string; downloadName: string }): string | null {
  const k = key();
  const base = process.env.QUOTE_CUSTOMER_URL?.trim().replace(/\/+$/, "");
  if (!k || !base || !/^https:\/\//.test(base) || !REF.test(doc.ref) || !FILE_NAME.test(doc.downloadName)) return null;
  return `${base}/d/${doc.ref}-${sign(k, doc.ref)}/${doc.downloadName}`;
}
