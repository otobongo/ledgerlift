# Wireframe review, finance lead (round 2)

I read all ten boards and the data findings. Boards are named by file (S1-Arrival and so on). Figures I quote come from `docs/data-findings-checklist.md`, with its tags.

## 1. My questions and sign-off items against the boards

| # | Item | Status | Where | Why, in one line |
|---|---|---|---|---|
| Q1 | Did everything arrive, what did not load | Covered | S1-Arrival, table "What came in" (Read / Loaded / Not loaded) | Counts per kind with a note for duplicates and two-version invoices. |
| Q2a | Unmatched bank transactions and their amount | Partly | S1-Arrival, Bank row; S5-Handover, check "Bank transactions" | Counts only. "Open the unmatched" leads to a list that is not drawn, and no amount sits on the line. |
| Q2b | Bank side equals my bank statement | Not in the data | none | No statement or account balance exists in the data `[bank.q1]`. Fine, but nothing on screen says so. |
| Q3 | The failed load, nothing doubled or missing | Partly | S1-Arrival, status sentence and "Load history"; states strip: load failed, retried | Says "booked nothing" and "redid". It does not say how the system knows nothing is doubled. |
| Q4 | Which of the questions come first, how much money | Partly | S2-Queue, group rows with amounts, "Grouped by partner, most money first" | Order and money are there. Nothing marks which must be answered before the advisor starts. |
| Q5 | Open amounts per customer and supplier vs my list | Not covered | S4-Source, state "A total: made of, leaves out" | The state is right, but no screen carries such a total or a per-partner open balance, so there is no way in. |
| Q6 | Where did this number come from | Covered | S4-Source, "Where it came from" (file, row, load) | One panel from any figure. Duplicates get an honest "Not in the data" state. |
| Q7 | What the system decided, how sure, what a person decided | Covered | S1-Arrival, "Who decided and how sure"; S4-Source, top block | Rule, model, approximate match, with the 0.80 line. Person names appear from now on, after my answers. |
| Q8 | What changes if I pick this, can I undo | Partly | S2-Queue / S3, "What this changes"; states: Saved with who and when, Undo | Drawn for the account choice only. The other seven question types show a placeholder. |
| Q9a | Anything that could change VAT before the first return | Not covered | S5-Handover, check table | No check mentions VAT. Only a "Can change VAT" tag on single questions. |
| Q9b | VAT vs returns already filed | Not in the data | none | Filed figures are not in the data. Correctly left out. |
| Q10 | Rate and date for foreign currency | Covered | S4-Source, "Foreign currency", accounting block "Rate" | Rate sits one click down, and the plain sentence names the date only. |
| S-1 | All loads finished, failed one in a sentence, with proof | Partly | S1-Arrival; S5-Handover "Loads finished" | Sentence yes. Proof no (see Q3). |
| S-2 | Counts and totals per document type and currency | Partly | S1-Arrival "What came in" | Counts only. No amounts, no currency split. USD shows up only on S8. |
| S-3 | Balance check, one sentence on what it compares | Partly | S1-Arrival, "Books balance"; S5-Handover | Shows two amounts and "Balanced". It does not say what is in the check or what is outside it. |
| S-4 | Unmatched bank items listed with amount, cleared or reasoned | Partly | S5-Handover, "Open the unmatched" | Link only. Attention does not block. |
| S-5 | Blocking questions answered, the rest listed with amount and why they can wait | Partly | S5-Handover; S6-Signoff "Still open"; S7-Signed list | Amounts and a VAT tag yes. "Why they can wait" no, and nothing defines blocking. |
| S-6 | Record of every decision: what, when, who, effect | Partly | S2-Queue states: Saved, versions, bulk action; S6 "Changed since hand-over" | Per question and since hand-over only. No single log. "Who" depends on open O7. |
| S-7 | Everything below 0.80 confirmed or marked for the advisor | Covered | S2-Queue, open items; S7 "Still open when it was signed"; S8 open questions | Below-0.80 items are the questions. Unanswered ones travel to the advisor with amounts. |
| S-8 | Frozen signed version, changes after it visible | Covered | S6-Signoff, S7-Signed (version select, "Changed after sign-off") | The strongest part of the set. |
| S-9 | Advisor access without my spreadsheets | Partly | S0-Access options A, B, C; S5 "Send access again" | Depends on O7. Option C is demo only. |

Counts: Covered 6, Partly 11, Not covered 2, Not in the data 2.

## 2. What I cannot answer from these screens

1. **What the books add up to, and per currency.** S1-Arrival "What came in" has counts and no amounts. I cannot hold it against my old system's reports. S4-Source "A total" state would help, but no screen leads to a total. I would assume the totals are not checkable. Next, I would export from the old system myself and compare by hand. That is the Excel work I came here to avoid.
2. **Whether the retry is safe.** S1-Arrival sentence and "Load history" say booked nothing and redone. They stop short of how anyone knows. They also say "stopped at row [ROW]", while the engine's own error text speaks of a matching step timing out `[expected.e12]`. I would read the row as the place the data is damaged. Next, I would ask Agent F what is checked, because the screen will not tell me.
3. **What the bank looks like in money.** S5-Handover, row "Bank transactions" reads Attention with counts. Attention does not block, so I would take it as fine. Per the findings there are 33 unmatched, with a total in and a total out `[bank.q1]`. I need those amounts on the line before I hand over. Next, I would open "Open the unmatched", which is not drawn.
4. **Which questions I must answer before handing over.** S2-Queue groups by money. S5-Handover says "Handing over with open questions is allowed", and blocks only on a running load or an unbalanced book. I would decide the line myself, with no guide. The "Can change VAT" tag (S2, S7, S8) makes it worse. By the findings, the tag falls on 25 items, 24 of them rounding cents `[decisions.q4]`. I would read the tag as the important ones. The 89 classification items carry the money and no tag. Next, I would sort by amount and ignore the tag.
5. **What I am confirming when I sign.** S6-Signoff dialog lists changed answers and open questions. It does not list the model bookings and approximate matches nobody reviewed, 123 and 166 per the findings `[invoices.q3]` `[bank.q2]`. S1 and S5 call them "not sent for review" and give me no action. I would sign "complete as far as I know" with a block of guesses I never touched. Next, I would open the S5 list before signing and count how many are mine to worry about.

Smaller: S4-Source "Versions" shows booked v1 and latest v2 "with no verdict". For 6 invoices the booked one is not the latest `[invoices.q4]`, so I would see two amounts and not know which my books use. S8-Advisor "Books" has a USD debit and credit row. The data books everything in EUR `[invoices.q1]`, so I cannot say what that row holds.

## 3. What I did not want to see, and it is there anyway

- **A "Ready." heading over Attention rows.** S5-Handover, top sentence, with Attention on bank and questions below. Same worry as a green tick over a gap.
- **Account number before the name.** S3 suggestion text: "Book it to [ACCOUNT NO] [ACCOUNT NAME]".
- **A confidence decimal in my plain sentence.** S4-Source, "Who decided and how sure", shows [CONFIDENCE] beside "fairly sure". The word "Model" is also not explained for me.
- **Engine detail high up.** S1-Arrival status sentence names a row and a file, one click earlier than I want.
- **E-mail and bank details for people with no clear reason.** S4-Source shows "Partner e-mail" to the advisor, and S8-Advisor has a bank column on every row. They are masked, but I see no record of who clicked Show.

## 4. Would I sign off?

**Not yet.** I would sign once I can see money totals per document type and currency, and open balances per customer and supplier, on a screen I can compare with my old reports.
