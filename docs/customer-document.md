# Customer document: Nordlicht Werkzeuge GmbH

Draft for Otobong to edit and own. Written before the build. Every figure is copied from `docs/data-findings-checklist.md`, which cites `profile/findings.txt`; the comment after each figure names the line that holds it. Placeholders: `[OPEN: ...]` marks a product decision Otobong has not made yet, `[QUOTE: ...]` marks a quote Otobong writes. On 2026-11-30 the `[OPEN: ...]` placeholders were replaced with the decisions since recorded in `docs/decisions.md`; none is left.

## Press release

### Nordlicht Werkzeuge can open every figure in its migrated books down to the export row it came from

The migration engine has run. The finance lead now checks what arrived, answers the 168 <!-- [expected.e8] --> questions only the company can answer, and hands the books to the tax advisor.

Nordlicht Werkzeuge GmbH has moved its accounting history to a new system. The engine read the old exports, booked 1,770 <!-- [summary.q2] --> invoices, matched 1,329 <!-- [expected.e6] --> of 1,362 <!-- [expected.e6] --> bank transactions and listed what it could not decide alone. From today the finance lead reviews that result before anyone relies on it.

### The problem

In most migrations the books arrive somewhere the customer cannot see. Totals appear and cannot be opened. The company's own questions sit in an export or an e-mail thread, unsorted, with no sign of which ones carry money. The finance lead, who is not an accountant, still signs for every number.

### How it works

**See the books arrive.** The first login shows what loaded, what did not, and how sure the engine is about each part. Four loads ran. One of them, load-03, timed out while matching payments after 811 <!-- [expected.e12] --> rows. It booked nothing, no record points at it, and load-04 ran the same work again and succeeded. The first screen says this in one line; the load history with the error is one click down.

**Decide what only you can decide.** The 168 questions differ in weight. Of the 164 <!-- [decisions.q5] --> that carry an amount, 51 <!-- [decisions.q5] --> hold 80 % <!-- [decisions.q5] --> of the money, and 24 <!-- [decisions.q5] --> are rounding differences of 0.01 <!-- [decisions.q5] --> each. The finance lead works through them grouped by partner, with the groups that carry the most money first. Suggestions can be accepted in bulk, except where the answer can change VAT or the amount is above a limit the company sets; each bulk action is recorded. Each question shows the engine's suggestion where there is one, the amount, and what the answer changes.

**Open any number.** Every invoice, bank transaction and partner record carries its source: export file, row and load <!-- [invoices.q5] -->. A record opens to its postings, its earlier versions and the row it came from. Each USD invoice shows the exchange rate and rate date used to book it in EUR; all 55 <!-- [invoices.q6] --> have them.

**Hand over.** The tax advisor gets the books and the trail behind each figure, read only, with the questions still open listed by amount. The finance lead signs off alone, after the hand-over. The tax advisor gets the signed version, read only, and can send a question back as a note on any figure; the note is listed on the signed version and the books stay signed.

### Who sees what

The customer's setup names three roles <!-- [summary.q3] -->:

- The finance lead sees everything, runs the review and answers the questions.
- The tax advisor sees the books and where each figure came from, read only.
- The managing director sees an overview: did the move work, and does anything need them? Nordlicht's own data calls this role "owner". Role names, like every word on screen, are set per customer in configuration.

The finance lead and the tax advisor see bank details, names and e-mail addresses, masked until opened. The managing director sees the overview with no personal data, plus the questions above an amount the company sets.

> [QUOTE: Otobong to write, from finance lead]

> [QUOTE: Otobong to write, from tax advisor]

### Getting started

The finance lead signs in, starts with what loaded, and works through the questions. The tax advisor and the managing director look at the same books in their own views. In this version each person picks their name from the users set up for the company, clearly marked as a demo; sign-in per person is not built yet.

## FAQ

### Finance lead

**What happened with the failed load? Is anything in the books twice, or missing?**
Nothing from the failed load is in the books. Load-03 stopped after 811 <!-- [expected.e12] --> rows and booked nothing; no invoice, bank transaction, partner or version history entry points at it <!-- [expected.e12] [summary.x1] -->. Load-04 retried it and succeeded. Separately, the engine removed 72 <!-- [expected.e2] --> duplicate rows from the exports. It counted them but did not list them, so they cannot be shown one by one.

**Why is this number different from my old system?**
Check open receivables first. The summary figure, EUR 5,216,558.36 <!-- [expected.e11] -->, covers EUR invoices only. It leaves out the 40 <!-- [expected.e11] [extra.n6] --> open credit notes (EUR 560,940.33 <!-- [expected.e11] [extra.n6] -->) and the open USD invoices. Next, 17 <!-- [expected.e4] --> invoices were corrected in a later export, and both versions are kept. Your old system's reports are not in the migration output, so that comparison stays with you.

**Which questions first, and how much money is behind them?**
EUR 1,089,096.15 <!-- [decisions.q2] --> sits behind the 164 questions that carry an amount. The 89 <!-- [decisions.q5] --> account questions on supplier invoices hold EUR 1,072,073.53 <!-- [decisions.q5] --> of it; the 24 rounding differences together hold 0.24 <!-- [decisions.q5] -->. The questions are grouped by partner, with the groups that carry the most money first. Bulk accept is blocked for any answer that can change VAT and for amounts above a limit the company sets.

**Who decided this, and how sure was it?**
Every booking shows whether a rule or a model chose its account, and every payment match shows whether a rule or an approximate reference made it. Rule decisions all carry a confidence of 1.0 <!-- [invoices.q3] -->. Model bookings below the 0.80 line became questions for you, 89 <!-- [invoices.q3] --> of them. Two groups were never sent for review: 123 <!-- [invoices.q3] --> model bookings at 0.80 or above, and 166 <!-- [invoices.q2] [bank.q2] --> payments matched on an approximate reference. No decision in the data was made by a person <!-- [invoices.q2] -->. They get no extra review step: the hand-over lists them for the tax advisor with how sure each one is, and the sign-off names them.

**If I pick an option, what changes? Can I undo it?**
Each question shows the amount and the records it touches. No question refers to another, but 4 <!-- [decisions.q3] --> invoices carry two questions each, so one answer can touch a record another question also touches. The account questions move a cost between expense accounts and change no VAT <!-- [decisions.q4] -->. Every answer is saved as a new version with who, role and time. Undo goes back to the previous version, for one question or a whole bulk action.

**Does the bank side match my bank statement?**
1,329 <!-- [expected.e6] --> of 1,362 <!-- [expected.e6] --> transactions are matched. Each of the 33 <!-- [expected.e6] --> unmatched has a question: 25 incoming (EUR 14,457.20) and 8 outgoing (EUR -2,385.17) <!-- [bank.q1] -->. The migration output holds no statement balance, so the bank's closing balance cannot be compared here.

### Tax advisor

**Can I trace a figure to its source?**
Yes, from the posting to the invoice, its versions, and the export file, row and load. Every invoice's postings balance, and debits equal credits at EUR 24,929,183.08 <!-- [summary.q1] --> across 5,123 <!-- [summary.q1] --> posting lines. Bank fees and bank movements carry no postings, so they sit outside that check <!-- [summary.q1] -->.

**Which open questions can change VAT?**
By the rule in our findings script, 25 <!-- [decisions.q4] -->: the 24 rounding differences and 1 partner with no country, who has 12 <!-- [extra.n10] --> sales invoices with VAT charged. All 89 account questions are supplier invoices at 19 % VAT where every option is an expense account <!-- [decisions.q4] -->.

**Which exchange rate and date were used?**
Each of the 55 USD invoices stores its rate and rate date, with the rule "ECB-style reference rate of the invoice date; previous business day when none was published" <!-- [invoices.q6] -->. 9 <!-- [invoices.q4] --> used an earlier day.

**Do credit notes point to the invoice they correct?**
No. None of the 40 credit notes references an invoice, and all of them are open <!-- [invoices.q7] -->.

**Who stands behind each decision?**
No booking in the data names a person <!-- [invoices.q2] -->. Every answer made in this review is saved as a version with the user, role and time, and kept outside the code.

**What is not in here?**
VAT returns already filed from the old system, opening balances from the old system, original invoice documents (the export row is the deepest source), bank statement balances, and the list of the 72 removed duplicate rows. None of these is in the migration output.

### Managing director

**Did the move work?**
The books balance, and every record has a source. It is not finished: 168 <!-- [expected.e8] --> questions are open, with EUR 1,089,096.15 <!-- [decisions.q2] --> behind them. The finance lead signs off after handing the books to the tax advisor; the signed version lists what was still open.

**Does anything need me?**
Questions above an amount the company sets in its configuration reach your overview, next to receivables, payables and the bank match. The data names three roles and what each can see <!-- [summary.q3] -->.

**Who can see our bank details and our customers' contact details?**
The data holds names, e-mail addresses and bank account numbers. The finance lead and the tax advisor see them masked until opened, and each opening is recorded. The managing director's overview never receives them.
