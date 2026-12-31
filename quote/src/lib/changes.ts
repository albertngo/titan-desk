/**
 * What's new: the app's change history, newest first, shown at /changes (Albert, 2026-10-27:
 * "I work with a lot of sessions, it's hard to keep track").
 *
 * Every piece of work that changes what staff or customers see or what the app does adds one
 * entry at the TOP of this list, in the same commit (quote/CLAUDE.md, "What's new"). Plain
 * words, for the person using the app, not the code. Pure data; tests/changes.test.ts keeps it
 * dated and in order.
 */

export type ChangeKind = "new" | "changed" | "fixed" | "removed";

export type Change = {
  /** YYYY-MM-DD, Toronto. */
  date: string;
  kind: ChangeKind;
  title: string;
  /** One line each: what it does and where to find it. */
  details: string[];
};

export const CHANGES: Change[] = [
  {
    date: "2026-12-30",
    kind: "new",
    title: "Create Notion project before the quote is accepted",
    details: [
      "In a quote's ⋯ menu, beside Create CompanyCam + folder (on a phone, in the Job card). It makes the job's Notion project and shows its PP number on the quote.",
      "The quote is not accepted by it, nothing is sent, and it stays out of Won. The project says Not accepted yet in Notion, under Quote Acceptance.",
      "If the job already has a project in Notion with the same GHL opportunity, that one is linked instead of making a second.",
      "When the quote is accepted as usual, it keeps this project and its CompanyCam, and the mark changes to Accepted the next time the quote is opened.",
      "An address that isn't confirmed is left out of the project, so a repeat customer's last job isn't copied over.",
    ],
  },
  {
    date: "2026-12-28",
    kind: "new",
    title: "Project Week shows who has updates not sent yet",
    details: [
      "On Project Preparation, an installer whose jobs changed since their last text now shows Updates Available under Project Week Status.",
      "Project Week Details beside it says when the next automatic text goes and what changed, for example \"Sends automatically Fri Jan 1, about 3:10 pm. Extra job.\"",
      "It is checked every hour from 8:35 am to 6:35 pm, overnight, and when a payout card goes final. Once the text goes out it says Nothing new since the last text.",
      "Every other status has a line too: Nothing to send when there are no upcoming jobs, or where to find the reason when a text didn't go out.",
    ],
  },
  {
    date: "2026-12-28",
    kind: "changed",
    title: "Project Week texts wait until the page is ready",
    details: [
      "Every Project Week text and email now waits two minutes after the installer's page is finished, then checks the page once more, so nobody opens it half built.",
      "If the page is being updated again at that moment, the text waits for that too. Expect a Send to take about three to five minutes; the row stays on Sending..... until then, so there's no need to press again.",
    ],
  },
  {
    date: "2026-12-21",
    kind: "new",
    title: "A won quote shows the job's final profit from Notion",
    details: [
      "Open a won quote: under Financials, Final profit is what the job made in the end, read from Notion each time, with what was quoted and why it moved. Financials itself stays as sold.",
      "It shows once the job is finished and Costs Complete is ticked on its Project Financials row, as in Show numbers, changes and costs.",
      "It says so when a cost on the project isn't in Notion's profit yet.",
      "Staff only: customers don't see it.",
    ],
  },
  {
    date: "2026-12-21",
    kind: "fixed",
    title: "+C/O's Cost tab lists every cost on the project, not only some",
    details: [
      "Already on this project now includes costs typed straight into Notion. Before, it could say No costs added yet on a job that had several, so the same cost could go in twice.",
      "The same-amount warning checks those too, and so does the list under Show numbers, changes and costs.",
    ],
  },
  {
    date: "2026-12-19",
    kind: "new",
    title: "A flooring's details show when its price list took effect",
    details: [
      "Click a flooring's (i) in the editor: the Price list button now says the date it took effect, from the catalogue's Effective Date.",
    ],
  },
  {
    date: "2026-12-19",
    kind: "new",
    title: "An (i) beside a flooring shows its details from the catalogue",
    details: [
      "In the editor, a catalogue flooring in Materials, and each flooring the customer can choose, has an (i). Hover it for the main specs: type, species, colour, size, wear layer.",
      "Click it for everything: the swatch, waterproof / radiant heat / pet friendly, warranty, box size, stock and the salesperson notes, with buttons to open the product on the desk (photos, prices, Ask Bert), the supplier's price list and the supplier's own page.",
      "Staff only: customers don't see it.",
    ],
  },
  {
    date: "2026-12-19",
    kind: "changed",
    title: "The Installation Labor Warranty is now Titan Care",
    details: [
      "Company files, Email company files and the Send card list our 12-month workmanship warranty as Titan Care, and it downloads as Titan-Care-<date>.pdf.",
      "The document itself is now Titan Care v1.3 (December 2026) in OneDrive's Warranty and Insurance folder: the same terms, under the new name.",
      "The Project Expectations are now v2.3 (December 2026): they call the warranty Titan Care. Customers who accept from now on agree to v2.3; quotes already accepted keep the version they agreed to.",
    ],
  },
  {
    date: "2026-12-17",
    kind: "new",
    title: "Attach your own file, or the quote itself as a PDF, when emailing files",
    details: [
      "Email company files (the ⋯ menu, or Job on a phone) now starts with This quote: tick the quote's PDF, or press Upload a file to add a PDF, JPG or PNG up to 4 MB. An upload stays on the quote, so you can tick it again next time, or Remove it.",
      "On the Send card, Attach files has the same: the quote's PDF goes attached to the quote email itself (and their page offers the PDF too), and uploads go with the company files in the separate email from the office.",
      "The quote's PDF is the version the customer has: the signed accepted PDF once accepted. A quote that hasn't been sent yet has no PDF to attach from the popup.",
      "Send again has Attach files too: the quote's PDF goes on the resend email, and anything else in the separate email from the office.",
    ],
  },
  {
    date: "2026-12-17",
    kind: "new",
    title: "New quote asks when a repeat customer's address is already quoted",
    details: [
      "On New quote, when the customer's GHL address is already the site of one of their quotes, the screen says which and asks where this one is: a new site (type it; it goes on the GHL contact), the same site (another unit or area), or not known yet.",
      "An older quote no longer moves to the customer's new address when the GHL contact changes, and a won job's address isn't put back on the contact over a newer quote's site.",
    ],
  },
  {
    date: "2026-12-17",
    kind: "changed",
    title: "Options are sorted by area, and flooring and stairs are picked apart",
    details: [
      "In the editor, an option's Part is now Area: Main floor, Upper floor, Basement, or Not categorized. Tag a staircase with the area it is in, like a floor; its Scope (Stairs) keeps it apart from the flooring there.",
      "The customer picks up to one flooring and one stairs option in each area, at least one in all. On their link each area is one box with a Flooring and a Stairs question in it, each with a \"No ... for now\" choice.",
      "Options already tagged Main stairs or Basement stairs work as before and show as Main floor or Basement; Upstairs is now Upper floor.",
    ],
  },
  {
    date: "2026-12-16",
    kind: "new",
    title: "Customers can ask for the underpad spec sheet when they accept",
    details: [
      "The \"Need our paperwork?\" list on the customer's Accept page now includes the underpad spec sheet from Company files' Product specs. If they tick it, it comes in the separate files email from the office, with anything else they ticked.",
      "The Floorway vinyl test reports and the warranty are still sent by staff only.",
    ],
  },
  {
    date: "2026-12-16",
    kind: "changed",
    title: "The first-day text goes the day before, at about 2 pm",
    details: [
      "The customer's \"what to expect\" text now goes the day before their job starts, at about 2 pm, instead of at 8 am on the day. It says \"Tomorrow is the first day of your flooring project\", and on a plan of 3 or more payments, that the second payment is due by the end of tomorrow. Everything else in it is the same.",
      "It goes every day of the week, so a Monday start gets it Sunday afternoon. If the start date is set too late for that (after 7 pm the day before, or on the day), it still goes the morning of, from 8 am, saying \"Today\". Once per job, as before.",
    ],
  },
  {
    date: "2026-12-16",
    kind: "new",
    title: "A warning when delivery is charged with no flooring",
    details: [
      "If a flooring option charges Delivery but has no flooring in Materials, the editor and the Send card show a warning with the delivery amount, so it isn't charged by mistake.",
      "It never stops a send. Keep the delivery if something is still being delivered, or remove the line.",
    ],
  },
  {
    date: "2026-12-16",
    kind: "fixed",
    title: "Edits on a change move the price again",
    details: [
      "On a change made with Make a change, changing a line (more bins, more square feet, a line taken off) now changes what the customer pays. Before, the accepted price from the original quote was held, so its discount grew or shrank to swallow the edit and the total never moved.",
      "The discount the customer was given stays on the change as an ordinary discount line in dollars, reading \"Discount\" with its reason as before. A change already open is switched over the next time it opens. If you type an accepted price on the change itself, that one is held as usual.",
    ],
  },
  {
    date: "2026-12-15",
    kind: "changed",
    title: "Quote emails and texts no longer show prices",
    details: [
      "When a quote or a preliminary estimate goes out, neither the email nor the text says a price, a range or a total. They name the options and send the customer to their link, where the prices are. The quote number is still in the email.",
      "The app's follow-up texts and emails can't carry a dollar amount either. A follow-up draft with one won't send until you take it out. On a call you can still talk about the price.",
      "Once a customer has accepted, the messages show amounts as before: the acceptance email and text, changes, invoices, receipts and payment requests.",
    ],
  },
  {
    date: "2026-12-15",
    kind: "removed",
    title: "Customers can't pick the warranty when they accept",
    details: [
      "When a customer accepts on their link, the Installation Labor Warranty is no longer in the list of papers they can tick. The insurance policy and WSIB certificate are still there.",
      "The warranty goes to a customer only when you send it: Email company files in the ⋯ menu, or Attach company files on the Send card.",
    ],
  },
  {
    date: "2026-12-13",
    kind: "changed",
    title: "Scheduled texts can't go out twice",
    details: [
      "The Sunday QA work orders text, the Friday Project Week text and the 3-day heads-up each go to a person at most once for that day, even if the scheduler starts the same run twice.",
      "The Send and Notify Contractor buttons work as before.",
    ],
  },
  {
    date: "2026-12-13",
    kind: "fixed",
    title: "Sunday QA texts and Friday Project Week texts go out on time",
    details: [
      "The Sunday 10 am QA work orders send, the Friday 3 pm Project Week send and the hourly 3-day heads-up are now started by the app's own scheduler, the one that already runs the follow-ups and the nightly Project Week rebuild. The old scheduler skipped or delayed them, so this Sunday's QA texts and likely last Friday's Project Week texts never went out.",
      "Nothing else changes: same times, same texts, still one send each.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "QA and Project Week texts drop [Automated]",
    details: [
      "The contractor texts no longer say [Automated] before Hello. They open with their label (\u{1F527} TITAN WORK ORDERS or \u{1F4C5} TITAN PROJECT WEEK), then Hello.",
      "The Project Week email no longer repeats the label in its first line, since the subject already starts with \u{1F4C5}.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "QA and Project Week texts look different at a glance",
    details: [
      "A QA work orders text now starts with \u{1F527} TITAN WORK ORDERS (fix-ups), and a Project Week text with \u{1F4C5} TITAN PROJECT WEEK (your schedule), so a contractor can tell them apart before reading on. The emails' subjects start with the same emoji.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "fixed",
    title: "Project Week table shows the floor's size",
    details: [
      "Size in the table at the top of Project Week now shows the floor's square feet as well as the steps, counted once even when the material and the install both list it.",
      "The Updated time at the top no longer ends with two full stops.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "Settings has tabs",
    details: [
      "Settings (admins, from the account menu) is split into tabs: Follow up, Alerts, Sending, Payments, Pricing, Lightspeed & Hike and Access, each with how many settings it holds.",
      "Each tab opens with what it controls, why it's there, and where in the app it shows up; each section under it has one line on what it's for.",
      "WhatsApp alert from now sits with the other alert settings. A tab can be linked to directly, and switching tabs keeps anything typed but not yet saved.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "Project Week table: city goes with the address",
    details: ["The table at the top of Project Week now shows the street and city together in Address, so it fits a phone better."],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "Your email for Claude comes from Titan Team",
    details: [
      "Claude matches you to Albert's playbook by the email on your Titan Team row, so it is kept in one place. If Claude says you aren't listed, check that row has the email you sign in with.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "Claude knows who you are from Titan Team",
    details: [
      "When Claude reads Albert's playbook for you, it also reads your Titan Team row: your name, role, phone and Lightspeed account. You don't need to tell it who you are.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "new",
    title: "Albert's staff playbook in Claude",
    details: [
      "If you use Claude with the Titan Quotes connector, Claude now reads Albert's playbook for your role before it starts: what it may do for you, what it drafts for you to send yourself, and your routines. When Albert changes the playbook, Claude follows the new version straight away.",
      "Albert can pause changes through Claude for one person. Reading still works; make changes in the app itself until he turns it back on.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "new",
    title: "A short table of jobs at the top of Project Week",
    details: [
      "An installer's Project Week page now opens with a small table, one row per job: date, customer's first name, address, city and size (install square feet and steps).",
      "Each row has Go to job, which scrolls down to that job's full details.",
    ],
  },
  {
    date: "2026-12-12",
    kind: "changed",
    title: "Project Week pages are easier to read on a phone",
    details: [
      "An installer's Project Week page no longer has \"Week of\" lines; each job's own date says when. Jobs already started sit under In progress, the rest under Coming up.",
      "A line now sits between every two jobs, and a gap and a line before each bigger section, and the confirmed total at the bottom is gone (each job still shows its own payout).",
    ],
  },
  {
    date: "2026-12-12",
    kind: "new",
    title: "Claude can work in the Quotes App",
    details: [
      "Add Titan Quotes as a connector in Claude (sign in with Microsoft) and Claude can find and read any quote: the customer, every version, prices, cost and margin, lines, payout cards, special instructions and the customer link. Everyone at Titan can read; people on the Quotes App's list can also make changes.",
      "Claude can start quotes, add and change options and lines, save new versions and make change orders, all through the app's own rules. Sending a quote, payment requests, invoices, accepting, marking lost and marking a payout card final always show you a preview first and only happen after you say yes. Every change shows (via Claude) in the history. Nothing can be deleted through Claude.",
      "Until Albert switches it on in Settings (Claude connector), a send confirmed through Claude goes only to your own GHL contact as a Test email, and accepting through Claude is off.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "new",
    title: "Contractors' QA work order boards are built by the app",
    details: [
      "Notify Contractor on a QA Work Order now rebuilds that contractor's whole work orders board under Contractor Boards and texts them the link on their QA Dispatch Channels, with what changed since their last message (new, updated, completed, and the money held for them). The work order then shows Notified Contractor, or Error: Manual Send Needed with the reason in Sent History. It never stays on Sending.....",
      "Each send is logged in the QA Dispatch column of the Dispatch Log on the contractor's Titan Team page. Until QA texts are switched live, every text goes to the test phone and the Sunday weekly send stays with the old routine.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "changed",
    title: "Everything on a quote saves itself, like the editor",
    details: [
      "Payout cards, each card's Note for the crew, Rooms, Special instructions, the Stair and Flooring site sheets and the quote description no longer have their own Save button. They save a few seconds after you stop typing, the same way a draft does, and the line at the bottom says Saving…, Saved, or why not.",
      "If someone else saved the same thing first, nothing is saved over: it says so, and you reload. Offline, it saves when you're back online.",
      "Buttons that do more than save are still buttons: Mark final, Mark reviewed, Build, Copy rooms. On the site sheets, Save check is now Mark checked. The description's Save is now Done.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "changed",
    title: "One payout card per contractor",
    details: [
      "A contractor now has only one payout card. Picking a name at the top of a card that another card already has merges the two into the higher card: its lines come first, then the other card's, and the notes are joined.",
      "Quotes that already have two cards for the same person show them merged when the Payouts tab opens. Anything already marked final stays recorded.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "fixed",
    title: "Payout cards use the cost you typed on a line",
    details: [
      "When a Rate Card line's unit cost was typed over in the editor, its payout card still showed the Rate Card's Labor Cost. The card now starts at the typed cost (the method only, the glue left out). Lines nobody typed over still pay the Labor Cost.",
      "Cards already built keep their rates. Press Build cards again on the Payouts tab to pick up the typed costs.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "new",
    title: "Payout cards flag a possible double",
    details: [
      "If a payout card has two ticked lines for the same work with about the same quantity (within 10%), they are marked Possible double and the card says so. Check them and untick or remove the extra. It never stops a card going final.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "changed",
    title: "The conversation button is the same on every view",
    details: [
      "On Won and Complete, the speech-bubble button now sits beside the customer's name, as it does on every other view of All quotes. It opens the customer's GHL conversation in the side panel without opening the row.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "new",
    title: "One box more or less on a flooring",
    details: [
      "Under a flooring's quantity, beside \"6 boxes of 20 sf\", the - and + buttons order one box less or one box more. The square feet change to match and the waste stays as typed.",
      "On a flooring with other choices, only the flooring you change moves.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "new",
    title: "A crew link on Project Week, in the crew's language",
    details: [
      "Under each job on an installer's Project Week page there is now a line: For your crew (no pay), with a link. The installer copies it and sends it to his crew. Nothing is texted to the crew by us.",
      "The link opens that one job only: the dates and city, the customer's first name, address and phone, the work, the job photos and the special instructions, laid open. It never shows payment type, payouts, payout cards, Ready to be paid or totals.",
      "It stays up to date with the installer's page. To have it in another language, set Crew Language on the installer's Titan Team row in Notion. Each translated line keeps the English under it, and names and addresses are never translated.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "new",
    title: "Installer notes as you go, and a review before the week goes out",
    details: [
      "In the editor, every line now has an Installer note box under Note to client. It is for staff and the installer only and never goes to the customer. Once the customer accepts, the note shows already filled in on the Instructions tab.",
      "Each payout card has a Note for the crew box. It is not printed on the card; it goes to that installer's special instructions.",
      "The Instructions tab now lists everything in the order the installer reads it. Check it and press Save and mark reviewed. If anything changes afterwards it says Changed since reviewed, and the tab shows to review.",
      "The job tabs now follow the work: Photos, Rooms, Site sheet, Payouts, Instructions. Sending Project Week still sends everything, and its notes list any job whose instructions weren't reviewed.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "changed",
    title: "Pinned photos go first in the installer's job photos",
    details: [
      "A photo pinned for the installer (or tagged installer in CompanyCam) now sits at the top of their job photos, under Read this first, with its description. The rest follow below.",
      "Their Project Week page no longer copies the pictures in. The Special instructions dropdown has one line, for example 3 photos to read first, that opens them, and Scope photos opens the same page even if a CompanyCam share link was pasted.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "new",
    title: "Special instructions for installers",
    details: [
      "A new Instructions tab on each quote, beside Payouts. Add a note to any line the customer accepted, type your own items, and see the photos pinned for the installer. Each item can go to everyone on the job or to one installer.",
      "On the Photos tab, tap Pin for installer under a photo to send it, with its description, to the installers. A photo tagged installer in CompanyCam is pinned for everyone.",
      "The installer's Project Week page shows them word for word in a Special instructions dropdown under Work, and their text says how many jobs have some. A change shows in What changed at the top of their page. The customer never sees any of it.",
    ],
  },
  {
    date: "2026-12-09",
    kind: "changed",
    title: "Receipts are numbered REC- instead of R-",
    details: [
      "New receipts and statements start with REC- (for example REC-10260) so they aren't mixed up with Lightspeed's R- numbers. The numbers carry on from where the R- ones stopped. Invoices stay INV-.",
      "Receipts already sent keep their R- number, and the PDF and link the customer has still work.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "new",
    title: "Open a customer's GHL conversation from All quotes",
    details: [
      "Each row on All quotes now has a small speech-bubble button beside the customer's name. Press it to open their GHL conversation in the side panel, the same one the quote screen and Follow up show: texts, emails, our replies and their photos, with Reply in GHL at the top.",
      "On the Won and Complete views it's the Conversation button when you open a job. A quote not linked to a GHL contact has no button.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "new",
    title: "Company files: Product specs (underpad specs, Floorway vinyl test reports)",
    details: [
      "Company files has a new heading, Product specs, with the underpad spec sheet and the Floorway vinyl test reports. They come live from the Product Specs folder in OneDrive, so anything saved there later shows up by itself within the hour.",
      "You can send them the same way as the warranty and insurance: Email company files in the ⋯ menu, or Attach company files on the Send card. A spec sheet saved as a picture goes as a picture. Customers aren't offered them when they accept.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "changed",
    title: "Company files: the Installation Labor Warranty is now v1.2",
    details: [
      "The labour warranty under Warranty, insurance & terms is now v1.2. It adds a section on acclimation: our flooring sits at least 96 hours in our climate-controlled warehouse before delivery, and the customer keeps the home at 16-27 °C and 35-55% humidity (or the manufacturer's narrower range).",
      "It also adds that minor creaking and small floor movement are normal and not covered. A screw-down reduces noise but doesn't remove it, and without a full screw-down, noise from the subfloor or framing isn't covered.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "new",
    title: "Sending a quote puts you on the GHL contact",
    details: [
      "When you send a quote and nobody is assigned to the customer in GHL, the contact is assigned to you. If someone else is assigned, you're added as a follower instead, so you see their messages too.",
      "Nobody is ever taken off a contact. If GHL can't be changed, the send still goes and the message after it says what to do by hand.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "changed",
    title: "Company files come from the office email",
    details: [
      "However company files go out (the ⋯ menu, the Send card, or a customer ticking them when they accept), they now come from the office email, signed by Titan Flooring, with the person who sent the quote cc'd. Replies from a condo board or property manager land in the office inbox.",
      "Papers a customer ticks when they accept now come in their own email, separate from the acceptance email, so they're easy to forward.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "changed",
    title: "Company files from the Send card go in their own email",
    details: ["Files ticked under Attach company files on the Send card now go as a second email, right after the quote's, from the same address. It says nothing about the quote, so the customer can forward it to a builder or property manager as it is."],
  },
  {
    date: "2026-12-07",
    kind: "changed",
    title: "Attach company files when sending a change",
    details: ["The Send card's Attach company files now shows when you send a change too, not only a first quote. The files you tick go attached to the change email."],
  },
  {
    date: "2026-12-07",
    kind: "new",
    title: "Email company files to a customer",
    details: [
      "On a quote, the ⋯ menu beside Discard has Email company files (on a phone, it's in the Job card). Tick the WSIB certificate, the insurance policy, the labour warranty, the Project Expectations or anything else under Warranty, insurance & terms, add a Cc or a short note if you like, and press Send. They go from your email address as PDF attachments, and a note goes on the GHL contact.",
      "The Send card has Attach company files too: tick any to send them with the quote email.",
      "When a customer accepts online, they can tick the papers they need, and those come attached to their acceptance email.",
      "Anything new saved into the Warranty and Insurance folder in OneDrive shows up in these lists by itself. A WSIB certificate saved over 90 days ago is flagged, since it has probably expired.",
    ],
  },
  {
    date: "2026-12-07",
    kind: "new",
    title: "Company files: the Lightspeed job sales guide",
    details: [
      "Company files, Staff guides now has the Lightspeed job sales guide: how front desk rings a job's pack, extras, returns and change order items on Titan - Project Use, what Lightspeed does to the prices when you park it, and what never to do.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "new",
    title: "Won jobs fill their Notion project from the quote",
    details: [
      "When a won quote is opened, its Notion project gets what the quote knows: the installers (Contractor), Assign Disposal, Assign Delivery, Project Type, the street and city, the Quote Link and the CompanyCam link. Only fields that are empty in Notion are filled, so anything set there by hand stays.",
      "A change sent that swaps the installer, disposal or delivery person moves them in Notion too, as long as Notion still shows the person from before the change. A name that isn't in Titan Team is left for you to set.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "All quotes opens with the last appointments and projects",
    details: [
      "Your computer keeps the last appointments from GHL and the last Notion projects, so the Won and Complete counts and the Appointment filter show straight away while fresh ones load.",
      "If GHL or Notion doesn't answer, the last ones stay on screen with the time they're from and a Retry. Copies older than 7 days are not used, and signing out clears them. The quotes themselves always load fresh.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "fixed",
    title: "Won and Complete counts, and appointments from GHL",
    details: [
      "On All quotes, Won and Complete show … until the Notion projects are read, instead of counting every project as Won for a few seconds. They now settle sooner too.",
      "The Appointment filter asks GHL in smaller batches and tries again when GHL is busy. If part of the year is missing, or GHL doesn't answer and older appointments are shown, an (i) says so with a Retry. Couldn't read GHL now has a Retry button.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "Quoted against final: Notion's profit as it is, whatever the HST",
    details: [
      "The Final row now shows Notion's profit exactly as Notion has it, and its margin on the contract's price before HST. It no longer works out a final price or cost from Notion's revenue, which includes HST and doesn't say if a job was HST-free or partial.",
      "If the app can't see Project Financials in Notion, the panel says so and how to share it.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "new",
    title: "Quoted against final on finished jobs",
    details: [
      "Under a Won or Complete job, Show numbers, changes and costs now starts with Quoted against final: what it was quoted at, the change orders, what it made in the end, and the difference in profit and margin.",
      "Why it moved lists the reasons, biggest first: change orders, labour paid against quoted, costs added by why, outside materials against quoted, credit lost, and the rest.",
      "It shows only once the job is finished and Costs Complete is ticked in Notion Project Financials, so no half-done numbers. Profit and margin only.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "new",
    title: "Fix or remove a cost in +C/O",
    details: [
      "In +C/O → Cost, each cost under Already on this project has Fix and Remove, for whoever added it and for admins.",
      "Fix changes the amount, kind, why or what it was, with a reason. The Notion line is changed and gets a dated note of what it was, who changed it and why.",
      "Remove sets the cost to $0 with a reason and keeps the line, marked Removed. Nothing is deleted. Costs typed in Notion, outside materials and anything paid out still change in Notion only.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "+Cost is now the Cost tab in +C/O, for everyone",
    details: [
      "Won and Complete rows have one +C/O button with a fourth tab, Cost: the same amount, kind, why and what it was, still no labor. Everyone who quotes can use it; the Settings +Cost list is gone.",
      "Each cost shows who added it, in the Cost tab's list and under Show changes and costs.",
      "A cost goes straight to the project's Notion Project Costs when you save. It never goes on the change and the customer never sees it. A C/O with only costs saves no draft and needs no send.",
      "The Cost tab lists the costs already on the project, and warns when a new one has the same amount as one already there, so the same cost isn't added twice.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "Stock / Outside chip on every line, Stock by default",
    details: [
      "The small chip now sits on every line in the editor, not only Materials: an existing line, a new material, a labour line. Every line starts as Stock (auto).",
      "Click it to make a line Outside: once the job is won it gets a Materials (External) line in Notion Project Costs. Stock stays on the job's Lightspeed sale.",
      "Rate Card and typed materials are no longer Outside on their own: set the chip when something is bought outside. A Project pack screen to check items against the store comes later.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "The cost source goes with a typed item saved for review",
    details: [
      "When a sent quote's typed line is saved to the Rate Card or Stair Items for review, its note / source of the cost is added to that row's note, so it can be checked before switching it on.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "new",
    title: "A note on where a typed line's cost came from",
    details: [
      "The Type a line popup has a \"Note / source of the cost\" box: the supplier quote, invoice or link the cost came from.",
      "It stays with the line under \"Cost source\", for staff only. The customer never sees it, on the link or the PDF.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "changed",
    title: "Typed lines open a popup with labor and material",
    details: [
      "In the editor, \"Type it in yourself\" now opens a popup: the description, quantity and unit, Labor Cost and Material Cost, Labor Price and Material Price, and the contractor.",
      "On the line, a typed item shows a Labor box and a Material box under Unit cost and Unit price, so you can change either later. Lines typed before read as all labor.",
      "The contractor is picked from active Titan Team people and goes on the payout card, which pays the labor cost only. A material line has no contractor.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "new",
    title: "+C/O credits show the SKU and whether it's on the pack",
    details: [
      "In a +C/O Credit, each line on the contract shows its SKU and box size, and you can search by SKU.",
      "A flooring line also says whether that product is on the job's Lightspeed pack sale. If it isn't, no return will be parked: check it's the right product before you save.",
    ],
  },
  {
    date: "2026-12-06",
    kind: "fixed",
    title: "A parked C/O return is completed as a refund or store credit",
    details: [
      "The +C/O card said to complete a parked Lightspeed return on account. Lightspeed won't put a return on account: when the boxes are in, complete it as a refund or store credit.",
    ],
  },
  {
    date: "2026-12-05",
    kind: "new",
    title: "+C/O credits can park the Lightspeed return",
    details: [
      "When a +C/O Credit sends boxes back, the app can park the return sale in Lightspeed for you: the job's pack customer and price, with the PP number in the note. Complete it on account when the boxes are in.",
      "It shows the sale's number on the C/O card. If it can't (no pack sale yet, or the product wasn't on it), you get the RETURN post to copy, as before, with the reason.",
      "Off until an admin turns on Settings, Lightspeed, \"C/O credits park a Lightspeed return\".",
    ],
  },
  {
    date: "2026-12-05",
    kind: "new",
    title: "Project Week: each job says Cash or Invoice",
    details: [
      "Every job on an installer's Project Week page now has a Payment type line, taken from the Notion project's Type of Deal (Cash, Invoice or Warranty), so the contractor knows before they go. Empty in Notion reads To be confirmed.",
    ],
  },
  {
    date: "2026-12-02",
    kind: "new",
    title: "Project Week: each contractor's own dates on a two-crew job",
    details: [
      "When two contractors work one project on different days, add a row for each in Notion's new Crew Schedule table (under Project Preparation, or from the Crew Schedule field on the project): the contractor, their dates, and what they do.",
      "Each installer's Project Week page, the 3-day heads-up and \"Some dates changed\" then follow their own dates. With no row they get the project's dates, as before. Customer texts, reminders and payouts still follow the project's start and end dates.",
    ],
  },
  {
    date: "2026-12-02",
    kind: "new",
    title: "+C/O: Work, Credit and Discount, with our cost on every line",
    details: [
      "+C/O on a won job now has three kinds. Work: pick from the Rate Card, or type it in with what it costs us, so the margin stays true.",
      "Credit: pick the line on the contract and say how many boxes come back (or how much less work), with a reason. The line itself comes down, price and cost together, and you get a ready RETURN post to copy into Returns/Extras.",
      "Discount: money off with a reason; the customer sees Discount · your reason.",
    ],
  },
  {
    date: "2026-12-02",
    kind: "new",
    title: "Changes and costs under every won job",
    details: [
      "Open a job on Won or Complete and press Show changes and costs: each change's lines with what they moved in price and in our cost, then the job's own costs in Notion (bought outside, added with +Cost, extras given).",
      "Update outside materials in Notion brings an older job's outside materials across.",
    ],
  },
  {
    date: "2026-12-02",
    kind: "new",
    title: "Materials bought outside go to Notion Project Costs",
    details: [
      "A material that isn't from our stock (typed, or from the Rate Card) is marked Outside; a catalogue product is Stock. The small chip on each Materials line in the editor changes it.",
      "When a job is won, and each time a change is sent, every outside material gets a Materials (External) line in the job's Notion Project Costs at the quote's cost. Put the receipt's amount in Cost there.",
    ],
  },
  {
    date: "2026-12-02",
    kind: "new",
    title: "+Cost on won jobs",
    details: ["+Cost beside +C/O adds a cost straight to the job's Notion Project Costs: amount, kind, why and what it was. Only people on Settings, Project costs see it."],
  },
  {
    date: "2026-12-01",
    kind: "new",
    title: "Delete quote, project and opportunity (Albert only)",
    details: [
      "Albert has a Delete quote, project and opportunity item at the bottom of the ⋯ menu beside Discard. It lists what will go (the GHL opportunity, the Notion project, the OneDrive job folder) and any money on the quote, and only goes ahead once Delete is typed.",
      "A deleted quote disappears from every list and its customer links stop working. It stays in Airtable and can be brought back there.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Hover a bar on the cards to see its value",
    details: ["On Out with customers and Accepted, hovering a period's bar now shows its value and number of quotes straight away, $0 included."],
  },
  {
    date: "2026-12-01",
    kind: "new",
    title: "History on the Out with customers and Accepted cards",
    details: [
      "Above the cards on All quotes, pick Week, Month, Quarter, Year or All time, and use the arrows to step back through earlier ones. Out with customers then counts the quotes sent in that period that are still out (with how many are out in all), and Accepted counts the ones accepted in it, won jobs included.",
      "Both cards show bars for the last six periods. Hover a bar for its count and value.",
      "Clicking either card lists the quotes it counts, with a Show all quotes link to go back.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "One click install for vinyl, laminate and engineered",
    details: [
      "The click install is now Vinyl / laminate / engineered click install, at the same rate, and any click flooring (vinyl, laminate or engineered click) can be linked to it or offered on it. The quick form's Engineered Click uses it too, and still starts on the Engineered (Click) material.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "HST in two rows: materials, and labour and the rest",
    details: [
      "The totals under the line items now show HST on materials and HST on labour and the rest, each with its own tick, what it is charged on and what it adds. Ticking materials sets every material line at once; labour is this option's HST, as before. They replace the Charge HST button.",
      "Set HST for all options is now small grey text under them, and its confirmation is no longer blue.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Charge HST beside the HST, and clearer schedule names",
    details: [
      "Charge HST is now a button right beside the HST figure in the totals under the line items, with Set HST for all options next to it. It still changes this option only.",
      "The terms card is now called Payment schedule for, with the option's name, and no longer repeats the customer and address (they are at the top). Combined options is now called Combined payment schedule.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Disposal defaults to John, delivery offers anyone, materials show no supplier",
    details: [
      "A new disposal line goes to John (APS) when he has a rate for it. A delivery line's contractor list offers everyone active in Titan Team. Material lines no longer show a supplier, since materials always come from Titan Flooring.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Roy is the default installer",
    details: [
      "New flooring and stairs work goes to Roy when he has a rate for it, instead of the cheapest contractor. An option's crew, or a contractor you pick on a line, still comes first.",
      "On the payout cards, stairs and other lines with nobody on them go on Roy's card instead of a card with no name.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "A hand-picked method says it is locked",
    details: ["An install whose method you picked now reads Method picked by hand, locked to every flooring linked to this install: it is the same for each of them, whatever the plank width."],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "The install (i) shows the rate only",
    details: ["The (i) beside a flooring now shows the install's name, method, glue and rate, without the install's total."],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "A flooring's install details are behind an (i)",
    details: ["In the flooring lists, the install method and price beside each flooring are now behind a small (i): hover it to see that install, its method, its glue, its rate and what it comes to."],
  },
  {
    date: "2026-12-01",
    kind: "fixed",
    title: "A method you pick stops saying \"set by plank width\"",
    details: [
      "Picking a method by hand on an install the plank-width rule had set (for example Full gluedown) now shows it as Method picked by hand, and the old glue's typed figures go with the old method. Quotes saved with the old mark clear it at the next change.",
      "The flooring lists now show each flooring's install method and its price, for example Full Gluedown · $3.85/sf, instead of a Glue assist chip.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Materials always round up to whole boxes",
    details: [
      "A product with a box size on file now rounds up to whole boxes by itself whenever its square feet change, from what you type, the install it follows, the waste or a new product. The waste stays as you typed it. The Round up buttons are gone, and the quick form rounds the same way.",
      "If the catalogue's square feet per box is wrong, type the right figure in the small box under the line (\"N boxes of [ ] sf\"); that line then rounds to it. Clear it to use the catalogue's again.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Financials: ranges behind an (i), and nothing grows the card",
    details: [
      "On an option offered in several floorings, an (i) beside Calculated total, Discount offered and Gross profit shows that figure's range across every pick.",
      "Blended rows and flooring names are one line each, with the full name on hover; a blended option with floorings on several installs lists them behind an (i). Picking or changing things no longer makes the card grow and move. The bundle discount card and the Send card now name every flooring an option is offered in.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "fixed",
    title: "Blended Financials follow the flooring you open",
    details: [
      "With an option ticked into Financials, opening another of its floorings now changes the blended figures to that flooring. Before, they kept adding up the first one.",
      "On an option with floorings on several installs, Financials lists each install with the flooring open on it, and what every pick runs, laid out like the card's other rows.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Click anywhere on a flooring to edit it; drag only by the handle",
    details: ["In the flooring lists, a click anywhere on a flooring's row opens it to edit. Dragging to reorder now starts only from the ⠿ handle, so a click never moves a row by accident."],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Drag floorings into order; the top one is shown first",
    details: [
      "The tick beside each flooring is gone. Drag a flooring by its handle to reorder the list: the top one is what the customer sees first, and they see the floorings in this order. On a phone, use the arrows. Clicking a flooring's name still opens it to edit, with Financials following it, wherever it is in the list.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "new",
    title: "Building type is required on every new quote",
    details: [
      "New quote now asks for the building type (House, Townhouse, Condo / Apartment or Commercial) under Timeline, for a preliminary or a measured quote, and Create waits until one is picked.",
      "On a quote, a Building type box sits beside the description in the header, to set it on an older quote or change it after the measure. The first-day text uses it for the crew's arrival time.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Request final payment follows a missed second payment and open work orders",
    details: [
      "When a job's second payment never came in, the final request now says so. With a work order open, it asks only for what is behind and keeps the rest as the final payment, due once the work order is complete. With no work order on file, it shows what is behind and the final separately, both due now.",
      "The Request final payment card says which of these will go, with the amounts, before you send. An up-to-date job's final request is unchanged.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "Paid on completion jobs come up for follow-up after a month",
    details: [
      "On Won and Complete, a Paid on completion job (AMICA, in practice) now shows Follow up on the final payment a month after its end date, not two.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "The first-day text says close to 10:30 am for a house",
    details: [
      "A house or townhome's first-day text now says the crew will arrive close to 10:30 am, unless otherwise stated, instead of between 10:30 and 11 am.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "changed",
    title: "A first-day text at 8 am replaces the second-payment reminder",
    details: [
      "On a job's first day on site, the customer gets a text from the office at 8 am: when the crew arrives (the booked elevator time for a condo, 10:30 to 11 am for a house, unless otherwise stated), the driveway cleared for the truck or the bin, mention anything they'd like covered, and rooms and the walkway cleared.",
      "It names the project manager with their phone from Titan Team. On a plan of 3 or more payments it reminds them the second payment is due by the end of the day (\"if you've already sent it, please ignore this part\"); on 2 payments, that the final is due when we finish; on Paid on completion, nothing about payment.",
      "It goes whatever the payments show, once per job, and is in test (to the office's own contact) until Settings' Payment requests go to customers is on. The separate automatic second-payment and \"have the final ready\" reminders no longer go; the Request buttons on Won and Complete are unchanged.",
    ],
  },
  {
    date: "2026-12-01",
    kind: "fixed",
    title: "Follow-ups and payment reminders check every hour",
    details: [
      "The app now checks for follow-ups and payment reminders to send every hour from 9 am to 7 pm, Monday to Saturday. Before, the check often ran only at night, outside those hours, so little went out on time.",
      "What gets sent, and the Settings switches that allow it, are unchanged.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Floorings on several installs: click a name to edit, price range on Financials",
    details: [
      "The tick beside a flooring still sets what the customer sees first. Clicking a flooring's name now opens it to edit its rate, marked Editing, without changing what is shown first.",
      "Financials names the floorings open and what every pick runs, from lowest to highest. The sentence with the prices under the flooring list is gone.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Floorings on several installs: tick the one shown first",
    details: [
      "Each install's floorings now have a tick beside them for the one the customer sees first. Ticking one shows those floorings in the editor and in Financials. The Open line under the lists is gone.",
      "An accepted price set on such an option before is removed at the next change, so the \"accepted price stays locked\" box no longer comes up every time you add or change a flooring there.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "fixed",
    title: "Clicking a flooring no longer moves the page",
    details: ["Opening another flooring from the list under a flooring line keeps that list where it was on the screen, instead of jumping as the quote redraws."],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Floorings on several installs: set each rate once, no combination list",
    details: [
      "When the customer picks a flooring for each install, a flooring's rate is set once on its line (or left at the standard) and is the same wherever it is picked. Discounts are for the whole option, and work taken together gets the bundle discount. There is no accepted price for these options; one set before can be cleared from the price card.",
      "The Every combination list is gone: click a flooring under its install to open the quote with it, and use Show the customer this one first to choose what they see first.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "A standard material can be offered more than once",
    details: [
      "The same standard material (for example Material | Engineered (3/4\")) can be offered several times for one install, each at its own price, since each stands for a different SKU. Each one stays its own flooring in every combination and on the customer's page. Only a catalogue product can't be offered twice for the same install.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "fixed",
    title: "Offer other floorings on any material, never the same one twice",
    details: [
      "Offer other floorings (and Offer floorings for this install too) now shows on every square-foot material, including the standard materials from the rate card such as 7mm Luxury Vinyl Plank, not only on products picked from the catalogue.",
      "A flooring already offered for an install can't be added to it a second time.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Wide planks get the Bona sausage, and a hand-picked method can be reset",
    details: [
      "When a 7 in or wider plank moves its install to Nail + glue assist, the glue is now the Bona R850T sausage, unless another flooring on the option already has an assist glue picked.",
      "An install whose method you picked yourself now has Reset to the width rule beside \"Method picked by hand\". It goes back to Nail down, and a plank 7 in or wider gets glue assist again by itself.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "new",
    title: "Materials link to their install, and wide planks get glue",
    details: [
      "A square-foot material now has an Install select under it: pick the install it goes with and it takes that install's square feet, and follows them whenever the install changes. On an option with only one install, a new material is linked to it for you. Installs a material doesn't fit (vinyl on an engineered T&G install, a click plank on a hardwood T&G install, and so on) are greyed out, the search won't add a wrong flooring to a linked install's choices, and a wrong link shows in red and stops the send.",
      "A solid or engineered hardwood 7 in or wider, linked to a Nail down install, moves that install to Nail + glue assist, with the glue already picked on another assist line, else the standard assist glue. A narrower flooring puts Nail down back. A popup says what changed and what it does to the price, in the editor and on the customer's page when they pick a flooring. The install line shows \"Glue set by plank width\" or \"Method picked by hand\": a method you pick yourself (glue assist on a 5 in plank, a full gluedown) is locked and kept for every flooring.",
      "Flooring choices can now go on more than one install: link each flooring to its install, then press \"Offer floorings for this install too\". The customer picks one flooring per install, and every combination (8 at most) is priced, opened and discounted on its own, listed under Every combination.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Duplicate quote and Create CompanyCam + folder are in the ⋯ menu",
    details: [
      "On a computer, the buttons at the top of a quote are now Discard and Save, with a small ⋯ button beside them. Duplicate quote and Create CompanyCam + folder are in its menu, each only when it applies, as before.",
      "On a phone nothing moves: Duplicate is in the phone bar's ⋯ and Create CompanyCam + folder in the Job card.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Cash jobs: the last payment is due upon project completion",
    details: [
      "On an option with no HST (paid in cash), the last payment now reads \"Upon project completion\" instead of \"Within 48 hours of completion\". It is still paid in cash to the PM on site. Turn HST on and it goes back to the 48 hours. Wording you typed yourself is kept.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "fixed",
    title: "Won jobs with no payment plan no longer hide under Nothing to do",
    details: [
      "A job won outside the app (in the store or in GHL) has no contract on its quote, so the Won list had no stages to check and called it Paid up to date, folded away under Nothing to do.",
      "It now reads No payment plan with the balance owing against Notion's Value Approx: in Act now once it is on site or starts this week, otherwise in Coming up. Once it is paid in full it goes to Nothing to do as before.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "The bundle discount has its own card",
    details: [
      "The bundle discount is no longer inside Combined options. It has its own orange Bundle discount card right under it in the editor, and its header shows what is set. Open it to type the amounts, then tick a combination to see which discount applies, the total after it and the margin. Combined options is back to the combined payment schedule only, and its total still takes the bundle off.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "changed",
    title: "Fewer payment schedules, and cash is automatic",
    details: [
      "The payment schedule list now has 35 / 35 / 30, Material deposit and Paid on completion. Cash (35 / 35 / 30), 25 / 25 / 25 / 25, 50 / 50 and 100% are gone. A quote already saved with one of the last three keeps it and shows it as no longer offered.",
      "How each payment is paid now follows the option. With nothing on it charging HST it is paid in cash: the deposit at the showroom, the rest to the PM on site. Turn HST on and it goes back to e-transfer for the deposit. Each payment only offers the ways that fit. A schedule you kept against the HST rule on purpose stays as you set it.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "fixed",
    title: "An accepted quote with two options shows every discount",
    details: [
      "When a customer accepted two options together (say the main floor and the stairs), the accepted quote, its PDF and the invoices listed only the first option's discount rows, so the rows didn't add up to the price. Every option's discounts are listed now.",
    ],
  },
  {
    date: "2026-11-30",
    kind: "new",
    title: "Bundle discount: money off when a customer does more than one area",
    details: [
      "On a quote with two or more areas (Main floor, Upstairs, Main stairs and so on), open Combined options under the terms. Under Bundle discount, type a default amount for any two or more areas, and add specific combinations with their own amounts. A combination can be locked to one option, for example only the vinyl. Every amount is typed by you; nothing is filled in.",
      "Only one bundle discount applies, never two. The combination that fits best wins, even when it is smaller than the default; anything else gets the default. Tick options in the card to see which one applies, the total after it, and the margin.",
      "The customer sees a note above the options (\"Doing more than one area with us?\"), a line under each price saying what adding another area saves, and the Bundle discount row in the Accept panel as they pick. The email carries one line about it; the text doesn't. The accepted quote, the PDF and the invoices show it as a Bundle discount row. Never on a preliminary.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "new",
    title: "A won job's address goes onto the GHL contact too",
    details: [
      "When a won quote opens and its Notion project's address isn't the one on the customer's GHL contact, the app puts the Notion street and city on the contact, so the next booking and its texts use the right address. The quote's Notes say what the contact had before. The postal code is left as it was: check it in GHL when the note says so.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "fixed",
    title: "A won job's address comes from its Notion project",
    details: [
      "Once a job is won, its address lives on the Notion project. Opening the quote now copies the project's Street Address and City onto it and marks it Address confirmed, so a won job no longer stays stuck on Address unconfirmed with no Confirm button. To change a won job's address, change it in Notion (Fix address opens it) and open the quote again.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "+C/O: the unit is a dropdown",
    details: [
      "A line you type yourself on +C/O now picks its unit from a list (sqft, linear ft, each, hour, flat, steps and the rest), the same list as the editor. A Rate Card item keeps its own unit.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Won and Complete: versions stay folded",
    details: [
      "Opening a job on Won or Complete now shows the project and the quote's line only. The list of versions and their history waits behind Show versions and history.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "+C/O adds a line the way the editor does",
    details: [
      "On Won and Complete, +C/O now starts with a search of the Rate Card. Pick an item and you only type how many: its unit and price come from the card, with Different price if you need one.",
      "Type it in yourself, at the bottom of the list, is the quick way: what it is, a price and how many. A credit goes straight to that form. The separate Unit and Rate boxes are gone.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Won and Complete: sorted by what to do",
    details: [
      "The Won and Complete views now put jobs in Act now, Coming up and Nothing to do (folded). Each job is one line: the next step in words (Collect the 2nd payment, Confirm the site address, Starts in 3 days, Collect the final payment), when it starts or ended, a paid-so-far bar, what is due in red when it is due now, and the one button for the step. The project's details and the versions are behind the row's arrow.",
      "The cards at the top follow the view: on Won, Due now, Starting in the next 7 days, Needs fixing and Collected; on Complete, Left to collect, Ready to collect, Requested and Not ready. Click a card to show only those jobs; click it again to show all. The sales cards stay on the other views.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Cost is a small line in Financials",
    details: ["Cost now sits as one small red line under Gross profit, with its share of the price, so the bigger figures stand out."],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Financials ticks switch between options for the same space",
    details: [
      "Options for the same space (the same Part, like Main floor or Main stairs) are alternatives, so ticking one into Financials now takes the tick off the others in that space. Options for different spaces still add up. An accepted option holds its space.",
      "In the option tabs, each space's options now sit together in a light box with the space's name, when a row has more than one space.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "new",
    title: "Preliminary or Measured, checked in the Send card",
    details: [
      "The Send card in the editor now starts with Goes out as: Preliminary | Measured, with a line on what each sends. It is the same switch as the one under the customer's name, so changing either changes both.",
      "Switching to Measured still adds a Delivery line to each flooring option, and the popup now says how many and how much it added.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Notes pop up instead of pushing the quote down",
    details: [
      "Notes that only let you know something (\"Now measured…\", copied options, the quick form, service level and crew notes, restored unsaved changes) now pop up at the bottom of the screen and go by themselves, instead of sitting above the options and pushing them down. Close one with ×, or rest the pointer on it to keep it.",
      "Errors that stop a save, and warnings on a line, stay where they are.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Rooms and Photos pull out from the side, like Conversation",
    details: [
      "On a computer, Rooms and Photos are tabs on the right edge of a quote, under Conversation. Click one to pull it out beside the quote, so you can price while you look at the rooms or the photos. Only one is open at a time.",
      "Photos load from CompanyCam the first time you open them. On a phone, Rooms and Photos are still in the Job card.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "The save status sits under Save",
    details: [
      "\"No changes\", \"Saved\" and the rest now sit right under the Duplicate quote, Discard and Save buttons, with a faint divider between the buttons and the customer's details. In the slim header they stay on one line.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "fixed",
    title: "The slim header no longer squeezes the customer's details",
    details: [
      "When the header slims on scroll, the customer's details stay on one line that scrolls left and right, instead of running into each other. The buttons stay on the same line.",
      "Faint dividers now separate the customer's details in the header, slim or full.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Financials read as a sequence, discounts that count, cost in red, a slimmer header",
    details: [
      "Financials now reads top to bottom: Calculated total (before discounts and HST), Discount offered, Gross profit, Cost. The discount comes off the calculated total, and what is left splits into profit and cost. Subtotal is gone. Added-up options keep their breakdown and \"Together, with HST\" at the top.",
      "Discount offered now counts each option's own discounts (typed discounts, the accepted price discount, Contractor pricing), for the open option or the ticked options together. It used to read 0% on options that were discounted. The Discount chip in the header follows the same discounts.",
      "Cost is shown in red.",
      "On a computer, the header at the top gets slimmer once you scroll down: the name, the customer's details on one line and Save. Scroll back to the top for the rest.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Accepted quotes open on the same screen, read-only",
    details: [
      "An accepted or Won quote, and a change that has gone out, now open on the same screen as every other quote, read-only: the lines are rows, nothing can be typed, and there is no Save. Make a change, the Accepted and Billing cards, Rooms, Site sheet, Photos and Payouts are all there. The accepted options are marked and already added up in Financials.",
      "The old separate quote page is gone: every link to a quote opens this one screen.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Customer information in the editor's header",
    details: [
      "On a computer the customer's address, phone, email, timing and dates, with the link and terms chips, sit at the top of the editor beside the name, instead of a card in the right-hand column. On a phone the full card stays in the Customer tab.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Blended Financials list each option",
    details: [
      "When options are ticked, Financials lists each one with its total and margin, then what they come to together with HST.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "On a phone, Combined lives in the money sheet",
    details: [
      "On a phone the strip under the options always shows the option you're on. Tap it for two tabs: This option, and Combined, where you tick the options to add up and see their total, margin and profit at the top. The list of options just switches options again.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "new",
    title: "Tick options to add them up in Financials",
    details: [
      "Each option tab now has a tick in its corner (on a phone, beside each option in the list). Tick two or more and Financials shows them added together, \"Blended: N options\": subtotal, discount, profit, cost and margin, and the money strip on a phone shows the blended total. Nothing ticked shows the option you're on, as before.",
      "On an accepted quote the accepted options are always ticked. Not offered options can't be ticked. Ticks are remembered on your own device only; they never change the quote or what the customer gets.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "One screen for a quote: open it and edit",
    details: [
      "Opening a quote that can still be changed takes you straight into the editor: no Edit button, no second page. A sent quote opens ready to change, and your first Save starts the next draft, as before. Saving keeps you on the same screen and the same option.",
      "Everything the quote page had is here too: the customer card with Confirm and Fix address, Link job, the Quote Description, Duplicate quote, Rooms, Site sheet, Photos, Payouts, Analysis, Accept for the customer and the version's history. Accepted quotes and sent changes still open read-only, with Make a change.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Financials stay in view on a computer",
    details: [
      "In the editor and on a quote, the right-hand column follows you down the page with Financials at the top, so the figures are always in sight as you change lines. If the column is taller than the window, it scrolls on its own.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Phone editor: tidier sizes and easier taps",
    details: [
      "A line opened on a phone and the discounts area use fewer text sizes, even spacing, and buttons and boxes big enough to tap easily. The figures you type sit in matching grey boxes, and the two switches are blue like the rest of the app.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "A line opened on a phone reads like a settings list",
    details: [
      "In the editor on a phone, a line opens as grouped rows: Work, Amount, Price and For the customer. Each label sits on the left with a small box on the right. Price comes before cost, and the margin shows under them.",
      "The name shows once, at the top, where a typed line's name is edited. \"Counts in the total\" and \"Charge HST\" are switches, flags are spelled out, and Done sits beside the line total.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "Discounts on a phone: more room",
    details: [
      "In the editor on a phone, each discount shows its name across the screen, then the amount with a small Remove beside it. \"+ Add a discount\" opens the boxes to add one, and folds them away again once it's added.",
      "Accepted price shows what the customer pays across the screen, with the total discount and margin side by side under it.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "The editor on a phone works like the quote view: tabs, sticky money, Save at the top",
    details: [
      "On a phone the editor has the same tabs along the bottom as a quote: Options, Customer, Send and Chat. Save is the blue button at the top (Discard beside it once you've changed something), so the big buttons at the bottom are gone.",
      "The option's total, margin and profit stay pinned under the option picker while you scroll, as on a quote; tap it for the Financials, now one small row of four figures.",
      "The option picker puts a divider between flooring and stairs options. Each section's \"+ Add to\" is a small link at its bottom.",
      "A line opened on a phone reads top to bottom: name, method or glue, contractor, quantity, cost and price, area and note, then the total. \"Back to card rate\" and \"Remove line\" are small links at the bottom, and Remove asks first.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "removed",
    title: "No Analysis button on a phone",
    details: [
      "On a phone the quote's Options tab no longer has the Analysis button under the option picker. On a computer, Analysis stays beside the option tabs.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "fixed",
    title: "On a phone, every option shows: pick it from a list",
    details: [
      "On a phone, a quote with several options (or long option names) showed only the first one. The options are now one button at the top that says which option you're on, like \"Option 2 of 5\".",
      "Tap it to see every option by its full name with its total and margin, and tap one to open it. This works on the quote page and in the editor. Computers keep the tabs.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "A quote on a phone: four tabs along the bottom, and its money one tap away",
    details: [
      "On a phone a quote has tabs along the bottom: Options, Customer, Send and Chat. It opens on Options.",
      "Options: pick an option at the top; its total, margin and profit stay pinned under the switch, and a tap shows the full Financials and payment schedule. Each line is one short row; tap it for the contractor, cost, margin and note. Analysis is under the switch.",
      "Customer has the customer's details and the job's Rooms, Site sheet, Photos and Payouts. Send has what to do first (Send, acceptance, billing, a change), then what already happened (accepted, the send history). Chat opens the conversation.",
      "Edit is the small blue button at the top and opens the editor on the option you were looking at, on a computer too. Duplicate quote is in the ⋯ menu. In Customer view only Options and Customer show.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "changed",
    title: "The quote editor on a phone: one option at a time, tap a line to edit it",
    details: [
      "On a phone the options are a switch along the top, with the option's total and margin under it. The + at the end of the switch adds an option: blank, from the quick form, or from old quotes.",
      "Each line is one short row: what it is, how much, and its total. Tap it to open the whole line from the bottom, with every box at full width and the line's total, profit and margin at the foot. Done or a tap outside closes it.",
      "The option's name, description and settings fold into Option details, and Customer and terms fold to one line until tapped. Discard, Save and Send stay pinned at the bottom; Send takes you to the Send card.",
      "Computers and tablets look exactly as before. Prices, saving and sending are unchanged.",
    ],
  },
  {
    date: "2026-11-29",
    kind: "new",
    title: "The quote app installs on a phone, with its own phone header and menu",
    details: [
      "On a phone, open the app in Safari (or Chrome), tap Share, then Add to Home Screen. It gets a Titan Quotes icon and opens full-screen like an app, with no browser bars.",
      "On a phone the top bar is replaced by a slim header: Back on the left, the page's name once you scroll, and \u22ef on the right. \u22ef slides up a menu with Customer view, All quotes, Follow up (with its count), New quote, From Quick Form, What's new, Report a bug, Company files, Settings and Sign out.",
      "Computers and tablets look exactly as before. The quote editor gets its own phone layout next.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Payment request: when it went, under the button, and the last send in the card",
    details: [
      "On Won and Complete, the Request button's status now sits right under it and says when the last request went, with the time (\"Sent Nov 28, 2:14 p.m.\", \"Test sent …\" or \"Auto-sent …\"), so the buttons stay lined up.",
      "Clicking Request shows the last send first: when, to whom, by email or text, sent as, by whom, the CC and the amount, before you send the next one.",
      "In Send as, each choice shows what it goes from for what is ticked: the office's email and number, or just the number with only Text ticked, or just the email with only Email ticked.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Picking an option at the bottom of a customer's quote opens it above",
    details: [
      "On a customer's quote, choosing an option in the Accept panel or the payment schedule now opens that option's tab above (and its flooring, for an option offered in several), the same as opening a tab already picked it at the bottom. The page stays where it is.",
      "\"No flooring for now\" or \"No stairs for now\" leaves the tabs as they are. Tapping the open tab again picks that option at the bottom once more.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "HST wording on the same line",
    details: ["The words saying what the HST is on now sit right beside it on one line, for example \"HST on Option 1's materials only\"."],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "The customer's HST line says what it is on",
    details: [
      "On a customer's quote, the HST line in the payment schedule's total and in the Accept panel now says which option it is charged on and whether only on its materials, for example \"On Option 1's materials only\". When every option chosen carries HST in full, it just says HST.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "new",
    title: "How long a customer spends on their quote is recorded",
    details: [
      "A customer's quote link now records how long it was on their screen on each visit, and how long each option was open, next to the opens it already counted.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Prices and a total in the customer's payment schedule",
    details: [
      "On a customer's quote with no Accept button (a preliminary, or a link past its date), the payment schedule at the end now shows each option's price beside its name, as on its tab.",
      "Under the choices, the options picked are listed with their prices, then HST and the total, before the payments. On a preliminary it shows the ranges and the total range with HST.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "The customer's payment schedule follows the option they are looking at",
    details: [
      "On a customer's quote, the option open in the Flooring tabs and the one open in the Stairs tabs (and the flooring picked in Choose your flooring) are now the ones ticked in the Accept panel and the payment schedule at the end, so scrolling down shows the schedule for what they were looking at.",
      "A different pick made at the bottom stays until they open another option in that group.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "fixed",
    title: "+ Add a payment keeps the final at 20% on the material deposit",
    details: [
      "On a schedule with \"paid so far\" payments (the material deposit), + Add a payment now adds another \"paid so far\" payment: it takes the 80% and the one before it moves halfway (for example 35 / 60 / 80, final 20%). Before, it added a plain share, which could take the whole balance and leave the final at $0.",
      "A plain share beside the material now reads \"% of the rest\", with a line saying it is a percent of what is left after the material, not of the total.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Titan Team: Rate Card Name is now Old Card Name",
    details: [
      "Contractors are spelled the same everywhere: the Titan Team Name in Notion is the Rate Card's Contractor in Airtable and the name in the app.",
      "The Notion column that held the short names (ROY, HIEN, TITAN) is now Old Card Name and keeps only the names on payout cards saved before today, so those still link. Leave it alone; new cards link by the person.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Titan Team: Project Week Last Sent is now Project Week Snapshot",
    details: [
      "The column never held a date: it is the app's note of what the last Project Week text said, so the next one can say what changed. The date of the last send is Project Week Sent. Leave the Snapshot column alone.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Won and Complete rows are easier to read",
    details: [
      "On All quotes, Won and Complete, each project's details now sit in their own box under the row: the job (dates, walkthrough, work orders), then the money (contract, paid, balance), then the buttons, each set apart by a line.",
      "Notion's Ready to Collect and the follow-up notes have their own line at the bottom of the box, and the section headings (Not ready to collect, Paid in full) stand further apart.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Someone else: active people who do that work",
    details: [
      "In the editor, Someone else under a line's Contractor (and the option's Crew) now lists only people ticked Active in Notion Titan Team, and only those whose role fits the line: Bin Disposal for disposal, Delivery for delivery, Subcontractor or GC for other labour.",
      "Someone added with + New contractor gets the role of the line they were added on.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "new",
    title: "New contractor, picked on the quote",
    details: [
      "In the editor, a Rate Card line's Contractor and the option's Crew now also list everyone in Notion Titan Team under Someone else, and end with + New contractor… to type a name.",
      "Someone without rates for that work takes the line at its current price and cost. When the quote saves, they get a Titan Team row and their own Rate Card rows, copied from those lines and marked Needs Review, so they show up on the payout card and on the next quote.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Payout cards: pick the contractor from Titan Team",
    details: [
      "On the Payouts tab, who a card is for is now a list of the people in Notion Titan Team (active first), not a box to type in. The same list is in Move… on a line, the Stairs contractor pick, and + Card for… at the foot of the tab.",
      "Each card remembers the exact Titan Team person, so Mark final always reaches the right Project Costs line. Older cards are matched to their person as they open. Someone not in the list needs a row in Titan Team first.",
      "If the Rate Card in Airtable spells a contractor differently from Titan Team, the tab says which names to rename.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "new",
    title: "Paid on completion: a payment plan with nothing up front",
    details: [
      "The payment schedule in the editor has a new choice, Paid on completion: one payment of the whole total within 48 hours of completion. Use it for building managers and similar customers who pay after the job.",
      "The customer's quote, acceptance email, text and accepted page then ask for no deposit, and the app sends them no automatic payment reminders.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "new",
    title: "Deposit reminders, and jobs paid on completion",
    details: [
      "If the deposit isn't in, the customer gets a reminder from the office 7 days before the start date, unless they accepted (or were reminded) within that week. A job with no start date yet gets one 5 days after accepting instead. Won shows \"Deposit not in\" until it arrives.",
      "A contract whose payment is due on completion gets no automatic payment messages. On Complete it shows when to follow up: 2 months after the end.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Payment texts show the totals; statements go as a link, on request",
    details: [
      "A payment request text now reads: Total bill, Total paid so far (with the number of payments), and Total owing now with how to pay it.",
      "On a project without HST on every line, Request payment starts with the text only, with no link. Tick Email to send the statement as a link; it's never attached. Automatic reminders on those projects go by text only.",
      "Statements and receipts list each payment without its e-transfer reference. Invoices still show references and go by text and email with the PDF.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "Statements show the payments taken off the total",
    details: [
      "The PDF of a statement, receipt or invoice now starts from the contract total, takes off each payment with its date and method, and ends on the balance owing.",
    ],
  },
  {
    date: "2026-11-28",
    kind: "changed",
    title: "A receipt is a statement until it's paid in full",
    details: [
      "The R- document (when HST isn't on every line) is now called a Statement while there's a balance owing, and a Receipt once the project is paid in full.",
      "It shows on the PDF, the email that sends it, the final payment request and the card on the quote page. The R- number and the link the customer already has stay the same. Invoices are unchanged.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "new",
    title: "+C/O: a quick change order from Won and Complete",
    details: [
      "Each won project on Won and Complete has +C/O. Add work or a credit line by line: section, an item from the Rate Card or typed, quantity, unit and rate. Save C/O puts them on the project's change (the open one, or a new one from the contract as it stands) as a draft.",
      "Then Review and send opens the change on the quote page, where it goes for the record as any change does; Full editor opens it in the editor.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "fixed",
    title: "Won and Complete show what has been paid",
    details: ["Paid, balance, due now and second payment due read every project as $0 paid. They now read each project's payments from Notion's Master Payments Log, the way an invoice does."],
  },
  {
    date: "2026-11-27",
    kind: "new",
    title: "Automatic payment reminders (test first)",
    details: [
      "From a project's first day on site the app reminds the customer itself, once per project, as the office with the PM cc'd: on a plan of 3 or more payments it asks for the second payment, even on a one-day job; on a 2-payment plan it says the final payment will be due when we finish, and that nothing is due today.",
      "It runs each hour from 9 am to 7 pm, Monday to Saturday. While Settings, Payment requests is in test, each reminder goes to the office's own GHL contact, marked Test, so the wording can be read first. Settings, Automatic payment reminders turns it off.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "new",
    title: "Request payment from All quotes (test first)",
    details: [
      "On Won, a project due its second payment has Request 2nd payment; on Complete, a project with a balance has Request final payment. The card shows the contract, what has been paid and what is due, and sends an email, a text or both. It goes as the office by default (the office email and the office's own number) and cc's the project's PM from Notion; Send as picks someone else. A final request attaches the invoice or receipt, refreshed with today's payments.",
      "The amount is the contract's payment plan against the payments in Notion, checked again the moment you send. Requests show on the row (\"Asked Nov 25 by email and text\"), and Complete and Won get a Requested section.",
      "For now every request is a test: it goes to your own GHL contact (the one with your sign-in email), marked Test, so the wording can be read. Settings, Payment requests turns it on for customers.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "new",
    title: "Complete: finished projects, and what is left to collect",
    details: [
      "All quotes has a Complete filter after Won: projects whose Notion Project End Date has come. Won now shows only projects not finished yet.",
      "On Won and Complete each row shows its Notion project under it: start or end date, the walkthrough and work orders, the contract, what has been paid and what is left. Complete is grouped into Ready to collect, Not ready to collect and Paid in full, read from Notion's own Ready to Collect.",
      "A won project on site whose second payment isn't in yet shows Second payment due. The i button opens the contract's payment plan with each stage and the payments received. Invoice or Cash, from Notion's Type of Deal, sits beside the name.",
      "It reads Notion live each time the page opens, when you come back to the tab, and on Refresh in the strip. Nothing is sent from here yet.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "fixed",
    title: "Floorings of one option stay one option everywhere",
    details: [
      "On the quote page, an option offered in several floorings is now one tab (\"3 floorings\", from its lowest price), with its floorings in a row under the tabs to open each one, as in the editor.",
      "The Send card numbers the floorings of one option with that option's number, marked as flooring choices. The PDF does too: each flooring has its own page titled \"Option 1: Main floor: Oak\", and says it is one of the floorings to choose from.",
    ],
  },
  {
    date: "2026-11-27",
    kind: "changed",
    title: "Stairs priced step by step: the range starts lower",
    details: [
      "On a preliminary, stairs priced from Stair Items (not a Stair Profile) now go as a range from the price at a 40% margin up to the calculated price, never more than 20% under it. Stair Profiles and flooring keep the usual range. The Send card shows the range that will go.",
      "A stairs option priced under the 35% stairs margin floor shows a warning on its price card, with the price that would make 35%. It never stops a send. Both numbers are in Settings, under Pricing: stairs.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Each flooring choice priced on its own",
    details: ["In the editor, click a flooring in the option's flooring list to open it and edit its price as usual: its flooring line and its price card (discounts, accepted price) are its own. The labour and every other line stay shared, and a change to them on any flooring reaches all of them."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Flooring choices sit in the Materials section",
    details: ["In the editor, the list of floorings an option offers now sits inside the Materials section, right under the flooring line, instead of below all the lines."],
  },
  {
    date: "2026-11-26",
    kind: "new",
    title: "Flooring choices on one option",
    details: [
      "In the editor, a flooring product line in Materials has \"Offer other floorings\": pick more floorings (up to 4) for the same work. They show under the option's lines with their rate, boxes, material total and the option's total with each; the radio sets which the customer sees first, and each can be rounded up to its own full boxes. The labour and every other line are typed once and shared, and the square feet and waste are shared too.",
      "The customer sees one option with \"Choose your flooring\": each flooring with its price and what it adds, and that flooring's details under it. On a preliminary each flooring keeps its own range. They pick the flooring when they accept, and the payment schedule follows it. The email says how many floorings the option comes in and its \"from\" price.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "The deposit's parts grouped in the editor; Combined options in slate",
    details: [
      "In a payment schedule, when the deposit is the material plus the rest of the deposit, the two rows sit together inside a light outline under a small Deposit header with their total, as on the customer's page.",
      "Combined options is now a quiet slate band instead of purple: a small square marker and a grey header, white inside.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Clearer \"paid so far\" payments in the schedule",
    details: ["In a payment schedule, the Rest of the deposit and Second payment rows now say under them what their percent means, for example \"80% of the total paid so far, once this is in. This payment makes up the difference: $2,850.00.\" The old \"% in all\" is gone."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Combined options has its own colour",
    details: ["In the editor, Combined options is purple, never the option's blue: a purple header, and once opened the whole card is tinted with a solid purple edge, so it is easy to tell apart from the option's own schedule."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Combined options back under the terms; no schedule in the editor's sidebar",
    details: ["In the editor, Combined options now sits in the main column under the option's terms, as a dashed dropdown closed until you open it. The right-hand money card no longer repeats the payment schedule: the option's own schedule is in its terms. The quote page keeps it."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "A two-part deposit shows as one deposit",
    details: ["On the customer's quote page, when the deposit is the material plus the rest of the deposit, both show inside one outlined Deposit with its total and \"Both parts on acceptance\", each part tagged with how it is paid (by e-transfer, paid in store). A single deposit stays one line."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Combined options moved to the sidebar",
    details: ["In the editor, Combined options is now a dropdown in the right-hand sidebar under Customer and terms, closed until you open it, so it is never mistaken for the option's own schedule. The option's terms and its payment schedule now open expanded."],
  },
  {
    date: "2026-11-26",
    kind: "removed",
    title: "No payment schedule in a sent quote's email",
    details: ["The email that sends a quote no longer spells out the payment schedule. It is on the quote link, where it follows the options the customer picks. The emails after they accept still say what to pay and how."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "A combined schedule picked by hand never blocks a send",
    details: ["In Combined options, a plan you pick or numbers you type count as the override: the quote can be sent, and any HST rule it goes against is only noted. Left on automatic it follows the material deposit rules. Each option's own schedule still warns and needs \"Keep this schedule anyway\"."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "HST schedule warnings say which option and why, with an override",
    details: [
      "When a payment schedule goes against the HST rule, the warning now names the option and says why, for example that HST is charged on its material only, so the rule is to take the material deposit first.",
      "Under the warning in the option's payment schedule, \"Keep this schedule anyway\" lets the quote go as it is. It is marked \"Kept against the HST rule, on purpose\", with an Undo.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "fixed",
    title: "A quote won outside the app gets its PP number",
    details: ["When a job is won in GHL or in the store rather than accepted in the app, its quote now picks up the PP number and Notion project the next time it is opened, as long as it is the only quote on that opportunity."],
  },
  {
    date: "2026-11-26",
    kind: "fixed",
    title: "Stairs never count as material in a payment schedule",
    details: ["A stairs option's lines never count toward a material deposit or its warnings, whatever section they are in, alone or with other options. Prices and HST are unchanged."],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Rounded payments, and dollars you can type",
    details: [
      "On every payment schedule, the payments between the deposit and the final are rounded to the nearest $50, and the final makes up the difference. Quotes already sent keep the figures they were sent with.",
      "In a payment schedule, the dollar figure of a payment can be typed as well as its percent: it fixes that payment and the rest adjust. Clear it or type 0 to put it back as it was.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Payment schedules per option, a combined schedule, and a final 20%",
    details: [
      "Each option now keeps its own payment schedule, headed \"Payment schedule for option: <name>\" in the editor's terms. Changing one no longer changes the others.",
      "Under the terms, past a \"Not for this option\" divider, Combined options lets you tick options as if the customer is accepting them together and pick the schedule for that combination. It is saved on the version and used whenever a customer accepts two or more options, worked out on the ones they choose.",
      "The material deposit plan now holds the final payment at 20%: the material first (in full), the rest of a 35% deposit if it falls short, then a second payment up to 80% rounded to the nearest $50, and the final makes up the rest.",
      "On the customer's page the payment schedule shows once, at the bottom, and follows the options they pick, instead of under each option.",
    ],
  },
  {
    date: "2026-11-26",
    kind: "new",
    title: "Appointments on All quotes",
    details: [
      "A new Appointment row of filters on All quotes: With appt, In-home, In-store or Both, read from the two GHL booking calendars over the last year and the months ahead. Cancelled and no-show visits don't count.",
      "Each quote with a visit shows it under the customer's name, for example \"In-home · Nov 12\". One still ahead reads \"booked\".",
    ],
  },
  {
    date: "2026-11-26",
    kind: "changed",
    title: "Copy options from another version of the same quote",
    details: ["In the editor, + From old quotes now lists the quote you're in first, with its other versions, so an earlier version's options can be copied back. The list opens without a search."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Notion projects get their links from the quote",
    details: ["For upcoming jobs, an empty CompanyCam Link on the Notion project is filled from the job's quote, and a Quote Link that points to an old folder is replaced with the quote's page in this app. It happens on each Project Week update (nightly or a Send)."],
  },
  {
    date: "2026-11-25",
    kind: "fixed",
    title: "Project Week: no row left on Sending",
    details: ["After a Send all, any Titan Team row still on Sending..... that got no text is set to Nothing to Send. Send all and the Friday send also only rebuild the pages of the people they text, so they finish faster."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week email: the project manager on CC",
    details: ["Project Week emails still come from info@, with the project manager of the installer's jobs on CC and as Reply-To, so a reply goes straight to them. A PM is found by Notion User on their Titan Team row, which needs an Email."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week test mode can test email too",
    details: ["With a test email address set, an installer's Project Week email goes to that address through the real email route while testing, instead of coming to the test phone as a text."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Send all only texts installers with changes",
    details: ["Send Project Week (all) now texts only installers with something new since their last text, or who have never had one, like the Friday send. Send my week still texts that one person whatever changed."],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week sends itself: Friday 3 pm and a 3-day heads-up",
    details: [
      "Every Friday at 3 pm, installers with upcoming jobs and something new since their last text get their Project Week text. Nobody gets one just to say nothing changed.",
      "During the day (8 am to 7 pm), if a job in the next 3 days is added, removed, moved or changes address, that installer gets a heads-up, at most once a day. Scope, payout and photo changes wait for Friday.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week page: What changed box",
    details: ["When something changed since an installer's last update, their Project Week page shows a yellow box at the top naming it, for example \"Sam, Testville: moved from Mon Nov 30 to Wed Dec 2\"."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week text: what changed, no payout total",
    details: [
      "The Project Week text no longer shows a dollar total. It now says what changed since the installer's last text, for example \"What's new: Extra job, Some dates changed\", or \"No changes since your last update\".",
      "The comparison is with the last live text, kept on their Titan Team row.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: payout card pictures fold away",
    details: ["On an installer's Project Week page, the payout card pictures now sit inside the Your payout line: tap it to open them."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: every upcoming job",
    details: ["An installer's Project Week page and text now cover every job they're on from today onward, grouped by week (jobs already under way first), not only next Monday to Sunday."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: job photos found from the quote",
    details: ["When a project in Notion has no CompanyCam Link, Project Week now uses the CompanyCam link on that job's quote in the app, so the photos link still shows."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week Status is a Notion status",
    details: ["Project Week Status on Titan Team is now a status: Sending..... while a send runs, then Sent Successfully, Needs Manual, or Nothing to Send when there was nothing to text."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Dispatch Log in two columns on the Titan Team page",
    details: ["Each installer's Titan Team page now has a Dispatch Log with Project Week on the left and the weekly QA Dispatch on the right. Project Week sends are written in the left column. The Dispatch Log table column is gone."],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Dispatch Log column on Titan Team",
    details: ["Each Project Week send is also written to the Dispatch Log column on the installer's Titan Team row, newest first, next to the weekly QA dispatch's lines."],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week: last sent date on Titan Team",
    details: ["Project Week Sent on each installer's Titan Team row shows when their week last went out. It only moves when every message went; a failed send leaves the last good date."],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week: send status on Titan Team",
    details: [
      "After a Send, each installer's Titan Team row shows Project Week Status: Sent Successfully, or Needs Manual if something didn't go.",
      "A dated line for every message is added at the bottom of their Titan Team page, with the reason when it failed. Flip the status to Done Manually once you've handled it.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week: the app's own job photos page",
    details: [
      "Each job on an installer's Project Week page now links to a photos page the app hosts: every CompanyCam photo on the job, newest day first, with its description and time. Installers open it without a login.",
      "A CCAM Share Link pasted on the project still wins.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: no dollar amounts for finished jobs",
    details: ["Ready to be paid now says the job is done and payment is on the way, with no amount, on the page and in the text."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: no dollar amounts for finished jobs",
    details: ["Ready to be paid now says the job is done and payment is on the way, with no amount, on the page and in the text."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: one line per item",
    details: ["Each Install, Remove and Prep item is on its own line on the installer's page. Stairs stays on one line."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: tidier stair and area numbers",
    details: ["Areas read 650sf, handrails and nosings show in feet, and risers are no longer counted on the Stairs line."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: Prep shows under Work",
    details: ["The Work line on an installer's Project Week page now lists Prep (for example floor levelling) after Remove."],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week: the work in a standard layout",
    details: [
      "Each job's Work line now reads Flooring Only, Stairs Only or Flooring & Stairs, with Install, Remove and Stairs underneath (square feet and material, and for stairs the type of work with total steps, spindles, posts, handrails and nosings).",
    ],
  },
  {
    date: "2026-11-25",
    kind: "new",
    title: "Project Week pages say what the work is",
    details: [
      "Each job on an installer's Project Week page now has a Work line. Once their payout card is marked final it lists their own lines from the card; until then it shows the accepted quote's scope (sections and items with quantities, never prices).",
    ],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week pages back to the simple layout",
    details: [
      "Each installer's Project Week page is back to the first, simple layout: one section per job with the customer, address, phone, scope photos and payout, then the week's total and Ready to be paid, with a line between each job and before Ready to be paid. Each Ready to be paid line now names the customer, the address and whether it was Flooring, Stairs or Both. The grid, cards and calendar are gone.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week pages: a real calendar of the installer's own jobs",
    details: [
      "The week grid and job cards are replaced by a small Notion calendar on each installer's page, holding only their own jobs. Tapping a job shows the address, phone, scope photos and their payout, with the card picture. The week's total and Ready to be paid sit under it.",
    ],
  },
  {
    date: "2026-11-25",
    kind: "changed",
    title: "Project Week pages: a week grid and a card per job",
    details: [
      "Each installer's Project Week page now opens with a Monday to Sunday grid of their jobs, then one card per job (blue when the payout is confirmed, yellow while it's pending), the week's total, and a small table of what's ready to be paid.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "fixed",
    title: "Project Week buttons no longer time out",
    details: [
      "The Send Project Week buttons in Notion answer straight away, then build the pages and send the texts in the background, which can take up to a minute.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "changed",
    title: "Project Week pages sit under Contractor Boards",
    details: [
      "Each installer's Project Week page is now made under Contractor Boards in Notion, next to their work-order board. The first time a page is made, open it, then Share and Publish. Until it's published, Send skips that person and says so.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "new",
    title: "Project Week can go by email",
    details: [
      "Tick Email in someone's Project Week Channels in Notion Titan Team and their Project Week link is emailed to their Titan Team Email from info@, with the subject Your project week and the dates.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "new",
    title: "Photos tab: Embed feed link, for testing Project Week scope links",
    details: [
      "The Photos tab's header has an Embed feed link when CompanyCam gives one. Open it in a private window: if the job's photos show without signing in, and no payout photos are among them, tell Albert, and Project Week can send it as the scope link when nobody has pasted a CCAM Share Link.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "changed",
    title: "Project Week texts have their own channels",
    details: [
      "Project Week texts go on the channels ticked in the new Project Week Channels column in Notion Titan Team, separate from the QA dispatch's Dispatch Channels. Leave it empty and that person gets no Project Week text.",
    ],
  },
  {
    date: "2026-11-24",
    kind: "changed",
    title: "Payout cards: Mark final sends them to Project Costs, not CompanyCam",
    details: [
      "On the Payouts tab, Push to CompanyCam is now Mark final. It puts the card, with its picture, on that contractor's own line in Notion Project Costs, ticked Calculated. Mark it final again after a change: the line's amount updates and the change is added to its history.",
      "Cards no longer go to CompanyCam, so a CompanyCam share link never shows anyone's pay. The contractor must have their Rate Card Name in Notion Titan Team, and the quote needs its Notion project.",
      "Each installer also gets their own Project Week page with next week's jobs, scope links and their payouts. It updates itself, and staff text it to them with the Send buttons in Notion.",
    ],
  },
  {
    date: "2026-11-23",
    kind: "changed",
    title: "Company files: warranty, insurance and terms, always the latest",
    details: [
      "Company files has a Warranty, insurance & terms heading with the Project Expectations, the Installation Labor Warranty, the commercial and auto insurance policies and the WSIB certificate. Each shows the day it was last saved.",
      "They come straight from the office OneDrive, so when a file there is updated or renewed, the new one shows here within the hour. Nothing to upload.",
    ],
  },
  {
    date: "2026-11-23",
    kind: "new",
    title: "Company files: the commercial insurance policy",
    details: ["Warranty & insurance in Company files now has our Co-operators commercial insurance policy for the 2026–27 term, to send a builder or condo board who asks for proof of insurance."],
  },
  {
    date: "2026-11-23",
    kind: "new",
    title: "Won customers go into Lightspeed and Hike",
    details: [
      "When a customer accepts a quote, or a quote is started for someone already won, they are added as a customer in Lightspeed and in Hike. If either already has them (same email or phone), the app links to that customer and changes nothing.",
      "What happened is noted on the quote. Each system has its own switch in Settings, under POS customers.",
    ],
  },
  {
    date: "2026-11-23",
    kind: "new",
    title: "Company files: the Installation Labor Warranty",
    details: ["Company files has a new Warranty & insurance heading with the Installation Labor Warranty (v1.1) to download and send a customer or builder. v1.1 adds that extra underpad under vinyl voids the warranty for that area."],
  },
  {
    date: "2026-11-23",
    kind: "changed",
    title: "Company files is easier to scan",
    details: ["Each group in Company files (Site sheets, Staff guides) now has a bolder heading and a clear line between groups, and each file's version sits on the same row as its name again."],
  },
  {
    date: "2026-11-23",
    kind: "changed",
    title: "Follow up is a morning brief",
    details: [
      "Follow up now opens with your day in one sentence (\"Joey, 6 people today: 2 texts, 1 call…\") and one line per person: the score, who they're with, the job size, the next step and one button that does it. Open a person with the arrow for the brief, the draft, the facts and every other button. The conversation opens when you open someone.",
      "Three groups: Reach today, If you have time, and Later (folded). Anyone we owe an answer or a measured quote sits at the top. What you've done today stays on the list, ticked, until tomorrow.",
      "You can pick a different next step (the brief is rewritten for it) and add a note for the brief on a customer, like \"wife decides, call evenings\". When you do something other than the suggestion, one optional tap says why. The staff guide v3 is under Company files.",
    ],
  },
  {
    date: "2026-11-23",
    kind: "changed",
    title: "A change says it is taken as accepted",
    details: [
      "When you send a change to an accepted quote, the email, the text and the customer's page now say: \"These are the changes we talked through together, so we'll go ahead with them. If anything doesn't look right, let your project manager know right away and we'll sort it out.\"",
    ],
  },
  {
    date: "2026-11-23",
    kind: "changed",
    title: "A measured quote's text no longer gives the price",
    details: [
      "The text says the quote is ready, how many options there are and the good-until date, then \"See your price and the full details here:\" with the link, so the customer opens it and you see the open. The line an inbox shows under the email's subject leaves the price out too.",
      "A preliminary still gives its price range, and the email's price cards are unchanged.",
    ],
  },
  {
    date: "2026-11-22",
    kind: "changed",
    title: "A material deposit says what it is for",
    details: [
      "When the deposit is for the material, the customer now reads that it is for purchasing their flooring material before delivery: on the quote's payment schedule, the PDF, the emails, the acceptance text and the accepted page.",
      "A Materials stage whose words you typed yourself, or that says purchasing the material is required first, keeps its own words.",
    ],
  },
  {
    date: "2026-11-22",
    kind: "changed",
    title: "The acceptance text carries the payment schedule",
    details: [
      "When a quote is accepted, the customer's text now gives the deposit and how to pay it, then every payment in the schedule with its amount and when it is due, then the link to their accepted quote, all in one text.",
      "The acceptance email and text now both go whenever the customer has an email address and a phone number, not only the way the quote was first sent. The text still goes from the sender's own GHL number.",
    ],
  },
  {
    date: "2026-11-22",
    kind: "fixed",
    title: "Payout cards pay the Rate Card's Labor Cost",
    details: [
      "Every line from the Rate Card now starts on a payout card at that row's Labor Cost, whatever cost was typed on the quote. Glue and other materials never change it.",
      "Before, a glue line took the glue's current cost off the line's cost, so a line saved before the glue's cost went up paid too little. Press Build cards again to pick up the right rate. A row with a blank Labor Cost shows no rate until you type one.",
    ],
  },
  {
    date: "2026-11-20",
    kind: "changed",
    title: "Quotes open on the first offered option",
    details: [
      "The quote page, the edit screen and Analysis's accepted-price box now open on the first option that is offered, in tab order (flooring, then stairs), instead of the first tab. A Not offered option is skipped.",
      "If every option is Not offered, they open on the first tab as before.",
    ],
  },
  {
    date: "2026-11-20",
    kind: "changed",
    title: "History box scrolls away, and pops out",
    details: [
      "On the quote page and the edit screen the History box now sits at the top of the page, under the name, and scrolls away with the page instead of staying pinned at the top.",
      "Pop out, on the box, opens the whole history in a window: every version, everything that changed, the staff notes. Close or Esc goes back.",
    ],
  },
  {
    date: "2026-11-20",
    kind: "new",
    title: "Each version's history on All quotes, and a note for staff on every send",
    details: [
      "Open a quote on All quotes: under each version that went out is who sent it, when and how (email, text, or marked sent). The draft says who last saved it.",
      "The same history is in a small scrolling box at the top of the quote page and the edit screen, beside the customer's name, with the version you are on highlighted.",
      "Each option is one line with its install square feet and its price before HST, with an arrow where either moved since the send before, e.g. \"Oak: 800 → 860 sqft · $9,150 → $8,900\". New and removed options say so. Details opens the rest: lines changed, range or exact, lump sum or breakdown, discount and good-until date.",
      "The Send card has an optional Note for staff (one line). It shows under that version on All quotes and goes in GHL's internal comment and contact note after the quote goes out. The customer never sees it: it is not in the email, the text, their page or the PDF.",
      "Mark as sent and Send again take a note too; it shows under the version.",
    ],
  },
  {
    date: "2026-11-20",
    kind: "fixed",
    title: "Waste on materials added in the editor",
    details: [
      "A material added from the rate card in the edit screen (Engineered, Vinyl, Laminate and the rest) now starts with the same waste as the quick form: 10%, or 15% for herringbone and tile.",
      "A rate card row with its own Default Waste still uses that. You can change the % waste on the line as before.",
    ],
  },
  {
    date: "2026-11-19",
    kind: "fixed",
    title: "Material lines keep their names",
    details: [
      "A material picked from the rate card no longer turns into \"Material ||\" a few seconds after you add it. The rate was always right; only the name was lost when the editor saved.",
      "Lines already saved with that name now show the rate card's name again.",
    ],
  },
  {
    date: "2026-11-18",
    kind: "new",
    title: "The job folder goes on the GHL opportunity",
    details: [
      "When a job's OneDrive folder is made, by a booking or by Create CompanyCam + folder, its link now goes on the opportunity's Job Folder field in GHL, next to the CompanyCam URL.",
      "Linking a quote to an opportunity, or making one from the quote, also puts the quote's folder link there when the opportunity has none.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "changed",
    title: "Settings in your account menu",
    details: ["Admins open Settings from the menu under their initials, top right, on any page. The link on Follow up stays too."],
  },
  {
    date: "2026-11-17",
    kind: "new",
    title: "Mark a quote as sent, without sending it",
    details: [
      "On the Send card, Mark as sent, send nothing locks the version and counts it as sent, with its link ready to copy. No email, no text and no follow-up sequence go to the customer. For a price they already have another way.",
      "Only the people on Settings, Who can mark a quote sent without sending, see the button. Albert to start with.",
      "Who nobody else can send as is now a Settings list too (Nobody else can send as, Albert to start with). Everyone else can still send as each other.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "new",
    title: "GHL's value follows every send",
    details: [
      "Sending a quote, or marking it sent, sets the GHL opportunity's value to what went out, with HST: one flooring option and one stairs option when there are both, each the recommended one, else the cheapest.",
      "Once a quote is accepted its value is the contract's, as before, and only a change moves it.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "changed",
    title: "Payouts: pay anyone you type",
    details: [
      "On the Payouts tab, + New contractor asks for a name and starts a card for them, whether or not they're on the Rate Card.",
      "A line's Move… and each staircase's Stairs contractor pick both end with + New contractor…, so you can send work to a name you type and its card is made for you.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "changed",
    title: "Payouts: pay anyone you type",
    details: [
      "On the Payouts tab, + New contractor asks for a name and starts a card for them, whether or not they're on the Rate Card.",
      "A line's Move… and each staircase's Stairs contractor pick both end with + New contractor…, so you can send work to a name you type and its card is made for you.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "changed",
    title: "Payouts: one contractor per staircase, flooring and stairs apart",
    details: [
      "On the Payouts tab, each stairs option has a Stairs contractor pick. Choose the contractor once and every line of that staircase moves onto their card.",
      "A card with both flooring and stairs work shows Flooring and Stairs as their own sections, each with its subtotal, and one total for both, on screen and on the picture pushed to CompanyCam.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "new",
    title: "Round a flooring product up to whole boxes",
    details: [
      "On a catalogue product's line in the editor, under the sqft + waste math, you now see how many boxes that orders (for example 5.5 boxes of 20 sf).",
      "When it isn't a whole number, press Round up to 6 boxes: the sqft is set so that, with the same waste %, it orders exactly that many full boxes. Products with no box size in the catalogue don't show it.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "changed",
    title: "Box size beside each catalogue product",
    details: [
      "When you pick a flooring product, in the editor's Materials search or the quick form's Choose a specific product, each one now shows its square feet per box (sf/box) when the catalogue has it.",
    ],
  },
  {
    date: "2026-11-17",
    kind: "new",
    title: "Find a flooring product by SKU in the editor",
    details: [
      "In the editor, + Add in Materials now searches the flooring catalogue too: type a SKU, or part of a product's name, collection or brand, and pick it.",
      "The product goes in at its catalogue price per sqft, starting at 1 sqft with 10% waste (15% for herringbone or tile), named with its SKU.",
    ],
  },
  {
    date: "2026-11-16",
    kind: "new",
    title: "Create CompanyCam + folder from a quote",
    details: [
      "A quote that has no CompanyCam project or job folder yet, such as a duplicate or a repeat job that was never booked, now has Create CompanyCam + folder at the top of its page. It runs the same steps a booking does: the CompanyCam project, the OneDrive job folder and its sheets, and the links on the quote and in GHL.",
      "The site address is not confirmed by it, and nothing else on the quote or the opportunity changes. The links show on the quote in about a minute.",
    ],
  },
  {
    date: "2026-11-16",
    kind: "changed",
    title: "Old quotes copy over exactly, discounts included",
    details: [
      "+ From old quotes and Duplicate quote now copy each option exactly as it was: the same prices, every discount item and accepted price, Recommended and Not offered. Nothing is re-priced from today's Rate Card.",
      "After a copy, a note says how many card lines are priced differently on today's card, so you can update them if you want to.",
    ],
  },
  {
    date: "2026-11-16",
    kind: "new",
    title: "Copy options from old quotes, and Duplicate quote",
    details: [
      "In the editor, + From old quotes (beside + Add option and + From quick form) finds any past quote by customer, quote number, city or description. Pick a version, tick the options you want, and they are added to this quote as new options, saved like any other edit.",
      "On New quote, Start from a past quote picks one before you create it: the editor then opens with that quote's options ready to copy.",
      "On a quote's page, Duplicate quote (beside Edit quote) starts a new quote with every option of that version: pick any customer and opportunity, answer the timing, and the editor opens with the options already copied.",
      "Card lines take today's Rate Card; prices typed on the old quote stay as typed. Discounts, Recommended and Not offered are left behind, and the old quote is never changed.",
    ],
  },
  {
    date: "2026-11-13",
    kind: "fixed",
    title: "A rate per unit is not a price given on a call",
    details: ["The price check no longer reads a rate like \"$160 per door\" or \"$4 a foot\" as a price for the job. One it had already marked is taken back on the next check, with a History line saying which option to remove."],
  },
  {
    date: "2026-11-13",
    kind: "fixed",
    title: "The price check skips the app's own quote texts",
    details: [
      "The twice-a-day check no longer reads the app's own quote messages (or anything sent with a quote) as a price given by text.",
      "It now reads the quotes on Follow up and the visits owed a quote first, so an older quote isn't skipped.",
      "A visit the customer called off by text (\"we'll have to reschedule\") no longer counts as a visit that went ahead. On Visited, no quote yet it reads \"Called off by text: waiting on them to rebook\".",
    ],
  },
  {
    date: "2026-11-13",
    kind: "new",
    title: "Prices given by text or on a call",
    details: [
      "Twice a day (about 8am and 2pm) the app re-reads each open quote's conversation, internal comments, call summaries and visits included, and rewrites its Follow up brief, so an \"I'll let you know\" or a booked visit is counted before the quote is sorted.",
      "When someone gives a firm price by text or on a call, the quote is marked Sent by text or Given on a call, with a note of what was said. If an option already has that price it is used; if not, a custom option with one Install line at that price is added to the draft. A ballpark is only noted.",
      "Nothing is sent to the customer. The quote's Send card then reads Send formal copy, for when you want them to have it in writing.",
    ],
  },
  {
    date: "2026-11-13",
    kind: "fixed",
    title: "Send card sees a new quote's options",
    details: ["On a quote you just made, the Send card in the editor said there were no options until you refreshed the page. It now picks up the options as soon as they are there."],
  },
  {
    date: "2026-11-10",
    kind: "new",
    title: "Performance: graphs",
    details: ["Performance now opens with graphs: median reply time and quotes sent versus accepted, week by week, and per person bars for reply time, follow-ups on time, time to act on Needs you, win rate and value won, plus why we lost. Hover a bar for its number; the tables below stay for the exact figures."],
  },
  {
    date: "2026-11-10",
    kind: "new",
    title: "Settings page (admins only)",
    details: ["A Settings page, linked from Follow up for admins: automatic follow-ups on or off and their limits, the Needs you and Watch thresholds and daily limit, WhatsApp alerts on or off and their number, how many briefs refresh each hour, and who counts as an admin. Changes apply within a minute and are logged."],
  },
  {
    date: "2026-11-10",
    kind: "new",
    title: "Follow-up performance (Albert only)",
    details: ["A Performance page, linked from Follow up for Albert only: per person over the last 30 days, reply speed, on-time follow-ups, how fast Needs you quotes were acted on and time spent in each tier, and outcomes with lost reasons. From today the app also keeps a log of each quote's tier and due days."],
  },
  {
    date: "2026-11-10",
    kind: "changed",
    title: "Follow up: clearer columns",
    details: ["The score has its own column, and thin lines now separate Customer, Score, Why it's due and Age. On a phone each part sits in its own small labelled box."],
  },
  {
    date: "2026-11-10",
    kind: "changed",
    title: "Follow up staff guide v2",
    details: ["Company files, Staff guides now has v2 of the Follow up staff guide: the score and its bar, Needs you, Watch and On auto, the flags, sending measured follow-ups from the app with the preview, and the Snoozed tab."],
  },
  {
    date: "2026-11-09",
    kind: "changed",
    title: "Follow up: briefs stay fresh on their own",
    details: ["A brief is now rewritten every day, even when nothing new happened, so the age, open slots and next step stay current. Every hour during the day the app also rewrites stale briefs for quotes that are due or coming up, so they're ready when you open the page."],
  },
  {
    date: "2026-11-09",
    kind: "changed",
    title: "Follow up: Snoozed has its own tab",
    details: ["Snoozed quotes moved out of the main list into a Snoozed tab at the top of Follow up, with its count. They still come back on their own when the snooze ends or the customer writes."],
  },
  {
    date: "2026-11-09",
    kind: "changed",
    title: "Follow up: confirm before a follow-up goes out",
    details: ["Send text and Send email now open a preview first: who it goes to, that it comes from your own number or address, and the exact message. Nothing is sent until you press Send now."],
  },
  {
    date: "2026-11-09",
    kind: "changed",
    title: "Follow up: the score as a bar",
    details: ["Each quote's score now shows as a bar under the number, with marks where Watch (8) and Needs you (20) start, so you can see how close it is to moving up."],
  },
  {
    date: "2026-11-09",
    kind: "new",
    title: "Follow up: send measured follow-ups from the app",
    details: [
      "On a measured quote, the brief's draft is now a box you can edit, with Send text or Send email. It goes from you into the customer's GHL conversation, on the channel they last used, and counts as a follow-up.",
      "A draft can't go out with a price that isn't on the quote.",
      "A measured quote the customer opened without replying comes up the next day, and one they keep reopening without replying goes to Needs you.",
      "Each measured quote has an Auto follow-ups box. The app sends nothing on its own yet: the line at the top counts what's been sent and says when it's ready for Albert to turn automatic sending on.",
    ],
  },
  {
    date: "2026-11-09",
    kind: "changed",
    title: "Follow up: quotes that didn't arrive or weren't opened",
    details: [
      "A quote whose email or text GHL marks as not delivered goes straight to Needs you, so you can check the email or number and resend.",
      "A measured quote nobody has opened 4 days after sending goes to Needs you, and the brief suggests a call with a backup text that states the total. An unopened preliminary stays with GHL's texts.",
      "When the brief offers an open measure slot, it no longer says we're in the area. It names the customer's place only if they mentioned it in the conversation.",
    ],
  },
  {
    date: "2026-11-09",
    kind: "new",
    title: "Follow up: a score, and preliminaries on auto",
    details: [
      "Every quote on Follow up has a score from 0 to 100, roughly its chance of closing, with the reasons beside it: how much back-and-forth, visits, value, and how long it has been quiet.",
      "Due now is split into Needs you, Watch and Next up. Needs you is a score of 20 or more, or a customer who asked about price or dates, pushed back, went quiet after a long chat, or a big job. Up to 8 a day each; the rest wait under Next up.",
      "Preliminaries with little conversation stay with GHL's automated texts, folded under On auto, and move up on their own as soon as the customer engages. Measured quotes always stay on your list.",
      "The red count in the top bar now counts only Needs you. The brief can offer a real open measure slot from the calendar, and invites a customer measured at home to the showroom.",
    ],
  },
  {
    date: "2026-11-09",
    kind: "new",
    title: "Payment schedule: 100% paid in full",
    details: ["The payment schedule in the editor has a new choice, 100% (paid in full): one payment of the whole total on acceptance, by e-transfer. You can still change its words and how it is paid."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "No going back to preliminary after two measured quotes",
    details: ["Once two measured quotes have gone out on a quote, the editor only offers Measured, both for a draft and for the next draft."],
  },
  {
    date: "2026-11-07",
    kind: "fixed",
    title: "Moulding shows up in the editor's search again",
    details: ["+ Add to Moulding lists baseboards, shoe mould, casing, transitions and nosings again, and Premium marks them up like other labour."],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Company files: the Follow up staff guide",
    details: ["Company files in the top bar now has a Staff guides heading with the Follow up staff guide, a four-page PDF on how to work the Follow up page."],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Follow up: Visited, no quote yet",
    details: [
      "A section at the top of Follow up lists every customer whose in-home or store visit in the last two weeks went ahead with no measured quote sent since. Each one counts in the red number.",
      "It shows who did the visit, and Write the measured quote opens the quote (or Start a quote when there isn't one yet).",
    ],
  },
  {
    date: "2026-11-07",
    kind: "fixed",
    title: "Lost always records one of GHL's reasons, and writes Lost Details",
    details: [
      "Lost needs one of GHL's lost reasons and won't go through without one. Before, a quote could be marked lost with no reason, and GHL filled in its own.",
      "The reason and your note go into the opportunity's Lost Details field in GHL.",
      "When the brief says to close a quote out, the Lost dropdown starts on the reason the conversation points to. Check it before you confirm.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Follow up: a brief on every quote, the conversation beside it, and a red count in the top bar",
    details: [
      "Each quote gets a short brief: where it stands, what the customer asked and whether we answered, the next step and a message to copy into GHL. It's rewritten when something new happens, and Rewrite asks for a fresh one.",
      "When the customer named a time (\"next week\"), that becomes the next follow-up date.",
      "Click a row to see the customer's conversation on the right and open its full brief; other rows show the brief as one line. It starts on the first quote.",
      "Filter by Last sent by (Pourya, Joey, Albert or Everyone), and each row says who the customer is talking to.",
      "Follow up in the top bar shows a red count of quotes due now.",
      "Each quote shows where the lead is: No visit yet, Visit booked, Visited, or a no-show. A preliminary whose visit has happened is due the next day, because the measured quote is owed.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "fixed",
    title: "Follow up no longer counts the quote's own send as a follow-up",
    details: ["The email and text a quote goes out with were counted as the first follow-up, so new quotes looked a step further along than they were."],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Follow up: every sent quote waiting on a customer, due first",
    details: [
      "Follow up in the top bar lists each sent quote with what's due and why: the 1st, 2nd and 3rd follow-up (3, 10 and 21 days after sending), a reply nobody has answered, a passed good-until date, and at day 45 a nudge to close it out or postpone it.",
      "Texts, emails and calls in GHL count as follow-ups on their own. I followed up covers a call or visit GHL doesn't show.",
      "Snooze 3, 7 or 14 days. Postpone… moves the opportunity to Postponed with a Postponed Until date and brings it back a month before. Lost… marks the opportunity lost with one of GHL's own reasons. Both stop the automated follow-up texts.",
      "Mine shows the quotes you sent; Everyone shows the rest.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Switch a draft between Preliminary and Measured",
    details: ["Under the customer's name in the editor, an unsent draft shows Goes out as Preliminary | Measured. Switching to Measured adds each flooring option's Delivery line, which you can remove."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "No Rate column on a lump-sum PDF",
    details: ["A lump-sum PDF, every preliminary included, writes each rate beside its quantity (550 sqft × $2.99), the same as the customer's link. A breakdown keeps its Unit price and Amount columns, unless nothing on it has a price (a stairs-only breakdown), which now has neither."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "Unticked lines are left off what the customer sees",
    details: ["A line with Include unticked no longer goes to the customer as an Optional add-on: it is left off the link, the PDF, the email and Customer view. Quotes already sent keep what they went out with."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "Flooring rates: a lump sum shows material rates only",
    details: [
      "On a preliminary or a measured lump sum, the customer sees each material's quantity and rate, and only the quantity for everything else, with no line prices.",
      "A measured breakdown shows every flooring line's quantity, rate and amount.",
      "The link, the PDF and Customer view all follow it. Stairs are unchanged.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "fixed",
    title: "Material rates show in Customer view on a lump sum",
    details: ["The quote page's Customer view now shows each flooring material's rate beside its quantity on a lump sum and on a preliminary, as the customer's link and PDF already did."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "+ From Quick Form, and Preliminary or Measured on every new quote",
    details: [
      "The front page's + Preliminary quote button is now + From Quick Form.",
      "Both new-quote screens ask This quote goes out as: Preliminary or Measured, starting on Preliminary. A measured one from the quick form gets Delivery on its flooring options.",
      "After a quote is sent, The next draft is still starts on Measured and can be Preliminary, so several preliminaries can go out.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "Preliminary stairs: one standard line per staircase, and the customer gets the wording only",
    details: [
      "The quick form adds each staircase as one Stair Item in the new Stair Profile category, at the old preset price, never broken into steps and risers. Stair Profile is the first heading under Stairs.",
      "On a preliminary, a stairs option goes to the customer as its wording and price range only, with no lines.",
      "The wording names each staircase profile on the option with its words, and is rewritten when the staircases change. Edit it in the Customer wording box; the Send card shows it word for word before it goes.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "No section totals for the customer",
    details: ["A breakdown sent to a customer no longer shows a subtotal on each section (Install, Materials and so on): each line keeps its amount and the price block has the total. On the link, the PDF and Customer view. Staff screens keep the section totals."],
  },
  {
    date: "2026-11-07",
    kind: "fixed",
    title: "Easier-to-read text on staff screens",
    details: ["Staff screens are back on the computer's own font (Segoe UI on the store's Windows PCs), with bolder names and headings and no text smaller than 13. The customer's quote keeps its brand fonts."],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Company files: download the site sheets",
    details: ["Company files, beside What's new in the top bar, downloads the latest Flooring Site Sheet and Stair Site Sheet, each on its own, with its version shown. A new version appears there by itself."],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "The app wears Titan's colours",
    details: [
      "The mascot and the Titan Quotes name sit in the top bar; the app's blue stays.",
      "Colour is kept for problems: Needs linking, Expires and Not opened chips stay tinted, the rest are quiet text with a dot. The Financials card keeps its rings and coloured figures.",
      "On a quote page, Accept with customer is now a plain button, so Edit quote is the one main action.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "The customer's quote looks like Titan",
    details: [
      "The link a customer opens now has the Titan Flooring logo, the website's cream and navy, the customer's name and the price in the brand's headline font, and the mascot signing off at the bottom.",
      "The price is the one large figure on the page; the solid blue bar is gone. The PDF and the email are unchanged.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "The stairs fee is the Delivery line",
    details: ["A new stairs option now starts with the same $200 Delivery line as flooring, in its Private section, so the customer never sees it. The separate Stair base fee item is switched off."],
  },
  {
    date: "2026-11-07",
    kind: "new",
    title: "Stair Site Sheet v7",
    details: [
      "Custom treads are written as how many at (full length x full depth). 2 side open treads are riser to riser only: write how many at the riser length; the 36, 42 and 48 boxes are shaded.",
      "A 2 side open bullnose has its own box, B8a, with a drawing and its four measures: riser to riser, tread depth, nose reach and ear. The quote flags any that are blank.",
      "An other-size landing is written as length x width. Landings and stringers are now at the top of page 2. The Site sheet tab shows v7; photos of a v6 sheet still read. Print the new sheet from quote/sheets/stair-site-sheet-v7.pdf.",
    ],
  },
  {
    date: "2026-11-07",
    kind: "changed",
    title: "Private says what each way of sending shows",
    details: [
      "In the editor, a flooring option's Private section has a Breakdown / Lump sum switch, starting on the way the last version went: Breakdown shows the one line the customer sees (Additional work $350); Lump sum says it is not shown, its amount inside the one price. On a preliminary, Breakdown can't be picked. Its lines are never listed and never show quantities.",
      "A stairs option's Private section says outright it is never shown to the customer: not on a breakdown, a lump sum, the PDF or the email.",
      "The Send card says the same under Pricing shown, as Flooring Private, for the choice you have picked and the options you are sending, and adds that stairs Private never shows when a stairs option is going.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Delivery and the stair base fee are added for you",
    details: [
      "Every flooring option on a measured quote starts with a $200 Delivery line, which the customer sees. Remove it if the job has none. A preliminary has no delivery; saving a preliminary as the measured next draft adds it to each flooring option.",
      "Every stairs option starts with a $200 stair base fee in its Private section, even before any stairs are added. The customer never sees it: it is inside the stairs price.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Private is back on stairs options, and every Private section says what the customer sees",
    details: [
      "A stairs option has a Private section again, for staff only: a red note says it is never shown to the customer and its amount is inside the stairs price.",
      "On a flooring option, a purple note under Private shows the one line the customer sees (Additional work, or the name you give it) and its total; the lines below it are never listed.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Send starts the way the last version went",
    details: ["The Send card now says how the last version went out (a lump sum or a breakdown; for a preliminary, a range or an exact price) and starts on the same choice. Change it if this one should go differently."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "No option is marked Recommended for you",
    details: ["Options from the quick form and the site sheets start unticked. Tick Recommended in the editor if you want one."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Material square feet are checked against the install",
    details: ["Each option's material (with its waste) should be 10 to 15% over the install's square feet. Outside that, the editor flags the option and it can't be sent; press OK, it's right if it is, and Send opens again. Change either square footage afterwards and the flag comes back. An option with no material isn't checked."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Moulding is its own section",
    details: ["Baseboards, shoe mould, casing, quarter round and transitions now sit in their own Moulding section, right under Install, on the quote, the customer's copy and the PDF. On the quick form the Baseboards group is called Moulding. In the editor, + Add to Moulding lists them and Add to Install no longer does. Lines already on a quote stay where they are."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Flooring and stairs are separate options from the quick form",
    details: ["A quick-form tab with both a floor and a staircase now makes two options, the flooring and the stairs, so the customer can take one without the other. The editor's + From quick form does the same."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Change a material's price on the preliminary",
    details: ["The material card has a Price box. Leave it blank for the usual price, or type the price for this quote; it goes on the quote line like a price typed in the editor."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Click installs, and 8mm and 9mm vinyl",
    details: ["Laminate | Vinyl | Eng Click is now two installs: Vinyl / Laminate Click (suggests 7mm Standard Vinyl) and Engineered Click (suggests Engineered Click). There are new 8mm and 9mm Standard Vinyl materials."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Material goes with each install",
    details: [
      "On the quick form (and + From quick form in the editor) each install now asks Material: Needed or Not needed. Needed opens a green material card that starts on the install's usual material; pick another material or product there.",
      "The material's square feet are always the install's plus the waste (10%, 15% for herringbone and tile), and change when the install's do. Once picked, the card folds to one line; Change opens it. Changing the install type moves the material to that install's usual one. The separate Material section is gone.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Herringbone: pick the method, then the glue",
    details: ["Herringbone is now one choice on the quick form and in the editor's Add to Install, with its methods underneath: Click, Staple + glue assist and Full gluedown. The glue methods then ask for the type of glue. Prices are unchanged."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Full gluedown lines name the wood",
    details: ["Full gluedown and Nail + full gluedown now say Solid Hardwood T&G or Engineered T&G, like the other methods, at the same prices as before."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Clearer line names for installs and glue",
    details: [
      "T&G and glue-down lines now read like \"Solid Hardwood T&G install · Nail + glue assist · Glue: Silane, Bona R850T or equivalent\", on screen and on everything the customer gets. Hover a line to see its rate card name.",
      "The words come from Customer Wording on the Rate Card and on Install Materials in Airtable, so they can be changed there. Lines already on a quote keep their old name until they are added again or their glue is changed.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Type the method and the glue; the unit works itself out",
    details: ["On a glue line in the editor, unit cost and unit price are now two boxes each, Method and Glue, and the unit under them is their sum. Leave a box blank to use the card. Picking another glue keeps a method you typed."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Glue lines show Method + Glue = Unit",
    details: ["Under a glue line's unit cost and unit price, the editor now lays the figure out as a sum: the method's labour, plus the glue (still editable), equals the unit. The total is always what the line charges."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Change a line's method in the editor",
    details: ["A T&G line now has a Method list (Nail down, Nail + glue assist, Full gluedown, Nail + full gluedown). Switching keeps the quantity, area, note and crew. The glue stays when the new method uses the same glues; otherwise you pick one. A typed price is cleared, since it was for the other method."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "The glue is never picked for you",
    details: [
      "On the quick form and in the editor, a glue-down line starts with no glue. Until you pick one it is priced at labour only and says Pick the glue.",
      "Create (and Add this option) waits until every glue is picked, and a quote can't be sent while any line still needs one.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Nail + glue assist is one line",
    details: ["Solid and Engineered T&G with Nail + glue assist now go on the quote as one line with one square footage, at the same price as before, with the glue picked on it. Quotes made before keep their two lines."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Add T&G in the editor the same way: wood, method, glue",
    details: [
      "In the editor, + Add to Install now lists Solid Hardwood T&G and Engineered T&G at the top. Pick one, then how it's installed, then the type of glue. Nothing is picked for you, and Add waits until you have chosen.",
      "The separate T&G and glue rows no longer show in that list. Tick Search the whole rate card to see them.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Glue: Provided by Client, and what each choice adds",
    details: [
      "Every type of glue now has Provided by Client as its last choice: the line is the install labour only and says the client provides the glue. It works on the quick form and in the editor's material list.",
      "On the quick form, each glue beside the one picked shows how much more or less it is per square foot.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Full gluedown + nail is now Nail + full gluedown",
    details: ["The same T&G method under a new name, on both Solid Hardwood T&G and Engineered T&G. The price is unchanged."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Quieter T&G options",
    details: ["The methods and glues under a T&G pick are now plain small text with no outline. The one picked is lightly tinted blue."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "The T&G options read as sub-categories",
    details: ["Under Solid Hardwood T&G or Engineered T&G, the methods and the type of glue are now smaller pills, stepped in under the pick they belong to, so the big buttons stay the main choice."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Hardwood T&G: pick the wood, the method, then the glue",
    details: [
      "On the quick form, Install now has one Solid Hardwood T&G and one Engineered T&G. Pick one and its methods appear under it: Nail down, Nail + glue assist, Full gluedown, Full gluedown + nail.",
      "A glue method then asks Type of glue, starting on the usual one. The glue's price goes on top of the install, so the preliminary includes it (before, a glue-down preliminary priced the labour only). The editor shows the same glue on the line.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "removed",
    title: "No Build a staircase on stairs options",
    details: ["The + Build a staircase link is gone from a stairs option in the editor. Add stairs from each heading instead (+ Add to steps, + Add to landings…)."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Quieter stairs add buttons",
    details: ["The add beside each stairs heading is plain blue text again, with no outline or fill. It stays right next to the heading."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Stairs add buttons next to each heading",
    details: ["In the editor, each stairs heading's add (+ Add to steps, + Add to landings…) now sits right beside the heading as a blue button instead of at the far right. + Build a staircase and + Add to other look the same."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Stairs options have no Private or Other section",
    details: [
      "A stairs option is just Stairs now: Other is its last heading, like Steps or Landings, with + Add a typed line. There is no Private section on a stairs option any more.",
      "Lines that were saved in Private or Other on a stairs option show under that Other heading. The customer sees each one with its quantity and no rate, like every stair line, instead of one Additional work row with an amount. The option's price is unchanged. Flooring options keep their Private section as before.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Send from the editor",
    details: ["The Send card now sits in the editor's sidebar, under Customer and terms, as well as on the quote page. Sending is off while the editor has unsaved changes and comes back once they save."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "The material first when it costs the deposit",
    details: [
      "When an option's material comes to 35% of its total or more, the automatic payment schedule now asks for the material first, worded \"Purchasing of the flooring material is required first\". With no HST on the quote, it is paid in cash.",
    ],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Waste worked out on material lines",
    details: ["A material line shows its math under the quantity, for example 820 sf + 10% = 902 sf. Type the square feet and the waste; the rest is worked out. The preliminary's Material rows show it too."],
  },
  {
    date: "2026-11-06",
    kind: "changed",
    title: "Every new line starts at 1",
    details: ["Anything picked or typed into a quote now starts at quantity 1. The preliminary, the stair builder and the site sheets still put in their own amounts."],
  },
  {
    date: "2026-11-06",
    kind: "new",
    title: "Sand steps: painted risers and stringers only",
    details: [
      "On an option with sanded steps, oak-skinned (glue and stain) stringers and any riser other than Paint Risers White are greyed out in the picker, and the other way round. A line that clashes anyway gets a red flag.",
      "Sand steps show a note saying risers are painted white only and stringers are painted white or sanded and stained.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "A wrong payment schedule stops the send",
    details: [
      "A payment schedule that goes against the HST rules no longer just warns: the quote can't be sent until it is fixed. The editor's payment schedule says what to fix, and the Send card lists it under Not ready to send.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "Texts only from the sender's own number",
    details: [
      "A text now goes out only from the GHL number of the person it is sent as, the same rule as the email and its address. If their GHL user has no number of its own, the Text tick is greyed out and says so; give that user a number in GHL (Settings, My Staff, LC Phone). Before, GHL picked a number itself, which could be someone else's.",
      "The thank-you text after a customer accepts follows the same rule.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "A payment schedule that breaks the HST rules is flagged",
    details: [
      "The editor's payment schedule and the Send card now say Check the payment schedule when the schedule picked goes against the rules: e-transfer on a quote with no HST, or a quote with HST on the material only that doesn't start with the material, or leaves the deposit under 35% with nothing paid in store. It can still be sent.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Send as on invoices and receipts",
    details: [
      "Email to customer on the invoice or receipt card has Send as too, starting on you, the same list as the Send card.",
      "The Send card now says plainly that someone with no GHL number of their own texts from whichever number GHL picks, which can be another person's.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "Payment schedule follows the HST",
    details: [
      "A quote with no HST at all is now paid in cash: the deposit at the showroom, the rest to the project manager on site. No e-transfer is mentioned anywhere the customer looks.",
      "When only the material carries HST, the material comes first by e-transfer. If it comes to less than 35%, the rest of the deposit is paid in store. Then 35% on the first day and the balance at the end.",
      "This happens by itself until you pick another schedule in the editor. Use it puts it back.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "fixed",
    title: "The accepted email and text come from whoever sent the quote",
    details: [
      "The thank-you email and text after a customer accepts now come from the address and the GHL number of the person who sent that quote, and are signed with their name. Before, they could come from another address while signed by someone else.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Everyone can choose who a quote is sent as",
    details: [
      "Send quote and Send again have Send as for everyone now. It always starts on you; pick someone else and the email, the text and the signature are all theirs. Albert is on the list only for Albert.",
      "The card also says who sent this quote last, and when.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "fixed",
    title: "Pictures attach to the quote again",
    details: [
      "Airtable refused every picture the app tried to keep on a quote, so a payout card couldn't be pushed to CompanyCam, and site sheet photos never reached the quote's Site Sheet Photos and Flooring Sheet Photos fields. They now attach, and Push to CompanyCam carries on to CompanyCam.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "fixed",
    title: "Push to CompanyCam works without saving first",
    details: [
      "On the Payouts tab, Push to CompanyCam stayed greyed out until Save cards at the bottom was pressed. It now reads Save and push when there are unsaved changes, and saves the cards before it sends the card.",
      "When the quote has no CompanyCam project linked, the card now says so under the button.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "Work tabs show only their own content",
    details: ["Rooms, Site sheet, Payouts and Photos no longer have Send quote, History and the other quote cards under them. Those are still on every option's tab and on Analysis."],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Material follows the install, with waste added",
    details: [
      "On the quick form, a Material row now follows the install square feet like Baseboards does: pick the total or one Install row from the small chips under it, and it keeps up as you change the install. Typing your own amount stops it following.",
      "Material goes on the quote with 10% waste, or 15% for herringbone and tile. The square feet stay the floor's; the waste is in the line's waste % box in the editor, where you can change it. The row's rate says how much waste it includes, and its total counts it.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "Baseboard ⅓ choices are quieter",
    details: [
      "Under a Baseboards row, the ⅓ of ___ sf choices are now small outlined chips, with the one it follows lightly tinted, so the baseboard type above stays the main choice.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Sort All quotes by any column",
    details: [
      "Click a column heading on All quotes (Customer, Quote, Current version, Last opened, Attention, Created) to sort by it; click it again to turn it round. The arrow shows which one is sorting.",
      "Quotes with nothing in that column (no number, never opened, nothing needing attention) always sit at the bottom.",
      "On a phone the headings are hidden, so there is a Sort menu under the filters. Your choice is remembered on that device.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Drafts save themselves",
    details: [
      "While you edit a draft, it saves to Airtable a few seconds after you stop. The header says Saving…, then Saved and the time. Save still saves straight away and opens the quote.",
      "A quote that has been sent doesn't autosave: its Save starts the next draft, so that stays a button. If someone else changed the draft in Airtable, autosave stops and says so rather than saving over their work.",
      "With no signal the work stays on this device (the header says Offline) and saves once the connection is back. History gets one line per sitting, not one per save.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "No sending while there are unsaved changes",
    details: [
      "If the editor holds changes on this device that haven't been saved, Send quote and Send again are greyed out, with a note saying when the changes were kept and a link back to the editor.",
      "Save the changes (or discard them) and sending comes back. Changes kept on another phone or computer aren't seen here.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "The staff link is on the contact's Notes too, with the quote and version",
    details: [
      "The comment a send posts now starts with the quote and version (\"Q-1234 v2\"), then Staff Link to Quote and Edit the Quote.",
      "The same words go on the GHL contact's Notes tab, so the link is in both places. Quotes still out with the customer got the note as well.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "The quote link is an internal comment again, two lines",
    details: [
      "Right after a quote's email or text goes, the customer's GHL conversation gets an internal comment: \"Staff Link to Quote:\" (opening it is never counted as the customer's open) and \"Edit the Quote:\" (the quote here). Nothing else, nobody tagged.",
      "It no longer goes on the contact's Notes tab.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "The quote link note goes on the contact's Notes",
    details: [
      "The note a send adds, with the customer's staff link and the quote's page here, is now a note on the GHL contact's Notes tab instead of a comment in the conversation.",
      "Quotes still out with the customer got the same note on their contact.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "Quotes sent before today got their link note",
    details: [
      "Every quote still out with the customer that was sent before today now has the same GHL note a send posts: who sent it, the customer's staff link (not counted as an open) and the quote's page here.",
      "Replaced versions got none, since their link only says a newer quote exists.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "changed",
    title: "Quote open notes no longer tag anyone",
    details: [
      "The GHL notes when a customer first opens a quote, and the summary three days after sending, now just inform: nobody is tagged, so nobody gets a GHL notification for them.",
      "They still land on the customer's conversation with the same words.",
    ],
  },
  {
    date: "2026-11-05",
    kind: "new",
    title: "A GHL note with the quote link when you send",
    details: [
      "Sending a quote now posts an internal comment on the customer's GHL conversation: which quote went, by whom and how, the customer's link and the quote's page in this app.",
      "The customer's link in that note is the staff one: opening it shows exactly what the customer sees and is never counted as their open. Nobody is tagged.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "new",
    title: "Albert can send as someone else",
    details: [
      "Signed in as Albert, the Send card and Send again have a Send as list: anyone who can sign in to the app with a Titan address. Picking someone sends from their email, their GHL number and signed with their name, and the card shows which.",
      "Nobody else sees the list, and the app refuses a send as someone else from any other sign-in. The History still says Albert pressed Send.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Texts go from your own GHL number",
    details: [
      "A quote text now goes from the number your GHL user has, found by the email you sign in with: Pourya's from Pourya's, the front desk's from the front desk's, Albert's from Albert's. Send again does the same.",
      "The Send card says which number it will use. Anyone whose GHL user has no number of its own still texts from the main GHL number, as before.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "new",
    title: "Set HST for all options at once",
    details: [
      "Beside Charge HST (13%) on this option in the editor's terms, Set HST for all options opens a check first: each option's HST now and its total with HST on and off. Choose Charge HST on all or No HST on any, or Cancel to change nothing.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "HST is set per option",
    details: [
      "Charge HST (13%) in the editor's terms now applies only to the option you are on. Each option keeps its own, so one option can charge HST and another not.",
      "The option's totals, payment schedule, the customer's link, PDF and email, and invoices or receipts all follow that option's own HST. Options you never changed keep the quote's setting, so nothing already made moves.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Stair groups stand out more",
    details: [
      "In the Stairs section of the quote page and the editor, each group heading (Steps, Landings, Railing and the rest) is now a grey band with a blue bar on the left and a little space above, so it is easier to see where each group starts.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Stair items have their own units",
    details: [
      "Each stair item now says what its quantity is counted in: steps, sets (corner pieces), ft (nosings, handrails, trims) or pcs (spindles, pickets, posts). Stringers, landings and the complex handrail show the number only.",
      "The unit follows the item everywhere: the editor, the quote page, the customer's link and PDF, the preliminary form, the site sheet build and payout cards. Stair lines on quotes made before show the new units too. Change an item's unit in Airtable, Stair Items, Unit.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Quantities always show for the customer",
    details: [
      "Every line on the customer's link, the PDF and Customer view now shows its quantity, in every section, whether the quote goes as a lump sum, a breakdown or a preliminary.",
      "Stairs still never show a price per line, but each stair line now shows how many (for example 13 piece). A change to a stair count is listed in What changed.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "An accepted price stays put",
    details: [
      "Once you set an accepted price on an option, nothing else moves it: adding or removing a discount, the Contractor / Standard / Premium slider, or changing lines. The option's discount and margin change instead, and the card says it is Held.",
      "A change that would take the price under the accepted price is not made, and the editor says so. Press Reset in the price card first to change the price.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Accepted price is per option, and discounts are dollars only",
    details: [
      "An accepted price now changes only the option you type it on. Its discount is a dollar line on that option, like a discount item, and the customer sees it as \"Discount\" with the reason you give it. It can't go above the quote, and Reset clears that option only. Other options keep their own price.",
      "A quote saved before this kept one discount for every option. The first time you set or reset an accepted price on it, each option keeps the dollars it had.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "new",
    title: "Payout cards for contractors",
    details: [
      "A Payouts tab on every quote. Tick the options the customer is getting (what they accepted is ticked for you) and press Build cards: one card per contractor, listing their labour lines at what we pay for each, with materials left out.",
      "On each card, tick or untick lines, change a quantity or rate (a changed rate shows what it was), add a line, move a line to another contractor's card, or add a card. Save cards keeps them on the quote, so every version shows the same cards.",
      "Preview shows the card as a picture you can download. Push to CompanyCam adds it to the job's photos, tagged Payout, so it can be shared with the rest. The card then says when it went and whether it has changed since.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "The Private section stands apart",
    details: ["On the quote page and in the editor, the Private section sits a little further down, greyed out under a thin violet line with a PRIVATE tag, so it is obvious those lines are never itemised for the customer."],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "The accepted price can't go above the quote",
    details: [
      "The accepted price, total discount % and margin % can only bring the price down from what the slider and the discounts make. To charge more, add a Private line or raise a rate. The card says so if you try.",
      "Discounts in the price card are in dollars only.",
      "Clearing any of the three accepted price boxes is the same as pressing Reset.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Bins start at one",
    details: ["A disposal bin or any other flat-priced item picked in the editor goes in at a quantity of 1, as it already does from the preliminary. The general bin is now $400 on the Rate Card."],
  },

  {
    date: "2026-11-04",
    kind: "changed",
    title: "Stringers start at quantity 1",
    details: ["Adding a stringer item charged per staircase (paint white, oak skin, or sand and stain) puts it in at a quantity of 1. Change it if the job has more."],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Stairs options show every category, each with its own add",
    details: [
      "In the editor, a stairs option now always shows its Stairs section with every Stair Item category (Steps, Bullnoses, Risers, Landings, Accents, Railing, Tasks and the rest) as its own heading, even when nothing is in it yet. Each heading has its own add button, so what you pick lands right under it.",
      "Build a staircase sits right under the Stairs heading, typed lines go under Other, and Private (also always shown) has its add right under its heading. The Add work row at the bottom is gone on stairs options; flooring options keep it.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "No em dashes",
    details: ["No screen, email, text, page or PDF uses an em dash any more, including words typed into Airtable before a customer sees them."],
  },
  {
    date: "2026-11-04",
    kind: "new",
    title: "A price card under each option",
    details: [
      "Discounts on the left: add as many as you need by name, in dollars or as a percent (like 5%). They stay until you remove them, and the customer sees each one by name above the price.",
      "Accepted price on the right: type the price before HST, the total discount % or the margin %, and the other two follow. While it is set, moving the slider or the discounts keeps that price. Reset, or clearing any of the three boxes, goes back to the slider and the discounts.",
      "Under it, the cost, profit and margin at that price. The (i) shows the lowest price that keeps the 20% margin minimum.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "new",
    title: "Contractor pricing",
    details: ["The service level slider has Contractor to the left of Standard and Premium: 10% off the whole option, shown as its own discount and kept up to date as the lines change."],
  },
  {
    date: "2026-11-04",
    kind: "removed",
    title: "Discount % in the terms",
    details: ["The terms no longer take a discount percent. Discounts are made in the option's price card, so there is one place to look."],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Quotes go only from the person sending",
    details: [
      "A quote, a resend, an invoice or a receipt is emailed from whoever is signed in and presses Send, and from nobody else. If GHL can't send from your sign-in, the email doesn't go and the Send card says so; the text still can.",
      "The front desk (info@) signs its emails and texts as Joey.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Materials always show their rate",
    details: ["On every quote the customer gets, lump sum and preliminary included, each material line shows its rate per unit beside the quantity. The PDF heads that column Rate."],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Baseboards follow the install, row by row",
    details: [
      "On the preliminary's Job card, the first Baseboards row is a third of all the Install square feet added up, and it keeps up as the install changes. Type your own number and it stays as typed.",
      "Under each Baseboards row, pick what it follows: ⅓ of the total, or, with two or more Install rows, ⅓ of one of them (for example ⅓ of 500 sf (Hardwood)). A second or third row starts on nothing until you pick one, so nothing is counted twice.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "Smaller words and cards on a phone",
    details: [
      "On a phone, text, cards and the quick form's choices are a size smaller, so more of the quote fits on the screen. Boxes you type in stay the same size, so the iPhone doesn't zoom in, and everything is still easy to tap.",
    ],
  },
  {
    date: "2026-11-04",
    kind: "changed",
    title: "More of the screen for the work on a phone",
    details: [
      "On a phone the estimate at the bottom of a new quote is one row now: the price on the left and the Create button on the right, without the line under it.",
      "The menu along the bottom of a phone is gone. The top bar is back instead, as on a computer: Titan Quotes takes you to the quotes, and Customer view, What's new, Report a bug and your account are at the top right. Start a quote from the Quotes page.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "fixed",
    title: "Site sheets: the photo beside the sheet, Draw again and Start over",
    details: [
      "Draw from CompanyCam image on the Flooring sheet checks CompanyCam again every time it opens, so it no longer opens empty, and says so when the job has no photos.",
      "After a sheet is drawn, each page shows the photo it was read from beside it (the flooring sheet's at the top). If the copy didn't attach to the quote, CompanyCam's own photo is shown instead of a blank space.",
      "Once a sheet is read, Draw again from CompanyCam image opens with the same photos ticked, and Start over clears what was read so you can draw or read it fresh. The photos stay on the quote.",
      "The Flooring sheet now reads left to right like the Stair sheet: the photo, the sheet as drawn, then What it builds with Build flooring options, Save check and Copy rooms, which stay in view as you scroll (on a phone they come first). When nothing could be read from the photo, it says so.",
      "Sheets drawn from CompanyCam are read from the full photo, made sharp enough to read, instead of CompanyCam's small 400-pixel copy, and the photo beside the sheet is the full one too. If only the small copy can be had, the app says so.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "Pick the pipeline and stage for a new opportunity",
    details: [
      "Choosing \"+ New opportunity\" on Link to Opportunity now shows a Pipeline and a Stage to pick from, so the opportunity goes exactly where it belongs (for example the Sales Pipeline at Meeting (Scheduled)).",
      "It starts on Lead Qualification at the quote's timing stage, as before, when the quote has a timing. Only the project pipelines are offered, and never Project Won: a quote gets there when the customer accepts it.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "Both site sheets take photos the same three ways",
    details: [
      "The Flooring sheet now has Take a photo and Choose photos, like the Stair sheet, beside Draw from CompanyCam image. Pick or take the photo, then Read the sheet.",
      "Draw from CompanyCam image is a button on both sheets now, next to the other two.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "Analysis on a phone reads as cards",
    details: [
      "On a phone the Analysis tab's tables, and the If they accept a price table, show each figure as a card with one line per option, so nothing scrolls sideways. \"Where the options differ\" marks each card differs or same.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "On a phone: a menu along the bottom, and lines as cards",
    details: [
      "On a phone the top bar is replaced by a bar along the bottom: Quotes, New (preliminary or measured), Customer view, and More for What's new, Report a bug and signing out.",
      "In the editor and on the quote page each line is now a card: the item on top, contractor, quantity, cost and price two to a row, and the line total at the bottom. No more scrolling sideways.",
      "All quotes, the Rooms, Site sheet, Photos and Analysis buttons, and every box and button across the app are bigger on a phone, and typing no longer makes the iPhone zoom in. Computers and tablets look the same as before.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "new",
    title: "See which version of the app you're on",
    details: [
      "A thin line at the very top of every page says which update is running: its PR number and title, when it was last updated, and the commit, each linking to GitHub.",
      "If it doesn't match the latest change you expect, the app hasn't picked up the update yet: reload. It is hidden in Customer view.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "new",
    title: "Site sheets straight from CompanyCam, and the flooring sheet read into rooms and options",
    details: [
      "The Site sheet tab now starts with the Flooring sheet. On a quote with a CompanyCam project, click Draw from CompanyCam image, pick the photo (photos tagged or described \"Site Sheet\" are ticked for you), and it's read. The stair sheet has the same link beside its upload buttons, so the photos never need uploading twice.",
      "What was read is drawn as the paper Flooring Site Sheet itself, box for box, with anything Claude wasn't sure of in yellow: tap a bubble or tick to change it, type in a box to fix it, then Save check. Open image (a new tab) and Open in CompanyCam at the top show the photo it came from.",
      "Copy rooms to the Rooms tab puts the sheet's rooms there (it replaces what's on the Rooms tab). Build flooring options prices the sheet the way a preliminary is priced and adds the options to the editor, where you review and save them. Different floors on different levels are one option; a room ticked for both floors (or left blank with two floors written) gives two options to compare.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "New quote on a phone has more room too",
    details: [
      "The Job step's quick form matches the editor's: bigger choices two to a row, bigger boxes to type in, and each work section's name above what's in it.",
      "Option tabs sit two to a row, and the estimate and Create stay at the bottom of the screen with the price set large.",
      "The customer and timeline steps get bigger buttons and boxes. Computers and tablets look the same as before.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "The editor on a phone has more room",
    details: [
      "On a phone the header is shorter: Save sits beside the customer's name, and Discard only shows once there are changes to discard.",
      "The Conversation button now sits under the header instead of on the edge of the screen, so it no longer covers buttons.",
      "+ From quick form opens full screen, with bigger choices two to a row and the estimate, Cancel and Add this option kept at the bottom.",
      "Customer and terms shows once, and options sit two to a row. Computers and tablets look the same as before.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "changed",
    title: "New opportunity stands apart from the existing ones",
    details: [
      "On Link to Opportunity and on New quote's customer step, \"+ New opportunity\" now sits under an \"or\" line with a dashed blue outline, so it's clear it makes a new opportunity rather than picking one of the customer's.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "new",
    title: "Make a new opportunity from Link to Opportunity",
    details: [
      "A quote that says Needs linking now has \"+ New opportunity\" under the customer's opportunities. Pick it when the quote is a different job from all of them (another unit at the same building, another address), then press Create and link.",
      "The opportunity is made the way a preliminary's is: in Lead Qualification at the stage the quote's timing gives (Hot, Warm or Cold), named like the quote, with the quote number, the site if it's confirmed and the CompanyCam link. If the quote has no timing yet, the card asks.",
    ],
  },
  {
    date: "2026-11-03",
    kind: "new",
    title: "A description for each quote",
    details: [
      "Give a quote a short description, like \"Unit 1204 · kitchen + hall\", and All quotes shows it under the customer's name. Several quotes for one customer at the same building are now easy to tell apart.",
      "Add or change it at the top of the quote page (click \"+ Add a description\", or click the description to edit it), or type it in the Description box on New quote. Search finds it too.",
      "Staff only: the customer never sees it, and it isn't in the quote link, PDF, email or text.",
    ],
  },
  {
    date: "2026-11-02",
    kind: "changed",
    title: "Preliminary stairs add their Stair Items",
    details: [
      "Picking a staircase on a preliminary now adds that staircase's Stair Item lines (steps, risers, spindles and so on, from its Stair Profiles row) priced from the card, instead of one line at a fixed price. The form shows what it adds and the total.",
      "The measured quote is the same lines with the counts corrected. Two staircases of the same type are labelled Main stairs 1 and Main stairs 2.",
      "Each Stair Profiles row now has preset counts in Airtable: boxed, open-side and curved steps (each with its own Per … step link, so each type is priced as its own piece), landings (with Per landing), handrail feet, nosing feet (with Per nosing ft), spindles and posts. Until a row's Stair Items are linked it still adds one line at its old stored price.",
    ],
  },
  {
    date: "2026-11-02",
    kind: "new",
    title: "Customers see one line per kind of stair work",
    details: [
      "Give a Stair Item a Customer Wording in Airtable (for example \"Solid red oak tread caps\" on every step piece) and the customer's quote link, PDF and email show all those pieces as one line with that wording, quantities added. Boxed, open-side and pie steps no longer show as separate things.",
      "Your screens still show every piece. Items with no Customer Wording show their own name, as before.",
    ],
  },
  {
    date: "2026-11-02",
    kind: "removed",
    title: "Preliminary stairs: Different price",
    details: ["The Different price box under each staircase is gone. Change a quantity or price in the editor instead, as on any quote."],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Editor: unit cost in its own column again",
    details: ["In the editor, Unit cost is its own column beside Unit price again, instead of sitting under the price. The margin stays under the line total."],
  },
  {
    date: "2026-11-01",
    kind: "new",
    title: "Typed lines are saved to the Rate Card for review",
    details: [
      "When a quote is sent, each typed line on it (one not picked from the Rate Card or Stair Items) is saved there for next time: switched off and marked Needs Review, with a note saying which quote it came from. Tick Active and set it to OK in Airtable to make it pickable.",
      "If a row with the same name already exists, nothing new is made. Either way, the row's Typed On column lists every quote line that used it, with the price charged, so you can check nothing was charged wrongly.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Totals at the bottom of the option",
    details: [
      "On the quote page and in the editor, the option's totals (pre-discount, discount, subtotal, HST and the total) now sit at the bottom of its lines, right-aligned like an invoice, instead of in a card beside the notes. In the editor, Accepted price sits right under them.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "One look across the app",
    details: [
      "Every screen now follows the editor's new layout: cards with plain headings, softer buttons, and one light-blue selected state for every tab.",
      "The quote page has the same header as the editor, with Edit quote at the top right, and the same options panel: Flooring and Stairs rows on the left, Rooms, Site sheet, Photos and Analysis in a column on the right. Its line table shows each work section as its own block.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Editor: a cleaner layout",
    details: [
      "Save and Discard sit at the top of the editor and stay in view as you scroll. The options are one panel, and each work section is its own block that ends with + Add to that section.",
      "Unit cost now sits under the unit price and the margin under the line total, so the table is narrower. The card figure shows inside the box and is spelled out only when you type over it.",
      "Customer and terms moved to a short card on the right; press Edit terms to open the discount, HST and payment schedule under the option.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Analysis: flooring and stairs framed apart",
    details: [
      "The flooring and stairs comparisons on the Analysis tab are each in their own framed box with a heading.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Analysis compares flooring and stairs apart",
    details: [
      "On a quote with both flooring and stairs options, the Analysis tab shows Options side by side and Where the options differ once for the flooring options and once for the stairs options, so the best margin and the differences are only ever between like options.",
    ],
  },
  {
    date: "2026-11-01",
    kind: "changed",
    title: "Editor: adding an option sits on the right",
    details: [
      "In the editor, + Add option and + From quick form are now their own column on the right, behind a light line, instead of sitting in the row with the Flooring and Stairs tabs.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Customer's quote: each group of options in its own frame",
    details: [
      "On the customer's link, Flooring options and Stairs options are each a framed section with a clear heading, with space between the two. The option buttons and the chosen option's details sit inside the same frame, so it is plain which details go with which options. A quote with one kind of option shows the same frame headed Your options.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Customer's quote: smoother switching, clearer layout",
    details: [
      "Tapping another option on the customer's link swaps the details in place with a short slide, and the page stays exactly where it was: no more landing somewhere odd.",
      "Each option now reads as three separate cards: the option itself, What's included, and Price and payment, with plainer headings in normal case instead of small capitals.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Stairs options on their own row",
    details: [
      "On a quote with both flooring and stairs options, the Stairs tabs now start a new row under the Flooring tabs on the quote page and in the editor, instead of sitting far off to the right.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Customer's quote: options side by side",
    details: [
      "On the customer's link, the options are a row of buttons at the top. Tapping one shows that option's work and price right underneath, so nobody scrolls down to find it. It starts on the recommended option. Printing still shows every option.",
      "The page is easier to read: slightly bigger text and darker grey for the small print.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "fixed",
    title: "Stair items cost labour plus material",
    details: [
      "A stair line's unit cost now adds the Stair Item's Material Cost to its Labor Cost, so the margin is right. Lines already on a quote keep the cost they were added with: rebuild the option from the Site sheet, or type the cost, to update them.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: spindles at 2 a foot on the steps",
    details: [
      "Spindles are now worked out as 2 for every foot of handrail with pickets on the steps, and still 3 a foot on flat runs. A count written on the sheet still wins when it's higher.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Stair Site Sheet v6",
    details: [
      "The printed site sheet is now v6: count boxes you can fill in parts, the pizza row as 2-pc and 3-pc counts with \"of these sets →\" for 2 side open, and a Staircases box under Stringers. The Site sheet tab shows v6. Photos of a v5 sheet still read.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: custom pieces, landings, stringers and step widths",
    details: [
      "A custom corner turn set or a solid half moon now replaces the standard piece instead of being added on top. A 2-side-open bullnose is the custom bullnose, with nothing extra.",
      "A 3 × 6 landing is its own item (two 3 × 3s). Steps get one line per width (36\", 42\", 48\"), all at the same price. Stringers are one per staircase, both sides; a new Staircases box under Stringers takes more, like 1.5.",
      "Carpet removal is no longer a line on stair options: it isn't charged.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: Build stair options is never blocked",
    details: [
      "Build stair options works as soon as a sheet is read: no Save check needed first, and edits you made on the sheet are kept.",
      "Every option the customer ticked is built, even one the checks advise against (sanding over carpet, vinyl treads on a curve). It says why on a Not advised note and is never the recommended one. With nothing ticked under G1, every option is built. The checks are there to inform; remove what you don't want in the editor.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "fixed",
    title: "Site sheet: stair options priced from Stair Items again",
    details: [
      "Build stair options had left most lines unpriced (risers, landings, nosing, handrail, stringers and more) because the Stair Items had been renamed. Every line now links to its Stair Item, and renaming an item in Airtable no longer breaks it.",
      "New wood spindles are now the one wood spindle item (material and stain included), not iron spindles plus a stain.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "fixed",
    title: "Site sheet: iPhone photos (HEIC) read",
    details: [
      "Photos of the site sheet from an iPhone (HEIC) showed as broken images and Read failed with \"The server didn't answer\". Each photo is now turned into a small JPEG as soon as it is picked, so the preview shows and the photos send. The Read button says \"Getting photos ready…\" while that happens.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: the pizza 2 side open box points at its sets",
    details: [
      "On the Pizza set row, the 2 side open box now reads \"of these sets →\": write how many of the 2-pc and 3-pc sets beside it are 2 side open. They are part of those sets, not extra.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: pizza sets say which are custom",
    details: [
      "Pizza set: write how many 2-pc and 3-pc sets, and under 2 side open how many of those sets are 2 side open. Every 2-pc set and any 2 side open set is custom, and the row now shows how many custom sets that makes.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Site sheet: tread boxes add up; pizza sets by 2-pc and 3-pc",
    details: [
      "On the Site sheet tab, the tread grid (36\", 42\", 48\", Other) and the pie, pizza and bullnose boxes take a count in parts, like 4+3+2, and show the total beside it. The boxes are a little wider. Claude adds up numbers written in parts in one box on the paper too.",
      "Pizza set: the 2 side open box is now how many of the sets are 2 side open (no tick), and Pizza only has a 2-pc box and a 3-pc box instead of one sets box. Sheets read before keep their sets.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "removed",
    title: "One Send button on a draft",
    details: [
      "The Send quote to customer button under the quote overview is gone. Send from the Send quote to customer card beside the quote, which was already there; Edit stays under the overview.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Send quote to customer; no Edit on a change already sent",
    details: [
      "The button under a draft and the Send card beside it now say Send quote to customer.",
      "A change that has been sent, or replaced by a later change, no longer shows Edit. It stays as the customer received it, so the editor could never save it. Make a change, or open the newest change, to edit.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Options stay separate on an accepted quote and its changes",
    details: [
      "When the customer has more than one option (say upstairs and the basement, or flooring and stairs), each one now keeps its own heading, description, work and price before HST on the quote page, the PDF, the invoice or receipt and the change email. Before, all their lines were run together in one list under a name like \"Upstairs + Basement\".",
      "There is still one total and one payment schedule for the whole project.",
      "Make a change now keeps each option as its own option in the editor, instead of joining them into one. Every option on a change goes to the customer, and no two options can be for the same part of the home.",
      "A change already sent before today keeps how it looked. Make a change from it and send again to show the parts separately.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Editing an accepted quote is clearly marked; open counts always show",
    details: [
      "In the editor of a change, an amber band stays at the top of the screen (\"Accepted quote · Change 2\", whose quote it is and how far the total moves), the page has an amber edge, and the button says Save change 2.",
      "On All quotes, every version shows how many times the customer opened it, one open included, and when last. A new draft no longer blanks Last opened: it shows the newest version the customer has, labelled with its version number.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "The quote email gives the price, the quote page gives the rest",
    details: [
      "The email no longer lists what each option includes (install, square footage, materials, timing). It shows the price or range and says what's included, the materials and the payment schedule are on the quote page, so the customer opens it to see them.",
      "Two options are now listed the same way as three or more: each option's name and price in one short list. One option gets a single card with its price and the price with HST.",
      "The quote page and the PDF are unchanged.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Several options: \"from as low as\" in the email and the text",
    details: [
      "When a quote goes with two or more options, the email and the text now say \"There are 3 options for you to take a look at, from as low as $2,000 + HST\", using the lowest price (the low end of the lowest range on a preliminary).",
      "Fixes a preliminary text with several options, which quoted only the first option's range as if it were the only one.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Not offered can't be sent; preliminary and old links are obvious",
    details: [
      "A Not offered option is greyed out, struck through and labelled Not offered on its tab, with a note above it. On the Send card it is shown but can't be ticked, so it can never go to the customer. Untick Not offered in the editor to send it.",
      "A preliminary's customer page and PDF now open with the same solid blue PRELIMINARY ESTIMATE tag as the email.",
      "A customer opening an older, replaced link sees a bold \"This is an older version of your quote\" box with a See the newer quote button.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "Send again: shorter messages, and right after sending",
    details: [
      "Send again… now shows on the Sent to customer card as soon as a preliminary or measured quote is sent, without reloading the page.",
      "The message is one short line and the link: \"Here's your quote again\", \"Here's your accepted quote again\" on an accepted or won quote, and \"Here's your updated quote again\" on a change after acceptance. With Include the PDF it carries the PDF's link too.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "New work after acceptance is for the record, nothing to accept",
    details: [
      "Replaces the two entries below. On a change, new work (a basement, an extra) goes on the first option or as another option after it; everything on the change becomes part of the project when you send it. The customer gets the updated quote for their records, with nothing to pick or accept.",
      "The updated quote shows what changed, the new total, the payment schedule on the whole project, what has been paid so far and what is left (from Notion's Master Payments Log).",
      "Only send a change once the customer has said yes in person or by phone. A new option for a part of the home they already have is refused: put that work on the first option.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "changed",
    title: "New work without a Part is an addition",
    details: [
      "When you add new work to an accepted project, the Part is optional. Leave it blank and the option is an addition on its own: the customer can tick any or all of them, beside a choice for a Part.",
      "Give options the same Part (Basement, Main stairs…) only when they are alternatives for that area.",
    ],
  },
  {
    date: "2026-10-31",
    kind: "new",
    title: "Add new work to an accepted project",
    details: [
      "On a change, the first option is the project as agreed. Add another option after it and set its Part (Basement, Main stairs…) to offer new work; two options in one Part are a choice between them.",
      "The customer gets the updated quote with a New work you can add section and chooses on the page (or in store, or you record it for them). It joins their project: the total and the payment schedule are on the whole job, GHL's value follows, and there is no second Won or Notion project.",
      "The email and text ask only for what is due now: the deposit on the whole project less what Notion's Master Payments Log shows they've paid.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "new",
    title: "Photos tab: the job's CompanyCam photos in the app",
    details: [
      "A quote with a CompanyCam project has a Photos tab beside Site sheet. It shows every photo on the project by day, newest first, each with the time it was taken, who took it and its description, like CompanyCam's own timeline.",
      "Tap a photo to see it large and use the arrows (or swipe) to go through them. A marked-up photo shows its markup. The search box finds photos by description, person or tag.",
      "Read-only: taking, describing and tagging photos stays in CompanyCam (Open in CompanyCam, top right).",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Stairs options add stair items only, by category",
    details: [
      "On a stairs option, Add work shows Staircase (the builder), then one button per Stair Item category (Steps, Bullnoses, Risers, Landings, Accents, Railing, Tasks), each listing only that category's items, then Typed line and Private. Private there offers stair items or a line you type, never the rate card.",
      "A flooring option no longer offers Stairs. Lines already on an option stay as they are.",
      "A new option counts as flooring until it has stair lines, a Stairs scope or a stairs Part, so set the Scope or Part first for a stairs option.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Put on contract, from any version",
    details: [
      "On an accepted quote, an option that isn't on the contract shows Put on contract when its Part (or flooring or stairs) is one the customer has. It opens the change with that option ready to swap in.",
      "Swap option now offers options of the same Part from every version of the quote, not just the accepted one, each with its version beside it.",
      "A change now works the payment schedule out again on the new total, instead of putting the whole difference on the final payment. The email and text say what they've already paid counts toward it.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "One working quote: no more Save as new version",
    details: [
      "Work on the quote and its options, like sheets in the Excel workbook. Sending keeps a copy of exactly what the customer saw.",
      "Editing a quote that was already sent opens its draft if there is one; otherwise Save as the next draft starts it, with every option carried over. Pick whether the next draft is preliminary or measured beside the button.",
      "There is only ever one draft per quote, so there is nothing to branch. All quotes lists the versions newest first; the By origin view and the \"from v4\" labels are gone. A change still shows its number.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "new",
    title: "Parts, and Not offered",
    details: [
      "Each option can have a Part in the editor, beside Scope: Main floor, Upstairs, Basement, Main stairs or Basement stairs. Options in one Part are alternatives, and the customer accepts one option per Part, so upstairs and basement flooring can both be taken. Say exactly what an option covers in its description.",
      "An option with no Part works as before: one flooring and one stairs option.",
      "Not offered, beside Part, keeps an option on the quote but leaves it off what the customer is sent. It starts unticked on the Send card and its tab is dashed. Untick it to offer it again.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Accepted quote, easier to read",
    details: [
      "The Accepted card on a quote page is now in sections: Price (before HST, HST, total), Payments (the deposit highlighted, each payment with when it is due), Project Expectations, Hand-off and Links.",
      "Each link (GHL, Notion, CompanyCam, the customer's page) is on its own line.",
      "The option tabs on an accepted quote mark the option the customer took with a green \"Accepted\" badge (one per kind, when they took flooring and stairs).",
    ],
  },
  {
    date: "2026-10-30",
    kind: "new",
    title: "Swap option on a change",
    details: [
      "A customer who accepted one option and now wants another from the same quote (say the other stairs): open the change and press \"Swap it in\" at the top of the editor.",
      "Pick the option they want. The lines from the one they took are ticked to come out, the new option's lines come in exactly as quoted, and the new total shows against the contract. Save, then send it as the updated quote, for the record; the difference goes on the final payment.",
      "Only options from the accepted version, and only the same kind (stairs for stairs, flooring for flooring).",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "No Edit on an accepted quote, and Send to customer only on a draft",
    details: [
      "An accepted quote's page no longer offers Edit (under the quote or beside its name): Make a change is the way to change it.",
      "The Send to customer button under the quote shows on a draft only. Once a version is sent, the Send card beside it is where to send it again.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Receipts say \"HST (13%) on materials only\"",
    details: ["The HST row inside a receipt's Materials section now reads \"on materials only\"."],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Receipts: the Materials section stands out as the part with HST",
    details: ["On a receipt with HST on the materials only, the Materials section has a blue bar and says HST applies, its HST rows sit on a tinted band, and the totals at the bottom no longer repeat the HST line."],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Receipts show the HST inside the Materials section",
    details: ["On a receipt where HST is charged on the materials only, the HST and the materials' total with HST sit at the end of the Materials section, and every other section is marked no HST."],
  },
  {
    date: "2026-10-30",
    kind: "new",
    title: "Invoices and receipts for won projects",
    details: [
      "A won quote's page has an Invoice or Receipt card: an invoice (INV-82571 and on) when HST is on every line, a receipt (R-10245 and on) when HST is only on the materials or not charged.",
      "It lists every payment linked to the project in Notion's Master Payments Log and the balance owing. Create it to get its number, Open PDF to download it, or Email to customer to send it with the PDF attached. Updating it later keeps the number and adds newer payments.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Send again on accepted and won quotes",
    details: ["Send again… is on an accepted or won quote's Sent to customer card too. Include the PDF sends a link to the signed, accepted PDF."],
  },
  {
    date: "2026-10-30",
    kind: "new",
    title: "Send again, with or without the PDF",
    details: [
      "A sent quote's Sent to customer card has Send again…: it sends the same link by email and/or text, for when the customer lost it or asks for the PDF.",
      "Include the PDF turns on Download PDF on their page, if the quote went without it, and puts the PDF's link in the message. Nothing else about the quote changes: same price, link and good-until date.",
    ],
  },
  {
    date: "2026-10-30",
    kind: "changed",
    title: "Option tabs split into Flooring and Stairs",
    details: ["When a quote has both, the option tabs on the quote page and in the editor are grouped: Flooring first, then Stairs, each under its own small heading with a line between them."],
  },
  {
    date: "2026-10-29",
    kind: "changed",
    title: "Site sheet: bigger numbers on the sheet copy",
    details: ["What was written on the sheet (counts, lengths, the quote number, notes) shows in a larger hand, and the printed labels are a little larger too, so the check reads easily on a computer."],
  },
  {
    date: "2026-10-29",
    kind: "changed",
    title: "Site sheet: check what was read on a copy of the paper sheet",
    details: [
      "What Claude read is drawn as the Stair Site Sheet itself, section for section and box for box, with each page beside its photo.",
      "Tap a bubble or a tick to mark it, tap it again to clear it, and type into any box. Anything Claude wasn't sure of is shaded yellow.",
      "On a phone the page keeps its shape and scrolls sideways.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "Stairs: grouped by category, one nosing line, and always one price",
    details: [
      "The Stairs section on the quote page and in the editor is split under small headings by each Stair Item's Category in Airtable (Steps, Landings, Accents, Railing, Tasks…).",
      "A stair built from the site sheet has one nosing line in feet, at the Accents: Nosing rate. Picket-hole nosing is the same item.",
      "Send breakdown itemises the flooring only. Stairs always go to the customer as one price.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: Build stair options opens the editor with the options in it",
    details: ["The button opened the editor without the new stair options. They now arrive there as unsaved changes, priced from Stair Items, ready to review and save as a new version."],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "Site sheet: spindles at 3 a foot, and the rail check on the total",
    details: [
      "Spindles are worked out as 3 for every foot of handrail with pickets, on the steps and flat alike. A count written on the sheet still wins when it's higher.",
      "The rail on the steps is checked as the runs added together, not run by run, so a staircase railed in two pieces isn't flagged twice.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: reading no longer trips over Claude's limits on the field list",
    details: ["Read stopped with \"too many parameters with union types\". The field list now goes to Claude as part of the instructions, and the app checks every value it gets back, as before."],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: the sheet's field list is accepted by Claude",
    details: ["Read stopped with \"Invalid schema: Enum value 'Straight'…\". Fields that can be left blank are now described the way Claude accepts."],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: reading the photos works with the current Claude model",
    details: ["Read stopped with \"tool_choice … not supported for this model\". The sheet is now read as one JSON answer held to the sheet's fields, which this model supports."],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: user keys from the Anthropic Console are accepted",
    details: ["The reading key check refused keys starting sk-ant-usr-, which the Console now gives out. Any Anthropic key is accepted; Anthropic itself says if one is wrong."],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: a second photo now adds on",
    details: ["Taking or choosing another photo adds it beside the ones already there (up to 4), instead of replacing them."],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Site sheet: both pages at once, and a clear message when reading isn't set up right",
    details: [
      "Take a photo adds one page at a time; Choose photos picks several from the library. Each one shows as a thumbnail (Page 1, Page 2) with a × to remove it, then Read reads them all together.",
      "When the reading key on the server is set wrong, the tab now says what is wrong with it instead of showing a technical error.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "new",
    title: "Flooring and stairs on one quote, one of each accepted",
    details: [
      "Every option is Flooring or Stairs. The editor sets it for you from the lines (Auto), and the Scope picker beside Recommended changes it. Options built from the site sheet are Stairs.",
      "The customer sees the options grouped under Flooring options and Stairs options. They can accept one of each, or just one of them, and the two become one contract: one total, one deposit, one schedule, one Won in GHL.",
      "A preliminary shows each scope's price on its own, in the email, the text and on the page. Several options in a scope read \"from\" the lowest.",
      "Recommended is now one per scope. Make a change on a quote accepted this way starts from both options joined into one.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "Site sheet v5: fewer choices for the PM",
    details: [
      "Pie steps and bullnoses are counted by open side only (LSO, RSO, 2 side open). The open side gives a pie step's turn. A 2-side-open bullnose is priced as custom.",
      "Pizza sets: how many, 2-pc or 3-pc, and one 2-side-open tick. A 2-piece set, or a 3-piece set that is 2 side open, adds the custom corner turn upcharge.",
      "Nosings: the default says whether carpet is on them now, plus thickness and depth. A piece only gets its own depth or thickness when it differs.",
      "Railing: brackets are worked out from the wall runs (the first 1 ft in, then one every 2 ft). There's a new tick for a metal bar under the handrail. The complex handrail choice is gone.",
      "What the customer wants: vinyl treads and vinyl steps are separate options. There's a Square off bullnose tick, and riser and stringer colours are White, Stain or Not sure.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "Site sheet v4: simpler nosings and railing",
    details: [
      "Nosings: one default line for the staircase (what it is now, thickness, depth), then just a length per piece. A piece only says more when it differs, and Sand is ticked only for a piece being kept.",
      "Railing: one column per run, with its length, whether it's on the steps, flat or along a wall, curved or not, and pickets. Spindles and holed nosings are now worked out from these runs.",
      "Curved handrail is priced from its own new Stair Item (left blank for its price). Stringers say White or Coloured instead of White or Oak.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "New stair items, waiting for their prices",
    details: [
      "Ten items the Site sheet needs are now in Airtable's Stair Items with blank prices, among them carpet off the stairs, vinyl treads, vinyl flooring on steps, painting risers white and refinishing posts.",
      "Fill in each one's Titan Rate and Cost and the stair options built from a site sheet price it straight away. Until then it comes in with no price and a note.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "new",
    title: "Site sheet: upload the stair sheet and get priced stair options",
    details: [
      "A quote has a Site sheet tab. Photograph both pages of the paper stair site sheet and press Read the sheet; about a minute later every box is filled in beside the photos.",
      "Check each field against the photo (anything it wasn't sure of is marked in yellow), fix what's wrong, and press Save check.",
      "It works out risers, spindles, picket heights and oak boxes, and warns when something doesn't add up, like a spindle count lower than the steps suggest.",
      "Build stair options adds one option per tread choice the customer ticked (new caps, sand and refinish, vinyl) to the editor, priced from the Stair Items card. Sanding isn't offered over carpet. Anything with no rate on the card comes in with no price and a note.",
      "The photos stay on the quote in Airtable, so the sheet can always be checked again.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "Glue and other install materials are now added to the price",
    details: [
      "A Rate Card line with a Material picker (glue-down installs, cork, glue assist) now adds the picked material's price and cost on top of the labour rate. Before, the line showed labour only.",
      "Lines already on a quote keep their old figures until you pick the material again (or remove and re-add the line).",
      "The material has its own small Unit cost and Unit price boxes under the line's, with the labour shown beside them. Type one to change just the material; clear it to go back to the card.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "A tidier top bar",
    details: [
      "The top bar is grouped: Customer view, then What's new and Report a bug, then you, with a thin line between them.",
      "Your email and Sign out are now under your initials at the right.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "The Notion project links to the quote in this app",
    details: [
      "When a quote is accepted, or a change is sent after it, the Notion project's Quote Link now opens the quote here, with all its details, instead of the customer's accepted page.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "new",
    title: "Report a bug",
    details: [
      "Report a bug in the header (here and in the desk) sends Albert a bug with a one-line summary, how urgent it is and up to five screenshots.",
      "It lands on the Tactical Tasks list as \"BUG FIX: Desk App (Quotes) …\", assigned to Albert, with the screenshots and the page you were on.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "changed",
    title: "Each version says where it came from",
    details: [
      "In All quotes, the versions under a quote say which one they were made from (\"from v8\"), and a change after acceptance says its number too (\"Change 2 · from v4\").",
      "The quote page says the same under the customer's name, and no longer shows the version number twice.",
      "Versions: Newest first or By origin, above the list. By origin puts each version under the one it was made from, like sub-pages. This device remembers the choice.",
    ],
  },
  {
    date: "2026-10-28",
    kind: "fixed",
    title: "One change at a time on an accepted quote",
    details: [
      "Make a change opens the change you already started instead of starting another, and changes are numbered by the ones actually sent.",
      "Save as new version is gone from a change and from the accepted quote: either would have gone out as a fresh quote to accept. A change is saved with Save, and the next one starts from Make a change.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "fixed",
    title: "Won quotes link their Notion project, and quotes pick up the job's CompanyCam",
    details: [
      "Notion's new page links (app.notion.com) were being ignored, so a won quote showed its PP number but no Notion project link. They're taken now, including on quotes that already have their PP number.",
      "A linked quote with no CompanyCam link copies the one on its GHL opportunity, for example from an earlier booking.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "removed",
    title: "No HST number on quotes",
    details: [
      "The customer's page, the PDF and the email no longer show the HST registration number: a quote is an estimate, not an invoice. Quotes already sent lose it too.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "fixed",
    title: "The price and payment schedule no longer overlap",
    details: [
      "On the customer's page the price comes first and the payment schedule sits under it, full width, so long notes like \"On acceptance, to secure your materials…\" wrap instead of running into the price.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Customers can accept a quote",
    details: [
      "A measured quote's link has an Accept panel: the customer picks the option, ticks any add-ons, agrees to the Project Expectations and types their name.",
      "In store, press Accept with customer on the quote page to open it on the tablet, where they also sign. Or Record acceptance for them, with where their written yes is.",
      "On acceptance GHL moves to Project Won at the total with HST, and the customer gets the accepted PDF, the Project Expectations and the deposit request.",
      "Switched on and off in Airtable: Quote Settings → Online Acceptance.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Payment schedule you can edit",
    details: [
      "Each quote has a payment schedule in the editor: 35/35/30 by default, 25/25/25/25, 50/50, or your own shares.",
      "When some work carries no HST, it suggests a material deposit by e-transfer, with the rest handed to the project manager on site.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Change an accepted quote",
    details: [
      "Make a change on an accepted quote starts Change 1, 2, …, keeping the agreed stages; the difference goes on the final payment.",
      "Sending it gives the customer the full updated quote with a What changed box at the top. Nothing for them to approve.",
      "Cancel acceptance (with a reason) sets the quote and the GHL opportunity to lost.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Won and the PP number are picked up",
    details: [
      "Once the Notion project exists, opening an accepted quote fills in its PP number and Notion link and shows it as Won. All quotes files it under Accepted or Won.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Add work shows only that section's work",
    details: [
      "Install, Stairs, Removal, Disposal, Prep, Materials, Delivery and Other each open on their own items from the rate card, not the whole card.",
      "Need something from another section? Tick Search the whole rate card in the picker. Private still lists everything.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Waste % on materials only",
    details: [
      "Only lines in Materials have a waste % box. Install, removal and other work lines no longer show one, and adding one from the rate card no longer brings a default waste.",
      "A line saved with waste before today keeps its box so you can see it and clear it.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Preliminary estimate email: clearer header, one booking link",
    details: [
      "The email now opens with a solid blue PRELIMINARY ESTIMATE tag, so customers can't mistake it for a measured quote.",
      "The extra Book an in-store visit button under the steps is gone. Book a showroom visit on step 1 does the same thing.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "What's new moved to the top bar",
    details: [
      "What's new is now a small link in the top bar, between Customer view and your email, on every page. It's hidden while Customer view is on.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "What's new",
    details: [
      "A What's new button on the Quotes page opens this history of every change to the app, newest first.",
      "Each session that changes the app adds its entry here, so the list stays current without anyone keeping track by hand.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Open notes tag the contact's assigned person",
    details: [
      "On a measured quote, the GHL notes for a first open and the three-day summary tag whoever is assigned to the contact (else the opportunity's, else Albert), whoever sent it.",
      "When someone else sent the quote, the sender is tagged too.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "The PDF stays out of the email",
    details: [
      "The email never carries the PDF; the customer page offers Download PDF only when it is ticked on the Send card.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Opens and downloads are tracked",
    details: [
      "The customer page counts an open once it has been in view for a moment; link previews and mail scanners don't count.",
      "A version's first open posts an internal comment in GHL, and a summary follows three days after sending.",
      "All quotes has a Last opened column, and opened versions are marked in each quote's version list.",
      "Sending sets the follow-up tag (quote sent: preliminary / measured) that starts the GHL follow-up workflow.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Rooms tab",
    details: [
      "A room-by-room measurement log on the quote: one measurement per room, total square feet, with linear feet kept beside it.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Address arrived",
    details: [
      "A quote booked without an address reads the customer's messages for one and fills it in as Unconfirmed, with a banner saying what was filled.",
      "Check it and press Confirm address to put it on the opportunity.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "changed",
    title: "Preliminaries go out as a range",
    details: [
      "A preliminary is always a lump sum, shown as a range from 3% under to 10% over (capped at $3,000 over), with an option to send the exact price.",
    ],
  },
  {
    date: "2026-10-27",
    kind: "new",
    title: "Where did they find us?",
    details: [
      "A preliminary's customer step asks where the customer found us and records it in GHL (Quote Origin and Source). Neighbour Ad is on the list.",
    ],
  },
  {
    date: "2026-10-24",
    kind: "changed",
    title: "Sending: choose options, prices before HST",
    details: [
      "Choose which options go to the customer; three or more list compactly.",
      "Every amount in the email, text, customer page and PDF leads with the price before HST.",
      "A preliminary opens generically unless the sender says we have visited. The Questions? card is gone from the customer page.",
    ],
  },
  {
    date: "2026-10-23",
    kind: "new",
    title: "Measurement booking link in the preliminary email",
    details: ["The preliminary's email carries the in-home measurement calendar link. The brand logo now ships with the app."],
  },
  {
    date: "2026-10-22",
    kind: "new",
    title: "Branded quote email",
    details: ["The quote email is branded and sent from the signed-in quoter, with an edit history."],
  },
  {
    date: "2026-10-22",
    kind: "new",
    title: "Lump sum, Private section and accepted price",
    details: [
      "Lump sum is the default, chosen on the Send card; the customer sees descriptions, then the price.",
      "A Private section rolls up into one Additional work row for the customer; the preliminary's additional cost goes there.",
      "Accepted price, before HST, under each option sets the discount in dollars, with a reason. The Analysis tab shows what happens if they accept a price.",
      "A preliminary has no good-until date.",
    ],
  },
  {
    date: "2026-10-22",
    kind: "changed",
    title: "Preliminary form: baseboards and mouldings",
    details: [
      "Baseboards default to a third of the install square feet and follow it until typed. Up to three moulding rows.",
      "A material choice is priced from its product; a linked Rate Card row is only a fallback.",
    ],
  },
  {
    date: "2026-10-22",
    kind: "changed",
    title: "Layout on a wide screen",
    details: [
      "New quote puts the conversation beside the form; the right column follows the scroll; the photo strip stays at the top.",
      "The Open in Airtable button is gone from the quote page.",
    ],
  },
  {
    date: "2026-10-21",
    kind: "new",
    title: "Fix address",
    details: ["Fix address beside the address opens the place a wrong address is put right: the GHL contact, the opportunity, or the Notion project."],
  },
  {
    date: "2026-10-20",
    kind: "new",
    title: "Customer conversation",
    details: [
      "The customer's GHL conversation, read-only, as a side drawer on the quote page, the editor and New quote. Emails open as a peek; arrow keys step through photos.",
    ],
  },
  {
    date: "2026-10-20",
    kind: "new",
    title: "Stair profiles and the stair builder",
    details: [
      "Staircases on the preliminary are picked from preset profiles with set prices.",
      "In the editor, a profile opens the builder (steps, open sides, handrail, spindles, posts) and can replace the preliminary's preset line.",
    ],
  },
  {
    date: "2026-10-18",
    kind: "new",
    title: "The mobile quote moves into the app",
    details: [
      "+ Preliminary quote runs Job, then Customer, then Timeline, laid out for a phone, with a rate and total beside every row. The GHL mobile-quote workflow is retired.",
      "+ New quote starts a measured quote that opens empty in the editor. Stairs is its own section again.",
    ],
  },
  {
    date: "2026-10-16",
    kind: "new",
    title: "Premium, crews and materials",
    details: [
      "Premium service level (labour at the card rate +15%).",
      "Pick a crew for the whole option and override single lines.",
      "HST per material line, and swappable install materials.",
    ],
  },
  {
    date: "2026-10-15",
    kind: "new",
    title: "Send to customer",
    details: ["Send a quote by email and/or text with a link to the customer's page, through GHL."],
  },
  {
    date: "2026-10-15",
    kind: "new",
    title: "Linking, addresses and Customer view",
    details: [
      "Link to Opportunity on a quote that needs linking. Confirm address for a site checked without a booking.",
      "All quotes groups versions under their quote, with a search bar.",
      "The Customer view switch in the top bar hides every internal figure.",
      "Bookings from GHL create the quote and never reuse a won, lost or STORE opportunity.",
    ],
  },
  {
    date: "2026-10-14",
    kind: "new",
    title: "New quote and saving",
    details: [
      "New quote screen with quote numbers and a GHL customer lookup that never duplicates a contact.",
      "The editor saves to Airtable; a sent version changes only by Save as new version.",
      "Quotes are named First Surname - MMYY - Q-1234, and the customer's details follow GHL each time a quote opens.",
    ],
  },
  {
    date: "2026-10-12",
    kind: "new",
    title: "The editor and the dashboard",
    details: [
      "The editor, keeping drafts on the device.",
      "Dashboard redesign: cards, a financials sidebar, the quote overview, one light look on every device.",
    ],
  },
  {
    date: "2026-10-11",
    kind: "new",
    title: "Titan Quotes goes live",
    details: ["The quoting app as its own deployment, reading quotes from Airtable."],
  },
];

export const KIND_LABEL: Record<ChangeKind, string> = { new: "New", changed: "Changed", fixed: "Fixed", removed: "Removed" };

/** Entries grouped by day, newest day first, keeping the list's order within a day. */
export function byDay(changes: Change[] = CHANGES): { date: string; changes: Change[] }[] {
  const days: { date: string; changes: Change[] }[] = [];
  for (const c of changes) {
    const last = days[days.length - 1];
    if (last && last.date === c.date) last.changes.push(c);
    else days.push({ date: c.date, changes: [c] });
  }
  return days;
}

/** "Mon Oct 27, 2026" for a YYYY-MM-DD, without the server's time zone moving the day. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
