import { sameStreet } from "./booking";

/**
 * A repeat customer's address (Albert, 2026-12-17: "If the address you have for quotes for the same customer already
 * has a quote that is that address, it will most likely be for a different one"; he chose "Flag it and ask"). Pure, no
 * I/O.
 *
 * The GHL contact holds one address, the next appointment's. A returning customer's contact still holds the last job's
 * site, so a new quote that copied it would most likely carry the wrong one. Two rules:
 *
 * - New quote flags it (`sameSiteQuotes()`): the contact's address is already the site of their quote(s) Q-…, and staff
 *   say which it is: the same site (another unit or area), a new site they type, or not known yet.
 * - A contact address that is another of the customer's quotes' site is never copied onto a quote that doesn't already
 *   have it (`takenByAnother()`). So an older unconfirmed quote stays put when the contact moves on to the new site, and
 *   a "not known yet" quote waits for the new address instead of taking the old one. A won job's Notion address is not
 *   pushed back onto the contact while a newer quote holds the contact's address (`newerHolds()`).
 */

export type SiblingQuote = {
  id: string;
  quoteNumber: string | null;
  versionId: string | null;
  siteAddress: string | null;
  won: boolean;
  createdTime: string;
};

/** New quote's three answers when the contact's address is already quoted; "same" is how a quote started before. */
export const SITE_CHOICES = ["same", "new", "unknown"] as const;
export type SiteChoice = (typeof SITE_CHOICES)[number];

/** The customer's quotes whose site is the contact's address now, newest first. */
export function sameSiteQuotes(contactAddress: string | null | undefined, quotes: SiblingQuote[]): SiblingQuote[] {
  if (!contactAddress?.trim()) return [];
  return quotes.filter((q) => sameStreet(q.siteAddress, contactAddress)).sort((a, b) => b.createdTime.localeCompare(a.createdTime));
}

/** The contact's address is another quote's site, and this quote doesn't have it already: don't copy it here. */
export function takenByAnother(contactAddress: string | null | undefined, self: { id: string; siteAddress: string | null }, quotes: SiblingQuote[]): boolean {
  if (!contactAddress?.trim() || sameStreet(self.siteAddress, contactAddress)) return false;
  return quotes.some((q) => q.id !== self.id && sameStreet(q.siteAddress, contactAddress));
}

/**
 * Only the customer's newest quote follows the contact's address (2026-12-17): an older one, unconfirmed, stays where it
 * is however the contact changes. Together with `takenByAnother()`: `holdStill()` is what the refresh is told.
 */
export function hasNewer(self: { id: string; createdTime: string }, quotes: SiblingQuote[]): boolean {
  return quotes.some((q) => q.id !== self.id && q.createdTime > self.createdTime);
}

export function holdStill(contactAddress: string | null | undefined, self: { id: string; siteAddress: string | null; createdTime: string }, quotes: SiblingQuote[]): boolean {
  return takenByAnother(contactAddress, self, quotes) || hasNewer(self, quotes);
}

/** A quote started after this one has the contact's address as its site: the contact belongs to that job now. */
export function newerHolds(contactAddress: string | null | undefined, self: { id: string; createdTime: string }, quotes: SiblingQuote[]): boolean {
  if (!contactAddress?.trim()) return false;
  return quotes.some((q) => q.id !== self.id && q.createdTime > self.createdTime && sameStreet(q.siteAddress, contactAddress));
}
