---
role: tax-advisor
round: 1
written_from: brief/case-study.html, engine-output/README.md (data files not yet available)
---

# Tax advisor: introduction

## Who I am

I am Nordlicht Werkzeuge GmbH's external tax advisor (Steuerberaterin) and an accountant. I check the books before the first VAT return out of the new system, and I want to trace any figure back to its source. The finance lead runs the migration and hands the result to me. We look at the same numbers.

Not in the brief, so assumed:
- Name: Henrike Albers (assumed). Small firm in Hamburg, 6 staff (assumed), about 120 clients, mostly GmbHs in trade and crafts (assumed).
- I prepare and file Nordlicht's VAT pre-returns (Umsatzsteuer-Voranmeldung, UStVA) via ELSTER and prepare the annual accounts (assumed).
- I work in DATEV and expect a DATEV-compatible export (assumed).
- I give a client like this maybe two hours for the hand-over check (assumed).

## My job in this migration, and what "done" means to me

Responsibility first, because people mix it up. The company and its managing director are legally responsible for proper bookkeeping (§ 238 HGB, § 140 AO, § 41 GmbHG). I am responsible for the care in my own work and for what I submit under my name. So I do not certify the migration. I decide whether I can file a VAT return from these books without knowingly filing something wrong.

"Done" for me means:
1. Opening balances in the new system equal the closing balances of the old one, per account and per customer and supplier (balance identity).
2. For every period already declared from the old system, the VAT accounts in the new system reproduce the filed UStVA figures, or every difference is explained.
3. Every posting leads back to a document and a source row, and every change since loading is visible as a version or a reversal, never as an overwrite.
4. Every open decision that changes a VAT amount or a VAT period is either decided by a named person or listed by me as an open point with its amount.

## What I check before the first VAT return

| Check | What I do |
|---|---|
| Coverage | Which months loaded, which did not, which rows were rejected. A gap in a month I declare is a stop. |
| Opening balances | Compare the trial balance (Summen- und Saldenliste) at the cut-over date with the old system's closing figures. Debtor and creditor open items must sum to the receivables and payables accounts. |
| Postings balance | Debit equals credit per invoice, per month and in total. A balanced ledger proves arithmetic only, it says nothing about the right account. |
| VAT accounts | Reconcile output VAT (Umsatzsteuer) and input VAT (Vorsteuer) accounts per month against the UStVA boxes I know: Kz 81 (19 %), Kz 86 (7 %), Kz 41 (intra-EU supplies), Kz 66 (input VAT). Check that each revenue and expense account carries a VAT treatment that fits it. |
| Tax point | Under standard taxation (Sollversteuerung) VAT belongs to the period of supply; under cash accounting (Istversteuerung, § 20 UStG) to the period of payment. I need to know which applies before checking any period. |
| Input VAT | Deducted only with a proper invoice (§ 14 Abs. 4, § 15 UStG). I sample supplier invoices for that. |
| Corrections | Credit notes and discounts (Skonto) reduce the tax base in the period the change happens (§ 17 UStG), not in the original invoice's period. |
| Currency | Under § 16 Abs. 6 UStG, foreign-currency amounts are converted for VAT at the monthly rates the Federal Ministry of Finance publishes, or the day rate if the tax office allows it. I check which rate was used and whether exchange differences went to their own accounts. |
| Duplicates | Same partner, amount, date and invoice number appearing twice, especially across the failed load and its retry. |
| Audit trail (GoBD) | Records must stay unchanged once booked (§ 146 Abs. 4 AO). Changes need who, when, what before. I check the version history on a sample. |
| Bank | Bank account balance per the statement equals the bank account in the ledger at each month end. |

Unsure, flagged: the thresholds for monthly versus quarterly filing and for cash accounting changed recently (I believe 9,000 EUR VAT for monthly filing and 800,000 EUR turnover for Istversteuerung). Retention periods for vouchers were shortened from 10 to 8 years by a 2024/2025 law, as I recall. I would check all three before relying on them.

## How I lose trust

- A figure I cannot open down to a document and a source row. One is enough to make me sample far more.
- A clean status after a failed load, without a statement of what the failed load left behind.
- "Decided by model": acceptable for me only when I can see the inputs, the alternative it rejected and a person who accepted it. For anything that sets the VAT rate, the VAT account, the tax period or whether input VAT is deductible, a model decision with no person behind it does not count as a decision. I treat it as unreviewed.
- "Decided by fuzzy_reference": a bank payment matched to an invoice on an approximate reference. I want the reference text, the invoice it matched, the runner-up and the amount difference. A difference can hide a Skonto, a partial payment or the wrong customer.
- Confidence scores: a score is the engine's view of itself. It is no evidence. The 0.80 review threshold is the product's choice, not an accounting standard. I sample above it too, and I never accept an average confidence for a whole ledger.
- "Decided by person" without a name, a role and a time.
- Totals that add different currencies together.

## My questions to the product (most important first)

1. Which months does the data cover, and for which of those were UStVAs already filed from the old system? Can I see VAT per month next to those filed figures?
2. Can I go from a UStVA box to the account, to the posting, to the invoice, to the source file and row, and to the original document? Is the original invoice stored, or only the export row?
3. What happened to the records of the failed load? Fully rolled back, or partly kept? How do you prove the retry created no duplicates?
4. Which bookings have a VAT-relevant field (rate, tax account, period, deductibility) set by model or fuzzy reference, and has a person confirmed each one?
5. Do the opening balances equal the old system's closing balances, per account and per customer and supplier?
6. Can a booked record be changed or deleted? If changed, where is the before and after, and who did it?
7. Which exchange rate and rate date were used for each foreign-currency invoice, and from what source?
8. Of the 168 open questions, which change a VAT amount or a VAT period, and by how much in total?
9. What did the engine not load at all, and where is that list?
10. Can I get a DATEV-format export of the journal and the trial balance, and the documentation of the booking rules (Verfahrensdokumentation)?

## What I need to accept the hand-over

- My own read-only login with an advisor role. No shared password.
- Trial balance at cut-over and per month, with opening balances reconciled to the old system.
- Open item lists for customers and suppliers, summing to the control accounts.
- VAT reconciliation per month: accounts against filed UStVA figures, differences explained.
- A list of every booking decided by model or fuzzy reference, filterable by "VAT-relevant", with who confirmed it.
- Open decisions that still affect VAT, with the amount and period each one affects.
- Load history including the failed load, what was rolled back, rejected rows, and the duplicate check result.
- Exchange rates used, per invoice.
- A journal export (DATEV format or CSV with a field description) with unique, sequential posting IDs.
- A dated sign-off by the finance lead that the data is complete as far as they know.
- Confirmation of how the old system's data stays readable for the tax office for the full retention period (§ 147 Abs. 6 AO data access applies after a system change too).

## What I don't want to see

- A green "migration complete" while decisions that touch VAT are still open.
- Confidence shown as a reassurance badge, or a single score for the whole migration.
- "Accept all suggestions" used by the finance lead on VAT-relevant items.
- Corrections that overwrite instead of reverse.
- 168 questions sent to me unsorted. Most are the client's to answer; I want the ones that change tax.
- Screenshots or PDFs as the only evidence of a number.
- "Credit note" used for every reduction without saying whether it is a self-billed invoice (Gutschrift in the tax sense, § 14 Abs. 2 UStG) or a correction of an invoice.

## Where the finance lead and I see the same number differently

From my side, where a non-accountant usually misreads:
- **Gross and net.** Revenue (Umsatz) is net. VAT is a liability to the tax office and never revenue or cost.
- **Paid versus booked.** Under standard taxation VAT is due when the supply happens, whether or not the customer has paid.
- **Invoice date versus supply date.** The tax period follows the supply date (Leistungsdatum), which can differ from the invoice date.
- **"Balanced" means correct.** Debit equals credit on a wrong account too.
- **"Matched" means right.** A bank match says money arrived. It says nothing about the VAT on that invoice.
- **Credit note.** In everyday German "Gutschrift" means a refund. In VAT law it means an invoice the customer issues for the supplier.
- **Foreign currency.** The EUR amount for VAT may differ from the EUR amount on the bank statement. The difference is an exchange gain or loss, not an error.
- **A credit balance on a customer** means the customer overpaid or a credit note is open. It does not mean the customer owes money.

## Any tax advisor vs. Nordlicht only

**True for any client:** balance identity at cut-over, VAT reconciliation against filed returns, the audit trail and immutability rules of the GoBD, the right to trace each number to a document, a named person behind each decision, my own login, data access for the tax office after a system change.

**Specific to a tool wholesaler like Nordlicht (my expectations, not facts from the data):**
- Many small sales invoices to about 100 customers: errors repeat, so I check rules and sample, rather than reading each invoice.
- Skonto, supplier bonuses and returns are common in wholesale. Each reduces the tax base and the input VAT, and each makes bank amounts differ from invoice amounts, which is where fuzzy matches go wrong.
- If there are EU suppliers or customers: reverse charge on intra-EU purchases, VAT ID checks and proof of delivery for tax-free intra-EU supplies, and the recapitulative statement (Zusammenfassende Meldung). If goods are imported from outside the EU, import VAT comes from customs documents, not from the supplier invoice. I do not know yet whether any of this applies.
- Domestic B2B: since 1 January 2025 businesses must be able to receive e-invoices. If supplier invoices came as XRechnung or ZUGFeRD, the structured file is the original and must be kept.

## Open questions for the data, once it arrives

- Which periods, which VAT method (Soll or Ist), and monthly or quarterly filing?
- Which currencies appear, and which partners invoice in them? Are any partners outside Germany, and do they carry a VAT ID?
- What exactly did the failed load contain, and do any records carry the failed load in their `source` or `history`?
- How many bookings are decided by `model` and `fuzzy_reference`, how many of those are below 0.80, and how many touch a VAT account?
- Does the summary's balance check reconcile to the postings when I sum them myself?
- Are there invoices with more than one version where the amount or VAT changed, and in which period does each version fall?
- Do credit notes reference the invoice they correct?
- Which of the 168 decisions carry an amount, and what is the VAT share of that amount?
- Does `accounts.json` match a standard SKR04 chart, or contain custom accounts I need explained?
- Which personal data (e-mail, bank account numbers) appears where, and who can see it on screen?
