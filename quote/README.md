# Titan Quotes (`quote/`)

Quoting app for Titan Flooring. Next.js 16, deployed as its **own Vercel project** from this
repo with Root Directory `quote`. Rules for changing it: `CLAUDE.md` in this folder.

## Status

| Milestone | What | State |
|---|---|---|
| 1 | Sign-in, allowlist, quote list, read-only quote view with Airtable parity check, Analysis tab | done |
| 2 | The editor (`/q/<id>/edit`): options, work-type sections, rate-card picker, contractor switch, overrides with revert, exclusions; draft kept on the device | done |
| 2b | New quote (`/new`): the customer in GHL with their opportunity, then the timeline; creates the quote (Q-1234) and version 1. Two buttons since 2026-10-18: **New quote** (v1 Measured, opens the editor) and **Preliminary quote** (`/new?kind=preliminary`: the job first, the phone-first quick form with a rate and total beside each row and stair profiles, then customer and timeline; v1 Preliminary) | done |
| 3 | Save the editor to Airtable: **Save** overwrites a Draft version; **Save as new version** makes v2, v3… (Preliminary or Measured) and marks a replaced draft Superseded. Writes limited to the four quote tables; nothing deleted | **this build** |
| 4 | Send: PDF → OneDrive → GHL, summary to Notion | after 3 |

## How it is put together

| Path | What |
|---|---|
| `src/proxy.ts` | session refresh; anonymous → `/login`; signed in but not a quoter → `/denied` |
| `src/lib/access.ts` | `QUOTE_ALLOWED_EMAILS` parsing; fails closed |
| `src/lib/auth.ts` | `requireQuoter()`, the second lock every loader calls |
| `src/lib/airtable/client.ts` | the only Airtable caller; writes only to the four quote tables |
| `src/lib/ghl/client.ts` | the only GHL caller; read-only |
| `src/lib/link/` | matching a quote to GHL, names, phone and email rules, lead stage (pure, tested) |
| `src/lib/quotes/start.ts` | find customers, create a quote and its version 1, tell GHL through Make |
| `src/lib/quotes/savePlan.ts` | editor → the smallest set of Airtable writes (pure, tested in `tests/save.test.ts`) |
| `src/lib/quotes/save.ts` | Save and Save as new version: checks, then carries out the plan |
| `src/app/api/booking/route.ts`, `src/lib/quotes/booking.ts` | the booking step Make calls when an appointment is confirmed: find the job (or make its opportunity), find or start its quote, confirm the contact's address as the site, return the name and the opportunity update; then record the folder and CompanyCam links (rules in `src/lib/link/booking.ts`) |
| `src/lib/quotes/refresh.ts` | on every open, brings the quote's customer copy up to date from GHL (rules in `src/lib/link/refresh.ts`) |
| `src/lib/quotes/address.ts`, `src/components/AddressScan.tsx` | Address arrived: when the list or a quote opens, reads the messages of quotes still without an address, puts the one address the customer gave on their blank GHL contact through Make and on the quote as Unconfirmed (reading rules in `src/lib/link/addressReply.ts`, tested in `tests/addressReply.test.ts`) |
| `src/lib/make/client.ts` | the only caller of Make (starting, booking, linking, confirming an address, sending, Address arrived) |
| `src/lib/airtable/fields.ts` | table and field IDs (not secrets), including the read-only Stair Profiles table (2026-10-20) |
| `src/lib/quick/stairs.ts`, `src/lib/editor/stairBuilder.ts` | staircase profiles: the preset line for the preliminary and its customer wording; the editor's builder that expands a profile into Stair Item lines |
| `src/lib/quotes/load.ts` | Airtable records → quotes, options, lines |
| `src/lib/calc.ts` | all quote maths, mirroring the Airtable formulas |
| `src/components/OptionSheet.tsx` | one option: sections, lines, flags, totals, parity banner |
| `src/components/Analysis.tsx` | options side by side and where they differ |
| `src/components/Rooms.tsx`, `src/lib/rooms/log.ts`, `src/lib/quotes/rooms.ts` | the Rooms tab (2026-10-27): a manual, room-by-room measurement log kept on the quote (Quotes → Rooms); no checks, nothing priced from it |
| `src/lib/editor/model.ts` | every editor change as a pure function (tested in `tests/editor.test.ts`) |
| `src/components/editor/` | the editor screen (browser-only), the add-a-line picker |
| `tests/` | maths to the cent (invented numbers), allowlist, structural boundary |

## Environment (Vercel project for this app only)

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | same as the desk |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same as the desk |
| `QUOTE_AIRTABLE_TOKEN` | its own Airtable token: Bert base only; `data.records:read` and `data.records:write` |
| `QUOTE_MAKE_GHL_HOOK` | the "Quote app → GHL" Make webhook address. Set only once that scenario is on |
| `QUOTE_MAKE_GHL_KEY` | the shared key that scenario's filters check. Kept in Make and Vercel only |
| `QUOTE_ALERT_TO` | the WhatsApp number hot follow-up alerts go to (2026-11-09), through the scenario's `alert` route. A test number until Albert switches it. Unset = alerts off |
| `QUOTE_FOLLOWUP_KEY` | the key `/api/followups` and `/api/followups/payments` check (2026-11-09); the workflow's manual Run button sends it, also a GitHub secret. Unset = the run is off |
| `CRON_SECRET` | Vercel's cron sends it as `Authorization: Bearer` to `/api/followups`, `/api/followups/payments` (hourly, 2026-12-01) and `/api/project-week` (nightly). Staff deployment only. Unset = the crons are refused |
| `QUOTE_AUTO_FOLLOWUPS` | Albert's switch for automatic measured follow-ups: exactly `on`, else off. Flip only as a dated vault decision |
| `QUOTE_ADMIN_EMAILS` | who may open `/performance` (2026-11-10), comma-separated; they must also be on `QUOTE_ALLOWED_EMAILS`. Empty = nobody |
| `QUOTE_MAKE_BOOKING_HOOK` | the address of Make 3453735's webhook (the one GHL's Estimate Scheduled workflow calls), for **Create CompanyCam + folder** (2026-11-16). Set it only after that scenario's first request passes `quoteRecordId` and `manual` on to `/api/booking`: without that, the run would be read as a booking and confirm the site. Unset = the button says it's off |
| `QUOTE_BOOKING_KEY` | the key the booking scenario (Make 3453735) sends to `/api/booking` in the `x-quote-key` header. Unset = the booking step is off. Kept in Make and Vercel only |
| `QUOTE_GHL_TOKEN` | its own GHL private integration token, used read-only: `contacts.readonly`, `opportunities.readonly`, `conversations.readonly`, `conversations/message.readonly` (the token may hold write scopes; the app's GHL client is GET-only and the boundary test keeps it so). Without it, New quote can only add new customers and no conversation shows |
| `QUOTE_ALLOWED_EMAILS` | comma-separated Microsoft emails allowed to quote |
| `QUOTE_LOGO_URL` | optional override for the email header logo and link preview image; unset = `public/brand/` served by the customer deployment |
| `QUOTE_CUSTOMER_URL` | the customer deployment's address (below), e.g. `https://titan-desk-quote-view.vercel.app`. Unset = sending is off |
| `QUOTE_COMPANY_NAME` · `_ADDRESS` · `_PHONE` · `_EMAIL` · `_WEBSITE` · `_HST` | the letterhead on every quote sent (name defaults to Titan Flooring; a blank one is left off). Frozen into each quote when it is sent. `_HST` (the HST number) is printed on invoices and receipts only (2026-10-30), never on a quote |
| `QUOTE_NOTION_PAYMENTS_TOKEN` | staff only (2026-10-30): a Notion internal integration with **read content** only, shared with the Master Payments Log alone. Invoices and receipts list the project's payments from it. Unset = the Invoice / Receipt card says it isn't set up |
| `QUOTE_ACCEPT_KEY` | acceptance (2026-10-27): the key the customer deployment sends to `/api/accept` in the `x-quote-key` header. Same value on both deployments. Unset = online acceptance is off |
| `QUOTE_ETRANSFER_EMAIL` | where an e-transfer deposit goes, printed in the acceptance email, text and page (Albert: the company email). Same value on both deployments. Unset = acceptance is off |
| `QUOTE_ACTIVITY_KEY` | open tracking (2026-10-27): the key the customer deployment and the daily summary run send to `/api/activity` in the `x-quote-key` header. Same value on both deployments and in the GitHub secret. Unset = tracking is off. For the summaries' tags, `QUOTE_GHL_TOKEN` also needs `users.readonly`; without it they tag the opportunity's assigned user |
| `QUOTE_ANTHROPIC_KEY` | Site sheet (2026-10-28): a Claude API key (console.anthropic.com) used by `src/lib/anthropic/client.ts` to read photos of the stair site sheet. Staff app only, never the customer deployment. Unset = the Site sheet tab says reading isn't set up |

## The customer deployment (sending quotes)

Customer links (`/c/<token>`) and their PDFs are served by a **second Vercel project built from
this same folder**, because a public page never shares a deployment with a write token (root
CLAUDE.md). It holds these variables and nothing else (the staff address and the keys only for open tracking and acceptance):

| Variable | Value |
|---|---|
| `QUOTE_MODE` | `customer` |
| `QUOTE_AIRTABLE_TOKEN` | a **read-only** Airtable token: Bert base only, `data.records:read` |
| `QUOTE_STAFF_URL` | the staff app's address, e.g. `https://titan-desk-quote.vercel.app`: where opens and PDF downloads are reported (2026-10-27). Unset = tracking is off |
| `QUOTE_ACTIVITY_KEY` | the same key as the staff app's |
| `QUOTE_ACCEPT_KEY` | the same key as the staff app's: the customer's Accept is handed to the staff app's `/api/accept` (2026-10-27). Unset = no Accept button |
| `QUOTE_ETRANSFER_EMAIL` | the same address as the staff app's, for the accepted page's deposit box |

On that deployment every path except `/c/<token>` (and the static `/brand/`) answers 404 and the
Airtable client refuses to write. Opens, downloads and a customer's Accept are handed to the staff app, which
checks and records them.

Acceptance is switched on in Airtable, not here: **Quote Settings → Online Acceptance** (ticked = on, on both
deployments within a minute), with the Project Expectations PDF read from **Terms Versions** (newest row).
Both tables are read only; the customer deployment's read-only token reads them too.

The three-day summaries run from `.github/workflows/quote-activity-summaries.yml` once a day; it needs
the repo secrets `QUOTE_STAFF_URL` and `QUOTE_ACTIVITY_KEY` and does nothing until both are set. On the staff app, `/c/` answers 404. Staff check what the customer will get with
**Preview** on the quote page (`/q/<id>/preview` and `/q/<id>/pdf`, signed in).

Function region `yul1` (Montréal), same as the desk — set in `vercel.json`, not the dashboard.

## Supabase Auth

Add this app's callback to Dashboard → Authentication → URL Configuration → Redirect URLs:
`https://<this app's domain>/auth/callback` (and the preview pattern
`https://*-<team>.vercel.app/auth/callback` if previews should sign in). Leave the Site URL
pointing at the desk.

## If it is down

Quote in the Excel template. A quote sent from this app is frozen on its version in Airtable
(Customer Copy), so the record of what a customer was sent never depends on this app being up.
The link and its PDF need the customer deployment; since 2026-10-27 the PDF is never attached to
the email, and the quote page offers it only when the sender ticked it.
