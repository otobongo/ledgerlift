# Wireframe review by the persona agents (round 2)

2026-11-28. Four persona agents reviewed the wireframes (canvas page "Wireframes") as critics, each on its own, against its round 1 questions. Full reviews: `personas/review-wireframes-*.md`. The orchestrator checked every claim below against the board text; claims that did not hold are left out or marked.

## Verdicts

| Persona | Items checked | Covered | Partly | Not covered | Not in the data | Verdict |
|---|---|---|---|---|---|---|
| Finance lead | 21 | 6 | 11 | 2 | 2 | Not yet: money totals per type and currency, and open balances per customer and supplier |
| Tax advisor | 21 | 3 | 11 | 4 | 3 | Not yet: VAT and period on postings, and a plain statement of what could not be checked |
| Managing director | 13 | 1 | 6 | 3 | 3 | Not yet: what needs me and by when; receivables, payables, bank |
| Product manager | 23 | 13 | 7 | 3 | 0 | 3 not covered are not screens (tests, agent log, order of work) |

## A. Mistakes in the wireframes (fix, no decision needed)

| # | What | Where | Checked |
|---|---|---|---|
| A1 | A question type "Which VAT code" is drawn, but no such type exists in the data (types: account choice, unmatched receipt, rounding, overpayment, unexplained refund, malformed VAT ID, missing country, possible duplicate partner) | S2, S6, S7, S8, S9 | Confirmed |
| A2 | "Retry load" button: the engine has already run; this app cannot re-run a load | S1 states | Confirmed |
| A3 | "Ready." heading while questions are still open and checks say Attention | S5 | Confirmed |
| A4 | "Not signed" for the tax advisor, who never signs (sign-off is the finance lead's alone) | S9 | Confirmed |
| A5 | The finance lead's plain sentence shows the confidence value; the brief's band word belongs there, the value in the accounting layer | S4 | Confirmed |

## B. Gaps the reviewers found (Otobong decides which to add)

| # | Gap | Who | Data supports it? |
|---|---|---|---|
| B1 | Money totals per document type and currency on the arrival screen, and open balances per customer and supplier, to compare with the old system | Finance lead | Yes: totals by direction, type and currency; open amounts per invoice and partner |
| B2 | VAT amount, VAT rate and month on each invoice's postings in the provenance panel and the advisor view | Tax advisor | Partly: VAT amount, rate and invoice date yes; tax method (standard or cash) not in the data |
| B3 | A plain "not checked here" list on hand-over, sign-off and the advisor view: opening balances, filed VAT returns, original documents, the removed duplicate rows | Tax advisor, finance lead | Statement only (these are not in the data) |
| B4 | The sign-off dialog names the bookings the engine never sent for review and the approximate payment matches, with a link to the list | Finance lead | Yes |
| B5 | The managing director overview says what needs them and by when, and shows receivables, payables and the bank match next to "books balance" | Managing director | Yes, except "by when" (no due dates on questions) |
| B6 | "What this changes" is drawn for account choice only; the other question types and a headline figure moving after save are not | Product manager | Yes |
| B7 | A journal export (CSV) for the advisor | Tax advisor | Yes (postings); DATEV format out |
| B8 | Config gaps: role ids and landing screens, currency rows, the "can change VAT" rule, one threshold key used for both the bulk limit and the managing director list | Product manager | n/a |

## C. Not in the data (stays out; goes to `docs/left-out.md` once Otobong agrees)

Filed VAT returns, opening balances from the old system, original invoice documents, the list of the 72 removed duplicate rows, the tax method (standard or cash), a named person behind past engine decisions, live load progress (the engine has already run, so "waiting" and "running" load states never occur with this data).

## D. Effect on the open decisions

- **Access (O7):** the product manager notes that "saved by [PERSON]" on S2, S6 and S7 needs a named person. A shared read-only link records a role, not a name, so "who and when" and per-person metrics fail under that option.
- **Failed-load line on the managing director overview:** the managing director does not want it.
- **Advisor note on a signed version:** "sign-off reopened" can only be measured if the answer is "reopen".

## E. Scope risk (product manager)

The wireframes draw 72 states across 9 boards. Suggested cut order: S0 down to the chosen access option, then the conflict and bulk-undo states on S2, then the running-load states on S1, then the version comparison on S7, then the managing director overview as one card.
