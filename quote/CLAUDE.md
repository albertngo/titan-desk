# quote/ — the quoting app

Titan Flooring's quoting tool: one tab per complete option, work-type sections, card rate
vs override on every line, an Analysis tab. Its own Vercel project and its own address,
built from this repo (Albert, 2026-10-11). These rules sit alongside the repo-root
CLAUDE.md; where they differ, this file governs `quote/` and nothing outside it.

## Where things live — index

The full text (101 bullets: data model, GHL, Notion, Make scenarios, pricing, sending, customer
page, booking and more, each with its date and Albert's decision) is in
**`quote/docs/where-things-live.md`**, moved there verbatim on 2026-11-08. Search it
(`grep -n "<topic>" quote/docs/where-things-live.md`) and read the bullet before you change the
behaviour it describes. A new rule goes there, with a line here. A code comment citing
`quote/CLAUDE.md` for one of these bullets (e.g. "What's new") means that file.

- Quotes and rates live in Airtable
- Words (Albert, 2026-10-14)
- GHL owns the customer.
- The copy follows GHL (2026-10-14).
- Where the site address comes from (Albert, 2026-10-15).
- One shared name
- Supabase is used for sign-in only
- `src/lib/calc.ts` is the only place money is computed
- The editor keeps drafts on the device
- Autosave and the Send guard (Albert, 2026-11-05: "grey out the send button if there is an outstanding unsaved version"; "yes build autosa…
- Every panel autosaves like the editor (Albert, 2026-12-11; vault `05_decisions/2026-12-11-quote-panels-autosave-like-editor`): Payouts, crew notes, Rooms, Special Instructions, site sheets, description; `useAutosave()`; Mark final / reviewed / checked stay buttons.
- Saving (milestone 3, 2026-10-14).
- Linking (2026-10-15).
- Confirm address (Albert, 2026-10-15).
- Fix address (Albert, 2026-10-21).
- A won job's address follows Notion (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-won-address-from-notion`): Street Address and City from the Notion project, marked Confirmed, read when the quote opens.
- The GHL contact follows a won job's Notion address (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-won-address-to-ghl-contact`): street and city through Make's link route after the page draws, postal code kept, a Notes line.
- A repeat customer's address (Albert, 2026-12-17; vault `05_decisions/2026-12-17-quote-repeat-customer-address`): New quote flags a contact address already quoted and asks new site / same site / not known yet; another quote's site is never copied onto a quote.
- Address arrived (Albert, 2026-10-27: "filled auto").
- Two ways to start a quote (Albert, 2026-10-18).
- Copy options from a past quote (Albert, 2026-11-16).
- Create CompanyCam + folder (Albert, 2026-11-16).
- Where they found us (Albert, 2026-10-27).
- The preliminary's option is named for what it installs (Albert, 2026-10-31).
- Several options from the quick form (Albert, 2026-10-31).
- Quick form = the preliminary (Albert, 2026-10-15; phone layout 2026-10-18).
- The waterfall: a choice, then its options (Albert, 2026-11-06: "the selection of the common items have the OPTIONS come up when chosen… I…
- Material tied to the install (Albert, 2026-11-06: "for every install option; I can PICK whether there will be materials needed or not… th…
- Moulding is its own section (Albert, 2026-11-06: "Can we have Moulding be its own category; right under Install for the Flooring? So thos…
- Material square feet against the install (Albert, 2026-11-06: "a check for sf of flooring; and sf of install. This should usually fall in…
- Delivery with no flooring material (Albert, 2026-12-16; vault `05_decisions/2026-12-16-quote-delivery-no-material-warning`): a flooring option charging Delivery with no sf material gets a warning in the editor and on the Send card; never blocks.
- Stairs on the preliminary (Albert, 2026-10-18; presets 2026-10-20; Stair Item lines 2026-11-02).
- One standard Stair Item per staircase on the quick form (Albert, 2026-11-07: "from the quick form, lets only ever use those standard line…
- The wording follows the Stair Profile lines (Albert, 2026-11-07: "when in a preliminary; on an option; the description/customer wording s…
- The stair builder (Albert, 2026-10-20).
- Stairs grouped by category, and always one price (Albert, 2026-10-28).
- One wording, one line for the customer (Albert, 2026-11-02: "I don't want to confuse the customer with the different types of steps invol…
- Each Stair Item has its own unit (Albert, 2026-11-04: "an option column for the units name for each stair item… And the rest of the app u…
- A Stair Item's cost is Labor Cost + Material Cost (Albert, 2026-10-31)
- Stairs is its own section again (Albert, 2026-10-18)
- The GHL mobile-quote workflow is retired (Albert, 2026-10-18).
- Follow-up tags (Albert, 2026-10-27).
- Open tracking (Albert, 2026-10-27).
- Time spent, by the customer and by staff (Albert, 2026-11-28; vault `05_decisions/2026-11-28-quote-time-tracking-customer-and-staff`): active time only; staff time stored, shown nowhere, and never mentioned to staff, What's new included (Albert only).
- Time on quotes (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-time-on-quotes-page`): `/toq`, shown as TOQ (2026-12-01, vault `05_decisions/2026-12-01-quote-time-page-named-toq`), Albert alone (`TIME_VIEWERS`, not the admin list), read only; his menu link only; no What's new entry.
- Customer view (Albert, 2026-10-15).
- Sending (milestone 4, Albert 2026-10-15).
- The email and the text (Albert, 2026-10-22: recreate the GHL "Rough quote is ready" template and improve on it).
- No prices in a message before acceptance (Albert, 2026-12-15; vault `05_decisions/2026-12-15-no-prices-in-messages-before-acceptance`): quote and preliminary emails and texts, and follow-ups, state no amount; the link has them; the Q-number stays; after acceptance unchanged.
- Choosing which options go (Albert, 2026-10-24).
- Options side by side on the customer's page (Albert, 2026-10-31; vault `05_decisions/2026-10-31-quote-options-side-by-side`: "it should s…
- The staff screens' look (Albert, 2026-11-07: "navy, yes make accept secondary").
- A preliminary goes as a range (Albert, 2026-10-27).
- Sent from the person signed in (Albert, 2026-10-22).
- The sender on the GHL contact (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-sender-assigned-or-follower`): after a send, assigned if nobody is, else a follower; never removes anyone; Make 4975508 `assign` / `follow`.
- Who worked on a version (Albert, 2026-10-22).
- Show history on All quotes, and the staff note (Albert, 2026-11-20).
- The customer deployment (2026-10-15).
- Service level (Albert, 2026-10-16).
- Roy is the default installer (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-roy-default-installer`): new work goes to Roy when he has the row, unnamed payout lines (stairs) to Roy's card; Disposal to John (APS), Delivery offers anyone active, Materials show no supplier.
- Crew per option (Albert, 2026-10-16).
- HST per material line (Albert, 2026-10-16).
- Charge HST is per option (Albert, 2026-11-04: "for the HST application at the bottom; I'd like for it to ONLY apply for the option it is …
- Swappable material (Albert, 2026-10-16; corrected 2026-10-28).
- Flooring choices (Albert, 2026-11-26; vault `05_decisions/2026-11-26-quote-flooring-choices`): one option in up to four floorings, labour shared.
- Linked materials, wide-plank glue and choices on several installs (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-wide-plank-glue-and-linked-materials`): a material's Install select, sf follow; wrong type blocked; 7 in+ hardwood on Nail down gets glue assist, a hand-picked method is locked; one flooring per install, every combination (8 at most).
- Cards never move (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-cards-never-move-details-behind-info`): extra detail behind an (i) (`Info.tsx`) or a scrolling box, long names one line; app-wide.
- The customer's conversation (Albert, 2026-10-20).
- Lump sum is the default, always (Albert, 2026-10-22).
- The Private section (Albert, 2026-10-22).
- Accepted price (Albert, 2026-10-22; above the list blocked 2026-11-04, see The price card).
- The price card (Albert, 2026-11-04; the accepted price is what the customer pays, HST included, 2026-11-21).
- The customer always sees the discount (Albert, 2026-11-03: "All quote links and PDF should show the client what the discounts are").
- If they accept a price (Albert, 2026-10-22).
- Rooms (Albert, 2026-10-27).
- Site sheet (Albert, 2026-10-28).
- Site sheets from CompanyCam, and the Flooring Site Sheet (Albert, 2026-11-03: "build the sheets from companycam into rooms and flooring l…
- The payment schedule (Albert, 2026-10-27: "update the payment structure to be editable").
- A schedule per option, the combined schedule, and a final 20% (Albert, 2026-11-26; vault `05_decisions/2026-11-26-quote-schedule-per-option-and-combined`).
- Fewer presets; cash follows the option (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-schedule-presets-trimmed-cash-automatic`): 35 / 35 / 30, Material deposit, Paid on completion; cash words from the option's HST, `payFollowsHst()`.
- The bundle discount (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-bundle-discount`): dollars off two or more Parts taken together, a default and specific combinations, one applies, typed by hand, never on a preliminary.
- Acceptance (Albert, 2026-10-27: "it is always best to have an accept step").
- Scopes: flooring and stairs on one quote (Albert, 2026-10-28: "For stair quotes, generally I like to keep them separate from the flooring…
- Won (2026-10-27).
- Editing a change is marked (Albert, 2026-10-31: "make it a little bit more obvious").
- Changes after acceptance (Albert, 2026-10-27: "verbal, sent for record").
- The contract is a list of pointers (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-contract-from-any-version`).
- Parts and Not offered (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-one-working-quote`).
- Areas, split by scope (Albert, 2026-12-17; vault `05_decisions/2026-12-17-quote-parts-are-areas-scope-splits`): Part is Main floor / Upper floor / Basement; one flooring and one stairs option per area; the customer's choices in one box per area.
- One working quote (Albert, 2026-10-30; vault `05_decisions/2026-10-30-quote-one-working-quote`).
- Put on contract, swap from any version, schedule restaged (Albert, 2026-10-30; step 2 of the contract).
- What an option can add follows its scope (Albert, 2026-10-30: "For stairs, the only options should be from stair items. And the select op…
- After the first acceptance, everything is for the record (Albert, 2026-10-31; vault `05_decisions/2026-10-31-quote-changes-for-record`).
- Invoices and receipts (Albert, 2026-10-30).
- Statement until paid in full, then Receipt (Albert, 2026-11-28; vault `05_decisions/2026-11-28-quote-statement-until-paid-then-receipt`): the R- document's title follows its balance; number and file name unchanged.
- How the documents go out, and the payment text (Albert, 2026-11-28): statement projects text first, no link, email manual and link only; invoices text and email with the link; the text shows Total bill / paid so far / owing now; references on invoices only.
- Deposit reminders and paid on completion (Albert, 2026-11-28): automatic deposit reminder 7 days before the start (skipped if the acceptance or a reminder already landed that week), or 5 days after acceptance for a job with no start date; the "Paid on completion" plan (editor preset) gets no automatic payment messages, customer words with no deposit, and a follow-up a month after the end (2 months until 2026-12-01; AMICA in practice).
- The HST flips after a number was issued (Albert, 2026-10-31,
- An overpayment can read as Paid in full (Albert, 2026-10-31: "in case it backfires on us, I would rather it be paid in full").
- Photos (Albert, 2026-10-30: "display all those photos with their proper timestamps and descriptions, mirroring company cam itself").
- A won job's Notion project is filled from the quote (Albert, 2026-12-06; vault `05_decisions/2026-12-06-quote-app-fills-won-notion-project`, amended `2026-12-06-change-order-contractor-swap-updates-notion`): Contractor, Assign Disposal, Assign Delivery, Project Type, address, Quote Link, CompanyCam Link, only when empty, on opening a won quote; a sent change moves people Notion still holds from before it. `src/lib/projects/wonFill.ts`.
- Create Notion project before acceptance (Albert, 2026-12-30; vault `05_decisions/2026-12-30-quote-create-notion-project-before-acceptance`): the ⋯ menu makes or links the Titan Projects row; Notion Project URL set with Project Number blank means early, and only acceptance saves the PP number. `src/lib/projects/early.ts`.
- Installer Project Week (Albert, 2026-11-24): Mark final writes the card to Notion Project Costs; each installer's own page, Send buttons in Notion.
- The QA dispatch in the app (Albert, 2026-12-11; vault `05_decisions/2026-12-11-qa-board-in-quote-app`): Notify Contractor and the Sunday send rebuild each contractor's work orders board and text it with what changed; `src/lib/qaDispatch/`, `/api/qa-dispatch`, test phone until `QUOTE_QA_DISPATCH_SEND` is live.
- Two contractors on different days (Albert, 2026-12-02; vault `05_decisions/2026-12-02-crew-schedule-two-contractors`): Notion Crew Schedule gives an installer their own dates on Project Week; no row, the project's; pay and customer messages stay on the project dates.
- Job photos for installers (Albert, 2026-11-25; vault `05_decisions/2026-11-25-installer-photo-gallery`): `/g/<token>` on the customer deployment, every CompanyCam photo with its description, signed by QUOTE_GALLERY_KEY.
- Special Instructions for installers (Albert, 2026-12-10; vault `05_decisions/2026-12-10-special-instructions-panel`): the Instructions tab (line notes on the accepted scope, manual items, pinned photos) in Quotes → Installer Instructions, staff only, shown word for word in a toggle on Project Week; the SMS only flags it.
- Pinned photos go first in the job gallery (Albert, 2026-12-10; vault `05_decisions/2026-12-10-pinned-photos-first-in-gallery`): signed pins in the `/g/` link, "Read this first" at the top, the app gallery as Scope photos when there are pins, one pointer line on the page; no photos uploaded to Notion.
- Special instructions: capture as you go, review on one screen (Albert, 2026-12-10; vault `05_decisions/2026-12-10-special-instructions-capture-then-review`): Quote Lines → Installer Note in the editor, pre-filled on the Instructions tab after acceptance (the tab wins); a payout card's Note for the crew; Mark reviewed with "Changed since reviewed"; sends never hold back, the run notes unreviewed jobs; job tabs in work order.
- The crew link (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`): "For your crew (no pay): <link>" under each job on Project Week, one job per link, `/w/` on the customer deployment from Airtable Crew Pages, no pay ever; Titan Team → Crew Language, free text translated by Claude and cached, English under each line.
- Payout cards (Albert, 2026-11-04: "we have to also send the contractor a payout form… select the final sent options and summarize for the…
- One contractor name, picked from Titan Team (Albert, 2026-11-28; vault `05_decisions/2026-11-28-one-contractor-name-titan-team-dropdown`): the payout card's contractor is a select of Notion Titan Team people, linked by row id; no typed names.
- A new contractor is picked on the quote (Albert, 2026-11-28; vault `05_decisions/2026-11-28-new-contractor-from-the-quote`): the save makes their Titan Team row and Needs Review Rate Card copies that follow their source.
- Typed lines saved for next time, and logged (Albert, 2026-11-01: "When we add custom items and the quote ends up being SENT… make it so t…
- Typed lines: a popup with labor and material (Albert, 2026-12-06; vault `05_decisions/2026-12-06-quote-typed-line-popup-labor-material`): Labor/Material cost and price and the contractor in a popup; the line shows Labor and Material boxes; Quote Lines → Typed Contractor.
- All quotes (2026-10-15).
- Building Type (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-building-type-field`): required on New quote for either basis, saved to Quotes → Building Type, changeable in the quote header; the first-day text reads it.
- Quote Description (Albert, 2026-11-03: "When we are quoting lets say; AMICA Stephen. It is ALWAYS at 200 Kenneth… But a different unit; o…
- Value, Follow up and the strip on All quotes (Albert, 2026-11-07: "Build value, follow up filter and summary strip").
- The strip's period and history (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-strip-period-history`): Week / Month / Quarter / Year / All time with arrows; Out with customers by sent date, Accepted by yes date, six bars each; a card filters the list.
- Won, Complete and collecting (Albert, 2026-11-27; vault `05_decisions/2026-11-27-quote-complete-filter-and-final-payment`): Complete after Won from the Notion end date, Ready to Collect mirrored, second payment due, the payment plan popout. Read only.
- +C/O, the quick change order (Albert, 2026-11-27, step 3): lines added from Won and Complete to the project's change through Make a change and the editor's save; a Draft to review and send for the record.
- +C/O kinds, costs and the Changes log (Albert, 2026-12-02; vault `05_decisions/2026-12-02-quote-change-order-kinds`): Work (typed needs our cost), Credit (lowers a contract line, boxes back), Discount (reason, no cost); Quote Lines → Change Kind; Changes and costs under each job.
- A +C/O credit parks a Lightspeed return sale (Albert, 2026-12-06; vault `05_decisions/2026-12-06-pack-extras-returns-staff-rules`): boxes back on a Credit park a negative sale copying the job's pack (Make 5088269), staff complete it as a refund or store credit (never on account, vault `05_decisions/2026-12-06-returns-refund-or-store-credit`); else the RETURN post. Settings switch, off.
- The +C/O credit picker shows the SKU and the pack check (Albert, 2026-12-06; vault `05_decisions/2026-12-06-co-credit-sku-and-pack-check`): SKU and sf/box on each line, search by SKU; each boxed line on or off the job's pack, read through Make 5088269 in check mode (reads only).
- Lines bought outside and +Cost (Albert, 2026-12-02; vault `05_decisions/2026-12-02-quote-change-kind-and-bought-fields`, amended `2026-12-06-quote-bought-chip-every-line-stock-auto`): Quote Lines → Bought on every line, Stock automatic, Outside makes a Materials (External) line in Notion Project Costs with Quoted Cost; +Cost for Settings' list.
- +Cost folded into +C/O (Albert, 2026-12-06; vault `05_decisions/2026-12-06-quote-plus-cost-folded-into-co`): a fourth tab, Cost, every quoter since the same day (vault `05_decisions/2026-12-06-quote-cost-open-to-all-quoters`; Settings' +Cost list retired), each cost showing who added it; +Cost's categories, no labor; straight to Notion Project Costs on save, never on the change; a costs-only C/O saves no draft. The tab lists the project's costs already in Notion and warns on a same-amount twin.
- Fix and Remove a cost (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-cost-fix-and-remove`): on the app's own +Cost lines only, for whoever added them or an admin (Settings, Access), never once paid out. Changed in place with a dated note on the Notion page; Remove sets $0 and prefixes the name `Removed: `; the app never deletes a line. `changeAddedCost()` in `src/lib/notion/projectCosts.ts`.
- Quoted against final (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-final-numbers-everyone-live`, `-no-commission`, `-only-when-complete`): at the top of Show numbers, changes and costs, every quoter; figures only once Notion's end date has passed and Project Financials has Costs Complete ticked; quoted (before HST), change orders, Notion's own profit with its margin on the contract's price before HST (Notion's Revenue is never converted: it carries HST and nothing says if a job was HST-free or partial, Albert 2026-12-07), the difference and why it moved; profit and margin, never commission. `src/lib/projects/finalNumbers.ts`. Needs Project Financials shared with the payout integration in Notion. Since 2026-12-21 (vault `05_decisions/2026-12-21-quote-final-profit-on-the-quote`) also a Final profit card on the won quote's contract version (`FinalProfit.tsx`), read live and never saved; every Project Costs line is listed, typed in Notion or not; a cost not linked to the Project Financials row is named as not counted, never taken off Notion's figure.
- The first-day text (Albert, 2026-12-01; vault `05_decisions/2026-12-01-day-one-text-details`): since 2026-12-16 the day before the start, about 2 pm (2 to 7 pm, every day, vault `05_decisions/2026-12-16-day-one-text-day-before-2pm`), with 8 am on the start day kept as a catch-up for a start set too late; what to expect and prepare, the PM and their phone, the plan's day-one payment reminder whatever was paid; replaces the automatic second-payment and "ready" reminders. `src/lib/projects/dayOne.ts`.
- Automatic payment reminders (Albert, 2026-11-27, step 2b): hourly from the first day on site, the second payment on 3+ installments or the final-ready reminder on 2, as the office, once per project, test until Settings says customers.
- The final request when behind (Albert, 2026-12-01; vault `05_decisions/2026-12-01-final-request-behind-and-work-orders`): behind on the second payment with an open work order asks only for what is behind and holds the rest; with none, Behind and Final shown apart, both due; never "fix". `finalAsk()`.
- Request payment (Albert, 2026-11-27; vault `05_decisions/2026-11-27-quote-payment-request-buttons-and-auto-second`): 2nd and final payment requests from Won and Complete, email and text, test to the sender until Settings turns it on.
- Follow up (Albert, 2026-11-07; vault `05_decisions/2026-11-07-quote-follow-up-worklist`: "a place where we can 'followup'… a brief or a s…
- The follow-up score (Albert, 2026-11-09; vault `05_decisions/2026-11-07-quote-follow-up-worklist`, addendum 2026-11-09: "handle the preliminaries automatically; notify IF human intervention is best").
- Follow up as a morning brief, the choice log and the note for the brief (Albert, 2026-11-22; vault `05_decisions/2026-11-22-follow-up-morning-brief`): one line and one button per person; every button logs suggested against done.
- No section totals for the customer (Albert, 2026-11-07: "can we keep the totals of each Section not shown? it has too many numbers if too…
- A preliminary's stairs option goes as its words only (Albert, 2026-11-07: "For preliminary stairs; can we NOT put ANY line items in the c…
- Flooring rates by basis (Albert, 2026-11-07: "On a preliminary; Material section: Rate + qty shown; Other sections: qty only shown. On a …
- Company files (Albert, 2026-11-07: "an option to download the Site Sheets (Flooring, Stairs) and show the latest version… inside the What…
- Company files live from OneDrive (Albert, 2026-11-23; vault `05_decisions/2026-11-23-company-files-live-from-onedrive`): warranty, insurance, WSIB and Project Expectations via Make 5062776 and the Company Files table.
- Email company files (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-email-company-files`): the live Warranty, insurance & terms files as PDF attachments, from the ⋯ menu's popup, the Send card, or the customer's Accept; always their own email from the office, the sender cc'd (vault `05_decisions/2026-12-07-quote-company-files-from-office`); signed `/d/` links on the customer deployment.
- The warranty is never offered at Accept (Albert, 2026-12-15; vault `05_decisions/2026-12-15-warranty-off-accept-page`): `NOT_AT_ACCEPT` in `src/lib/files/docs.ts`; staff send it on request.
- Your own file and the quote's PDF in the files (Albert, 2026-12-17; vault `05_decisions/2026-12-17-quote-attach-upload-and-quote-pdf`): This quote in the popup and the Send card; uploads on Quotes → Customer Attachments behind signed `/d/u…` links; the quote's PDF from its customer link, on the quote's own email from the Send card.
- Product specs in Company files (Albert, 2026-12-07; vault `05_decisions/2026-12-07-quote-company-files-product-specs`): OneDrive `TITAN FILES/Product Specs` live through Make 5091983 (Folder = Product Specs), its own heading, sent from the popup and the Send card, a JPG as a picture; not at Accept, except the underpad spec sheet (Albert, 2026-12-16; vault `05_decisions/2026-12-16-underpad-spec-at-accept`): `listedAtAccept()` in `src/lib/files/docs.ts` lists a Product Specs file whose name says underpad or underlay.
- Lightspeed job sales guide in Company files (Albert, 2026-12-07; vault `05_decisions/2026-12-07-ls-job-sales-guide-in-company-files`): `lightspeed-job-sales-guide-vN.pdf` under Staff guides, matching the Notion Data Entry Cheat Sheet's Lightspeed section.
- Report a bug (2026-10-28).
- Sand steps → painted risers and stringers only (Albert, 2026-11-06: "Logic to not allow for glue and stain stringers when sanding steps! …
- Every new line starts at 1 (Albert, 2026-11-06: "All items always start off with value of 1 (for everything) unless otherwise edited or e…
- The material's math is shown (Albert, 2026-11-06: "sf typed + wastage % = actual sqft. Total is not editable. only the sf typed and wasta…
- The material first when it costs the deposit (Albert, 2026-11-06: "if the material cost is above the 35% or above the deposit requirement…
- The Send card in the editor (Albert, 2026-11-06: "Send option card WITHIN the 'edit' screen is also available").
- A stairs option is one section, Stairs: no Private, no separate Other (Albert, 2026-11-06: "any additional work PRIVATE section should ne…
- Private is back on stairs options, staff only (Albert, 2026-11-06, later the same day: "Should we bring back the private section? Where f…
- Two fees every option starts with (Albert, 2026-11-06), `src/lib/quotes/fees.ts`.
- Stair Site Sheet v7 (Albert, 2026-11-06/07).
- Prices given outside the app, and the twice-a-day recheck (Albert, 2026-11-13; vault `05_decisions/2026-11-13-quote-price-given-outside-app`): marks a quote Sent by text / Given on a call, sends nothing.
- The Send card starts the way the last version went (Albert, 2026-11-06: "send card should also show and default to the 'breakdown' or 'lu…
- Catalogue SKUs in the editor's Materials picker (Albert, 2026-11-17).
- A flooring's details behind an (i) (Albert, 2026-12-19; vault `05_decisions/2026-12-19-quote-flooring-details-info`): hover for specs, click for a popup with links to the desk's product page, the price list and the supplier's page; staff only.
- Send-as permissions and Mark as sent in Settings (Albert, 2026-11-17): who nobody else can send as, and who can mark a quote sent without sending.
- Settings in tabs (Albert, 2026-12-12): Follow up, Alerts, Sending, Payments, Pricing, Lightspeed & Hike, Access, each saying what it controls, why and where; `TABS` / `SECTIONS` in the registry, `?tab=`.
- On a phone: installable, its own header, `phone.css` (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-app-installable-phone-shell`).
- The editor on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-editor-phone-rebuild`): one option at a time, a line opens as a sheet, Save and Send pinned.
- The quote page on a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-page-phone-tabs`): Options, Customer, Send and Chat tabs, a money strip, Edit in the phone bar.
- Options on a phone are a picker (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-phone-option-picker`): a button and a list of every option, quote page and editor.
- The editor on a phone like the quote view (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-editor-phone-tabs`): tabs, sticky money strip, Save at the top, a tidier line sheet.
- One screen for a quote (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-one-screen`): `/q/<id>` opens the editor for editable versions; `/edit` forwards; Financials sticky on a computer.
- Blended Financials (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blended-financials-ticks`): tick options to add them up; accepted always in, Not offered never; device only.
- One screen, step 2 (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-one-screen-step-2`): locked versions open in the editor read-only, lines as rows; the old quote page is gone.
- Financials as a sequence (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-financials-sequence`): Calculated total, Discount offered (the options' own discount lines), Gross profit, Cost in red; the pinned header slims on scroll.
- Rooms and Photos pull out from the side (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-rooms-photos-side-tabs`): edge tabs under Conversation, one panel at a time; a phone keeps the Job card.
- "Just letting you know" notes are popups (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-notices-as-popups`): `Toast`, never a banner that pushes the page; errors and line warnings stay put.
- Goes out as in the Send card (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-basis-in-send-card`): the header's Preliminary | Measured switch is also the Send card's first row.
- One tick per space (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blend-one-per-space`): Financials ticks switch between options of the same Part; tabs grouped by space.
- Won and Complete sorted by what to do (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-won-list-act-now`): `nextStep()` groups each job (Act now, Coming up, Nothing to do), one line each; the cards follow the view and filter.
- No payment plan on Won (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-won-no-payment-plan`): a job won outside the app with no contract shows its balance as No payment plan, never Paid up to date.
- The editor header's ⋯ menu (Albert, 2026-11-30; vault `05_decisions/2026-11-30-quote-editor-header-more-menu`): Duplicate quote and Create CompanyCam + folder in a ⋯ beside Discard on a computer; a phone unchanged.
- Delete quote, project and opportunity (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-delete-quote-project-opportunity`): last in the ⋯ menu, Albert only, type Delete; hard rule 2h.
- The Claude connector (Albert, 2026-12-12; vault `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`): `/mcp`, Microsoft sign-in, reads everything (staff time Albert only), quoters write through the app's own functions, sends and other one-way actions preview then confirm, test until Settings says live; hard rule 2i.
- The staff list's backup copy (Albert, 2026-12-23; vault `05_decisions/2026-12-23-quote-staff-list-backup-copy`): last good Staff Roles and playbook kept in App Settings, answers for Notion up to 7 days, Paused included.

## Hard rules

1. **One file talks to Airtable:** `src/lib/airtable/client.ts`. It alone reads
   `QUOTE_AIRTABLE_TOKEN`, it is `server-only`, and the token never reaches a browser.
   `tests/boundary.test.ts` enforces all of this.
2. **Writes go to the four quote tables, and Invoices and Receipts (2026-10-30), only.** Since 2026-10-14 the client can create
   (POST) and update (PATCH) records, never delete or replace, and `write()` refuses any
   table outside `WRITABLE_TABLES` (Quotes, Quote Versions, Quote Options, Quote Lines, Invoices, Receipts).
   Only the files listed in the boundary test's `WRITERS` may call it. Never a write to the
   catalogue from this app. **One exception for the Rate Card and Stair Items (Albert, 2026-11-01):**
   `createReviewRecord()` in the client may CREATE a row there (`REVIEW_TABLES`), and only one switched off and
   marked Needs Review (`REVIEW_MARKS`: Active unticked, Import Status / Review Status = Needs Review), without
   typecast; never an update, never a delete. Only `src/lib/quotes/customItems.ts` calls it. The boundary test pins
   all of this. **A new contractor's Rate Card rows (Albert, 2026-11-28):** `createContractorRow()` in the client may CREATE
   a Rate Card row that copies one already there for a person named on a quote: switched ON, Needs Review (`COPY_MARKS`),
   Copied From exactly one row, with typecast so the Contractor choice is added; never an update, never a delete. Only
   `src/lib/quotes/newContractor.ts` calls it, and only `src/lib/quotes/save.ts` reaches that. **App Settings (Albert, 2026-11-10):** the Settings page's one table, in `WRITABLE_TABLES`, written only by
   `src/lib/settings/settings.ts` (`saveSetting()`, admins only, every change appended to the row's Log). It holds switches and
   dials only; keys, tokens and webhook addresses stay in Vercel. **Payment requests (2026-11-27):** Quotes → Payment Requests
   is written only by `src/lib/quotes/paymentRequest.ts`, which also writes one Edit Log line on the contract version. **Crew Pages
   (Albert, 2026-12-10; vault `05_decisions/2026-12-10-crew-pages-app-and-airtable`):** in `WRITABLE_TABLES`, written only by
   `src/lib/crew/store.ts` (create and update, one row per installer and job, keyed by both Notion ids), reached only from the
   Project Week run.
2a. **One file talks to GHL, and only reads:** `src/lib/ghl/client.ts`, `server-only`, GET
   only, the only reader of `QUOTE_GHL_TOKEN` (used for contacts.readonly, opportunities.readonly,
   conversations.readonly and conversations/message.readonly; since 2026-10-27 users.readonly, to tag
   the sender on an open-tracking comment, and since 2026-11-04 to text from the sender's own GHL number). The token Albert made (2026-10-20)
   also holds write scopes; the app uses none of them, and the boundary test fails on any write
   verb in that file. A reply feature, if it comes, is a reviewed change to this rule.
2b. **One file sends to Make:** `src/lib/make/client.ts`, `server-only`, the only reader of
   `QUOTE_MAKE_GHL_HOOK` / `QUOTE_MAKE_GHL_KEY`, called only from `src/lib/quotes/start.ts`, `src/lib/quotes/booking.ts`, `src/lib/quotes/link.ts`, `src/lib/quotes/send.ts`,
   `src/lib/quotes/address.ts` (Address arrived: the contact's street only, never a site on the opportunity),
   `src/lib/quotes/wonContact.ts` (2026-11-29: a won job's Notion street and city onto its contact, reached only from
   `src/lib/quotes/refresh.ts`; never a site on the opportunity),
   `src/lib/quotes/activity.ts` (internal comments, and the one-off send notes as contact notes), `src/lib/projectWeek/run.ts` (Installer
   Project Week texts, 2f'), `src/lib/qaDispatch/run.ts` (the QA dispatch's texts, 2f''), `src/lib/accept/record.ts` (acceptance: Won,
   cancel, and the acceptance messages), `src/lib/quotes/billing.ts` (the invoice or receipt email), `src/lib/quotes/companyFiles.ts` (2026-12-07, Email company files: the email and a GHL contact note), `src/lib/quotes/paymentRequest.ts` (a payment request's email
   and text, 2026-11-27: as the office by default, the PM cc'd; to the sender's own GHL contact until Settings' "Payment
   requests go to customers" is on) and `src/lib/quotes/followup.ts`
   (Follow up's Lost, Postpone and comments; since 2026-11-09 a measured quote's follow-up text or email, see 2c''').
   **POS customers (Albert, 2026-11-23; vault `05_decisions/2026-11-23-quote-pos-customers`):** the same file alone
   reads `QUOTE_MAKE_POS_HOOK` / `QUOTE_MAKE_POS_KEY` and posts to a separate "Quote app → POS customers" scenario,
   called only from `src/lib/quotes/pos.ts` (on acceptance, and whenever a quote is created, by a start or a booking: Lightspeed and Hike for every new quote, Albert 2026-12-07, vault `05_decisions/2026-12-07-lightspeed-customer-on-every-quote` and `2026-12-07-hike-every-quote-with-ls-code`; run with `after()`; a Hike customer it creates carries the Lightspeed `customer_code`, so Hike waits until Lightspeed is done). Make (scenario
   5060817) only passes four requests on: `ls_search`, `ls_create`, `hike_page` and `hike_create`, its filters checking the
   key and refusing a create body carrying an id. The app does the matching (`src/lib/pos/plan.ts`): Lightspeed by search,
   email then phone; Hike by its list's `Filter` (email, then the Lightspeed code, then last name, comparing the phone
   in the app: Hike's Filter never matches a phone; Albert, 2026-12-07, vault `05_decisions/2026-12-07-hike-search-not-scan`,
   replacing the full scan of `2026-11-23-hike-customer-scan`). A hit is linked; only a miss is created; never an update, merge or
   delete. Ids land in Quotes → POS Customers. Switches: Settings, POS customers.
   Set those two variables only after the scenario is switched on: a request to a scenario
   that is off waits in Make's queue and would run later. **A +C/O credit's Lightspeed return (Albert, 2026-12-06):** the same
   file alone reads `QUOTE_MAKE_LSRETURN_HOOK` / `QUOTE_MAKE_LSRETURN_KEY` and posts to its own scenario, "Quote app ->
   Lightspeed C/O return (park)" (Make 5088269), called only from `src/lib/quotes/coReturn.ts` (reached only from
   `src/lib/quotes/quickChange.ts`). Make parks (SAVED) one negative sale copying the job's pack sale and never completes,
   edits or deletes a sale. Switch: Settings, Lightspeed. Its check mode (2026-12-06, `checkCoPack()`, same caller) sends only
   `{key, pp, check: "1"}` and gets the pack's products back; every park route in Make requires `check != "1"`. **Create CompanyCam + folder (Albert, 2026-11-16):**
   `startBookedRun()` posts to Make 3453735's own webhook (`QUOTE_MAKE_BOOKING_HOOK`, read only here), called only from
   `src/lib/quotes/jobFiles.ts` (quoter-guarded; writes only Quotes → Notes), with the quote and an HMAC of it and its
   contact keyed by `QUOTE_BOOKING_KEY` (`src/lib/quotes/jobToken.ts`).
2c. **A path without a sign-in on the staff app:** `/api/booking`, called by Make 3453735 when an appointment
   is confirmed. The proxy lets only it and `/api/activity` (2c') through (besides signing in); the route and every function in
   `src/lib/quotes/booking.ts` check `QUOTE_BOOKING_KEY` first (constant-time; unset = off). Make
   sends only the contact id and, when GHL has one, the opportunity id; the customer is read from
   GHL, never taken from the request. It writes the Quotes table (and a version 1), and creates a
   GHL opportunity through Make only when the contact had none open and none lost or abandoned in the
   last 90 days (that may be the job coming back: the quote is flagged for staff instead). An
   opportunity GHL sends that isn't open, or isn't in a project pipeline (a STORE order), is ignored.
   **Booked somewhere else (Albert, 2026-10-31, "go with flag"):** when the quote a booking matches is
   already Confirmed at a different street address than the contact's now (`bookedElsewhere()` /
   `sameStreet()` in `src/lib/link/booking.ts`: case, punctuation and Crt/Court don't matter, a unit
   does), the booking is probably a new project for the same customer. That quote, its site and its
   opportunity are left alone; a new quote is started at the new address, unlinked and noted with both
   addresses, and no opportunity is made. Make still makes its folder and CompanyCam project. Staff then
   create the new opportunity and link it, or, if it was the same job at a new address, fix the address
   and delete the new quote. A booking never moves a confirmed site.
   **A run started from the app (2026-11-16)** carries `quoteRecordId` and `manual` (the signature): `fromApp()` checks
   the signature and that the quote is the contact's, then answers for exactly that quote and writes nothing but a
   CompanyCam URL already on its opportunity: no match, no site confirmed, no opportunity made or updated.
   It answers `made: true` when the job's folder and CompanyCam project already exist (links on the
   quote, or a CompanyCam URL on the opportunity), and Make then skips making them.
2c'. **A second path without a sign-in: `/api/activity` (2026-10-27)**, open tracking, called by the
   customer deployment and the daily summary run. The route and every function in
   `src/lib/quotes/activity.ts` check `QUOTE_ACTIVITY_KEY` first (constant-time; unset = off). It writes
   only the tracking fields of Quote Versions and posts only internal comments; the version is found by
   the link's token, never by anything else in the request.
2c''. **A third path without a sign-in: `/api/accept` (2026-10-27)**, the customer's Accept, called by
   the customer deployment's server, never by a browser. The route and every function in
   `src/lib/accept/accept.ts` check `QUOTE_ACCEPT_KEY` first (constant-time; unset = off). The version is
   found by the link's token and the acceptance is built from its frozen copy: nothing the request says
   about prices or totals is used. All the writes are in `src/lib/accept/record.ts`, reached only from
   `accept.ts` and from `src/lib/accept/staff.ts` (a signed-in quoter: on their behalf, retry, cancel).
   On the customer deployment `src/lib/quotes/acceptClient.ts` is the only reader of the key; it reads no
   Airtable and is reached only from `src/app/c/`.
2c'''. **A fourth path without a sign-in: `/api/followups` (Albert, 2026-11-09: "I like the app sending out the
   messages… make this a norm for the measured quote").** Stage 2 of the app's measured follow-ups, called hourly by
   Vercel's cron (`quote/vercel.json`, since 2026-12-01, `GET` with `CRON_SECRET`, checked by `cronOk()` in `src/lib/cron.ts`;
   `.github/workflows/quote-followups.yml` is now its manual Run button only). The route and `runAutoFollowUps()` in `src/lib/quotes/followup.ts` check
   `QUOTE_FOLLOWUP_KEY` first (constant-time; unset = off), and it sends nothing unless `QUOTE_AUTO_FOLLOWUPS` is exactly
   `on`, which is Albert's switch, flipped only as a dated vault decision. It sends only a text or an email to the
   customer (`deliver()`), only rows `autoBlock()` in `src/lib/followup/autosend.ts` clears (measured, due, a current
   brief, a check-in or nudge, nothing unanswered, no flag, under $25k, 9am to 7pm Mon to Sat, 2 days apart, 4 at
   most), and only drafts `checkDraft()` passes (no dollar amount the quote doesn't carry). Stage 1 is the signed-in
   Send button (`sendFollowUp()`), from the person signed in. Since 2026-11-09 the same run first rewrites up to 10
   stale briefs (written before today or before something new happened) for due and upcoming quotes, whatever the
   switch; that writes only Quotes → Follow Up. **The twice-a-day recheck (2026-11-13)** is `/api/followups/recheck`,
   `runRecheck()`, same key: it sends nothing, writes Quotes → Follow Up and a History line, and adds a price given
   outside the app only through `src/lib/quotes/outside.ts` (one option, one line, a Draft only). **The automatic payment
   reminder (2026-11-27)** is `/api/followups/payments`, `runPaymentReminders()` in `src/lib/quotes/paymentRequest.ts`, same
   key, called by its own Vercel cron (2026-12-01): as the office only, writes only Quotes → Payment Requests and a history line, and
   reaches a customer only once Settings' "Payment requests go to customers" is on (until then the office's own GHL
   contact). Since 2026-11-28 it also sends the deposit reminder, and nothing for a contract paid on completion. `tests/boundary.test.ts` pins all of this.
2d. **Customer links live on the customer deployment only.** There the proxy serves `/c/<token>`
   and 404s everything else, and `write()` refuses; on the staff app `/c/` is 404.
   `src/lib/quotes/customer.ts` answers only there and only for a well-formed token, returns the
   frozen copy and nothing live, and is imported only by `src/app/c/`. The only other thing `src/app/c/` may
   reach is `src/lib/activity/relay.ts`, which reports opens to the staff app and reads no Airtable, and, for
   acceptance, `src/lib/quotes/acceptClient.ts` and the pure rules it needs (accept plan, terms, settings,
   schedule). `tests/boundary.test.ts` pins all of this. **Job photos for installers (Albert, 2026-11-25):** the proxy also
   serves `/g/<project id>-<signature>` there (404 on the staff app). `src/lib/gallery/load.ts` answers only on the
   customer deployment and only for a link `QUOTE_GALLERY_KEY` signed (`src/lib/gallery/token.ts`, the key's only reader besides `src/lib/files/token.ts`;
   the staff app's Project Week run signs), reads that one CompanyCam project and its photos and nothing else, and is
   imported only by `src/app/g/`, which reaches nothing else. **Company files by email (2026-12-07):** the proxy also serves
   `/d/<c|t><record id>-<signature>/<name>.pdf` there (404 on the staff app). `src/lib/files/serve.ts` answers only on the
   customer deployment and only for a ref `src/lib/files/token.ts` signed (QUOTE_GALLERY_KEY, `file:` prefix; the staff app
   signs), reads that one Company Files or Terms Versions row, refuses one ticked Hidden, and is imported only by
   `src/app/d/`. **Crew pages (Albert, 2026-12-10; vault `05_decisions/2026-12-10-crew-pages-app-and-airtable`):** the proxy
   also serves `/w/<installer>-<job>-<signature>` there (404 on the staff app). `src/lib/crew/load.ts` answers only on the
   customer deployment and only for a link `crewRef()` in `src/lib/gallery/token.ts` verifies (QUOTE_GALLERY_KEY, `crew:`
   prefix; the run signs), reads that one Crew Pages row's Page field, never pay, and is imported only by `src/app/w/`,
   which reaches nothing else but the pure `src/lib/crew/model.ts`.
2e. **One file talks to Claude (2026-10-28):** `src/lib/anthropic/client.ts`, `server-only`, the only reader of
   `QUOTE_ANTHROPIC_KEY` (staff deployment only) and the only file naming `api.anthropic.com`; one request,
   called from `src/lib/quotes/followup.ts` (the Follow up briefs), from `src/lib/crew/translate.ts` (widened by Albert,
   2026-12-10, vault `05_decisions/2026-12-10-project-week-crew-link`: crew page translation through `translateJson()`,
   free text only (work lines, Special Instructions, photo notes), never a name, address or phone; fixed labels live in
   code; a cache on each Crew Pages row means a rebuild asks only for text that changed; it writes nothing and is reached
   only from the Project Week run), and from `src/lib/quotes/sitesheet.ts`, which writes the Quotes table only (the Site Sheet field and,
   through `uploadAttachment()` in the Airtable client, the Site Sheet Photos field; since 2026-11-03 also the Flooring
   Sheet and Flooring Sheet Photos fields; since 2026-11-04 `src/lib/quotes/payouts.ts` uploads to Payout Cards). The Airtable client's
   third request, `uploadAttachment()`, runs the same table and deployment checks as `write()`.
2f. **Notion payments are read in one file (2026-10-30):** `src/lib/notion/payments.ts`, `server-only`, the only reader
   of `QUOTE_NOTION_PAYMENTS_TOKEN` (a Notion internal integration with read content only, shared with the Master
   Payments Log alone, staff deployment only), one request (a query of that log), reached only from
   `src/lib/quotes/billing.ts`, since 2026-10-31 `src/lib/quotes/send.ts` (a change's paid so far) and since 2026-11-27
   `src/lib/quotes/projects.ts` (the Won and Complete views, `paymentsForProjects()`, one query per project) and `src/lib/quotes/paymentRequest.ts`
   (a payment request's amount, read the moment it is sent), and since 2026-12-01 `src/lib/quotes/deleteQuote.ts` (the money
   listed in Delete's confirm box, 2h). `src/lib/bug/notion.ts`
   and `src/lib/notion/payoutApi.ts` (2f') are the only other files that talk to Notion.
2f'. **Installer Project Week writes Notion through one file (Albert, 2026-11-24; vault
   `05_decisions/2026-11-24-installer-project-week-boards`):** `src/lib/notion/payoutApi.ts`, `server-only`, the only reader
   of `QUOTE_NOTION_PAYOUT_TOKEN` (an internal integration shared with Project Costs, Titan Projects, Titan Team, QA Work
   Orders, Crew Schedule (2026-12-02, queried only, by the run), Project Financials (2026-12-07, queried only, by `src/lib/notion/financialsRead.ts`, never a commission field) and the Contractor Boards page alone; staff deployment only), one request function that refuses any call
   outside `allowed()`: queries of those data sources, reading pages and blocks, creating a page in Project Costs or
   under the boards page, updating a page, appending blocks, deleting a block, uploading a picture. Never a database or data
   source changed, never a page moved. Reached only from `src/lib/notion/team.ts` (since 2026-11-28, the payout cards'
   list of contractors: one query of Titan Team, and since the same day one write, creating a Titan Team row for a
   contractor named on a quote (Name, Role, Active), imported only by `src/lib/quotes/payouts.ts`,
   `src/lib/notion/projectCosts.ts` and `src/lib/quotes/newContractor.ts`; never from the payout card), `src/lib/notion/projectStatus.ts` (since 2026-11-27, the Won and Complete views on All quotes and
   payment requests: queries of Titan Projects and Titan Team and one project page read for its PM and (2026-12-01) its work orders, never a write,
   imported only by `src/lib/quotes/projects.ts` and `src/lib/quotes/paymentRequest.ts`), `src/lib/notion/projectCosts.ts` (the only Project Costs writer:
   only lines carrying its own marks, never once paid; payout cards, called only from `src/lib/quotes/payouts.ts`, and since
   2026-12-02 materials bought outside (`quote-ext:`, from `src/lib/quotes/externalCosts.ts`) and +Cost (`quote-cost:`, from
   `src/lib/quotes/projectCost.ts`), neither ever setting Assigned To or Calculated (1/3)), `src/lib/notion/projectCostsRead.ts`
   (2026-12-02, the Changes panel: one read-only query of Project Costs by project, imported only by
   `src/lib/quotes/changesLoad.ts`), `src/lib/notion/financialsRead.ts` (2026-12-07, quoted against final: one read-only
   query of Project Financials by project, naming only revenue, cost totals, profit, Costs Complete, End Date and which Costs lines it counts, never
   anything about commission; imported only by `src/lib/quotes/changesLoad.ts`) and
   `src/lib/projectWeek/run.ts` (deletes blocks only on an installer's page under the boards page; on a Titan Team row sets
   only Project Week Link, and since 2026-11-25 `src/lib/projectWeek/log.ts`, after a Send press, sets only Project Week
   Status, Project Week Sent and (after a live text) Project Week Snapshot (named Last Sent until 2026-11-28; the send log reads the row once to see which name it has), a snapshot for the next text's What's new, and adds dated send-log lines to the Project Week (left) column of the Dispatch Log on that row's page, making the two columns once if missing; and since 2026-11-25 `src/lib/projectWeek/links.ts`, on a Titan Projects row, fills only
   CompanyCam Link when empty and Quote Link when it isn't the app's page, both from the job's quote). Since 2026-12-06 `src/lib/notion/projectFill.ts` (imported only by `src/lib/quotes/wonFill.ts`, which only `src/lib/quotes/refresh.ts` and `src/lib/quotes/send.ts` reach) reads one Titan Projects page and updates that page only, with the fields `fillPlan()` in `src/lib/projects/wonFill.ts` allows (Contractor, Assign Disposal, Assign Delivery, Project Type, Street Address, City, Quote Link, CompanyCam Link), each only when empty, a person field also when a sent change moved people Notion still holds; it reads Titan Team through `listTeam()` to match names, never creates. Since 2026-11-25 the run also reads each week job's accepted-quote scope from Airtable through
   `src/lib/projectWeek/quoteScope.ts` (reads only, imported only by run.ts), shown until the installer's card is final.
   Since 2026-12-10 the run also reads Titan Team → Crew Language and, before each installer's page, saves that installer's
   crew pages (Airtable Crew Pages through `src/lib/crew/store.ts`, 2; translation through `src/lib/crew/translate.ts`, 2e)
   and adds each job's "For your crew (no pay)" link; nothing is texted to a crew. **A fifth path without a sign-in: `/api/project-week`**, the two Notion buttons
   (`x-project-week-key` = `QUOTE_PROJECT_WEEK_KEY`, constant-time; unset = off), the nightly Vercel cron (`CRON_SECRET`,
   GET with no scope: rebuild only, no texts), and since 2026-11-25 the Friday 3 pm send (`?scope=weekly`, only people with
   something new) and the hourly 3-day heads-up (`?scope=headsup`, 8 am to 7 pm, a near job added, removed, moved or
   re-addressed, once a day); the run checks the Toronto clock itself. Since 2026-12-13 (vault
   `05_decisions/2026-12-13-quote-schedules-on-vercel-cron`) those two are Vercel crons too (GET, `cronOk()`, scope from the
   path's query or else `x-vercel-cron-schedule`, through `cronScope()` in `src/lib/cron.ts`; a GET accepts only weekly and
   headsup); `.github/workflows/quote-project-week.yml` (POST, same key) is a Run button only and must never get a schedule
   back. **Guards (2026-12-13; vault `05_decisions/2026-12-13-scheduled-send-guards-in-ledger`):** a live Friday
   send or heads-up first claims that person and the Toronto date in the Titan Ledger (`claimScheduledText()` in
   `src/lib/ledger/client.ts`, `project_week.friday_text` / `project_week.headsup_text`, idempotency key
   `qsend:<send>:<Titan Team page>:<date>`), so a repeated cron delivery skips them; an unreachable ledger sends anyway
   with a `LEDGER needs_attention` note. Buttons are never guarded. **The wait (2026-12-28; vault
   `05_decisions/2026-12-28-project-week-text-waits-for-page`):** a run builds every page first, and each text goes only two
   minutes after its page was finished and one more look finds nothing rewriting it (`src/lib/projectWeek/settle.ts`; the route's
   `maxDuration` is 800). **Updates Available (2026-12-28; vault `05_decisions/2026-12-28-project-week-updates-available`):** every
   run also says on the Titan Team rows it didn't text whether something is unsent (Project Week Status) and when it goes (Project
   Week Details), by the texts' own comparison (`pending.ts`, written only by `pendingSync.ts`); never over Sending..... or Needs Manual.
   No ledger events: it's a display of what the next text would say. Texts go only on a button press or those two sends, through `sendDispatchMessage()` in `src/lib/make/client.ts`
   (the only reader of `QUOTE_MAKE_DISPATCH_HOOK`, the QA dispatch's Make 5030370), and only to the test phone until
   `QUOTE_PROJECT_WEEK_SEND` is exactly `live`, which is Albert's switch, flipped only as a dated vault decision.
   `tests/boundary.test.ts` pins all of this.
2f''. **The QA dispatch (Albert, 2026-12-11; vault `05_decisions/2026-12-11-qa-board-in-quote-app`)** uses the same
   integration through `src/lib/notion/payoutApi.ts`, reached from `src/lib/qaDispatch/run.ts` and `log.ts` only, and
   `/api/qa-dispatch` is **a sixth path without a sign-in** (same key and header as /api/project-week on POST):
   `?scope=notify` from the Notify Contractor button, `?scope=weekly` the Sunday send (10 am Toronto, checked by the run),
   since 2026-12-13 from Vercel's cron (GET `?scope=weekly`, `cronOk()`; a GET accepts nothing else) and by hand from
   `.github/workflows/quote-qa-dispatch.yml` (POST, Run button only, never a schedule: two schedulers could text a
   contractor twice). A live Sunday send claims each contractor and the date in the ledger first
   (`qa_dispatch.sunday_text`, same guard as Project Week), so a repeated cron delivery never texts them twice. The run creates pages only under the boards page and deletes blocks only
   on a board there; on Titan Team it sets only Work Orders Link (to a published address) and, through `log.ts`, QA
   Dispatch Status, QA Dispatch Sent, QA Dispatch Snapshot and lines in the Dispatch Log's QA Dispatch (right) column;
   on a QA Work Order, only a pressed one still on Sending...., and only Status, Contractor Notified Date and Sent
   History. It never reads a customer's balance. Addresses are looked up only by `src/lib/qaDispatch/geo.ts`
   (OpenStreetMap Nominatim, no key). Texts go through `sendDispatchMessage()` and only to the test phone until
   `QUOTE_QA_DISPATCH_SEND` is exactly `live` (Albert's switch, a dated vault decision); the Sunday send does nothing
   until then. `tests/boundary.test.ts` pins all of this.
2g. **One file talks to CompanyCam, and it only reads (2026-10-30; the payout-card write, 2026-11-04 to 2026-11-24, is gone):** `src/lib/companycam/client.ts`, `server-only`,
   one request function, the only reader of `QUOTE_COMPANYCAM_TOKEN` (staff deployment, and since 2026-11-25 the customer
   one for the installer photo gallery only, 2d; `companyCamConfigured()` stays staff only) and the only file naming `api.companycam.com`. A CompanyCam access token is not scoped, so this
   file is the limit: one project and its photos. It is reached only from `src/lib/quotes/companycam.ts` and `src/lib/gallery/load.ts` (2d), the first of which only
   the quote page and (since 2026-11-03) `src/lib/quotes/sitesheet.ts` import. Making projects stays Make's. **Site sheet
   photos (2026-11-03):** the one request also downloads a photo's image, without the token (the token goes only to
   `api.companycam.com`), and only from an address CompanyCam's own answer gave for a photo on the quote's project, never
   one a browser sent. **No writes (Albert, 2026-11-24: "No ccam push payout cards"):** from 2026-11-04 the app added payout
   cards to the project's photos; a project share link then showed every installer's pay, so that write was removed and
   cards go to Notion instead (2f'). The one request is a GET. `tests/boundary.test.ts` pins all of this.
2h. **Delete quote, project and opportunity (Albert, 2026-12-01; vault `05_decisions/2026-12-01-quote-delete-quote-project-opportunity`:
   "only available for Albert. And needs type 'Delete' to confirm").** The one place the app removes anything, and only
   outside Airtable. `src/lib/quotes/deleteQuote.ts` (`server-only`, reached only from `src/app/q/[id]/actions.ts`) checks
   `isDeleter()` (`DELETERS` in `src/lib/quotes/deletePlan.ts`, Albert alone) and the typed word (`confirmOk()`) on the server,
   then asks Make to delete through `deleteElsewhere()` in `src/lib/make/client.ts`, the only reader of `QUOTE_MAKE_DELETE_HOOK`
   / `QUOTE_MAKE_DELETE_KEY`, on its own scenario (Make 5078521, "Quote app → Delete (Albert only)"), never the GHL scenario.
   Make's filters allow three things only: delete one GHL opportunity (the contact stays), move one page to Notion's Trash
   after reading that it is a Titan Projects row, and move one folder directly in TITAN FILES/PROJECT FILES to the OneDrive
   recycle bin. A part another live quote still uses is skipped. In Airtable nothing is deleted: the quote and its versions
   get **Deleted** ticked and Quotes → Deleted Log a dated line, and the Airtable client never reads a ticked row
   (`withoutDeleted()` on every list, a 404 on a read by id; the one exception, since 2026-12-12, is a Claude connector read that asks for deleted quotes, `includeDeleted`, which shows them marked, 2i), so the list, links, acceptance, tracking, follow-ups, bookings
   and crons all skip it; unticking brings it back. Money on the quote is shown and logged, never a block. `tests/boundary.test.ts`
   and `tests/deleteQuote.test.ts` pin all of this.

2i. **The Claude connector (Albert, 2026-12-12; vault `05_decisions/2026-12-12-quotes-connector-reads-all-and-writes-in-app`:
   "I want it to be able to do all this actually. Just no delete features"; "writing is okay too").** A seventh path
   without a sign-in cookie: `/mcp` and its OAuth routes (`/mcp/register`, `/mcp/authorize`, `/mcp/token`, the two
   `/.well-known/oauth-*` documents), for claude.ai's custom connector. Sign-in is the app's own Microsoft sign-in through
   Supabase; `/auth/callback` hands a request carrying a valid `mcp_flow` cookie to `callback()` in `src/lib/mcp/oauth.ts`
   and makes no app session. Tokens are HMAC-signed by `QUOTE_MCP_SIGNING_KEY` (`src/lib/mcp/tokens.ts`), nothing is
   stored. Who may read: `QUOTE_MCP_READERS` (an email or `@domain`) or a quoter; who may write: `QUOTE_ALLOWED_EMAILS`
   only, checked by the server and again by `requireQuoter()`, which reads the person from `src/lib/mcp/acting.ts`
   (AsyncLocalStorage, set only by `src/lib/mcp/server.ts`). A read, and a guarded tool's preview, run in read scope and
   the Airtable client refuses any write then. Every write is a call to the same lib function the app's button calls; the
   Edit Log and GHL internal notes add "(via Claude)" (`setLogMark()`), customer emails and texts never do. Staff time is
   shown only to `isTimeViewer()`. **No delete:** `McpServer` refuses any tool whose name says delete, remove, trash,
   destroy, purge, undelete or restore, and deleting stays 2h's. **Guarded** (`src/lib/mcp/guarded.ts`): send a quote or a
   change, request payment, issue or email an invoice, accept for a customer, mark lost, mark a payout card final. The
   first call answers a preview and a confirm code (10 minutes, bound to the person, the tool and the exact arguments);
   only the second call, with it, acts. **Test until live:** Settings → "Claude's sends go to customers" (`claudeSendsLive`,
   Albert's switch, off): until on, a confirmed send writes nothing and emails only the person's own GHL contact, marked
   TEST, and accepting through Claude is refused. Marking a payout card final draws its picture on the server
   (`src/lib/payout/serverImage.tsx`). `tests/mcp.test.ts` and `tests/boundary.test.ts` pin this.
   **Staff playbook and roles (Albert, 2026-12-12; vault `05_decisions/2026-12-12-staff-duet-admin-control`):** staff Claude
   logins get their rules live from Albert's admin-only Notion. `src/lib/notion/staffPlaybook.ts`, `server-only`, is the only
   reader of `QUOTE_NOTION_STAFF_TOKEN` (read content only, shared with the Staff Playbook page and Staff Roles alone) and
   only reads: a query of Staff Roles and one role page's blocks, kept 30 seconds; imported only by `src/lib/mcp/tools.ts`.
   The `staff_playbook` tool (read) returns the caller's role, playbook and Paused; an unlisted person gets none. Before any
   change (a write, or a guarded tool's confirmed call, never a read or a preview) the server refuses a listed person who is
   Paused (never an Admin) and everyone when Staff Roles can't be read (fails closed); unlisted quoters write as before.
   Each listed person's change appends one Titan Ledger row through `src/lib/ledger/client.ts` (the only reader of
   `QUOTE_LEDGER_*`, one `append_event` request, `ledger_writer` only): `person:<slug>`, ids and the tool name, never an
   email, customer words or money; a ledger failure never fails the change. Pure rules in `src/lib/staff/playbook.ts`.
   Since 2026-12-12 (vault `05_decisions/2026-12-12-staff-roles-link-titan-team`) a Staff Roles row's Team Member links
   their Titan Team row, and the same token (now also shared with Titan Team) GETs that one page for `staff_playbook`'s
   `you`: name, role(s), phone, Lightspeed account, Active, nothing else (`teamMemberOf()`). Since the same day (vault
   `05_decisions/2026-12-12-staff-roles-email-from-titan-team`) Staff Roles keeps no typed contact details: its Email is a
   rollup of the linked Titan Team row's Email, so that row must hold the address the person signs in with.
   **The backup copy (Albert, 2026-12-23: "Keep a backup copy"; vault `05_decisions/2026-12-23-quote-staff-list-backup-copy`):**
   each good read of Staff Roles or the playbook page is kept in an App Settings row (`staffBackup.roles`,
   `staffBackup.page.<key>`) by `src/lib/staff/backupStore.ts`, when it changed or every six hours. When Notion can't be read,
   a copy under seven days old answers instead (Paused included) and `staff_playbook` says so with its date; an older or
   missing copy leaves the list unreadable and writes stop, as before. `saveStaffBackup()` in the Airtable client is the
   one write a connector read may make: those keys, Value and Updated At only. Pure rules in `src/lib/staff/backup.ts`.

3. **Staff is not enough.** Only emails on `QUOTE_ALLOWED_EMAILS` get in. The proxy checks
   it and every loader in `src/lib/quotes/load.ts` and `src/lib/quotes/start.ts` checks again
   (`requireQuoter()`). An empty list lets nobody in.
4. **No real data in the repo.** It is public. Tests use invented numbers; never commit a
   real customer, address, rate or cost — not as a fixture, not in a comment.
5. **Never import from `web/` or from `titan-agents`.** Copy the small thing instead; a
   shared folder comes when a third app needs it.
6. **The Excel template stays the fallback.** If Airtable or this app is down, Albert
   quotes in Excel. Nothing here may make that harder.
7. **Every change gets a What's new entry (Albert, 2026-10-27).** Any work that changes what
   staff or customers see, or what the app does, adds one entry at the **top** of `CHANGES` in
   `src/lib/changes.ts`, in the same commit: today's date (Toronto), `new` / `changed` / `fixed` /
   `removed`, a short title, and a line or two of details in plain words for the person using the
   app (what it does, where to find it), never code. Append only: an earlier entry is never
   rewritten; a reversal is its own new entry. The **What's new** button on the Quotes page opens
   it at `/changes`. Pure refactors, tests and lint fixes need none. `tests/changes.test.ts` keeps
   it dated and newest first.
8. **No em dashes in the app's words (Albert, 2026-11-04: "There should be NO em-dashes on any of the
   wordings from anywhere").** Nothing under `src/` contains one (`tests/emdash.test.ts` fails on any,
   comments included; `pdfDoc.ts`'s font map is the one exception), and `noEmDash()` in `copy.ts` takes
   them out of words typed into Airtable before they reach a customer copy.

## Commands

```
cd quote
npm install
npm run dev          # http://localhost:3001 (needs .env.local, see README.md)
npm run lint && npm run typecheck && npm test
```
