/**
 * The payout card picture's page size and colours (2026-11-04), shared by the browser drawing
 * (`src/components/payoutImage.ts`) and the server one (`src/lib/payout/serverImage.tsx`, 2026-12-12) so both
 * pictures look the same. White page, the logo's blue.
 */

/** Page width in pixels; the height follows the content. */
export const CARD_W = 1080;
export const CARD_PAD = 64;
/** The shortest a card is drawn, so a one-line card still looks like a page. */
export const CARD_MIN_H = 600;
/** Height of the blue band at the top. */
export const CARD_BAND = 150;

export const CARD_BLUE = "#283890";
export const CARD_INK = "#1c2230";
export const CARD_DIM = "#5b6475";
export const CARD_RULE = "#d9dde5";
/** "TITAN FLOORING" on the band. */
export const CARD_BAND_KICKER = "#cfd6ff";
/** The total's panel. */
export const CARD_TOTAL_BG = "#eef1fb";

/**
 * The largest card picture a push takes, in bytes. Matches `MAX_IMAGE_BYTES` in `src/lib/quotes/payouts.ts`
 * (`tests/payoutServerImage.test.ts` checks the two agree).
 */
export const CARD_MAX_BYTES = 2_500_000;
