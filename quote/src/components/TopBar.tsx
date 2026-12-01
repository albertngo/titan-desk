import Link from "next/link";
import { bugReportsOn } from "@/lib/bug/notion";
import { CHANGES } from "@/lib/changes";
import { companySheets } from "@/lib/files/sheets";
import { companyDocs } from "@/lib/files/live";
import { isAdminEmail } from "@/lib/settings/settings";
import { isTimeViewer } from "@/lib/activity/timeReport";
import { customerView } from "@/lib/view";
import { AccountMenu } from "./AccountMenu";
import { BuildLine } from "./BuildLine";
import { CompanyFiles } from "./CompanyFiles";
import { FollowUpBadge } from "./FollowUpBadge";
import { PhoneBar, type PhoneQuoteActions } from "./PhoneBar";
import { ReportBug } from "./ReportBug";
import { ViewSwitch } from "./ViewSwitch";

/** `quote`: the quote page's Edit and Duplicate for the phone header (2026-11-29); absent on every other page. */
export async function TopBar({ email, quote = null }: { email: string; quote?: PhoneQuoteActions | null }) {
  const [customer, admin] = await Promise.all([customerView(), isAdminEmail(email)]);
  const files = customer ? [] : [...companySheets(), ...(await companyDocs())];
  // Time on quotes (Albert, 2026-12-01): his link alone, decided here on the server so no one else's page carries it.
  // Called TOQ (same day: "so staff doesnt easily see I have the option when im next to them").
  const extra = !customer && isTimeViewer(email) ? [{ href: "/toq", label: "TOQ" }] : [];
  return (
    <>
    {/* On a phone (2026-11-29) this bar is hidden and PhoneBar takes its place: Back, the page's name, and ⋯. */}
    <PhoneBar email={email} admin={admin} customer={customer} files={files} bugs={bugReportsOn()} quote={quote} extra={extra} />
    <header className="topbar">
      {/* Which build is running (2026-11-03): internal, so not while a customer is looking. */}
      {!customer && <BuildLine />}
      <div className="topbar-in">
        <Link href="/" className="brand">
          <span className="brand-mark">T</span>
          <span className="brand-name">Titan Quotes</span>
        </Link>
        {/* Grouped (2026-10-28): the view, then help, then the account, with a thin line between groups. */}
        <div className="tb-group">
          <ViewSwitch on={customer} />
        </div>
        {/* What's new and Report a bug are internal, so not while a customer is looking. */}
        {!customer && (
          <>
            <span className="tb-sep" aria-hidden />
            <div className="tb-group">
              {/* Follow up (2026-11-07): sent quotes waiting on the customer, due first. */}
              <Link className="tb-btn" href="/follow-up" aria-label="Follow up">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 2v4M16 2v4M3 10h18" />
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <path d="m9 16 2 2 4-4" />
                </svg>
                <span className="lbl">Follow up</span>
                <FollowUpBadge />
              </Link>
              <Link className="tb-btn" href="/changes" aria-label="What's new" title={`Last change ${CHANGES[0]?.date ?? ""}: ${CHANGES[0]?.title ?? ""}`}>
                {/* A newspaper, not the AI sparkle (2026-11-07). */}
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                  <path d="M18 14h-8M15 18h-5M10 6h8v4h-8z" />
                </svg>
                <span className="lbl">What&apos;s new</span>
              </Link>
              {/* Company files (2026-11-07): the newest site sheets, each its own download; since 2026-11-23 also the
                  warranty, insurance and Project Expectations, live from OneDrive. */}
              <CompanyFiles sheets={files} />
              {/* Report a bug (2026-10-28): staff only, and only once the Notion token is set. */}
              {!customer && bugReportsOn() && <ReportBug />}
            </div>
          </>
        )}
        <span className="tb-sep" aria-hidden />
        {/* Settings is for admins, and internal, so not while a customer is looking (2026-11-17). */}
        <AccountMenu email={email} admin={admin && !customer} extra={extra} />
      </div>
    </header>
    </>
  );
}
