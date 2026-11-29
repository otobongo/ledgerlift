---
role: tax-advisor
round: 2
reviewed: wireframes S0 to S9 and Index (placeholders read as real values)
---

# Tax advisor: review of the wireframes

I read the visible text of every board, S4 and S8 first. I judge what I can answer from the screens, not from the product team's notes. No figures here come from the data; where the data limits things I say so from the findings checklist.

## 1. My round 1 list against the screens

| # | My question or need | Status | Where | Why |
|---|---|---|---|---|
| Q1 | Months covered, VAT per month next to filed UStVAs | Not covered | S1 "What came in", S8 "Books" | Counts by kind only, no period anywhere. Filed returns are not in the data, and no screen says so. |
| Q2 | UStVA box to account, posting, invoice, source row, original document | Partly | S4 postings table, "Where it came from" | Invoice to posting to file and row works. No VAT box, VAT amount or tax code on the posting. Original document is not in the data. |
| Q3 | Failed load, rollback, no duplicates from the retry | Partly | S1 load history, S8 "Load history", S4 "Not in the data" | Error text verbatim and "booked nothing" are there. Removed duplicates are counted, not listed, so I cannot check them. |
| Q4 | VAT-relevant bookings set by model or approximate match, person confirmed | Partly | S8 "Engine decisions not sent for review" | Model and approximate rows are listed. No VAT-relevant mark, no filter, no confirmer. |
| Q5 | Opening balances equal the old system's closing | Not in the data | S1, S5, S7, S8 "Books balance" | Only debit equals credit is shown. The screens never say the opening comparison is missing. |
| Q6 | Can a booked record change, where is before and after, who | Partly | S2 "Saved" state, S4 "Versions", S6, S7 | Versions and signed-version immutability are drawn. Undo "goes back one version" reads like overwrite. Version rows carry no who. |
| Q7 | Exchange rate and rate date per foreign invoice | Covered | S4 "Foreign currency", accounting block | Rate, date, rule text verbatim, original and booked amounts never added. S8 keeps EUR and USD apart. |
| Q8 | Which open questions change VAT, with the total | Partly | S8 "Open questions by amount", S2 flag | Flag and filter exist. No subtotal, no period, and the flag's rule is not shown. |
| Q9 | What was not loaded, and where is that list | Partly | S1 "Not loaded" column | Counts per kind. No list of rows, and the duplicates have none. |
| Q10 | DATEV or CSV journal export, booking-rule documentation | Not covered | Index, all boards | No export and no documentation link on any screen. |
| A1 | Own read-only login, advisor role | Partly | S0 options A, B, C (OPEN O7) | Only A gives a name. B records a role only. C is a demo. |
| A2 | Trial balance at cut-over and per month | Not covered | S8 "Books" | One debit, credit, difference row per currency. No per-account or per-month balance. |
| A3 | Open item lists that sum to the control accounts | Partly | S4 state "A total: made of, leaves out" | The sum row and "leaves out credit notes" is what I want. It is a state, not a reachable figure on S1 or S8. |
| A4 | VAT reconciliation per month against filed figures | Not in the data | none | Filed figures are not in the data. Our own VAT accounts per month are not drawn either. |
| A5 | List of model and approximate bookings, VAT filter, who confirmed | Partly | S8 engine decisions | See Q4. |
| A6 | Open decisions affecting VAT, with amount and period | Partly | S8, S7 "Still open when it was signed" | Amount yes. Period no. |
| A7 | Load history, rollback, rejected rows, duplicate check result | Partly | S8 "Load history" | Failed load clear. Rejected rows and duplicate check are absent. |
| A8 | Exchange rates per invoice | Covered | S4 | Same as Q7. |
| A9 | Journal export with unique sequential posting IDs | Not covered | S4 "Posting line [ROW]" | A source row is not a posting ID. No export. |
| A10 | Dated sign-off by the finance lead | Covered | S6, S7 | Signed by name, role, date and time. A signed version stays readable. |
| A11 | Old system's data stays readable for the retention period | Not in the data | none | A statement from the client, not data. Nobody asks for it. |

Counts: Covered 3, Partly 11, Not covered 4, Not in the data 3.

## 2. What I cannot answer from these screens (most important first)

1. **Which VAT, in which period.** S4 posting table (Account no, Debit, Credit) and S8 "Books". I see accounts and amounts, never the VAT amount, tax code, supply date or period, and not whether the client is on standard or cash taxation (to verify with the client). I could not sample one invoice against a UStVA box. Next: I would ask for one invoice's VAT split and period before reading anything else.
2. **What "Balanced" and "Finished" leave out.** S1, S5, S7 "Books balance: Balanced" and "Loads finished". Debit equal to credit proves arithmetic only. A green word there will be read by the finance lead as "the books are right". Nothing states that opening balances, filed returns and original documents were not compared, and S1 and S4 only say duplicates were "counted, not listed". Next: I would treat every period as unreconciled and ask the client for the old closing figures and the filed returns.
3. **How "Can change VAT" is decided.** S2 row flag, S8 column, S7 Yes/No. The rule is not shown, and the sample question "Which VAT code" may not match any question type the engine produces (to check against the data). A "No" tells me the product's view, not mine. The engine list on S8 carries no such flag at all. Next: I would ask for the rule text, then sample the "No" rows myself.
4. **What a model or approximate match was based on.** S4 "Who decided and how sure": "It was fairly sure" and S8 rows "At or above 0.80". No input, no alternative, no bank reference text, no amount difference. The confidence is the engine's opinion of itself. Next: I would sample these above the line as well, and I need the inputs shown to do that.
5. **Whether a change overwrote or reversed.** S4 "Versions" (Version, Date, Amount, Marked; no who, no VAT, no reason), S2 "Undo goes back one version", O10 on S4. When the booked version is not the latest, I cannot say which amount went into which month. Next: I would ask for the version history of every affected invoice before any period is declared.

## 3. What I would not want to see, and it appears anyway

- S5 "Handing over with open questions is allowed" and S6 signing with open questions. For VAT-affecting ones I would want them named on the sign-off dialog, not only counted.
- S2 "Accept [COUNT] suggestions". Safe only if the VAT flag in point 3 is right. I cannot tell.
- S0 option B: notes carry a role, no name. An unsigned note has no weight for me. Likewise a sign-off or answer "by role" only.
- S7 note option B: an advisor note on a VAT item can sit unanswered under a signed version.
- S1 "Credit notes" as one row. I cannot tell a correction from an invoice issued by the customer, and none is shown as tied to an invoice.
- Wording that comforts: "fairly sure", "At or above 0.80", "Finished", "Balanced".

## 4. Could I accept this hand-over with this design?

**Not yet.** What decides it: VAT amount, tax code and period have to be visible on every posting and in the "Can change VAT" rule, and the hand-over has to say in words which checks (opening balances, filed returns, original documents, removed duplicates) it could not do.
