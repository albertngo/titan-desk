/**
 * The quote page's Chat tab on a phone (Albert, 2026-11-29) talks to the conversation drawer through two window events,
 * so the tab bar never imports the conversation itself (tests/boundary.test.ts pins who does). "conv:set" opens or
 * closes the drawer; the drawer answers on "conv:state" with whether it is open and how many messages it holds.
 */
export const CONV_SET = "conv:set";
export const CONV_STATE = "conv:state";
export type ConvState = { open: boolean; total: number };

export function setConversationOpen(open: boolean) {
  window.dispatchEvent(new CustomEvent<boolean>(CONV_SET, { detail: open }));
}
