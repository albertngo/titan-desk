/**
 * Holding a Project Week text until its page is ready (Albert, 2026-12-28: "delay the send out after ample time is given
 * for the page to refresh, in case the contractor opens it beforehand and it's halfway built only"; vault
 * `05_decisions/2026-12-28-project-week-text-waits-for-page`). The run builds every page first, then texts; each text
 * waits until its page has been finished for SETTLE_MS, then the page is looked at once more. If another run is rewriting
 * it (a payout card just went final, the nightly rebuild), the text waits for that to finish. Pure: clock, sleep and the
 * look are passed in.
 */

/** How long a finished page sits before its text goes. */
export const SETTLE_MS = 120_000;
/** Between two looks at a page that isn't as this run left it. */
export const LOOK_MS = 15_000;
/** No new page is started this long into a run, so the ones already built still get their wait and their text. */
export const BUILD_UNTIL_MS = 540_000;
/** Every text has gone, or been given up on, this long into a run: Vercel stops it at 800 s (the route's maxDuration) and the log comes after. */
export const SEND_BY_MS = 720_000;

export type Settle = {
  /** When this run finished the page. */
  builtAt: number;
  /** The page's top-level block ids as this run left them. */
  built: string[];
  deadline: number;
  look: () => Promise<string[]>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * True once the page may be texted; false when it was still changing at the deadline. A look that fails (Notion busy)
 * doesn't hold the text: this run did finish the page.
 */
export async function pageSettled(s: Settle): Promise<boolean> {
  const wait = Math.min(s.builtAt + SETTLE_MS, s.deadline) - s.now();
  if (wait > 0) await s.sleep(wait);
  let last = s.built;
  for (;;) {
    let seen: string[];
    try {
      seen = await s.look();
    } catch {
      return true;
    }
    if (seen.length > 0 && same(seen, last)) return true;
    last = seen;
    if (s.now() + LOOK_MS > s.deadline) return false;
    await s.sleep(LOOK_MS);
  }
}
