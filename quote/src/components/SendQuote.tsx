"use client";

import { useRouter } from "next/navigation";
import { useCallback, useContext, useState, useSyncExternalStore, useTransition } from "react";
import { EditorSend } from "@/components/editor/EditorSend";
import { markSentAction, resendQuoteAction, sendQuoteAction } from "@/app/q/[id]/actions";
import { activityEntries, devicesSeen, whenWords } from "@/lib/activity/track";
import { draftKey, unsavedDraftAt } from "@/lib/editor/model";
import type { QuoteActivity } from "@/lib/quotes/types";
import { lastSentWords, MARKED_SENT, type LastSentWay } from "@/lib/send/sendAs";
import { STAFF_NOTE_MAX } from "@/lib/quotes/staffNote";
import type { PickDoc } from "@/lib/files/docs";
import { FilePicks } from "./FilePicks";
import { QuoteAttach } from "./QuoteAttach";
import { QUOTE_PDF_KIND } from "@/lib/files/uploads";

/**
 * Unsaved changes for this version on this device (Albert, 2026-11-05): the editor keeps them under
 * `draftKey` until they are saved or discarded. Read again when another tab changes storage and when
 * the page is shown or focused again, so coming back from the editor is seen. Null on the server.
 */
function useUnsavedAt(versionId: string): string | null {
  const key = draftKey({ quoteRecordId: versionId });
  const subscribe = useCallback((changed: () => void) => {
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", changed);
    window.addEventListener("focus", changed);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", changed);
      window.removeEventListener("focus", changed);
    };
  }, []);
  const read = useCallback(() => {
    try {
      return unsavedDraftAt(window.localStorage.getItem(key));
    } catch {
      return null;
    }
  }, [key]);
  return useSyncExternalStore(subscribe, read, () => null);
}

const keptWhen = (at: string) =>
  at === "unknown" ? "" : ` (kept ${new Date(at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })})`;

/** Why sending is off while the device holds unsaved changes, with the way to the editor. */
function UnsavedNote({ versionId, at, sent }: { versionId: string; at: string; sent: boolean }) {
  // In the editor (2026-11-06) the changes are the ones on screen: a draft saves itself in a few seconds.
  const inEditor = useContext(EditorSend) !== null;
  if (inEditor)
    return (
      <div className="sq-msg warn sq-unsaved" role="status">
        <b>Unsaved changes</b>
        <p>
          {sent
            ? "Send again is off until they are saved as the next draft or discarded."
            : "Sending is off until they are saved: a draft saves itself a few seconds after the last change, or press Save."}
        </p>
      </div>
    );
  return (
    <div className="sq-msg warn sq-unsaved" role="status">
      <b>Unsaved changes on this device{keptWhen(at)}</b>
      <p>
        {sent
          ? "Send again is off until they are saved as the next draft or discarded, so nobody resends this version thinking it has them."
          : "Sending is off until they are saved or discarded, so the customer never gets this version without them."}
      </p>
    </div>
  );
}

/**
 * Send this version to the customer through GHL: email (link + PDF) and/or text (link). Two
 * steps, like Confirm address: the second says exactly who gets what, because a sent version
 * is locked. Once sent, the card shows how and when, and the customer's link to copy.
 */

export type SentInfo = { sentAt: string | null; sentBy: string | null; sentTo: string | null; validUntil: string | null; link: string | null; activity?: QuoteActivity | null; /** Their page offers Download PDF (2026-10-30). */ pdf?: boolean };

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/**
 * What the customer did with the link (2026-10-27): opens, devices, PDF downloads, the last few
 * entries. A version sent before tracking began shows only what was seen since.
 */
function Activity({ a }: { a: QuoteActivity }) {
  if (!a.tracked && a.openedCount === 0 && a.pdfDownloads === 0) return null;
  const devices = devicesSeen(a.activityLog);
  const recent = activityEntries(a.activityLog).slice(-5).reverse();
  return (
    <div className="sq-act">
      {a.openedCount === 0 ? (
        <p className="sq-act-h">Not opened yet</p>
      ) : (
        <p className="sq-act-h">
          Opened {times(a.openedCount)}
          {devices.length > 0 && <span> on {devices.join(", ")}</span>}
          {a.lastOpenedAt && <span className="faint"> · last {whenWords(new Date(a.lastOpenedAt))}</span>}
        </p>
      )}
      <p className="faint sq-act-sub">{a.pdfDownloads ? `PDF downloaded ${times(a.pdfDownloads)}` : "PDF not downloaded"}</p>
      {recent.length > 0 && (
        <ul className="sq-act-log">
          {recent.map((e, i) => (
            <li key={i}>
              <span className="faint">{e.when}</span> {e.what} · {e.device}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : null;

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="sq-link">
      <input className="in" readOnly value={link} aria-label="Customer link" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="btn small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          } catch {
            /* the field is selectable as a fallback */
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      {/* #staff: opening it from here is never counted as the customer's open (2026-10-27). */}
      <a className="btn small" href={`${link}#staff`} target="_blank" rel="noreferrer">Open</a>
    </div>
  );
}

export type SendAsList = {
  me: string;
  choices: { email: string; label: string; emailFrom: string | null; textFrom: string | null }[];
  /** Who sent this quote last (2026-11-05): shown, never picked for you. */
  last?: { label: string; version: number | null; on: string | null } | null;
};

/**
 * Send as (2026-11-04, opened to everyone 2026-11-05): who the email, the text and the signature come from, always
 * starting on the person signed in. Albert is on the list only when Albert is signed in. Shows who sent it last.
 */
export function SendAsPicker({ list, value, onChange, disabled = false }: { list: SendAsList; value: string; onChange: (email: string) => void; disabled?: boolean }) {
  const c = list.choices.find((x) => x.email === value);
  const last = list.last ? `Last sent by ${list.last.label}${list.last.version !== null ? ` · v${list.last.version}` : ""}${list.last.on ? ` · ${day(list.last.on)}` : ""}` : null;
  if (list.choices.length < 2) return last ? <p className="faint sq-last">{last}</p> : null;
  return (
    <label className="sq-as">
      <span className="k">Send as</span>
      <select className="in" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {list.choices.map((x) => (
          <option key={x.email} value={x.email}>
            {x.email === list.me ? `Me, ${x.label}` : x.label}
          </option>
        ))}
      </select>
      {last && <span className="sub sq-last">{last}</span>}
      {c && c.email !== list.me && (
        <span className="sub">
          Email from {c.emailFrom ?? "nobody (this address can't send email)"}; text from {c.textFrom ?? "nobody (their GHL user has no number of its own)"}; signed as them.
        </span>
      )}
    </label>
  );
}

/**
 * The optional staff note (Albert, 2026-11-20: "a message to put on this sent quote for staff only … its an optional
 * note"). Kept on the version's Edit Log line and shown under that version on All quotes; on a send it also goes in GHL's
 * internal comment. Never in the email, the text, the page or the PDF.
 */
function StaffNoteField({ value, onChange, disabled, ghl }: { value: string; onChange: (v: string) => void; disabled?: boolean; ghl: boolean }) {
  return (
    <label className="sq-until-in sq-note">
      Note for staff <span className="faint">(optional)</span>
      <input className="in" type="text" value={value} maxLength={STAFF_NOTE_MAX} placeholder="e.g. Customer asked to drop the stairs" onChange={(e) => onChange(e.target.value)} disabled={disabled} />
      <span className="sub">The customer never sees this. It shows in the quote&rsquo;s history on All quotes{ghl ? " and in GHL's internal comment" : ""}.</span>
    </label>
  );
}

/**
 * Send the link again (Albert, 2026-10-30): when the customer asks for the PDF, or lost the message. The same
 * quote and link; "Include the PDF" turns on its Download button if it was off and puts its link in the message.
 */
function SendAgain({ versionId, sendAs = null, email, phone, pdfOn, kind, dated, unsaved = null, companyFiles = [], uploads: uploadsAtOpen = [], quotePdf = null }: { versionId: string; sendAs?: SendAsList | null; email: string | null; phone: string | null; pdfOn: boolean; kind: "quote" | "accepted" | "change"; dated: boolean; /** Unsaved changes on this device (2026-11-05): Send again is off while there are. */ unsaved?: string | null; /** Attach files (Albert, 2026-12-17: "should also have the option to attach files"), as on the Send card. */ companyFiles?: PickDoc[]; uploads?: PickDoc[]; quotePdf?: PickDoc | null }) {
  const [asEmail, setAsEmail] = useState(sendAs?.me ?? "");
  const asOther = Boolean(sendAs && asEmail && asEmail !== sendAs.me);
  // Email and text alike go only from the sender's own address and number (2026-11-05).
  const pick = sendAs?.choices.find((c) => c.email === asEmail) ?? null;
  const canEmail = !pick || Boolean(pick.emailFrom);
  const canText = !pick || Boolean(pick.textFrom);
  const accepted = kind === "accepted";
  const what = kind === "accepted" ? "accepted quote" : kind === "change" ? "updated quote" : "quote";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [byEmail, setByEmail] = useState(!!email);
  const [bySms, setBySms] = useState(!email && !!phone);
  const [pdf, setPdf] = useState(true);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [uploads, setUploads] = useState<PickDoc[]>(uploadsAtOpen);
  const mailing = byEmail && canEmail && !!email;
  const pdfAttached = mailing && files.includes(QUOTE_PDF_KIND);
  const others = [...companyFiles, ...uploads].filter((d) => files.includes(d.kind));
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ text: string; bad: boolean; problems?: string[] } | null>(null);
  if (!open)
    return (
      <div className="sq-again">
        <button type="button" className="btn small" disabled={Boolean(unsaved)} title={unsaved ? "Save or discard the unsaved changes on this device first" : undefined} onClick={() => { setOpen(true); setResult(null); }}>Send again…</button>
        {result && <p className={`sq-msg ${result.bad ? "bad" : "ok"}`} role="status">{result.text}</p>}
      </div>
    );
  function go() {
    setResult(null);
    start(async () => {
      const r = await resendQuoteAction(versionId, { channels: { email: byEmail && canEmail, sms: bySms && canText }, pdf, files: mailing ? files : [], staffNote: note, ...(asOther ? { as: asEmail } : {}) });
      if (r.ok) {
        setOpen(false);
        setFiles([]);
        setResult({ text: `Sent again by ${r.sentTo.join(" and ").toLowerCase()}${r.pdf ? ", with the PDF" : ""}.${r.warning ? ` ${r.warning}` : ""}`, bad: false });
        router.refresh();
      } else setResult({ text: r.message, bad: true, problems: r.problems });
    });
  }
  return (
    <div className="sq-again open">
      <p className="sq-again-h">Send their {what} again</p>
      {sendAs && <SendAsPicker list={sendAs} value={asEmail} onChange={setAsEmail} />}
      <p className="faint sq-again-note">They get a short message: &ldquo;Here&rsquo;s your {what} again&rdquo; with the link{pdf ? " and the PDF" : ""}.</p>
      <label className="sq-tick"><input type="checkbox" checked={pdf} onChange={(e) => setPdf(e.target.checked)} /> Include the PDF <span className="faint">{accepted ? "(the signed, accepted PDF)" : pdfOn ? "(already on their page)" : "(turns on Download PDF on their page)"}</span></label>
      <label className="sq-tick"><input type="checkbox" checked={byEmail && canEmail} disabled={!email || !canEmail} onChange={(e) => setByEmail(e.target.checked)} /> Email {email ? <span className="faint">{email}{canEmail ? "" : ", can't go from this sender's address"}</span> : <span className="faint">no email on the contact</span>}</label>
      <label className="sq-tick"><input type="checkbox" checked={bySms && canText} disabled={!phone || !canText} onChange={(e) => setBySms(e.target.checked)} /> Text {phone ? <span className="faint">{phone}{canText ? "" : ", can't go: this sender's GHL user has no number of its own"}</span> : <span className="faint">no phone on the contact</span>}</label>
      {mailing && (
        <details className="sq-files" open={files.length > 0}>
          <summary>
            Attach files{" "}
            <span className="faint">
              {files.length ? [pdfAttached ? "the PDF on this email" : null, others.length ? `${others.length} in a separate email from the office` : null].filter(Boolean).join("; ") : "none"}
            </span>
          </summary>
          <QuoteAttach versionId={versionId} quotePdf={quotePdf} uploads={uploads} onUploads={setUploads} picked={files} onChange={setFiles} disabled={busy} />
          {companyFiles.length > 0 && <FilePicks docs={companyFiles} picked={files} onChange={setFiles} disabled={busy} />}
        </details>
      )}
      <StaffNoteField value={note} onChange={setNote} disabled={busy} ghl={false} />
      {result && (
        <div className={`sq-msg ${result.bad ? "bad" : "ok"}`} role="status">
          {result.text}
          {result.problems && <ul>{result.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
        </div>
      )}
      <div className="sq-again-acts">
        <button type="button" className="btn primary small" disabled={busy || Boolean(unsaved) || (!(byEmail && canEmail) && !(bySms && canText))} onClick={go}>{busy ? "Sending…" : "Send"}</button>
        <button type="button" className="btn small" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <p className="faint sq-again-note">Nothing about the quote changes: same price, same link{dated ? ", same good-until date" : ""}.{pdfAttached ? " The PDF is attached to the email." : ""}</p>
    </div>
  );
}

export function SendQuote({
  versionId,
  label,
  status,
  base,
  outside = null,
  today,
  defaultUntil,
  maxUntil,
  firstName,
  email,
  phone,
  problems,
  ready,
  sent,
  preliminary,
  change = null,
  from: ownFrom,
  textFrom: ownTextFrom = null,
  sendAs = null,
  options,
  lastSent = null,
  markSent = null,
  companyFiles = [],
  uploads: uploadsAtOpen = [],
  quotePdf = null,
}: {
  versionId: string;
  label: string;
  status: string | null;
  base: string;
  /** A firm price given by text or on a call, nothing sent from the app since (2026-11-13): the card offers the formal copy. */
  outside?: { words: string; note: string } | null;
  today: string;
  defaultUntil: string;
  maxUntil: string;
  firstName: string | null;
  email: string | null;
  phone: string | null;
  problems: string[];
  ready: { ready: boolean; why: string | null };
  sent: SentInfo | null;
  /** A preliminary has no good-until date (Albert, 2026-10-22): the field is not shown and none is sent. */
  preliminary: boolean;
  /** A change after acceptance (2026-10-27): sent for the record, with no good-until date and nothing to accept. */
  change?: number | null;
  /** The address the email goes out from: the signed-in quoter's (2026-10-22); null = they can't email it (2026-11-04: never a stand-in). */
  from: string | null;
  /** The number the text goes from (2026-11-04): the signed-in person's own GHL number; null = GHL's main number. */
  textFrom?: string | null;
  /** Albert only (2026-11-04): who he may send as, each with the address and number it would go from; null for everyone else. */
  sendAs?: SendAsList | null;
  /** The version's options, for choosing which go to the customer (2026-10-24); `range` is what a preliminary shows instead of `price` (2026-10-27). */
  options: { id: string; no?: number; flooring?: boolean; name: string; price: string; range: string | null; recommended: boolean; notOffered?: boolean; problem: string | null; deliveryNote?: string | null; priv?: { label: string; amount: string; stairs: boolean } | null; words?: string | null }[];
  /** How the newest sent version went (Albert, 2026-11-06): the card says so and starts on the same way. */
  lastSent?: LastSentWay | null;
  /**
   * Mark as sent, sending nothing (Albert, 2026-11-17: "for admin ALBERT only"): present only for the sign-ins on the
   * Settings list, with what stops it (the send's checks less email and text).
   */
  markSent?: { problems: string[] } | null;
  /** Company files that can follow the quote in their own email (Albert, 2026-12-07), as PDFs. */
  companyFiles?: PickDoc[];
  /** Files uploaded to this quote by hand (Albert, 2026-12-17), to tick like company files. */
  uploads?: PickDoc[];
  /** This quote as a PDF (Albert, 2026-12-17): ticked, it rides on the quote's own email. Null on a version that can't send. */
  quotePdf?: PickDoc | null;
}) {
  const router = useRouter();
  /** Unsaved changes for this version on this device (2026-11-05): nothing sends while there are. */
  // In the editor (2026-11-06), the editor says whether it holds unsaved changes; elsewhere, this device's storage.
  const editor = useContext(EditorSend);
  const stored = useUnsavedAt(versionId);
  const unsaved = editor ? editor.unsavedAt : stored;
  /** Who it goes out as (2026-11-05, anyone): their own sign-in unless they pick someone else. */
  const [asEmail, setAsEmail] = useState(sendAs?.me ?? "");
  const asChoice = sendAs?.choices.find((c) => c.email === asEmail) ?? null;
  const asOther = Boolean(sendAs && asChoice && asEmail !== sendAs.me);
  const from = asOther ? asChoice!.emailFrom : ownFrom;
  const textFrom = asOther ? asChoice!.textFrom : ownTextFrom;
  const [until, setUntil] = useState(defaultUntil);
  const [byEmail, setByEmail] = useState(!!email);
  const [bySms, setBySms] = useState(!!phone);
  /** What the customer gets: the lump sum, always the default, or the breakdown (Albert, 2026-10-22). A preliminary is always a lump sum (2026-10-27). */
  const [breakdown, setBreakdown] = useState(!preliminary && lastSent?.way === "itemised");
  const itemised = !preliminary && breakdown;
  /** A preliminary's price: the range, always the default, or the exact price (Albert, 2026-10-27). */
  const [range, setRange] = useState(!(preliminary && lastSent?.way === "exact"));
  const exact = preliminary && !range;
  /** The quote page offers the PDF (Albert, 2026-10-27): off by default. Never attached to the email. */
  const [pdf, setPdf] = useState(false);
  /** Company files sent in a second email after the quote (2026-12-07): none unless ticked. */
  const [files, setFiles] = useState<string[]>([]);
  const [uploads, setUploads] = useState<PickDoc[]>(uploadsAtOpen);
  /** The quote's PDF attached to its email (2026-12-17): the page then offers it too, so the PDF tick follows. */
  const pdfAttached = files.includes(QUOTE_PDF_KIND);
  const [note, setNote] = useState("");
  /** Which options go to the customer (2026-10-24): all of them unless the sender unticks some; a Not offered one starts unticked (2026-10-30). */
  // Since 2026-10-31 a Not offered one can't be ticked at all (Albert: "as a safeguard, not even an option").
  // Kept as the ones unticked (2026-11-13): options that arrive after the card first renders (a new quote) start ticked
  // instead of being missed until a refresh.
  const [unticked, setUnticked] = useState<string[]>([]);
  const offerable = options.filter((o) => !o.notOffered);
  const chosen = offerable.map((o) => o.id).filter((id) => !unticked.includes(id));
  const notOffered = options.length - offerable.length;
  // Every offered option ticked = no list sent: the server sends every option still offered, as the previews do.
  const everyOption = chosen.length === offerable.length;
  const optionIds = everyOption ? null : chosen;
  /** The chosen options' Private lines (2026-11-07): flooring only, the line a breakdown shows; never on a lump sum. */
  // Named for flooring (2026-11-07: "Should I be explicit in saying the flooring options. Since stairs never show anything").
  const privs = options.filter((o) => chosen.includes(o.id) && o.priv && !o.priv.stairs);
  const stairsPriv = options.some((o) => chosen.includes(o.id) && o.priv?.stairs);
  const stairsWords = stairsPriv ? " Stairs Private never shows." : "";
  const privNote = (shown: boolean) =>
    privs.length === 0 ? null : (
      <span className={`sub priv-send ${shown ? "show" : "never"}`} role="note">
        {shown ? (
          <>
            Flooring Private: shown as one line, its total only, no quantities or line prices:{" "}
            {privs.map((o, i) => (
              <span key={o.id}>
                {i > 0 && "; "}
                {privs.length > 1 && `${o.name}: `}
                <b>{o.priv!.label} {o.priv!.amount}</b>
              </span>
            ))}
            .{stairsWords}
          </>
        ) : (
          <>Flooring Private: not shown. {privs.length === 1 ? `Its ${privs[0].priv!.amount} is` : "Each option's Private total is"} inside the one price.{stairsWords}</>
        )}
      </span>
    );
  const optionProblems = options.filter((o) => chosen.includes(o.id) && o.problem).map((o) => o.problem!);
  const allProblems = [
    ...problems,
    ...(options.length > 0 && offerable.length === 0 ? ["Every option is marked Not offered. Untick Not offered on the one to send, in the editor."] : options.length > 0 && chosen.length === 0 ? ["Choose at least one option to send."] : []),
    ...optionProblems,
  ];
  const [asking, setAsking] = useState(false);
  const [askingMark, setAskingMark] = useState(false);
  const [error, setError] = useState<{ message: string; problems?: string[] } | null>(null);
  const [done, setDone] = useState<{ link: string; sentTo: string[]; warning: string | null } | null>(null);
  const [sending, startSend] = useTransition();
  const undated = preliminary || Boolean(change);
  const q = [undated ? null : `until=${until}`, itemised ? "itemised=1" : null, optionIds ? `options=${optionIds.join(",")}` : null, exact ? "range=0" : null, pdf ? "pdf=1" : null].filter(Boolean).join("&");
  const qAs = [q, asOther ? `as=${encodeURIComponent(asEmail)}` : null].filter(Boolean).join("&");
  const preview = `/q/${versionId}/preview${q ? `?${q}` : ""}`;
  const pdfLink = `/q/${versionId}/pdf${q ? `?${q}` : ""}`;
  const emailPreview = `/q/${versionId}/preview/email${qAs ? `?${qAs}` : ""}`;

  if (status !== "Draft" || done) {
    const s = done ? { sentAt: today, sentBy: null, sentTo: done.sentTo.join(", "), validUntil: undated ? null : until, link: done.link } : sent;
    return (
      <section className="card sq" id="send" aria-labelledby="sq-h">
        <div className="card-h" id="sq-h">
          Sent to customer
          {status && !done && <span className="right">{status}</span>}
        </div>
        <div className="card-b">
          {s?.sentAt && s.sentTo === MARKED_SENT ? (
            <p className="sq-what">
              Marked sent {day(s.sentAt)}
              <span className="faint sq-by">Nothing went to the customer from the app{s.sentBy ? `. As ${s.sentBy}` : ""}</span>
              {s.validUntil && <span className="sq-until">Good until {day(s.validUntil)}</span>}
            </p>
          ) : s?.sentAt ? (
            <p className="sq-what">
              Sent {day(s.sentAt)}
              {s.sentTo ? ` by ${s.sentTo.toLowerCase().replace(", ", " and ")}` : ""}
              {s.sentBy ? <span className="faint sq-by">{s.sentBy}</span> : null}
              {s.validUntil && <span className="sq-until">Good until {day(s.validUntil)}</span>}
            </p>
          ) : (
            <p className="faint">This version is {status ?? "not a draft"}. To send changes, edit the quote: saving starts the next draft.</p>
          )}
          {done?.warning && <p className="sq-msg warn" role="status">{done.warning}</p>}
          {!done && sent?.activity && <Activity a={sent.activity} />}
          {s?.link && <CopyLink link={s.link} />}
          {/* Also straight after sending (2026-10-31): the version is Sent from that moment, no reload needed. */}
          {unsaved && !done && ["Sent", "Accepted", "Won"].includes(status ?? "") && s?.link && ready.ready && <UnsavedNote versionId={versionId} at={unsaved} sent />}
          {(done || ["Sent", "Accepted", "Won"].includes(status ?? "")) && s?.link && ready.ready && <SendAgain companyFiles={companyFiles} uploads={uploadsAtOpen} quotePdf={quotePdf ? { ...quotePdf, note: done || status === "Sent" ? "Attached to this email; their quote page offers it too" : "The signed accepted PDF, attached to this email" } : null} unsaved={unsaved} versionId={versionId} sendAs={sendAs} email={email} phone={phone} pdfOn={done ? pdf : sent?.pdf === true} kind={!done && status !== "Sent" ? "accepted" : change ? "change" : "quote"} dated={(done || status === "Sent") && Boolean(s.validUntil)} />}
          <div className="sq-tools">
            <a href={`/q/${versionId}/preview`} target="_blank" rel="noreferrer">What the customer sees</a>
            <a href={`/q/${versionId}/preview/email`} target="_blank" rel="noreferrer">The email</a>
            <a href={`/q/${versionId}/pdf`} target="_blank" rel="noreferrer">PDF</a>
          </div>
        </div>
      </section>
    );
  }

  /** The titles of what goes in the office's second email: company files and uploads, never the quote's PDF. */
  const others = [...companyFiles, ...uploads].filter((d) => files.includes(d.kind)).map((d) => d.title);
  const attachWords = (kinds: string[]) =>
    [kinds.includes(QUOTE_PDF_KIND) ? "the PDF on the quote email" : null, kinds.filter((k) => k !== QUOTE_PDF_KIND).length ? `${kinds.filter((k) => k !== QUOTE_PDF_KIND).length} in a separate email from the office` : null].filter(Boolean).join("; ");
  const channels = [byEmail && email && from ? `email (${email})` : null, bySms && phone && textFrom ? `text (${phone})` : null].filter(Boolean);
  const blocked = allProblems.length > 0 || !ready.ready || Boolean(unsaved);

  const markProblems = markSent ? [...markSent.problems, ...allProblems.filter((p) => !problems.includes(p))] : [];
  const markBlocked = !markSent || markProblems.length > 0 || Boolean(unsaved) || (!undated && !until);

  function mark() {
    setError(null);
    startSend(async () => {
      const r = await markSentAction(versionId, { base, validUntil: undated ? null : until, channels: { email: false, sms: false }, itemised, pdf, optionIds, range: !exact, staffNote: note, ...(asOther ? { as: asEmail } : {}) });
      setAskingMark(false);
      if (r.ok) {
        setDone(r);
        router.refresh();
      } else setError({ message: r.message, problems: r.problems });
    });
  }

  function send() {
    setError(null);
    startSend(async () => {
      const r = await sendQuoteAction(versionId, { base, validUntil: undated ? null : until, channels: { email: byEmail && !!from, sms: bySms && !!textFrom }, itemised, pdf: pdf || (pdfAttached && byEmail && !!from), optionIds, range: !exact, staffNote: note, files: byEmail && from ? files : [], ...(asOther ? { as: asEmail } : {}) });
      setAsking(false);
      if (r.ok) {
        setDone(r);
        router.refresh();
      } else setError({ message: r.message, problems: r.problems });
    });
  }

  return (
    <section className="card sq" id="send" aria-labelledby="sq-h">
      <div className="card-h" id="sq-h">
        {outside ? "Send formal copy" : "Send quote to customer"}
        {outside && <span className="right">{outside.words}</span>}
      </div>
      <div className="card-b">
        {outside && (
          <div className="sq-msg sq-outside" role="note">
            <b>{outside.words}, not from the app</b>
            <p>{outside.note}</p>
            <p className="faint">No link and no open tracking yet. Sending here gives them the written copy; nothing goes unless you press Send.</p>
          </div>
        )}
        {/* Goes out as, the editor's switch (2026-11-29): checked here, the last look before it goes. */}
        {editor?.basis}
        {allProblems.length > 0 && (
          <div className="sq-msg warn">
            <b>Not ready to send</b>
            <ul>{allProblems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {!ready.ready && <p className="sq-msg warn">{ready.why}</p>}
        {unsaved && <UnsavedNote versionId={versionId} at={unsaved} sent={false} />}

        {sendAs && <SendAsPicker list={sendAs} value={asEmail} onChange={setAsEmail} disabled={sending || asking} />}
        <fieldset className="sq-ch" disabled={sending || asking}>
          <legend className="sr-only">Send by</legend>
          <label className={email ? undefined : "off"}>
            <input type="checkbox" checked={byEmail && !!email && !!from} disabled={!email || !from} onChange={(e) => setByEmail(e.target.checked)} />
            <span>
              Email <span className="faint">{email ?? "no email in GHL"}</span>
              {email && <span className="sub">{from ? `Link, from ${from}` : asOther ? "Can't go from this person's address: pick someone else to email it" : "Can't go from your sign-in: sign in with your Titan account to email it"}</span>}
            </span>
          </label>
          <label className={phone ? undefined : "off"}>
            <input type="checkbox" checked={bySms && !!phone && !!textFrom} disabled={!phone || !textFrom} onChange={(e) => setBySms(e.target.checked)} />
            <span>
              Text <span className="faint">{phone ?? "no phone in GHL"}</span>
              {phone && <span className="sub">{textFrom ? `Link, from ${textFrom} (${asOther ? "their" : "your"} GHL number)` : `Can't go: ${asOther ? "their" : "your"} GHL user has no number of its own, and a text goes only from the sender's own number. Give it one in GHL (Settings, My Staff, LC Phone)${asOther ? "" : ", or pick someone who has one"}`}</span>}
            </span>
          </label>
        </fieldset>

        {/* 2026-10-27: the quote page offers the PDF only when ticked; it is never attached to the email. */}
        <label className="sq-attach">
          <input type="checkbox" checked={pdf || (pdfAttached && byEmail && !!email && !!from)} onChange={(e) => setPdf(e.target.checked)} disabled={sending || asking || (pdfAttached && byEmail && !!email && !!from)} />
          <span>
            PDF download on the quote page
            <span className="sub">{pdfAttached && byEmail && !!email && !!from ? "On, because the PDF is attached to the email below." : pdf ? "The quote page has a Download PDF button; downloads are tracked." : "Off: no PDF on the quote page. Tick it for a client who needs the file."}</span>
          </span>
        </label>

        {/* Company files (Albert, 2026-12-07: "in the quote manual"): ticked ones go with the email as PDFs. Since 2026-12-17 also
            the quote's own PDF (on the quote's email) and files uploaded by hand (with the company files). */}
        {byEmail && !!email && !!from && (
          <details className="sq-files" open={files.length > 0}>
            <summary>
              Attach files <span className="faint">{files.length ? attachWords(files) : "none"}</span>
            </summary>
            <QuoteAttach versionId={versionId} quotePdf={quotePdf} uploads={uploads} onUploads={setUploads} picked={files} onChange={setFiles} disabled={sending || asking} />
            {companyFiles.length > 0 && <FilePicks docs={companyFiles} picked={files} onChange={setFiles} disabled={sending || asking} />}
          </details>
        )}

        {(options.length > 1 || notOffered > 0) && (
          <fieldset className="sq-opts" disabled={sending || asking}>
            <legend>Options to send <span className="faint">{everyOption ? "all" : `${chosen.length} of ${offerable.length}`}{notOffered ? ` · ${notOffered} not offered` : ""}</span></legend>
            {options.map((o, i) =>
              o.notOffered ? (
                // Not offered (2026-10-31): shown so nobody wonders where it went, but greyed out and never selectable.
                <label key={o.id} className="no-offer" aria-disabled="true" title="Not offered: this option is never sent. Untick Not offered in the editor to send it.">
                  <input type="checkbox" checked={false} disabled readOnly />
                  <span>
                    <span className="nm"><s>{o.no ?? i + 1}. {o.name}</s> <span className="no-offer-tag">Not offered</span></span>
                    <span className="sub">Never sent. Untick Not offered in the editor to send it.</span>
                  </span>
                </label>
              ) : (
              <label key={o.id} className={[chosen.includes(o.id) ? "" : "off", o.flooring ? "sq-flr" : ""].filter(Boolean).join(" ") || undefined}>
                <input
                  type="checkbox"
                  checked={chosen.includes(o.id)}
                  onChange={(e) => setUnticked((u) => (e.target.checked ? u.filter((id) => id !== o.id) : [...u, o.id]))}
                />
                <span>
                  <span className="nm">{o.no ?? i + 1}. {o.name}{o.flooring ? <span className="faint"> · flooring choice</span> : null}{o.recommended ? <span className="rec"> · Recommended</span> : null}</span>
                  <span className="sub">{o.problem ?? (preliminary && !exact && o.range ? o.range : o.price)}</span>
                </span>
              </label>
              ),
            )}
            {!everyOption && chosen.length > 0 && <p className="note">The customer sees only these, numbered from 1, on the page, the PDF, the email and the text.</p>}
          </fieldset>
        )}

        {/* Delivery with no flooring material (2026-12-16): a warning only; sending stays open. */}
        {options.filter((o) => chosen.includes(o.id) && o.deliveryNote && !o.problem).map((o) => (
          <p key={`d-${o.id}`} className="sq-msg warn" role="note">{options.length > 1 ? `${o.no ?? options.findIndex((x) => x.id === o.id) + 1}. ${o.name}: ` : ""}{o.deliveryNote}</p>
        ))}

        {/* A preliminary's stairs options go as their words only (Albert, 2026-11-07: "make sure the sender KNOWS that is the
            words going out to the customer"): each chosen one's exact text, as the customer will read it. */}
        {options.filter((o) => chosen.includes(o.id) && o.words).map((o) => (
          <div key={`w-${o.id}`} className="sq-words" role="note">
            <div className="sq-words-h">
              <b>{options.length > 1 ? `${o.no ?? options.findIndex((x) => x.id === o.id) + 1}. ${o.name}: ` : ""}the customer gets these words, word for word</b>
              <span>with its price, {preliminary && !exact && o.range ? o.range : o.price}. No lines, quantities or items. To change the words, edit Customer wording in the editor.</span>
            </div>
            <blockquote>{o.words}</blockquote>
          </div>
        ))}

        {/* A preliminary is always a lump sum (Albert, 2026-10-27); only a measured quote can go with the breakdown. */}
        {!preliminary && (
        <label className="sq-until-in" title="Lump sum: what the work includes and one price; quantities on install, removal, prep and materials, no line prices. Breakdown: every flooring line with its unit price and amount, section totals and the discount; stairs are always one price.">
          Pricing shown
          <select className="in" value={breakdown ? "breakdown" : "lump"} onChange={(e) => setBreakdown(e.target.value === "breakdown")} disabled={sending || asking}>
            <option value="lump">Lump sum only</option>
            <option value="breakdown">Send breakdown</option>
          </select>
          <span className="sub">{breakdown ? "Every flooring line with its unit price and amount, section totals and the discount. Stairs stay one price." : "What the work includes and one price; no line prices."}</span>
          {privNote(breakdown)}
          {lastSent && <span className="sub">{lastSentWords(lastSent)}</span>}
        </label>
        )}

        {preliminary ? (
          <>
            <p className="note">A preliminary has no good-until date: it is an estimate, not an offer, and its link stays open.</p>
            {/* 2026-10-27: a preliminary goes as a range unless the sender picks the exact price. Always a lump sum. */}
            <label className="sq-until-in">
              Price shown
              <select className="in" value={range ? "range" : "exact"} onChange={(e) => setRange(e.target.value === "range")} disabled={sending || asking}>
                <option value="range">Range</option>
                <option value="exact">Exact price</option>
              </select>
              <span className="sub">
                {range
                  ? <>3% under the price to 10% over it (at most $3,000 over), rounded out{options.length === 1 && options[0].range ? <>: <b>{options[0].range}</b></> : ", per option above"}. Always a lump sum.</>
                  : <>The one price, as a rough total{options.length === 1 ? <>: <b>{options[0].price}</b></> : ""}. Always a lump sum.</>}
              </span>
              {privNote(false)}
              {lastSent && <span className="sub">{lastSentWords(lastSent)}</span>}
            </label>
          </>
        ) : change ? (
          <p className="note">Change {change} goes out as the updated quote, with what changed at the top, for the customer&rsquo;s records: no good-until date and nothing to accept. GHL&rsquo;s value follows the new total.</p>
        ) : (
        <label className="sq-until-in">
          Good until
          <input className="in" type="date" value={until} min={today} max={maxUntil} onChange={(e) => setUntil(e.target.value)} disabled={sending || asking} />
        </label>
        )}

        <StaffNoteField value={note} onChange={setNote} disabled={sending || asking || askingMark} ghl />

        <div className="sq-tools">
          <a href={preview} target="_blank" rel="noreferrer">Preview what the customer sees</a>
          <a href={emailPreview} target="_blank" rel="noreferrer">Preview the email</a>
          <a href={pdfLink} target="_blank" rel="noreferrer">PDF</a>
        </div>

        {error && (
          <div className="sq-msg bad" role="alert">
            <b>{error.message}</b>
            {error.problems && <ul>{error.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          </div>
        )}

        {askingMark ? (
          <div className="ca sq-ask" role="group" aria-label="Confirm marking sent">
            <p>
              Mark <b>{label}</b> as sent{asOther && asChoice ? <> as {asChoice.label}</> : null}, sending nothing to {firstName ?? "the customer"}?
              <span className="faint"> The version is locked and counted as sent, with its link ready to copy. No email, no text, no follow-up sequence.</span>
            </p>
            <div className="ca-btns">
              <button type="button" className="btn small" onClick={() => setAskingMark(false)} disabled={sending}>Cancel</button>
              <button type="button" className="btn small primary" onClick={mark} disabled={sending || markBlocked}>
                {sending ? "Marking…" : "Yes, mark it sent"}
              </button>
            </div>
          </div>
        ) : asking ? (
          <div className="ca sq-ask" role="group" aria-label="Confirm sending">
            <p>
              Send <b>{label}</b> to {firstName ?? "the customer"} by {channels.join(" and ")}
              {byEmail && from && pdfAttached ? ", the PDF attached to the email" : ""}
              {byEmail && from && others.length > 0 ? `, with ${others.join(", ")} in a separate email from the office` : ""}?
              <span className="faint"> The version is locked once it is sent.</span>
            </p>
            <div className="ca-btns">
              <button type="button" className="btn small" onClick={() => setAsking(false)} disabled={sending}>Cancel</button>
              <button type="button" className="btn small primary" onClick={send} disabled={sending || Boolean(unsaved)}>
                {sending ? "Sending…" : "Yes, send it"}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn primary sq-go" disabled={blocked || channels.length === 0 || (!undated && !until)} onClick={() => setAsking(true)}>
            {outside ? "Send formal copy" : "Send quote"}
          </button>
        )}
        {markSent && !asking && !askingMark && (
          <button type="button" className="btn small sq-mark" disabled={markBlocked || sending} onClick={() => setAskingMark(true)} title="For a price the customer already has another way: counts as sent, sends nothing.">
            Mark as sent, send nothing
          </button>
        )}
      </div>
    </section>
  );
}
