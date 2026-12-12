import "server-only";

import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { CardSheet } from "@/lib/payout/cards";
import {
  CARD_BAND,
  CARD_BAND_KICKER,
  CARD_BLUE,
  CARD_DIM,
  CARD_INK,
  CARD_MAX_BYTES,
  CARD_MIN_H,
  CARD_PAD,
  CARD_RULE,
  CARD_TOTAL_BG,
  CARD_W,
} from "@/lib/payout/cardStyle";

/**
 * The payout card picture drawn on the server (2026-12-12), so a card can be marked final without a browser. Same page,
 * colours, order and spacing as `drawCard()` in `src/components/payoutImage.ts`; words and figures only from the sheet.
 * `ImageResponse` (next/og) draws it with its bundled font, and sharp turns the PNG into a JPEG.
 *
 * Differences from the browser picture: next/og bundles one font (Geist, regular weight only), so headings and figures
 * are not bold, and line breaks fall where Geist's widths put them rather than the system font's. Emoji are left out:
 * next/og would fetch them from a CDN, and the render must not depend on the network.
 */

const W = CARD_W;
const PAD = CARD_PAD;
const INNER = W - PAD * 2;
const KEY_W = 220;
const AMOUNT_W = 240;
const DESC_W = INNER - AMOUNT_W;
const BOTTOM = 54;
const QUALITIES = [85, 75, 65, 50];

const lh = (px: number) => Math.round(px * 1.35);

const NO_FETCH = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
const clean = (s: string) => s.replace(NO_FETCH, "");

/** Paragraphs as drawCard splits them: one per newline, spaces collapsed; an empty one still takes a line. */
const paras = (s: string) => clean(s).split("\n").map((p) => p.split(/\s+/).filter(Boolean).join(" "));

/** Lines a paragraph wraps to, by a generous character width, so the page is never cut short. */
function estLines(s: string, width: number, px: number): number {
  const perLine = Math.max(1, Math.floor(width / (px * 0.62)));
  return paras(s).reduce((n, p) => {
    let lines = 1;
    let len = 0;
    for (const word of p.split(" ").filter(Boolean)) {
      const next = len ? len + 1 + word.length : word.length;
      if (next > perLine && len) {
        lines += 1 + Math.floor(word.length / perLine);
        len = word.length % perLine;
      } else len = next;
    }
    return n + lines;
  }, 0);
}

/** A tall enough page for the sheet; the white below the footer is trimmed after the render. */
function estHeight(sheet: CardSheet): number {
  let h = CARD_BAND + 40;
  for (const [, v] of sheet.rows) h += estLines(v, INNER - KEY_W, 30) * lh(30) + 8;
  h += 16 + 18 + 40 + 20;
  for (const g of sheet.groups) {
    if (g.option) h += 40;
    for (const l of g.lines) h += estLines(l.description, DESC_W, 30) * lh(30) + estLines(l.detail, DESC_W, 25) * lh(25) + 34;
    if (g.subtotal) h += 44 + 26;
  }
  h += 6 + 100;
  if (sheet.note) h += 10 + 36 + estLines(sheet.note, INNER, 27) * lh(27);
  h += 24 + estLines(sheet.footer, INNER, 23) * lh(23) + BOTTOM;
  return Math.max(h + 200, CARD_MIN_H);
}

function Text({ s, px, color, width }: { s: string; px: number; color: string; width: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      {paras(s).map((p, i) => (
        <div key={i} style={{ display: "flex", fontSize: px, lineHeight: `${lh(px)}px`, minHeight: lh(px), color }}>
          {p}
        </div>
      ))}
    </div>
  );
}

function One({ s, px, color, align = "left", height }: { s: string; px: number; color: string; align?: "left" | "right"; height?: number }) {
  return (
    <div style={{ display: "flex", fontSize: px, lineHeight: `${height ?? px}px`, color, justifyContent: align === "right" ? "flex-end" : "flex-start" }}>
      {clean(s)}
    </div>
  );
}

const Rule = ({ color = CARD_RULE, h = 2, after = 18 }: { color?: string; h?: number; after?: number }) => (
  <div style={{ display: "flex", height: h, backgroundColor: color, marginLeft: PAD, marginRight: PAD, marginBottom: after }} />
);

function Card({ sheet, height }: { sheet: CardSheet; height: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: W, height, backgroundColor: "#ffffff" }}>
      {/* Band */}
      <div style={{ display: "flex", flexDirection: "column", height: CARD_BAND, backgroundColor: CARD_BLUE, paddingTop: 40, paddingLeft: PAD, paddingRight: PAD }}>
        <div style={{ display: "flex", height: 36 }}>
          <One s="TITAN FLOORING" px={24} color={CARD_BAND_KICKER} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <One s={sheet.title} px={46} color="#ffffff" />
          {sheet.ref ? <One s={sheet.ref} px={28} color="#ffffff" align="right" /> : null}
        </div>
      </div>

      {/* Who, where, when */}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 40, paddingLeft: PAD, paddingRight: PAD }}>
        {sheet.rows.map(([k, v], i) => (
          <div key={i} style={{ display: "flex", marginBottom: 8 }}>
            <div style={{ display: "flex", width: KEY_W }}>
              <One s={k} px={26} color={CARD_DIM} />
            </div>
            <Text s={v} px={30} color={CARD_INK} width={INNER - KEY_W} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", height: 16 }} />
      <Rule color={CARD_INK} h={3} after={15} />
      <div style={{ display: "flex", justifyContent: "space-between", height: 40, paddingLeft: PAD, paddingRight: PAD }}>
        <One s="Work" px={24} color={CARD_DIM} />
        <One s="Amount" px={24} color={CARD_DIM} align="right" />
      </div>
      <Rule />

      {/* Lines */}
      {sheet.groups.map((g, gi) => (
        <div key={gi} style={{ display: "flex", flexDirection: "column" }}>
          {g.option ? (
            <div style={{ display: "flex", height: 40, paddingLeft: PAD }}>
              <One s={g.option.toUpperCase()} px={24} color={CARD_BLUE} />
            </div>
          ) : null}
          {g.lines.map((l, li) => (
            <div key={li} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", paddingLeft: PAD, paddingRight: PAD, marginBottom: 14 }}>
                <div style={{ display: "flex", flexDirection: "column", width: DESC_W }}>
                  <Text s={l.description} px={30} color={CARD_INK} width={DESC_W} />
                  <Text s={l.detail} px={25} color={CARD_DIM} width={DESC_W} />
                </div>
                <div style={{ display: "flex", flexGrow: 1, justifyContent: "flex-end" }}>
                  <One s={l.amount} px={30} color={CARD_INK} align="right" height={lh(30)} />
                </div>
              </div>
              <Rule />
            </div>
          ))}
          {g.subtotal ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", justifyContent: "space-between", height: 44, paddingLeft: PAD, paddingRight: PAD }}>
                <One s={`${g.option ?? ""} subtotal`} px={26} color={CARD_DIM} />
                <One s={g.subtotal} px={28} color={CARD_INK} align="right" />
              </div>
              <Rule color={CARD_INK} after={24} />
            </div>
          ) : null}
        </div>
      ))}

      {/* Total */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 92,
          marginTop: -12,
          marginBottom: 26,
          marginLeft: PAD,
          marginRight: PAD,
          paddingLeft: 24,
          paddingRight: 24,
          backgroundColor: CARD_TOTAL_BG,
        }}
      >
        <One s={sheet.totalLabel} px={32} color={CARD_INK} />
        <One s={sheet.total} px={40} color={CARD_BLUE} align="right" />
      </div>

      {sheet.note ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 10, paddingLeft: PAD, paddingRight: PAD }}>
          <div style={{ display: "flex", height: 36 }}>
            <One s="Note" px={24} color={CARD_DIM} />
          </div>
          <Text s={sheet.note} px={27} color={CARD_INK} width={INNER} />
        </div>
      ) : null}
      <div style={{ display: "flex", marginTop: 24, paddingLeft: PAD, paddingRight: PAD }}>
        <Text s={sheet.footer} px={23} color={CARD_DIM} width={INNER} />
      </div>
    </div>
  );
}

/**
 * The card as a JPEG, drawn on the server: render tall, trim the white below the footer, keep the browser's bottom
 * margin and its 600 px minimum, then encode at quality 85 (lower only if it would pass `CARD_MAX_BYTES`).
 */
export async function cardJpeg(sheet: CardSheet): Promise<Buffer> {
  const height = estHeight(sheet);
  const png = Buffer.from(await new ImageResponse(<Card sheet={sheet} height={height} />, { width: W, height }).arrayBuffer());
  // The band spans the full width at the top, so only the white below the content is trimmed.
  const { data, info } = await sharp(png).flatten({ background: "#ffffff" }).trim({ background: "#ffffff", threshold: 8 }).png().toBuffer({ resolveWithObject: true });
  const bottom = Math.max(BOTTOM, CARD_MIN_H - info.height);
  const page = await sharp(data).extend({ bottom, background: "#ffffff" }).png().toBuffer();
  let jpeg = Buffer.alloc(0);
  for (const quality of QUALITIES) {
    jpeg = await sharp(page).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (jpeg.byteLength <= CARD_MAX_BYTES) return jpeg;
  }
  throw new Error(`Payout card picture is ${jpeg.byteLength} bytes, over ${CARD_MAX_BYTES}`);
}
