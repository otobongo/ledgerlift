# Customer document: Nordlicht Werkzeuge GmbH

Written before the build and first committed on 2026-11-28, ahead of any front-end code; shortened to two pages on 2026-11-30. Every figure comes from `profile/findings.txt`; the comment after it names the line.

## Press release

### Nordlicht Werkzeuge can open every figure in its migrated books down to the export row it came from

Nordlicht Werkzeuge GmbH has moved its accounting history to a new system. The engine booked 1,770 <!-- [summary.q2] --> invoices, matched 1,329 <!-- [expected.e6] --> of 1,362 <!-- [expected.e6] --> bank transactions and listed 168 <!-- [expected.e8] --> questions it could not decide alone. From today the finance lead reviews that result before anyone relies on it.

**The problem.** In most migrations the books arrive somewhere the customer cannot see. Totals cannot be opened. The company's own questions sit in an export or an e-mail thread, unsorted, with no sign of which ones carry money. The finance lead, who is not an accountant, still signs for every number.

**See the books arrive.** The first screen answers plain questions: did everything arrive, did anything go wrong, do the books balance, how sure is the system. Four loads ran. Load-03 timed out after 811 <!-- [expected.e12] --> rows and booked nothing; load-04 ran the same work again and succeeded.

**Decide what only you can decide.** Of the 164 <!-- [decisions.q5] --> questions with an amount, 51 <!-- [decisions.q5] --> hold 80 % <!-- [decisions.q5] --> of the money and 24 <!-- [decisions.q5] --> are rounding differences of 0.01 <!-- [decisions.q5] -->. They are grouped by partner, most money first. Suggestions can be accepted in bulk, except where the answer can change VAT or the amount is above a limit the company sets. Each question shows what the answer changes.

**Open any number.** Every invoice, bank transaction and partner carries its export file, row and load <!-- [invoices.q5] -->. A figure opens to its postings, its earlier versions and that row.

**Hand over.** The tax advisor gets the books and the trail behind each figure, read only. The finance lead then signs off alone. The advisor can attach a note to any figure, also after sign-off; the books stay signed.

**Who sees what.** The finance lead sees everything and answers. The tax advisor reads and traces. Both see bank and contact details masked until opened, and each opening is recorded. The managing director sees whether the move worked and what needs them, with no names, contact or bank details. Roles and every word on screen are set per customer in configuration.

## FAQ: finance lead

**Is anything in the books twice, or missing, after the failed load?**
Nothing from load-03 is in the books: no invoice, bank transaction, partner or version points at it <!-- [expected.e12] [summary.x1] -->. Separately, the engine removed 72 <!-- [expected.e2] --> duplicate rows. It counted them and did not list them, so they cannot be shown one by one.

**Why is receivables different from the engine's figure?**
The engine's EUR 5,216,558.36 <!-- [expected.e11] --> covers EUR invoices only. It leaves out 40 <!-- [extra.n6] --> open credit notes (EUR 560,940.33 <!-- [extra.n6] -->) and the USD invoices. The app shows the steps. Your old system's reports are not in the migration output, so that comparison stays with you.

**How much money is behind the questions?**
EUR 1,089,096.15 <!-- [decisions.q2] --> behind the 164 that carry an amount. The 89 <!-- [decisions.q5] --> account questions hold EUR 1,072,073.53 <!-- [decisions.q5] --> of it.

**Who decided, and how sure was it?**
A rule or a model chose each account. Model bookings below 0.80 became questions, 89 <!-- [invoices.q3] --> of them. Two groups were never sent for review: 123 <!-- [invoices.q3] --> model bookings at 0.80 or above and 166 <!-- [invoices.q2] [bank.q2] --> payments matched on an approximate reference. The hand-over lists them and the sign-off names them.

**Can I undo an answer?**
Yes, one question or a whole bulk action, until sign-off. Every answer is saved as a version with user, role and time.

## FAQ: tax advisor

**Can I trace a figure to its source?**
Yes, from the posting to the invoice, its versions, and the export file, row and load. Debits equal credits at EUR 24,929,183.08 <!-- [summary.q1] --> across 5,123 <!-- [summary.q1] --> posting lines. Bank movements carry no postings, so they sit outside that check <!-- [summary.q1] -->.

**Which open questions can change VAT?**
By the rule in our findings script, 25 <!-- [decisions.q4] -->: the 24 rounding differences and 1 partner with no country. All 89 account questions are supplier invoices at 19 % VAT where every option is an expense account <!-- [decisions.q4] -->.

**Which exchange rate was used?**
Each of the 55 <!-- [invoices.q6] --> USD invoices stores its rate and rate date. 9 <!-- [invoices.q4] --> used an earlier day.

**What is not in here?**
VAT returns already filed, opening balances, original documents, bank statement balances and the list of the 72 removed rows. None is in the migration output. No credit note references the invoice it corrects <!-- [invoices.q7] -->.

## FAQ: managing director

**Did the move work, and does anything need me?**
The books balance and every record has a source. It is not finished while questions are open. Questions above an amount the company sets reach your overview.

**Who can see our customers' details?**
Your view never receives names, contact or bank details. In this version each person picks their name from a list, marked as a demo; sign-in per person is not built.
