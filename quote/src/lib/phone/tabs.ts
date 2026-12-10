/**
 * The quote page's tabs on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-page-phone-tabs`).
 * Pure, so tests/phoneTabs.test.ts can pin which tabs show, which one a quote opens on, and the Send tab's order.
 */

export type QuoteTab = "options" | "customer" | "send" | "chat";

export const TAB_LABEL: Record<QuoteTab, string> = { options: "Options", customer: "Customer", send: "Send", chat: "Chat" };

/** The job views (Rooms, Site sheet, Photos, Payouts, Instructions) live on the Customer tab; everything else opens on Options. */
const JOB_VIEWS = new Set(["rooms", "sheet", "photos", "payouts", "instructions"]);

export function startTab(opt: string | undefined): QuoteTab {
  return opt && JOB_VIEWS.has(opt) ? "customer" : "options";
}

/** Customer view keeps the customer to Options and Customer; Chat only where the quote has a GHL contact. */
export function tabsFor({ customer, chat }: { customer: boolean; chat: boolean }): QuoteTab[] {
  if (customer) return ["options", "customer"];
  return chat ? ["options", "customer", "send", "chat"] : ["options", "customer", "send"];
}

/** The Send tab, to-do first, then the records (Albert, 2026-11-29). CSS `order` reads these through data-ph-o. */
export const SEND_ORDER = { send: 1, accept: 2, billing: 3, change: 4, accepted: 5, sendHistory: 6, editLog: 7 } as const;

/** The option picker's count on a phone (Albert, 2026-11-29: "For sharif, I only see one option"). */
export function pickerCount(index: number, count: number): string {
  return index >= 0 && index < count ? `Option ${index + 1} of ${count}` : `${count} option${count === 1 ? "" : "s"}`;
}

/** QuoteTabs announces the tab shown on this window event (the editor opens Customer and terms on "customer"). */
export const QTAB_EVENT = "qtab";

/**
 * The option picker's groups (Albert, 2026-11-29: "separate the flooring and stairs with a simple divider"): runs of
 * options by scope, in order; one unnamed group when every option has the same scope, so no divider shows.
 */
export function pickerGroups<T extends { scope?: string | null }>(items: T[]): { scope: string | null; items: T[] }[] {
  const scopes = new Set(items.map((i) => i.scope ?? null));
  if (scopes.size <= 1) return items.length ? [{ scope: null, items }] : [];
  const out: { scope: string | null; items: T[] }[] = [];
  for (const it of items) {
    const sc = it.scope ?? null;
    const last = out[out.length - 1];
    if (last && last.scope === sc) last.items.push(it);
    else out.push({ scope: sc, items: [it] });
  }
  return out;
}
