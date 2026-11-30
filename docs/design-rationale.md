# Design rationale

Every figure is copied from `profile/findings.txt`; the comment after it names the line tag. Decisions come from `docs/decisions.md` (the later entry wins where two disagree). Many reasons are recorded there as "not stated"; where this document argues for a choice, it argues from the findings and the trade-off, not from a reason recorded at the time. Most of this text was drafted by agents (see `docs/agent-log.md`).

## The journey

The finance lead is not an accountant, but signs for every number. The journey is built around one question: when can they trust the result enough to hand it on?

1. **Start** (S0). What this is, and one row per person with what they do here. One click enters. It stands in for sign-in and says it is a demo.
2. **See what arrived** (S1). A Summary tab that answers six plain questions, and a Details tab with what loaded, what did not, how sure the engine is, money totals per type and currency, open items, months covered.
3. **Answer the questions** (S2 list, S3 answer). The engine left 168 <!-- [expected.e8] --> open questions. Grouped by partner, groups ordered by money at stake.
4. **Open any figure** (S4, the source panel). From any screen, a figure opens to its postings, earlier versions and the export file, row and load.
5. **Hand over** (S5). A check of what is done, what is still open, and what this product could not check.
6. **Sign off** (S6), then **signed** (S7). Only after hand-over. The finance lead signs alone; the books freeze.

The tax advisor (S8) gets the signed, read-only books with the trail and a journal export, and can leave a note on any figure. The managing director (S9) gets one page: did the move work, and does anything need them.

## Key screens and why they look this way

**S1 What arrived.** One plain line on top says one load failed, nothing was booked, and the retry succeeded; the load history with the error is one click down. In the data, load-03 stopped after 811 <!-- [expected.e12] --> rows, booked nothing, and load-04 retried it <!-- [expected.e12] -->. A finance lead who sees "failed" anywhere needs the answer to "is anything missing or in twice" before anything else, so the answer sits where the word does. Totals are one row per kind and currency, never stacked in a cell, because the engine's own open receivables figure (EUR 5,216,558.36 <!-- [expected.e11] -->) covers EUR invoices only and leaves out the 40 <!-- [extra.n6] --> open credit notes (EUR 560,940.33 <!-- [extra.n6] -->). Invoices minus credit notes gives 4,655,618.03 <!-- [extra.n6] -->; the app also takes off overpayments. Showing one total would hide that gap.

The Summary tab came from the first run on the full data: the screen listed contents and left the reader to find the verdict. Each row is a question someone asks on the first day (did everything arrive, did anything go wrong, do the books balance, do the payments match, how sure is the system, what is left for you), one answer and a status word. It is not all green, and it says what it cannot check: opening balances and the old system's own totals. The finance lead starts on Summary; the tax advisor starts on Details. Open items show the steps from open invoices to the balance, because the screen could not be reconciled with the engine's figure without them.

**S2 Questions.** Grouped by partner, groups ordered by the money at stake. The money is concentrated: of the 164 <!-- [decisions.q5] --> questions with an amount, 51 <!-- [decisions.q5] --> carry 80 % of it, and 24 <!-- [decisions.q5] --> are rounding differences of 0.01 each. 16 partners with more than one question hold 105 of them <!-- [decisions.q3] -->. Grouping by partner lets the finance lead answer as they think about the business ("what is going on with this supplier"), and the money order puts the 51 near the top. Each group header shows count, amount and progress; groups collapse. The cost of partner first: a single large question can sit below a partner with many smaller ones. The list can be regrouped.

**Bulk accept.** Suggestions can be accepted in bulk, blocked for anything that can change VAT and for anything above an amount in the customer config (placeholder EUR 1,000). By the findings rule, 25 <!-- [decisions.q4] --> questions can change VAT: the 24 rounding differences and 1 partner with no country <!-- [decisions.q4] -->. Every bulk action is recorded and can be undone as one step (the button was missing until a run through the whole journey on 2026-11-30 found it). 168 one-by-one answers would push people to click through; a bulk accept without limits would let VAT change unread. The limits keep both risks visible.

**S3 Answer.** Each question says what the answer changes, for every question type, and names net and gross. Some answers need a second choice (which invoice, which credit note, the correct VAT ID); those get a picker, and the server refuses the answer without it. 4 <!-- [decisions.q3] --> invoices carry two questions each, so the effect view shows the records an answer touches. Every save appends a version (who, role, time, old and new answer); undo goes back one version.

**S4 Source panel.** A slide-out, so the finance lead never loses their place in the list. It leads with the amount, what it is built from, who decided and how sure. The finance lead sees a band word; the value sits in accounting detail for the advisor. No decision in the data was made by a person <!-- [invoices.q2] -->, so "who decided" means rule, model or approximate reference. Each of the 55 <!-- [invoices.q6] --> USD invoices shows its rate and rate date.

**S5 Hand-over and S6 Sign-off.** Two groups were never sent for review by the engine: 123 <!-- [invoices.q3] --> model bookings at 0.80 or above and 166 <!-- [invoices.q2] --> payments matched on an approximate reference. They get no extra step for the finance lead. They are listed for the advisor with how sure each one is, and the sign-off dialog names them. A "Not checked here" list says what the migration output does not hold: filed VAT returns, opening balances, original documents, the list of 72 <!-- [expected.e2] --> removed duplicate rows. The finance lead signs alone, which fits the brief: the advisor is external and read-only. The advisor's route back is a note on a figure.

**S8 Advisor.** Read-only books, VAT amount, rate and month on postings, account balances, open items per partner, and a CSV journal export. The advisor can send a question back as a note on a figure; on a signed version the note is listed and the books stay signed.

**S9 Managing director.** One sentence on whether the move worked, what needs them (questions above an amount in config, placeholder EUR 10,000), and one table in the Summary tab's style: did everything arrive, do the books balance, what customers owe, what is owed to suppliers, do the payments match, how far are the questions. No personal data, no partner names, and no line about a failed load that was redone; the managing director persona did not want it. An earlier version showed account totals by type. They add up invoice postings only, so paid invoices still counted as assets and revenue carried a minus sign; they were removed.

## Who sees what

The data names three roles and what each may see <!-- [summary.q3] -->. Finance lead and tax advisor see bank details, names and e-mail addresses, masked until opened; each reveal is recorded. The managing director never receives them, nor partner names: the local server masks or drops fields per role before sending, and replaces known partner names inside free text with the partner id (a name spelled differently from the partner list is not caught), so this does not depend on hiding things in the screens. The role switch is a demo and is not authentication (see `docs/left-out.md`).

## Tried and rejected

- **shadcn/ui stone as the look.** Chosen on 2026-11-28 and built. On 2026-11-29 the queue screen was drawn in both looks on the canvas, and the app moved to Otobong's GInspired design system: a decided type scale, 44 px targets, focus rings and chip states. Its weaker fit for dense tables is handled in `src/ginspired.custom.css`, where each override is logged. IBM Plex was replaced by an openly licensed twin of Google Sans, self-hosted, because GInspired's stylesheet loads its font from Google at runtime, which the project rules forbid.
- **A hi-fi canvas round.** Skipped to build from the approved wireframes; about 11 % of the weekly usage was left.
- **Own login, or a shared read-only link, for advisor and managing director.** All three options were drawn. A shared link records a role, not a name, which breaks "who answered this and when".
- **A review step for the bookings the engine never sent for review.** Rejected in favour of listing them for the advisor.
- **Sign-off by finance lead, then advisor accepts or returns.** Rejected for sign-off by the finance lead alone.
- **Answers kept in the browser.** Rejected. Answers go to a JSON file at a path in the customer config, beside the data, outside the repository, written by the app's local server.
- **A "Which VAT code" question, a "Retry load" button, and "Ready." with questions open.** Drawn in the first wireframes, removed after the persona review: no such question type exists, this app cannot re-run a load, and "Ready" contradicted the open checks.
- **Showing "overdue".** The engine's payment status is shown, but "overdue" shows as open with a note: the data has no single reference date that explains it.
- **The Impeccable critique and the layout review.** The first build read as "unreadable and bare" (Otobong). Five priority issues were fixed (currency taken from the linked invoice when the engine's label disagrees; a calmer queue; an owner view that answers "did it work"; sign-off visible in navigation; stacked rows at phone width), then one shell: a sticky 64 px top bar, one role switch at top right, a 256 px sidebar, content up to 1200 px.

## How a new customer gets their own version

A new customer is a new folder, `customers/<id>/config.json`, validated against `customers/config.schema.json` at start-up. No code is copied. The config holds the company name, locale, users and roles (label, screens, capabilities, which personal fields to show, mask or hide), thresholds (review line, confidence bands, bulk limit, managing director amount), the rule for which question types can change VAT, the ranking, the brand color, any word on screen, the data path and the answers path. A role's sentence on the start page is one line of config (`purpose`). `customers/brandt-voss/` is the second example: a different business with its own words, roles and color, loaded by `tests/screens/s5-s9/second-customer.test.tsx`. The steps are in `docs/new-customer.md`.

The business values in the first customer's config (bulk limit EUR 1,000, managing director list from EUR 10,000, confidence bands at 0.95, 0.80 and 0.50, VAT accounts 1406, 3801 and 3806) are placeholders the customer sets, not rules we know to be right.
