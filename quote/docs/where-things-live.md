# quote/ — Where things live (full text)

Moved verbatim from `quote/CLAUDE.md` on 2026-11-08. That file loads into every session
that touches `quote/`, and at 180 KB it cost about 45k tokens each time. `quote/CLAUDE.md` keeps the
Hard rules and an index of the bullets below. **Read the bullet you need before changing
the behaviour it describes.** New bullets go here, with a line in the index.

## Where things live

- **Quotes and rates live in Airtable** (Bert base): Quotes → Quote Versions → Quote
  Options → Quote Lines, priced from Rate Card / Stair Items / the catalogue. Airtable is
  the store; the app is a screen on it. Notion only ever gets read-only copies.
- **Words (Albert, 2026-10-14):** a *quote* (Q-1234) is one per GHL opportunity; its
  *versions* are v1 (preliminary), v2 (measured)…; a won quote becomes a Notion *project*
  (PP-412). "Job" and "family" are retired. The tables were renamed in Airtable on that date
  (Quote Families → Quotes, Quotes → Quote Versions); IDs did not change.
- **GHL owns the customer.** Name, phone, email and address are display copies on the quote;
  staff edit them in GHL. The app reads GHL to find a customer and their opportunities and
  never writes to it with a token of its own. GHL changes go through one Make scenario,
  "Quote app → GHL" (4975508): the app builds the exact request bodies in
  `src/lib/link/ghlRequest.ts` (tested) and Make forwards them with its GHL connection. Matching rules
  (opportunity, then contact, then phone, then email; never a name; fill blanks only) live in
  `src/lib/link/` and are tested in `tests/link.test.ts`.
- **The copy follows GHL (2026-10-14).** Each time a quote opens, `src/lib/quotes/refresh.ts`
  reads GHL and updates the copy: name, phone and email from the contact; an *unconfirmed*
  address from the contact; a *confirmed* address from the opportunity's Project Address; and
  no address change once won (Notion owns it). Nothing is blanked. Rules: `src/lib/link/refresh.ts`,
  tested in `tests/refresh.test.ts`. GHL being down never stops a quote opening.
- **Where the site address comes from (Albert, 2026-10-15).** Staff type it on the GHL contact,
  nowhere else, except that a blank contact is filled from the customer's own message (Address
  arrived, 2026-10-27, below): the contact's address is where the next appointment is (the booking
  texts read it too). It reaches the job's opportunity at three moments only: GHL's own workflow fills a
  blank Project Address when an opportunity is created (unconfirmed); booking (`/api/booking`)
  copies the contact's address onto that job as the confirmed site; **Confirm address** on a quote
  that Address arrived (or anything else) left Unconfirmed. A confirmed site never changes because the contact did;
  fixing one is done on the opportunity's Project Address. The app writes a site onto an
  opportunity only when it is confirmed.
- **One shared name:** `First Surname - MMYY - Q-1234`, then ` - PP-412` once won. First name
  first (Albert, 2026-10-14); MMYY is the month the quote was created, in Toronto time, never the
  city, which customers type loosely (2026-10-15). The name never changes once a folder has it. `displayName()` in `src/lib/link/identity.ts` and the Quotes table's Display Name
  formula must match; change both together.
- **Supabase is used for sign-in only** (the desk's project and Microsoft login).
- **`src/lib/calc.ts` is the only place money is computed**, and it mirrors the Airtable
  formulas field for field. Change one, change both, in the same piece of work. Every quote
  page shows a parity check against Airtable's own rollups; a red banner is a bug.
- **The editor keeps drafts on the device** (localStorage, per quote) until they are saved.
  Every change is a pure function in `src/lib/editor/model.ts`; the screen only calls
  them. Test new behaviour there, not through the UI.
- **Autosave and the Send guard (Albert, 2026-11-05: "grey out the send button if there is an outstanding
  unsaved version"; "yes build autosave").** A **Draft** saves itself 4 s after the last change, while online
  (`autosaveVersion()` in `src/lib/quotes/save.ts`: Save's own checks and refusals, then the version read back).
  The editor keeps its own ids on screen and learns the record each new line and option became (`SavePlan`'s
  `client`, `renameIds()` / `invertIds()` / `distinctIds()` in `model.ts`); everything saved, compared or kept on
  the device is in Airtable's ids. A sent version never autosaves (its save starts the next draft). A conflict
  holds autosave until someone acts; any other refusal, until the next edit. Offline, the device copy keeps the
  work and it retries every 30 s or when the connection is back. A save whose answer was lost is recognised as
  landed, not as a conflict (`alreadySaved()` in `savePlan.ts`). The Edit Log gets one line a sitting
  (`autosaveWritesLine()` in `history.ts`: none while the same person keeps autosaving within 15 min). A dropped
  connection on Save is said plainly instead of reaching the error page. While this device holds unsaved changes
  for a version, its Send quote and Send again are greyed out with a note (`unsavedDraftAt()`, `SendQuote.tsx`);
  changes on another device are not seen. Tested in `tests/save.test.ts`, `tests/history.test.ts` and
  `tests/editor.test.ts`.
- **One way to save: every panel autosaves like the editor (Albert, 2026-12-11; vault
  `05_decisions/2026-12-11-quote-panels-autosave-like-editor`: "Can we also put an autosave on the payout cards. Should it
  not simply follow the quotes save feature without its own separate one?… same for all the other separate save").**
  The panels that keep their own field on the quote (Payouts and each card's Note for the crew, Rooms (drawer and tab),
  Special Instructions, the Stair and Flooring site sheets, the quote description) have no Save button any more: each
  saves itself through `useAutosave()` (`src/components/useAutosave.tsx`) exactly as a Draft does: 4 s after the last
  change, while online, 30 s later when offline and at once when the connection is back, at once when the panel closes
  or the tab is hidden, and the browser asks before leaving with something waiting. A refusal stops it: a conflict
  (`conflict: true` on the compare-and-swap refusal of each save function) until a reload, any other until the next edit,
  so nothing is saved over. `<AutosaveStatus>` shows the editor's line ("Saving…", "Saved 3:04 pm", "Unsaved
  changes", "Offline…", "Not saved: see below"). They are a separate save from the version's because they live on
  the quote, not the version, and stay editable once a version is sent. Buttons that do more than save stay buttons:
  Mark final (Notion), Mark reviewed (signs the instructions), the sheets' **Mark checked** (was Save check; an autosave
  keeps the sheet's checked mark as it was, as Build does), Build, Copy rooms, Confirm address. The description opens
  as before; Done saves now and closes, Escape closes. Building Type already saved on pick. The two Rooms copies, and
  Copy rooms, tell each other when they save (`announceRooms()`), and a copy with nothing waiting takes the new rooms.
  Payout cards only linked to Titan Team as they open wait for an edit or Mark final. Tested in `tests/autosave.test.ts`.
- **Saving (milestone 3, 2026-10-14).** What to write is decided in `src/lib/quotes/savePlan.ts`
  (pure, tested in `tests/save.test.ts`); `src/lib/quotes/save.ts` carries it out. Only a Draft
  version is overwritten, and only if Airtable still matches what the editor opened (a
  fingerprint check), so newer work is never overwritten. Sent and later versions change only
  by **Save as new version**. Only records already on the version are updated; anything else
  the browser sends is created new. Removed lines and options are detached, never deleted.
  Select values off Airtable's own lists are saved blank, because typecast would invent them.
- **Linking (2026-10-15).** A quote that says Needs linking shows **Link to Opportunity** on its
  page: the customer's open project opportunities, and ones lost or abandoned in the last 90 days
  (never won, never STORE; one opportunity, one quote). Linking sends the quote number, the
  confirmed site and the CompanyCam link to the opportunity through Make (never over a CompanyCam
  link it already has), sets a lost or abandoned one back to open, and only then marks the quote
  Linked. Rules: `src/lib/link/linkJob.ts`, tested in `tests/linkJob.test.ts`.
  **+ New opportunity (Albert, 2026-11-03: "create the opportunity on the screen… same thing as in the
  preliminary")** is the card's last choice, for a quote that is a different job from every one listed
  (another unit at the same building). **Staff pick its pipeline and stage** (same day: "an option to pick
  where and what pipeline and what stage… it should not be [Won], because the only way for that to happen is
  if someone accepts a quote"): the project pipelines only, never STORE, every stage but Won (`placements()`
  in `src/lib/link/linkJob.ts`), starting on Lead Qualification at the quote's timing stage when it has one
  (`defaultPlacement()`), and checked again on the server against GHL's own list (`checkPlacement()`). A sent
  quote the customer said yes to outside the app is linked and then accepted for them (Acceptance), which is
  what moves it to Won. `createJobForQuote()` in `src/lib/quotes/link.ts` makes it (`buildNewJob()` in
  `src/lib/link/ghlRequest.ts`): the shared name, the quote number, the site only if confirmed, the quote's
  CompanyCam link; the contact is left alone. Make's `new-opportunity` route, as booking uses, so nothing
  changed in Make; the quote is marked Linked only once Make returns the new id. Tested in
  `tests/linkJob.test.ts` and `tests/ghlRequest.test.ts`.
- **Confirm address (Albert, 2026-10-15).** Linking never confirms an address; booking does, and so
  does **Confirm address** on the quote page, for a site checked with the customer some other way.
  It confirms only the address the person saw (refused if it changed since the page opened), never
  a won job's, and on a linked quote writes it to the opportunity through Make before marking it
  Confirmed. Rule: `confirmAddressCheck()` in `src/lib/link/linkJob.ts`.
- **Fix address (Albert, 2026-10-21).** A wrong address is fixed where it lives, never typed in the
  app: an unconfirmed one on the GHL contact; a confirmed site on the opportunity's Project Address
  (a booking with the wrong contact address confirms the wrong site, and the contact alone no longer
  changes it); a won job's on the Notion project. **Fix address** beside the address chip on the quote
  page, and in the editor's customer strip, opens the right one, and the quote follows it the next
  time it opens. Rule: `fixAddressLink()` in `src/lib/link/linkJob.ts`, tested in `tests/linkJob.test.ts`.
- **A won job's address follows Notion (Albert, 2026-11-29: "do both"; vault
  `05_decisions/2026-11-29-quote-won-address-from-notion`).** A quote won outside the app kept the contact's old
  address marked Unconfirmed: Confirm address is hidden on a won job and the refresh above leaves a won job's address
  alone, so fixing it on the Notion project, as Fix address says, never reached the quote. Now, when a won quote opens
  (a PP number and a Notion page), `refreshFromGhl()` also reads the Titan Projects page's **Street Address** and **City**
  (`projectSite()` in `src/lib/notion/projectStatus.ts`, the one page read it already had) and `wonSiteRefresh()` in
  `src/lib/link/refresh.ts` copies them onto the quote and marks it **Confirmed**. A blank Street Address changes
  nothing; Notion being slow or down only skips this. The GHL contact is not changed. Tested in `tests/refresh.test.ts`.
- **The GHL contact follows a won job's Notion address (Albert, 2026-11-29: "build the contact address sync too"; vault
  `05_decisions/2026-11-29-quote-won-address-to-ghl-contact`).** Amends the bullet above, which left the contact alone:
  the contact's address is where the next appointment is and what the booking texts read. When a won quote opens and
  the Notion street isn't the contact's (`sameStreet()`: case, punctuation and Crt/Court don't matter, a unit does) or
  the city differs (`wonContactFix()` in `src/lib/link/refresh.ts`), `refreshFromGhl()` schedules `syncWonContact()`
  (`src/lib/quotes/wonContact.ts`) with Next's `after()`, so the quote never waits on it. It reads the contact again,
  sends the street and city through Make's link route (`buildWonContactAddress()` in `src/lib/link/ghlRequest.ts`:
  street and city replaced, the opportunity gets its quote number only, never a Project Address), then adds a dated
  Notes line with the old address. The postal code is never sent (Notion has none); when the contact has one the note
  says it was kept, to check. Once they agree, opening the quote sends nothing. Needs the quote linked (the link route
  needs the opportunity). Tested in `tests/refresh.test.ts`, `tests/ghlRequest.test.ts` and `tests/boundary.test.ts`.
- **A repeat customer's address (Albert, 2026-12-17: "If the address you have for quotes for the same customer already
  has a quote that is that address, it will most likely be for a different one"; he chose "Flag it and ask"; vault
  `05_decisions/2026-12-17-quote-repeat-customer-address`).** The GHL contact holds one address, the next appointment's,
  so a returning customer's contact still holds the last job's site. New quote's customer search reads the contact's
  quotes (`quotesOfContacts()` in `src/lib/quotes/start.ts`) and, when the contact's address is already one of their
  quotes' site (`sameSiteQuotes()`, by `sameStreet()`), says which and asks: **A new site** (the default: street and city
  typed, sent as `site: "new"`; the quote takes it, and after the start it goes on the GHL contact through Make's link
  route, `buildContactStreet()`, with a Notes line; the opportunity's Project Address only when ticked as checked with
  the customer, as before), **The same site** (another unit or area: the contact's address, as before; say which in
  the description) or **Not known yet** (no address, never confirmed, a Notes line). Two rules follow, in
  `src/lib/link/repeatSite.ts` (tested in `tests/repeatSite.test.ts`): a contact address that is another of the
  customer's quotes' site is never copied onto a quote that doesn't have it (`takenByAnother()`, passed to
  `customerRefresh()` by the quote page and by Address arrived's sync), and only the customer's newest quote follows the contact at all
  (`hasNewer()`, together `holdStill()`), so an older unconfirmed quote stays put however the contact changes and a Not
  known yet quote waits for the new address; and a won job's Notion address is not pushed back
  onto the contact while a newer quote holds the contact's address (`newerHolds()`). Booking is unchanged: it confirms
  the contact's address, so put the new site on the contact before a visit is booked.
- **Address arrived (Albert, 2026-10-27: "filled auto").** A quote booked before anyone had the
  address says No address yet; the booking workflow then texts "Just to make sure we have the right
  address, could you send it to me here if you haven't already?" (`ADDRESS_ASK`), a person asks in
  their own words, or the customer just texts it. When the quote list or a quote page opens, after it
  has drawn, `src/components/AddressScan.tsx` asks `scanAddresses()` (`src/lib/quotes/address.ts`) to
  read the messages of quotes still without an address (not won, with a GHL contact; the list takes
  the newest ten started in the last 60 days, at most once a minute). A contact that already has an
  address is copied onto the quote, as opening it would. Otherwise, when exactly one address can be
  read (`findAddress()` in `src/lib/link/addressReply.ts`, tested in `tests/addressReply.test.ts`), it goes on the blank
  GHL contact through Make's link route (`buildContactAddress()`: the street as staff type it,
  "55 Elm Cres #4", and a city or postal code only where the contact has none) and on the quote as
  **Unconfirmed**, with a dated note saying which message it came from. A banner says what was filled;
  staff check it and press **Confirm address**, which is what puts it on the opportunity. Reading rules:
  messages from 30 days before the quote started; a text or chat any time, an email only after we
  asked and only its top lines (a reply once carried our newsletter footer and old showroom address);
  an address we sent them first is ours, never the site (plus `QUOTE_COMPANY_ADDRESS`); the reply to
  our latest ask wins; two different addresses, a street with no number, or a customer with two quotes
  waiting is held for a person and nothing is written; a unit, city or postal code is kept only when
  typed. Both the contact and the quote are read again right before the write, so only a blank is
  ever filled. An unlinked quote waits until it is linked (the link route needs the opportunity). The
  Excel INQ/QE sheets made at booking are left as they are (Albert, 2026-10-27).
- **Two ways to start a quote (Albert, 2026-10-18).** The front page has **+ New quote** (`/new`:
  customer with the site address folded in, then timeline; v1 is *Measured* and opens empty in the
  editor) and **+ From Quick Form** (named + Preliminary quote until 2026-11-07; `/new?kind=preliminary`: the job first, then customer, then
  timeline, with the step numbers counted; v1 is *Preliminary* with one priced option per Job tab
  (2026-10-31, below), opened for review). The request says `kind: "measured"` for the first; anything else is a preliminary
  (`parseNewQuote()` in `src/lib/link/newQuote.ts`).
  **The basis is picked on both screens (Albert, 2026-11-07: "there should always be an option to pick if the quote
  being sent out will be a preliminary; or measured. Allowing us to still send out multiple preliminaires. The default
  should be a preliminary if it is a completely new quote. But default to measured if it is a quote after the
  preliminary").** New quote's **This quote goes out as** card (Preliminary | Measured, Preliminary to start) sends
  `basis`, which wins over `kind`; `kind` now only picks the screen (the quick form, or an empty editor). A quick-form
  quote made Measured gets its options as usual plus each flooring option's Delivery line (`withDelivery()` in
  `start.ts`, the `feeFor()` rule). After a sent version, the editor's existing **The next draft is** pick starts on
  Measured and can still be Preliminary, so several preliminaries can go out in a row.
  **A Draft switches in place too (Albert, 2026-11-07: "yes build it", after asking for "a spot where I can select if
  this quote is going to go out as a preliminary or a measured" on the edit screen).** Under the customer's name an
  unsent ordinary Draft shows **Goes out as** Preliminary | Measured; a tap writes the version's Basis and an Edit Log
  line straight away (`setDraftBasis()` in `save.ts`, refused by `basisRefusal()` in `savePlan.ts` on anything but a
  Draft that isn't a change). Going Measured gives each flooring option its Delivery line as an ordinary editor change
  (`withFees()`), which autosave keeps and staff can remove; going Preliminary takes nothing off and says so. Basis is
  not in the save fingerprint, so the switch never makes an open editor conflict.
  **Measured only after two measured quotes (Albert, 2026-11-07: "if 2 or more measured quotes have went out in the past;
  there shouldn't be the option to switch to preliminary anymore").** Once `MEASURED_LOCK` (2) ordinary versions with
  Basis Measured have gone out (Sent At set, no longer a Draft; changes not counted, `measuredOut()` in `savePlan.ts`), the
  editor offers Measured only, on Goes out as and on The next draft is, and the server refuses Preliminary on both
  (`prelimRefusal()`, `measuredOutFor()` in `load.ts`). One measured quote out still allows a preliminary. Tested in `tests/save.test.ts`.
- **Copy options from a past quote (Albert, 2026-11-16: "REUSE a quote from the past, for another quote… while
  'creating another quote' or when I'm 'in a quote edit'").** The editor's **+ From old quotes** (beside + Add option and
  + From quick form, staff only, never in Customer view) searches past quotes with All quotes' own `matchesSearch()` (the quote
  being edited left out, versions without options left out, 12 at most), opens one version's options with their
  list price before discounts and HST, and copies the ticked ones in as new options: an unsaved editor change, saved
  like any other (`copyPastOptions()` in `src/lib/editor/past.ts`; reads in `src/lib/quotes/past.ts`, which writes
  nothing). Kept: name (made distinct, "Name (2)"), description, lines, service level, crew, scope, Part, Private
  label, the option's own HST. Left behind: Recommended, Not offered, a square-feet OK, every Discounts-section line
  (typed discounts, the accepted price discount, the contractor 10%, which `settleContractor()` works out again) and
  the accepted price adjustment. Card lines are re-priced from today's Rate Card / Stair Items at the option's level
  (`refreshLine()`); a typed price or cost stays as typed; a line whose row or material is gone keeps its old figure
  and the note after the copy counts it. A measured version's copied flooring option gets Delivery when it has none
  (`withFees()`). Not offered options start unticked. **New quote's Start from a past quote** (both screens) only
  picks a version: `startQuoteAction()` starts the quote as usual and opens `/q/<id>/edit?copy=<version>`, where the
  panel opens on that version with its options ticked; nothing is copied until Copy is pressed. **Duplicate quote**
  (same day: "In the quote main screen. You can 'duplicate a quote' but have to fill in for new customer details") on
  the quote page beside Edit quote (staff only, any status, a version with options) opens `/new?from=<version>`: the
  full New quote screen titled Duplicate quote, basis starting as that version's (`duplicateOf()` in
  `src/lib/quotes/past.ts`), any customer and any opportunity picked as usual. Create opens
  `/q/<id>/edit?copy=<version>&all=1`, and the editor copies every offered option as it opens (`autoCopy`), by the
  same rules; Not offered options are not duplicated. The copied quote's customer, site, opportunity, description,
  discounts and payment schedule are never carried over. Tested in `tests/past.test.ts`.
  **An exact copy (Albert, same day: "Can we copy over the quotes exactly, including the discounts per option"),
  replacing the copy rules above.** Every line comes over at the price it had (no re-pricing), with every
  Discounts-section line, the accepted price discount and its adjustment, the contractor 10%, Recommended (unless an
  option of the same Part here is already recommended), Not offered and the square-feet OK; no Delivery is added.
  Every option starts ticked, Not offered ones too, and Duplicate quote copies them all. An old version-wide discount
  rate is handed to each option as its own accepted price first (`detachVersionDiscount()`, in `pastOptions()` for
  the source and in `copyPastOptions()` for the quote copied into), so the copy's totals match. The panel shows each
  option's price after its discounts, before HST; the note after a copy counts card lines whose price today differs
  (`cardPriceNow()`), kept as copied.
- **Create CompanyCam + folder (Albert, 2026-11-16: "a button there to officially 'create' the Ccam folder and run the
  whole 'booked' process to give the folder and Ccam process? But the address doesn't have to be set as confirmed").**
  On the quote page, staff only, while the quote has a GHL contact and neither a folder nor a CompanyCam link. It asks
  first, then `requestJobFiles()` in `src/lib/quotes/jobFiles.ts` posts GHL's own webhook fields for this quote to Make
  3453735 (`bookedRunPayload()` in `src/lib/link/booking.ts`: the contact, the opportunity, the site as it stands,
  confirmed or not), plus `quote_record_id` and `manual`, an HMAC of the quote and contact keyed with
  `QUOTE_BOOKING_KEY` (`jobToken()`). The scenario's first request passes both to `/api/booking`, where `fromApp()`
  answers for exactly that quote: no match against other quotes, no site confirmed, no opportunity made, and no
  opportunity body, so Make skips its opportunity update. The rest of the run is a booking's: the CompanyCam project at
  the quote's site, the OneDrive folder with Project Expectations, the INQ/QE sheets, and the links on the quote, the
  contact and the opportunity. It needs a site address (CompanyCam is made at it) and refuses a second ask within 15
  minutes (`lastAsk()` reads the Notes line each ask leaves), because a second run before the links land would make a
  second folder. **Make change:** module 200's body gains `"quoteRecordId"` and `"manual"` from
  `52.customData.quote_record_id` / `.manual`; GHL never sends them, so a real booking is unchanged. Set
  `QUOTE_MAKE_BOOKING_HOOK` only after that change. Tested in `tests/jobFiles.test.ts` and `tests/boundary.test.ts`.
  **The job folder on the opportunity (Albert, 2026-11-18: "add folder field").** GHL's opportunity field **Job Folder**
  (`OPP_FIELDS.jobFolder`, made by Albert) holds the OneDrive folder's link. Make 3453735's opportunity steps (206 and
  207) write it with the CompanyCam URL, on every run, booked or from the button; their filter is now "the job has an
  opportunity and either link was made". Linking a quote (`buildLinkJob()`) and making its opportunity (`buildNewJob()`)
  carry the quote's folder link too, and a job that already has its own folder keeps it, as with CompanyCam. The
  button's run also sends `first_name` / `last_name`, which the INQ and QE sheets' name cells read.
- **Where they found us (Albert, 2026-10-27).** A preliminary's customer step asks **Where did they
  find us?** from a fixed list (`ORIGINS` in `src/lib/link/origin.ts`). The pick is the most
  trusted answer: it goes into the GHL contact's **Quote Origin** custom field (`CONTACT_ORIGIN_FIELD`),
  the contact's **Source** and the opportunity's **Source**, replacing what is there, unless that field
  already holds one of the exact options, which is kept (`replaceable()`). The contact and the linked
  opportunity are read fresh from GHL first; a contact whose Quote Origin is already an option shows it
  instead of asking. It rides the same Make request
  that creates the contact or opportunity (`buildGhlRequest()` in `src/lib/link/ghlRequest.ts`), so no
  GHL workflow and no Make change. Optional; a measured quote does not ask. Tested in
  `tests/ghlRequest.test.ts` and `tests/link.test.ts`.
- **The preliminary's option is named for what it installs (Albert, 2026-10-31).** It was called
  "Preliminary", which stayed on the tab, and on the customer's option heading, after the quote was
  measured. `optionName()` in `src/lib/quick/plan.ts` names it from the Install rows that made it onto
  the quote ("Install Hardwood (Nail Down)", "Install Tiles + Laminate / Vinyl / Eng Click"); a refinish
  keeps its own words; no install row falls back to the materials, then "Stairs", then "Flooring".
  The name never says Preliminary or Measured: that is the version's Basis. Quotes made before keep
  their name (rename the tab in the editor). Tested in `tests/quick.test.ts`.
- **Several options from the quick form (Albert, 2026-10-31).** "Create preliminary quotes for
  multiple options": the Job card has a tab per option (at most `MAX_QUICK_OPTIONS`, six), with
  **+ Another option**, **Duplicate** (a full copy to change a few fields) and **Remove**. Building and
  the project description are the quote's, the same on every tab. The request sends `works[]`
  (`parseWorks()`, empty tabs dropped; a single `work` still reads); v1 gets one option per tab, the
  first recommended, names kept apart by `distinctNames()` (the material, then the number). In the
  editor, **+ From quick form** beside **+ Add option** opens the same form in a panel (choices fetched
  on demand, `quickFormAction()`); **Add this option** prices it on the server (`quickOption()` in
  `src/lib/quotes/quickOption.ts`, which writes nothing) and adds it to the editor's unsaved changes
  (`addBuiltOption()`), saved like any other edit. Tested in `tests/quick.test.ts` and `tests/editor.test.ts`.
- **Quick form = the preliminary (Albert, 2026-10-15; phone layout 2026-10-18).** "Job", step 1
  of a preliminary, replaces the GHL "Preliminary Mobile Quote" form and its workflow: pick flooring
  work from short lists, type square footage, add staircases, see a live estimate. Laid out for a
  phone: Flooring, then Stairs, then anything else; each work group folds to a one-line summary;
  short lists are chips; "Same as install" copies the square footage onto Remove and Material rows;
  Baseboards rows in linear feet are **a third of the install square feet, rounded to the nearest
  foot** (Albert, 2026-10-22); Baseboards allows up to three rows (same day: baseboard in one area,
  shoe only in another). **A basis per row (Albert, 2026-11-04: "always calculate for the total sqft
  in the INSTALL tab as default and always be live… a manual override when the value is changed (with
  an option to reset to 1/3 of ___ sf). If there are multiple baseboards and shoemould rows… the option
  to select (1/3 of ___ sf) depending on how many different install options there are"):** each
  Baseboards row follows a basis live, the total of every Install row's square feet or one Install
  row's, kept on the form row only (the server still gets a number). The first row starts on the
  total; a row added after it starts on nothing, so nothing double-counts. Typing an amount is a
  manual override and stops it following. Chips under the row set the basis again: "⅓ of 820 sf",
  and with two or more Install rows "(all install)" on that one plus one per row, "⅓ of 500 sf
  (Hardwood)", the one followed shown picked. A basis naming an Install row that is gone, or the only
  one left, reads as the total; Duplicate points the copy at its own rows (`followBases()` /
  `basisChoices()` / `resolveBasis()` / `remapBases()` in `plan.ts`, replacing `baseboardFollow()`).
  **Material rows follow the install too (Albert, 2026-11-05: "Material selection should ALSO have the same option
  to select to match each selection on install if desired"):** the same basis, chips worded without the third
  ("2,600 sf (all install)", "500 sf (Herringbone (Vinyl))"), the first Material row on the total, typing an amount
  stops it following (`BASIS_GROUPS`, `basisAmount()`); "Same as install" stays on Remove rows only. **Material
  waste (same day: "auto apply a 10% increase in the sf. Herringbones and Tiles should be + 15%. And when translating
  into the quote edit, there is a field for it"):** the row's square feet stay the floor's, and the Materials line
  goes in with Waste 10%, or 15% when its choice or its product says herringbone or tile (`materialWaste()`), decided
  on the server, never sent by the browser; the row's rate says "+ 10% waste" and its total counts it, as the quote
  will (Qty × (1 + Waste), no change to `calc.ts`). Staff change it in the editor's waste % box. It applies to the
  Flooring Site Sheet's built options too, which are quick-form works; the form's
  **Additional cost** becomes a Private line (2026-10-22), so the customer sees it as the one
  rolled-up "Additional work" row and never as an itemised line;
  every row shows its rate and its total beside the selection, priced the same way the quote will
  be (`choiceRate()` / `rowTotal()` in `plan.ts`); the estimate and Create stay on screen
  (`src/components/QuickWork.tsx`). The flooring choices are
  rows in the Airtable table **Quick Quote Choices** (`QUICK_TABLE`), each pointing at Rate Card
  rows or, for materials, a standard catalogue **SKU** (text, not a link, so the catalogue's
  schema and its drift check are untouched); staff can pick a different SKU. A material choice is
  priced from its product; a Rate Card row linked beside it is a fallback for when it has no
  product, never a requirement (2026-10-22: the eight Material choices had vanished because each
  also linked an inactive Material row). Prices are never
  stored on a choice and never taken from the browser: the server re-prices from Airtable at
  create time. **One exception (Albert, 2026-11-06: "the preliminary screen should offer the ability to change the
  material price"):** a material's price typed on its material card goes on its line as the line's typed unit price,
  as if typed in the editor (the cost stays the card's, so the margin shows it); only on a Material row, under $10,000
  a unit (`parseWork()`), and blank is the card's. A choice whose linked row is inactive or unpriced is left off the form. Rules:
  `src/lib/quick/plan.ts`, tested in `tests/quick.test.ts`. A flat card row (a bin) goes in at its choice's
  Times, 1 unless set ("Large Disposal (Bin x 2)" is 2), and since 2026-11-04 a flat row picked in the editor
  starts at 1 too (`lineFromEntry()`; Albert: "it should already go as 1 as the quantity").
- **The waterfall: a choice, then its options (Albert, 2026-11-06: "the selection of the common items have the OPTIONS
  come up when chosen… Install T&G -> Full Gluedown -> Type of glue").** Quick Quote Choices → **Path** (text, parts split
  on " > ", `splitPath()`): choices in one group sharing a Path's first part are one entry on the form (`topChoices()`),
  and each later part is a row of chips under it (`waterfall()`); picking any chip moves the row to the first choice by
  Sort under it, so a row is always one real, priced choice. Blank Path = the choice is its own entry, as before. After
  the last part, a choice whose Rate Card row names a Material Group asks for it (**Type of glue** for a glue group,
  `materialQuestion()`), starting on the row's Default Material; the browser sends `materialId` and the server prices
  the line as the editor does: the row's labour + the glue, one line "work · glue", `materialId` on the line
  (`pickMaterial()`; a glue outside the part's group is ignored). Before this, a glue-down preliminary priced the labour
  only. The browser never gets a glue's cost. First family: **Solid Hardwood T&G** and **Engineered T&G** (same rates,
  Albert: "we can be more explicit"), each Nail down / Nail + glue assist / Full gluedown / Nail + full gluedown (renamed
  from "Full gluedown + nail" the same day, Albert); the
  three hardwood rows were renamed that day and four Engineered rows and Solid Nail + full gluedown were added. The
  Flooring Site Sheet's engineered ¾" now builds on the Engineered T&G choices. Another family is a Path typed in
  Airtable, no code. **Drawn as secondary categories** (same day: "make the waterfall look like secondary categories"):
  the first pick keeps the big chips; each follow-up row is small text options with no outline (then "even less"),
  indented one step per level on a thin grey rule (`.qw-fall`, `.qw-fall-1`…`-3` in `globals.css`), the picked one
  tinted. **Each glue says what it adds or takes off** against the one picked (same day: "show the increase or
  decrease… from the selected option"; `materialDeltas()`), the picked one saying nothing. **Provided by Client**
  (same day: "an option where there is NO glue… AKA provided by client"; then "Can't we simply have a 'Provided by
  Client' an option") is an ordinary Install Materials row at $0 cost and price in each glue group (Full Spread,
  Assist, Vinyl, Cork), listed last (`materialFor()` in `model.ts`), so the line is the labour alone, named
  "work · Provided by Client", and every re-price keeps it like any other glue. **The editor's Add search has the
  waterfall too** (same day: "the same type of 'waterfall selection' for the Nail -> Glue selections. Never a
  'default'"): in Install, each family leads the list; picking it opens its methods and then its glue with nothing
  picked, and Add waits for both (`familyLines()` in `src/lib/editor/waterfall.ts`). The lines are the editor's own
  (`lineFromEntry()`, which now takes the glue), at the option's crew when it has the rate, else the choice's own row,
  at the option's service level, each at quantity 1. A family's own Rate Card rows are left off that section's search,
  and Search the whole rate card lists them. The quick form still starts on the row's default glue. **One Rate Card
  row per method** (same day, Albert: "do the one-row glue assist"): Nail + glue assist was T&G + GLUE ASSIST, two
  lines with two quantities that could drift apart; it is now SOLID / ENGINEERED HARDWOOD - T&G (Nail + Glue
  Assist), ROY, $2.80 / $1.90 labour (the two rows added up), Default Material the standard assist glue, linked from
  both Nail + Glue Assist choices. Quotes made before keep their two lines; the plain GLUE ASSIST row stays for odd
  cases and is back on the editor's search.
  **Never a default, everywhere (Albert, same day: "yes" to the quick form picking no glue either).** A Rate Card line
  whose row has a Material Group and no Install Material has **no glue picked**: `rateSnap()` prices the labour alone
  (it used to fall back to the row's Default Material, which is now only the "(standard)" label), `materialChoices()`
  says `missing`, the editor's list reads "Pick the glue…" with a red flag, and `pickMaterial()` on the quick form
  does the same. Create and Add this option wait for every glue (`needsGlue` from `buildPreliminary()`, `glueWait()`);
  the Flooring Site Sheet, which never knows the glue, builds the line without one and New quote notes it. **A send
  is refused** while any line goes without its glue: Quote Lines → **Rate Material Group** (a lookup of the Rate Card
  row's group, `materialGroup` on the line) set and no Install Material (`optionProblem()` in `send/plan.ts`). Checked
  in Airtable that day: no line saved before had a glue row and no glue, so nothing already made changed.
  **The method on a line** (same day: "yes build the method dropdown, keep glue if it fits"): a line on a family's
  one-row method shows **Method** (`methodChoices()` in `waterfall.ts`); `switchMethod()` moves it to the other row in
  place (quantity, area, note, in-total and crew stay, the labour follows at the option's level), keeps the glue when
  the new row's group has it, else none is picked, and clears a typed unit price and cost (they were for the other
  work). **Method + Glue = Unit** (same day: "'Material + Method' = Total very clearly"): under a glue line's unit cost
  and price the editor lays out the labour, the glue box (`setMaterialFigures()` as before) and the line's own figure
  as a sum (`MatSum` in `Editor.tsx`, `.matsum`), so the three always agree. Customer view shows the unit price only.
  **Then each part typed, the unit worked out** (same day: "have the method and glue be 'adjustable' and the total is
  calculated"): Method and Glue are the two boxes (blank = the card's, shown as the placeholder) and the unit is never
  typed on a glue line. Quote Lines → **Material Unit Price / Cost** (made that day) keep the glue as typed, and Unit
  Price / Cost Override keep method + glue, so `calc.ts` and Airtable's formulas read exactly as before
  (`materialSplit()` returns `methodPrice` / `price` / `unitPrice`, `setMaterialFigures()` takes `methodPrice` /
  `methodCost` too; both parts on the card = no override). A line typed before the split has no glue figure: its method
  reads as the card's and the glue as the rest, as it did. Swapping the glue keeps a typed method and brings the new
  glue in at its card figure; Back to the card, a method switch and a whole-line revert clear both. Payout cards pay
  the Rate Card row's Labor Cost (`labourRate()`, since 2026-11-22), or the typed method cost when there is one (2026-12-11).
  **Line words from Customer Wording** (same day: "draft the wordings, use everywhere"): Rate Card → **Customer
  Wording** names the work and Install Materials → **Customer Wording** the glue (both made that day; blank = the row's
  own "Labor Type | Specification" or Name). A line reads `entryWords()` + `materialPart()`, e.g. "Solid Hardwood T&G
  install · Nail + glue assist · Glue: Silane, Bona R850T or equivalent" (`rateWording()` in `model.ts`, the quick
  form's `buildPreliminary()` the same), on staff screens and the customer copy alike; the glue choices show the glue's
  wording; a rate line's tooltip and the picker's keep the row's own name, and search matches both. A line's words
  change only when it is made or its glue changes, so lines already on a quote keep theirs. First wordings drafted that
  day for the T&G, glue-down, herringbone, vinyl and cork rows and every glue. **Every T&G method is its own row per
  wood** (same day, Albert: "DO it"): SOLID / ENGINEERED HARDWOOD - T&G (Full Gluedown) at $2.30 / $1.60 and (Nail +
  Full Gluedown) at $2.99 / $2.30, ROY, labour only, worded with the wood, linked from their four choices. The shared
  GLUE - Hardwood Full Gluedown row was deleted the same day (Albert: "get rid of the GLUE shared row"; no line used
  it); its (WITH Nail) twin stays while two lines made that day still link it. **Herringbone** is the second family
  (same day, "DO the herringbone now"): Herringbone (Click) / (Staple + Glue Assist) / (Full Gluedown), paths
  "Herringbone > …", on their existing Rate Card rows, worded "Herringbone install · Click" and "Herringbone 3/4" install
  · …"; the Flooring Site Sheet's herringbone installs carry the new names (found by record id, as ever). Tested in
  `tests/quick.test.ts`, `tests/waterfall.test.ts` and `tests/floorsheet.test.ts`.
- **Material tied to the install (Albert, 2026-11-06: "for every install option; I can PICK whether there will be
  materials needed or not… the sqft mirrors off the attached install sqft + the % waste. updating the sqft on the
  install will auto update on the material attached").** The quick form has no Material section any more
  (`formGroups()`): each Install row carries `mat` (`TiedMaterial`), shown as **Material: Needed | Not needed** and a
  green material card (`TiedMaterialCard` in `QuickWork.tsx`, `.qw-matcard`; same day: "a little more of a different
  tone"). The card starts on the install choice's **Suggested Material** (Quick Quote Choices → Suggested Material, a
  link to a Material choice; same day: "Suggest but lets choose the options now ourselves"; blank = Not needed, as on
  the two refinishes), has the material chips and the product pick, no square-foot box, and shows "820 sf + 10% waste
  = 902 sf" with its rate and total; once a material is picked it folds to one line with Change ("go with a").
  Changing the install type follows the new install's suggestion (same day: "always follow the new install's
  suggestion"); a method change keeps it. `workInput(w, choices)` sends the material as a Material row right after
  its install at the install's square feet, so the server, the waste (`materialWaste()`) and the Flooring Site Sheet
  are unchanged; Create and Add this option wait for a Needed material not yet picked (`materialWaits()`,
  `glueWait()`). The editor's + From quick form is the same component (same day: "the editors and prelim form ALWAYS
  mirror each other. with every change"). Tested in `tests/tiedMaterial.test.ts`.
  **Flooring and stairs are two options** (same day: "Yes" to the split, after Q-1061 went out as one "Install … +
  Stairs" option): `splitScopes()` builds a tab with both into a flooring option (with the tab's additional cost) and a
  Stairs option scoped Stairs, each recommended within its scope; the editor's + From quick form adds both
  (`quickOption()` returns `options[]`, `addBuiltOption()` takes the scope). **Click installs split (same day: "The new
  installs replace the Vinyl or Laminate or Eng click one item"):** Vinyl / Laminate Click (Rate Card VINYL / LAMINATE
  - Click, suggests 7mm Standard Vinyl, the old Laminate or Vinyl Click renamed) and Engineered Click (ENGINEERED -
  Click, suggests Engineered (Click)), ROY $1.90 / $1.20 each; the Flooring Site Sheet's engineered click builds on the
  second. **8mm and 9mm Standard Vinyl** materials (same day; "Make the standard SKU as if it was the same as the 7mm
  method"): catalogue standard-allowance products STD-LVP-8MM ($1.89 / $2.50) and STD-LVP-9MM ($2.29 / $2.99), each
  with a Material Rate Card row behind it as the 7mm has.
- **Moulding is its own section (Albert, 2026-11-06: "Can we have Moulding be its own category; right under Install for
  the Flooring? So those options now are split from the Install section").** `SECTIONS` in `calc.ts` puts Moulding
  right after Install, so the editor, quote page, customer copy, PDF and Analysis all show it there. Moulding work is
  read from the Rate Card row's specification (`isMouldingWork()` in `model.ts`: baseboard, shoe mould, casing, quarter
  round, T-moulding / reducer, and their paint); `searchCatalogue()` offers it under Moulding and leaves it off Install.
  The quick form's Baseboards group reads Moulding and its lines go to that section (`GROUP_SECTION`). Line Type stays
  Install; Quote Lines → Section gets Moulding by typecast on the first save that uses it. Payout cards tick it like
  Install. Lines saved under Install before stay there. **The Rate Card's own Moulding Labor Type (2026-11-07):** its 22 moulding rows,
  nosings included, were moved to Labor Type Moulding in Airtable, which the search didn't know, so + Add to Moulding
  came up empty. Moulding now lists Moulding rows plus Install / Paint rows that read as moulding (`isMouldingRow()`),
  Install never does, and Premium marks Moulding labour up like Install (`PREMIUM_LABOUR_TYPES`). Tested in `tests/editor.test.ts` and `tests/calc.test.ts`.
- **Material square feet against the install (Albert, 2026-11-06: "a check for sf of flooring; and sf of install. This
  should usually fall inside of the 10-15% rule difference… flag this as well and give an option to 'ok' it and re-open
  the send option… unless theres no material at all of course").** `sqftCheck()` in `src/lib/quotes/sqftCheck.ts`: the
  option's Install square feet (not refinish, sand or paint, nor a stand-alone glue assist line) against what its
  square-foot Materials lines order (quantity × (1 + waste)); 10 to 15% over (half a percent either side for rounding)
  is in the band; no material or no install is not checked; only lines in the total count. Outside the band,
  `optionProblem()` refuses the send and the editor shows the flag with **OK, it's right** (`setSqftOk()`), which keeps
  the figures OK'd on Quote Options → **Sqft Check OK** ("install/material", made that day; absent when not set, so older
  drafts keep their fingerprint). Change either figure and the flag comes back. The quote page's Send card names it and
  points to the editor. Tested in `tests/sqftCheck.test.ts`.
- **Delivery with no flooring material (Albert, 2026-12-16: "if there is no material, you should tell me whether
  delivery should be warned about, because the charge of delivery might not be needed… That's our choice, but just a
  warning in case the customer catches us overcharging for delivery").** `deliveryNoMaterial()` in
  `src/lib/quotes/sqftCheck.ts`: a Flooring option (not a change) with an included Delivery-section line that totals more
  than $0 and no included square-foot Materials line. A warning in the editor above the option and on the Send card for
  each ticked option; never a block, no OK to press, gone once material is added or Delivery removed. Any basis. Tested in
  `tests/sqftCheck.test.ts`.
- **Stairs on the preliminary (Albert, 2026-10-18; presets 2026-10-20; Stair Item lines 2026-11-02).** A staircase
  is a row of the read-only Airtable table **Stair Profiles** (`PROFILE_TABLE`): a customer-facing name, a stair type
  (Main stairs / Townhome / Basement / Half staircase), a method (Sand & stain / Solid red oak caps / Vinyl treads /
  Vinyl flooring), the step count, links to Stair Items and the **preset counts** that multiply them: Per step (what
  every step gets: risers, sanding) × the steps; **each step type its own piece** (Albert, 2026-11-02: "most of the
  price changes are from the number of steps and the type of steps"): Per boxed step × Preset Boxed Steps (blank = the
  steps not open-side or curved), Per open side × Preset Open Side Steps, Per curved step × Preset Curved Steps (pie /
  winder); Per staircase × 1; Per landing × Preset Landings; Per handrail ft × Preset Handrail Ft; Per nosing ft × Preset Nosing Ft (one decimal);
  Per spindle × Preset Spindles; Per post × Preset Posts (blank = 0). No step type is ever taken out of a Per step item:
  "New Riser" is filed under category step, which is why the old rule (an open-side piece replacing the step piece in
  Per step) is gone; link the plain step piece to Per boxed step. The form is one dropdown per staircase, up to three, with no price of its own. **Since 2026-11-02
  (Albert: "once it processes through, it will add the preset items on the stair items for that particular selection";
  "remove different price, numbered labels are fine")** a pick adds the profile's Stair Item lines, `expandProfile()`
  with `defaultInput()` (steps + preset counts) at Standard, worked out once per form by `quickProfiles()` in
  `src/lib/quick/plan.ts` from today's card (`getQuickProfiles()` in `load.ts`; the browser gets them through
  `browserProfiles()`, no cost). The form shows what it adds and the total. A profile with no links, one linking an item
  the card no longer offers, or one that comes to no line is left off. **The changeover:** a row with no Stair Items
  linked at all keeps its stored Price as one preset line (`profileLine()`, no typed price, `storedPrice` on the form)
  until its links are set; with no stored price it is left off. Lines are labelled with the stair type, numbered
  when an option has two of one type ("Main stairs 1", `stairAreas()`). Being Stair Item lines, Premium marks them up like
  any labour from the card. **Different price is gone**; a price sent with a staircase is ignored. The stored Price and
  Cost on Stair Profiles were the old GHL figures; since 2026-11-27 the app no longer reads them (Albert: the Stair
  Profiles figures were copied onto the 11 Stair Profile items in Stair Items, then the columns could be deleted). Preset
  lines made before (`sourceKind: "profile"`) keep their figures on the line and still load, save and price as they were. The customer-facing phrases live in code, `src/lib/quick/stairs.ts` (copy,
  not data), and the old GHL stairs prompt is written out there as `stairDescription()` from each row's type and method:
  one bullet per staircase, the stair type's sentence, the closing sentence only when no staircase got one. Create
  writes it into the option's description. With no rows at all the editor's picker falls back to type × method at a
  typed price. Tested in `tests/quick.test.ts`, `tests/stairs.test.ts` and `tests/stairBuilder.test.ts`.
- **One standard Stair Item per staircase on the quick form (Albert, 2026-11-07: "from the quick form, lets only ever
  use those standard line items in the editor. Never the breakdown to the line items that it is current at right
  now").** Each of the 11 Stair Profiles rows has its own Stair Item in the new Stair Items category **Stair Profile**
  (made that day, named as the profile, Titan Rate = the profile's old stored GHL price, Labor Cost left blank for
  Albert to enter, Active, Needs Review), linked from Stair Profiles → **Standard Stair Item** (`PROFILE.standardItem`,
  made that day). `quickProfiles()` in `src/lib/quick/plan.ts` makes each staircase that one line, quantity 1, at the
  item's price (`lineFromEntry()`, so Premium marks it up like any stair item, and its cost is the item's once entered),
  in the preliminary and the editor's + From quick form alike. A profile with no standard item linked, or one the card
  no longer offers, is left off the form: never broken down, never priced from the profile's own Price. This replaces
  the 2026-11-02 preset expansion and the stored-price changeover above for the quick form; lines already on quotes
  keep what they were made with, and the editor's stair builder still expands a profile there. **Stair Profile is the
  first category** in the Stairs section (`STAIR_GROUP_ORDER` in `stairGroups.ts`, label "Stair Profile"), above
  Steps. The customer wording is unchanged (`stairDescription()`). Tested in `tests/quick.test.ts` and
  `tests/stairGroups.test.ts`.
- **The wording follows the Stair Profile lines (Albert, 2026-11-07: "when in a preliminary; on an option; the
  description/customer wording should always be populated to the stair profile line items chosen. If there is more
  than one. simply make it clear in the description the profiles and wordings").** `profileUses()` in
  `src/lib/quick/stairs.ts` reads which Stair Profiles an option's lines are (each one's Standard Stair Item, or an
  older one-line preset; lines left out don't count; quantity 2 is two of it), and `profileWording()` writes one block
  per profile: its name (with "× 2"), then the old GHL words for its method and stair type; blocks a blank line apart;
  the closing sentence once, only when no staircase got a sentence of its own. The quick form writes it on Create and
  + From quick form (`buildQuickOptions()` in `start.ts`, from the lines it built). On a preliminary the editor
  rewrites an option's wording whenever its Stair Profile lines change (`syncStairWording()`, run by the editor's
  `apply` before the price hold), and fills a new option with none; a typed edit stays until the staircases change,
  and taking the last one off leaves the words for a person to clear. Measured quotes are never touched.
  `stairDescription()` stays for the type × method fallback. Tested in `tests/stairs.test.ts`.
- **The stair builder (Albert, 2026-10-20).** In the editor's Stairs picker, picking a Stair Profile
  opens the builder: steps, boxed / open-side / curved steps, landings, handrail and nosing feet, spindles and posts, starting
  from the row's step count and preset counts (2026-11-02).
  `expandProfile()` in `src/lib/editor/stairBuilder.ts` multiplies the row's "Per …" links into
  Stair Item lines priced from the card at the option's service level (each step type counts its own piece, Per step
  counts every step (2026-11-02); a zero count makes no line; an
  item the card no longer offers is reported, never guessed; a row with no links says so). **Add
  staircase** adds the lines and, when ticked, replaces the preliminary's preset line for that
  profile (`addLines()` in `src/lib/editor/model.ts`), so the measured quote is an edit of the
  preliminary. Tested in `tests/stairBuilder.test.ts`. Next (not built): Material Group / Default
  Material on Stair Items for spindle, picket and post types, like the Rate Card's.
- **Stairs grouped by category, and always one price (Albert, 2026-10-28).** On the quote page and in the
  editor the Stairs section is split under small headings by the Stair Item's Category (Quote Lines →
  **Stair Category**, a lookup through Stair Item; the card's category for a line just picked), in work order
  step, bullnose, riser, landing, accent, railing, task, then anything else (`src/lib/editor/stairGroups.ts`).
  Display only: no money, section or Airtable write changes. **Send breakdown itemises the flooring only**:
  Stairs lines go to the customer with no unit price or amount and no section total, on every copy
  (`copyOption()` in `copy.ts`), and in the quote page's Customer view. **They always keep their quantity**
  (Albert, 2026-11-04: "Stairs never has line item PRICING but will always show the quantities of each line
  item"); lines that share a Customer Wording merge only when they share a unit too. The site sheet's nosing is one line in linear feet of "Accents: Nosing"
  ($30/ft on the card); picket-hole nosing is the same item.
- **One wording, one line for the customer (Albert, 2026-11-02: "I don't want to confuse the customer with the
  different types of steps involved… consolidate the steps to just be one generic step… and then just combine the
  quantity").** Stair Items → **Customer Wording** (text; blank = the item's name), read on Quote Lines through the
  lookup **Stair Customer Wording**. In the customer copy (`copyOption()` in `copy.ts`, so the link, PDF, email and
  What changed) Stairs lines that share a wording, the same area, the same included / add-on state and the same HST
  read as one line with that wording, quantities and amounts added (a unit price only when every piece had the same).
  Staff screens keep every piece. Tested in `tests/send.test.ts`.
- **Each Stair Item has its own unit (Albert, 2026-11-04: "an option column for the units name for each stair item…
  And the rest of the app uses those too").** Stair Items → **Unit** (single select): **steps** (every step, riser,
  bullnose, pie and tread item), **sets** (corner turn sets), **ft** (nosings, handrails, trims), **pcs** (spindles,
  pickets, and, as set that day, posts and the wall rail bracket); blank = the number only (stringers, landings, the
  complex handrail). Every stair line takes its item's unit where it is made (`lineFromEntry()`, so the editor, the
  builder, the preliminary's staircases, the quick form and the site sheet build; the site sheet's nosing no longer
  forces "linear ft"), replacing the hard-coded "piece". A line saved before with "piece" reads its item's unit through
  the lookup Quote Lines → **Stair Unit** (`stairLineUom()` in `src/lib/editor/stairGroups.ts`); a unit chosen on a
  line since stays. Quote Lines → UOM gets steps / sets / ft / pcs by typecast on the first save that uses each
  (`LINE_UOMS`); a typed stair line saved for review carries its unit to the new Stair Items row. Frozen copies keep
  what they were sent with. Tested in `tests/stairGroups.test.ts`, `tests/editor.test.ts` and `tests/quick.test.ts`.
- **A Stair Item's cost is Labor Cost + Material Cost (Albert, 2026-10-31)**, as Airtable's own Profit / Margin %
  on Stair Items has it; `stairCost()` in `src/lib/pricing/stairCost.ts`, read in `getRateCard()`. A line keeps the cost
  it was added with (Unit Cost Snap), so lines made before keep labour only until rebuilt or retyped.
- **Stairs is its own section again (Albert, 2026-10-18)**, after Install, everywhere sections
  show (quote page, editor, customer page, PDF, Analysis), with its own subtotal; Stair Items are
  offered in that section only. This reverses the 2026-10-12 fold into Install; Refinish, Paint
  and Sand still fold. Grouping only: no money formula and no Airtable change.
- **The GHL mobile-quote workflow is retired (Albert, 2026-10-18).** Its form, custom fields
  (`remove_1_sqft`, `staircase_profile_1`, `score_5n31`…) and tags stay in GHL as a manual backup
  for when this app is down; the app never writes them. Since 2026-10-27 sending adds one thing to GHL
  beyond the message: the follow-up tag (below); no note, stage or field. **Since 2026-11-05 (Albert: "put a
  note when sending the quote out of the link to the quote… the one that does not count towards the open
  count for staff to click"; settled the same day after a try as a contact note: "As an internal comment right after
  the sms/email to the client: Staff Link to Quote: … Edit the Quote: (link to the quote app)") it also posts one
  internal comment** on the customer's conversation, right after the email or text goes and before anything else,
  **and the same words as a note on the contact** (same day: "You can do the same in the customer notes. To match.
  Have the quote and version too"; `addContactNote()` in `src/lib/make/client.ts`, Make 4975508's `note` route, a
  filtered POST to `/contacts/<id>/notes`, `{"body":"..."}` only): the quote and version (`Q-1234 v2`), then
  `Staff Link to Quote:` the customer link with `#staff` (`staffViewLink()`, never counted) and `Edit the
  Quote:` the version's page in the app when `staffQuoteLink()` knows it (`sentComment()` in
  `src/lib/activity/track.ts`, tested in `tests/activity.test.ts`; its place in the send pinned by
  `tests/boundary.test.ts`). It tags nobody and a failure never stops a send. Send again posts none. Versions sent before
  2026-11-05 got the contact note by hand (their comment came from the first run) (`noteSentLinks()` in `src/lib/quotes/activity.ts`, `{step: "sent-notes"}` on
  `/api/activity`, run from the manual `.github/workflows/quote-sent-notes.yml` with the exact version ids): only a
  version still Sent, never a replaced one, and nothing is written to Airtable, so a second run adds them again. Counts of preliminaries come
  from Quote Versions (Basis, Status, Sent At/By/To), not from the `mobile quote` tag.
- **Follow-up tags (Albert, 2026-10-27).** Every send removes both `quote sent: preliminary` and
  `quote sent: measured` from the contact, then adds this version's, through Make 4975508's `tags`
  route (whose filter refuses any other tag). Each tag starts its own GHL workflow, "Quote FU:
  preliminary" / "Quote FU: measured", built in GHL with the tag's removal as the goal and re-entry
  allowed, so a new version restarts its sequence and a measured quote ends the preliminary's; Won,
  Lost and Abandoned end them in GHL. Best effort: a failed tag never stops a send, the result says so.
  Tags in `src/lib/ghl/ids.ts` (`FOLLOW_UP_TAGS`), bodies in `followUpTagBodies()` in `src/lib/activity/track.ts`.
- **Open tracking (Albert, 2026-10-27).** The customer's page reports an open once it has been in view
  for a moment (`SeenBeacon`, `/c/<token>/seen`), so a link preview or a mail scanner never counts; a
  reload within 30 minutes is the same open. Its Download PDF button, when the PDF is offered, asks with
  `?d=1`, so only that counts as a download. The customer deployment cannot write,
  so `src/lib/activity/relay.ts` reports {token, kind, device in words} to the staff app's
  `/api/activity` with `QUOTE_ACTIVITY_KEY`, and `src/lib/quotes/activity.ts` records it on Quote
  Versions (Opened Count, First/Last Opened At, PDF Downloads, an append-only Activity Log). A version's
  **first open** posts an internal comment on the customer's GHL conversation (Make `message` route,
  `type: "InternalComment"`), and a daily run (Vercel's cron since 2026-12-13, `GET /api/activity` at `23 14 * * *` UTC behind `CRON_SECRET`; `.github/workflows/quote-activity-summaries.yml` is the manual Run button only; vault `05_decisions/2026-12-13-vercel-cron-app-jobs-first`) posts
  one **summary three days after sending** (opens, devices, last open, PDF downloads, or "not opened
  yet") for every version still Sent, so a replaced one gets none and the new version gets its own.
  On a measured quote both comments tag the contact's assigned user (else the opportunity's, else
  Albert), whoever sent it, and also the sender (their GHL user, by email) when that is someone else
  (Albert, 2026-10-27); a preliminary's are the same notes with nobody tagged, since its
  follow-up is the automation's. **Since 2026-11-05 no comment tags anyone** (Albert: "make the comments not tag the user on open. No need
  on any of them. Just informative"): both go with `mentions: []` and no @names, as the send note does, and
  the lookups that chose who to tag (`mentionsFor()`, `contactOwner()`, `opportunityOwner()`,
  `FALLBACK_MENTION_USER_ID`) are gone. `tests/boundary.test.ts` pins the empty mentions. Only versions sent since tracking began (Track Activity) get comments.
  The Send card shows the activity once sent, and All quotes has a **Last opened** column (the current version's last open and how many in all) and marks opened versions in each quote's version list (`openedOn()` in `src/lib/quotes/group.ts`); staff opening a
  link from the Send card add `#staff`, which is never counted. Rules in `src/lib/activity/track.ts`,
  tested in `tests/activity.test.ts`.
  **Counts always show, and a draft never blanks Last opened (Albert, 2026-10-31).** Each version in the list
  reads "Opened · 1 open, last today 2:14 pm" (`opensWords()`), its own count, a new version starting at none.
  The Last opened column reports the newest version that went out (`lastSentVersion()` in `group.ts`: Sent,
  Superseded, Accepted or Won), so a newer draft or draft change leaves the customer's last open showing,
  labelled with its version (e.g. v2) when it isn't the current one. Tested in `tests/group.test.ts`.
- **Customer view (Albert, 2026-10-15).** A switch in the top bar, kept per device in the
  `quote_view` cookie. While on, the server renders no cost, margin, profit, contractor, card rate,
  flags or checks, on every page including the editor: they are not hidden, they are not sent.
  Charge rates, line totals, the discount, HST and payments stay. Any new screen that shows an
  internal figure must take `customerView()` and leave it out.
- **Sending (milestone 4, Albert 2026-10-15).** **Send to customer** on a draft's page sends it
  through GHL (Make 4975508, route `message`): an email with the link, and/or a text with the link; good
  for 30 days unless staff pick another date. **The PDF is never in the email (Albert, 2026-10-27).** The
  quote page offers it only when the sender ticks **PDF download on the quote page** on the Send card (off
  by default): unticked, the page has no Download PDF button and the file's address answers 404. The
  choice is frozen on the copy (`CustomerCopy.pdf`, `offersPdf()` in `copy.ts`; a copy frozen before it
  existed keeps its button), the previews follow it (`?pdf=1`), and the email mentions the PDF only when
  it is offered. This replaces the 2026-10-24 **Attach PDF** tick, which had left the button on every page. **Send again (Albert, 2026-10-30)** on a version still Sent and in date sends the same link again by email and/or text (`resendQuote()` in `src/lib/quotes/send.ts`; messages and checks `resendEmailMessage()` / `resendSmsMessage()` / `resendProblems()` in `plan.ts`), for a customer who asks for the PDF later: **Include the PDF** turns `pdf` on in the frozen copy (the one field it changes) and puts the PDF's link in the message, still never an attachment. No status, date, follow-up tag or supersede changes; one Edit Log line. An Accepted or Won version can be sent again too (same day): the PDF is its signed accepted PDF (`acceptedPdfName()`) and its copy is never written. **The resend message is short (Albert, 2026-10-31: "simpler, less bloated"):** one line, "Here's your quote again" / "accepted quote" (Accepted or Won) / "updated quote" (a sent change), the button(s) and the sign-off (`resendKind()` in `plan.ts`); Send again shows on the card straight after a send, no reload. **A preliminary's header is a solid blue PRELIMINARY ESTIMATE tag everywhere it is shown** (email `prelimTag()`, customer page `.cq-prelim-tag`, PDF; Albert, 2026-10-31). **A replaced link** opens with a bold "This is an older version of your quote" box and a See the newer quote button (same day). **A preliminary has no
  good-until date (Albert, 2026-10-22):** it is an estimate, not an offer, so the Send card shows no
  date, the copy's `validUntil` is null, the page, PDF, email and text say nothing about one, and
  the link never expires; a date sent with one is ignored server-side. What may be sent and the
  message bodies are in `src/lib/send/plan.ts`; the customer copy, a whitelist with no cost, margin,
  contractor, card rate or internal note, in `src/lib/send/copy.ts`; tested in `tests/send.test.ts`.
  The copy is **frozen on the version** (Customer Copy) and the version is marked Sent, so locked,
  before anything leaves; if neither message goes it returns to Draft. Sending a newer version marks
  older sent ones Superseded, and their links say so. Accepting it is below (Acceptance, 2026-10-27).
- **The email and the text (Albert, 2026-10-22: recreate the GHL "Rough quote is ready" template and
  improve on it).** `emailMessage()` in `src/lib/send/plan.ts` builds a complete, email-safe document:
  warm paper, the cream header band with the logo (the brand kit's horizontal lockup, Secondary
  Logo 2, shipped in `public/brand/` and served by the customer deployment, which the proxy lets
  through without a sign-in; `QUOTE_LOGO_URL` overrides it; with neither, the company name as a
  wordmark), a serif headline, the price (since 2026-10-31, Albert: "in the email I just want them to actually go into the link"):
  one option is one card with its total set large and the price with HST, two or more are one list of names and prices
  (`optionList()`, a range under its name), and no line, quantity or timing rows; the line under it sends them to the
  page for what's included, the materials and the payment schedule; a pill button, the payment schedule in words on a measured quote, three
  "what happens next" steps (a preliminary links the in-store calendar on its showroom step (the separate in-store button went 2026-10-27, it said the same thing twice) and the
  in-home measurement calendar on its measure step; both GHL calendar ids in `src/lib/ghl/ids.ts`),
  and a transactional footer from the letterhead: no carousel, no click tracking, no unsubscribe. **No HST number** on the page, the PDF or the email (Albert, 2026-10-27: "This is just an estimate, so it's not like a formal invoice"); `QUOTE_COMPANY_HST` is no longer read. The
  accent is the logo's blue (`#283890`), not the old template's terracotta. Tables and inline styles
  only, 600px collapsing under 620px, no web fonts. The text names who is writing, gives a
  preliminary's one number (its range), puts the link on its own line and stays in GSM-7 (no curly quotes or emoji).
  **A measured quote's text and email preheader name no price (Albert, 2026-11-22: "I would want them to open the
  link", for tracking):** the text says the quote is ready (with N options side by side, good until the date) and
  "See your price and the full details here:", so the customer opens the page, the open is recorded and the
  next-day call follows. The email's cards still show the price (opening an email is not tracked); a preliminary
  keeps its range in both; resends, changes and the accepted message are unchanged. **Preview the
  email** on the Send card (`/q/<id>/preview/email`) shows it exactly as GHL will send it. The
  customer page `/c/<token>` carries OpenGraph tags so the link's preview card in a text shows the
  logo (`public/brand/og.png`), never the customer or the amount. **A preliminary always opens "Thanks for
  telling us about your project" (Albert, 2026-10-27):** a preliminary is solely a quote before a
  visit or measurement; one sent after a measure is sent as a measured quote. The "We've already been
  to the home" switch (2026-10-24) is gone.
- **No prices in a message before acceptance (Albert, 2026-12-15: "can you take out any sms or email that shows the quote
  number directly? only clicking the link will give the numbers. This will ensure they have to open it to see the
  quote"; "The sms can include numbers if it is already accepted"; preliminaries too, and the quote number Q-1234 stays;
  vault `05_decisions/2026-12-15-no-prices-in-messages-before-acceptance`).** `emailMessage()` and `smsMessage()` in
  `src/lib/send/plan.ts` state no price, range, HST, total, "from as low as" or bundle saving, preliminary or measured:
  the email names the options (`optionCard()` / `optionList()`) and points to the page; the preliminary text says its
  estimate is ready, "See your estimate here:" (kept to two segments). This replaces the prices the email gave since
  2026-10-31 and the preliminary text's range (2026-10-27); a measured text and preheader already named none
  (2026-11-22). Follow-ups (`sendable()` in `src/lib/quotes/followup.ts`) allow no amount, so `checkDraft()` refuses any
  `$`, and the brief tells Claude never to write one (a call may still discuss the total). After acceptance nothing
  changed: acceptance, change, resend, invoice, receipt and payment-request messages carry amounts as before.
- **Choosing which options go (Albert, 2026-10-24).** With two or more options, the Send card has a tick
  per option (name, price before HST, any problem), all ticked by default. Only the ticked options go
  into the frozen copy, so the page, PDF, email and text all show the same set, numbered from 1; the
  edit log records "options 1 and 3". Only ticked options are checked, so a half-built option no
  longer blocks a send once it is unticked (`optionProblem()` / `chooseOptions()` in
  `src/lib/send/plan.ts`; the card passes `skipOptions` to `sendProblems()` and applies the per-option
  check live, the send runs everything). The previews and PDF follow the ticks (`?options=`). **Several options are worded "There are N options for you to take a look at, from as low as" the
  lowest price before HST** (Albert, 2026-10-31), in the email's intro and preheader and the text (a
  preliminary: the lowest range's low end), via `severalWords()`; flooring-and-stairs quotes keep each
  scope's own price. **The
  email lists two or more options compactly** (names and prices before HST; the detail is on the
  page; three or more since 2026-10-24, two since 2026-10-31). Tested in `tests/send.test.ts`.
- **Options side by side on the customer's page (Albert, 2026-10-31; vault `05_decisions/2026-10-31-quote-options-side-by-side`: "it should stay in the same section and just
  show the different details instead of scrolling down … optimized for readability, especially for an older
  generation").** With two or more options, `/c/<token>` and the staff Preview show a compact row of option
  buttons (number, name, price, Recommended) and the chosen option's full details right under it; tapping another
  swaps them in place (`src/components/OptionSwitcher.tsx`, a client component that only shows or hides panels
  `CustomerQuote` drew on the server; no figure of its own). It starts on the recommended option, else the first;
  flooring and stairs get one row each. Printing shows every option. **Switching never moves the page** (same day,
  Albert: "it doesn't scroll down into an odd place"): the option buttons are held where they were on screen and the
  details slide in from the side picked. **Each option is three cards** (same day: "more separation between the
  actual details and the summaries"): the option, What's included, Price and payment, headings in sentence case.
  **Each group is one framed section** (same day: "more like a header and more obvious… more of a border"): a tinted
  box with a firm border and a header band ("Flooring options", "Stairs options", or "Your options"), holding its
  option buttons and the chosen option's details, with a clear gap between groups. Readability inside `.cq`: 16px body, 15px
  lines, nothing under 13px, darker greys than the staff app, 44px tap targets. The PDF and email are unchanged.
  **The customer page's look (Albert, 2026-11-07: "apply it to the customer page in the real app"),** from
  the unslop skill (`.claude/skills/unslop`): a printed estimate on warm paper. Neutral warm surfaces; RiderBlue
  only on the chosen option, Recommended and the actions; sentence case and weights 400/500 (no 700/800, no
  uppercase tracked labels); a 4px grid; IBM Plex Sans with Plex Mono for quote and option numbers (`next/font`,
  loaded in `CustomerQuote.tsx` only, so the staff app gets no web font). The subtotal is the one large figure,
  under a tape-measure tick rule (`.cq-tape`), instead of a solid blue bar. The 2026-10-31 rules hold: each group
  is still one framed section with a header band (a quieter frame, no blue stripe), nothing under 13px, greys
  that pass AA on the card, 44px targets. All of it is the last block of `globals.css`, scoped to `.cq`, so it
  reaches the customer link and the staff Preview and nothing else. The PDF and email are unchanged.
  **Then the brand guide (Albert, same day: "ship customer brand version").** The 2024 brand guide
  (titan-website `public/brand`, Social Estates) replaces the warm paper and IBM Plex: cream `#F3F1E7`, navy
  `#293895`, orange `#CF6335` darkened to `#b6532a` for actions and Recommended so white text passes AA; **Cysan**
  for the customer's name, the option prices and the total only (`src/fonts/cysan-regular.woff`, `next/font/local`
  in `CustomerQuote.tsx`); **PT Serif** for headings and **Inter** for everything else (`next/font/google` in the root
  layout). The logo lockup (`public/brand/titan-flooring-logo.png`) heads the page and the mascot
  (`public/brand/titan-mascot-blue.png`) signs it off, "Thanks for choosing <company>", hidden in print. The block
  "Titan's brand on the customer page" in `globals.css` overrides the warm-paper one; the 2026-10-31 rules still hold.
- **The staff screens' look (Albert, 2026-11-07: "navy, yes make accept secondary").** On top of option C, which
  stays the layout: RiderBlue stays the one accent (navy was tried the same day and reverted, Albert: "I also like
  the rider blue… instead of navy"; navy is the top bar's wordmark and the customer page's); the mascot and a PT Serif "Titan Quotes" in the top bar, no display face on staff screens; **each machine's
  own font** (Albert, same day: "less readable… staff is all windows": Segoe UI on the store's Windows PCs, San Francisco
  on a Mac; no font smoothing override; names, headings and figures at 600; nothing staff read under 13px). Inter loads
  on the customer page only (`CustomerQuote.tsx`); **colour only for problems**: `.chip.warn` / `.chip.bad` (and a follow-up reason in Attention) stay tinted,
  informational chips are quiet text with a dot; the Financials card keeps its rings, coloured figures and bars, and
  Gross profit its green / amber by margin, exactly as before (Albert, same day: "keep the circle financials");
  the strip's Follow up / Needs linking numbers keep their tone; row heights as before; status pills
  are a dot and a word. **Accept with customer is a secondary button** (`AcceptStaff.tsx`), so Edit quote is the
  quote page's one main action. A tape-measure rule (`.tape`) sits under the front page's header. All of it is the
  block "Staff screens, unslopped" at the end of `globals.css`; the customer page defines its own tokens and is
  unaffected. Mockups and the reasoning (usability over aesthetics) were reviewed in the session before shipping.
- **Stairs priced step by step range down to a margin (Albert, 2026-11-26/27; vault
  `05_decisions/2026-11-27-quote-stairs-range`).** A preliminary's stairs option priced from Stair Items, with no Stair
  Profile staircase on it (`perStepStairs()` in `copy.ts`: no `profile` line, no line in the Stair Items category "Stair
  Profile"), goes as a range from the price at the Settings margin **Stairs range, low end at margin** (40) up to the
  calculated price, never more than 20% under it (`stairsRange()`, `STAIRS_RANGE_CAP`), ends rounded outward as usual. When
  that leaves no more room than the usual 3% under, the usual range holds. Stair Profiles keep the usual range (Albert:
  "Stair profiles are only used for preliminaries with no knowledge or picture of the staircase usually"); flooring too.
  The copy and the Send card both use it. **Stairs margin floor** (35, Settings): a stairs option under it shows a warning on
  its price card with the price at the floor; it never blocks. Tested in `tests/stairsRange.test.ts`.
- **A preliminary goes as a range (Albert, 2026-10-27).** Customers took a preliminary's one number as
  the price, so a measured quote that came in higher read as a change. Everything the customer gets
  (email, text, page, PDF) shows the price before HST as a range instead: **3% under to 10% over, the top
  never more than $3,000 over** (same day, Albert: a measured quote rarely comes in lower, people read a
  range from its low end, and 10% of a big job is too wide), each end rounded outward to a round figure
  ($10 steps under $1,000, $50 under $10,000, $100 above; `priceRange()` in `src/lib/send/copy.ts`), the
  range with HST under it (the same range with the HST on it), no HST amount, the discount as its rate and
  reason only ("Included in the range", 2026-11-03; there were no discount rows before), and the
  payment schedule in shares of the final price. The words stay the same apart from "a price range" for
  "a rough number" and one passage (`rangeWhy()`): the final price can be expected to fall within it, and
  what the measure confirms decides where in it they land. The text says "$5,250 to $6,000" (an en dash is
  not GSM-7) and stays at two segments. The range is frozen on the copy (`CopyOption.range`), so a
  preliminary sent before this keeps its one number. **Price shown** on the Send card picks *Range* (the
  default, always) or *Exact price* (same day, Albert: "an option to give the customer no range and just
  the quote"), which sends the one number as a rough total, as before; the edit log says "exact price, no
  range". The request says `range: false` for that; anything else is the range. **A preliminary is always
  a lump sum** (same day): the breakdown choice is not offered and `customerCopy()` ignores it, since line
  prices would add up to the one price. The quote page, its Customer view and the editor still show the
  exact price; that is fine (Albert: in the store with us, the range is in the past). Tested in
  `tests/send.test.ts`.
- **Sent from the person signed in (Albert, 2026-10-22).** The email goes out from the quoter's own
  address through GHL's `emailFrom`: tried as "Albert @ Titan Flooring <albert@…>" (the From-name
  convention GHL's own emails use), then the bare address, then GHL's default sender, so a sender GHL
  refuses costs a retry and never the send; the Send card says which address will be used and the
  result says if it fell back. Only an address on the letterhead's domain (`QUOTE_COMPANY_EMAIL`) is
  offered, because GHL sends only from a domain it has verified. The person comes from the Microsoft
  sign-in (`requireQuoterPerson()` in `src/lib/auth.ts`: email plus display name; the first name
  signs the email and the text, `firstNameOf()` in `src/lib/quotes/history.ts`; a shared box like
  info@ signs as the company). Rule: `emailFromFor()` in `plan.ts`, tested in `tests/send.test.ts`.
  **Only ever from the person sending (Albert, 2026-11-04: "whoever is logged into the quote app and sends
  it only. This should stay true for everyone").** The location-default fallback is gone from sending, Send
  again and invoice/receipt emails: `fromAttempts()` tries the named and the bare address and nothing else,
  so a sign-in GHL can't send from means the email does not go (the text still can) and the Send card says
  so (`noSenderWords()`). The acceptance confirmation, which no person presses, still falls back.
  **Since 2026-11-05 it does not (Albert: "number and email sent is the same person").** The won email goes from the
  version's Sent By only, named then bare (`acceptedFromAttempts()` in `plan.ts`), signed by them, and the won text goes
  from their GHL number (`textFromFor()`), so a signature never arrives from someone else's address. Refused by GHL,
  the email doesn't go and the hand-off says so for Retry. Only a version with no Sent By falls back to GHL's default
  sender, signed by the company.
  **The front desk is Joey** (same day): `SHARED_MAILBOX_NAMES` in `history.ts` signs info@titanfloors.ca
  as "Joey" whatever its sign-in name says.
  **Texts from their own number too (Albert, 2026-11-04: "Pourya = pourya's ghl number and email (which matches the
  signed in); Joey = front desk's ghl number and email; Albert = albert's ghl number and email").** A send and a Send
  again text carry `fromNumber`: the number GHL has assigned to the signed-in person's own GHL user (its `lcPhone` for
  this location, never their personal phone), found by sign-in email (`locationUsers()` in `ghl/client.ts`,
  `textFromFor()` / `e164()` / `fromTheirNumber()` in `plan.ts`, `textFrom()` in `send.ts`). A GHL user with no number
  of its own, or no GHL user with that email, texts from GHL's main number as before. The Send card says which
  (`textsFrom()`); the Edit Log says "text from …". The acceptance text, which no person presses, stays on the main
  number (until 2026-11-05: now the sender's, above). Make forwards the body verbatim, so nothing changed in Make. Tested in `tests/send.test.ts`.
  **Albert may send as someone else (Albert, same day: "give ALBERT an option to select who I want it sent out from?
  Only Albert has the option to").** For the one sign-in in `SEND_AS_PICKERS` (`src/lib/send/sendAs.ts`), the Send card
  and Send again show **Send as**: everyone on `QUOTE_ALLOWED_EMAILS` on the company's email domain, named from their
  GHL user, himself first (`sendAsChoices()`). Picking someone sends as them in everything the customer sees: their
  address (`emailFromFor()`), their GHL number (`textFromFor()`), their first name signing it, and Sent By is them (so
  open-tracking tags them). The Edit Log keeps Albert as the one who pressed it, adding "as <email>". The email
  preview follows the pick (`?as=`). The server decides again (`resolveSender()` in `sendAs.ts`, `senderFor()` in
  `send.ts`): a pick from any other sign-in, or of an address not on the list, is refused, never sent as them. Tested
  in `tests/sendAs.test.ts`.
  **Everyone may pick (Albert, 2026-11-05: "open up the 'choose' sender option for people that isn't Albert. BUT Albert
  is not an option. Only Albert logged in has himself as the option"; "lets make the picker always default to the
  person logged in").** `SEND_AS_PICKERS` is gone: every sign-in gets Send as, starting on themselves, and Albert
  (`ONLY_THEMSELVES`) is a choice only for Albert; `resolveSender()` refuses anyone else's pick of him. The card says who
  sent the quote last ("Last sent by Joey · v1 · Nov 5", `lastSentOf()` over the quote's versions, `sendAsForCard()`),
  shown only, never picked for you. **Invoice and receipt emails have it too** (Albert, same day: "put the picker there
  too"): `emailBilling()` takes `as`, checked by `pickSender()` in `send.ts`, and the Edit Log adds "as <email>".
  **A GHL user with no number of its own is not texted from the main line (checked in GHL, 2026-11-05).** The app then
  sends no `fromNumber`, and GHL picks one itself: the front desk's quote and won texts that day went from the number
  the contact had last been texted from (the assigned salesperson's), and so did a text typed in GHL by the front desk.
  The email is unaffected. **So a text goes only from the sender's own number (Albert, same day: "email and text should
  be aligned"):** with no number of their own the text doesn't go, exactly as an email doesn't from an address GHL can't
  use (`noNumberWords()` in `plan.ts`): Send quote, Send again and the won text alike, and the Send card greys the Text
  tick and says why. The cure is a number on that GHL user (Settings → My Staff → the user → LC Phone). Only a won text
  for a version with no Sent By, signed by the company, still goes without one.
  Make 4975508 forwards the message body verbatim, so nothing changed in Make.
- **The sender on the GHL contact (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-sender-assigned-or-follower`: "the person assigned to the customer, as well as the follower, should at least one of them have the person sending out the quote. So if the Assigned user is empty; assign it. If it is NOT empty, and it is not the user sending the quote, add them as a follower").**
  After a send (`sendQuote()`, a change included; never Mark as sent, which sends nothing) `senderOnContact()` in
  `src/lib/quotes/send.ts` reads the contact fresh (`assignedTo`, `followers`) and the person it went out as among GHL's
  users by email, and `ownerStep()` in `src/lib/send/owner.ts` (pure, `tests/owner.test.ts`) decides: nobody assigned,
  assign them; someone else assigned, add them as a follower; already either, nothing. Nobody is ever replaced or removed.
  Through Make 4975508's two routes `assign` (PUT /contacts/<id>, body exactly `{"assignedTo":"<id>"}`) and `follow`
  (POST /contacts/<id>/followers, body exactly `{"followers":["<id>"]}`), `setContactOwner()` in `src/lib/make/client.ts`.
  Never stops a send: a sender who isn't a GHL user, or a refusal, is a line in the warning saying what to do by hand.
- **Time spent, by the customer and by staff (Albert, 2026-11-28; vault `05_decisions/2026-11-28-quote-time-tracking-customer-and-staff`:
  "how long per staff spends on each quote before sending it out. To understand how long a quote takes, if it is rushed or
  not. And whether mistakes come out because of it"; "only store the data so I can look at it later and ask about it
  later").** Only active time counts: the page on screen and a move, scroll, tap or key in the last 3 minutes
  (`useActiveClock()`). Pure rules in `src/lib/activity/time.ts`, tested in `tests/time.test.ts`. **The customer:**
  `TimeBeacon` on `/c/<token>` (inside `ViewedOptions`, never with `#staff`) posts its visit's running totals and seconds
  per option open (by option index in the frozen copy) to `/c/<token>/time` every 30 s of counted time and when hidden;
  `relayTime()` passes them to `/api/activity` as kind `time`, and `recordTime()` keeps the larger figure per visit in
  Quote Versions → **Customer View Time** (JSON, last 100 visits) and **Customer Minutes Viewed**. **Staff:**
  `StaffTimer` in the editor reports the signed-in person's counted seconds every minute and when hidden
  (`logStaffTimeAction()` → `src/lib/quotes/staffTime.ts`, the only writer), added to **Staff Time** (JSON per email:
  `draft` seconds while the version was a Draft, `after` once sent, sittings split by a 15 min gap, first and last) and
  **Staff Minutes Before Send** (all staff's draft minutes). Renamed Sync Data / Sync Total and back the same day: Airtable
  is never shown to staff (Albert, 2026-11-28), so the columns keep plain names; what staff must not see is the app.
  Stored only: no screen shows staff time. **For Albert only
  (Albert, 2026-11-28: "I dont want staff to see evidence of this being tracked like that. only for me"):** nothing staff
  see may mention staff time, What's new included. Its 2026-11-28 entry was edited to drop the staff line, a one-time
  exception to rule 7's append-only rule on his instruction; never add a What's new line, label or screen about it. The quick form and
  the quote page are not timed.
- **Time on quotes, for Albert only (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-time-on-quotes-page`: "admin
  access (just me) to a viewable dashboard of 'times on quotes'"; asked whether Airtable embedded would look better, "yes
  build it in the app"). Called **TOQ** on screen (Albert, same day; vault `05_decisions/2026-12-01-quote-time-page-named-toq`:
  "so staff doesnt easily see I have the option when im next to them"):** `/toq`, read only. The menu item and the page
  heading say TOQ, and the full name appears in no words a screen shows (the boundary test checks); what the page is
  sits in its footnote, not under the heading. `src/lib/quotes/timeOnQuotes.ts` loads it (`server-only`; the only reader
  of the staff time fields besides their writer) and answers not found unless the signed-in email is on `TIME_VIEWERS`
  in `src/lib/activity/timeReport.ts`, which is Albert alone: never the admin list, which can hold others. The figures are
  pure, in `timeReport.ts` (`tests/timeReport.test.ts`): per person, median staff minutes before sending and sittings; per
  sent version, staff time before and after, the customer's time and the options they read longest, and what followed
  (revised: the next ordinary version made within `REVISED_DAYS` = 7 days of sending; changes after acceptance, on the
  accepted version; won, lost or open); "Rushed or careful" bands by time before sending, preliminary and measured apart;
  the customer's read time by outcome; drafts being worked on. **Preliminary and measured apart (Albert, 2026-12-01; vault
  `05_decisions/2026-12-01-quote-toq-split-preliminary-measured`: "preliminaries tend ot be shorter; while measured tend to
  be longer to setup"):** per-person figures (`peopleByBasis`), the summary medians (`medianByBasis`), the median charts
  and the revised-by-time chart (measured only) are per type, and every row carries a Measured or Preliminary tag. The type
  is the version's Basis as it is now. Changes after acceptance are listed but left out of the
  medians and bands. The page body is `src/components/TimeOnQuotes.tsx`, charts `TimeCharts.tsx`. The menu link (account
  menu and phone menu) is decided on the server in `TopBar.tsx` and passed in as `extra`, so the link is on no one
  else's page. **No What's new entry, ever** (the 2026-11-28 rule above): this change and
  any later one to the page skip rule 7. `tests/boundary.test.ts` pins the gate, the single importer and the link.
- **Who worked on a version (Albert, 2026-10-22).** Quote Versions carries **Created By (app)**,
  **Last Edited By**, **Last Edited At** and an append-only **Edit Log** (one line per save, new
  version, quick-form fill or send: Toronto time, the signed-in email, what changed, e.g. `saved: 2
  lines changed, 1 line added`). Written by the app in the same update as the save, never by hand;
  Airtable's own last-modified fields would name the app's token for everyone. The quote page shows a
  **History** card, newest first, staff only. Pure helpers in `src/lib/quotes/history.ts`, tested in
  `tests/history.test.ts`.
- **Show history on All quotes, and the staff note (Albert, 2026-11-20: "review what has changed, whose account made
  the last sent version, and a short description on those changes … a per quote show history"; "Jsut the quote app
  front desk"; "its an optional note"; the note goes in GHL "only after the text sms goes out … add it to that
  internal message"; then "put the history right below each individual quote line … right under it instead of a
  separate history section").** Opening a quote's row on All quotes reads its history once, and each version that went
  out (Sent At and a frozen copy) carries its own right under its line, with Sent By as a first name (`firstNameOf()`, info@ = Joey), how it went (from
  the send's Edit Log line, else Sent To), the staff note, and what changed since the version sent before it, from the
  two frozen customer copies (`copyChanges()`). **One line per option** (Albert, 2026-11-20: "a simple one liner to
  describe so its easy to see. Sqft and Prices noted"): name, install sqft (`installSqft()`: Install lines in sqft, as
  the material check counts them) and price before HST or the range, an arrow where either moved, "(new)" or "removed
  (was …)"; options pair by name, a lone option renamed. Behind **Details**: lines through `diffOptions()` in
  `src/lib/change/diff.ts`, range/exact, lump/breakdown, discount, good-until. Send
  again lines show under their version. The working draft's line says who last saved it. Not on Follow up.
  **Also at the top of the quote page and the editor** (Albert, 2026-11-20: "at the top next to the name? A small
  scrollable section for ease of use but out of the way", "to the left touching the left column", then "it does not have
  to be 'sticky'. But it is good to have a 'pop out' so it will open as a modal if pressed"): `HistoryPanel` in
  `src/components/QuoteHistory.tsx`, at the top of the left column under the sticky header (not in it, so it scrolls
  away with the page), 116px tall and scrolling, the version on screen highlighted, Details shortened to one line.
  **Pop out** opens `HistoryModalView` (drawn on the body), the whole history with every Details list open; Close or
  Esc. Staff only: never in Customer view.
  Read only when a row is opened (`useSendHistory()` in `src/components/QuoteHistory.tsx`, cached per page view by the
  quote's versions and statuses → `sendHistoryAction()` → `loadSendHistory()` in `src/lib/quotes/sendHistoryLoad.ts`),
  so the list loads no copies; shaped by `sendHistory()` in `src/lib/quotes/sendHistory.ts`, tested in
  `tests/sendHistory.test.ts`. **The staff note** is optional, one line, at most 140 characters
  (`src/lib/quotes/staffNote.ts`), on the Send card (Send and Mark as sent) and on Send again. It is kept at the end
  of that send's Edit Log line after ` · note: ` (no new Airtable field: the Edit Log is the version's record of
  what happened, 2026-10-22's decision), and on a Send it is the last line of GHL's internal comment and contact note
  (`sentComment()`), which post after the email and the text. Mark as sent and Send again post no GHL comment, so
  their note shows only under the version. Never in the customer copy, the email, the text, the page or the PDF; the test
  checks send.ts passes it to none of them.
- **The customer deployment (2026-10-15).** Customer links `/c/<token>` and their PDFs are served by
  a second Vercel project on this folder with `QUOTE_MODE=customer` and a read-only Airtable token,
  never by the staff app (root rule: a public page never shares a deployment with a write token).
  It reads one thing, `src/lib/quotes/customer.ts`, which shows only the frozen copy of a version
  that was really sent. The PDF is drawn by `src/lib/send/pdfDoc.ts` (no dependencies).
- **Service level (Albert, 2026-10-16).** Each option is **Standard** or **Premium** (Quote Options →
  Service Level; blank reads as Standard). Premium is for higher-end clients and needs: labour priced
  from the card (Rate Card Install/Remove/Refinish/Sand/Paint, and Stair Items) is priced at the card
  rate **+15%**; cost is unchanged, so the extra is margin. Materials, disposal, hand-typed lines and
  typed overrides are never changed. The level sets the customer's price; the crew sets our cost.
  The premium price is written into the line's Unit Price Snap when it is priced, so calc.ts and the
  Airtable formulas are unchanged. Rules and the markup: `src/lib/pricing/service.ts`; switching:
  `setServiceLevel()` in `src/lib/editor/model.ts`; tested in `tests/editor.test.ts`.
  **Contractor (Albert, 2026-11-04: "an automatic 10% decrease on the overall price… on the left side of
  the Standard/Premium")** is the slider's first stop: lines priced as Standard, and one discount item,
  "Contractor pricing (10% off)", 10% of the list price, kept in step after every editor change
  (`settleContractor()`, run by the editor's `apply`) and removed on any other level. Service Level gets
  the "Contractor" choice by typecast on the first save.
- **Roy is the default installer (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-roy-default-installer`: "put the
  installer default if Roy is an option to be the default for stairs and flooring").** New work with nobody picked goes to
  Roy when he has a Rate Card row for it, else the cheapest as before (`bestContractor()` / `DEFAULT_INSTALLER` in
  `model.ts`); the option's crew or a contractor picked on the line still comes first. On the payout cards, lines with
  nobody on them (Stair Items, typed lines) go on Roy's card when exactly one active Titan Team person is Roy
  (`groupCards()` in `src/lib/payout/cards.ts`), else a card with no name as before. **Same day, the rest** (Albert:
  "Delivery can still be selecting from all the list of the contractors in Titan Team… materials should just show… Titan
  Flooring… The disposal can be defaulted to John AP"; vault `05_decisions/2026-12-01-quote-delivery-materials-disposal-installers`):
  Disposal defaults to the contractor whose name starts John (`DEFAULT_DISPOSAL`); a Delivery line's "Someone else" offers
  anyone active in Titan Team (`fitsWork()`); a Materials line shows no supplier, its contractor cell empty.
- **Crew per option (Albert, 2026-10-16).** Pick one contractor for a whole option (Quote Options →
  Crew) and every line that crew has a Rate Card row for moves to them; any single line can still be
  set to someone else by hand, and stays that way when the crew changes ("back to <crew>" undoes it).
  A crew is any contractor the card offers as a choice; work only one contractor is listed for is
  never touched, and a contractor added to the Rate Card appears as a crew by itself (no names in
  code). The picker shows each crew's cost and margin for the option; lines the crew has no rate for
  are marked. The crew sets cost; the price follows the card row (identical across crews except where
  the card itself differs). Rules: `setCrew()` / `crewState()` / `compareCrews()` in
  `src/lib/editor/model.ts`; tested in `tests/editor.test.ts`.
- **HST per material line (Albert, 2026-10-16).** A line in the Materials section has its own HST
  box (Quote Lines → No HST; unticked = HST charged, the default); the quote's Charge HST switch
  covers every other line and never changes a material's. HST = 13% of the taxed lines after the
  same discount, so with every line taxed it is 13% of the subtotal exactly as before. Airtable
  mirrors it: Quote Lines → HST Base Own / HST Base Quote, rolled up on Quote Options, feeding HST.
  The customer page and PDF say "no HST" / "plus HST" on a material that differs from the quote,
  and "HST (13%) on materials" when only materials are taxed. `chargesHst()` in `src/lib/calc.ts`.
- **Charge HST is per option (Albert, 2026-11-04: "for the HST application at the bottom; I'd like for it to ONLY
  apply for the option it is on. Not to all options").** Quote Options → **Charge HST** (single select: Charged / Off;
  blank = the version's Show HST, which every option followed before, so nothing made earlier moves). The editor's
  terms box is now **Charge HST (13%) on this option** (`setOptionHst()` in `model.ts`); the version's switch is no
  longer shown and stays only as the default for options never set. Every total, schedule and check takes
  `optionHst(quote, option)` from `calc.ts`. Airtable mirrors it: Quote Options → HST reads Charge HST, then the
  version's Show HST. The customer copy freezes it per option (`CopyTotals.hstCharged`, read through `hstOf()` in
  `copy.ts`; a copy frozen before has none and reads `CustomerCopy.showHst`, now true only when every option charges
  HST), so the link, PDF, email, acceptance add-ons and invoices follow each option. An invoice needs every option on
  the contract to charge HST (`billingKind()`). A contract joining options that differ charges the whole HST only when
  every part does, and re-says each differing part's line HST words against the whole (`rebaseHst()` in
  `contract/model.ts`). Make a change keeps each option's HST from the version it came from. Tested in
  `tests/send.test.ts`, `tests/editor.test.ts` and `tests/scope.test.ts`. **All at once (Albert, same day: "a button
  that can turn all options on or off… with a confirmation modal"):** with two or more options, **Set HST for all
  options…** beside the switch opens a modal (`src/components/editor/HstAll.tsx`) listing each option's HST now and its
  total with HST on and off; **Charge HST on all** / **No HST on any** sets every option and the version's Show HST
  (`setAllHst()`), so an option added after starts the same way; Cancel changes nothing.
- **Swappable material (Albert, 2026-10-16; corrected 2026-10-28).** A Rate Card row can name a
  Material Group and a Default Material (table Install Materials: Name, Group, Cost, Price per unit
  of the job, Active; read only). On the line the material can be swapped for any priced material in
  the group: one line for the customer, named "work · material". **The row's Titan Rate and Total Cost
  are labour only** (2026-10-28, Albert: the picked glue "does not update the unit cost and unit price,
  so it's still showing just the labor"; the 2026-10-16 reading that the row already included the
  default had been subtracting it back out). The line = the row (at the service level, so Premium
  marks up labour only) + the chosen material. A row whose default has no price offers no material.
  Contractor and crew changes keep the material. **The material's own unit cost and price are editable**
  (same day, Albert) in small boxes under the line's: a typed figure is stored as the line's Unit Price /
  Cost Override (labour from the card + the typed material), so Airtable and `calc.ts` are unchanged;
  `materialSplit()` / `setMaterialFigures()`.
  Rules: `rateSnap()` / `setMaterial()` in `src/lib/editor/model.ts`; tested in `tests/editor.test.ts`.
- **Flooring choices (Albert, 2026-11-26; vault `05_decisions/2026-11-26-quote-flooring-choices`).** One option offered in
  up to four floorings, the labour unchanged. Every flooring is a real option underneath, so totals, the Airtable check,
  acceptance (one per Part), the contract, payouts and the payment schedule work as they did: options sharing Quote
  Options → **Choice Group** are one option, the first of them shown first (the lead), and each has one **Choice Line**
  (Quote Lines), its flooring, the only line that differs. `src/lib/editor/choices.ts`: every flooring follows the lead after
  each edit (`syncChoices()`: lines matched in order keep their ids; name, words, Part, scope, level, crew, HST, schedule),
  the square feet and waste are shared (Albert: "shared"), each may be rounded to its own whole boxes (`roundChoices()`),
  and typing new square feet on any flooring puts every flooring on them. **Each flooring priced on its own (same day:
  "we should still be able to edit the pricing as usual on the other options as well separately"):** a flooring opens
  from the list like any option; its flooring line and its price card's lines (`ownLine()`: discount items, the accepted
  price and adjustment, the contractor 10%) are its own, and a shared line edited on any flooring reaches every one (the
  flooring whose shared part changed is the source). The editor shows only the lead's tab ("· 3
  floorings", "from" its lowest) and the list under its lines (`ChoiceList`); "Offer other floorings" on a product line in
  Materials starts one. Copying from a past quote keeps floorings copied together as one under a new key. The send checks
  look at a follower's square feet on its lead. The copy freezes `choiceGroup` and `choiceLabel`; `optionEntries()` counts
  an option once (its number, "Option 2", shared), and the customer's page shows it as one tab with "Choose your
  flooring" (`FlooringChoices`), each flooring's own block under it; a preliminary's headline runs from the lowest low to
  the highest high, each flooring keeping its own range. The Accept panel and the bottom schedule name each flooring
  ("Main floor: Vinyl B"). The email and text fold each into one option (`emailView()`), "N floorings to choose from",
  priced "from" its lowest. Tested in `tests/choices.test.ts` and `tests/accept.test.ts`.
- **Linked materials, wide-plank glue and choices on several installs (Albert, 2026-11-30; vault
  `05_decisions/2026-11-30-quote-wide-plank-glue-and-linked-materials`).** Asked for: "When the hardwood/engineer flooring
  option reaches width 7in+. The installation should always have a glue option… the editor AND the customer screen should
  have some sort of notification or 'popup'"; "the material(s) multiple options should have a select to link to the install
  in question. Changing the install sqft should also adjust the linked material(s) sqft… multiple groups of multiple
  selects"; "If a material type is wrongfully chosen (vinyl in a engineer T&G install) it should flag and/or not allow".
  He chose "Nail + glue assist, same glue", "Every combination, picked per install" and "Block it". All in
  `src/lib/editor/links.ts` (pure) and `choices.ts`; tested in `tests/links.test.ts`, `tests/send.test.ts`, `tests/quick.test.ts`.
  **The link:** Quote Lines → **Install Link** (text, made that day) holds a short key an Install line and its Materials
  lines share; absent on every line saved before. A square-foot Materials line shows an **Install** select of the option's
  linkable installs (`isLinkableInstall()`: square feet of a floor being laid, never subfloor, a stand-alone glue add-on,
  cork, screws or refinishing); `linkMaterial()` puts the material on the install's square feet, and `followInstall()`
  (after every edit, in the editor's `apply`) puts every linked material on the install's new square feet; the material's
  waste stays its own and a whole-boxes rounding stays until the install changes. A new material on an option with exactly
  one install is linked to it when it fits (`autoLink()`); the quick form links its tied material the same way
  (`buildPreliminary()`). The install line says where its square feet flow. Older quotes are not linked on open.
  **Wrong type, blocked:** `installKind()` reads the Rate Card spec (hardwood T&G, any click install, herringbone 3/4" or
  click, vinyl glue-down, tile; every non-herringbone click install lays vinyl, laminate or engineered click since
  2026-12-01, vault `05_decisions/2026-12-01-quote-one-click-install`: the Rate Card's VINYL / LAMINATE - Click rows were
  renamed VINYL / LAMINATE / ENGINEERED - Click, and the quick form's Engineered Click choice links them, still suggesting
  Engineered (Click); ENGINEERED - Click stays active for the quotes that use it) and `floorType()` / `profileOf()` the
  catalogue's **Category** and **Install profile** (Master Flooring Catalogue, read through `productFacts()` with box size
  and **Width (in)**; the picker hands the product's own), else the line's words. `fits()`: solid and engineered hardwood
  on either hardwood T&G install (Albert), never a click plank there; not knowing either side never blocks. The select
  greys out installs that don't fit, a flooring choice that doesn't fit its install's set is refused with a popup, a new
  material that doesn't fit the only install goes in unlinked with a popup, and `linkProblems()` flags a link that slipped
  through and, in `optionProblem()`, stops the send (there from the line's words alone).
  **Wide planks:** `needsGlue()`: solid or engineered hardwood whose catalogue Width (else a width in its words, never a
  thickness like 3/4") is 7 in or more. `glueForWidth()` (after every edit, and once the catalogue facts arrive) moves a
  linked **Nail down** hardwood T&G install (`SOLID / ENGINEERED HARDWOOD - T&G`) to its **(Nail + Glue Assist)** row at the
  same contractor, with the glue already picked on an assist line of the option's floorings, else the row's standard glue
  (the one place "never a default" bends, Albert's pick), and ticks Quote Lines → **Glue By Width** (checkbox, made that day).
  A ticked install whose flooring is no longer wide goes back to Nail down; moving back and forth restores the method as it
  was (glue and typed prices). **The lock** (Albert, same day: "Is there a way to 'lock' the install method… Or what if its a
  full gluedown?"): a method picked by hand (`switchMethod()` drops the tick) is never touched, whatever the width; the line
  shows "Glue set by plank width" or "Method picked by hand · locked to every flooring linked to this install" (`glueChip()`;
  the second wording 2026-12-01, Albert: "it should say… locked to all flooring selections linked"). Since 2026-12-01 a hand switch says its
  dropped keys as undefined (`switchMethod()`), since the editor merges it over the old line and a left-off key kept the
  old mark, and `glueForWidth()` drops a mark on any line no longer on its assist row. The flooring lists show each
  flooring's install behind an (i) (`InstallInfo` in `ChoiceList.tsx`; same day, Albert: "make it more of a hoverable eye
  for the install and then the rates that are attached to this at the moment"): its name, method (`methodLabel()`), glue
  and rate, no total ("You don't have to give the total of the install"). Nothing about the install shows on the row itself, never "Glue assist". **Reset** (Albert, same day: "What about
  'reseting it'"): a hand-picked method shows **Reset to the width rule** (`resetMethod()`), which puts the install back on
  Nail down so the rule decides again, flooring by flooring. **The glue** (Albert, same day: "standard is the bona
  sausage"): with no assist glue picked on the option's floorings, the rule takes the assist group's Bona R850T sausage
  (`STANDARD_ASSIST`, by name). The four hardwood T&G (Nail + Glue Assist) Rate Card rows' Default Material was the plain
  wood glue until later that day, when it was set to the Bona sausage in Airtable (Albert: "yes"; vault
  `05_decisions/2026-11-30-rate-card-assist-default-bona-sausage`), so "(standard)" in the glue lists now agrees. Popups: the editor names the flooring, the
  install, the glue and the change on the install line (`glueNoticesFor()` in `Editor.tsx`); the customer's "Choose your
  flooring" says glue assist is now included, or no longer (`GLUE_ADDED` / `GLUE_REMOVED` in `FlooringChoices.tsx`, from
  the copy's `widthGlue`).
  **Several installs:** each flooring with choices is a slot keyed by its Install Link (`slotOf()`, "" for the one unlinked
  set, which a group with one slot still is); every option of the group holds one choice line per slot and the group is
  every combination (`addChoice(q, lead, line, slot)` copies one option per combination of the other slots;
  `removeAlternative()` drops every combination with a flooring; a slot left with one flooring is ordinary again). A second
  set needs its flooring linked to an install no other set uses (`startProblem()`); at most 4 floorings a slot and
  `MAX_COMBOS` 8 combinations (`addProblem()`), and never the same catalogue product twice in one set. **Which flooring a
  line is** (same day, Albert: the standard material "can be in different lines with different prices as they represent
  different skus"): Quote Lines → **Choice Key** (text, made that day) on each flooring-choice line, the same on that flooring
  in every combination (`altKey()`); a standard material offered twice at two prices is two floorings. Choices made before
  keys get them when their group next changes shape (`keyed()`: with one set, each option its own key). The copy's
  `choiceSlots` carry the key, so the customer's picker tells two same-named floorings apart. "Offer other floorings" shows on any square-foot material, a Rate Card material row as well
  as a catalogue product (same day: "The other flooring options dont have offer other options to pick from here"). `syncChoices()` shares square feet and waste within a slot. **No pricing per combination** (same day, Albert: "i dont need price per flooring. i jsut need to
  set the price rate or keep them at standard. No 'combo' pricing for each flooring option"; "The only combo pricing needed;
  is going with flooring only, stairs only, or both… Or multiple flooring spaces", which is the bundle discount): a
  flooring's line (its rate, or the standard) is set once and `syncChoices()` puts it on every combination with that Choice
  Key; discount items are the whole option's, shared like any line; no accepted price is offered there (`PriceCard`, with a
  button to clear one set before), a new combination starts without one, and one set before goes at the next edit
  (`syncChoices()`; same day: its lock box came up on every change, "Why does this show up every time"). The editor shows each install's floorings under
  its flooring line. **Drag to order, no tick** (Albert, 2026-12-01: "I find it slightly confusing when ticking the 'shown
  first' moves the rows. Can we not make the ordering of the flooring options a 'drag and droppable' instead. and no tick"):
  the top flooring of each install is shown first, and the customer's page lists them in this order (`orderAlternatives()`
  sorts the combinations by each install's order in turn; `orderOptions()` with one install, Recommended passing to the new
  first). Only the ⠿ handle drags, and a click anywhere else on a row opens
  that flooring to edit (same day: "can a larger select box be used for selecting when editing; while the dragging is only on
  the small symbol?"; `pick()` in `ChoiceList.tsx` skips the row's own buttons). A phone gets ↑ and ↓ in place of the handle
  (`phone.css`). The same goes for the one-install list. **A name opens a
  flooring to edit** (2026-12-01: "'selecting' it from the middle words puts it in the 'editable' stage so i can alter
  rates"), wherever it sits: the pick with it and the open one's other floorings, marked **Editing**, and Financials follow
  it. **Financials** lists each install and the flooring open on it, one line each (`picks` on `Financials`, the money
  strip's sheet too), and on any option offered in two or more floorings an (i) beside Calculated total, Discount offered
  and Gross profit gives that figure's range across every pick (`rangeOf`; 2026-12-01, Albert: "a hoverable 'i' next to
  each total… Calcalated ($x---$X) Discounts ($X----$X) Profit ($X-----$X)"). A blended option with floorings on several
  installs is one line with its floorings behind an (i). Staff lists (`staffName()`: the bundle card, the Send card) name
  every flooring an option is offered in, "Name: A + B". **Blended Financials** add up the flooring
  open in the editor for its group, not the group's first (same day: "changing the selected flooring option. The blended
  does not make the change"): the tick stays on the tab, the figures come from the open flooring. There is no list of combinations. The tab
  reads "4 combinations" (`choiceCount()`). The copy's `choiceLabel` joins the floorings ("Oak 7.5in + Vinyl
  X") and `choiceSlots` names each install and its flooring; the customer's page shows one picker per install, each flooring
  with what it adds or takes off against the combination picked.
- **The editor's schedule cards and the HST button (Albert, 2026-12-01; vault
  `05_decisions/2026-12-01-quote-schedule-card-names-hst-button`).** The terms card is **Payment schedule for [option]**
  (it was "Customer and terms"), with no customer strip ("get rid of the item that says customer name… We already have
  information at the top": the header's customer card has it); the combined card is **Combined payment schedule** (it was
  "Combined options"). **HST in two rows with ticks** in the totals under the line items (same day, after a button there: "HST materials is
  one section (it's like one line item), and then HST on labor for the others. The checkbox is on the HST"; vault
  `05_decisions/2026-12-01-quote-hst-two-rows-in-totals`): **HST on materials** ticks or clears every material line's own
  box at once (`setMaterialsHst()`; partly ticked, "2 of 3 lines", when they differ) and **HST on labour and the rest** is
  the option's own HST (`setOptionHst()`); each says what it is charged on and adds (`hstSplit()` in `calc.ts`, the two
  always adding up to the option's HST). **Set HST for all options…** is small grey text under them ("very, very small…
  less prominent"), its confirmation kept but not blue ("Confirmation is always good").
- **Cards never move (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-cards-never-move-details-behind-info`: "NOT
  move the screen or cards. So either it is scrrollable or in an 'i' hover. Keep this rules for all aspects of the app since
  I dont like the un-predicatbility of it moving any cards or apps").** What someone picks or changes never makes a card grow
  or shrink and push the rest around: extra detail goes behind an (i) (`src/components/Info.tsx`, hover, focus or tap, floating
  over the page) or in a box that scrolls, and a name that can be long is one line with the full name on hover. New screens
  follow it; an older screen that moves is fixed when it is next touched. Notices were already popups (`Toast`, 2026-11-29).
- **The customer's conversation (Albert, 2026-10-20).** On the quote page and the editor it is a
  **drawer docked to the right edge**: a tab with the message and photo counts, a click opens a
  panel beside the quote (a wide screen makes room for it, a narrow one is slid over; remembered
  per device; Escape closes). On New quote it is a **card** under the customer once one is picked,
  open; on a wide screen (1200px and up, 2026-10-22) that card sits in a right-hand column beside
  the form and stays in view while the job is priced, by CSS only (`.newq` grid in `globals.css`). Same content: their texts, emails and chats, our replies and sent quotes, and every photo
  they sent in a strip at the top, pinned there while the thread scrolls under it (2026-10-22), so a
  quote is priced from what the customer actually said. Read live
  from GHL each time (`src/lib/quotes/conversation.ts`, a quoter only; the pure reading of GHL's
  message list is `src/lib/conversation/thread.ts`, tested in `tests/conversation.test.ts`),
  stored nowhere (Address arrived reads it too and keeps only the one address it found and a note line), and **read-only: replying stays in GHL** ("Reply in GHL" in the header). **The one exception (Albert, 2026-11-09): a measured quote's follow-up is sent from the Follow up page** (see The app sends measured follow-ups); the drawer itself stays read-only. A reply
  box would mean the app writing to GHL with a token of its own; if it is wanted, it is its own
  decision, and the natural route is Make 4975508, like sending. The whole thread is shown (Albert,
  2026-10-20): workflow, campaign and activity entries too, drawn lighter and labelled Automated,
  never filtered out. An email opens as its subject and a short peek, "Show full email" expands it
  (`emailPeek()`). A voicemail or call recording plays inline and is never in the photo strip (an
  attachment on a call with no extension is a recording, 2026-10-21); a photo opened full size steps
  to the next with the arrow keys, the on-screen arrows or a swipe. Staff only: the pages leave the card out in Customer
  view, and the customer deployment never has it. Pictures are shown straight from GHL's URLs; one
  the browser cannot load falls back to a link.
  **On All quotes (Albert, 2026-12-07: "On the main app screen. I want to be able to pull up conversation from GHL, similar to the edit app screen"):** a speech-bubble button beside each linked row's name (a Conversation button in an open Won or Complete job) opens the same `ConversationDrawer`, as Follow up's rows do; the list reads Quotes → GHL Contact ID for it, and a row with none has no button.
- **Lump sum is the default, always (Albert, 2026-10-22).** The customer sees what the work includes
  and one price for the project, **no line price or breakdown**: counted lines keep their words and
  lose unit price and amount; **every line keeps its quantity** (Albert, 2026-11-04: "For all the PDFs quotes
  and links in the app; no matter what view is sent to the customer. The quantities are always shown"),
  replacing the Install / Removal / Prep / Materials-only rule (`LUMP_QTY_SECTIONS`, removed); the Private
  roll-up row is the one row with no quantity; **a material always keeps its rate** (Albert,
  2026-11-04: "Material Rates in the material section should ALWAYS show the rate; no matter what the form
  the quote is sending in"): lump sum and preliminary too, never its amount, headed Rate in the PDF and, since 2026-11-07, beside the quantity in the quote page's Customer view on a lump sum, which has no Unit price column (`OptionSheet`; checked across breakdown, lump sum, preliminary range and exact price in `tests/send.test.ts`); sections lose their total; the totals
  block shows the price before the discount and the discount (2026-11-03; before that there were no discount
  rows), then price before HST, HST and total with the payment schedule; optional add-ons keep their price, since they are not in it; the
  Private section's roll-up row is not shown at all, its amount being inside the one price. **The
  choice is made when sending**, on a measured quote only (a preliminary is always a lump sum,
  2026-10-27): the Send card offers *Lump sum only* (default) or *Send breakdown*,
  the preview and PDF links follow the choice (`?itemised=1`), and the send writes it to Quote
  Versions → **Itemised Pricing** in the same update as the frozen copy (`pricing: "lump" |
  "itemised"` on the copy; one with neither was frozen before and is itemised). The editor has no
  switch. The quote page's Customer view shows the lump sum unless the version was sent itemised;
  the editor in Customer view does not hide line prices.
- **The Private section (Albert, 2026-10-22).** A section after Other in the editor (Quote Lines →
  Section `Private`, a choice added that day) for costs the customer is billed for but not shown,
  and for cost-only lines. Its lines are priced and counted like any other, in every total, the
  margin and the checks; nothing changes in `calc.ts` or Airtable's formulas. On everything the
  customer gets (page, PDF, email) and in Customer view, the included ones roll up into **one row in
  Other** named by the option (Quote Options → **Private Line Name**, blank = "Additional work") with
  their total and no quantity or unit price, so the customer's lines still add up to the subtotal;
  a private line priced at zero is cost only and never shows at all. Never a hidden amount: the
  customer-copy whitelist in `copy.ts` does the roll-up and `tests/send.test.ts` pins that no
  private description or cost reaches the copy. `PRIVATE_SECTION` / `privateRollup()` in `calc.ts`.
  **It stands apart on staff screens** (Albert, 2026-11-04: "a very small separation so that it is very
  obvious"; then "more greyed out… just a purple LINE… less pop out is okay"): a wider gap above, one thin
  violet line, its header and lines greyed, and a grey PRIVATE tag (`tr.sect.priv`,
  `.priv-tag` in `globals.css`), in the editor and on the quote page.
- **Accepted price (Albert, 2026-10-22; above the list blocked 2026-11-04, see The price card).** Under each option's overview in the editor, **Accepted
  price, before HST** takes the amount the customer agreed to and sets the quote's discount so that
  option lands on it (`setAcceptedPrice()` in `src/lib/editor/model.ts`, tested). The discount is one
  per version (Quote Versions → Discount Rate), so every option follows it; it is worked out from the
  option it was typed on. **Above the list price** (later the same day) the difference goes in as a
  private line, "Accepted price adjustment", which the customer sees as the Private section's one row
  in Other, and the discount is cleared; the line is updated in place and removed again when a price
  at or below the list is typed (rename it and it is an ordinary private line). **$ off** beside the
  box takes the discount in dollars (`setDiscountAmount()`), and **Discount %** in the terms still takes
  a percent. **Discount reason** (Quote Versions → Discount Reason, 2026-10-22) is the customer's
  words for why, printed beside the Discount row on the page and the PDF (`discountLabel()` in
  `copy.ts`); it is part of the frozen copy and the save fingerprint.
- **The price card (Albert, 2026-11-04).** Under each option's totals in the editor, `PriceCard.tsx`
  replaces the accepted price row. **Discount % is gone from the terms** ("so no manual full percentage
  adjustments are available"); a discount is made in the card only.
  - **Discount items, left** ("persistent until removed"): each a Quote Line in the new **Discounts**
    section (`DISCOUNTS_SECTION`), one, flat, priced below zero, so `calc.ts` and Airtable's formulas count
    it with no change. **Dollars only** (Albert, same day: "please only allow for dollar discounts in the
    discounts tab"; a percent is refused, `discountAmountFrom()`). The customer sees each by name as a discount row above the price (`CopyOption.discounts`,
    `discountRows()`; a range names them, "Included in the range"), never as a line; the quote page and
    editor totals list them too. Airtable gets the Section choice by typecast on the first save.
  - **Accepted price, right: three linked boxes**, price before HST, total discount % and margin %
    ("whichever one you edit will update the other 2"). The total discount counts everything off the list
    price, discount items included (`priceSummary()` in `src/lib/pricing/discounts.ts`). Each lands the
    price through `setAcceptedPrice()`, which moves only this option's accepted price discount (below) and
    leaves the discount items where they are. **Never above the price the slider and discounts make (`priceCeiling()`;
    Albert, same day: "lets block it. This means any pricing increases should be added in as private line
    items; or increased rates. The goal is to have less change for mistakes")**: a higher price in any box
    changes nothing and the card says to add a Private line or raise a rate; the 2026-10-22 above-list
    "Accepted price adjustment" line is no longer made (one on an older quote comes off with the next price
    typed, or Reset); the rate now lands to the cent
    (`landingRate()`, eight places). **Master:** while it is set, a change to the service level or the
    discount items keeps the price and moves the rate (`keepAccepted()`). **Reset, or clearing any of the
    three boxes, clears all three** (same day: "deleting one section clears all the other ones… Pressing
    reset should clear all 3 out"): rate 0 and the adjustment line off (`resetAccepted()`), so the price
    reads the slider and the discounts again. The Discount reason moved into the card.
  - **Per option, in dollars (Albert, 2026-11-04: "For accepted price; it should only apply to the selected option
    and not carry over to the other items. Same as the discount section. Only on the selected option"; "discounts are
    dollar line values only. not % by the way").** Below the list price the accepted price is now this option's own
    line in its Discounts section, **"Accepted price discount"** (`ACCEPTED_LINE`, `isAcceptedLine()`), one, flat,
    updated in place, its reason in the line's Client Note (`acceptedReason()` / `setAcceptedReason()`); the customer
    reads it as "Discount · reason" (`acceptedLabel()`), in dollars. Never above the price as it stands
    (`priceCeiling()`, above). Reset clears this option only. **No version Discount Rate is set any more**: a version that has one (saved
    before) keeps it until an accepted price is next set or reset, when `detachVersionDiscount()` hands each option
    its dollars as its own line, with the version's reason, and clears the rate and reason, so no other price moves.
    Discount items take dollars only (`discountAmountFrom()` refuses a percent); the Total discount % box stays, as a way
    to type a price. calc.ts and Airtable's formulas are unchanged (the line is a line). One difference from a rate:
    with HST off and HST on materials only, a dollar discount line does not lower the materials' HST, as discount items
    never did. Tested in `tests/editor.test.ts`, `tests/discounts.test.ts` and `tests/send.test.ts`.
  - **Held, firmly (Albert, 2026-11-04: "Keep this a firm rule. When the accepted price is edited. no other pricing
    adjustments like discounts can move that accepted price number. Meaning the margins and discount % can change there.
    But the value doesnt change").** Every editor change goes through `holdAccepted()` (the editor's `apply`, after
    `settleContractor()`): an option whose accepted price is set, and was not itself just set, reset or cleared
    (`acceptedSig()`), keeps its price before HST to the cent, its accepted price discount taking up whatever moved
    (discount items, the slider, the Contractor level, lines), so only the margin and total discount % change. A change
    that could only be held with a markup was **refused** until 2026-11-21; since then it is held with the private
    adjustment line behind a confirmation (below). A price typed at the price as it stands pins it (a $0 accepted line). The card
    shows **Held** and says what moves instead. This replaces "a slider change that would need a markup resets it".
    Tested in `tests/discounts.test.ts`.
  - **The accepted price is what the customer pays, HST included (Albert, 2026-11-21: "It should be the FINAL value
    they pay, accounting for all labor and material HST if there is any").** The first box is now **Customer pays**,
    labelled with HST, with HST on materials, or no HST, as the option charges it; typed, it goes through
    `setAcceptedTotal()`, which finds the price before HST that lands that total and sets it with `setAcceptedPrice()`,
    so the accepted price discount is still a pre-tax line and calc.ts and Airtable are unchanged. HST rounds to the
    cent, so now and then a total is a cent off every reachable one and the nearest is taken. **What is held is the
    total:** `holdAccepted()` and `keepAccepted()` keep what the customer pays, so turning HST on takes the HST out of
    the price before HST. **Locked whatever it takes, behind a confirmation (Albert, same day: "As long as the price
    stays locked at what was typed. you can adjust the hst and margin as much as needed to account for it. If there
    needs to be a warning modal popout to confirm the change and what has been affected. id much rather have that"):**
    a change that could only be held above the list price (HST turned off, a material losing its HST, a line deleted,
    a bigger discount) is no longer refused. The difference goes in as the private "Accepted price adjustment" line
    (`holdAtPrice()`; the customer reads it in the Private row), the accepted discount stays at $0 with its reason, and
    Reset takes both off. Every option whose HST changed or that needed that markup comes back in `holdAccepted().confirm`
    and the editor applies the change only after **HoldConfirm** (`HoldConfirm.tsx`): per option, what the customer pays
    (locked) and the price before HST, HST, profit and margin now and after, flagged under the 20% minimum. A change the
    accepted discount takes up on its own asks nothing. Refused only when nothing priced is left to hold the price on.
    A price typed in the card still never goes above the list (2026-11-04). The ceiling and the refusal read as totals (`totalCeiling()`, `HoldRefusal.total`);
    the discount % and margin boxes still mean a price before HST. The readout adds HST and Customer pays, and the
    20% minimum's Set button names the total. The Analysis tab's If they accept a price takes the total too
    (`atAcceptedTotal()`). Tested in `tests/discounts.test.ts` and `tests/accepted.test.ts`.
  - **Margin and profit** under the boxes (list price, items, adjustment, price, cost, profit, margin),
    and an **(i)** with the lowest price that keeps the **20% margin minimum** (`MIN_MARGIN_PCT`,
    `priceForMargin()`, rounded up to the cent); under it the card says so and offers to set it. Customer
    view leaves the margin box, the readout and the (i) out. Tested in `tests/discounts.test.ts`.
- **The customer always sees the discount (Albert, 2026-11-03: "All quote links and PDF should show the
  client what the discounts are").** Every customer page (`/c/<token>`, the staff Preview) and every PDF
  shows the discount rows above the price when the version has a discount: itemised as before ("Subtotal
  before discount", then "Discount (10%) · reason" in dollars), a lump sum the same way ("Price before
  discount"), and a preliminary's range as the rate and reason with "Included in the range", never a
  dollar amount, since that would give away the exact price the range hides. It is drawn from the
  frozen copy's totals, which always carried the discount, so links already sent show it too. One rule
  for the page and the PDF: `discountRows()` in `copy.ts`; a long reason wraps in the PDF. The email and
  the text are unchanged: they lead with the price only. Tested in `tests/send.test.ts`.
- **If they accept a price (Albert, 2026-10-22).** The Analysis tab opens with a card where staff type
  the amount the customer agreed to (what they pay, HST included where charged, since 2026-11-21), or a discount %, and see the discount it implies against
  the list price and the cost, profit and margin left, beside the quote as it stands. Analysis only:
  nothing is saved and the quote's discount is not changed; applying it is still an edit. Staff only:
  the server never renders it in Customer view, so cost never reaches that page. Pure maths in
  `src/lib/pricing/accepted.ts` (the same `optionTotals()` as every quote), tested in `tests/accepted.test.ts`.
- **Rooms (Albert, 2026-10-27).** A **Rooms** tab on the quote page, beside Analysis: a manual log of
  what was measured on site, room by room (name, level, laser / Moasure / tape, total square feet,
  linear feet, the floor there now, notes). Two measurements per room, whichever way it was measured:
  its total square feet and, beside it, its linear feet; no length or width (Albert, same day). It is
  kept on the quote, **Quotes → Rooms** (`QUOTE.rooms`,
  JSON written by the app only), so every version shows the same rooms. **A log only:** nothing prices,
  checks or changes a quote from it, and the lines' "Area / room" text is untouched; checking a quote
  against the rooms is a later decision. One **Save rooms** button, `saveRooms()` in
  `src/lib/quotes/rooms.ts` (a writer, Quotes table only), refused if the field changed since the page
  opened, so one person's rooms never overwrite another's; the server cleans what the browser sends.
  Text in the field the app didn't write is shown, never guessed at, and saving replaces it. Staff only:
  Customer view has no tab and the customer deployment never reads it. Pure rules in
  `src/lib/rooms/log.ts`, tested in `tests/rooms.test.ts`.
- **Site sheet (Albert, 2026-10-28).** A **Site sheet** tab on the quote page, beside Rooms, staff only. The PM
  fills the two-page paper **Stair Site Sheet** (v7 since 2026-11-07, below; v6 and v5 sheets still read) on site: what is there (staircases, shape, what is on the
  steps, a tread grid of RSO / LSO / Boxed / 2 side open by 36 / 42 / 48", pie and bullnose by open
  side (LSO / RSO / 2 side open, never boxed), every count box in B1–B8 adding up a count written in parts ("4+3", `sumParts()`, Albert 2026-10-31: "count and write, not mentally add"; Claude adds parts written in one box on the paper), pizza sets as 2-pc and 3-pc counts plus how many of those are 2 side open (2026-10-31; custom = every 2-pc set and any 2 side open, shown on the row; the 2-side-open sets are taken as the 3-piece ones first, so custom pieces are never undercounted; an older stored sheet's single sets count is carried over in `cleanSheet()`),
  landings by size, half moons, stringers (White / Stained; a blank Made of reads as veneer), nosings as a
  staircase default (carpet on now, thickness, depth 4.5" unless written) plus one column per piece (length, a
  depth or thickness only if different, Sand ticked only if kept), railing as one column per run (length, steps / flat /
  wall, curved, pickets ticked or their feet), a metal-bar tick, and optional spindle counts and picket heights, and posts) and box G, what the customer wants. Staff photograph both pages into the
  tab (`/api/sitesheet`, signed in; each photo made a JPEG of at most 2000 px in the browser as it is picked, `preparePhoto()` in `src/lib/sitesheet/photo.ts`: iPhone HEIC through `heic-to`, loaded only for a HEIC, since desktop Chrome can't draw one and the API takes JPEG / PNG / WebP only, 2026-10-31); **Claude reads them** (`src/lib/anthropic/client.ts`,
  model `claude-opus-5-5`, one JSON object in the answer's text, the schema written into the message in `src/lib/sitesheet/prompt.ts` (the model refuses a forced tool call and the structured-output setting refused the sheet's 70 nullable fields), read by `jsonFromText()` and then `cleanSheet()`; server-side fallback on a refusal), the
  photos go on **Quotes → Site Sheet Photos** and what was read on **Quotes → Site Sheet** (JSON, app-written,
  compare-and-swap like Rooms; `src/lib/quotes/sitesheet.ts`). A person checks every field beside the photos
  (uncertain ones are marked) and presses **Save check**. What was read is drawn as the paper sheet (v7) itself, one box for one box
  (Albert, 2026-10-29), each page beside its photo: `src/components/SiteSheetPaper.tsx`, styles scoped under `.ssp`; every bubble, tick
  and box on it is the control for that field, and a code Claude marked unclear is washed yellow. Change the sheet and this copy together. The app works out, never asks: risers = treads + one
  per landing (a half moon counts) + one for the top floor; open sides from the grid; spindles from the railing runs (2 a foot of
  rail with pickets on the steps, 3 a foot on the flat, Albert 2026-10-31, replacing 3 a foot on both from 2026-10-28; with no runs written, 2 a step and 3 a 2-side-open step),
  holed nosings one per flat run with pickets, rail feet split straight / curved (curved priced from "Task: New
  Curved Handrail + Stain"), the on-steps runs added up and flagged when far from ~1.1 ft a tread (or twice that, both sides open), where a written count higher
  wins and a lower one is flagged; picket heights 36 / 39 alternating on the steps, 36 on the flat top; oak at
  about 20 sq ft a box; wall-rail brackets, the first 1 ft in then one every 2 ft; custom pieces (a 2-piece pizza
  set, a 3-piece one that is 2 side open, every 2-side-open bullnose) (`src/lib/sitesheet/derive.ts`). **Build stair options** puts one option per G1
  tick (Not sure or nothing ticked = all four) into the editor's draft for the quote. **The checks never stop it (Albert,
  2026-10-31: "just FYI: this is what we think, but never a restrictor for creating the stair option")**: no Save check
  needed (edits are saved first without marking the sheet checked, and a failed save doesn't stop the build), and an
  option the rules below advise against is still built with a "Not advised" note and never recommended (`buildOptions()` in `src/lib/sitesheet/options.ts`, Stair Items
  found in `ITEM_NAMES` by record id first, then today's name, then old names (2026-10-31: renames in Airtable had unpriced most lines)): sanding only over wood caps (never under carpet; painted wood red-flagged;
  the piano look, white risers and stringers), new caps always with new risers and recommended on a curved or
  spiral stair, vinyl treads and vinyl steps as separate options (no vinyl treads on a curve), square off bullnose a line per
  bullnose, custom pieces in place of the standard one, never on top (Albert, 2026-10-31: a custom corner set or a solid half moon replaces the standard piece; a 2-side-open bullnose is the custom bullnose, and "Bullnose Custom Size" was deleted from Stair Items), a 3 × 6 landing its own item "Landing (3x6)" (two 3 × 3s; another size priced as a 3 × 3 with a note), stringers one per staircase both sides (D3 takes a decimal like 1.5), steps one line per width at the one price, no carpet-removal line ever (it is not charged), stringers white → paint / stain on solid → sand & stain /
  stain on veneer or unknown → oak skin, new spindles and posts replace all plus the ones to add, a pizza set one price
  per turn, the half moon the card's all-in flat rate. An answer with no Stair Item becomes a Stairs line with
  no price and a note, never a guess. Ten such items were added to Stair Items on 2026-10-28 with blank prices for Albert to fill (carpet off the stairs, vinyl treads, vinyl flooring on steps, paint risers white, solid half-moon upgrade, pie step left, custom bullnose upcharge, wall rail bracket, refinish post, stain wood spindles), and two more with sheet v5 (square off bullnose, custom corner turn set upcharge); a blank-priced item is skipped by `getRateCard()`, so each stays an unpriced line until it is priced. Staff review and **Save as new version** in the editor as usual; the
  tab writes no quote line. Tested in `tests/sitesheet.test.ts`. Requote threshold (±5% or $300) is a starting
  point to check against real jobs, not built.
- **Site sheets from CompanyCam, and the Flooring Site Sheet (Albert, 2026-11-03: "build the sheets from companycam into rooms
  and flooring lines. No car check yet. Just the upload of the sheets from companycam. We can choose which one it is").** On a
  quote whose CompanyCam link gives a project, each sheet has a **Draw from CompanyCam image** button (`src/components/CamDraw.tsx`;
  the flooring sheet at the top of the tab). **Both sheets take photos the same three ways (Albert, 2026-11-03: "an option to
  still take a photo, choose photos, or draw from [a CompanyCam] image… Those should be the same"):** Take a photo, Choose photos
  and Draw from CompanyCam image, in one shared row, `src/components/SheetSource.tsx`; an upload says which sheet it is
  (`kind` in the form, `readSiteSheet(…, kind)`), and a flooring sheet read from an upload keeps no CompanyCam source. It opens the job's photos in place
  (`camSheetPhotosAction` → `sheetCamPhotos()` in `src/lib/quotes/sitesheet.ts`, the quote's link read from Airtable, never the
  browser), tagged or described "Site Sheet" ticked first (`looksLikeSheet()`); staff pick the page(s) and it is read as the
  sheet the link sits on. `/api/sitesheet` takes a JSON body `{quoteRecordId, seen, photoIds,
  kind}`; `readFromCompanyCam()` checks each id is a photo on that project (`sheetImages()` in `src/lib/quotes/companycam.ts`) and
  downloads the **plain** copy (no markup, `CamPhoto.plain`): the original, shrunk to 2000 px when it is larger (below). No image
  passes through the browser. A stair read then goes exactly as an upload does. Uploading from the device stays. **What a page
  is checked against, Draw again, Start over (Albert, same day: "a preview of the uploaded photo that it's comparing against";
  "if it's already been drawn, then there should be an option to do it again").** A read keeps, on both sheets' JSON, the
  CompanyCam photos it came from (`cam`) and the names of the copies it attached (`files`, `attachName()`, unique to the
  second); `previewsFor()` in `src/lib/sitesheet/source.ts` (tested in `tests/sitesheet.test.ts`) gives each page this read's
  copy, else the CompanyCam photo (asked of CompanyCam once by `useSheetPreviews()`, never stored), else nothing, and a page
  with nothing takes no column. The stair sheet shows it beside each page; the flooring sheet at the top. A sheet read
  before keeps showing the quote's photos as it did. A failed attach is logged with Airtable's answer. The picker reads
  CompanyCam again every time it opens (it once opened empty on a held answer) and ticks the last draw's photos again.
  **Start over** clears the sheet's field (`clearSheet()`, compare-and-swap, after a confirm); the photos stay. The flooring
  sheet reads left to right like the stair sheet, on its classes (Albert, same day: "the left side is the image itself, the
  middle is the information drawn, and then the right side is the next steps"): photo | paper in `.ss-pair`, then What it
  builds with Build, Save check and Copy rooms in `.ss-result` (first on a narrow screen). **Resolution (same day:
  "how come the resolution on the company cam image is so low?"):** CompanyCam's "web" copy is 400 px. A sheet is read
  from the plain original, turned upright and shrunk to 2000 px JPEG on the server (`fitForReading()` in
  `src/lib/quotes/companycam.ts`, `sharp`); the 400 px copy is a last resort and the result says so (`small`). The preview
  uses the original too. **The Flooring Site
  Sheet** (`quote/sheets/flooring-site-sheet-v1.pdf`; vault `05_decisions/2026-11-03-measured-quote-from-site-sheets`) is read by
  Claude with `src/lib/floorsheet/prompt.ts` into `cleanFloorSheet()` (`src/lib/floorsheet/sheet.ts`), kept on **Quotes → Flooring
  Sheet** (JSON, app-written, compare-and-swap, with the CompanyCam photo ids) and its photos on **Quotes → Flooring Sheet Photos**
  (both made 2026-11-03), with each photo's CompanyCam page and time taken. **It is drawn as the paper sheet itself (Albert,
  2026-11-03: "the sheet should look 1:1 to the copy online. Easier to compare")**: `src/components/FloorSheetPaper.tsx`, the
  printed v1 box for box on the stair copy's `.ssp` styles plus `.fsp`, every bubble, tick and box the control for its field,
  unsure codes washed yellow; change the printed sheet and this copy together. The photo took no column at first (same call: "it could just
  be at the top of the page"): the panel's top line says when it was taken and links **Open image** (a new tab) and **Open in
  CompanyCam**, and **Draw again**. Beside the paper since 2026-11-03, above it on a phone (`src/components/FloorSheetPanel.tsx`): the photo, what it builds, **Save
  check**; **Copy rooms to the Rooms tab** (replaces the Rooms tab through `saveRooms()`, `roomsFromSheet()`); **Build flooring
  options** prices it on the server like a preliminary (`floorOptions()` in `src/lib/quotes/quickOption.ts`: `floorPlan()` makes
  quick-form works, `buildQuickOptions()` prices them, writes nothing) and adds them to the editor's draft as Flooring options. The
  rules, in `floorPlan()` (`src/lib/floorsheet/plan.ts`, tested in `tests/floorsheet.test.ts`): two floors at most, set room by
  room; a room's New floor left blank gets every floor written; a room with both floors makes two options (Floor 1 there, or
  Floor 2), else one option holds both floors; W1 names the material and its install (engineered ¾" and solid take Nail down /
  Nail + glue, blank = nail down, said); W2 blank or Standard = the choice's standard product, Customer supplies = no material line,
  a SKU = that catalogue product by exact SKU (`productsBySku()`), and a SKU not found leaves the line for staff, never the
  standard one; Remove by Floor there now (carpet and laminate / vinyl share "Carpet / Laminate / Vinyl"; tile on plywood and on
  concrete apart); Remove or Disposal blank = the customer does it, no line; baseboards from every room's linear feet, else a third
  of the square feet (said); subfloor over the sq ft written, else every room. Quick Quote Choices are found by record id, then
  name; one switched off has no line and is named. Each option's description lists its floors and rooms. No car check, no send:
  staff review in the editor as usual.
- **The payment schedule (Albert, 2026-10-27: "update the payment structure to be editable").** One
  per version, in the editor's terms: presets **35 / 35 / 30** (the default, stored as nothing, so an
  untouched version's Quote Versions → Payment Schedule stays blank), **25 / 25 / 25 / 25**, **50 / 50**,
  and the **material deposit**; then any stage's name, share, "when" and how it is paid (by e-transfer,
  handed to the PM on site, or not said; since 2026-11-05 also in store, cash at the showroom, cash to the PM on site)
  can be changed, which makes it Custom. The first stage is the
  deposit; the last is always **the balance**, so a schedule always comes to 100%. A share is a percent
  of the total, or of what is left after a material deposit or a fixed amount. **The material deposit**
  is suggested when some priced work carries no HST and there is material: the HST-bearing material
  with its HST (all the material if none carries HST) by e-transfer, the rest 50 / 50 on the first day
  and within 48 hours of completion, handed to the PM on site. The customer's words give the amount and
  how to pay, never why (Albert, same day). Frozen on the copy (`CopyOption.schedule`, `CustomerCopy.paymentSchedule`)
  and drawn on the page, the PDF, the email ("Nothing is final until the deposit is in…") and the staff
  sidebar. Stage amounts are money, so they are in `calc.ts` (`stageAmounts()` / `restageAmounts()` /
  `materialsDeposit()`); the default gives exactly payment1 / payment2 / paymentFinal, and Airtable's
  Payment 1 / 2 / Final stay the default split, so the parity check is unchanged. A send is refused when a
  stage would be negative or the deposit nothing. Rules: `src/lib/pricing/schedule.ts`, tested in
  `tests/schedule.test.ts`.
  **Automatic, by HST (Albert, 2026-11-05: "when there is no HST at all. The suggested payment method should never be
  e-transfer. and only cash… IF there is an HST on materials. then the auto payment plan should go to 'Materials' first.
  Now; if the value of it is lower than the 35% original, we should also include a breakdown in paying the remaining
  balance 'in-store' but implying it is cash").** A version with no schedule of its own follows `autoSchedule()`:
  nothing priced on any option carries HST → **Cash** (35 / 35 / 30, the deposit in cash at the showroom, the rest in
  cash to the PM on site, no e-transfer anywhere); some option bills HST on its material while other work carries none
  → the **material deposit**, reworked: Materials (the HST-bearing material with its HST) by e-transfer, then **Rest of
  the deposit** in store up to 35% of the total (a `topUp` stage: nothing when the material reaches 35%, and then never
  shown, `shownStage()`), then 35% of the total on the first day (an `ofTotal` stage) and the balance, both to the PM on
  site; otherwise 35 / 35 / 30 by e-transfer. Blank still means automatic, so it follows the quote's HST as lines change;
  picking anything else in the editor stores that one, even 35 / 35 / 30 (`scheduleField()` no longer blanks it), and
  **Use it** goes back. The automatic schedule is frozen on the copy like a picked one (`quoteSchedule()` in `copy.ts`).
  The won email, text and accepted page show a two-part deposit as its parts and how to pay each (`depositParts()` /
  `depositSteps()` / `smsDepositHow()` in `plan.ts`), with the letterhead's address for the showroom. Material
  schedules stored before keep their old stages. **Flagged and blocked (same day: "it should FLAG us if the payment plan
  picked goes against the rules for both", then "it will flag and block the send to prevent instructions from being
  wrong"):** `scheduleFlags()` names e-transfer on a quote with no HST, a material-only-HST quote that doesn't start
  with Materials, and a material under 35% of an option with no top-up after it. The editor's schedule shows them, and
  `sendProblems()` refuses the send with them (checked on the options going, with the schedule they would go with), so
  the Send card says Not ready to send until the schedule is fixed. **Override (Albert, 2026-11-26: "Why is this happening? … Can we clarify
  why and have an override if we want to"; vault `05_decisions/2026-11-26-quote-hst-rule-override`):** each break now
  names its option(s) and the reason (`ruleBreaks()`), and a schedule can be kept anyway (`PaymentSchedule.override`,
  stored with it): `scheduleFlags()` then raises nothing and the send goes. The editor shows "Kept against the HST rule,
  on purpose" with an Undo. Picking a preset starts fresh without it. **The combined schedule is never checked (same day: "the combination option
  is the biggest override option for combination only"):** automatic, it follows the rules; picked or typed by hand, the
  pick is the override, so `sendProblems()` doesn't look at it and the editor only notes what it goes against
  (`pickIsOverride` on `ScheduleEditor`). Each option's own schedule keeps the rule and its Keep button. **Where they sit (Albert, same day, layout C "in the current aesthetic"):** the option's terms
  and schedule open expanded in the main column; Combined options is a closed dropdown under them (`CombinedPlan`, a
  dashed card; it was in the sidebar for an hour, then "lets put the combined below the main area"), the editor's money
  card leaves out the payment schedule (`hideSchedule` on `Financials`), and a schedule's rows stack when it is narrow (a container query on `.sched`). **A two-part deposit
  (layout A):** on the customer's page, a first stage followed by top-ups (`depositSplit()`) shows as one outlined
  Deposit with its total and each part's payment method (`DepositParts`), in the bottom schedule card, the Accept panel
  and an option's own schedule.
- **The bundle discount (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-bundle-discount`: "if the client
  picks the two options, what bulk discount can be applied to the overall project"; "something more granular and
  assignable; like specifics, and anything falling out of that is to the default option"; "Set dollar amount but manually
  set. never auto set"; "No combined discount for Preliminaries"; "Bundle Discount is good").** Quote Versions → **Bundle
  Discount** (JSON, `bundleField()` / `cleanBundle()` in `src/lib/pricing/bundle.ts`): `any`, the default for any two or more
  Parts, and `rules`, specific combinations of two or more Parts, each optionally locked to one option per Part (`pins`,
  Part to option id). Dollars only, typed by hand, blank = no rule. **Exactly one applies, never stacked** (`bundleFor()`):
  the rule covering the most Parts the picks fully cover, a locked one before an unlocked one, then the larger; a specific
  rule wins even when smaller than the default, $0 included; nothing fits = the default. Set in its own **Bundle discount**
  card (`BundleCard.tsx` with `BundleRules.tsx`; Albert, same day: "put the combination discount as a separate card", vault
  `05_decisions/2026-11-30-quote-bundle-discount-own-card`), right under Combined options, shown with two or more Parts, an
  orange frame and a header saying what is set, previewed on its own ticks (`PartPicks`, shared with Combined options) with
  the margin before and after. Combined options' total and schedule still take it off; the blended Financials take it off when the ticks span two or more spaces. A locked option's id follows an
  autosave or a new version (`renameBundle()` in `renameIds()`, and `carryOut()` after new options are made). **The copy**
  freezes it (`copyBundle()`, `CustomerCopy.bundle`) on a measured quote only, with two or more Parts sent, keeping only the
  rules whose Parts and locked options were sent and the locked options' names. **The money** is calc.ts's `bundleMoney()`:
  shared over the options taken by price before HST, the last priced one taking the rounding, each share working as a
  discount item (13% off the HST on an option charging HST on everything, nothing off materials-only HST); `withBundle()`
  puts it in `AcceptedTotals.bundle`. **On acceptance** `buildAcceptance()` takes it from the copy (`copyBundleOn()`), each
  pick keeps its share (`AcceptedPick.bundle` → `ContractItem.bundle`) and the schedule is worked out on the lower total.
  The contract's view (`contractView()`) shows it as a "Bundle discount" discount row (every option's own discount rows are
  kept too, where only the first option's were before) and drops the rules; **Make a change** turns each share into a
  "Bundle discount" line in that option's Discounts section and clears the change's rules, so nothing comes off twice.
  **The customer** (`offeredBundle()`: a measured copy still choosing, two or more Parts): a note above the options
  (`bundleNote()`), "Save $X when you add …" under each price (`nextStep()` / `optionStepWords()`), the Bundle discount row
  and "Add … and save $X" in the Accept panel and the schedule at the end, the note on the PDF, one line under the email's
  cards (`bundleEmailLine()`); the text says nothing. Tested in `tests/bundle.test.ts`.
- **Fewer presets; cash follows the option (Albert, 2026-11-30; vault
  `05_decisions/2026-11-30-quote-schedule-presets-trimmed-cash-automatic`: "Can we get rid: 35/35/30 (cash), 25/25/25/25,
  50/50, 100% paid in full. Cash wording selections should be auto applied when the option is already cash/or not").** The
  editor offers `OFFERED_PRESETS` only: 35 / 35 / 30, Material deposit, Paid on completion (and Custom). The retired presets
  stay in `PRESETS` so a saved schedule still reads; the dropdown names one "no longer offered". **Cash is no preset**:
  `payFollowsHst()` in `src/lib/pricing/schedule.ts` puts the pay words on whatever schedule an option has, from `isCash()`
  (something priced, nothing priced carrying HST; `cashFromFacts()` on a copy's frozen facts): cash = the deposit (first
  payment and its top-ups) in cash at the showroom, every later payment in cash to the PM on site, "in store" kept after the
  deposit; not cash = the cash words back to the preset's own for that payment, else e-transfer for the deposit and the PM
  on site after it. A lone payment due on completion counts as a later one. **The last payment in cash is due "Upon project
  completion"** (`CASH_FINAL_WHEN`; Albert, same day: "The last payment wording 'if cash' should be 'upon project
  completion'"; vault `05_decisions/2026-11-30-quote-cash-final-upon-completion`), swapped back to "Within 48 hours of
  completion" when the option isn't cash; a typed "when" is kept. An `override` schedule is left alone. A saved
  `preset: "cash"` reads as 35 / 35 / 30. Every reader goes through it (`optionPlan()`, `combinedPlan()`, `acceptPlan()`,
  `scheduleFor()`), so the editor, page, PDF, email and acceptance agree; the automatic no-HST schedule is 35 / 35 / 30 with
  the cash words. `ScheduleEditor` takes `cash` and offers each payment only `payChoices(cash)`. Copies already frozen are
  unchanged. Tested in `tests/schedule.test.ts`.
- **A schedule per option, the combined schedule, and a final 20% (Albert, 2026-11-26; vault
  `05_decisions/2026-11-26-quote-schedule-per-option-and-combined`).** Each option has its own schedule (Quote Options →
  **Payment Schedule**, JSON; blank = the version's Payment Schedule, which a version saved before then holds for every
  option, else `autoSchedule()` on that option alone: `optionSchedule()` in `copy.ts`). Editing one option's schedule
  (`setOptionSchedule()`) never changes another: a version still on one shared schedule first hands it to each other
  option as its own. The **combined schedule** sits in the version's Payment Schedule field under `combined`
  (`versionScheduleField()` / `cleanCombined()`), set in the editor's **Combined options** card below the terms, past a
  "Not for this option" divider, where staff tick one option per Part as the customer would. It is used when two or more
  options are accepted together, worked out on the ones chosen (`acceptPlan()` / `acceptStages()` in `schedule.ts`, used by
  both `buildAcceptance()` and the Accept panel): blank = `autoFromFacts()` on them, the material of all of them together
  against their total together. The copy freezes each option's `plan` and `planFacts` and the version's `combinedPlan`; a
  copy frozen before then accepts the old way. **The material deposit** now ends with an `upTo` stage: the second payment
  brings what is paid to 80%, rounded to the nearest $50 (`SECOND_ROUND` in `calc.ts`), and the final takes the rest, so
  35 / 45 / 20 with a small material and nothing second when the material passes 80%. **Rounding (same day, "rounding for others should also happen. It especially helps if it is all cash"):**
  every schedule has `round` (50 on every preset and on anything read by `cleanSchedule()`): `restageAmounts()` rounds each
  share, percent-of-total or up-to stage between the deposit (the first stage and its top-ups) and the final, never a fixed
  amount or the material, and the final takes the rest. A schedule frozen on a copy sent before then has no `round` and
  stays exact. **Typed dollars (same day: "let us also edit the dollar values too; each edit should adjust the rest. and
  clearing or 0 means reset"):** in `ScheduleEditor` a payment's dollar figure makes it a fixed amount, keeping what it was
  in `reset`; clearing a percent or dollar figure, or typing 0, puts `reset` back. **Stairs never count as material (same day: "should never take into
  account the stairs material"):** every schedule reader takes an option's lines through `scheduleLines()` in `scope.ts`,
  which marks every line of a stairs option `notMaterial`; `materialsDeposit()` and `suggestsMaterialDeposit()` skip those. **On the customer's page** the
  schedule shows once at the bottom (`scheduleAtEnd`): in the Accept panel, else `PlanAtEnd` with a pick per Part. The
  accepted page, a change, the PDF and the email keep each option's schedule. Tested in `tests/combined.test.ts`.
- **Acceptance (Albert, 2026-10-27: "it is always best to have an accept step").** Only a **measured**
  version out with the customer and still good (Sent, not past Valid Until, not superseded, not a change)
  can be accepted; a preliminary is an estimate. **On the customer's link** an Accept panel under the
  quote: pick the option, tick any optional add-ons (they join at exactly the price shown, HST on the
  ones that carry it), see the total and deposit follow, tick the **Project Expectations**, type their name.
  The Project Expectations come from Albert's Word doc ("pull from the file every turn to create the
  PDF"): Make's "Project Expectations → PDF" saves each new version of it as a row of **Terms Versions**
  (Name, Modified At, PDF, Source File Id; read only, never edited), and the newest row is the one a
  customer agrees to today, named by the day it was saved ("updated October 27, 2026"). The customer's
  link serves it at `/c/<token>/Titan-Flooring-Project-Expectations.pdf`, fetched fresh from Airtable's
  file host (the attachment address expires): once accepted, the version agreed to. The Accept carries the
  row it showed, and a newer one since means "reload and review them" (`src/lib/accept/live.ts`,
  `src/lib/accept/terms.ts`). **In
  store**, staff press **Accept with customer** on the quote page, which opens the same link with
  `?store=1` on the tablet, where a drawn signature is also taken (an SVG path in a 1000 × 300 box,
  printed on the PDF). **For them**, staff may record a yes in writing (a signed paper, an email) with a
  reason saying where it is. The record (Quote Versions → **Acceptance**, JSON; **Accepted Option**;
  **Accepted At**) holds who, when, how, the option, the add-ons, the totals, the schedule on the accepted
  total, the Project Expectations row and its date, and the signature; the version becomes **Accepted** and the quote's
  **Contract Version** points at it; other sent versions are Superseded. Then the **hand-off**: the GHL
  opportunity to **2. Project Won** and status **won** in one request (GHL's won workflow fires on either:
  Make 3710214 makes the Notion project and posts to WhatsApp), valued at the **accepted total with HST**
  (Notion's Value Approx and balance owing are tracked against it), through Make 4975508's `link` route
  (`buildWon()` in `src/lib/link/ghlRequest.ts`; the stage is found by name, `wonStageId()`); then the
  **acceptance email** (the stamped accepted PDF and the Project Expectations attached; the one deposit
  request: the amount, "e-transfer to `QUOTE_ETRANSFER_EMAIL` and put Q-1234 in the message"; the PM sets
  the date) and the text. **One text with everything (Albert, 2026-11-22: "put the instructions into SMS form and send it out
  for the deposit and payment schedule. This could be one SMS altogether along with the link to the accepted quote
  details. Email is the same"):** the text gives the deposit and how to pay it, then the schedule one line a stage
  (`smsSchedule()` in `src/lib/send/plan.ts`, the email's stages and notes, GSM-7), then the link; the email and the text
  both go whenever the quote has an email address and a phone number, whatever the quote first went out by.
  **What a material deposit is for (Albert, 2026-11-22: "If it is for material deposit. It should say 'For purchasing
  of the Flooring material before delivery' or something similar"):** `MATERIAL_PURPOSE` in `src/lib/pricing/schedule.ts`,
  "for purchasing your flooring material before delivery", on the deposit lines (`depositSteps()`), the text
  (`smsDepositHow()`, its own sentence after how to pay), the sent email's schedule words (`paymentWords()`) and the
  note under a Materials stage still on the preset's words (`stageNote()`); typed words and `MATERIAL_FIRST_WHEN` stay.
  This amends "the customer's words give the amount and how to pay, never why" above for the material only; HST is still never the reason given. GHL's own on-win deposit text is switched
  off when this goes live. The yes is written first and stands whatever happens after: a failed hand-off
  is kept on the record and staff **Retry** it; **Cancel acceptance** (with a reason) sets the version
  Lost and the opportunity lost and leaves the Notion project to a person. The customer's link then shows
  the accepted copy (`acceptedCopy()`: the one option, ticked add-ons as Added), the deposit and how to
  pay, and the stamped PDF. **One switch:** Quote Settings → **Online Acceptance**. Ticked is the go-live;
  unticked turns the Accept panel, the "press Accept" line in the email and the staff Accept card off at
  once, with no redeploy (read within a minute; anything that can't be read reads as off). Also off until
  Terms Versions has a PDF and `QUOTE_ETRANSFER_EMAIL`, `QUOTE_ACCEPT_KEY` and `QUOTE_STAFF_URL` are set. Rules: `src/lib/accept/plan.ts`; carried out by
  `src/lib/accept/record.ts`; tested in `tests/accept.test.ts`.
- **Scopes: flooring and stairs on one quote (Albert, 2026-10-28: "For stair quotes, generally I like to
  keep them separate from the flooring quote. Basically, just create it as an option").** One opportunity
  still has one quote. Each option is **Flooring** or **Stairs** (Quote Options → **Scope**; blank = worked
  out from the lines, Stairs when every priced line is a stair line, `optionScope()` in
  `src/lib/quotes/scope.ts`; the editor's Scope picker sets it; site-sheet options are Stairs). The copy
  freezes it (`CopyOption.scope`, flooring options first) and the page, PDF and email group and label by it.
  A customer accepts **at most one option of each scope** (`pickProblem()`), and the picks become one
  contract: totals added, one schedule restaged on the whole (`frozenStages()`), one Won value, the
  Acceptance record's `picks` and Accepted Option listing both, and `acceptedCopy()` joining them into
  one option (same-name sections together). **Make a change** joins them into one live option, so a change
  stays one option. A preliminary shows each scope's price on its own (`scopeLeads()`: one option's range,
  or "from" the lowest of several). Recommended is one per scope. With both scopes on a quote, the option tabs (quote page and editor) are grouped Flooring | Stairs under small headings (`scopeGroups()`, 2026-10-30). Stairs start their own row under Flooring (2026-10-31). In the editor each scope is a row with its label in a fixed column, and **+ Add option** / **+ From quick form** are their own column on the right behind a light rule (Albert, 2026-11-01), stacked under the tabs on a phone. **Analysis compares each scope apart** (Albert, 2026-11-01: "Analysis should split flooring and stairs comparisons as well"): Options side by side and Where the options differ once per scope, the best figure and "differs" only among like options; one scope reads as before. **The editor's layout is option C (Albert, 2026-11-01: "less AI slop looking, more refined and ease of use"; chosen from three mockups):** Save / Discard (or Save as the next draft) in a header that stays at the top; options in one panel; each work section a block ending in "+ Add to …"; margin under the line total (the card figure is the box's placeholder, spelled out only once typed over or marked up; unit cost went back to its own column beside Unit price the same day, Albert: "Can unit cost and price be on different row"); the sidebar holds the money and a short Customer and terms card whose **Edit terms** opens the full terms (`details#ed-terms`) under the option. Display only: no money, save or Airtable change. Styles under "Editor, option C" in `globals.css`. **Option C is the whole app's look (Albert, 2026-11-01: "match all the screens… so the app stays consistent throughout"):** the quote page uses the editor's header (`.ed-head`, Edit quote at the right) and options panel (`.ed-tabs`, with Rooms / Site sheet / Payouts (2026-11-04) / Photos / Analysis in an `.ed-tools` column), and the "Option C across the whole app" block at the end of `globals.css` sets cards, card headings, buttons, tabs and line tables everywhere. New screens use these classes rather than new ones. **Totals sit at the bottom of the option's lines** (Albert, 2026-11-01: "the totals should be at the bottom for intuitiveness"), right-aligned like an invoice (`.ov-foot`), on the quote page and in the editor (where Accepted price sits under them); Notes / Exclusions follow full width. A stairs option from an older version is
  carried by copying it into a new version; no cross-version picking. Tested in `tests/scope.test.ts`.
- **Won outside the app (Albert, 2026-11-26; vault `05_decisions/2026-11-26-quote-won-outside-app-links-project`).** A
  quote never accepted in the app (won in GHL or the store; Make 3710214 made the Notion project) takes its opportunity's
  PP number and Notion page on open (`refreshFromGhl()`), only when the opportunity's status is won and it is the only
  quote holding that opportunity (`wonOutside()` in `src/lib/link/refresh.ts`). Tested in `tests/refresh.test.ts`.
- **Won (2026-10-27).** When an accepted quote opens, it reads its opportunity for the PP number and the
  Notion page Make 3710214 writes back after making the project (opportunity fields
  `OPP_FIELDS.projectNumber` and `ACCEPT_FIELDS.notionProjectUrl`), fills them in (blanks only; a PP
  number is never overwritten) and the accepted version becomes **Won**. It keeps looking until it has both (Notion page links are notion.so, notion.site or app.notion.com). Any linked quote without a CompanyCam link copies the opportunity's (2026-10-27: a quote started in the app and never booked has none of its own). All quotes files a quote under
  **Accepted** (yes, no PP number yet) or **Won** (has one). Rule: `projectPickup()` in `src/lib/link/refresh.ts`.
- **Editing a change is marked (Albert, 2026-10-31: "make it a little bit more obvious").** The editor of a change
  carries an amber band pinned to the top ("Accepted quote · Change N", whose accepted quote it is, and the
  difference against the contract with HST), an amber rule down the page edge, and **Save change N** as its save
  button. Display only (`.change-band` in `globals.css`).
- **Changes after acceptance (Albert, 2026-10-27: "verbal, sent for record").** **Taken as accepted (Albert, 2026-11-23):** the change's email, text and page say
  "These are the changes we talked through together, so we'll go ahead with them. If anything doesn't look
  right, let your project manager know right away and we'll sort it out." (`CHANGE_ACCEPTED_WORDS` in `src/lib/change/diff.ts`). The accepted version
  stays frozen. **Make a change** on the contract version starts a new version of the same quote,
  numbered (Quote Versions → **Change No** 1, 2, …): only the accepted option, its ticked add-ons now part
  of the work, the others gone, and a schedule where every agreed stage keeps its dollars and the final
  payment takes the difference (`fixedSchedule()`). Staff edit it as usual; the editor shows how far it
  moves the contract's total. **One change open at a time (2026-10-28):** Make a change reopens a draft change instead of starting
  another, and numbers count only sent changes (`changeSlot()` in `savePlan.ts`). A change and the accepted
  version are never copied by **Save as new version** (`newVersionRefusal()`; the editor hides it): a copy would
  go out as a fresh quote to accept. Sending it freezes a **What changed since <date>** block on its copy
  (`src/lib/change/diff.ts`: lines added, removed and changed, matched by section and wording; line amounts
  only on an itemised quote) and the customer gets the full updated quote with that box at the top, on
  the page, the PDF, the email and the text: no good-until date, nothing to accept or approve, no
  follow-up tag. It becomes the quote's Contract Version, older changes are superseded, the accepted link
  points at it, and GHL's value follows the new total with HST (`buildContract()`). The Project
  Expectations are to say (Albert rewords the doc before go-live) that a change agreed in person or by
  phone is confirmed by this updated quote.
  **Swap option (Albert, 2026-10-30: "sent for record is fine, accepted version only").** A customer who
  changes their mind about which option they took (the other stairs) gets it as a change: on a draft change
  the editor offers the accepted version's other options of the same scope as a pick (`swapSource()`, found
  by following Supersedes back to the acceptance, `acceptedVersionOf()` in `load.ts`), included lines only.
  The change's lines that came from that pick are ticked to come out (matched by section and wording,
  `swapMatches()`; staff untick or tick), the new option's lines come in as new lines at the prices quoted,
  in place (`swapOption()`), and the option takes the new name, or the new pick's part of a joined name. A
  final payment that would go below nothing is shown before the swap (`swapPreview()`) and still refused at
  send. Nothing new for the customer: the What changed box lists the lines out and in. Rules in
  `src/lib/change/swap.ts`; screen `src/components/editor/SwapOption.tsx`.
  Tested in `tests/change.test.ts`.
- **The contract is a list of pointers (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-contract-from-any-version`).**
  Quotes → **Contract** (JSON, app-written) holds what the customer has: one item per option, each pointing at an
  option on some version's frozen copy (version, place in the copy, Quote Options record, name, scope, the add-ons
  taken with it, how and when it got there), with the totals and the payment schedule on the whole. Nothing is merged
  when stored; `contractView()` in `src/lib/contract/model.ts` joins the items into one copy whenever it is needed
  (`acceptedCopy()` is that view of one acceptance). Written only by `src/lib/accept/record.ts` (acceptance; cleared on
  cancel) and `src/lib/quotes/send.ts` (a change sent), pinned by the boundary test; read through `loadContract()` in
  `src/lib/quotes/contract.ts` by Make a change, the change's What changed and invoices / receipts. A quote accepted
  before the field has it blank and reads the same contract from Contract Version (`legacyContract()`), so nothing was
  backfilled. **Contract Version is still written** (the newest version on the contract): the Accepted card, Make a
  change and the billing card are keyed on it. **Step 1 of three, no visible change.** Next: a Part on each option
  (a fixed dropdown; one option per Part) and swapping any option from any version into the contract (step 2); then
  accepting a still-open Part on a later version's link, the schedule restaged on the whole with what Notion's Master
  Payments Log shows received counted toward it (step 3). Tested in `tests/scope.test.ts`.
- **Parts and Not offered (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-one-working-quote`).** Each
  option may have a **Part** (Quote Options → Part: Main floor, Upstairs, Basement, Main stairs, Basement stairs;
  `PARTS` in `src/lib/quotes/scope.ts`). Options in one Part are alternatives: the customer accepts at most one per
  Part (`pickProblem()`, up to six in one acceptance), and Recommended is one per Part. No Part = the option's scope
  stands for it (`partKey()` / `partOf()`), so a quote from before Parts still takes one flooring and one stairs
  option; a Part with no Scope set gives the scope (a stairs Part is Stairs). What an option covers in detail goes in
  its description. The copy freezes it (`CopyOption.part`), and the Accept panels group by it (`partKeys()` /
  `partWords()`). **Not offered** (Quote Options → Not Offered) keeps an option on the quote and off what is sent:
  never sent (Albert, 2026-10-31: "as a safeguard, not even an option"): shown greyed and unselectable on the Send card, dropped by `chooseOptions()` even when a send names it (and refused by `sendProblems()`), a grey struck-through tab labelled Not offered and a note above the option.
  Both join the editor's option only when set (absent, never null or false), so drafts saved before them keep their
  fingerprint. Tested in `tests/scope.test.ts`.
  **The option a quote opens on (Albert, 2026-11-20: "When something is 'not offered' can we ensure only the next
  'open' option is selected as default? rather than the first one on the list"):** the quote page, the editor (on
  load, after Discard and after deleting an option) and Analysis's accepted price open on `firstOpenOption()` in
  `src/lib/quotes/scope.ts`: the first offered option in tab order (flooring, then stairs), else the first tab.
  A link with `?opt=` still opens that option, offered or not. Tested in `tests/scope.test.ts`.
  **Areas, split by scope (Albert, 2026-12-17; vault `05_decisions/2026-12-17-quote-parts-are-areas-scope-splits`: "Shouldn't
  there just be one space per area. Not Categorized / Main Floor / Basement / Upper Floor. And the flooring and stair
  separation brings the options").** The editor's select is now **Area**: Not categorized, Main floor, Upper floor,
  Basement (`AREAS`; Upper floor reaches Airtable by typecast). An area never sets the scope. Options sharing an area AND
  a scope are alternatives, so the customer takes at most one flooring and one stairs option per area: their space,
  `partKey()` / `partOf()` via `spaceKey()`, is the area for flooring ("Main floor") and the area's stairs for stairs
  ("Main stairs", "Upper stairs", "Basement stairs"); no area is the scope alone, as before. Values saved before read as
  areas and keep the scope they implied (`areaOf()`, `PARTS`): Main stairs and Basement stairs are Main floor and Basement
  on a stairs option with the same space as before, Upstairs is Upper floor (its space renamed; a bundle rule naming it
  is read that way in `cleanBundle()`). Changing an old stairs Part's area sets Stairs on the option so it stays stairs.
  On the customer's link the Accept panel and the schedule at the bottom put each area in one box (`AreaBox.tsx`,
  `areaGroups()`), its Flooring and Stairs questions inside, "No main floor stairs for now" as each way out; unsorted
  options come after, as before. Tested in `tests/scope.test.ts`, `tests/bundle.test.ts`.
- **One working quote (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-one-working-quote`).** Staff work on
  one quote and its options; versions are the send history. **No Save as new version button**: a Draft saves in place;
  a sent version's editor saves **as the next draft** (`saveAsNewVersion()`, every option carried over, the basis picked
  beside the button), and only one ordinary draft exists per quote (`workingDraft()` in `savePlan.ts`): the editor of a
  sent version redirects to it (`workingDraftOf()` in `load.ts`), and a save that would make a second one is refused.
  On a conflict (Airtable changed under a draft) the banner offers "Save mine as the next draft", which supersedes the
  other. All quotes lists versions newest first only: the By origin view and "from vN" labels are gone (a change keeps
  "Change N"). This supersedes the 2026-10-28 branching and By origin notes above; changes after acceptance are unchanged.
- **Put on contract, swap from any version, schedule restaged (Albert, 2026-10-30; step 2 of the contract).** Swap
  option on a change offers options of the **same Part** (`partKey()`) from the accepted version and the quote's other
  ordinary versions, newest first (`otherVersionsOf()` in `load.ts`, at most four), each shown once (`sameOption()`:
  name and included lines) and labelled with its version; this replaces "accepted version only" above. **Put on
  contract** on the quote page, on an option not on the contract in a Part the contract covers (`loadContract()`;
  a joined change counts as both scopes), opens the change (Make a change, or the one already open) at
  `/q/<change>/edit?swap=<option id>`, with that option chosen in Swap option. **A change restages the schedule on
  the whole** (`restagedSchedule()` in `src/lib/pricing/schedule.ts`: shares stay shares, a material deposit the
  material, a fixed amount its amount, the last stage the balance), replacing `fixedSchedule()`'s "difference on the
  final payment" for new changes; the change email, PDF and text say what was already paid counts toward it (the
  invoice or receipt shows it). A joined change option takes no Part. Not built (step 3): a Part not on the contract
  offered for acceptance on a later link.
- **What an option can add follows its scope (Albert, 2026-10-30: "For stairs, the only options should be from stair
  items. And the select options should be from the category there"; Stair Items stay their own table, not folded into
  the Rate Card).** `addChoices()` in `src/lib/editor/stairGroups.ts`: a **Stairs** option's Add work is Staircase (the
  builder), one button per Stair Item Category in work order (read from the card, so a new category shows itself),
  Typed line (a manual Stairs line) and Private, whose picker offers Stair Items and typed lines only (`stairsOnly` on
  the Picker); a **Flooring** option gets every work section but Stairs. A section's inline + Add follows the same rule.
  Lines already on an option are untouched. Tested in `tests/stairGroups.test.ts`.
  **Every category present, its add on its heading (Albert, 2026-11-04: "The sections in the stairs should all be
  PRESENT; even when empty. On each section's header, or right under it, should be the add button… it shows up right
  where they picked the item").** In the editor a Stairs option always shows Stairs and Private; Stairs lists every
  category the card offers or a line has, in work order, then Other (typed lines), each heading with its own add
  (`stairSections()`), and, until 2026-11-06, **+ Build a staircase** right under the Stairs header (removed that day, Albert: "You can take away the 'build staircase' option"; the builder is no longer reached from a stairs option). Private's add sits right under its
  header. A stairs option has no Add work bar at the bottom; a flooring option keeps it, unchanged. The quote page and
  customer copy are unchanged (empty groups never show there).
- **After the first acceptance, everything is for the record (Albert, 2026-10-31; vault
  `05_decisions/2026-10-31-quote-changes-for-record`).** The customer accepts once, for the project; every change after
  that is sent for the record with nothing to pick or accept, new work included. This reverses step 3 as built the
  same morning (offers accepted on a change's link, titan-desk PR 107, reverted). On a change the first option is the
  project as agreed and always goes; new work (a basement, an extra) goes on it or as another option after it, with
  or without a Part (`changeProblems()` in `send/plan.ts` refuses only a new option for a Part the customer already
  has, from `contractParts()`). Sending **joins the change's options into one** (`joinChange()` in
  `src/lib/contract/model.ts`: totals added, the version's schedule restaged on the whole), so the page, PDF, email,
  What changed, the contract, GHL's value and invoices see one project, and Make a change later brings back every
  option that change sent. **The options stay apart (Albert, 2026-10-31, later: "all options should stay separate. If it is a
  different option, then in all emails and forms, it will remain separate").** The money is still one contract (one
  total, one schedule, one Won value, one invoice), but `contractView()` no longer merges same-name sections across
  options: each option's sections carry its index (`CopySection.part`) and the joined option lists them in
  `CopyOption.parts` (name, description, price before HST, add-ons taken included). The page, the PDF (and so the
  invoice or receipt) and the change email draw each as its own part ("Your project", Part 1, Part 2…, each with its
  price), through `partGroups()` in `send/copy.ts`; the HST-on-materials band is drawn once, on the last Materials
  section, over all of them. **Make a change** keeps every option the contract has as its own option (`makeChange()`
  in `save.ts`), never one "A + B" option. That replaces the first-option rule above: `changeProblems()` now
  refuses a change that leaves any offered option unticked (it would drop off the contract unseen; remove it in the
  editor instead) and two options for the same Part. A change frozen before this keeps its merged look until a new
  change is sent. Tested in `tests/change.test.ts` and `tests/scope.test.ts`. The change copy carries **what has been paid** (`CopyChange.paid`, read from the Master
  Payments Log at send, null when unreadable), shown as Paid so far and Left to pay (`paidLeft()` in
  `src/lib/change/diff.ts`). The guard is a habit: a change goes out only after the customer's yes in person or by
  phone. Tested in `tests/change.test.ts`.
- **Invoices and receipts (Albert, 2026-10-30).** One numbered document per won project, on its contract
  version (the accepted one or its latest change): an **invoice** (INV-82571, INV-82572…) when the contract charges
  HST on every line, a **receipt** (R-10245, R-10246…) when HST is on part of it (the floor material) or none
  (`billingKind()` in `src/lib/billing/doc.ts`). The numbers come from Airtable: tables **Invoices** and
  **Receipts**, an autonumber Seq and a Number formula (INV- & 82570 + Seq; R- & 10244 + Seq), one row per quote,
  created the first time the document is exported, so a number is never chosen by the app, shared or reused; never
  delete a row. Each export refreshes the row's **Snapshot** (JSON): the contract as accepted (`contractCopy()`), the
  payments read that day from Notion's **Master Payments Log** (rows whose Projects is the quote's Notion project;
  date, amount, form of payment, reference; never the sender's name, message or notes), the HST number
  (`QUOTE_COMPANY_HST`, read again for these documents only) and the PP number. The PDF is the quote's drawing
  titled and numbered as the document, payments received and the balance owing in place of the schedule
  (`billingPdf()`); an overpayment shows as a credit. With HST on the materials only, the HST and "Materials with HST" are rows at the end of the Materials section and every other section heading says NO HST (Albert, same day: less confusion); the Materials section is singled out with a blue bar, HST APPLIES and a tinted band, its lines lose the "plus HST" note, and the totals drop the HST row (later the same day). **Email to customer** attaches it (the second email allowed an
  attachment), served from the customer's link at `/c/<token>/Invoice-INV-82571.pdf` from the Snapshot only. Staff
  card on the quote page (`BillingCard`); writer `src/lib/quotes/billing.ts`. Customer documents only: Lightspeed
  stays the sale of record and the A/R, and nothing posts to QuickBooks or Lightspeed. Tested in
  `tests/billing.test.ts`.
- **Statement until paid in full, then Receipt (Albert, 2026-11-28; vault
  `05_decisions/2026-11-28-quote-statement-until-paid-then-receipt`: "call it a statement until paid in full, then
  receipt.").** The R- document is titled **Statement** while the balance it shows is anything above nothing, and
  **Receipt** once it is paid in full (an overpayment, credit shown or not, counts as paid). `docTitle()` in
  `src/lib/billing/doc.ts` decides it from the totals the document shows; a balance not known (the payments couldn't
  be read) is a Statement. The title shows in the PDF heading and its number label, the billing email (subject,
  eyebrow, button), the final payment request that attaches it and the quote page's card. The R- number and the file
  name (`Receipt-R-….pdf`, `kindTitle()`) don't change, so a link the customer already has keeps working. The invoice
  (INV-) is always an Invoice.
- **How the documents go out, and the payment text (Albert, 2026-11-28; vault
  `05_decisions/2026-11-28-quote-billing-documents-how-they-go-out` and
  `05_decisions/2026-11-28-quote-payment-text-totals-and-references`).**
  - **Statement and receipt (R-) projects.**
    - A payment request goes as a text first, with no link. Request payment opens with Text ticked and Email unticked,
      and the automatic reminder sends a text only.
    - An email is manual and carries the document as a link only, never attached (`attach: false` on
      `paymentRequestEmailMessage()` / `billingEmailMessage()`). A final request exports the statement only when the
      email is ticked.
    - The quote page's card emails a statement or receipt as a link, "only when the customer asks".
  - **Invoice (INV-) projects:** text and email, the invoice linked in both and attached to the email, as before.
  - **Which kind a project is:** `billingKind()` on the contract's copy (`requestDocKind()` for the card's defaults).
  - **The text** (second, final and the final-when-we-finish reminder; `paymentRequestSmsMessage()`) is the greeting
    and one line on where the project is, then:
    - "Total bill";
    - "Total paid so far" with the number of payments;
    - "Total owing now" with how to pay it (`payShort()`), or "Owing when we finish" on the reminder.
  - **The PDF** reads as a sum: the contract total, each payment taken off with its date and method, total paid, then
    the balance. E-transfer references show on an invoice only.
- **Deposit reminders and paid on completion (Albert, 2026-11-28; vault
  `05_decisions/2026-11-28-quote-deposit-reminders-and-paid-on-completion`).**
  - **The deposit reminder** goes from the hourly payments run (`runPaymentReminders()`, rule `depositReminderFor()` in
    `src/lib/projects/request.ts`), as the office, while the deposit isn't all in the Master Payments Log and the job
    hasn't started. Like the other reminders it is a text only on a statement project, text and email on an invoice
    project, and test until Settings turns requests on.
    - The acceptance message is the first ask, so there is no two-day reminder (Albert, same day, option 3; vault
      `05_decisions/2026-11-28-quote-deposit-reminder-option-3`).
    - **7 days before the start:** a reminder once the Confirmed Start Date is 7 days away or less, skipped when the
      acceptance or an earlier reminder already landed inside that week.
    - **5 days after acceptance:** a reminder only for a job with no Confirmed Start Date yet, and only for an
      acceptance in the last 14 days, so old jobs are never chased.
    - Two reminders at most.
    - Logged as kind `deposit` on Quotes → Payment Requests.
    - The deposit is the first stage plus the top-ups after it (`depositStageCount()`, `depositParts()`).
  - **A second-payment request** that finds the deposit still owing says "your deposit and second payment are due now"
    (`depositToo`).
  - **Won rows** show "Deposit not in · $…" until the deposit is in or the job starts.
  - **Paid on completion:** a contract whose first payment is due on completion (`onCompletionPlan()`: the first
    stage's "when" says completion) gets no automatic payment message at all: no deposit, second or ready reminder.
    - The buttons still work.
    - Its rows say "Paid on completion".
    - On Complete, with a balance, the follow-up comes due 30 days after the end ("Follow up from …", then "Follow up: a
      month since the end"; `completionFollowUp()`). Albert: payment from building managers clears in 1 to 2 months;
      2026-12-01: "make it 1 month and applies to amica in practice" (was 60 days).
    - **The "Paid on completion" plan** (editor's payment schedule, `PRESETS.completion`): one stage, "Payment in full",
      within 48 hours of completion, the balance, nothing up front. `paidOnCompletion()` in
      `src/lib/pricing/schedule.ts` is the one test, used by the reminders above and by the customer's words.
    - **Customer wording for a contract with no deposit:**
      - the sent quote's steps and payment words ("Nothing is due until the work is done", no "Send the deposit");
      - the accept panel's note ("Nothing is due today. Payment is due when the work is done.");
      - the acceptance email ("Due on completion", no deposit steps);
      - the acceptance text ("Nothing is due today: payment in full of $… is due within 48 hours of completion");
      - the accepted page ("Due on completion").
      The stage's own wording is as the preset has it. A quote whose material carries HST is still flagged against the
      material-deposit rule; keep the plan with the schedule's override.
- **The HST flips after a number was issued (Albert, 2026-10-31,** replacing "ask Albert before a second number":
  "the old invoice is considered void… continue creating a receipt", then the same day: "a fluid switch, back and
  forth. Whatever we email through, we'll include. Whatever we don't, stay in the background"). Each kind keeps one
  number on file and the contract's HST decides which is current (`billingPlan()` in `src/lib/billing/doc.ts`):
  exporting reuses this kind's number or issues one; every **emailed** document of the other kind is marked void on its
  Snapshot (`voided`: when, who, replaced by) with a Log line, and its PDF at the customer's old link is drawn with a
  VOID band naming the replacement, while the current one lists "Replaces INV-… (void)" in its header. One never
  emailed is left alone in the background and the customer route won't serve it. Flipping back makes the old number
  current again (its `voided` is cleared, Log says so). Rows are never deleted. The card says what will be voided,
  restored or kept in the background before anyone presses the button. The staff download is the current kind's.
- **An overpayment can read as Paid in full (Albert, 2026-10-31: "in case it backfires on us, I would rather it be
  paid in full").** On an overpaid project the card offers **Show the $… credit on the PDF**, off by default; the choice
  is kept on the document's Snapshot (`creditShown`; missing on older ones, which showed the credit). Off, the PDF lists
  no payment amounts, only "Payment received in full, with thanks" and Paid in full $0.00, and the email drops "Paid so
  far" (`shownTotals()`). Staff still see the real credit on the card.
- **Photos (Albert, 2026-10-30: "display all those photos with their proper timestamps and descriptions,
  mirroring company cam itself").** A **Photos** tab on the quote page, beside Site sheet, staff only, on a quote
  whose CompanyCam link (Quotes → CompanyCam URL, `https://app.companycam.com/projects/<id>`, Make 3453735's
  `project_url`) gives a project id (`projectIdOf()`). Opening the tab reads the project and every photo on it live
  (`src/lib/quotes/companycam.ts`, up to 600, 50 a page), stored nowhere, and lays them out like CompanyCam's timeline:
  by Toronto day, newest first, each with the time taken (else uploaded), who took it, its description and any tags
  CompanyCam includes; a search over those; a viewer with arrows, keys and swipe. A photo's marked-up copy is shown
  when it has one. Read-only: nothing is written to CompanyCam, Airtable or GHL. Each photo keeps its web-size URL so
  a later step can hand stair and measurement photos to Claude (site sheets since 2026-11-03, through the Site sheet
  tab's From CompanyCam, below; measurement photos are not built). Pure reading in `src/lib/companycam/photos.ts`, tested
  in `tests/companycam.test.ts`; screen `src/components/CompanyCamPhotos.tsx`.
- **Payout cards (Albert, 2026-11-04: "we have to also send the contractor a payout form… select the final sent options
  and summarize for the labor-only portions of each line item… multiple payout cards since there may be different
  contractors for each line item… easily check for those said items, add any new lines, edit payout rates; etc. and quickly
  push this to the companycam so it is shareable with the other photos").** A **Payouts** tab on the quote page, staff
  only (it shows what we pay; never in Customer view). **Final options** are ticked: the accepted picks on the accepted
  version, every offered option on a change, else the recommended ones (`defaultOptionIds()`). **Build cards** makes one
  card per contractor (Quote Lines → Contractor, matched without case; lines with none on an unnamed card) from those
  options' lines (`payoutCandidates()` / `groupCards()` in `src/lib/payout/cards.ts`). Chosen by Albert the same day:
  Install, Stairs, Removal, Prep and Disposal lines start **ticked**; Delivery, Other, Private and unsorted lines are
  listed **unticked**; Materials, Discounts and Exclusions never appear; an add-on counts only when the customer took it.
  **The rate starts at our labour cost** (`labourRate()`): a Rate Card line pays the row's **Labor Cost**, only
  (Albert, 2026-11-22: "Simply ONLY use the rate card's labor cost for labor payouts"; a blank Labor Cost leaves the rate
  to type, a row since switched off falls back to the line's cost), **unless the line's cost was typed over** (Albert,
  2026-12-11: "the payout values use the rate card values; even though there is an override… draw from the overrides";
  vault `05_decisions/2026-12-11-payout-cards-use-typed-cost`): then the typed method cost, the glue left out
  (`rateOverride()`: Cost Override less Material Unit Cost; a glue line typed before the split, or typed back to the
  card's cost, keeps the Labor Cost; a whole-line cost counts only on a line with no glue); a Stair Item pays its
  Labor Cost without its Material Cost (a line snapped before 2026-10-31 already holds labour only; `getRateCard()` now
  carries `labourCost` on Stair Items); anything else pays the line's cost (override, then snap); a typed whole-line
  cost is spread over the quantity. The quantity is the line's own, **without waste**. Staff tick and untick, retype
  quantity, unit, words and rate (a changed rate shows "was $…" and goes back on a click), add a typed line, move a line
  to another card, add or remove cards, and write a note. **Possible double** (Albert, 2026-12-11: "there has been times
  when we accidently double up on multiple payouts to one card… a simple flag if you see multiple of the same items with
  similar quantities"): ticked lines on one card with the same words (any case or punctuation), quantities within 10%
  or 1 unit, and no different area or unit are shaded and the card says so (`duplicateLines()`); a flag only, never a
  block on Mark final. **One card per person** (Albert, 2026-12-11: "There should never be 2 sections of the same
  contractor name. Changing the contractor name on the top of the section should automatically merge it with the top
  most one"; vault `05_decisions/2026-12-11-payout-one-card-per-contractor`): `mergeSamePerson()` folds named cards that
  are the same person (Titan Team row, else the name) into the topmost (its id and place, the lower cards' lines after
  its own, notes joined, push history kept), run by `setPayeeMerged()` on a pick and by `linkCards()` as cards open or
  are built; unnamed cards stay apart. On save `cleanPayouts()` keeps a push the browser moved only when it is one
  already stored. Money is `payoutAmount()` / `payoutTotal()` in `calc.ts`
  (quantity × rate to the cent; ticked lines only). Kept on **Quotes → Payouts** (JSON, app-written, compare-and-swap
  like Rooms; `savePayouts()` in `src/lib/quotes/payouts.ts`), so every version shows the same cards; **Build cards
  again** replaces the lines and keeps each contractor's push history. **Push to CompanyCam** (saved cards only, a named
  contractor and every ticked line with words, quantity and rate, `pushProblem()`) draws the card as a JPEG in the
  browser from the saved card (`src/components/payoutImage.ts`, from `cardSheet()`: contractor, customer, site, date,
  PP / Q number, the lines, the total, the note, "Labour only"), posts it to `/api/payout` (signed in; a route because
  the picture is larger than a server action takes), which uploads it to **Quotes → Payout Cards** (attachments, every
  push kept) and hands that file's Airtable address to CompanyCam as a new photo on the quote's own project, tagged
  **Payout**, described "Payout card: <contractor>, $… labour (PP-…)". The push is recorded on the card (when, who, total,
  a signature of what it showed, `pushState()`), so the card says when it went and whether it changed since; **Push
  again** adds a new photo, never replaces one. **One click (2026-11-05):** with unsaved changes the button reads
  **Save and push** and saves the cards first (the same compare-and-swap save), then pushes the card as saved. Preview shows the picture with Download. Not done (Albert, same day: "not
  now"): Notion's Project Costs lines stay by hand. Tested in `tests/payout.test.ts`; screen `src/components/PayoutCards.tsx`.
  **Stairs contractor, and flooring and stairs apart (Albert, 2026-11-17: "stairs option should be able to CHANGE the
  payout easily through a whole select; since it is always one contractor that does it. But the printout or the export
  should separate sections for flooring; or stairs. But provide a total altogether").** Each card line keeps the scope of
  its option (`scope`, from `optionScope()`; absent on older cards and typed lines, read as Stairs for a Stairs-section
  line, else Flooring, `lineScope()`). The tab lists each stairs option on the cards under **Stairs contractor** with one
  select (`stairsOptions()`); a pick moves every line of that option onto that contractor's card (`assignOption()`: their
  card by name, else an unnamed card holding only that option is named, else a new card; a card left empty with no push
  or note is dropped). A card with ticked lines of both scopes reads "Flooring $… · Stairs $… · Total $…" and its
  picture (`cardSheet()`) groups Flooring then Stairs, each ending on its subtotal, with "Total payout, flooring and
  stairs"; a one-scope card prints as before. The card's push signature is unchanged by this. **Typed payout receivers
  (same day, Albert: "Payouts should be fluid; and new contractor sections can be created and named manually. This is
  until the rate card items with included contractors are more finalized… having the option to type our own payout
  receiver is a good backup"):** **+ New contractor** (was + Add card) asks for a name and adds that card (`addCard()`,
  trimmed, 80 characters); a line's **Move…** and the Stairs contractor select end with **+ New contractor…**, which
  asks for a name and moves the line, or the whole staircase, to that name's card, made if missing (`moveLineTo()`,
  `assignOption()`; names match without case). A card's name stays a free text box with the Rate Card's contractors only
  suggested.
- **One contractor name, picked from Titan Team (Albert, 2026-11-28: "Can we have a unified naming; and only a drop down
  to choose so it less error-prone for the linking?", "Match them to Notion names from now on", and "Without the create on
  the payout card"; vault `05_decisions/2026-11-28-one-contractor-name-titan-team-dropdown`).** The Notion Titan Team
  **Name** is the one name for a contractor; the Rate Card's Contractor choices in Airtable are spelled the same ("All", a
  rate for anyone, aside). On the Payouts tab who a card is for is a select of Titan Team people (`payeeList()` in
  `src/lib/payout/team.ts`: active first, then the rest; rows whose only roles are Sales, Project Manager, Videographer or
  Editor, and a row called None, left out), read through `src/lib/notion/team.ts` (one query, nothing written). The same
  list is in a line's Move…, the Stairs contractor pick and **+ Card for…** at the foot; there is no typed name any more
  (the 2026-11-17 typed payout receivers are gone) and no create on the payout card. A card keeps the person's Titan Team
  row as `memberId`, so Mark final links by id (`findPayee()`: id, else exactly one Name, else exactly one Old Card Name,
  which Titan Team keeps only as the old name on cards saved before, e.g. HIEN, TITAN, Tony; the column was Rate Card Name
  until 2026-11-28, when Albert asked for the Rate Card to match Notion and it was renamed and emptied of names Name
  already covers; the app reads either column name). Cards built from the Rate Card
  or saved before are linked as the tab opens (`linkCards()`): a card never marked final takes the Titan Team Name, one
  already final keeps the name it went out with; the tab then reads as unsaved and Mark final saves first. A card whose
  name matches nobody says so and can't be marked final until someone is picked. The tab names any Rate Card contractor
  Titan Team doesn't spell the same (`unmatchedRateNames()`). Crews compare without case (`sameCrew()` in
  `src/lib/editor/model.ts`), so options holding "ROY" keep their crew when the Rate Card says "Roy". **Bins per bin
  company (Albert, 2026-11-28: "Duplicate the existing Bin options to these on Airtable… The default to use on the quick
  quotes is APS"; vault `05_decisions/2026-11-28-bin-companies-on-the-rate-card`):** the three Disposal: Bin rows have one
  copy each for John - APS Disposal, Bayview Bin, In The Bin and Orion Waste (Needs Review, Copied From the Titan
  Flooring Inc. row), and the quick form's bin choices use APS's rows. A crew is labour only (`crewWork()`): Disposal and
  Delivery are never moved by a crew and their contractors are never offered as crews. Tested in `tests/payout.test.ts`
  and `tests/editor.test.ts`.
- **A new contractor is picked on the quote (Albert, 2026-11-28: "The 'New contractor' technically should come from the
  quoting side", then "Go with A. What this does is once it saves it creates the Titan Team Row and Selects in Airtable
  with the copied rates from the line item. If the row is a 'Needs Review' then the rate card shall continue to update he
  rates from whichever the source of the row is"; vault `05_decisions/2026-11-28-new-contractor-from-the-quote`).** In the
  editor, a Rate Card line's Contractor select and the option's Crew select list the card's contractors, then **Someone
  else** (Titan Team people with no row for the work, from `loadPayees()`; since the same day only Active rows whose Role
  fits the work, `fitsWork()` / `rolesForWork()` in `src/lib/payout/team.ts`: Disposal → Bin Disposal, Delivery →
  Delivery, other labour and a crew → Subcontractor or GC; Albert: "only ACTIVE people… consider if they're a
  subcontractor, disposal"; vault `05_decisions/2026-11-28-someone-else-active-and-by-role`), then **+ New contractor…** (a name, asked in
  `src/components/editor/NewContractor.tsx`). A person with no row takes the line as it is (`setNewContractor()`: same
  price, cost and source row, `newContractor` set); a new crew does the same for every line there is a choice of
  (`setCrew(..., copy = true)`; shared rows stay). Nothing is made until the quote saves: `saveDraft()` and
  `saveAsNewVersion()` call `makeNewContractors()` (`src/lib/quotes/newContractor.ts`, rules pure in
  `src/lib/catalog/contractorCopy.ts`) before planning the writes: each person's Notion Titan Team row (the one by that Name,
  else a new one: the Role their lines' work fits, Active; `ensurePayee()` in `src/lib/notion/team.ts`), then one Rate Card copy per
  source row and person (`createContractorRow()`: the work, unit, rates, costs, minimum, waste, default material and
  wording copied; Contractor = the name, added as a choice by typecast; Active ticked; Import Status Needs Review; **Copied
  From** the source; a note saying where it came from), unless the card already has that work for that person, then the
  lines point at their rows. Repeating a save makes nothing twice. While a copy is Needs Review the Airtable automation
  "Rate Card: Needs Review copies follow their source" (`wflMwEdNAVTW7lEIH`) keeps its Rate, Labor Cost, Material Cost,
  Min Charge, Default Waste and UoM on the source's; set it to OK to give the person their own rates. An autosave that
  made rows reloads the card. Stair Items have no contractor, so this is Rate Card lines only. The payout card still only
  picks. Tested in `tests/editor.test.ts` and `tests/boundary.test.ts`.
- **Two contractors on different days: Crew Schedule (Albert, 2026-12-02; vault
  `05_decisions/2026-12-02-crew-schedule-two-contractors`).** Notion **Crew Schedule** (under Project Preparation; data
  source `DS.crewSchedule`): Project (two-way, shows as Crew Schedule on Titan Projects), Contractor (Titan Team), Dates
  (range), Work. A row is added only when the contractors' days differ. Titan Projects' Confirmed Start Date and Project
  End Date stay the whole project's span. `runProjectWeek()` queries it (read only; `tests/boundary.test.ts`), and
  `datesFor()` / `ownJob()` in `src/lib/projectWeek/model.ts` give an installer their own start and end (first start to
  last end over their rows), else the project's: the page's day and week grouping, the snapshot (so What's new, the
  "moved" line and the 3-day heads-up are per installer) and when a job leaves their list. Unchanged, by decision: Ready
  to be paid waits for the project's end ("After the whole project ends"); customer texts, deposit and payment
  reminders and Won/Complete use the project dates ("No, project dates only"). `crewProblems()` puts a row for someone
  not in Contractor, or outside the project's dates, in the run's notes. A failed read falls back to project dates.
  Tested in `tests/projectWeek.test.ts`.
- **Create Notion project before acceptance (Albert, 2026-12-30: "This will allow to create the project and link the PP
  without accepting the project. The project can be marked as such"; vault
  `05_decisions/2026-12-30-quote-create-notion-project-before-acceptance`).** In the ⋯ menu beside Create CompanyCam +
  folder (a phone: the Job card), while the quote is on a GHL contact, has no project and isn't accepted. It needs the
  quote's GHL opportunity. `createEarlyProject()` in `src/lib/quotes/earlyProject.ts` looks in Titan Projects for that
  Opportunity ID first and links the one it finds (a project added by hand), else makes the row with what Make 3710214
  puts on one. Street and city go on only when the site is Confirmed; contractors only when one option is offered.
  **Early = Quotes → Notion Project URL set, Project Number blank.** A saved PP number means won everywhere (lists,
  payments, follow-ups, address), so the early one is read from Notion on open and only shown
  (`earlyProjectNumber`); searching by PP finds the quote only once it is accepted. **Notion → Titan Projects → Quote
  Acceptance** (select, needed before the button works): Not accepted yet, then Accepted; blank on a project made the
  normal way. **On acceptance** Make 3710214 finds the project by Opportunity ID and makes no second one. The next time the
  quote opens, it takes the PP number from its own page, becomes Won, and Notion gets Accepted, the accepted total and
  the accepted version's link (`acceptedOnProject()`, again on a later open if Notion was down). Make's WhatsApp win post
  and the "(PP-…)" name on the CompanyCam project sit on its new-project route, so an early project skips both until
  that scenario has a route for it. A lost quote's early project stays in Notion; Delete quote trashes it. Once a card is
  priced, Mark final works before acceptance too, since the project is there. Rules `src/lib/projects/early.ts`, Notion
  `src/lib/notion/projectCreate.ts`; tests `tests/earlyProject.test.ts`.
- **A won job's Notion project is filled from the quote (Albert, 2026-12-06; vault
  `05_decisions/2026-12-06-quote-app-fills-won-notion-project`, amended by
  `05_decisions/2026-12-06-change-order-contractor-swap-updates-notion`).** "I think its better to have the app provide
  the information since more of it is controlled from the app." Make 3710214 still makes the Titan Projects row (PP
  number, GHL write-back, WhatsApp post, CompanyCam). Each time a won quote with a contract is opened, after the page has
  drawn, the app fills from the contract: Contractor (the people on Install, Moulding, Stairs, Removal and Prep lines),
  Assign Disposal and Assign Delivery (Disposal and Delivery lines; one person each, the first, with a log note when
  there are more), Project Type (Flooring, Stairs or Both from the options' scopes), Street Address, City, Quote Link and
  CompanyCam Link. **Only if empty** (Albert: "only if empty"). Names are matched to Titan Team rows as the payout cards
  match them; a name that isn't exactly one Titan Team person is left empty and logged. **A sent change** (Albert: "yes
  update notion too") also replaces Contractor, Assign Disposal or Assign Delivery when the change moved those people and
  Notion still holds exactly the contract's previous people; someone set by hand in Notion stays. The open-time fill is
  skipped on a send so the two never race. Rules `src/lib/projects/wonFill.ts`, the Notion read and write
  `src/lib/notion/projectFill.ts`, the wiring `src/lib/quotes/wonFill.ts`. A job won outside the app (no contract) is
  not filled. Not in the nightly run: it has no one signed in to read the contract.
- **Installer Project Week (Albert, 2026-11-24; vault `05_decisions/2026-11-24-installer-project-week-boards`).** The
  payout card's **Mark final** (it was Push to CompanyCam) keeps the picture on Quotes → Payout Cards, then
  `syncCardToProjectCosts()` (`src/lib/notion/projectCosts.ts`) writes the card to Notion **Project Costs**: one Labor line
  per card, found by `quote-card:<quote>/<card>` in Notes, Assigned To the Titan Team person whose **Name** (else **Old Card Name**, 2026-11-28) is the
  card's contractor (exactly one, or nothing is written), Calculated (1/3) ticked, the picture on the page. Marked final
  again, the line's Cost updates and a dated entry (old to new, new picture) is appended; refused once Paid Out Date or
  Paid Reference is set; a hand-typed line is never touched. Nothing goes to CompanyCam any more (a share link showed every
  installer's pay). Then `runProjectWeek()` (`src/lib/projectWeek/run.ts`, rules pure in `model.ts`) rebuilds that
  installer's **Project Week page** under Contractor Boards (each page published by hand once): every upcoming job they are in Contractor for (from today on, and jobs still running; next Monday to Sunday until Albert, 2026-11-25: "All upcoming jobs"). **Automatic sends (Albert, 2026-11-25; vault `05_decisions/2026-11-25-project-week-auto-sends`):** Friday 3 pm Toronto, everyone with upcoming jobs and something new since their last live text (or a first text); and an hourly 3-day heads-up, 8 am to 7 pm, only when a job in the next 3 days was added, removed, moved or re-addressed, once a day per person. Both from Vercel's cron since 2026-12-13 (`quote/vercel.json`: `GET /api/project-week?scope=weekly` at `5 19,20 * * 5` UTC, `?scope=headsup` at `35 12-23 * * *`, `CRON_SECRET`; vault `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`), because GitHub Actions ran them about once a day at random hours; `.github/workflows/quote-project-week.yml` is now a manual Run button only (secrets `QUOTE_STAFF_URL`, `QUOTE_PROJECT_WEEK_KEY`); each live scheduled text is first claimed in the Titan Ledger for that person and day (`project_week.friday_text` / `project_week.headsup_text`, vault `05_decisions/2026-12-13-scheduled-send-guards-in-ledger`), so a repeated cron delivery sends nothing twice, and a ledger outage sends anyway; the run checks the clock itself; test phone until `QUOTE_PROJECT_WEEK_SEND` is live. QA Dispatch stays Sunday 10 am, on purpose two days apart
  (customer first name, address, phone, type, CCAM Share Link, else, once `QUOTE_PROJECT_WEEK_EMBED` is `on`, the
  project's CompanyCam embed feed (`embedFeedFor()`; the Photos tab's Embed feed link is for testing it logged out), else
  "scope link coming", their payout or Pending, their card
  picture), the week's total, and **Ready to be paid** (their Calculated, unpaid lines on ended projects, on hold while they
  have an open work order there). Never another installer's job or pay; a line assigned to someone not on the job is left
  off every page. Rebuilt nightly (Vercel cron) and after a card goes final; it texts nobody. The **Send Project Week**
  button (Project Preparation) and **Send my week** (Titan Team row) call `/api/project-week` (key-gated), which rebuilds
  and texts the link through the QA dispatch's Make 5030370 on the person's **Project Week Channels** (its own Titan
  Team column, apart from Dispatch Channels, Albert 2026-11-24; empty = no text; Email, also 2026-11-24, goes from info@
  through 5030370's Outlook route to the Titan Team Email, subject "Your project week, <dates>"), to the test phone until
  `QUOTE_PROJECT_WEEK_SEND` is `live`. Tested in `tests/projectWeek.test.ts`.
- **Job photos for installers (Albert, 2026-11-25: "can the quote app host the photos and share it all with its own
  link", "include descriptions"; vault `05_decisions/2026-11-25-installer-photo-gallery`).** CompanyCam's embed feed shows
  twelve photos and sends the rest to a CompanyCam login, so the app hosts its own page instead: `/g/<project id>-<HMAC>`
  on the customer deployment (Albert chose it over the staff app, which holds the write tokens). Every photo on the job's
  CompanyCam project, newest day first, each with its description and time, tap for full size; read live each open,
  stored nowhere, images loaded from CompanyCam's own addresses. Nothing is hidden ("share it all"). The Project Week run
  signs the link with `QUOTE_GALLERY_KEY` (the same value on both deployments; changing it turns every link off) from the
  Titan Projects row's CompanyCam Link and the customer address `QUOTE_CUSTOMER_URL`. Scope link order: a pasted CCAM
  Share Link, else this gallery, else the embed feed when `QUOTE_PROJECT_WEEK_EMBED` is `on`. Files:
  `src/lib/gallery/token.ts`, `src/lib/gallery/load.ts`, `src/app/g/[token]/page.tsx`; rule 2d.
- **Special Instructions for installers (Albert, 2026-12-09/10; vault `05_decisions/2026-12-10-project-week-special-instructions`,
  amended `2026-12-10-special-instructions-panel`).** Staff flag what an installer must know as they work the job; nothing
  is pulled in automatically. Three sources, all in Quotes → Installer Instructions (JSON, `src/lib/instructions/model.ts`,
  written only by `saveInstructions()` in `src/lib/quotes/payouts.ts`, compare-and-swap): a note per line of the accepted
  scope (keyed by section, description and room, so a rebuilt contract keeps it; a note whose line has gone still shows),
  manual items, and CompanyCam photo pins. The Instructions tab (`SpecialInstructions.tsx`) edits all three; the Photos
  tab's "Pin for installer" adds a pin; a photo tagged `installer` in CompanyCam is pinned for everyone. Line notes are not
  in the editor: an accepted version can't be saved there, and these change after the sale. Shared by default; a manual
  item or pin can name one Titan Team installer, and only they see it. On Project Week: a closed toggle after Work,
  "Special instructions (N)", grouped Quote / Photos / Manual, word for word, no author or date, hidden when N is 0; the
  pinned photos uploaded to the page (full size when small enough, else web). The text adds "N jobs have special
  instructions. Check your page." and never the words. A change shows in What changed and the SMS's What's new (a seventh
  snapshot slot; a snapshot from before has none and never reads as a change). No automatic text. Never on the customer
  copy, `/c/`, `/g/` (`tests/boundary.test.ts`). The run reads each week job's CompanyCam photos with the key-gated
  `instructionPhotosFor()` / `instructionPhotoJpeg()` in `src/lib/quotes/companycam.ts`, called only from run.ts.
- **Pinned photos go first in the job gallery (Albert, 2026-12-10; vault `05_decisions/2026-12-10-pinned-photos-first-in-gallery`,
  amending the bullet above: "First in the gallery", "App gallery when pinned", "One pointer line").** Pinned photos are no
  longer uploaded to the Project Week page (`instructionPhotoJpeg()` is gone; the run never downloads them). The gallery
  link carries the installer's own pins, signed with the project: `/g/<project>~<photo>.<photo>-<sig>`, HMAC over
  `gallery:<project>:<sorted ids>` (no pins: `gallery:<project>`, so every link made before still works), at most 50,
  `galleryRef()` in `src/lib/gallery/token.ts`; the proxy's pattern matches. The gallery shows "Read this first" at the
  top: the link's pins and any photo tagged `installer`, with their notes, in CompanyCam's order (`readFirst()` in
  `src/lib/companycam/photos.ts`), then "All photos" by day without them. On the page, when an installer has photos to
  read first, Scope photos is that signed app gallery even over a pasted CCAM Share Link (`BoardJob.photoLink`, set in
  run.ts); no pins and no tags: unchanged. In the Special instructions toggle the Photos group is one linked line,
  "N photos to read first, at the top of your job photos" (`photoPointer()`), counted as 1 in the toggle's N.
- **Special instructions: capture as you go, review on one screen (Albert, 2026-12-10; vault
  `05_decisions/2026-12-10-special-instructions-capture-then-review`, amending the two bullets above: "Pics -> quote ->
  Payout -/ Special Instructions -> Send").** (1) Quote Lines → Installer Note (`LINE.installerNote`, staff only, any
  line, copied forward with the line like Cost source; never in `lib/send/`, boundary test): the editor's "Installer note"
  box. After acceptance `contractInstallerNotes()` in `src/lib/quotes/contract.ts` reads the notes on the contract's own
  option lines (by the copy option's `ref`), and `editorNotes()` keys them to the accepted scope by section, words and
  room. `withEditorNotes()` puts them under the tab's own notes: a note typed on the tab wins, and emptying a pre-filled
  one records its key in the JSON's `cleared`, which keeps it off the installer's page. The run (`quoteScope.ts`) and the
  tab use the same merge. (2) Each payout card has "Note for the crew" (`CrewNote.tsx`), never on the card picture: a manual item
  `crew-<card id>` for that card's Titan Team person (`withCrewNote()`), saved through the same `saveInstructions()`. (3)
  The Instructions tab lists Quote, Photos, Manual in the page's order; "Save and mark reviewed" stores `reviewed: {by, at,
  sig}` with `contentSig()` of what the installers get, computed on the server with the editor notes; any later difference
  reads "Changed since reviewed", and the job tab says "to review". (4) Nothing is held back: a send's run notes list jobs
  whose instructions were never reviewed or changed since. (5) Job tabs: Photos, Rooms, Site sheet, Payouts, Instructions.
- **The crew link (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`, amended
  `2026-12-10-crew-link-instructions-open` and `2026-12-10-crew-pages-app-and-airtable`; amends
  `2026-11-24-installer-project-week-boards`).** Under each job on an installer's own Project Week page the run adds
  "For your crew (no pay): <link>" (`CREW_LINE`, `BoardJob.crewLink`), the address itself so it can be copied. One link
  per installer and job, `/w/<Titan Team id>-<Titan Projects id>-<signature>` on the customer deployment, signed by
  QUOTE_GALLERY_KEY under its own `crew:` prefix (`crewToken()` / `crewRef()` in `src/lib/gallery/token.ts`). The installer
  forwards it himself: nothing is texted to the crew and Make 5030370 is unchanged. The page shows the dates and city, the
  customer's first name, address and phone, the work, the Scope photos link (the "Read this first" gallery) and the Special
  Instructions laid open, never in a toggle; it never shows the payment type, the payout, a card picture, Ready to be paid,
  totals or a pay line in What changed (`CrewPage` in `src/lib/crew/model.ts` has no field for any of them;
  `jobChanges()` in `changes.ts` drops the payout slot). Every run that builds the installer's page (nightly, both Send
  buttons, a card going final) saves the crew pages first, one Airtable **Crew Pages** row per installer and job
  (`src/lib/crew/store.ts`, the table's only writer; a row is written only when its page changed), so a forwarded link
  stays current; it can't be pulled back, which Albert accepted ("no problem"). Language: Titan Team → **Crew Language**
  (English, Chinese 中文, Spanish, Portuguese, Russian, Ukrainian, Polish, Farsi, Vietnamese; empty is English). Fixed
  labels are translated once in `LABELS`; only free text (work lines, Special Instructions, photo notes: `freeTexts()`)
  goes to Claude through `src/lib/crew/translate.ts`, and only strings the row's Translations cache (plus the run's
  caches for that language) doesn't hold. Names, addresses and phones are never sent or translated. Each translated line
  shows the English under it. A failed translation leaves new lines in English; a failed save leaves that job's crew line
  off. The page is `src/app/w/[token]/`, which reaches only `src/lib/crew/load.ts` (one row's Page field, customer
  deployment only, signature checked first) and the pure model.
- **The QA dispatch in the app (Albert, 2026-12-11: "move it into the app like Project Week"; vault
  `05_decisions/2026-12-11-qa-board-in-quote-app`, superseding the routine path of
  `2026-12-10-notify-contractor-via-qa-dispatch`).** `src/lib/qaDispatch/` does what the titan-agents
  `qa-weekly-dispatch` skill did for boards and texts, in the same words. **Notify Contractor** on a QA Work Order (the
  button sets Sending.... and calls `POST /api/qa-dispatch?scope=notify` with `x-project-week-key`, Notion sending the
  work order as `data`): only a QA Work Order still on Sending.... is acted on; that contractor's whole board (every open
  work order of theirs, completed ones in the last 7 days thanked) is rewritten on their page under Contractor Boards
  ("<Name> - Titan work orders", found by Titan Team's Work Orders Link or its title, made when missing); they are texted
  through Make 5030370 on their QA Dispatch Channels with what changed since their last text, compared against Titan
  Team's QA Dispatch Snapshot (New, Updated with fix budget / new notes / new photos, Completed, Off your list, Held for
  you), and the board marks those cards New or Updated. The work order becomes Notified Contractor with today's
  Contractor Notified Date when a live text went out, else Error: Manual Send Needed, and Sent History gets a dated line
  either way; a run that fails still sets Error: Manual Send Needed, so nothing stays on Sending..... **Sunday**
  (Vercel's cron since 2026-12-13, `GET /api/qa-dispatch?scope=weekly` at `5 14,15 * * 0` UTC, because GitHub Actions
  never ran it on schedule; `.github/workflows/quote-qa-dispatch.yml` is a manual Run button only; the app checks for
  10 am Toronto) every board is rebuilt and each contractor with open work orders is texted, but only once
  `QUOTE_QA_DISPATCH_SEND` is `live`. Each live text is first claimed in the Titan Ledger for that contractor and Sunday
  (`qa_dispatch.sunday_text`, vault `05_decisions/2026-12-13-scheduled-send-guards-in-ledger`), so a repeated cron
  delivery never texts twice; a ledger outage sends anyway. Until texts were live the routine still sent on Sundays and Notify texts go to the Project Week test phone. Money shown: only what Titan owes
  that contractor (Calculated, unpaid Project Costs lines on the work order's project) and the work order's Budget
  Expense; never the customer's balance. Nearby jobs: the contractor's own Titan Projects on site now (started in the
  last 60 days, not ended, Final Walkthrough not Completed or None) or starting in the next 35 days, within 35 minutes
  (straight line x 1.3 at 42 km/h), addresses placed by OpenStreetMap Nominatim (`geo.ts`, one a second, at most 120 a
  run, kept in memory only); a Google Maps route link under each card. The skill's map pictures are not drawn. Every send
  is logged like Project Week's: QA Dispatch Status (select), QA Dispatch Sent, QA Dispatch Snapshot (after a live text
  that fully went out) and a dated line in the QA Dispatch (right) column of the Dispatch Log. The weekly Tactical Task
  and its "Needs Albert" list stay the routine's; the app's notes go to the function log.
- **Typed lines saved for next time, and logged (Albert, 2026-11-01: "When we add custom items and the quote ends
  up being SENT… make it so that those items are created for next time use and make them 'require review'… There
  should be a log of where it was used so I can ensure it wasn't wrongly charged").** After a quote is sent (never
  stopping it), each typed line on the options that went out (`sourceKind` manual, priced, with words; never a
  Private line, exclusion or note) is matched by name (case, spacing and punctuation ignored; a Rate Card row also by
  Labor Type) to an existing Rate Card or Stair Items row, Active or not; with no match one new row is made per
  distinct item, **switched off and Needs Review**: Rate Card key "Labor Type | words | (typed)", Labor Type from the
  section (Prep as Install, so the picker shows it there), the unit if the card offers it, Titan Rate the price, the
  cost in Labor Cost (Material Cost for a material), and a Product Note saying which quote and who; a stairs line
  becomes a Stair Item the same way (no category). Existing rows are only linked, never changed. Every typed line is
  linked to its row (Quote Lines → **Custom Rate Item** / **Custom Stair Item**), so the row's **Typed On** and **Typed
  On (detail)** (Quote Lines → Typed Usage: quote, words, unit price, total) are the usage log. Albert approves a row
  by ticking Active and setting OK, and it is then pickable like any other. Pure rules in `src/lib/catalog/typed.ts`,
  tested in `tests/customItems.test.ts`; writer `src/lib/quotes/customItems.ts`.
- **Typed lines: a popup with labor and material (Albert, 2026-12-06; vault
  `05_decisions/2026-12-06-quote-typed-line-popup-labor-material`: "a more 'modal' method. popup. With 'Labor Cost,
  Material Cost' 'Labor Price, Material Price' and its Contractor… so that we can properly give the item its proper
  cost. Then on the editor, it will also show them, like the glue and install way does already"; then "The typed lines
  can be simpler actually. Just the labor and material lines filled").** The picker's Type it in yourself, and a stairs
  option's "+ Add a typed line", open `TypedLineModal.tsx`: description, quantity, unit, the four per-unit figures and,
  for staff, the contractor (active Titan Team people whose role fits the section, `fitsWork()`; none on Materials;
  defaults to the option's crew, else Roy). It refuses no words, no price, or for staff no cost. On the line, a priced
  typed line shows a **Labor** and a **Material** box under Unit cost and Unit price (`TypedPair`), nothing more.
  Stored as a Rate Card line's method + glue is, so no new number field: Unit Price / Cost Override hold labour +
  material, Quote Lines → Material Unit Price / Cost the material (now saved for typed lines too). A line typed before
  reads as all labour; a whole-line Manual Cost stays until a cost is typed in the boxes. The contractor goes to Quote
  Lines → **Typed Contractor** (text, made that day; Contractor is the Rate Card row's lookup) and so to the payout
  card, whose rate for a typed line is its unit cost less the material (`labourRate()`). A typed line saved for review
  (above) puts its labour in Labor Cost and its material in Material Cost. Rate Card lines' method + glue
  (`materialSplit()`) is unchanged. Pure rules in `src/lib/editor/typedLine.ts`, tested in `tests/typedLine.test.ts`.
  **Note / source of the cost (Albert, same day: "a 'note / source' line for staff that will be source or the cost of
  the item they are quoting. Internal only"; vault `05_decisions/2026-12-06-quote-typed-line-cost-source-note`):** a box in
  the popup, and a "Cost source · internal" cell on the line after, both staff only. Quote Lines → **Typed Cost Source**
  (long text, made that day), typed lines only. The customer copy maps line fields one by one and never this one;
  `tests/bundle.test.ts` checks it stays out.
  A typed line saved for review (above) adds it to the new row's Product Note (Stair Items: Note) as a last line,
  "Cost source: …", each source once (`reviewNote()`; Albert, same day: "yes add it to the product note too").
- **All quotes (2026-10-15).** One row per quote, its versions folded under it (newest first),
  and a search over name, quote and project number, city, email and phone digits. Grouping and
  search are pure, in `src/lib/quotes/group.ts`, tested in `tests/group.test.ts`. Since 2026-10-28
  each version says where it came from ("Change 2 · from v4", `fromLabel()`), read from Quote
  Versions → Supersedes, and the quote page header says the same. A **Versions** toggle switches the
  fold-out between Newest first (the default) and By origin, each version nested under its source
  (`versionTree()`); the choice is kept in localStorage on that device only.

- **Quote Description (Albert, 2026-11-03: "When we are quoting lets say; AMICA Stephen. It is ALWAYS at 200
  Kenneth… But a different unit; or a description of the rooms involved").** Quotes → **Quote Description** (one line,
  at most `DESCRIPTION_MAX` characters, `cleanDescription()` in `src/lib/quotes/group.ts`) is a staff-only label shown
  under the customer's name on All quotes and searched there. Typed on New quote (optional) or in the quote page
  header (`src/components/QuoteDescription.tsx`; click to edit, blank clears it), saved by `saveDescription()` in
  `src/lib/quotes/describe.ts` (a writer, Quotes table only, compare-and-swap like Rooms). Never in Customer view and
  never in the customer copy. It does not change the shared name (`displayName()`), which stays fixed once a folder
  has it. Tested in `tests/group.test.ts` and `tests/link.test.ts`.

- **Value, Follow up and the strip on All quotes (Albert, 2026-11-07: "Build value, follow up filter and summary
  strip").** Three additions to the front page, all read-only, all customer totals only (never cost or margin):
  - **Value** column, sortable: an accepted or won quote is its contract (Quotes → Contract's total, else the accepted
    options' totals); anything else is the current version's offered options (Not offered left out), one per Part,
    then Scope, since the customer takes one of each. Several alternatives read as a range ("$8.2k–$11.4k") with the
    recommended one under it; the "likely" figure is the recommended option per part, else the cheapest. Options with
    neither Part nor Scope set are one group, so such a floor-and-stairs quote shows a range, not a sum: an estimate
    for the list, never a price. Totals are Airtable's own option Total (with HST, as GHL's value is), read in
    `listQuoteGroups()` in one extra listing of Quote Options. `quoteValue()` / `offerValue()` in `group.ts`, words in
    `valueWords()` in `pipeline.ts`.
  - **Follow up** filter: a quote whose newest sent version is still Sent (no yes, no PP, not Lost or Expired; a draft
    above it does not stop it) and that was sent 2+ days ago and never opened (tracked links only), or opened 3+
    times, or is 7 days or less from its Valid Until or past it (`FOLLOW_UP`, `followUpReasons()` in `group.ts`, days
    in Toronto). The reasons show as chips in the Attention column.
  - **The strip** above the list: Out with customers (the Sent filter's count and likely value, unpriced counted
    apart), Follow up, Accepted this month (Accepted At in this Toronto month on an Accepted or Won version, at its
    contract value) and Needs linking. Over every quote whatever the search; the three with a filter behind them are
    buttons that set it (`pulse()` in `pipeline.ts`). Tested in `tests/pipeline.test.ts`.
  - **The period and history (Albert, 2026-12-01: "more of a history in the card with Accepted in ___ and out with
    customers… a filter showing by month, week, etc"; vault `05_decisions/2026-12-01-quote-strip-period-history`).**
    A row above the strip picks Week (Monday first), Month (the default), Quarter, Year or All time in Toronto days,
    with arrows to step back (`periodOf()` / `periodWords()` in `pipeline.ts`). Out with customers counts the Sent
    filter's quotes whose current version was sent in the period, with "N out in all" beside it; All time is every one
    out. Accepted counts Accepted At in the period on an Accepted or Won version, won jobs included (`outIn()` /
    `yesIn()`). Each card shows six bars for the periods ending on the chosen one (`history()`; value, or count when
    nothing is priced; All time reads by month). Pressing either card filters the list to what it counts (a Showing
    line with Show all quotes; any quick filter clears it). The period isn't remembered between visits.
- **Won, Complete and collecting (Albert, 2026-11-27; vault `05_decisions/2026-11-27-quote-complete-filter-and-final-payment`,
  amended the same day by `-second-payment-from-start-date`, `-follow-the-payment-plan-and-mirror-ready-to-collect`,
  `-show-invoice-or-cash` and `-complete-view-build-step-1`: "if the project is complete in notion we should have a column
  where we can see the completed projects with an 'End Date in Notion'").** Step 1 of three, read only. All quotes gets a
  **Complete** filter after Won: a won quote (PP number) whose Notion project's **Project End Date** is today or earlier
  (Toronto); **Won** is now a won one not finished ("i agree with the won but not finished separation"); until Notion
  answers, Won shows them all. The list reads each linked quote's Titan Projects row and its payments after it draws,
  on **Refresh** in the strip, and when the tab comes back after five minutes (`src/app/actions/projects.ts` →
  `listProjectStatuses()` in `src/lib/quotes/projects.ts`: rows through the Project Week integration,
  `src/lib/notion/projectStatus.ts`, one query of projects made since 30 days before the oldest linked quote; payments
  through the payments reader, `paymentsForProjects()`: each project asked for separately, three at a time, "Projects
  contains this project" as an invoice asks. **Fixed the same day:** the first build read the whole log once and grouped
  rows by their Projects relation, but the payments integration sees the Master Payments Log alone and Notion returns a
  relation to pages it can't see as empty, so every project read $0 paid). On Won and Complete each row has
  the project's line under it (`ProjectLine` in `src/components/ProjectBits.tsx`): started or ended, on Complete the Final
  Walkthrough (None reads "Not needed") and the work orders (open = anything but Done or Dropped), the contract, paid and
  left (Complete) or due now (Won). **Ready to collect** is Notion's own Ready to Collect formula, read as it is and never
  worked out again ("make the app mirror so it doesnt go out of sync"; ready when its text says ready, else its text is
  shown, `readyToCollect()`); Complete is grouped Ready to collect, Not ready to collect, Paid in full. **Second payment
  due** (a chip on any view, and the first section of Won): on site since the Confirmed Start Date, not finished, and paid
  below every stage of the contract's plan but the final one ("second payment happens on the start of the first day").
  Amounts follow the contract's own payment plan (`planProgress()` in `calc.ts`: payments fill the stages in order,
  within a cent is paid); the **i** button opens it (`PlanPopover`), each stage paid, part paid or open, and the payments
  received. A project won outside the app (no contract here) follows Notion's Value Approx with no stages. **Invoice /
  Cash** is Notion's Type of Deal, a plain grey tag beside the name ("less colorful"; "dont merge it under the name").
  Steps 2 (request payment by email and text from the app) and 3 (a quick change order) are not built. Pure rules in
  `src/lib/projects/status.ts`, tested in `tests/projects.test.ts`; pinned in `tests/boundary.test.ts`.
- **Request payment (Albert, 2026-11-27; vault `05_decisions/2026-11-27-quote-payment-request-buttons-and-auto-second`
  and `-payment-requests-test-switch-and-field`: "Email custoemr from the app / message as well"; "buttons for both").**
  Step 2 of the Won and Complete views. **Request 2nd payment** on a Won row whose second payment is due and whose
  contract's plan has three installments or more; **Request final payment** on a Complete row with a balance
  (`RequestPayment` in `src/components/ProjectBits.tsx`, the card shows contract, paid, due, and Email / Text boxes).
  `requestPayment()` in `src/lib/quotes/paymentRequest.ts` (quoter-guarded; the server action is
  `src/app/actions/paymentRequest.ts`) works the amount out again from the contract's stages and the payments read from
  Notion that moment (`requestAmount()` in `src/lib/projects/request.ts`: second = every stage but the final still
  owing, final = the balance); nothing the browser says about money is used. The final request refreshes the invoice or
  receipt as Export does (`billingForRequest()` in `billing.ts`) and attaches it. **As the office by default, cc'ing the PM** (Albert, same day: "default is office, cc'd the PM. But able to select
  who to send it out as"; vault `-payment-requests-from-office-cc-pm`): the card's Send as starts on Office, the
  letterhead email (`officeEmail()` in `send.ts`; From "Titan Flooring <office>", then bare, `officeFromAttempts()`),
  signed by the company, the text from the office's own GHL number (none: the text doesn't go, as for anyone); or anyone
  the Send card offers (`paymentSendAsAction()`, `pickSender()`), from their own address and number. The email cc's the
  project's PM (`emailCc`): the Titan Projects Project Manager matched to their Titan Team row's email (`pmFor()`, read
  for the request by `projectPm()` in `src/lib/notion/projectStatus.ts`), never on a test (the test subject says who
  would be cc'd) and not when the PM is the sender. Through Make's message route, which forwards the body verbatim (`paymentRequestEmailMessage()` /
  `paymentRequestSmsMessage()` in `src/lib/send/plan.ts`; how to pay follows the stage's Pay, `depositHow()`).
  **Test until Albert flips it:** Settings, Payment requests, "Payment requests go to customers" (`paymentRequestsLive`,
  off by default). While off, both go to the sender's own GHL contact (exact match on their sign-in email), the subject
  and the text start "[Test for <customer>]", and the request is logged as a test (never counts as asked). Each request
  is kept on **Quotes → Payment Requests** (JSON, newest 40, written only here) with a line in the contract version's
  history (`requestLogWhat()`). The list reads it: the row says "Asked <day> by email and text", Complete gets
  **Requested, not paid** and Won **Second payment requested**; each leaves when Notion's payments clear it. Step 2b, the
  automatic reminder (3+ installments: the second on the start day; 2 installments: the final to have ready), is not
  built. Tested in `tests/paymentRequest.test.ts`; pinned in `tests/boundary.test.ts`.
- **Building Type (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-building-type-field`: "yes required, add the
  field and build it"; "it should be in the new quote screen too").** Quotes → Building Type (`QUOTE.buildingType`, single
  select: House, Townhouse, Condo / Apartment, Commercial; `BUILDINGS` and `buildingType()` in `src/lib/quick/plan.ts`).
  Required on the new-quote screen for either basis (a chip row under Timeline; `parseNewQuote()` refuses without one) and
  written by `startQuote()`, which keeps the "Building: …" Notes line too; the quick form's own Building chips are hidden
  there. Set or changed in the quote header beside the description (`QuoteBuilding`, `saveBuilding()` in
  `src/lib/quotes/describe.ts`, checked against what the page opened with). The first-day text reads the field, then the
  old Notes line (`buildingOf()`). The 24 quotes with only the Notes line were backfilled.
- **The final request when behind (Albert, 2026-12-01; vault `05_decisions/2026-12-01-final-request-behind-and-work-orders`:
  "yes build them"; "No 'fix' wording please").** `finalAsk()` in `src/lib/projects/request.ts`, used by the Request card
  (`RequestPayment`, from the project's Work Order Statuses) and by `requestPayment()` (work orders read from the project
  page the moment it goes, `projectFacts()`). On a 3+ installment plan whose payments due by day one aren't all in:
  `workOrder` (an open QA work order, not Done or Dropped) asks only for what is behind and holds the rest as the final,
  "due once the work order is complete and you're happy with everything", logged with `held`; `behind` (none on file) asks
  for the whole balance shown as Behind and Final, "If anything still needs our attention, just let us know." Otherwise
  the final is unchanged. Tested in `tests/finalAsk.test.ts`; the words never say "fix".
- **The first-day text (Albert, 2026-12-01; vault `05_decisions/2026-12-01-day-one-text-carries-second-payment` and
  `-day-one-text-details`: "it always goes out regardless of the payment statuses ... but rather as a goodwill text").**
  It replaces the automatic second-payment and "ready" reminders below (`reminderFor()` is no longer called by the run;
  the Request buttons are unchanged). `runPaymentReminders()` sends it on the project's Confirmed Start Date, from 8 am to
  noon Toronto, any day (`dayOneWindow()`; the payments cron runs at :20 from 12:00 UTC so 8:20 am lands in both EST and
  EDT), once per project (`dayOneDue()`, kind `dayone` on Quotes → Payment Requests). A text only, as the office, through
  the office's own GHL number; test until Settings' "Payment requests go to customers" is on. Paid on completion jobs get
  it too. The words are `dayOneText()` in `src/lib/projects/dayOne.ts`, tested in `tests/dayOne.test.ts`:
  - Arrival, "unless otherwise stated": a condo gets "at your booked elevator time", a house or townhome "close to
    10:30 am" (Albert, same day), from the quote's Notes line "Building: …" (`buildingOf()`); unknown says both.
  - A house (or unknown) gets the driveway line: cleared "for our truck to back in and offload, or for the bin to be
    dropped if there is one". Everyone gets: mention furniture or anything to cover, and clear rooms and the walkway.
  - The PM's name and Titan Team Phone (`pmFor()` now carries `phone`), then the payment reminder under it.
  - The payment follows the plan, never the payments (`dayOnePayment()`): 3+ installments, "your second payment of $X is
    due by the end of today ... If you've already sent it, thank you, and please ignore this part" (the scheduled amount
    of the stages between the deposit and the final); 2 installments, "your final payment of $X will be due when we
    finish"; Paid on completion, none.
- **Automatic payment reminders (Albert, 2026-11-27, step 2b; vault `05_decisions/2026-11-27-quote-payment-request-
  buttons-and-auto-second`: "the second payment should be a reminder from office probably automatic"; "send even the 2nd
  request even IF the job is 1 day. If there is only 2 payments; then we can STILL send the reminder for the second payment
  to be READY when the project finishes").** `runPaymentReminders()` in `src/lib/quotes/paymentRequest.ts`, at
  `/api/followups/payments`, called hourly by Vercel's cron (since 2026-12-01; `CRON_SECRET`, then the follow-ups' key; the workflow is manual only) with the follow-ups' key
  (`QUOTE_FOLLOWUP_KEY`, checked in the route and again in the run; the proxy already lets `/api/followups` through). Who is
  due is `reminderFor()` in `src/lib/projects/request.ts`, from the first day on site (Confirmed Start Date) until the
  project's end date: a plan of **3+ installments** gets the second-payment request while what is due by the first day
  isn't all in, one-day jobs included; a **2-installment** plan gets a "ready" reminder, once the deposit is in, that the
  final payment will be due when the project finishes ("Nothing is due today", with the expected end date when Notion
  has it). Once per project (a live one is skipped after any live ask of that kind, by a button or the reminder; a test
  one after its own test). Only Monday to Saturday, 9 am to before 7 pm Toronto (`reminderWindow()`, the app checks the
  clock itself), 10 a run. Always as the office, email and text (whichever the GHL contact has), the PM cc'd, through the
  same `deliverAsk()` the buttons use; no attachment. Same test switch: while "Payment requests go to customers" is off,
  every reminder goes to the office's own GHL contact (exact match on the office email), marked Test, never cc'd.
  **Settings, Automatic payment reminders** (`autoPaymentReminders`, on by default) turns the run off. Logged on Quotes →
  Payment Requests (`auto: true`, kind `second` or `ready`) with a history line by "app". The hour (9 am, the first run in
  the window) was proposed, not stated by Albert. Tested in `tests/paymentRequest.test.ts`; pinned in `tests/boundary.test.ts`.
- **+C/O, the quick change order (Albert, 2026-11-27, step 3; vault `05_decisions/2026-11-27-quote-change-order-label`:
  "make the Change wording to +C/O"; "Yes CO go").** A **+C/O** button on every Won and Complete project line
  (`ChangeOrder` in `src/components/ProjectBits.tsx`): Add work or Credit, then section (Install, Moulding, Materials,
  Stairs, Other: `CO_SECTIONS`), an item picked from the Rate Card and Stair Items (`coPicks()`, filling unit and rate) or
  typed, qty, unit and rate; the lines it holds, each removable, and the C/O's total before HST (`coLineAmount()` in
  `calc.ts`). **Save C/O** (`quickChange()` in `src/lib/quotes/quickChange.ts`, quoter-guarded, through
  `src/app/actions/quickChange.ts`) goes the way every change goes: `makeChange()` on the contract version (the open
  change is reopened, else the next is started from the contract as it stands, schedule restaged), the lines added
  (Stairs lines to the stairs option, the rest to the first other option), saved with `saveVersion()` (same checks and
  refusals as the editor). A picked card line keeps the card's price as its snapshot and a different typed rate as the
  override; a typed line has no card; a credit is always a typed "Credit: ..." line at a negative price, so no minimum
  charge can turn it into a charge (`coLineProblem()` refuses a missing section, words, quantity or rate, and over
  $100,000). It stays a Draft: the card answers with the contract before and after (HST in) and the final payment after
  what has been paid, and links **Review and send** (the quote page, where the change's Send card sends it for the
  record, Changes after acceptance) and **Full editor**. Nothing is sent from the card. Tested in
  `tests/quickChange.test.ts`; pinned in `tests/boundary.test.ts`.
  **Like adding a line in the editor (Albert, 2026-11-29: "CO Qty unit and rate is confusing… almost like the normal
  material adding options with 'type yourself' manual for a quickie").** Add work starts with a search of the Rate Card and
  Stair Items listed like the editor's picker (name, then price per unit), with **Type it in yourself** last. A pick asks
  only **How many**, its unit beside the box and the card's price shown (**Different price** opens a price box, kept as the
  override). A typed line asks what it is, a price each before HST and how many (no unit). A credit goes straight to the
  typed form. The unit box is gone (typed lines got a unit list the same day, below).
  **Units from a list (Albert, 2026-11-29: "units should be a dropdown of options to not have any confusion").** A typed C/O
  line picks its unit from `UOMS` (`src/lib/editor/model.ts`, the editor's typed-line list), each by default, in a select
  beside How many; a Rate Card pick keeps its card's unit as text.
  **Three kinds, costs on every line, and the Changes log (Albert, 2026-12-02; vault
  `05_decisions/2026-12-02-quote-change-order-kinds`, `-quote-credit-lowers-contract-line`,
  `-quote-change-kind-and-bought-fields`, `-change-order-costs-no-separate-line`).** The card (now
  `src/components/ChangeOrder.tsx`) offers **Work**, **Credit** and **Discount** (`CO_KINDS`, `coLineProblem()` in
  `src/lib/change/quick.ts`):
  - **Work**: a Rate Card or Stair Item pick (its cost comes with it), or typed with a required **Our cost** per unit, saved
    as the line's Cost Override, so a typed line no longer reads as 100% margin.
  - **Credit** (a reason is required): pick a line **from the contract** (`coCreditLines()`, the contract's included priced
    lines, read only through `contractOptions()` in `src/lib/quotes/externalCosts.ts`) and say how much comes off: whole
    **boxes coming back** for a boxed material (`creditTakeOff()`: boxes × box size off what was ordered, so the quantity drops
    by that over 1 + waste), else the line's own unit. The line is found again on the change by its option, section, source
    and words and lowered there, so its price and cost come down together and the customer reads "Changed: Oak (SKU), 550 to
    500 sqft". A credit for anything not on the contract stays a typed "Credit: ..." line at a negative price, with an
    optional cost back. After boxes come back, the card shows the ready Returns/Extras post (`returnPost()`: `RETURN ·
    PP-#### Name · N boxes ...`) with Copy; the app posts nothing to WhatsApp. Parking the Lightspeed return from it is step
    2b, not built.
  - **Discount** (a reason is required): a Discounts line "Discount · reason" (`discountWords()`), no cost, never through the
    editor's `addDiscount()`, so the customer's price moves.
  Every C/O line carries Quote Lines → **Change Kind** (Work, Credit, Discount; `src/lib/costs/kinds.ts`) and its reason in
  Client Note. **Changes and costs** under a Won or Complete job (`src/components/ProjectChanges.tsx`, read only when opened,
  `loadChanges()` in `src/lib/quotes/changesLoad.ts`, rules `src/lib/change/log.ts`): each change's C/O lines measured
  against the version it was made from (price and our cost moved), what the customer's copy said moved, then the project's
  Notion Project Costs lines the app made or that carry a Why? (`src/lib/notion/projectCostsRead.ts`, one read-only query).
  Staff only; never on a customer copy.
- **Lines bought outside Lightspeed, and +Cost (Albert, 2026-12-02; vault
  `05_decisions/2026-12-02-quote-change-kind-and-bought-fields`, `-quote-plus-cost-settings-list`; amended 2026-12-06 by
  `05_decisions/2026-12-06-quote-bought-chip-every-line-stock-auto`).** Any line, in any section, is **bought outside** only
  when Quote Lines → **Bought** says Outside; blank (or Stock) is stock, on the job's Lightspeed sale (`boughtOutside()` in
  `src/lib/costs/external.ts`). The old rule that made Rate Card and typed materials Outside on their own is gone. The
  editor shows a small chip on every line (staff only): "Stock (auto)", a click makes it Outside, a second click back. The
  Airtable field is unchanged; `lineFields()` in `savePlan.ts` now writes it for every section. Which items really come from
  the store is for the planned **Project pack** screen (after acceptance: the PM checks the materials against the store), and
  a planned **Design selection** screen will update the Lightspeed pack; neither is built. Each outside line on the contract gets one Notion
  Project Costs line (`syncExternalLines()` in `src/lib/notion/projectCosts.ts`): Category **Materials (External)**,
  **Quoted Cost** = the line's cost on the quote, Cost Source Quote, Change Order Reason when a C/O made it, the mark
  `quote-ext:<quote>/<id>` in Notes; never Assigned To or Calculated (1/3), so no payout counts it, and the quote never
  writes **Cost**, which the receipt fills (`RECEIPT ·` post in Returns/Extras). Run when a won quote first gets its Notion
  page (`refresh.ts`, after the page draws), when a change is sent (`recordContract()` in `send.ts`, after the answer), and
  from **Update outside materials in Notion** on the Changes panel; the same plan each time (`externalPlan()`: create, update
  Quoted Cost with a dated note, set 0 when gone, never delete, never a paid line), so a rerun does nothing. **+Cost** on Won
  and Complete rows (`src/components/PlusCost.tsx`, `addCost()` in `src/lib/quotes/projectCost.ts`) adds one Project Costs
  line by hand: amount, kind (Materials (External), Materials (Non-Flooring), Disposal, Delivery, Other; Labor stays with payout
  cards), Why? (blank = planned; Extra Given, Re-order (our error), Work Order, Goodwill) and what it was, Cost Source Manual,
  the mark `quote-cost:`. Only for Settings → Project costs → **Who can add a cost (+Cost)** (`costEmails`, Albert by default),
  checked on the server. Tested in `tests/external.test.ts`; pinned in `tests/boundary.test.ts`.
- **Follow up (Albert, 2026-11-07; vault `05_decisions/2026-11-07-quote-follow-up-worklist`: "a place where we can
  'followup'… a brief or a suggested next step and somewhere to take action… lost / postponed [date]").** Step 1 of
  three (the page and its buttons; the Claude brief and sending from the app come later). `/follow-up`, in the top bar,
  lists every quote whose newest sent version is still Sent or Expired (no yes, no PP, not a change, not marked lost),
  Mine by default (whoever last sent it, else who created it), Everyone a tap away, in four sections: Due now, Coming up,
  Snoozed, Postponed. **When it is due** (`dueOf()` in `src/lib/followup/plan.ts`, tested in `tests/followup.test.ts`):
  the 1st, 2nd and 3rd follow-up 3, 10 and 21 days after sending (`SCHEDULE_DAYS`), never sooner after the last touch
  than the gap between them; then "close it out or postpone it" at day 45 (`CLOSE_OUT_DAY`) and every 14 days after a
  touch; never auto-lost. A customer message (or missed call) after our last touch is due the day it came; a passed
  good-until date is due now. **A touch** is read from GHL (`threadSince()`): a text, email or chat a person sent, or a
  call that connected, after the send; never an automation or an internal comment; one a day. **I followed up** adds one
  for what GHL doesn't show. The row says the quote's age against the typical close, day 12 (`TYPICAL_CLOSE_DAYS`, the
  vault's 11.7-day visit → close median; re-measure sent → accepted and tune). **Snooze** 3 / 7 / 14 days: the app only
  (a customer message after it ends it). **Postpone…** to a date: the opportunity to the Sales pipeline's Postponed
  stage, found by name (`postponedStageId()`), still open, with **Postponed Until** (an opportunity date field Albert
  made that day, found by name, `postponedUntilFieldId()`), on Make's `link` route (`buildPostpone()`); back on the list
  a month before, or halfway when under two months away (`postponeBack()`). **Lost…** with one of GHL's own lost reasons
  (read live, `lostReasons()`, `GET /opportunities/lost-reason`): GHL takes a reason only on `PUT
  /opportunities/{id}/status`, so it goes on Make's new `status` route (`lostStatusBody()`); the sent version becomes
  Lost. Both take the two `quote sent:` tags off on Make's new `untag` route (`removeFollowUpTags()`), so the
  follow-up workflows stop, and post an optional note as an internal comment tagging nobody, plus a History line on the
  version. **Book the visit** (preliminary) copies the in-home calendar link. GHL changes go first; a refusal changes
  nothing. Quotes → **Follow Up** (JSON, app-written, compare-and-swap, `src/lib/quotes/followup.ts`) keeps only what GHL
  doesn't: I followed up, the snooze, the postpone, the loss. Pinned by `tests/boundary.test.ts`.
  **Step 2, the same day (Albert: "Create the brief. Also; have an expandable chat to the right side of the screen for the
  customer convo"; then "Last Sent By: Pourya | Joey | Albert | Everyone as the filters", "a column name", "a red notif on
  the top bar", "clicking on the row… the conversation drawer… default to the first row", and "very clear: whos in
  conversation with the lead… next to the name").** **The brief** on each row (`writeBrief()` in `followup.ts`, words and
  cleaning in `src/lib/followup/brief.ts`): where it stands, what they asked or pushed back on and whether we answered, the
  next step (call / text / email / visit / wait / close) and a draft to **Copy** or **Copy and open GHL** (sending from the
  app is a later decision). Written by `claude-sonnet-5-5` (`writeJson()`, `BRIEF_MODEL` in `src/lib/anthropic/client.ts`)
  from the quote's customer facts (options and customer totals, sent day, good-until, opens; never a cost, margin or
  contractor) and the GHL thread from a month before the send, internal comments included, which is where Make 4951497's
  call summaries live. Kept on Quotes → Follow Up (`brief`) with the signature it was written for (`briefSignature()`: the
  newest message, the opens, the logged follow-ups, the postpone); the page asks for a new one only when that moved, two at
  a time after it draws; **Rewrite** forces one. **A day the customer named** ("next week") replaces the 3 / 10 / 21 / 45
  fallback while the brief is current (`named` in `dueOf()`, reason "They said: …"). **Sent At is a day, not a time**, and
  the quote's own email and text go out that day, so GHL messages count as follow-ups only from the next day (a reply the
  same day still counts). **Last sent by** filters by each sender's first name (`firstNameOf()`, so info@ is Joey), starting
  on the signed-in person when they have any; each row says **with Joey** beside the customer's name; column headings sit
  over the list. **The conversation** is the quote page's drawer (`ConversationDrawer`, now with `title` and `openSignal`):
  clicking a row, or its Conversation button, shows that customer's thread; it starts on the first row. **The brief opens only on the selected row** (same day: "make the brief expand only when selected"); every other row shows it folded to one line, its next step and where it stands. **The top bar's red
  count** is everyone's quotes due now (`FollowUpBadge`, `dueCountNow()`), asked for after the page draws and kept three
  minutes on the server. Tested in `tests/followup.test.ts` and `tests/boundary.test.ts`.
  **Where the lead is (same day: "showcase whether there has been; or hasnt been an appt yet… so its clear where the lead
  is in the overall lead journey").** Each row has a visit chip from the contact's GHL appointments
  (`contactAppointments()`, `GET /contacts/{id}/appointments`, read only; `visitOf()` / `visitWords()` in
  `src/lib/followup/visit.ts`): a booked one ahead ("Visit booked Nov 12 · in-home"), else the latest that went ahead
  ("Visited Nov 4 · in store"), else the latest cancelled or no-show, else "No visit yet"; in-home and in-store by the
  two booking calendars (`BOOKING_CALENDAR_IDS`), else the title. Unreadable appointments show no chip, never "No visit
  yet". **A preliminary whose visit has happened is due the next day** ("Visited: the measured quote is owed", reason
  `measure` in `dueOf()`), since a preliminary is a quote before a visit (2026-10-27). The brief is told the visit and
  is rewritten when it changes (it joins `briefSignature()`).
  **Lost always carries a GHL reason (same day, after Sharon's Q-1044 went out with none and GHL put "Not price" on it).**
  Lost refuses without one. The list is read live from GHL, else from `LOST_REASONS` in `src/lib/ghl/ids.ts` (the five
  reasons and ids Albert read from GHL Settings that day; add a new one there too). **Lost Details** (an opportunity text
  field Albert made that day, found by name, `lostDetailsFieldId()`) gets "reason · note · day · who"
  (`lostDetailsText()`, `buildLostDetails()` on the `link` route), best effort. On a close step **the brief suggests the
  reason** (`lostReason`, one of GHL's names word for word or nothing), and Lost's dropdown starts on it for staff to
  confirm or change.
  **Visited, no quote yet (same day: "does this also give a notification if there has been a visit; and no post visit
  quotes have been made?"; "no note", "build and merge").** A section above Due now, counted in the top bar's red number:
  every GHL contact whose latest in-home or in-store visit in the last 14 days (`VISIT_LOOKBACK_DAYS`; the two booking
  calendars, `calendarEvents()`, `GET /calendars/events`, read only) went ahead and has no measured quote sent on or after
  that day, and no quote accepted, won or lost (`visitsWithoutQuote()` in `src/lib/followup/visits.ts`). It shows who was
  booked on the visit (GHL's assigned user, by first name, and the Last sent by filter follows it), and **Write the
  measured quote** opens the newest quote's editor, or **Start a quote** when the app has none. Nothing is posted to GHL.
  Calendars that can't be read show a line saying so.
- **The follow-up score (Albert, 2026-11-09; vault `05_decisions/2026-11-07-quote-follow-up-worklist`, addendum 2026-11-09: "handle the preliminaries automatically; and notify the app's user IF human intervention is best… higher desire from our end if the project is higher in value").** `src/lib/followup/score.ts` (pure, every dial a constant at the top): a 0 to 100 score that reads as roughly the chance of closing. Base: two-way touches (our human texts, emails, chats and connected calls, plus customer messages ×1.5; automation, notes and missed calls left out) on the Lead to Won Review's curve (0 → 2, 3 → 3, 8 → 8, 15 → 20, 30 → 33, 41+ → 47). Then: visit booked +10, a visit that went ahead at least 28, home and store at least 60, a no-show −5, opened in 3 days +3, an unanswered intent reply +5; quiet 7 days ×0.75, 14 days ×0.5 unless the customer named a later day; value ×0.8 / ×1 / ×1.2 / ×1.4 at under $3k / $3k / $10k / $25k (`offerValue().likely`). Tiers: **Needs you** ≥ 20, **Watch** 8 to 19, **Auto** under 8. Hard flags make it Needs you whatever the number: an unanswered buying question or named date, a competitor or objection, $25k+ or commercial, 15+ touches then 5 days quiet, a complaint; they come from the brief's new `signals` block (an older brief without one reads as not known). A measured quote is never Auto. An Auto preliminary goes to bucket `auto` (`staysAuto()`), folded under On auto, never counted; it comes back on a visit, a postpone's return, or a reply the brief didn't call a closer. Due now sorts Needs you by score, then Watch, then **Next up**: Needs you past 8 a sender a day (`overCap()`; hard flags never wait). The top-bar count is Needs you inside the cap plus Visited, no quote yet. **Hot** (Needs you at 33+ or with a flag) sends one WhatsApp through the Make scenario's `alert` route (`sendAlert()`, off until `QUOTE_ALERT_TO`, a test number first), at most 5 a read, again only after 7 days and new activity; kept as `alerted` on Quotes → Follow Up with a compare-and-swap. The brief gets real open in-home slots (`src/lib/followup/slots.ts`, GHL free-slots, next 7 days, one a day, those within 2 h of a booked visit marked "near", which only orders them) and the visits that went ahead, so it can make a firm-date offer and send a home-only customer to the showroom. Staff still send everything from GHL.
- **Round 2, same day (Albert, 2026-11-09).** **No "in the area"**: "since we most likely don't have the address… it can sometimes be very wrong from when the customer entered it… if there is no context in chat; it shouldnt say the city". The brief offers a slot in generic words ("We have an opening Thursday at 2pm. Want me to hold it?") and names the customer's place only when the conversation or a call summary does. **Not delivered** is a hard flag (`undelivered()` in `score.ts`): one of our messages since the send with a GHL status of failed, undelivered, bounced, error or rejected, and nothing since on that channel delivered and no word from the customer; it is hot, and the brief marks the line `[NOT DELIVERED]` and steps to a call. **Unopened**: a preliminary nobody opened stays with GHL's drip ("GHL only, app never"), shown only as the reason "not opened yet"; a measured quote with 0 opens 4 days after sending (`UNOPENED_MEASURED_DAYS`) and no customer message is the flag `unopened`, Needs you but not hot, and the brief steps to a call with a backup text stating the total. GHL's "Quote FU: measured" day-2 SMS ("did the quote come through?") is Albert's to build.
- **The app sends measured follow-ups (Albert, 2026-11-09, round 3: "I like the app sending out the messages. This is because you have context or can get context into the convo. And decide what or how to say things. How can we make this a norm for the measured quote. Ill handle the prelim later").** Reverses 2026-10-20's "replying stays in GHL" and 2026-11-07's "sending from the app comes later" for measured quotes only. **Stage 1:** a measured row's brief draft is an editable box with **Send text** / **Send email** (`sendFollowUp()` in `src/lib/quotes/followup.ts`), from the person signed in, through Make's `message` route; it is logged in Follow Up `sent[]` (`{at, kind, how, channel, by, edited}`), counts as a follow-up, and writes a History line. **Channel** (`channelFor()`): the one the customer last wrote on, else a text, email only with no phone. **Every send** passes `checkDraft()` in `src/lib/followup/autosend.ts`: no dollar amount that isn't an option total or the range's low, high or likely, no long dash, a text at most 480 characters, an email with a subject. **Stage 2** (built, off): `/api/followups` hourly (hard rule 2c'''), only when `QUOTE_AUTO_FOLLOWUPS=on`; it sends a brief's draft only when `autoBlock()` clears it (measured, due now, current brief, `draftKind` checkin / opened / nudge with a text or email step, the customer not waiting on us, no hard flag, under $25k, 9am to 7pm Mon to Sat Toronto, 48 h since the app's last, at most 4 by the app), from the quote's last sender's own number, 10 a run. The page shows the report (`readiness()`): taps so far and the share sent with at most 15% of words changed; at 30 taps and 80% it says "ready for automatic sending: ask Albert". It never switches itself on. Each measured quote has an **Auto follow-ups** checkbox (Follow Up `autoOff`). The brief returns `draftKind` and, for email, `subject`, and writes for the channel the app picked: a check-in a couple of days after sending ("any questions" if opened, "came through OK?" if not), "opened" the day after a first open (never saying we saw it), nudges later. **Opened, no reply:** a measured quote is due the day after its first open (`opened` reason, "Opened, no reply yet") unless they wrote or we followed up since. **Re-reading:** opens on 2+ days and 3+ in all with no word since the first is the hot flag `rereading`, preliminaries included; each open day past the first adds 3. GHL's "Quote FU: measured" gets no automated texts: measured follow-ups are the app's alone. No incentives yet ("Will eventually offer small inventives but not yet").
- **Follow up as a morning brief, the choice log and the note for the brief (Albert, 2026-11-22; vault `05_decisions/2026-11-22-follow-up-morning-brief`: "a quick overview for each contact is 90% of the time needed. Then deeper info and analysis is on an expand… an early morning brief for staff"; "how do you note the decisions we make daily for learning?").** Amends 2026-11-07: the conversation drawer no longer opens on the first row, only on the person expanded. `src/lib/followup/morning.ts` (pure) places each row: **Reach today** (due and Needs you, plus Visited, no quote yet), **If you have time** (due and Watch), **Later** (one fold: Next up, Coming up, Postponed, Snoozed, On auto). Within a group: Replied and Owed (`pinOf()`) first, then score high to low; a row **done today** (`doneToday()`: a choice or touch, snooze, postpone or lost today, or a GHL touch today) sinks to the bottom ticked and stays in the group it was acted from; quotes Lost today come back from the loader as `closedToday` until tomorrow. The collapsed line is score, name, "with", value (`shortMoney()`), the brief's step in one line (`stepLine()`), due (`dueShort()`) and **one button** (`primaryOf()`): a text or email opens the draft (nothing sends from the line), a preliminary's draft is Copy and open GHL, a call opens GHL, a preliminary visit copies the booking link, close opens Lost, wait snoozes 7 days. The top sentence (`summaryLine()`) follows Last sent by. The Stage 2 "Sent from the app" report moved to Performance. **The choice log** (`src/lib/followup/choices.ts`, Quotes → Follow Up `choices[]`, 60 kept): every Follow up button writes `{at, by, suggested, score, group, did, step?, reason?, edited?}`; `isOverride()` decides when what was done isn't the suggestion, and the page then offers one optional tap (Not ready, Prefer to call, Wrong read, Already handled; `setReason()`, the person's own choice within 15 minutes). **Change the step** (`changeStep()`): `stepOverride` holds while the brief's signature is the one it was picked on, and the brief is rewritten with `forceStep`. **Note for the brief** (`setCustomerNote()`, Follow Up `note`, 300 characters): read across all the customer's quotes by GHL contact (`notesByContact()`, `learningFor()`), the newest wins and a cleared note stays cleared; posted to GHL as an internal comment; it joins the brief's signature only when there is one. The brief's prompt gets the note, the last 3 overrides (`overrideLines()`) and the picked step. **Performance** shows the override tables by step, person and score band, won and lost for quotes with and without an override, and the drafts sent as written. The score and the briefs never tune themselves: a pattern becomes a proposed rule change, a vault decision only on Albert's yes. Staff guide v3 (`sheets/follow-up-staff-guide-v3.html`).
- **No section totals for the customer (Albert, 2026-11-07: "can we keep the totals of each Section not shown? it has
  too many numbers if too many sections").** On a breakdown the customer's page (`CustomerQuote.tsx`), the PDF
  (`pdf.ts`, so invoices and receipts too) and the quote page's Customer view (`OptionSheet.tsx`) show no subtotal on
  a section's header; each line keeps its amount and the price block keeps the totals. A lump sum already showed none.
  Display only: `CopySection.total` is still frozen on the copy, so nothing about sending changed. A receipt's
  "Materials with HST" band keeps its own total. Staff screens keep every section total.
- **A preliminary's stairs option goes as its words only (Albert, 2026-11-07: "For preliminary stairs; can we NOT put
  ANY line items in the customer sent copy. The only thing that goes out is the original wordings. That are preset from
  the old mobile quote").** On a Preliminary version, a Stairs option with a description goes to the customer with no
  lines at all: no Stair Item, quantity, add-on or What's included card, only its description, which the preliminary
  writes with `stairDescription()` (the old GHL stairs prompt, `src/lib/quick/stairs.ts`), and its price (range or
  exact). `wordsOnly()` in `src/lib/send/copy.ts` decides it for the frozen copy, so the page, PDF and email follow;
  the quote page's Customer view does the same (`OptionSheet`'s `preliminary`). Exclusions still show. A stairs option
  with no description keeps its lines, so it never goes out saying nothing. Measured quotes and flooring options are
  unchanged; staff screens keep every line. Tested in `tests/send.test.ts`.
  **The sender knows (same day: "Can we have the wordings in a text box that we can edit manually?"; "make sure the
  sender KNOWS that is the words going out to the customer").** In the editor the option's description box on a
  preliminary stairs option is headed **Customer wording**, drawn as a full text box (`.words`), saying it goes word
  for word. The Send card shows each chosen option's words exactly as they go, with its price, in a box of its own
  (`words` on `sendCardData()`'s options, `.sq-words`).
- **Flooring rates by basis (Albert, 2026-11-07: "On a preliminary; Material section: Rate + qty shown; Other sections:
  qty only shown. On a measured: Material section: Rate + qty; Other sections qty + rate shown… For Flooring Options").**
  In the customer copy (`copyOption()` in `copy.ts`, so the link and the PDF, which always mirror each other since both
  draw the one frozen copy): a **preliminary** flooring option shows each Materials line's quantity × rate and every
  other line's quantity only, and no line amount anywhere, an add-on's included (it still says Optional, on the PDF too);
  a **measured** one shows every line's quantity × rate and amount on a breakdown, and on a lump sum only the Materials
  rates, like a preliminary (same day, settled: "Measured lumpsum should ONLY show material section rates. NEVER other
  sections. hence the lumpsum"; an hour earlier it had shown every rate on a lump sum). A line under its minimum charge shows no rate. Stairs lines and stairs options are
  unchanged (quantity only). The quote page's Customer view follows the same rule (`OptionSheet`: `prelimView`,
  `rateCol`). Tested in `tests/send.test.ts`.
  **No Rate column on a lump sum (same day: "Im not a fan of having the rate column present if only material shows the
  rate. So combine it into the qty"; "PDF and Quote link should always mirror eachother").** A lump-sum PDF, every
  preliminary included, writes a line's rate with its quantity, "550 sqft × $2.99", as the customer's link always has,
  and heads the column Quantity alone (`ratesInline` in `pdf.ts`); a breakdown keeps its Unit price and Amount columns,
  unless no line on it has a price or an amount (a stairs-only breakdown, same day: "can we not have the unit price and
  amount column shown in this scenario?"), when it is drawn the same way (`priceCols`).
  **Unticked lines are dropped (same day: "unticked means dropped from what they see. Nothing to do with optional logic
  right now").** A line whose Include box is unticked never reaches the customer copy (`copyOption()`), so the link, the
  PDF and the email never show it, and Customer view leaves it out too. It used to go as an Optional add-on the customer
  could tick on the Accept panel; a fresh copy now has none. Copies frozen before keep theirs, and the add-on code that
  reads them (acceptance, contract, What changed) is unchanged; tests build such copies with `tests/legacyAddOns.ts`.
- **Company files (Albert, 2026-11-07: "an option to download the Site Sheets (Flooring, Stairs) and show the latest
  version… inside the What's new section as 'Company Files'… Keep the two files separate downloads").** A **Company
  files** menu beside What's new in the top bar (`src/components/CompanyFiles.tsx`, staff only, never in Customer view)
  lists the newest Flooring Site Sheet and Stair Site Sheet with their versions, each its own download. The newest is the
  highest `<kind>-site-sheet-vN.pdf` in `quote/sheets/` (`latestSheets()` in `src/lib/files/sheets.ts`, tested in
  `tests/companyFiles.test.ts`): `next.config.ts` inlines the folder's names as COMPANY_SHEETS at build and traces
  `sheets/*.pdf` into `/files/<kind>` (`src/app/files/[kind]/route.ts`), which checks the sign-in again, serves only a
  kind on that list (never a path from the request), and 404s on the customer deployment. Older versions stay in the
  folder for reference and are never offered. **Staff guides** (same day: "add the followup guide in the downloads
  section"): the same menu offers the newest `follow-up-staff-guide-vN.pdf` from that folder under its own heading, at
  `/files/followup`, the same way. **Live from OneDrive (Albert, 2026-11-23: "Yes and the WSIB as well. All from the
  onedrive"; vault `05_decisions/2026-11-23-company-files-live-from-onedrive`).** A third heading, **Warranty, insurance &
  terms**, offers documents nobody commits: Make "Warranty and Insurance -> Company Files" (5062776, hourly) lists OneDrive
  `TITAN FILES/Warranty and Insurance`, and for each save not yet on the Airtable **Company Files** table (`Source File
  Id` = item id @ save time) adds a row and attaches the PDF (a Word doc converted by Microsoft Graph, a PDF as it is).
  Rows are never edited, except **Hidden**, which Albert ticks to pull one from the app. `liveDocs()` in
  `src/lib/files/docs.ts` (pure, tested in `tests/companyDocs.test.ts`) tells documents apart by file name (warranty,
  commercial, auto, WSIB; anything else under its own name), offers the newest save of each, and shows the day it was
  saved in place of a version. The newest **Project Expectations** come from Terms Versions (`newestTerms()`).
  `src/lib/files/live.ts` reads both (staff deployment only, read only, kept a minute, unreadable = none), and
  `/files/<kind>` serves one by its kind on that list, fetching the PDF fresh from Airtable's file host. The warranty v1.1
  and the commercial policy committed earlier the same day were removed from `quote/sheets/`.
- **Email company files (Albert, 2026-12-07: "a button that will email out to the contact selected files... things
  from the Company Files (Warranty, Insurance and Terms) section (or others added on later). Site Sheets and Staff
  Guides can be left out"; "PDFs"; "whatever is there is ok"; "in the quote manual / quote when accepting for the client
  to select / outside on main edit screen (popup modal)"; vault `05_decisions/2026-12-07-quote-email-company-files`).**
  The list is always the live "Warranty, insurance & terms" group (`pickable()` in `src/lib/files/docs.ts`), so a file
  saved into the OneDrive folder later appears by itself; a Hidden row never does. Nothing starts ticked. A WSIB
  certificate saved over 90 days ago (`WSIB_FRESH_DAYS`) is flagged to staff, not blocked. **Always their own email,
  from the office** (Albert, 2026-12-07, "yes go with that"; vault `05_decisions/2026-12-07-quote-company-files-from-office`):
  `companyFilesEmailMessage()` goes from `officeFromAttempts()` (QUOTE_COMPANY_EMAIL, named then bare), signed "The
  Titan Flooring team", the person who sent cc'd, so a condo board or property manager it is forwarded to replies to the
  shared inbox. A stated exception to "Sent from the person signed in", like payment requests. No office email set: the
  files don't go and the sender is told. Three places:
  1. **The popup**, **Email company files…** in the editor header's ⋯ menu (`quoteMoreItems()`: any quote on a GHL
     contact), on a phone a button in the Job card (`EmailFilesButton`). `src/components/EmailFiles.tsx`: To (the GHL
     contact, read fresh at send), an optional Cc box (up to 3 addresses), the ticks, an optional note.
     `emailCompanyFiles()` in `src/lib/quotes/companyFiles.ts` sends `companyFilesEmailMessage()` from the office, the
     person signed in cc'd with any typed Cc, then adds a GHL contact note and an Edit Log line on the version.
  2. **The Send card**, **Attach company files** under the email channel, on a send, a change included (Albert,
     2026-12-07: "Not seeing on send card"), never Mark as sent. They go as a second, separate email right after the quote's
     (Albert, 2026-12-07: "easy for clients to forward the email without the quote information"):
     `companyFilesEmailMessage(..., { withQuote: true })`, from the office, the sender cc'd, "our company documents",
     no quote number or link. The quote and change emails never carry them. If only the second email fails, the send
     stands and the warning says to use the ⋯ menu; the Edit Log says which went.
  3. **The customer's Accept** (`AcceptPanel`, "Need our paperwork?"): the names only (`docChoices()` in
     `src/lib/files/live.ts`, customer deployment, without the Project Expectations, which always go). The kinds go back
     in the Accept request (`readAcceptInput()` → `Acceptance.docs`), and `record.ts` sends the newest of each in their own
     email from the office after the acceptance email (the hand-off's `told` gains "Files"), never on it. One that can't be
     attached is left out; the acceptance never waits on it.
  **The attachments are links GHL fetches**, so each needs a lasting address: `/d/<ref>-<signature>/<file name>.pdf` on
  the customer deployment (`fileLink()` in `src/lib/files/token.ts`). The ref is the row (`c` + Company Files id, `t` +
  Terms Versions id), signed with `QUOTE_GALLERY_KEY` under a `file:` prefix (the gallery's key, already on both
  deployments). `filePdfUrl()` in `src/lib/files/serve.ts` checks the signature, refuses a row ticked Hidden, and the
  route streams the PDF fresh from Airtable's file host. Without the key or `QUOTE_CUSTOMER_URL` nothing is sent and the
  sender is told. This is the stated exception to "never an attachment" (2026-10-27) for company files.
  **The warranty is never offered at Accept (Albert, 2026-12-15: "keep it private until asked for"; "only staff have the
  power to manually send the warranty upon request"; vault `05_decisions/2026-12-15-warranty-off-accept-page`).**
  `NOT_AT_ACCEPT` / `offeredAtAccept()` in `src/lib/files/docs.ts` take it off the customer's Accept list
  (`docChoices()`) and out of what `src/lib/accept/record.ts` attaches, whatever the request asks. Insurance and WSIB
  stay at Accept; the warranty goes only from the ⋯ menu's popup or the Send card.
- **Your own file and the quote's PDF in the files (Albert, 2026-12-17: "Can we add an additional manual upload in the
  'attach' files send to customer a custom attachement? Also an option to attach the quote as a PDF there too"; vault
  `05_decisions/2026-12-17-quote-attach-upload-and-quote-pdf`).** Both places staff email files gain a **This quote**
  block (`src/components/QuoteAttach.tsx`) above the company files:
  - **Upload a file**: a PDF, JPG or PNG up to 4 MB (`uploadProblem()` in `src/lib/files/uploads.ts`, checked in the
    browser and again on the server, with the bytes sniffed). Posted to `/api/attachment` (signed in; a route because a
    file is larger than a server action takes), kept on **Quotes → Customer Attachments** (`fldZ9m5WFtP7grohc`, at most
    20) by `uploadQuoteFile()` in `src/lib/quotes/companyFiles.ts`, and ticked straight away. It stays on the quote to
    tick on a later send; **Remove** takes it off (`removeQuoteFile()`), which also closes its link. Its kind is `up-` and
    the attachment id; its lasting address is `/d/u<quote id><attachment id>-<signature>/<name>` (`fileLink()`), served by
    `filePdfUrl()` only while the attachment is still on that quote.
  - **This quote as a PDF** (`quote-pdf`). In the popup: the version open if it is Sent, Accepted or Won, else the newest
    accepted, else the newest sent (`pdfVersion()`); the address is its customer link's PDF (`/c/<token>/<file>.pdf`), the
    signed accepted PDF once accepted. A Sent copy without the PDF on gets it turned on, as Send again does, and the Edit
    Log says so. A quote never sent has none to offer. On the Send card it goes **on the quote's own email** (not the
    office's files email) and turns the page's PDF download on with it. This amends "never an attachment" (2026-10-27)
    for the quote PDF: it is attached only when staff tick it.
  **Send again** (Albert, same day: "The 'send the quote again' should also have the option to attach files") has the
  same Attach files under its email tick: the quote's PDF on the resend email (`resendQuote()`, the signed accepted PDF
  for an Accepted or Won version, the page's download turned on for a Sent one), company files and uploads in the
  office's files email after it; `ResendInput.files`.
  Uploads go in the office's files email with the company files; with one among them the email reads "the documents for
  your project", not "our company documents". The GHL note and Edit Log name every file.
- **Product specs in Company files (Albert, 2026-12-07: "Can we add this folder route... for the underpad specs; and the
  Floorway vinyl test reports to be available in the company files sending as well?"; vault
  `05_decisions/2026-12-07-quote-company-files-product-specs`).** A fourth heading, **Product specs**, offers OneDrive
  `TITAN FILES/Product Specs` live, the same way as the warranty and insurance: Make "Product Specs -> Company Files"
  (5091983, hourly 8 am to midnight, a copy of 5062776 watching that folder) adds a row per save to the same **Company
  Files** table with **Folder** = `Product Specs` (blank Folder = Warranty and Insurance). A PDF goes as it is, a Word doc
  as a PDF, and a JPG or PNG **as the picture** (the underpad spec sheet is a JPG; Graph can't turn a picture into a PDF).
  Its dedupe check counts only a row that has its file, so a save whose upload failed is tried again (its empty row is
  never offered). In the app (`liveDocs()` in `src/lib/files/docs.ts`) a Product Specs file is `spec-<its name>`, never
  matched against the warranty and insurance names (a spec sheet named "warranty" can't replace Titan's warranty), titled
  by its file name, grouped after Warranty, insurance & terms. A picture is offered from Product Specs only. The email
  popup and the Send card offer them under their own heading (`FilePicks` groups by `PickDoc.group`); the email says
  "Picture attached" for a picture. The customer's Accept still offers the warranty and insurance only (`docChoices()`).
  Signed links (`/d/...`) and `/files/<kind>` serve `.pdf`, `.jpg` or `.png`, the content type fixed by the extension
  (`CONTENT_TYPE`), and `filePdfUrl()` serves only the row's file of that format.
- **Lightspeed job sales guide in Company files (Albert, 2026-12-07: "add this file to the Company Files in the app";
  vault `05_decisions/2026-12-07-ls-job-sales-guide-in-company-files`).** Staff guides also offers the newest
  `lightspeed-job-sales-guide-vN.pdf` from `quote/sheets/`, at `/files/lsjobs`, the same way as the Follow up guide
  (kind `lsjobs` in `SHEET_KINDS`). It is the front desk cheat sheet for a job's `@pack` sale and the Titan - Project Use
  sale that carries everything after the pack (ring, park, Lightspeed prices it, complete). Its text matches the Notion
  Data Entry Cheat Sheet's "Lightspeed: job sales (front desk)" section: change both together, as a new version here.
- **Report a bug (2026-10-28).** The header's Report a bug (staff only, hidden in Customer view and
  until `NOTION_BUG_TOKEN` is set) posts a summary, an urgency and up to five screenshots (shrunk in
  the browser to stay under Vercel's 4.5 MB body limit) to `/api/bug`. That signed-in route makes
  Albert a Tactical Task through `src/lib/bug/notion.ts`, the only file that writes to Notion (payments are read in
  `src/lib/notion/payments.ts`, hard rule 2f). Rules in
  the repo CLAUDE.md, rule 8.

- **Sand steps → painted risers and stringers only (Albert, 2026-11-06: "Logic to not allow for glue and stain
  stringers when sanding steps! only white stringers or sand and stain stringers. Risers will also only be able to be
  painted white… It should grey the other option out if one is selected. Some sort of flag should be shown in the
  selections").** On one option, sanding the steps (Keep Existing Steps (Sand + Stain), a Sand & stain profile line)
  rules out oak-skinned (Glue and Stain) stringers and every riser that is not Paint Risers White, and either of those
  rules out sanding. Whichever is on the option first wins: the editor's picker greys the other out and says why; a
  line that clashes anyway (added before, or by a profile) carries a red flag in the editor, the builder and the quick
  form. Sanding shows `SAND_DISCLAIMER` wherever it is picked. A flag never stops a save or a send. Items are matched
  by record id first, then name. Rules: `src/lib/editor/sandRule.ts`, tested in `tests/sandRule.test.ts`.
- **Every new line starts at 1 (Albert, 2026-11-06: "All items always start off with value of 1 (for everything)
  unless otherwise edited or entered by another part of the system (aka preliminary quote)").** `NEW_QTY` in
  `lineFromEntry()` and `manualLine()` (`src/lib/editor/model.ts`); the quick form, the builder and the site sheets
  still set their own quantity; exclusions and notes keep none. Replaces the 2026-11-04 flat-row and per-staircase
  rules, which this covers. Tested in `tests/editor.test.ts` and `tests/discounts.test.ts`.
- **The material's math is shown (Albert, 2026-11-06: "sf typed + wastage % = actual sqft. Total is not editable.
  only the sf typed and wastage is").** Under a Materials line's quantity and waste boxes, "820 sf + 10% = 902 sf"
  (`wasteMath()` in `model.ts`, Qty × (1 + Waste) as `calc.ts` prices it); the ordered amount is worked out, never
  typed. The quick form's Material rows show the same line. Tested in `tests/sandRule.test.ts`.
- **The material first when it costs the deposit (Albert, 2026-11-06: "if the material cost is above the 35% or above
  the deposit requirement amount; then the wording should be - purchasing of the flooring material is required first.
  And the selected option of clearing material first is selected").** `autoSchedule()` picks the Material deposit
  whenever an offered option's material (`materialsDeposit()`, after the discount, with its HST) is 35% of its total
  or more, whatever the HST, with the first stage worded `MATERIAL_FIRST_WHEN`, "Purchasing of the flooring material
  is required first" (`materialFirstSchedule()` in `src/lib/pricing/schedule.ts`; paid in cash when nothing carries
  HST). The top-up after it brings any other option up to 35% and is hidden where the material covers it.
  `scheduleFlags()` still checks the HST rules only (`hstSchedule()`), so a schedule picked by hand is never newly
  blocked. Picking the preset the automatic one already is keeps it automatic. Tested in `tests/schedule.test.ts`.
- **The Send card in the editor (Albert, 2026-11-06: "Send option card WITHIN the 'edit' screen is also
  available").** The edit page builds the same card as the quote page (`sendCardData()` in
  `src/lib/quotes/sendCard.ts`, used by both) and the editor shows it under Customer and terms. The editor tells the
  card about its own unsaved changes through `EditorSend` (a same-tab storage read can't see them), so Send is off
  until autosave or Save lands, and each autosave refreshes the card so it checks what Airtable holds. Never in
  Customer view.
- **A stairs option is one section, Stairs: no Private, no separate Other (Albert, 2026-11-06: "any additional work
  PRIVATE section should never show rates. It should be the same as the rule for the stairs items"; then "simply
  eliminate the PRIVATE logic in stairs altogether. Only the OTHER section is visible. and Other section behaves like it
  does as any other section. just a header separation").** Other is the Stairs heading for lines with no Stair Item
  category (+ Add a typed line), like Steps or Landings. `addChoices()` offers a stairs option no Private or Other
  section, and the editor shows none. A line saved on a stairs option in Private or Other is read as a Stairs line
  (`stairsOptionLines()` / `STAIRS_FOLDED` in `src/lib/quotes/scope.ts`, used by `copyOption()`, `OptionSheet` and the
  editor), so it lands under Other and goes as a stair line: words and quantity, no unit price, amount or section
  total; no "Additional work" roll-up. Every section on a stairs option goes that way; add-ons keep their price. Display
  only: the line keeps its saved section, and a section never enters a total. Flooring options are unchanged. Tested
  in `tests/send.test.ts` and `tests/stairGroups.test.ts`.
- **Private is back on stairs options, staff only (Albert, 2026-11-06, later the same day: "Should we bring back the
  private section? Where for stairs only; explicitly says it will NEVER be shown to the customer").** This reverses the
  Private half of the note above; Other still folds into Stairs (`STAIRS_FOLDED` is `["Other"]`). A stairs option's
  Private lines are counted in its price and never reach the customer in any form: no lines, no "Additional work" row
  (`copyOption()` and `OptionSheet` skip the roll-up for a stairs option). The editor always shows the section on a
  stairs option, with `+ Add to private`, and `addChoices()` offers it. **Look B** (picked that day) says it plainly
  under the Private header: flooring, a purple banner previewing the customer's one line ("Additional work $X", the
  option's Private Line Name) and "The lines below are never listed"; stairs, a red one, "Never shown to the customer.
  Its $X is inside the stairs price." (`.priv-ban` in `globals.css`.)
  **2026-11-07 (Albert: "in Flooring: it will show at breakdown, but never lumpsum. How can we signify this clearly?"):**
  **look D**: the flooring note is one line with a **Breakdown / Lump sum** switch, starting on the way the last version
  went (`lastWay`, from `sendCardData`); Breakdown shows the line preview, Lump sum "not shown, inside the one price";
  on a preliminary Breakdown is disabled. Then "never listed line by line, no quantities or line prices, either way".
  The stairs note leads with a red **Never shown to the customer** tag: "not on a breakdown, not on a lump sum, not on
  the PDF or the email". The Send card says it under Pricing shown as **Flooring Private** for the picked choice and
  the chosen options, plus "Stairs Private never shows." when a chosen stairs option has any (`priv` on each
  `sendCardData` option, `privateRollup()`).
- **Two fees every option starts with (Albert, 2026-11-06), `src/lib/quotes/fees.ts`.** **Delivery**: Rate Card
  `Delivery | Standard Delivery | TITAN` (`recqMUZswPhpbrHuX`, $200 flat, cost 0: "we deliver. all margin"), a
  Delivery line the customer sees, on every flooring option of a **measured** version, never a preliminary.
  **Stair base fee**: the same Delivery row (Albert, 2026-11-07: "Stair Base Fee can just be named 'Delivery' and use
  the same line item"), in the Private section of every stairs option, even an empty one ("It should just start at
  $200, even with NO line items present"), preliminary or measured, so it is never shown. The separate `Other | Stair
  Base Fee | TITAN` row (`recRVDLbju11MTF0c`) made the day before is switched off, not deleted. `withFees()` adds them only when an option is made (+ Add option, + From quick
  form, the site and floor sheets' Build, a new preliminary's quick-form options in `start.ts`, a scope changed to
  Stairs) and when a preliminary is saved as the measured next draft (each flooring option gains delivery), never on
  load, so a fee someone removed stays removed. Nothing is added twice, and nothing at all if the Rate Card row is
  gone. Tested in `tests/fees.test.ts`.
- **Stair Site Sheet v7 (Albert, 2026-11-06/07).** Source `quote/sheets/stair-site-sheet-v7.html` (the first stair sheet
  with a source in the repo), PDF beside it; the on-screen copy `SiteSheetPaper.tsx` follows it. **B1-B3 Custom**
  "__ at (__ x __)": how many at full length x full depth, inches (`WidthCounts.other` / `otherWidth` / new `otherDepth`);
  the line reads `Step (RSO) (40" x 11.5")`, at the step's one price as before. **B4, 2 side open, riser to riser only**:
  36 / 42 / 48 hatched, "__ at riser length __" (`otherWidth`; a count an older sheet read still shows). **B5** is for the
  36 / 42 / 48 columns; a custom tread carries its own depth. **B8**'s 2 side open box reads "how many (custom) · measure in
  B8a"; **B8a** (Albert: "the diagram as shown in the image… 4 measurements") draws the tread from above with 1 riser to
  riser, 2 tread depth, 3 nose reach (riser end to outside of nose), 4 ear (nose behind the riser line)
  (`bullnoseMeasures`, one set; a second that differs goes in N1). Derive flags a custom bullnose with any measure blank
  and puts the measures in the bullnose line's words. **C1 Other** "__ x __", one landing of that size in feet
  (`landings.otherLength` / `otherWidth`; `otherLandings()` counts it as one, its oak at that size; still priced as a 3 x 3
  with a note naming the size). C and D moved to page 2 to make room. Claude's instructions read v7, v6 and v5
  (`prompt.ts`). Tested in `tests/sitesheet.test.ts`.
- **The Send card starts the way the last version went (Albert, 2026-11-06: "send card should also show and default
  to the 'breakdown' or 'lumpsum' selection of the previously sent version").** `lastSentWay()` in
  `src/lib/send/sendAs.ts` reads the newest sent version's frozen copy: `pricing` gives lump sum or breakdown, and a
  preliminary's options having a `range` gives range or exact. A draft's card defaults to it and says "Last version
  (v2) was sent as a breakdown." under Pricing shown (or Price shown). `lastSentWayFor()` in `send.ts`.
- **Prices given outside the app, and the twice-a-day recheck (Albert, 2026-11-13; vault `05_decisions/2026-11-13-quote-price-given-outside-app`: "read the context and update 2x a day… (internal comments, appts, 'ill let you knows' etc) before categorizing"; "When a manual quote is provided through sms or phone convo; the system should 'create' a draft… as a custom item in the install section with the price… mark it as 'sent' but note that it was given through another channel"; "app should read on its own. and use the already available quote. creating a new one only if it needs to"; "As of right now; no quote should auto sent"; "keep auto follow-ups off for now").** `runRecheck()` in `src/lib/quotes/followup.ts`, at `/api/followups/recheck` (key-gated like 2c'''), called at about 8am and 2pm Toronto by Vercel's cron since 2026-12-13 (`GET` at `5 13,19 * * *` UTC behind `CRON_SECRET`, then the follow-ups' key; `.github/workflows/quote-recheck.yml` is the manual Run button only; vault `05_decisions/2026-12-13-vercel-cron-app-jobs-first`). **First**, open quotes (not won, accepted or lost, with a GHL contact; the newest 80) have their thread read; `priceCandidates()` in `src/lib/followup/offchannel.ts` keeps our own human texts, emails and chats and internal comments (call summaries) with a dollar figure since the quote was made and since the last find, never the app's own notes or a customer's message; only those go to Claude (`offChannelPrompt()`, 25 a run), and `cleanOffChannel()` refuses an answer that doesn't point at one of them. **Firm** (one price for named work): an option on the newest version within a dollar of it, with or without HST, is used (`matched`); else, only when the newest version is a Draft, `addOutsideOption()` in `src/lib/quotes/outside.ts` adds ONE option named "Price given by text 2026-11-13" with ONE custom Install line, flat, qty 1, at the amount, HST charged only when the words said "plus HST" (`added`); on a version the app already sent nothing is added (`noted`). **Ballpark** (a range, "around"): `noted` only, never marked sent. The find is kept as Quotes → Follow Up `offChannel` (compare-and-swap) and a History line on the newest version. **Marked sent** (`sentOutside()`): a firm find with no app send after it. The version is not written: Follow up reads the draft as sent at the time the price was given (`waitingOrOutside()`), with the chip Sent by text / Sent by email / Given on a call and the note; All quotes shows the same chip; the Send card on the draft is headed **Send formal copy** with the note, and sends only on a person's press, the normal send. Auto follow-ups never take such a row (`autoWhy`). **Second**, every Follow up row in any section whose brief is over 4 hours old or stale is rewritten from the whole thread (40 a run). Nothing in the recheck sends anything to anyone. A contact with no quote in the app at all is not looked at yet.
- **Catalogue SKUs in the editor's Materials picker (Albert, 2026-11-17: "we should be able to also search for a SKU for
  flooring materials in the edit quote app from the catalogue").** In the Materials section only (never on a stairs
  option), the picker also asks `searchCatalogueAction()` (`src/app/q/[id]/edit/actions.ts` → `searchProducts()` in
  `load.ts`) after 3 characters: active catalogue products whose SKU, name, collection or brand hold every word, an exact
  SKU first, then a SKU starting with it (`rankProducts()`), 12 at most. Picking one adds a `product` line from
  `productLine()` in `src/lib/editor/model.ts`: "Name (SKU)", retail as the card price and catalogue cost as the cost
  snapshot, per sqft, qty 1, 10% waste (15% herringbone or tile, as `materialWaste()`). Premium does not mark it up
  (materials never are). The Customer view hides its cost. Read-only: the catalogue is never written. Tested in
  `tests/editor.test.ts`. **Box size (same day, Albert: "Can the material catalogue selection also show sf/b"):** both
  product pickers (this one and the quick form's Choose a specific product, its standard product too) show the
  catalogue's Box Size (sf) as "22.5 sf/box" (`boxText()`, `CAT.boxSf`); none on file shows nothing. Display only: it
  changes no quantity or price. **Whole boxes (same day, Albert: "a button calculator to help 'adjust' the quantity to
  match the desired types sf so that it becomes equal number of boxes"):** under a product line's material math the
  editor shows what it orders in boxes and, when that isn't whole, a **Round up to N boxes** button. `fullBoxes()` in
  `model.ts`: the next whole box up of Qty x (1 + Waste), and the quantity that orders it with the same waste, rounded up
  to the cent so it is never short (within 0.02 sf counts as whole). It changes the Qty only, never the waste. **Always,
  since 2026-12-01** (Albert: "a standard rule that the boxes always round up to the nearest box if there's a square foot
  per box… a tiny, tiny little edit, which is to adjust square foot per box"; vault
  `05_decisions/2026-12-01-quote-materials-round-to-whole-boxes`): the buttons are gone; `roundToBoxes()` runs in the
  editor's `apply` on every Materials line with a box size whose quantity, waste, product or box size changed (new lines
  too), the quick form's `buildPreliminary()` the same, so lines nobody touched never move. The box size is the line's own
  Quote Lines → **Box Size (sf)** (made that day), typed in the small box in its box math, else the catalogue's (`boxOf()`);
  the catalogue is never written. Box sizes
  come from `productBoxesAction()` → `productBoxes()` in `load.ts` (read-only, by record id) and live in the editor's
  state, never on the line, so the quote's fingerprint is untouched. Tested in `tests/editor.test.ts`.
- **Send-as permissions and Mark as sent in Settings (Albert, 2026-11-17: "for admin ALBERT only. I should be able to mark a quote as sent. without having to actually send it. Is it possible to mark certain permissions in a settings tab that I can edit? As of right now; Albert can choose to sent from anyone. including myself. Joey and Pourya are staff; and can send from either one of them except for alberts").** Two `emails` settings in `src/lib/settings/registry.ts`, group "Sending: who as whom", each Albert by default and each may be cleared to nobody. **Nobody else can send as** (`onlyThemselves`) replaces the hard-coded `ONLY_THEMSELVES` (still its default, and the pure functions' fallback): each address on it can send as anyone and is a choice only for itself; everyone else can send as each other (`sendAsChoices()` / `resolveSender()` in `src/lib/send/sendAs.ts`, given the list by `src/lib/quotes/send.ts`; invoices and receipts follow through `pickSender()`). **Who can mark a quote sent without sending** (`markSentEmails`, `canMarkSent()`): only they see **Mark as sent, send nothing** on a draft's Send card. `markQuoteSent()` in `src/lib/quotes/send.ts` runs the send's checks less email and text (`sendProblems(..., { markOnly: true })`), freezes the same copy and link (`buildCopy()`, shared with `sendQuote()`), and writes the version Sent, Sent By the person picked on the card, Sent To `Marked sent`, tracked, with an Edit Log line saying nothing went. Older versions are superseded, a change becomes the contract, typed lines are saved, as on a send. Nothing goes to the customer: no email, no text, no follow-up tag, no GHL comment. The Sent card reads "Marked sent <date>. Nothing went to the customer from the app".
- **Settings in tabs (Albert, 2026-12-12: "more easier to navigate with subtabs and a short description for what it
  controls, why, where etc. in each section/tab").** `TABS` and `SECTIONS` in `src/lib/settings/registry.ts` (display only):
  each setting's `group` is a section, each section sits on one tab (Follow up, Alerts, Sending, Payments, Pricing,
  Lightspeed & Hike, Access), and each tab says what it controls, why and where, plus a "Not here" line where a related
  switch lives elsewhere (Payments: Online Acceptance in Airtable Quote Settings). `src/components/SettingsForm.tsx` keeps
  every panel mounted (hidden), so typed values survive a switch; `?tab=<id>` opens one. **WhatsApp alert from** (`hotAt`)
  moved from "Follow up: score" to "Alerts"; keys and stored values unchanged. A new setting needs a section, or
  `tests/settings.test.ts` fails (the page still shows an unplaced group on the last tab rather than hiding it).
- **GHL's value follows every send (Albert, 2026-11-17: "yes, push the value to GHL on first send too. essentially it is always live data from the quote app").** A send or a Mark as sent of anything but a change sets the GHL opportunity's `monetaryValue` to what went out: `sentValue()` in `src/lib/quotes/group.ts` reads the frozen copy's options the way the Value column reads an offer and takes its `likely` (the recommended option per part, else the cheapest), with HST; flooring and stairs always count one of each (Albert, same day: "if there are stairs and flooring; add one of each. otherwise your logic"), so options group by scope, then part. `recordValue()` in `src/lib/quotes/send.ts` sends it through Make's `link` route (`buildValue()` in `src/lib/link/ghlRequest.ts`: value only, never stage, status or the accepted-quote link), skips a quote that already has a contract (acceptance and changes own the value then), and never stops a send; a failure is in the warning with the figure to type in. A change still goes through `recordContract()`. Notion follows GHL as it already does.
- **On a phone: installable, its own header, `phone.css` (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-app-installable-phone-shell`).** The staff app installs to the home screen (`public/manifest.webmanifest`, static so customer links never link it; icons in `public/icons/`, `appleWebApp` and `viewportFit: "cover"` in `layout.tsx`, staff deployment only; the manifest is in the proxy's OPEN_ON_STAFF so it loads before sign-in). No service worker: quotes are never kept offline. At 640px or less `PhoneBar.tsx` replaces the top bar: Back (to the page you came from in the app, else up a level), the page's name once its heading scrolls away, and a ⋯ menu in `Sheet.tsx`, the one bottom sheet for phone work. No bottom tab bar (taken out 2026-11-04). New phone rules go in `src/app/phone.css` and use its tokens (`--p-*`, 16px inputs, 44px taps), never another block at the end of `globals.css`; desktop and tablet are never changed by phone work, and the customer link is left as it is. The editor gets its own phone layout next, shown to Albert first. `tests/pwa.test.ts`.
- **The editor on a phone (Albert, 2026-11-29: "Build it", from the three-screen mockup; vault `05_decisions/2026-11-29-quote-editor-phone-rebuild`).** At 640px or less: the option tabs are a one-row switch with a + (`.ph-add`) that opens `.ed-tabs-add` as a sheet; `.ph-tot` shows the option's total and margin (staff only) under it; `.ohead` folds behind Option details (`.ph-fold`); each line row renders three phone-only cells in `row()` (`td.ph-sum`, the short row; `td.ph-head` and `td.ph-foot`, the sheet's heading and foot), and the tapped row itself becomes the sheet (`tr.ph-open`, fixed to the bottom), so every box and every edit is the desktop one; the header's `.actions` is the bar pinned at the bottom, with `.ph-send` scrolling to the Send card; Customer and terms starts folded. The header is not sticky on a phone (its blur would trap the pinned bar). All in `src/app/phone.css`; desktop hides every `.ph-*` piece. Margin shows only inside an open line, and Discard stays in the bottom bar (both as drawn).
- **The quote page on a phone (Albert, 2026-11-29, three grilling rounds; vault `05_decisions/2026-11-29-quote-page-phone-tabs`).** At 640px or less the page's blocks carry `data-ph` (Options, Customer, Send, or none) through `src/components/Ph.tsx`, and `QuoteTabs.tsx` sets `html[data-qtab]`; `phone.css` shows only that tab's blocks and orders the Send tab with `SEND_ORDER` (`src/lib/phone/tabs.ts`: Send, Accept for customer, Billing, Change, Accepted, then the send history and the edit log). On a computer `.ph-wrap` is `display: contents` and `.ph-only` blocks (the Job card, the Analysis link, the money strip, the empty Send line) are hidden, so the desktop is laid out as before. `MoneyStrip.tsx` pins the option's total, margin and profit (total only in Customer view) and opens the server-rendered `Financials` in a `Sheet`. `OptionSheet` rows carry the editor's phone cells; `LineSheets.tsx` opens a tapped row as a read-only sheet. Chat drives the `ConversationDrawer` with the `conv:set` / `conv:state` events. Edit is in the phone bar (`PhoneBar`'s `quote` prop, from `TopBar`), Duplicate in ⋯ under This quote; Edit carries `?opt=` so the editor opens on that option (`openOption`), on a computer too. The editor's pinned-bar rules are scoped to `.page.is-editor`; the quote page is `.page.is-quote` (`.qp` is All quotes' summary strip).
- **Options on a phone are a picker (Albert, 2026-11-29: "For sharif, I only see one option"; vault `05_decisions/2026-11-29-quote-phone-option-picker`).** The one-row option switch hid every option after a long first name, so at 640px or less the tabs (`.tab-grp`) are hidden and `OptionPicker.tsx` shows one button ("Option 2 of 5", `pickerCount()` in `src/lib/phone/tabs.ts`) that opens a `Sheet` listing every option with its full name, total and margin (staff only), Accepted and Not offered marked. The quote page passes `?opt=` links; the editor passes `onPick` (`setActiveId`) and keeps its + beside it. An option in several floorings is one row, "from" its cheapest. Computers keep the tabs.
- **No Analysis on a phone (Albert, 2026-11-29: "We do not need a mobile analysis option"; vault `05_decisions/2026-11-29-quote-phone-no-analysis`).** The phone-only Analysis button on the quote page's Options tab is gone; computers keep Analysis beside the option tabs. This replaces the Analysis link in the quote-page-on-a-phone bullet above.
- **The editor on a phone, like the quote view (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-editor-phone-tabs`).** The editor's blocks carry `data-ph` (Options: picker, strip, option card, exclusions; Customer: `details.ed-terms`, opened when its tab shows through `QTAB_EVENT`, and `CombinedPlan`; Send: `.ed-send`; none: the aside's Financials and customer card) and renders `QuoteTabs`, so phone.css's tab rules cover `.page:is(.is-quote, .is-editor)`. A draft's Save and Discard are portalled into `PhoneBar`'s `#pb-slot`; the pinned bottom bar and `.ph-send` are gone. The option's total is `MoneyStrip`; its sheet's Financials are one row of four figures (both pages). `OptionPicker` groups by scope (`pickerGroups()`). The line sheet flattens `td.item` and `.subins` with `display: contents` and orders the pieces; the row's own buttons give way to small "Back to card rate" and "Remove line" links in `td.ph-foot`, Remove confirming first. Section add rows are small links. Computers are unchanged.
- **Discounts on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-phone-discounts-area`).** In `PriceCard`, each discount item is two lines (name across; amount and a phone-only "Remove" label in the same button that shows ✕ on a computer), the add form folds behind "+ Add a discount" (`addOpen`, closed again after a successful add; CSS hides the fold on computers), and Accepted price puts Customer pays across and the other two boxes side by side. Every rule is scoped to `.page.is-editor .pc-disc` / `.pc-acc`, because `.pc` is also the Performance charts' class.
- **The line sheet as a settings list (Albert, 2026-11-29: option A, "but switch the price and cost order"; vault `05_decisions/2026-11-29-quote-phone-line-sheet-settings-list`).** Still the row as a sheet (`tr.ph-open`), with phone-only cells like `ph-head` / `ph-foot`, hidden on a computer: `td.ph-grp` group titles (Work only when there is a method, glue or contractor), `td.ph-mrow` (margin chip, staff only) and `td.ph-tail` ("Back to card rate" and "Remove line", moved out of the foot). Area and Note sit in `.ph-pair` wrappers (`display: contents` on a computer). `.phs-x` / `.phs-no` swap words on a phone (the switches' labels, the waste row, flag codes to `FLAG_WORDS`). Price is ordered above cost through `data-ph-label`. All rules are under `.page.is-editor` in phone.css; the quote page's read-only sheet (`LineSheets`) keeps the earlier rules.
- **Audited against the mobile rules (Albert, 2026-11-29: "audit it with the skills first").** The line sheet and the discounts area were measured against ceorkm/mobile-app-ui-design (max 4 sizes and 2 weights, 8-point grid, 44pt targets, one accent) and the redesign skill. phone.css's last block sets them to 13 / 16 / 17 / 20 px at 400 / 600, spacing in 4s and 8s, 44px boxes and buttons (the (i) keeps its look with a 44px `::after`), accent-coloured switches, tabular figures and press feedback. Phone and editor only.
- **One screen for a quote (Albert, 2026-11-29: "do I need the quote page. can we not fold that into an edit page"; vault `05_decisions/2026-11-29-quote-one-screen`), step 1.** `src/app/q/[id]/page.tsx` decides with `screenFor()` (`src/lib/quotes/screen.ts`): an editable version (a Draft, or a sent ordinary version, forwarded to its working draft when there is one, `looksForWorkingDraft()`) renders `EditorClient` there; a locked one (`isLocked()`: accepted, or a change that has gone out) renders the read-only page as before. The page builds the editor's extra pieces itself (it stays the one importer of the CompanyCam, site sheet and acceptance loaders, as the boundary test pins) and passes them as `slots` (description, actions, top, customer, acceptance, history), `jobTabs`, `job` (the Rooms / Site sheet / Photos / Payouts / Analysis panel for `?opt=<key>`, shown in place of the option until an option tab is picked) and `putOn`. `/q/<id>/edit` only forwards with `quoteHref()`, keeping `opt`, `swap`, `copy` and `all`; in-app links point at `/q/<id>`. After a save the editor reopens `/q/<version>?opt=<option>`: where the bullets above say the editor returns to the quote page, it now returns to itself. Step 2 opens locked versions in the same screen read-only.
- **Financials stay in view on a computer (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-desktop-financials-sticky`).** `PinOffset` measures the sticky `.ed-head` (or `.change-band`) and keeps `--pin-h` on the document; from 1081px `.ed-layout > .ed-side` and the quote page's right `.stack` stick at `--pin-h` + 12px and scroll themselves when taller than the window. Financials is first in both columns.
- **Blended Financials (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blended-financials-ticks`).** A `BlendTick` (`src/components/Blend.tsx`) in each option tab's corner (editor buttons and the read-only page's links) and in the phone `OptionPicker` list (`blendKey`). The ticks live in `src/lib/quotes/blendTicks.ts` (localStorage `quote-blend:<version id>`, one store so every tick and Financials move together), never Airtable. `blendedIds()` / `blendTotals()` (`src/lib/quotes/blend.ts`, pure, `tests/blend.test.ts`): accepted options always in, Not offered never, margin worked out again from the sums. `BlendFinancials` and `BlendMoneyStrip` show the sum ("Blended: N options", `Financials` `title` and `names`) or, with nothing ticked, the open option's own. Staff only.
- **Combined in the money sheet on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-phone-combined-financials`).** The phone's `MoneyStrip` always shows the open option; its sheet is `BlendSheet` (`src/components/Blend.tsx`): "This option" (the option's Financials) and "Combined" (a sticky blended total, margin and profit, every option as a checkbox row, then the blended Financials). The same ticks as the computer's tabs. `OptionPicker` has no ticks.
- **Customer information in the editor's header (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-customer-info-in-header`).** `CustomerCard compact` (`.ed-chead`: the figures there are, plus the Links and Terms chips, no name or quote number) is the editor's `slots.headCustomer`, between the titles and Save; hidden at 760px or less, where the full card is `slots.customer` in the phone's Customer tab only (`Ph only`).
- **The blend's breakdown (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blend-breakdown`).** `Financials` `parts`: each ticked option's total and margin, then "Together, with HST" (`.fin-parts`).
- **One screen, step 2 (Albert, 2026-11-29: "Read only as rows. Lets do it"; vault `05_decisions/2026-11-29-quote-one-screen-step-2`).** `src/app/q/[id]/page.tsx` renders the editor for every version; a locked one (`isLocked()`) with `readOnly` and `acceptedIds`. Read-only: no device draft is restored, `apply()` refuses every change, the option, its terms and the combined schedule sit in `fieldset.ed-lock` (disabled, `display: contents`), so lines are rows that don't open on a phone; the add buttons, Duplicate/Delete option, remove and add-line controls are hidden (`.page.is-readonly`). Put on contract stays outside the lock. Accepted options carry "Accepted" on their tabs and are always in Combined. The old read-only page body, `OptionSheet` and `LineSheets` are gone; the Airtable parity check that page showed (`agrees`) is no longer drawn.
- **Financials as a sequence, discounts that count, cost in red, a slim header (Albert, 2026-11-29: "The subtotal should become Total and mirror the Together, with HST amount. Lets make cost a red color instead… the discounts should also reflect the decrease in prices from single or selected options… The top bar is sticky on desktop but lets make it skinnier when scrolling down"; then, same session: "The financials should actual be: Calculated Total -> Discounts Offered -> Gross Profit -> Cost. So its showing the entire sequence… The blended 2 options can remain as they are shown"; vault `05_decisions/2026-11-29-quote-financials-total-discount-cost-slim-header` and `05_decisions/2026-11-29-quote-financials-sequence`).** `Financials` reads **Calculated total** (before discounts and HST) → **Discount offered** → **Gross profit** → **Cost**: calculated total - discount = subtotal = gross profit + cost. Subtotal is gone. Both come from `discountOffered()` (`src/lib/pricing/discounts.ts`, tested in `tests/discounts.test.ts`): the discount is every included Discounts-section line (typed, accepted price discount, contractor 10%) plus an old version-wide rate, for one option's lines or the ticked options' lines with their summed totals; the calculated total is the subtotal plus that discount, so the private above-list adjustment stays in it. The blended breakdown (`parts`, "Together, with HST") stays above the sequence as it was. Customer view, which hides profit and cost, ends on a **Total** with HST. The header's Terms chip uses the same discount (`discountChip()` in `CustomerCard`: one share, "Discount per option" or "No discount"). **Cost** is `.fin.bad`, red, its ring too. **The slim header:** the editor's `slimHead` adds `.slim` to `.ed-head` past 140px of scroll and drops it under 16px (the gap stops the shrink from flipping it back); on a computer (`min-width: 641px`) it keeps the crumb, the name, the customer's figures on one line and the actions, and hides the chips, description and Goes out as. `PinOffset` follows the new height, so Financials stay just under it. **Squeezed figures fixed (Albert, same day: "top bar is squishing when condensing. Make it left and right scrollable? with faint dividers on both unsquished and normal view"; vault `05_decisions/2026-11-29-quote-slim-header-scroll-dividers`):** the slim header never wraps; its figures keep their width on one line that scrolls sideways (thin scrollbar, a fade on the right edge), and in both sizes each figure has a faint left rule, clipped at the start of a row by the dl's overflow. **The status under the buttons (Albert, same day: "No changes is also misplaced; put right under the duplicate, discard and save button directly"; "Divider between those buttons and customer details as well"):** `.ed-head-r` holds the actions and, under them, the status, right-aligned, with a faint left rule when the customer's figures are in the header; in the slim header it is one row (status left of the buttons); at 760px and under it is `display: contents`, so the phone grid places both as before.
- **Rooms and Photos pull out from the side (Albert, 2026-11-29: "Can we put the Rooms, Photos be a side pullable tab like conversation is"; vault `05_decisions/2026-11-29-quote-rooms-photos-side-tabs`).** `src/components/JobDrawers.tsx`, staff only, rendered by `src/app/q/[id]/page.tsx` before `ConversationDrawer`: a `#edge-tabs` column on the right edge with Rooms (count) and Photos (when a CompanyCam project is linked); `ConversationDrawer` portals its own tab into the column when it finds it (first, `order: 0`), else keeps its fixed tab. One panel at a time: opening Rooms or Photos closes Conversation (`setConversationOpen(false)`), and Conversation opening closes them (`CONV_STATE`). Panels are 600px (`.side-panel`), the page makes room at 1400px and up (`html[data-side-open]`), Escape closes. Rooms stays mounted while closed so nothing typed is lost. Photos are read on the first open through `jobPhotosAction()` → `jobCamPhotos()` in `src/lib/quotes/sitesheet.ts`, which reads the quote's CompanyCam link from Airtable (never from the browser) and calls `loadCompanyCam()`, so the CompanyCam boundary (hard rule 2g) is unchanged. The editor's tab strip no longer lists Rooms and Photos; a phone keeps them in its Job card, and `?opt=rooms` / `?opt=photos` still open the pages.
- **"Just letting you know" notes are popups (Albert, 2026-11-29: "Messages with the options push the items too much. This should just be a popup instead. All 'just letting you know' should be a popup"; vault `05_decisions/2026-11-29-quote-notices-as-popups`).** `src/components/Toast.tsx` (`Toasts`, `Toast`): bottom centre, above the phone's pinned bar under 640px; each goes after about 6 seconds (longer for longer notes, 15 at most), stays while the pointer rests on it, × closes it. In the editor: Goes out as's note (red when the switch failed), the quick form's and copy-from-old-quotes' notes, the service level and crew notes, and Restored your unsaved changes (with Discard them; closing the popup keeps the work). Not popups: the save error (`role="alert"`), line flags, Not offered, and anything that needs an answer. A new informational note uses `Toast`, not a banner.
- **Goes out as in the Send card (Albert, 2026-11-29: "The times we decide if it is a prelim vs a measured is beforehand but also we could forget and change it after"; "yes build it"; vault `05_decisions/2026-11-29-quote-basis-in-send-card`).** `basisSwitch()` in the editor draws the one Preliminary | Measured switch twice: under the name (`"ed"`) and, through `EditorSend`'s `basis`, as `SendQuote`'s first row (`"sq"`, `.sq-basis`, with a line on what that basis sends). Same rules as before: Drafts only, never a change, Measured only once `prelimLocked`; both call `switchBasis()`, whose `router.refresh()` gives the card its new `preliminary`. Going Measured's popup now counts the flooring options that got Delivery and the added total with HST. Off the editor the Send card has no switch.
- **One tick per space, and the tabs grouped by space (Albert, 2026-11-29: "When a floor or stairs quote is in the same 'room' or space; the financials will switch between them and not select both. Also make a slight visual grouping in the line for easier visibility"; vault `05_decisions/2026-11-29-quote-blend-one-per-space`).** A blend option's `space` is `partKey()` (its Part, else its scope, the same rule acceptance uses). `blendedIds()` keeps one per space, an accepted option first, else the latest tick; `flipTick()` takes the tick off the space's other options (`rivalsOf()`); `heldBy()` stops a tick where an accepted option holds the space. All in `src/lib/quotes/blend.ts`, tested in `tests/blend.test.ts`; `BlendTick` (with `among`) and the phone's Combined list use them. The editor's tab row groups each scope row's tabs by space (`spaceGroups()`, first-appearance order) and, when a row holds more than one space, boxes each (`.tab-space`, its name on top, the tab's own Part label hidden).
- **Cost as a small line (Albert, 2026-11-29: "Should we put cost a smaller font so its out of the way?"; "yes do it"; vault `05_decisions/2026-11-29-quote-financials-cost-small-line`).** In `Financials`, Cost is `.fin-cost`: one 12px red line under Gross profit, its amount and its share of the price after discounts, no ring. It stays last in the sequence.
- **Won and Complete sorted by what to do, and cards for the current view (Albert, 2026-11-29: "Im finding it hard to look and decide on key information to act on"; "This is good lets build it"; "the top cards that get shown are mixed into the main cards. any ways to make it more for the current view"; "The Complete tab also has the same problem as the Won"; vault `05_decisions/2026-11-29-quote-won-list-act-now`).** `nextStep()` in `src/lib/projects/next.ts` (pure, `tests/projectsNext.test.ts`) gives each job its group (Act now, Coming up, Nothing to do), the next step in words, the money it is about, the one button (`second` / `final` request, `address`, `link`) and the tags the cards filter on (Won: `due`, `week`, `fix`; Complete: `owing`, `ready`, `asked`, `notready`), from the rules already in `status.ts` and `request.ts` (on site, second owing, deposit owing, Ready to Collect, requested, paid on completion). `ProjectList` (`src/components/ProjectList.tsx`) draws one line per job, Nothing to do folded; only money due now (Won's `due`, Complete's `ready`) is red and counted in Act now's total; the old `ProjectLine` (without its buttons), the quote number, version, last opened and versions are behind the arrow. `ProjectCards` replaces the old `CollectStrip` and filters the list; the sales cards (`Pulse`) show on every other view and no longer on Won or Complete.
  **Versions folded (Albert, 2026-11-29: "expanding shouldnt expand the entire history of all quotes. just keep that unexpanded").** Behind the arrow the versions and their send history are folded under **Show versions and history (N versions)** (`ProjectVersions` in `src/components/QuoteList.tsx`); the history is read only once that is opened. The other views are unchanged.
- **No payment plan on Won (Albert, 2026-11-30: "yes build the fix"; vault `05_decisions/2026-11-30-quote-won-no-payment-plan`).** A job won outside the app (store or GHL) has no contract on its quote, so `projectPlan()` uses Notion's Value Approx with no stages, and every stage sum is $0. `nextStep()` used to read that as Paid up to date and fold it under Nothing to do (Dante, PP-492, on site and owing). Now, on the Won view, a plan with no stages and a balance is **No payment plan**, its sub the start (or On site / No start date yet) and the balance owing, `due` the balance with `dueWhen` "balance": Act now once on site or starting within 7 days, else Coming up. It carries no `due` tag, so it stays out of Due now and isn't red: nothing says how much of the balance is due yet. Paid in full, it is Nothing to do as before. An address to confirm still comes first. Complete already went by the balance and is unchanged. Tests: `tests/projectsNext.test.ts`.
- **The editor header's ⋯ menu (Albert, 2026-11-30: "go with option 2"; vault `05_decisions/2026-11-30-quote-editor-header-more-menu`).** On a computer, Duplicate quote and Create CompanyCam + folder are no longer buttons in the header row: they are items in a ⋯ menu beside Discard (`QuoteMore` in `src/components/QuoteMore.tsx`, the app's `acct-pop` menu, Escape or a click away closes it). Which items it holds is `quoteMoreItems()` in `src/lib/quotes/moreMenu.ts`, the same rules as the buttons had: Duplicate when the version has options, Create CompanyCam + folder when the quote is on a GHL contact and has neither its folder nor its CompanyCam project; with neither there is no ⋯. Create CompanyCam + folder still asks to confirm and shows its answer under the row. A phone hides the ⋯ (`phone.css`): Duplicate is in the phone bar's ⋯ and Create CompanyCam + folder in the Job card (`JobFilesButton`, unchanged). Customer view shows neither. Tests: `tests/quoteMore.test.ts`.
- **Delete quote, project and opportunity (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-delete-quote-project-opportunity`:
  "Lets put a 'delete quote, projects and opportunity' button in the ... dropdown… BUT only available for Albert. And needs
  type 'Delete' to confirm").** The last item in the editor header's ⋯ menu (`QuoteMore`, `quoteMoreItems({ canDelete })`),
  shown only when `isDeleter()` (Albert's address, `DELETERS` in `src/lib/quotes/deletePlan.ts`) and the version is on a quote.
  It opens a confirm box (`src/components/DeleteQuote.tsx`) that first reads what would happen (`deletePreview()`): the GHL
  opportunity deleted for good (the contact stays), the Notion Titan Projects row moved to Notion's Trash (30 days to
  restore), the OneDrive job folder moved to the recycle bin, each skipped with the reason when the quote has none or another
  live quote uses it (a folder outside PROJECT FILES is left for a hand delete); and any money on the quote, "Allow, but
  warn": invoices and receipts issued and payments in the Master Payments Log. The red button stays off until **Delete** is
  typed exactly; the server checks the word and Albert again (`deleteQuote()` in `src/lib/quotes/deleteQuote.ts`). The three
  outside parts go through Make 5078521 ("Quote app → Delete (Albert only)", its own hook and key, `deleteElsewhere()`); then
  the quote and every version get **Deleted** ticked and Quotes → **Deleted Log** a dated line (who, when, each part, the
  money). Nothing is removed from Airtable: the client skips ticked rows on every read (`withoutDeleted()`, a 404 by id), so
  the quote leaves All quotes, Follow up, Won and Complete, TOQ, the crons and the booking match, and its customer links stop
  working. Untick Deleted on the quote and its versions to bring it back (the GHL opportunity doesn't come back). Hard rule 2h.
  Not on a phone yet (the phone bar's ⋯ doesn't hold it). Tests: `tests/deleteQuote.test.ts`, `tests/airtableDeleted.test.ts`,
  `tests/boundary.test.ts`.
- **A +C/O credit parks a Lightspeed return sale (Albert, 2026-12-06; vault `05_decisions/2026-12-06-pack-extras-returns-staff-rules`:
  "i want the simpler version instructionally to staff", then "ok go").** The first pack of a job is completed on account in
  Lightspeed (`@pack PP-####`), and everything after it is a new sale with the PP number: positive going out, negative coming
  back. So when a +C/O Credit sends whole boxes back, the app asks Make ("Quote app -> Lightspeed C/O return (park)", Make
  5088269) to park one negative sale per credit line, after the change is saved (`parkReturns()` in `src/lib/quotes/coReturn.ts`,
  rules in `src/lib/change/coReturn.ts`, the request in `parkCoReturn()` in `src/lib/make/client.ts`). The request carries the PP
  digits, the product's Lightspeed id (catalogue `Lightspeed ID`, `productLightspeedIds()`), square feet (boxes x Box Size) and
  the line's words. Make finds the job by PP, its pack line in Notion Project Costs, then the pack sale in Lightspeed, and parks
  (SAVED) a sale on the pack's customer at the pack's price and tax, `PP-#### C/O credit: <words> (quote app, <date>)` in the
  note. It never completes, edits or deletes a sale; staff complete it when the boxes are in, as a refund or store credit
  (Lightspeed won't put a return on account; Albert, 2026-12-06, vault `05_decisions/2026-12-06-returns-refund-or-store-credit`), and the Lightspeed
  sync reads it as a RETURN. The C/O card shows the parked sale's number. When it can't (switch off, no PP, no Lightspeed id or
  box size, no pack sale yet, product not on the pack, Make didn't answer) the card shows the RETURN post to copy as before,
  with the reason. Off until Settings, Lightspeed, "C/O credits park a Lightspeed return" is on and `QUOTE_MAKE_LSRETURN_HOOK` /
  `QUOTE_MAKE_LSRETURN_KEY` are set (hard rule 2b). Tests: `tests/coReturn.test.ts`, `tests/boundary.test.ts`.
- **The +C/O credit picker shows the SKU and whether it's on the pack (Albert, 2026-12-06; vault
  `05_decisions/2026-12-06-co-credit-sku-and-pack-check`: "a. yes, b. ok").** The first live test credited a cedar the pack
  didn't have, and nothing said so before the save. Now each contract line in the Credit picker shows its catalogue SKU and
  sf/box, and the search matches the SKU (`productCodes()` in `src/lib/quotes/load.ts`, `CreditLine.sku`). When Credit is
  chosen, the card asks once for the pack check (`coPackCheck()` in `src/lib/quotes/quickChange.ts`, `packCheck()` in
  `src/lib/quotes/coReturn.ts`, rules `parsePackAnswer()` / `packMarks()` in `src/lib/change/coReturn.ts`): the same Make
  scenario 5088269 in check mode (`checkCoPack()` in `src/lib/make/client.ts`, sends `{key, pp, check: "1"}` only) answers
  with the products on the job's pack sale, and every boxed line reads "On the pack R-…", "Not on the pack R-…: no return
  will be parked", or "No Lightspeed id". In Make every park route requires `check != "1"`, so the check reads only. It needs
  the hook and key but not the Settings switch, and it informs: a credit off the pack can still be saved (the RETURN post
  is used). No PP number, no pack yet or no answer: no marks, with the reason when Make gave one.
- **The Claude connector (Albert, 2026-12-12; vault `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`,
  amending `2026-12-12-quotes-app-claude-connector`).** The read-only Python connector in titan-agents is retired; the
  connector lives in this app at `<QUOTE_STAFF_URL>/mcp`. Reads (`src/lib/mcp/read.ts`): every field of a quote, its
  versions, options and lines by fields.ts names, cost, profit, margin, payouts, instructions, the customer link; staff
  time to Albert only; deleted quotes only when asked, marked. Writes (`src/lib/mcp/tools.ts`, `edits.ts`): start a quote,
  edit a Draft's options and lines through the editor's own functions (a typed unit price is the override the editor
  marks), save as the next version, change orders, basis, description, building, payout cards, special instructions,
  the follow-up note. Guarded (`src/lib/mcp/guarded.ts`): preview then confirm code for sends, payment requests,
  invoices, accept, lost and payout card final; test mode emails the person's own GHL contact until Settings' Claude
  connector switch is on, and accept is refused until then. Env: `QUOTE_MCP_SIGNING_KEY` (32+ chars), `QUOTE_MCP_READERS`
  (`@titanfloors.ca`); the address is `QUOTE_STAFF_URL`, else the production domain, as `staffUrl()`. Hard rule 2i.
- **A flooring's details behind an (i) (Albert, 2026-12-19; vault `05_decisions/2026-12-19-quote-flooring-details-info`:
  "hover/click over an i in the materials flooring section, to see MORE details for the floor"; "it could open a modal
  for it; then also link to the askbert page"; "as well as a link to the company page, pdf, price list").** A catalogue
  flooring line in Materials, and each row of Floorings the customer can choose, has an (i): hover for the main specs,
  click for a popup with everything (swatch, specs, checkboxes ticked, warranty, box, stock, salesperson notes) and links
  to the desk's product page (`/p/<sku>`, photos, prices, Ask Bert; `NEXT_PUBLIC_DESK_URL`, else the desk's Vercel address),
  the supplier's price list (with its Effective Date, same day) and product page (https only). Read once per product per visit through
  `productDetails()` in `load.ts` (`CAT_INFO`, read only, quoters only); pure rows in `src/lib/editor/productInfo.ts`,
  the (i) and popup in `src/components/editor/ProductInfo.tsx`. Staff only, never in Customer view. The public website
  gets a link when it has product pages.
- **The staff list's backup copy (Albert, 2026-12-23: "Keep a backup copy"; vault `05_decisions/2026-12-23-quote-staff-list-backup-copy`).**
  That morning a staff `edit_quote` was refused because Notion answered 404 for Staff Roles. Staff Roles and the playbook
  stay in Notion, where Albert edits them; the app now keeps the last good copy of each in App Settings rows
  (`staffBackup.roles`, `staffBackup.page.<all|office|pm|admin>`), saved after a good read when it changed, or every six
  hours. When Notion can't be read, a copy under seven days old answers (`BACKUP_MAX_AGE_MS`), a Paused tick included, and
  `staff_playbook` adds `from_saved_copy` and a note with the copy's date. Older or missing: the list is unreadable and
  changes through Claude stop, as before. A change made in Notion while it can't be read (a new Paused tick) reaches the
  connector only once Notion reads again. The rows aren't settings: the Settings page never shows or saves them.
  Rejected: the list moved into the app's code or settings (a change would need a deploy or a second place to edit), and
  Notion alone (any Notion problem stops quote changes through Claude). `src/lib/staff/backup.ts`, `backupStore.ts`,
  `tests/staffBackup.test.ts`.
