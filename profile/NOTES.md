# Profile notes (first read)

Source: `profile/profile.txt`, produced by `scripts/profile_safe.py` from the raw data (run by Otobong). `Lnn` points to the line in `profile.txt`. Every figure here is either printed in the profile or, where marked **derived**, simple arithmetic on profile figures that a findings script still has to confirm. Nothing here is a finished finding.

## What is in the six files

| File | Records | Notes |
|---|---|---|
| `accounts.json` | 25 accounts (L2) | types: expense 15, revenue 4, asset 3, liability 3 (L6) |
| `bank_transactions.json` | 1,362 (L9) | EUR 1,324, USD 38 (L13); all from `load-04` (L32) |
| `decisions.json` | 168 (L36) | all `status: open` (L56) |
| `invoices.json` | 1,770 (L63) | receivable 1,320, payable 450 (L87); invoice 1,730, credit note 40 (L135) |
| `partners.json` | 161 (L138) | customer 101, supplier 60 (L153) |
| `summary.json` | 1 object | customer, users, 4 loads, counts, balance check, totals |

Shapes match the readme: amounts are decimal strings paired with a currency, every record has `source` (file, row, load), invoices have `history` and `postings`.

## The loads and the failed one

- 4 loads (L191): kinds `initial_export` 1, `delta_export` 1, `bank_statement` 2 (L198); status `succeeded` 3, `failed` 1 (L202).
- One load has `error`, `failed_step`, `rows_processed_before_failure` = 811 and one has `retry_of` (L193 to L200).
- Records carry only `load-01`, `load-02` (invoices, L133; history, L101) and `load-04` (bank, L32; partners are `load-01`, L151). **No record comes from `load-03`.**
- Hypothesis to confirm: `load-03` is a bank statement load that failed after 811 rows, `load-04` is its retry, and the failed load left nothing behind. Needs a script that prints the four loads (id, kind, status, retry_of, failed_step, file name).

## Rows read, removed, loaded, versions

- `invoice_rows_read` 1,877, `duplicate_rows_removed` 72, `rows_rejected` 0, `invoices_loaded` 1,770 (L165 to L180).
- History entries: 1,805 (L95). **Derived:** 1,877 minus 72 is 1,805, so every row left after de-duplication became one history entry.
- History by load: `load-01` 1,708, `load-02` 97 (L101). Current version by load: `load-01` 1,673, `load-02` 97 (L133). **Derived:** 35 invoices have an older `load-01` version replaced by a `load-02` version.
- But `invoices_corrected_in_later_export` is 17 (L167) and `status_in_export: corrected` appears 17 times (L103). **Open:** what changed for the other 18 re-exported invoices?
- **Open:** the 72 removed duplicates are counted but not listed anywhere visible in the profile. Where they came from, and whether the customer can see them, is unknown.

## The 168 open decisions

| Type (L59, L171 to L178) | Count | Suggested option (L57) |
|---|---|---|
| `uncertain_classification` | 89 | an account (6300, 6600, 6825, 6837) |
| `unmatched_receipt` | 25 | `leave_open` 25 |
| `rounding_difference` | 24 | `use_net_plus_vat` 24 |
| `overpayment` | 18 | `keep_as_credit` 18 |
| `unexplained_refund` | 8 | `pick_credit_note` 8 |
| `malformed_vat_id` | 2 (**derived**: 168 minus the others) | none |
| `missing_country` | 1 | none |
| `possible_duplicate_partner` | 1 | 1 hidden value |

- `amount_affected` is null on 4 decisions (L38); these look like the 4 partner-level ones (2 + 1 + 1). Amounts range 0.01 to 24,908.64 EUR (L39). Rounding differences are tiny ('9.99' shape, 24), so amount alone ranks them last.
- `suggested_option` is null on 3 (L57). `why_suggested` is present on 139 of 168 (L60). **Derived:** 165 suggestions, 139 explanations, so about 26 suggestions may have no reason given. Needs a cross-tab by type.
- `confidence` on 90 decisions, range 0.34 to 0.93 (L41).
- 646 options in total (L43); `question` comes in 8 templates (L48); `references` point at file and row (113), invoice (131), transaction (51), partner (5) (L51 to L55).

## Classification (how invoices were booked)

- `decided_by`: `rule` 1,558, `model` 212 (L79). Confidence 0.34 to 1.0 (L78).
- `needs_review: true` on 89 (L81), the same as the 89 `uncertain_classification` decisions. **Derived:** 123 model-decided bookings are not flagged for review.
- `model_input` is present on all 212 model bookings and has **one distinct value** for all of them (L80). Worth reading: it may say what the model was given.
- VAT rate 0 to 19 percent (L115); account names show 19 % and 7 % shapes (L77).

## Bank matching

- 1,329 transactions matched, 33 unmatched (`match: null`) (L21).
- Match kinds: `full` 1,206, `partial` 56, `bank_fee` 30, `combined` 19, `overpayment` 18 (L27). Bank fees go to account 6855 (L22).
- `decided_by`: `rule` 1,163, `fuzzy_reference` 166 (L24). Match confidence 0.82 to 1.0 (L23), so **no match sits below the 0.80 review line**, including all 166 fuzzy ones.
- **Derived:** 33 unmatched = 25 `unmatched_receipt` + 8 `unexplained_refund` decisions.
- Cross-checks that line up: `partially_paid` 56 (L125) = `partial` 56; `open_credit` 40 = 40 credit notes; `overpayment` 18 everywhere, but `payment.status: overpaid` is 22 (L125). **Open:** 4 overpaid invoices without an overpayment decision.

## Currencies

- 55 invoices in USD (L108), all with an `fx` block (rate date, USD per EUR 1.0820 to 1.1408, one rule text) (L91 to L94). Booked amounts are all EUR (L68).
- 38 USD bank transactions (L13), and 38 transactions have an empty `counterparty_iban` (L15). Likely the same 38.
- `open_items_eur_only` gives receivables 5,216,558.36 and payables 999,978.99 (L205, L206) with a note (hidden). **The open-item totals leave out USD.** The finance lead's "who owes us" figure is incomplete unless USD is shown next to it.

## Books and balance

- 5,123 postings (L126). `balance_check.balanced: true`, debits = credits = 24,929,183.08 EUR (L159 to L161). Balanced proves arithmetic only, not the right accounts.
- Debit and credit columns both contain negative amounts (L129, L130). **Open:** are credit notes booked as negative amounts on the normal side instead of reversing sides? An accountant will ask.
- Posting accounts range 1200 to 6837; bank fee account 6855 (L22, L128). **Open:** does every account used appear in `accounts.json` (25 accounts)?
- `payment.status: overdue` 348 (L125). **Open:** overdue as of which date?

## Partners

- Countries: DE 144, AT 7, FR 4, 3 more hidden, 1 null (L142). Cross-border partners exist, so VAT treatment of 0 percent invoices matters.
- Partner flags (L145): `malformed_vat_id` 2, `possible_duplicate` 2, `missing_country` 1. VAT ID shapes show one short ID and one `a/a` value (L154).
- Contact person, e-mail, IBAN, city on partners: personal data, to mask by role.

## Users and roles (relevant to "who sees what")

- 3 users with roles `finance_lead`, `tax_advisor`, `owner` (L190). The data says **owner**, not managing director: a vocabulary item for the customer config.
- Each user has a `can_see` text (L188, hidden). The data already states what each role may see. Needs a script that prints role and `can_see` only.

## Limits of `profile_safe.py` found on this run

These hide useful, non-personal facts. Not fixed yet.
1. Counts under keys containing "bank" or "vat_id" lose their numbers: `bank_transactions_loaded`, `bank_transactions_matched`, `malformed_vat_id` (L163, L164, L171). The personal-name filter applies to integers too.
2. Codes longer than 24 characters are hidden: `possible_duplicate_partner` (L59) and the 3 invoice flag values (L90).
3. Singletons in `summary.json` (load ids, files, kinds per load) are hidden by the min-count rule.

## Questions for findings scripts (aggregates only, `DATA_DIR`)

1. The four loads: id, kind, file name, status, retry_of, failed_step, rows before failure.
2. The 35 re-exported invoices: what changed between versions (amount, status, date), counted by kind of change.
3. Decisions by type: count, sum of `amount_affected`, count with no suggestion, count with no `why_suggested`.
4. Model classifications by confidence band, and how many are flagged for review in each.
5. Fuzzy bank matches by confidence band and match kind.
6. Open items by direction and currency, including USD.
7. Postings: count of negative debit or credit lines by invoice type; accounts used but missing from `accounts.json`.
8. Overdue: the reference date, and overdue amounts by age band.
9. Roles and `can_see` text; the `model_input` text; the `fx.rule` text; the open-items note.
10. Partners by country and type; 0 percent VAT invoices by partner country.
