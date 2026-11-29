# ERP design review: tables, balances, long lists, dropdowns, copy

Reviewer: design agent (Opus 5.5), 2026-11-29. Review only; no project file changed except this one.
Method: read `CLAUDE.md`, `docs/design-brief.md` (decisions box, sections 2 to 5), `docs/decisions.md` (Decided), `src/screens/README.md`, `profile/profile.txt`; skimmed `src/screens/`, `src/components/screens/`, `src/components/app/`, `src/components/ui/`; walked the running app (127.0.0.1:5173, scrubbed fixtures) at 1440 x 900 as Finance Lead, Tax Advisor and Owner. Nothing was saved, accepted, handed over or signed. Because nothing was handed over, the advisor's S8 page and the signed S7 page were only seen in their "not yet" state; their full content is reviewed from source.
Reference frame: what an accountant or finance user of SAP Fiori, NetSuite, Oracle Fusion or DATEV expects from a data-heavy accounting screen. The brief's bans hold throughout: no KPI tile rows, no charts, no cards in cards, no colored side stripes.

## (a) What I understand this to be

A review and sign-off front end on top of an accounting migration that has already run. The engine moved one German company's books (a few hundred to a couple of thousand records per file in the real data) and left 168 open questions. The product shows what arrived, lets the finance lead answer the questions with a preview of each answer's effect, opens any figure to its source, and hands the result to an external tax advisor before the finance lead signs it off.

- **Finance lead** (`finance_lead`): runs it, knows the business, not an accountant. Plain words first, accounting detail one click down.
- **Tax advisor** (`tax_advisor`): external accountant, read-only, accounting depth by default, traces every figure to posting, file, row and load; can attach notes.
- **Managing director** (data role `owner`): one overview page. Did it work, what is left, what needs them. No personal data.

Data (six endpoints; shapes from `profile/profile.txt`):
- `invoices`: receivable and payable invoices and credit notes, each with original and booked net, VAT, gross, an original currency (EUR or USD) and a booked EUR amount with rate and rule, a classification (account, rule or model, confidence, needs review), payment (paid, open, status: paid, open, overdue, partially paid, overpaid, open credit), due date, versions (history per load), and posting lines (account, debit, credit).
- `bank_transactions`: amount and currency, dates, counterparty, reference, match (kind full, partial, combined, overpayment, bank fee; rule or approximate; confidence; invoices matched).
- `decisions`: the open questions: type (eight types), title, question, options with effects, suggestion and why, amount, references to invoices, transactions, partners, rows.
- `partners`: customers and suppliers with country, city, VAT ID, IBAN, contact, e-mail, flags.
- `accounts`: a small chart of accounts with type (asset, liability, revenue, expense).
- `summary`: balance check (debits and credits in EUR), counts, loads (one failed and retried), open items per direction in EUR only, totals per direction, type and currency.

## (b) Inventory

### Pages and sub-pages, by role

| Page | Route | Finance lead | Tax advisor | Managing director |
|---|---|---|---|---|
| S0 Sign in (demo role switch, users table) | `/` | yes | yes | yes |
| S1 What arrived: status band; What came in; Who decided and how sure; Open balances (collapsible); Load history (collapsible); Export rows; Books balance | `/arrived` | yes, load history closed | yes, read-only, load history open | no |
| S2 Questions: progress, filters, groups, rows, bulk select | `/questions` | yes | no (sees open questions inside S8) | no |
| S3 Answer one question: suggestion, options, what this changes, records it touches, save | `/questions/:id` (right pane at 1440) | yes | read-only from S8 | no |
| S4 Where a number came from: Sheet, breadcrumb, plain layer, accounting detail (collapsible), versions, postings, made of, leaves out, notes | `?trace=` on any route | yes | yes, detail open, can add notes | yes, plain depth |
| S5 Hand-over: status band, check table, engine decisions not sent for review (collapsible), not checked here, what goes to the advisor, changes since hand-over | `/handover` | yes | no | no |
| S6 Sign off (dialog after hand-over) | `/sign-off` | yes | no | no |
| S7 Signed version: signed by, still open, books as signed, advisor notes after sign-off | `/versions/:n` | yes | yes | yes |
| S8 Advisor hand-over: books per currency, VAT per invoice, open questions by amount (VAT filter), engine decisions not sent for review, load history, journal CSV | `/advisor` | no | yes | no |
| S9 Overview: headline, what is left, what needs you (above the config amount, grouped by type), details | `/overview` | no | no | yes |

Sidebar: finance lead has What arrived, Questions (count), Hand-over (status), Sign off (status); advisor has Hand-over and What arrived; the managing director has no sidebar.

### Component families in use

| Family | Where | Notes |
|---|---|---|
| shadcn `Table` | S0 users; S1 What came in, Who decided, Open balances, Load history; S3 Records it touches; S4 Made of (sum footer), versions, postings (sum footer); S5 Check, Engine decisions, Changes; S7 Still open, books; S8 Books, VAT per invoice, Open questions, Engine decisions (advisor variant with bank and note), Load history; S9 What needs you | Wrapper is `overflow-x-auto`; no sticky header, no sorting (`aria-sort` appears nowhere); rows `h-11` (44 px); `stack-table` stacks rows at phone width |
| List (not a table) | S2 queue rows (`<ul>` grid rows with group headers) | Amount right-aligned, status word, markers |
| "Show all" limiter (`useLimit(15)` + `ShowAll`) | S5/S8 engine decisions, S7 still open, S8 VAT per invoice, S8 open questions | Shows 15, then renders every row at once |
| Native `<select>` | S2 type, partner, order | `max-w-[9.5rem]`, text-xs |
| `Checkbox` | S2 "Can change VAT", S2 bulk select, S6 confirm, S8 "VAT only" | |
| `RadioGroup` | S0 role choice, S3 options | |
| `DropdownMenu` (radio) | Sidebar footer demo user switch | |
| `Collapsible` | S1 Open balances (closed for all), S1 Load history (open for advisor), S4 accounting detail, S5 engine decisions (closed unless `#unreviewed`), S2 fully answered groups (custom toggle) | Open state is not remembered |
| `Sheet` | S4 provenance panel, 560 px | Breadcrumb inside |
| `Figure` button | Every figure | Opens S4 |

### Data sets and their size in the real data (order of magnitude from the profile)

| Set | Rows in real data | Shown where |
|---|---|---|
| Invoices and credit notes | over a thousand | S4 made-of lists, S8 VAT per invoice, journal CSV |
| Bank transactions | over a thousand | S1 count and amount, S4, S5 unmatched |
| Open questions | 168 in eight types | S2, S7, S8, S9 |
| Partners | about 160 | S1 open balances, S2 partner filter, S4 |
| Open items (invoices with an open amount) | several hundred | S1 open balances per partner, S4 totals |
| Engine decisions not sent for review | on the order of a hundred or more | S5, S8 |
| Posting lines | several thousand | S4 per record, journal CSV only |
| Loads | 4 | S1, S8 |
| Accounts | about 25 | S3 options and S4 postings only |

The fixtures are small (25 sales invoices, 30 questions), so every long-list problem below is invisible in the demo but certain with the real data.

## (c) Findings

Each finding: screen and element; what is wrong; what an ERP user expects; proposal. Severity: **P1** fix before the recording, **P2** next, **P3** polish.

### Concern 1: tables as real data tables

**1.1 P1. Wide tables scroll sideways at 1440.** S1 "Who decided and how sure" needs about 970 px inside a column of about 670 px; S1 "Load history" needs about 830 px inside about 650 px (measured in the live app). The two-column layout from the readability pass puts these in the narrow main column, so the last column ("Not sent for review", the one that matters) is cut off behind a scrollbar. ERP expectation: a working table never scrolls sideways at desktop width; the side panel gives way, not the data. Proposal: let wide tables span the full content width (put Export rows and Books balance above or below them, not beside); in "Who decided", merge "Below review line" and "At or above" into one "How sure" column ("5 below, 2 at or above 0.80") so it fits in five columns.

**1.2 P1. No sticky header anywhere.** The brief asks for a sticky header row. The shadcn `Table` wrapper is `overflow-x-auto`, which makes `position: sticky` stick to the wrapper rather than the page, and no table sets it. With hundreds of rows (S4 made-of, S8 VAT, open balances) the header disappears after one screen. Proposal: make the wrapper `overflow-x: clip` (or only scroll below 768 px) and `thead th { position: sticky; top: <header height> }` with the surface background; inside the S4 Sheet, stick to the Sheet's scroll area.

**1.3 P2. No sorting.** No header is a sort button; `aria-sort` is absent. Advisors sort by amount, date, confidence and partner as a matter of routine (Fiori smart tables, DATEV OP-Liste). Proposal: sortable headers (button in `th`, `aria-sort`, one active sort, state in the URL like the queue filters) on the long tables only: S1 open balances, S4 made-of, S5/S8 engine decisions, S8 VAT, S8 open questions. Leave short tables (checks, loads) unsorted.

**1.4 P1. Two currencies sit three different ways.** S1 "Amount loaded" stacks EUR and USD as two lines inside one cell; S1 Open balances uses a Currency column plus "EUR" repeated in every amount; S8 VAT uses a Currency column and amounts without a code; S4 postings print bare numbers with "Sum (EUR)" only in the footer. ERP expectation: one rule. Proposal: when a table can hold two currencies, split the row per currency (one row per kind and currency, kind name only on the first row) with the code in a narrow Currency column and bare amounts; when a table holds one currency, put the code in the header ("Debit (EUR)") and print bare amounts. Never stack two currencies in one cell.

**1.5 P1. Long sets render all at once or are cut with no paging.** S8 "VAT per invoice" lists every invoice (over a thousand) behind "Show all", which then renders them all; S4 "Made of" for a kind total renders every record with no limit (`trace-body.tsx` has no slice) inside a 560 px Sheet with only Record and Amount columns. ERP expectation: paging or virtual scroll with "Rows 1 to 50 of N", and a total row that always shows the full sum, not the page sum. Proposal: one `DataTable` pattern for long sets: 50 rows per page with a pager under the table, row range text, a footer row "Total of all N" (always the full figure, matching the Figure that opened it), and for S4 add Partner and Date columns so the list can be scanned.

**1.6 P2. Missing subtotals and totals where an accountant looks for them.** S1 Open balances has customer and supplier group rows with no subtotal in the group row and no total at the bottom (the totals sit in a sentence above the table). S5/S8 engine decisions have no count per kind in the table. S8 VAT has no total per month or rate. ERP expectation: group header or footer row carrying the subtotal per currency, a grand total row per currency, 600 weight with a top rule (as the brief already says). Proposal: add subtotal cells to the existing group rows and a `TableFooter` per currency; see 3.2 and 2.4 for VAT.

**1.7 P2. Constant columns.** S5/S8 "Review line" says "At or above 0.80" on every row (true by definition of the list); S8 "Tax method" says "Not in the data" on every row; S9 "Can change VAT" says "No" on every row of the fixture. A column whose every cell is the same is a hint, not data. Proposal: state it once in the section hint or header ("All at or above the review line 0.80"; "Tax method is not in the engine output") and drop the column; keep "Can change VAT" as a marker only on rows where it is true.

**1.8 P2. Ambiguous amount columns.** S3 "Records it touches" shows the invoice's gross (for example a supplier invoice at its gross) while the question's amount above is the net amount affected; both are labelled "Amount". S4 invoice header shows gross without saying so. ERP expectation: net, VAT and gross are always named. Proposal: label the column "Gross" (or show Net, VAT, Gross columns for invoices) and label the question amount "Amount affected (net)" where that is what the engine gives.

**1.9 P3. Density.** Every row is 44 px with roomy padding. GInspired was noted as a weaker fit for dense tables (decisions, 2026-11-29). ERP default is 32 to 36 px rows for long lists. Proposal: a compact row height for the long data tables only (S4 made-of, S8 lists, open balances), keeping 44 px touch targets for the queue and checks; set it per role in config (advisor compact by default).

**1.10 OK, keep.** Numbers right-aligned and tabular across all tables (checked in the DOM); ids in mono; "No amount" and "Not in the data" instead of 0 or a dash; S4 postings and made-of have sum footers; S9 "What needs you" already uses a group row with a subtotal. These are the right patterns; spread them.

### Concern 2: balances and positions per role

"Positions" can mean three things in a German finance context: open item positions (Offene Posten, the open invoices and credits per partner), balance sheet positions (account balances grouped as assets, liabilities, revenue, expense), or invoice line items (Belegpositionen). I read it as **open item positions** because it sits next to "balances" and the data carries per-invoice open amounts and payment status. It is listed as question 1.

Balances that exist in the data, and where each role can see them today:

| Balance | In the data | Finance lead | Tax advisor | Managing director |
|---|---|---|---|---|
| Books balance (debits = credits, EUR) | summary | S1, S5 | S1, S8 per currency | S9 Details |
| Open receivables total per currency | invoices payment.open, summary (EUR only) | S1 collapsible summary, S4 | same | S9 Details |
| Open payables total per currency | same | same | same | S9 Details |
| Open balance per partner and currency | derived from invoices | S1 collapsible table, S4 partner panel (open invoices only) | same | not visible (partner names allowed, but no list) |
| Open credit notes | invoices type credit_note, status open_credit | only in S4 "Leaves out" under the receivables total | same | no |
| Overpayments and unapplied cash | status overpaid, unmatched receipts | only as questions | only as questions | no |
| Payment status per invoice (paid, partially paid, open, overdue, overpaid, open credit) | invoices payment.status | **nowhere** (only in `types.ts`) | nowhere | no |
| Bank matched and unmatched, money in and out | bank_transactions match | S1 note, S5 check | S1, S8 | S9 Details |
| Bank position (balance per account and currency) | no opening balance in the data | S1 "Amount loaded" shows the net of all movements, unlabelled as such | same | no |
| Account balances from postings (trial balance) | invoices postings, accounts | no (left out by decision) | no, journal CSV only | no |
| VAT: output and input VAT per month and rate | invoices booked.vat, rate, date, direction | only per question ("Can change VAT") | S8 per invoice only, no summary | no |
| Totals per direction, type and currency | summary, invoices | S1 What came in | same | no |

Findings:

**2.1 P1. The per-partner open item view is incomplete for both the finance lead and the advisor.** S1 open balances and the S4 partner panel show only open invoices. Open credit notes and overpayments are not netted against them, so the partner's balance a finance lead would compare with the old system ("what does this customer owe us") is not on screen. ERP expectation (DATEV OP-Liste, Fiori "Manage customer line items"): per partner, the open items list with invoices, credit notes and unapplied payments, each with document date, due date, status, open amount, and a balance per currency. Proposal: S4 partner panel gets an "Open items" table (Document, Type, Date, Due, Status, Open amount) with a balance row per currency; S1 open balances gets columns Invoices open, Credit notes open, Balance, so the net position per partner is one glance. Stays read-only and traceable.

**2.2 P2. Payment status from the engine is never shown.** The engine already labels each invoice paid, partially paid, open, overdue, overpaid or open credit. `docs/left-out.md` leaves out "any overdue logic" because there is no reference date; showing the engine's own label is not new logic, but "overdue" without a date may still mislead. Proposal: show status in the S4 invoice panel (paid and open amounts too) and as a column in the partner open items; for "overdue", either show the engine's word with "as labelled by the engine" or hide that one value. This is question 2.

**2.3 P2. Bank "Amount loaded" is a net movement, labelled like a balance.** S1 "Bank transactions" shows one figure per currency that is money in minus money out. An ERP user reads a figure next to "bank" as the bank balance. Proposal: split into "Money in" and "Money out" (two amount cells per currency row) and say there is no opening balance in the data, so no bank balance is shown.

**2.4 P2. The advisor has no VAT summary.** S8 lists VAT per invoice only. An advisor preparing the first VAT return wants output VAT and input VAT per month and rate, then drills to invoices. Proposal: a summary table on S8, rows month by rate, columns Net, VAT for sales (output VAT) and purchases (input VAT) separately, per currency; each figure opens S4 with the invoices behind it; the per-invoice list moves one level down (collapsible per month, see 3.5). This is a read layer on data already loaded, not a new rule. Question 4.

**2.5 P3. Account balances.** A trial balance per account was left out on purpose (decisions, 2026-11-28). The S4 postings and the journal CSV cover tracing. One small read-only "Account balances" table (account, name, type, debit, credit, balance; no months) would answer the advisor's first check without a trial balance per month. Only if Otobong wants to revisit; question 3.

**2.6 P2. The managing director sees totals but not who.** S9 Details shows receivables and payables totals. A managing director typically asks "who owes us the most". Partner names are allowed for this role. Proposal: under Details, a five-row "Largest open receivables" and "Largest open payables" list (partner, amount, currency), no personal fields, each opening S4. Fits "five lines at most" if kept collapsed by default. Question 7.

### Concern 3: long sets as accordions and collapsible structures

**3.1 P1. Queue groups mix two grouping keys and repeat names.** In "Grouped by partner, most money first", partner groups ("Supplier 018") sit between type groups ("Unmatched receipt", "Unexplained refund") because those questions have no partner. In the fixture two groups are both titled "Customer 074" (two partner records with the same display name), with no id to tell them apart. With the real data (168 questions over many partners), most partner groups will hold one question, so the list becomes a long run of one-row groups. ERP expectation: one grouping key per level, group headers that carry count, open amount per currency and progress, and a way to fold. Proposal: two levels. Level 1 by question type (eight groups, header: type, open count, amount per currency, answered x of y), ordered by money; level 2 inside a type, rows ordered by money with the partner on the row. If Otobong keeps partner-first (O2 decision), then: partner groups for partners with two or more questions, one "Single questions" group for the rest, and a "No partner" group for receipts and refunds; show the partner id after the name when two names collide.

**3.2 P1. S1 Open balances is one long table behind a closed disclosure.** Customers then suppliers in one table, group rows without subtotals, and the real data will list a few hundred partner rows. Proposal: two collapsible sections, "Receivables (customers owe you)" and "Payables (you owe suppliers)", each header carrying the total per currency (the sentence that is now the summary); inside, the top 10 by amount, then "Show all N" with paging; columns as in 2.1. Default: closed for the finance lead with the totals visible in the header, open for the advisor.

**3.3 P2. S4 made-of lists need grouping when long.** For a total like open receivables, group the records by partner (group row: partner, count, subtotal) and collapse groups beyond the first ten, with the full total in the footer. For kind totals ("Sales invoices"), group by month. Keeps the Sheet readable at 560 px.

**3.4 P2. Engine decisions not sent for review (S5, S8).** One flat list sorted by confidence, with a constant column. Proposal: two sub-groups, "Model bookings" and "Approximate payment matches", each header with count and the lowest confidence in the group; rows sorted lowest confidence first (already so); page at 50. Default closed on S5 (as now), open on S8.

**3.5 P2. S8 advisor page is one long scroll of five sections.** Books, VAT per invoice, open questions, engine decisions, load history, each potentially hundreds of rows. Proposal: an in-page section index at the top (anchor links with counts, not tiles), each section a collapsible with its summary line in the header; VAT per invoice becomes a month accordion under the VAT summary (2.4), each month header carrying net and VAT per rate. Open questions grouped by type like S9 already does.

**3.6 P3. S7 still open and S5 changes.** Group still-open questions by type with a subtotal row (the S9 pattern), not a flat 15-row list with "Show all".

**3.7 P2. Open and closed state is forgotten.** Every collapsible resets on reload or role switch; the S4 "Show accounting detail" choice resets per figure. Proposal: remember per user and per section (UI state only, so local storage or the URL hash is acceptable under the "nothing in the browser" rule, which is about answers; confirm, question 8). The finance lead who opened accounting detail once keeps it open until they close it.

**3.8 OK, keep.** S1 Load history: four rows, closed for the finance lead, open for the advisor; right as is. S9 "What needs you" grouped by type with a subtotal row is the model for 3.1 and 3.6. S2 folding fully answered groups is good; add "Collapse all" and "Expand all" for the queue header.

### Concern 4: dropdowns

**4.1 P1. S3 options that need a second choice have no picker.** "Assign to an invoice" (unmatched receipt), "Choose a credit note" (unexplained refund, also the suggestion), "Enter the correct VAT id" (VAT ID to fix) and "Create a customer and an advance payment" are radio options with nothing after them. `answer-pane.tsx` saves only the option id. The answer the books need (which invoice, which credit note, which VAT ID) is never captured. ERP expectation (payment application in any ERP): picking "assign" opens a combobox of candidate open items for that payer, best matches first, showing document, date, open amount and the difference after applying. Proposal: when such an option is picked, show an inline combobox (shadcn `Command` in a `Popover`) listing candidate open invoices or open credit notes of the partner (or all, searchable, when the payer is unknown), each option "RE-..., date, open EUR x, difference after this payment"; for the VAT ID, a text input with the country prefix and format check. "What this changes" previews the chosen item. If building this is out of scope, reword these options so they do not promise a choice the screen cannot take (question 6).

**4.2 P1. S2 partner filter is a flat native select.** It lists every partner with a question, alphabetically, in a 9.5 rem wide select at 12 px text; no search, no customer or supplier grouping, no ids, no counts, and two identical "Customer 074" options in the fixture. With the real data it will run to dozens of names. Proposal: a combobox with type-ahead search on name and id, option groups "Customers", "Suppliers", "No partner (bank only)", each option "Name, K00074, 2 open, EUR x", sorted by open amount within the group; selected value shows the name and id.

**4.3 P1. S2 order select mixes grouping and sorting.** Options "Grouped by partner, most money first", "Most money first", "By type" are three different kinds of thing in one list. Proposal: two controls, "Group by" (Type, Partner, None) and "Sort" (Amount, high to low; Amount, low to high; Partner A to Z), or, simpler for the recording, one segmented control "Group: Type | Partner | None" with money order fixed and stated.

**4.4 P2. S2 type filter has no counts and truncates.** Eight types in a 9.5 rem select; "Possible duplicate partner" and "Unexplained refund" get cut. Proposal: options with counts ("Account choice (4)"), ordered by open amount or count, zero-count types hidden or disabled, width fitted to the longest label; use the same labels as the group headers.

**4.5 P2. No status filter.** After answering, the finance lead has no way to list only answered, skipped, failed or "from advisor" questions. Proposal: a status filter (Open, Answered, From advisor, Save failed) with counts, defaulting to Open.

**4.6 P2. Demo user switch.** In the accessibility tree the three `menuitemradio` entries had no name (the find tool saw them unnamed), so a screen reader hears "radio item" three times. Labels also read "Owner (sample)" with "(Managing director)" beneath it on S0, two names for one role. Proposal: give each item an accessible name "Finance Lead (sample), Finance lead"; use one role label from config everywhere (Managing director), with the data id only in the advisor's accounting detail.

**4.7 P3. S3 account options.** Account choices list the engine's five candidate accounts as radios, which is right. An ERP user will ask for "another account". The chart of accounts has about 25 accounts; a searchable "Other account" combobox after the radios, grouped by account type (expense, revenue, asset, liability), would cover it. Only if Otobong wants answers outside the engine's options (question 6).

### Concern 5: copy

**5.1 P1. Visible errors.**
- S4 receivables total, "Leaves out": "1 open credit notes". Plural rule missing for this string.
- S3 "VAT ID to fix", option "Enter the correct VAT id": effect reads "Validated against the EU VIES redacted." The scrubbing replaced a word in the fixture; the recording will show it. Fix the fixture scrub (the word was likely "service" or a URL) or override the effect text in config.
- S5 check "Bank transactions matched": "money out EUR -1,354.73". "Out" plus a minus sign is a double negative. Print the absolute amount after "money out".
- S0: "Owner (sample)" then "(Managing director)" in brackets under it: two brackets, two names.

**5.2 P1. Labels that mean something else to a finance user.**
- S1 "Amount loaded" for bank transactions is a net movement (see 2.3).
- S1 "Credit notes" are customer credit notes only; say "Credit notes to customers".
- S1 "Open balances per customer and supplier": a finance lead says "Open items" or "Who owes what". Proposal: "Open items: receivables and payables" as the heading, with the existing plain sentences ("Customers owe you", "You owe suppliers") as the two group headers. The advisor sees the same words; both groups understand them.
- S4 partner panel type reads "Customers" (plural) for one partner: "Customer".
- S3 / S4: unlabeled net versus gross (see 1.8).
- S9 "What needs you: questions above EUR 10,000": the managing director cannot answer them. "Large open questions (above EUR 10,000)" is accurate unless Otobong wants the MD to act (question 7).

**5.3 P2. Engine text where plain text belongs.** S2 rows and S3 headings use the engine's titles, which start with a document id and quote internal item codes ("ER-L00122-01409: 'Item 013' could belong to several expense accounts"). For the finance lead the row should lead with what and who ("Expense account for Supplier 018, invoice ER-L00122-01409"), with the engine title in the accounting detail. Keep engine titles for the advisor. Also "VAT id" and "VAT ID" are both used; settle on "VAT ID".

**5.4 P2. Buttons that do not say where they go.** S2 "Continue questions" while question 1 is open goes to question 2. Use "Next open question" once a question is selected; keep "Continue questions" on S1 and S2 with nothing selected. Sidebar "Can hand over" versus page badge "Ready": one word.

**5.5 P3. Account names.** Account labels come from the German chart of accounts ("6300 Sonstige betriebliche Aufwendungen") inside an English interface. Right for the advisor; the finance lead may want a short plain gloss from config ("Other operating expenses"). S4 accounting detail shows "Rule text" twice (booking rule and exchange-rate rule): label the second "Exchange rate rule".

**5.6 OK, keep.** "No amount on this question", "Not in the data", "EUR and USD are never added together", "Two questions on this record", the plain "Who decided" sentences, and "Handing over with open questions is allowed" are clear and finance-correct. "Skip for now" and "Save and next" are right.

**5.7 Watch, unconfirmed.** Once, after closing the S4 Sheet with Escape and opening the user menu, an empty S4 Sheet ("Where this number came from" with no body) stayed open with no `?trace=` in the URL. It may have been caused by the scripted Escape key event used in the walk; worth one manual check before recording.

## (d) Prioritised plan

The five-minute recording follows the finance lead: S1 What arrived, open one figure (S4), S2 Questions, answer two or three questions (S3), S5 Hand-over, S6 Sign off, S7 Signed. First fix what the camera will see on that path.

### First, for the recording

| # | Change | Screens | Impeccable command |
|---|---|---|---|
| 1 | Fix visible copy errors: credit notes plural, "VIES redacted", money out sign, Owner label, "Customers" singular, Continue versus Next | S0, S3, S4, S5 | `clarify` |
| 2 | Wide tables full width, no sideways scroll at 1440; merge the two confidence columns in Who decided | S1 | `layout` |
| 3 | One currency rule: row per currency, code in a column or header, never stacked in a cell; bank as Money in and Money out | S1, S4, S5 | `typeset` |
| 4 | Queue grouping with one key per level, group headers with count, amount and progress, collapse and expand all; id after colliding names | S2 | `layout` |
| 5 | Queue controls: partner combobox with search, groups and counts; type filter with counts; Group by separate from sort | S2 | `clarify` |
| 6 | Picker after "Assign to an invoice", "Choose a credit note", "Enter the correct VAT ID", or reword those options if the picker is cut | S3 | `harden` |
| 7 | Open items as two collapsible groups with subtotals and a partner balance; S4 partner panel with open items | S1, S4 | `layout` |
| 8 | Sticky table headers (fix the wrapper overflow) | all tables | `harden` |
| 9 | Name net and gross on the question and on records it touches | S3, S4 | `clarify` |

Items 1 to 3 and 9 are small and safe. Items 4, 5, 7 change structure and need Otobong's answer to questions 1 and 5 first. Item 6 is the largest; question 6 decides whether it is built or reworded.

### Next, for the advisor and the reviewers reading the code

| # | Change | Screens | Impeccable command |
|---|---|---|---|
| 10 | One `DataTable` pattern for long sets: paging at 50, row range, full total in the footer, sortable headers with `aria-sort` | S4 made-of, S5/S8 lists, S8 VAT | `harden` |
| 11 | VAT summary by month and rate, output and input VAT, per currency; per-invoice list as a month accordion | S8 | `distill` |
| 12 | Drop constant columns (review line, tax method, Can change VAT "No") into hints | S5, S8, S9 | `distill` |
| 13 | S8 section index and collapsible sections; engine decisions in two sub-groups | S8, S5 | `layout` |
| 14 | Payment status and paid/open amounts in the S4 invoice panel and open items | S4, S1 | `clarify` |
| 15 | Remember collapsible and accounting-detail state per user | S1, S4, S5, S8 | `harden` |
| 16 | Status filter in the queue | S2 | `clarify` |
| 17 | Compact row density for long tables, per role in config | S4, S8, S1 | `typeset` |
| 18 | Stacked tables and the combobox at tablet and phone width | S1, S2, S8 | `adapt` |
| 19 | Engine titles replaced by plain row titles for the finance lead; "VAT ID" spelling; exchange-rate rule label; account glosses | S2, S3, S4 | `polish` |
| 20 | Accessible names on the demo user menu items | sidebar | `polish` |

## (e) Questions for Otobong

1. **"Positions"**: open item positions (open invoices, credit notes and payments per partner), balance sheet positions (account balances by asset, liability, revenue, expense), or invoice line items? This review assumes open items.
2. **Payment status**: show the engine's own payment status per invoice (paid, partially paid, open, overpaid, open credit) in S4 and in open items? And "overdue": show it as the engine's label, or hide it in line with the "no overdue logic" decision?
3. **Account balances**: keep the trial balance out, or add one read-only account balance table (no months) for the advisor?
4. **VAT summary**: add a month by rate summary (output and input VAT) above the advisor's per-invoice list?
5. **Queue grouping**: type first then partner, or partner first with single-question partners folded into one group? (The O2 decision says partner; the real data makes that a long run of one-row groups.)
6. **Second-step answers**: build pickers for "assign to an invoice", "choose a credit note", "enter the VAT ID" (and allow "other account" on account choices), or reword those options so the app records only the intent?
7. **Managing director**: can they act on "What needs you", or should it read "Large open questions"? Add a five-row largest receivables and payables list?
8. **Remembering UI state**: may open and closed sections and the accounting-detail choice be remembered in the browser (UI state only, answers stay on the server)?
9. **Density**: a compact row height for the advisor's long tables, set per role in config?
