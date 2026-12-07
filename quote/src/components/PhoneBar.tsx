"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GROUP_NOTE, type MenuFile } from "@/lib/files/sheets";
import { groupsOf } from "./CompanyFiles";
import { FollowUpBadge } from "./FollowUpBadge";
import { ReportBug } from "./ReportBug";
import { Sheet } from "./Sheet";
import { ViewSwitch } from "./ViewSwitch";
import { clearSaved } from "@/lib/device/savedReads";

/**
 * The phone's header (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-app-installable-phone-shell`): ‹ Back,
 * the page's name, and ⋯ for everything the top bar holds, in a sheet that slides up. Phones only (640px or less; the
 * top bar is hidden there). No bottom bar: Albert took it out on 2026-11-04 ("I don't think I need the bottom shortcuts").
 * Installed to the home screen there is no browser Back, so this one goes to the page you came from in the app, or up a
 * level when there isn't one (opened from the home screen or a link).
 */

/** Pages the app has shown in this tab, so Back knows whether there is an in-app page to return to. */
const trail: string[] = [];
function note(path: string) {
  if (trail.at(-1) === path) return;
  if (trail.at(-2) === path) trail.pop();
  else trail.push(path);
}

/** Up a level: an edit goes back to its quote, anything else to All quotes. */
function parentOf(path: string): string {
  const edit = path.match(/^(\/q\/[^/]+)\/.+/);
  return edit ? edit[1] : "/";
}

function titleOf(path: string): string {
  if (path === "/") return "Quotes";
  if (path.startsWith("/new")) return "New quote";
  if (path.startsWith("/follow-up")) return "Follow up";
  if (path.startsWith("/changes")) return "What's new";
  if (path.startsWith("/settings")) return "Settings";
  if (path.startsWith("/performance")) return "Performance";
  if (/^\/q\/[^/]+\/edit/.test(path)) return "Edit quote";
  if (path.startsWith("/q/")) return "Quote";
  return "Titan Quotes";
}

const PHONE = "(max-width: 640px)";
const onPhone = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** The quote page's own actions (Albert, 2026-11-29): Edit beside ⋯, Duplicate inside it. Null leaves either out. */
export type PhoneQuoteActions = { editHref: string | null; duplicateHref: string | null };

/** `extra`: account links the server decided this person gets (2026-12-01), words and all. */
export function PhoneBar({ email, admin, customer, files, bugs, quote = null, extra = [] }: { email: string; admin: boolean; customer: boolean; files: MenuFile[]; bugs: boolean; quote?: PhoneQuoteActions | null; extra?: { href: string; label: string }[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [shrunk, setShrunk] = useState(false);
  // The page's own heading (the customer's name on a quote), said in the bar once it scrolls away (2026-11-29).
  const [heading, setHeading] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);
  // Only a phone asks the server for the Follow up count here; a computer's top bar already does.
  const phone = useSyncExternalStore(onPhone, () => window.matchMedia(PHONE).matches, () => false);

  useEffect(() => note(path), [path]);

  // The page's own heading says its name while it is on screen; once it scrolls away the bar says it instead.
  useEffect(() => {
    const h1 = document.querySelector(".page h1, .pagehead h1");
    if (!h1) return;
    const io = new IntersectionObserver(([e]) => {
      setShrunk(!e.isIntersecting);
      setHeading(h1.textContent?.trim() || null);
    }, { rootMargin: `-${bar.current?.offsetHeight ?? 52}px 0px 0px 0px` });
    io.observe(h1);
    return () => io.disconnect();
  }, [path]);

  const back = () => {
    if (trail.length >= 2) router.back();
    else router.push(parentOf(path));
  };
  const close = useCallback(() => setOpen(false), []);
  // Opening a page or a file from the sheet closes it; Report a bug opens its form over it instead.
  const tapped = (e: React.MouseEvent) => (e.target as HTMLElement).closest("a") && setOpen(false);

  const home = path === "/";
  return (
    <>
      <header ref={bar} className={`phonebar${shrunk ? " titled" : ""}`}>
        {home ? (
          <Link href="/" className="pb-brand" aria-label="Titan Quotes">
            <span className="brand-mark">T</span>
          </Link>
        ) : (
          <button type="button" className="pb-btn pb-back" onClick={back} aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>Back</span>
          </button>
        )}
        <span className="pb-title">{heading ?? titleOf(path)}</span>
        <span className="pb-right">
          {/* The editor puts Save here on a phone (2026-11-29). */}
          <span id="pb-slot" />
          {quote?.editHref && (
            <Link className="pb-edit" href={quote.editHref}>
              <span>Edit</span>
            </Link>
          )}
          <button type="button" className="pb-btn pb-more" aria-haspopup="dialog" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="currentColor">
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
            {phone && !customer && <FollowUpBadge />}
          </button>
        </span>
      </header>

      <Sheet open={open} onClose={close} title="Menu">
        <div className="pm" onClick={tapped}>
        {quote?.duplicateHref && !customer && (
          <div className="pm-list pm-quote">
            <div className="pm-gh">This quote</div>
            <Link className="pm-item" href={quote.duplicateHref}>
              <Icon d="M8 8h12v12H8zM4 16V4h12" />
              <span>Duplicate quote</span>
            </Link>
          </div>
        )}
        <div className="pm-view">
          <ViewSwitch on={customer} />
          <span className="pm-note">{customer ? "Cost, margin and profit are hidden." : "Hides cost, margin and profit while a customer can see the screen."}</span>
        </div>
        {!customer && (
          <nav className="pm-list" aria-label="Pages">
            <Link className="pm-item" href="/">
              <Icon d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
              <span>All quotes</span>
            </Link>
            <Link className="pm-item" href="/follow-up">
              <Icon d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm4 12 2 2 4-4" />
              <span>Follow up</span>
              {phone && <FollowUpBadge />}
            </Link>
            <Link className="pm-item" href="/new">
              <Icon d="M12 5v14M5 12h14" />
              <span>New quote</span>
            </Link>
            <Link className="pm-item" href="/new?kind=preliminary">
              <Icon d="M13 2 4 14h7l-1 8 9-12h-7z" />
              <span>From Quick Form</span>
            </Link>
            <Link className="pm-item" href="/changes">
              <Icon d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2M18 14h-8M15 18h-5M10 6h8v4h-8z" />
              <span>What&apos;s new</span>
            </Link>
            {bugs && <div className="pm-bug"><ReportBug /></div>}
          </nav>
        )}
        {!customer && files.length > 0 && (
          <div className="pm-files">
            {groupsOf(files).map(([group, items]) => (
              <div key={group} className="pm-group">
                <div className="pm-gh">
                  {group}
                  <span>{GROUP_NOTE[group]}</span>
                </div>
                {items.map((f) => (
                  <a key={f.kind} className="pm-item pm-file" href={`/files/${f.kind}`} download={f.downloadName}>
                    <Icon d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5" />
                    <span className="pm-ft">
                      <b>{f.title}</b>
                      <span>{f.note}</span>
                    </span>
                    <span className="pm-chip">{f.chip}</span>
                  </a>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="pm-acct">
          <div className="pm-em">
            Signed in as<b>{email}</b>
          </div>
          {admin && !customer && (
            <Link className="pm-item" href="/settings">
              <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              <span>Settings</span>
            </Link>
          )}
          {!customer &&
            extra.map((x) => (
              <Link key={x.href} className="pm-item" href={x.href}>
                <Icon d="M3 3v18h18M7 15l4-4 3 3 5-6" />
                <span>{x.label}</span>
              </Link>
            ))}
          <form action="/auth/signout" method="post" onSubmit={() => clearSaved()}>
            <button className="pm-item pm-out">
              <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              <span>Sign out</span>
            </button>
          </form>
        </div>
        </div>
      </Sheet>
    </>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg className="pm-ic" width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
