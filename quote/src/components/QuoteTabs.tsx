"use client";

import { useEffect, useRef, useState } from "react";
import { CONV_STATE, setConversationOpen, type ConvState } from "@/lib/phone/conversationEvents";
import { QTAB_EVENT, TAB_LABEL, type QuoteTab } from "@/lib/phone/tabs";

/**
 * The quote page's tab bar on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-page-phone-tabs`):
 * Options · Customer · Send · Chat along the bottom. It only sets html[data-qtab]; phone.css shows the page's blocks
 * tagged with that tab (data-ph) and hides the rest, so switching is instant and a computer never changes. Chat opens
 * the customer's conversation in place, and closing the conversation goes back to the tab before it.
 */

const ICON: Record<QuoteTab, string> = {
  options: "M4 6h16M4 12h16M4 18h10",
  customer: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  chat: "M4 5h16v11H9l-5 4z",
};

const PHONE = "(max-width: 640px)";

export function QuoteTabs({ tabs, start }: { tabs: QuoteTab[]; start: QuoteTab }) {
  const [tab, setTab] = useState<QuoteTab>(tabs.includes(start) ? start : "options");
  const [chatN, setChatN] = useState(0);
  const before = useRef<QuoteTab>("options");

  // The page reads the tab from <html>; a computer ignores it.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.qtab = tab;
    window.dispatchEvent(new CustomEvent<string>(QTAB_EVENT, { detail: tab }));
    return () => void delete root.dataset.qtab;
  }, [tab]);

  // A conversation left open on this phone would cover the quote as it opens: close it unless Chat is the tab.
  useEffect(() => {
    if (window.matchMedia(PHONE).matches) setConversationOpen(false);
  }, []);

  // Closing the conversation from inside it goes back to the tab before Chat; the count shows on the tab.
  useEffect(() => {
    const onState = (e: Event) => {
      const { open, total } = (e as CustomEvent<ConvState>).detail;
      setChatN(total);
      if (!open) setTab((t) => (t === "chat" ? before.current : t));
    };
    window.addEventListener(CONV_STATE, onState);
    return () => window.removeEventListener(CONV_STATE, onState);
  }, []);

  const pick = (next: QuoteTab) => {
    if (next === tab) return window.scrollTo({ top: 0, behavior: "smooth" });
    if (next === "chat") before.current = tab;
    if (next === "chat" || tab === "chat") setConversationOpen(next === "chat");
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <nav className="qtabs" aria-label="Quote">
      {tabs.map((t) => (
        <button key={t} type="button" className={t === tab ? "qtab on" : "qtab"} aria-current={t === tab ? "page" : undefined} onClick={() => pick(t)}>
          <span className="qtab-i">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICON[t]} />
            </svg>
            {t === "chat" && chatN > 0 && <span className="qtab-n">{chatN > 99 ? "99+" : chatN}</span>}
          </span>
          <span className="qtab-l">{TAB_LABEL[t]}</span>
        </button>
      ))}
    </nav>
  );
}
