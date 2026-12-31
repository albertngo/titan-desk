"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createEarlyProjectAction, requestJobFilesAction } from "@/app/q/[id]/actions";
import type { QuoteMoreItem } from "@/lib/quotes/moreMenu";
import { DeleteQuote } from "./DeleteQuote";
import { EmailFiles } from "./EmailFiles";
import { NOTION_PROJECT_ASK } from "./NotionProjectButton";

/**
 * The editor header's ⋯ menu (Albert, 2026-11-30: "go with option 2"; vault
 * `05_decisions/2026-11-30-quote-editor-header-more-menu`). Duplicate quote and Create CompanyCam + folder are one-off
 * actions, so they sit in a menu beside Discard instead of widening the save row. Each shows only when it applies,
 * as before (`quoteMoreItems()` in `src/lib/quotes/moreMenu.ts`); with neither, there is no ⋯ at all. Opens like the account menu: Escape or a click
 * away closes it. A phone keeps Duplicate in the phone bar's ⋯ and Create CompanyCam + folder in the Job card.
 */
export function QuoteMore({ versionId, items }: { versionId: string; items: QuoteMoreItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const [made, setMade] = useState<{ ok: boolean; message: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (items.length === 0 && !made) return null;

  const askJobFiles = () => {
    setOpen(false);
    if (!window.confirm("Make this quote's CompanyCam project and job folder now? The site address is not confirmed by this.")) return;
    setSaid(null);
    start(async () => setSaid(await requestJobFilesAction(versionId).catch(() => ({ ok: false, message: "That didn't go through. Try again in a moment." }))));
  };

  const makeProject = () => {
    setOpen(false);
    if (!window.confirm(NOTION_PROJECT_ASK)) return;
    setMade(null);
    start(async () => {
      const r = await createEarlyProjectAction(versionId).catch(() => ({ ok: false, message: "That didn't go through. Try again in a moment." }));
      setMade(r);
      if (r.ok) router.refresh();
    });
  };

  return (
    <>
      <div className="acct ed-more" ref={root}>
        <button ref={button} type="button" className="btn ed-more-btn" aria-haspopup="menu" aria-expanded={open} aria-label="More for this quote" title="More for this quote" onClick={() => setOpen((o) => !o)} disabled={busy}>
          {busy ? "Working…" : "⋯"}
        </button>
        {open && (
          <div className="acct-pop more-pop" role="menu" ref={pop}>
            {items.includes("duplicate") && (
              <Link className="acct-item" role="menuitem" href={`/new?from=${versionId}`} title="Start a new quote, for any customer, with this version's options" onClick={() => setOpen(false)}>
                Duplicate quote
              </Link>
            )}
            {items.includes("jobFiles") && (
              <button
                type="button"
                className="acct-item"
                role="menuitem"
                disabled={said?.ok === true}
                title="Make the CompanyCam project and the OneDrive job folder now, as a booking would. The site address stays unconfirmed."
                onClick={askJobFiles}
              >
                {said?.ok ? "CompanyCam + folder asked for" : "Create CompanyCam + folder"}
              </button>
            )}
            {items.includes("notionProject") && (
              <button
                type="button"
                className="acct-item"
                role="menuitem"
                title="Make the job's Notion project and its PP number now. The quote is not accepted and the customer hears nothing."
                onClick={makeProject}
              >
                Create Notion project
              </button>
            )}
            {items.includes("emailFiles") && (
              <button
                type="button"
                className="acct-item"
                role="menuitem"
                title="Email the contact the WSIB certificate, insurance, warranty or other company files, attached as PDFs"
                onClick={() => {
                  setOpen(false);
                  setEmailing(true);
                }}
              >
                Email company files…
              </button>
            )}
            {items.includes("delete") && (
              <button
                type="button"
                className="acct-item more-del"
                role="menuitem"
                title="Hide this quote everywhere, delete its GHL opportunity, and trash its Notion project and job folder. You type Delete to confirm."
                onClick={() => {
                  setOpen(false);
                  setDeleting(true);
                }}
              >
                Delete quote, project and opportunity
              </button>
            )}
          </div>
        )}
      </div>
      {said && <p className={said.ok ? "note jf-note" : "note jf-note bad"} role="status">{said.message}</p>}
      {made && <p className={made.ok ? "note jf-note" : "note jf-note bad"} role="status">{made.message}</p>}
      {deleting && <DeleteQuote versionId={versionId} onClose={() => setDeleting(false)} />}
      {emailing && <EmailFiles versionId={versionId} onClose={() => setEmailing(false)} />}
    </>
  );
}
