# Data findings checklist (round 2)

Goal: answer the personas' open questions from the real files, locally, before designing screens. The answers become the "Data findings" section of the design rationale and decide which persona needs survive.

Results filled in on 2026-11-28 by the orchestrator from `profile/findings.txt`, produced by `scripts/findings/run_all.py` (run by Otobong). Every figure below is printed in that file; the tag in brackets (for example `[summary.q2]`) is the line that holds it. Nothing is computed by hand.

## Before you start

- [x] Raw files live **outside** the project folder (`../agent-f-data/engine-output/`). Agents never see this folder.
- [x] Run the profiling script on all six files (`scripts/profile_safe.py` → `profile/profile.txt`). Read the output yourself before sharing it with any agent.
- [x] Each question below is answered by a small script that prints **aggregates only** (`scripts/findings/`, 115 tests on synthetic data). An agent wrote the scripts against the profile; Otobong ran them.
- [ ] Commit the scripts in `scripts/findings/`, so every number you quote can be traced to how it was produced. *(Not committed yet: Otobong commits.)*
- [x] Never paste single records, names, e-mails or bank account numbers into a chat. Counts and totals are fine.

## Expected values (from `summary.json`, verify each one)

| Check | Expected | Your result | Match? |
|---|---|---|---|
| Invoice rows read | 1,877 | 1,877; recount from history entries + duplicates + rejected also 1,877 `[expected.e1]` | Yes |
| Duplicate rows removed | 72 | 72. Only counted; the removed rows are not listed anywhere `[expected.e2]` | Yes (cannot be recounted) |
| Invoices loaded | 1,770 (note: 1,877 - 72 = 1,805, so 35 are unexplained) | 1,770 records. The 35 are explained: 35 invoices have two history versions, and 1,805 rows = 1,805 history entries `[summary.q2]` | Yes, gap explained |
| Invoices corrected in later export | 17 | 17 `[expected.e4]` | Yes |
| Partners loaded | 161 (brief says about 100 customers + 60 suppliers; 1 possible duplicate partner?) | 161: 101 customers (`K`), 60 suppliers (`L`). The possible duplicate is 2 customer records, 1 decision `[partners.q1]` `[partners.q2]` | Yes |
| Bank transactions loaded / matched | 1,362 / 1,329 (so 33 unmatched) | 1,362 / 1,329 / 33 `[expected.e6]` | Yes |
| Rows rejected | 0 | 0 `[expected.e7]` | Yes (cannot be recounted) |
| Open decisions | 168 | 168, all status `open` `[expected.e8]` | Yes |
| Decisions by type | uncertain_classification 89, unmatched_receipt 25, rounding_difference 24, overpayment 18, unexplained_refund 8, malformed_vat_id 2, missing_country 1, possible_duplicate_partner 1 | Same, no other types `[expected.e9]` | Yes |
| Balance check | debits = credits = 24,929,183.08 EUR | Same; recount over all 5,123 posting lines gives the same `[summary.q1]` | Yes |
| Open items (EUR only) | receivables 5,216,558.36, payables 999,978.99 (USD excluded) | Payables match. Receivables: the summary figure equals "invoices only"; it **also excludes the 40 open credit notes** (EUR 560,940.33), not only USD. Adding credit notes instead of taking them off gives 5,777,498.69, which is not what customers owe; invoices minus credit notes gives 4,655,618.03; open USD receivables: 228,491.60 (18) `[expected.e11]` `[extra.n6]` | Summary yes; script MISMATCH explained by the credit notes |
| Loads | load-03 failed at "reconcile" after 811 rows, nothing booked; load-04 retried it and succeeded | Confirmed. Error text: "Timed out after 600 s while matching payments. Nothing was booked; the load can be retried safely." No record or history entry points at load-03 `[expected.e12]` `[summary.x1]` | Yes |

## Questions by file

### summary.json
- [x] What exactly does the balance check compare? Does summing all `postings` yourself give the same totals?
  Sum of every posting debit against every posting credit in `invoices.json`, signed. Recount matches (24,929,183.08 both sides). Bank fees and bank movements have no postings, so they are outside the check. Signed and absolute totals differ (absolute 26,051,063.74) because credit notes are booked as negative amounts `[summary.q1]`.
- [x] What explains the 35-invoice gap (1,805 vs 1,770)?
  35 invoices have two versions, kept as one record each. 17 are real corrections from the later delta export (gross and status changed, net change EUR -7,844.04). **18 are repeats inside the first export** (`load-01` then `load-01`, nothing changed but row number): they were not counted among the 72 removed duplicates `[summary.q2]` `[invoices.q4]`.
  Also found: for 6 invoices the booked record is not the latest version, and for 7 the latest version's gross differs from the booked gross `[invoices.q4]`. Which version counts is a question for the UI.
- [x] Do the roles and `can_see` values give enough to drive role views?
  Yes. 3 users: `finance_lead` "everything", `tax_advisor` "books and lineage; read-only", `owner` "overview" `[summary.q3]`. The data calls the third role **owner**, not managing director: a vocabulary item for the config.

### decisions.json
- [x] Count is 168? Fields present on every item: type, options, suggestion, amount affected, evidence links?
  168. On every item: type, options (2 to 5), references, question, title. Not on every item: suggestion (165), amount (164), why_suggested (139), confidence (90) `[decisions.q1]`.
- [x] How many have a suggestion? How many have an amount, and what is the total amount affected (EUR and USD separately)?
  165 have a suggestion; 26 of those have no reason given (all 18 overpayments and all 8 refunds). 164 have an amount; total EUR 1,089,096.15; no USD `[decisions.q2]`.
- [x] Do any reference each other (dependencies), or share a partner or invoice?
  No decision references another. 4 invoices carry two decisions (rounding with classification 3, overpayment with rounding 1). 16 partners have more than one decision, covering 105 decisions; one partner has 14; 7 partners have decisions of more than one type `[decisions.q3]`. Grouping by partner is a real lever.
- [x] Which could change a VAT amount or VAT account (for example classification items on revenue or expense accounts)?
  By the script's rule, 25: the 24 rounding differences and the 1 missing country. All 89 classification decisions are on supplier invoices at 19 % VAT and every option is an expense account, so they move cost between expense accounts but do not change VAT `[decisions.q4]`. The missing-country partner has 12 sales invoices with VAT charged `[extra.n10]`.
- [x] Distribution of amounts: how many items carry most of the money? (This is your ranking evidence.)
  51 of 164 items carry 80 % of the amount; 27 carry 50 %. The top 20 are all classification decisions. Classification: 89 items, EUR 1,072,073.53, median 12,032.02. Rounding: 24 items of 0.01 each, total 0.24. Overpayments: 18 items of about 10.00 each `[decisions.q5]`.
- [x] What do evidence links point to, and do they all resolve to a record in another file?
  187 references: invoice + file + row 113, invoice only 18, transaction 51, partner 5. All resolve. The 18 invoice-only links (overpayments) are not mirrored in the invoice's `decision_ids` `[decisions.q6]`.

### invoices.json
- [x] Counts by kind (outgoing `RE-`, supplier `ER-`, credit note) and by currency.
  `RE-` invoices EUR 1,225 and USD 55, `RE-` credit notes 40 (EUR), `ER-` supplier invoices 450 (EUR). Booked currency is EUR for all `[invoices.q1]`.
- [x] `decided_by` split (rule, model, fuzzy_reference, person). For `person`: is a name or role recorded?
  Classification: rule 1,558, model 212. Bank matches: rule 1,163, fuzzy_reference 166. **No `person` anywhere in the data** `[invoices.q2]`.
- [x] Confidence spread, and how many sit below 0.80. Are any of those **not** in the 168 decisions?
  Rule decisions are all 1.0. Model: below 0.5 51, 0.5 to 0.8 38, 0.8 to 0.9 35, 0.9 to 1.0 88. Below 0.80: 89, exactly the 89 classification decisions and the 89 `needs_review` flags. **123 model bookings at 0.80 or above are not reviewed** `[invoices.q3]`. What the model saw: "description and supplier category only; no names, IBANs or amounts" `[extra.n9]`.
- [x] How many have more than one `history` version? Did amount or VAT change between versions?
  35 (see summary). Gross changed on 17 (6 up, 11 down). VAT change cannot be told: history keeps gross only `[invoices.q4]`.
- [x] Does every record have a `source` (file, row, load)? Does any record point to load-03, the failed one?
  Every invoice, bank transaction and partner has a source (bank transactions have an id instead of a row). None points at load-03 `[invoices.q5]`.
- [x] For USD items: is an exchange rate and rate date stored?
  Yes, 55 of 55, with the rule text "ECB-style reference rate of the invoice date; previous business day when none was published". 9 used an earlier day. Booked EUR equals original divided by rate on every line `[invoices.q6]` `[invoices.q4]`.
- [x] Do credit notes reference the invoice they correct?
  **No.** No field and no mention in the description. All 40 are open credits, not applied to anything `[invoices.q7]`.
- [x] Does every invoice's postings balance (debit = credit)?
  Yes, all 1,770. Credit notes are booked with negative amounts on the normal sides (40 negative debit lines, 74 negative credit lines) instead of reversed sides `[invoices.q8]`.

### bank_transactions.json
- [x] 33 unmatched: total amount, in and out.
  In: EUR 14,457.20 (25). Out: EUR -2,385.17 (8). All 33 have a decision (25 unmatched receipt, 8 unexplained refund) `[bank.q1]`.
- [x] Matches below 0.80: how many, how much?
  None. Lowest is 0.82. All 166 fuzzy matches sit between 0.82 and 0.99, so none is sent for review. In 57 of them the bank reference does not contain the matched invoice number `[bank.q2]` `[bank.q3]`.
- [x] Is a runner-up match or the matching reference stored?
  No runner-up. The reference text is stored on the transaction `[bank.q3]`.
- [x] Any transaction matched to more than one invoice, or one invoice matched by several payments?
  19 transactions pay two invoices each (combined). No invoice is paid by several transactions `[bank.q4]`.
  Also found: 4 invoices are `overpaid` but have no overpayment decision and a plain full match `[extra.o1]`.

### partners.json
- [x] Counts of customers (`K…`) and suppliers (`L…`). Does it explain 161?
  101 + 60 = 161. One customer has no invoices `[partners.q1]`. Countries by type: DE customers 84 and suppliers 60; customers in AT 7, FR 4, NL 2, PL 2, DK 1, missing 1 `[partners.q1]`.
- [x] What flags exist, and how often?
  malformed_vat_id 2, possible_duplicate 2, missing_country 1; no partner has two flags `[partners.q2]`.
- [x] Which partners lack a country or have a malformed VAT ID? Do they match the decision counts (1 and 2)?
  Yes: the same 1 and 2 partners as the flags and the decisions `[partners.q3]`.

### accounts.json
- [x] 25 accounts. Does every account used in `postings` exist here?
  Yes, every account used in postings, classifications, bank fees and decision options exists. 2 accounts are never used `[accounts.q1]`.

### Also found, not asked
- **"Overdue" has no single reference date.** No cut-off date explains which invoices are overdue and which are open: the latest overdue due date is 2026-11-02, the earliest still-open one 2026-01-30 `[extra.n8]`. 348 invoices carry `overdue`.
- 38 bank transactions (EUR) have no counterparty IBAN `[bank.q1]`.
- 187 sales invoices are at 0 % VAT, all to customers in AT, DK, FR, NL and PL; 50 of them are in USD `[extra.n10]`.

## Persona needs vs what the data supports

The "Proposed" column is the orchestrator's reading of the evidence. **Otobong fills "Supported?"**. Anything left out goes into `docs/left-out.md`.

| Need (persona) | What would support it | Evidence | Proposed | Supported? |
|---|---|---|---|---|
| Open any number to its source (all) | `source`, `postings`, `history`, evidence links | Every record has a source; all 187 decision references resolve; postings balance on every invoice | Keep | |
| Failed load explained, no duplicates (FL, TA, MD) | `loads`, `source.load` on records | Error text says nothing was booked; no record points at load-03. The 72 removed duplicates are counted, not listed; 18 repeats were kept as versions | Keep (load); Partly (duplicates) | |
| Who decided, how sure (FL, TA) | `decided_by`, `confidence` | On every classification and bank match. Rule always 1.0; 166 fuzzy matches never reviewed | Keep | |
| Named person behind each decision (TA) | a name or role on `person` decisions | No `person` in the data. Only decisions made in our product could carry a name | Partly (from now on, in the product) | |
| Exchange rate and date per foreign invoice (FL, TA) | rate fields on USD invoices | 55 of 55, with rule text | Keep | |
| Bank matches the statement (FL, MD) | bank file plus matches | Matching yes (1,329 of 1,362). No statement or account balance in the data | Partly | |
| VAT per month vs already filed returns (TA) | filed figures (probably not in the data) | Not in the data | Left out | |
| Opening balances vs old system's closing (TA) | old closing balances (probably not in the data) | Not in the data | Left out | |
| Original invoice document (TA) | only the export row exists? | Only file and row of the export | Left out (row shown instead) | |
| Journal export for the advisor (TA) | postings (CSV export is feasible; DATEV format probably out) | 5,123 balanced posting lines | Partly (CSV) | |
| Advisor's own login (TA) | role switch as a demo, real auth left out | Roles and `can_see` in the data | Partly (role switch) | |
| Decisions that need the MD (MD) | amount threshold, set in config | Amounts on 164 decisions; 51 items carry 80 % of the money | Partly (threshold in config) | |

## When done

- [ ] Write a 10-15 line "Data findings" summary in your own words: what surprised you, what is inconsistent, how the UI will handle each.
- [ ] Share **that summary** (not the data) with the orchestrator and the persona agents for round 2.
