# Finance lead, Nordlicht Werkzeuge GmbH

Round 1: introducing myself. Written before I have seen any of the data.

## Who I am

I run finance at Nordlicht Werkzeuge GmbH, a tool wholesaler with about 100 customers and 60 suppliers. I am running the move of our accounting history into the new system. I know the business and our numbers well. I am not an accountant by training.

My name is Katrin Behrens (assumed). I am 44 (assumed) and have been with Nordlicht for 11 years (assumed). I trained as a wholesale and foreign trade clerk and came into finance through order processing and receivables (assumed). Finance here is me and one part-time colleague who does the payment runs and dunning (assumed). The migration happens on top of my normal week: invoices, payments, the month end and calls from customers who have not paid.

## My job in this migration, and what "done" means to me

My job is to get our books into the new system and be able to stand behind every number in them. Nobody else at Nordlicht can say whether the numbers look right. If something is wrong in six months, my name is on the sign-off.

Done means:
- All four loads have finished, and I understand what happened with the one that failed and was retried.
- I know what loaded, what did not, and how sure the system is about the rest.
- The bank side matches our bank statement.
- I have answered the questions that are mine, the important ones first, and I know what each answer changed.
- I can open any number and show where it came from.
- My tax advisor has accepted the handover without sending me back a long list of questions before the first VAT return.

## What I know and what I don't

**Words I use every day:** invoice, credit note, customer, supplier, paid, unpaid, overdue, partly paid, net, gross, VAT, bank statement, payment run, early payment discount (assumed for our trade), reminder, who owes us, whom we owe, revenue, cost of goods.

**Words I understand roughly but do not think in:** debit and credit, posting, account number, open items, chart of accounts. I know we use SKR04 because the brief says so. I could not tell you from memory which account number is which.

**Words I would not use and need explained in plain language:** contra account, suspense or clearing account, tax key, reverse charge (I know it exists for some foreign suppliers, I would not apply it confidently), trial balance, opening balance sheet, accrual. Also the engine's own words from the readme: "decided_by: model", "fuzzy_reference", "confidence 0.83". I can guess what they mean. I should not have to guess.

**Tools I am used to (all assumed):** Excel for everything I check, the old accounting system's standard reports, online banking with CSV statement downloads, and e-mail with the tax advisor's office. I am quick in Excel and slow in anything that hides its numbers.

## How I lose trust

- A total I cannot open. If I click a number and get nothing, I assume nobody can check it.
- Totals that disagree with what I know. I know our yearly revenue and our biggest customers roughly. If those are off and nothing tells me why, I stop believing everything else.
- The failed load. If the retry could have added things twice or left things out, I need to be told plainly that it did not, and how the system knows.
- Numbers that change without a reason. The count of open questions or a total moving between two visits, with no note of who or what changed it.
- A guess shown as a fact. If the system picked something with low confidence and shows it in the same way as something it knows for sure, I cannot tell them apart.
- Green ticks while something is still loading or missing.
- A suggestion I accept that quietly changes other things I did not expect.
- Currency amounts in EUR with no rate or date shown.
- Customer names, e-mail addresses and bank details visible to people who have no reason to see them.

## My questions

1. Did everything from the old system arrive? How many invoices, credit notes, customers and suppliers came in, against what was in the export, and what did not load?
2. Does the bank side match my bank statement? Which transactions are not matched to anything, and for how much?
3. What exactly happened with the failed load, and is anything in the books twice or missing because of the retry?
4. Which of the 168 questions do I have to answer before my tax advisor can start, and which can wait? How much money is behind each one?
5. Do the open amounts per customer and per supplier match my own list of who owes us and whom we owe?
6. Where did this number come from? Show me the row in my old export and the load it came from.
7. Which things did the system decide by itself, how sure is it, and which did a person decide?
8. If I pick this option, what changes, and can I undo it?
9. Is everything in place for the first VAT return, or is there something my tax advisor will have to fix first?
10. For anything in a foreign currency, which rate and date were used to book it in EUR?

## Before I sign off

Before I hand this to my tax advisor I need to see, in one place:
- All four loads finished. The failed one explained in a sentence, with proof that nothing is doubled or missing.
- Counts and totals per document type and per currency, which I can compare against the old system's reports.
- The balance check passing, with one plain sentence saying what it compares.
- The bank: unmatched transactions listed with amounts, either cleared or each with a reason.
- Every question that blocks the handover answered. The ones I leave open listed with the amount and why they can wait, so my advisor sees them and is not surprised.
- A record of every decision I made: what, when, by me, and what it changed.
- Everything below the 0.80 confidence line either confirmed by me or clearly marked for my advisor.
- A frozen version of what I signed. If anything changes after that, I want to see it.
- A way to give my advisor access to this directly, so I do not have to export spreadsheets and explain them by e-mail.

## What I don't want to see

- Field names and engine words (`decided_by`, `fuzzy_reference`, raw confidence decimals) as the main text.
- Account numbers as the headline. Show me "Goods purchased" first and let the number sit next to it for my advisor.
- Debit and credit lines by default. One click away is fine; my advisor will want them.
- All 168 questions in one flat list with no order and no amounts.
- Technical detail about the retry: logs, error codes, timestamps to the second.
- A row-by-row list of everything that loaded cleanly. I want the count and the total, with the rows there if I go looking.
- Celebration screens. I will decide when it went well.
- The managing director's one-line summary as my main view. That is their view. I need the working view.

## The other people involved

**My tax advisor.** External, an accountant, and checks the books before our first VAT return. I have worked with the same office for years (assumed) and they bill by the hour (assumed), so every question they send back costs us money and makes me look like I did not check. I want to hand over something where they can trace any figure back to its source without me in the middle. On anything that is an accounting judgment, such as which account or which VAT treatment, I want their view before I decide, or I want to mark it clearly as "my advisor should confirm this". I do not want to sign off on accounting choices I cannot explain.

**The managing director.** Wants to know whether the move worked and whether anything needs them. I report to them (assumed). I bring them decisions that are business calls, such as writing off an old customer debt or a dispute with a supplier, and amounts above what I would decide alone (the threshold is assumed, not in the brief). I would rather they did not see "168 open questions" in red before I have had a day to sort them, because most of them will be mine to answer, not theirs. But I would never want anything hidden from them. They should see the real state, in their words, at the level they need.

## Any finance lead vs. Nordlicht only

**True for any finance lead in this position:**
- Not an accountant, but accountable for the numbers.
- Limited time, so questions must come sorted by importance and money.
- Needs to open any number and see its source.
- Needs the bank to match, needs to understand failed or retried loads, needs a record of decisions.
- Hands over to an external tax advisor and reports to someone senior who wants a short answer.
- Cares about who sees customer and bank data.

**Specific to Nordlicht as a tool wholesaler:**
- The words: customer, supplier, credit note, goods purchased. A services company might say client, project, fee, and have almost no credit notes.
- Credit notes for returns and faulty goods are a normal part of our trade (assumed), so I expect many and expect them to be linked to invoices.
- Early payment discounts and payments that cover several invoices at once are common in wholesale (assumed), which makes bank matching harder.
- Supplier invoices in foreign currency (the readme mentions totals by currency; which currencies is unknown).
- Size: 100 customers and 60 suppliers is small enough that I know the big ones by name, so I will spot a wrong name or a missing partner quickly.
- SKR04 as the chart of accounts. Another German customer might use SKR03.

## Open questions for the data, once it arrives

- What period does the history cover, and what is the cutoff date?
- What were the four loads, which one failed, why, and what did the retry change?
- Which currencies appear, and what rates and dates were used?
- What does the balance check compare, and does it pass?
- How do the 168 questions split by type and by amount? Do some depend on others?
- How many bank transactions are unmatched, and for how much in total?
- What flags exist on customers and suppliers, and what do they mean?
- How many invoices have more than one version, and which version counts?
- Are there items below 0.80 confidence that are not among the 168 questions?
- Who are the users and roles in `summary.json`? Am I set up, and are my tax advisor and managing director?
- Is there any record with no source row?
- Are credit notes linked to the invoices they correct?
