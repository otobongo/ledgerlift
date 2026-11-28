"""Known answers for the checklist questions, on the small synthetic dataset (synthetic.rich()).

Every expected figure below was worked out by hand from synthetic.py, not copied from a run.
"""
import sys
import unittest
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import accounts  # noqa: E402
import bank  # noqa: E402
import decisions  # noqa: E402
import extra  # noqa: E402
import invoices  # noqa: E402
import partners  # noqa: E402
import summary  # noqa: E402
import synthetic as syn  # noqa: E402

BANDS = "(bands <0.5, 0.5-<0.8, 0.8-<0.9, 0.9-<1.0, =1.0)"


class Base(unittest.TestCase):
    maxDiff = None
    module = None
    section = None

    @classmethod
    def setUpClass(cls):
        cls.lines = cls.module.report(syn.rich()) if cls.module else []

    def v(self, qid, label):
        return syn.value(self.lines, self.section, qid, label)

    def eq(self, qid, label, expected):
        self.assertEqual(self.v(qid, label), expected, f"[{self.section}.{qid}] {label}")


class Decisions(Base):
    module, section = decisions, "decisions"

    def test_q1_count_and_fields(self):
        self.eq("q1", "Decisions", "11")
        self.eq("q1", "Has suggested_option (not null)", "8 of 11, on every item no")
        self.eq("q1", "Has why_suggested (not null)", "6 of 11, on every item no")
        self.eq("q1", "Has amount_affected (amount + currency)", "7 of 11, on every item no")
        self.eq("q1", "Has references (non-empty list)", "11 of 11, on every item yes")
        self.eq("q1", "Has confidence (number)", "2 of 11, on every item no")
        self.eq("q1", "Options per decision", "min 2, max 2; distribution 2 11")
        self.eq("q1", "Suggested option not among the decision's option ids", "0")

    def test_q2_suggestions_and_amounts_per_currency(self):
        self.eq("q2", "With a suggestion", "8")
        self.eq("q2", "With a suggestion but no why_suggested", "2")
        self.eq("q2", "With an amount", "7")
        # 100.00 + 200.00 + 75.25 + 20.10 + 0.01 + 10.00 EUR; the 5.00 USD stays apart.
        self.eq("q2", "Total amount affected per currency (count)", "EUR 405.36 (6); USD 5.00 (1)")
        self.eq("q2", "Type overpayment", "2 items, suggestion 2, why_suggested 2, suggestion without why 0, "
                                          "confidence 0, amount 2, sum EUR 10.00 (1); USD 5.00 (1)")
        self.eq("q2", "Type uncertain_classification", "2 items, suggestion 2, why_suggested 1, suggestion without why 1, "
                                                       "confidence 2, amount 2, sum EUR 300.00 (2)")
        self.eq("q2", "Type malformed_vat_id", "2 items, suggestion 0, why_suggested 0, suggestion without why 0, "
                                               "confidence 0, amount 0, sum none")
        self.assertIn("possible_duplicate_partner->merge 1", self.v("q2", "Suggested option by type"))
        self.assertIn("malformed_vat_id->null 2", self.v("q2", "Suggested option by type"))
        self.eq("q2", f"Decision confidence {BANDS}", "<0.5 1, 0.5-0.8 1")

    def test_q3_shared_invoices_and_partners(self):
        self.eq("q3", "Values inside a decision equal to another decision's id", "0")
        self.eq("q3", "Invoices linked to more than one decision",
                "1; decisions involved 2; type combinations overpayment + uncertain_classification 1")
        self.eq("q3", "Transactions linked to more than one decision", "0; decisions involved 0; type combinations none")
        self.eq("q3", "Decisions with no partner reachable", "2")
        self.eq("q3", "Partners with at least one decision", "4")
        self.eq("q3", "Partners with more than one decision / decisions involved", "4 / 9")
        self.eq("q3", "Partners whose decisions span more than one type", "4")

    def test_q4_vat_rules(self):
        self.eq("q4", "VAT accounts (asset/liability whose name mentions a tax word)", "1406, 3806")
        self.eq("q4", "Accounts whose name carries a VAT percentage", "1406, 3806, 4300, 4400")
        r1 = ("Rule R1: an option id, option effect or suggested option mentions VAT/USt/MwSt/Steuer/tax "
              "(mentions of a VAT ID do not count)")
        self.eq("q4", r1, "1; by type rounding_difference 1")  # the two "VAT ID" decisions do not count
        self.eq("q4", "Rule R3: option accounts carry different VAT percentages in their names",
                "1; by type uncertain_classification 1")
        self.eq("q4", "Could change a VAT amount or VAT account (R1 or R2 or R3)",
                "2; by type rounding_difference 1, uncertain_classification 1; amount EUR 100.01 (2)")
        self.eq("q4", "uncertain_classification: linked invoices by VAT rate percent", "0 1, 19 1")
        self.eq("q4", "uncertain_classification: option accounts by account type", "expense 2, revenue 2")

    def test_q4_r1_ignores_words_that_only_contain_vat_or_ust(self):
        # VAT_WORD is r"vat|ust\b|mwst|steuer|\btax" without a leading \b, so "private", "adjust",
        # "August" or "must" count as VAT mentions (decisions.py line 20).
        data = syn.rich()
        data["decisions"][2]["options"][1]["effect"] = "Books it as a private withdrawal."
        data["decisions"][3]["options"][1]["effect"] = "Moves the due date to August; you must adjust the reminder."
        lines = decisions.report(data)
        r1 = ("Rule R1: an option id, option effect or suggested option mentions VAT/USt/MwSt/Steuer/tax "
              "(mentions of a VAT ID do not count)")
        self.assertEqual(syn.value(lines, "decisions", "q4", r1), "1; by type rounding_difference 1")

    def test_q5_money_concentration(self):
        self.eq("q5", "EUR items / total", "6 / 405.36")
        self.eq("q5", "EUR top 5 carry", "405.35 = 100.0%")
        self.eq("q5", "EUR items needed to reach 50%", "2 of 6")
        self.eq("q5", "EUR items needed to reach 80%", "3 of 6")
        self.eq("q5", "EUR items needed to reach 90%", "3 of 6")
        self.eq("q5", "EUR by amount band", "<10 1 (0.01), 10-<100 3 (105.35), 100-<1k 2 (300.00)")
        self.eq("q5", "USD items / total", "1 / 5.00")
        self.eq("q5", "USD type overpayment", "1 items, min 5.00, median 5.00, max 5.00, sum 5.00")

    def test_q6_evidence_links(self):
        self.eq("q6", "References", "13")
        self.eq("q6", "Reference field combinations", "file+invoice+row 1, file+row 1, invoice 3, partner 5, transaction 3")
        self.eq("q6", "invoice references -> invoices.json id", "4 of 4 resolve, 0 do not")
        self.eq("q6", "partner references -> partners.json id", "5 of 5 resolve, 0 do not")
        self.eq("q6", "(file,row) references -> invoice source / older history version / nothing", "1 / 1 / 0")
        self.eq("q6", "References with invoice and (file,row) that point at the same invoice", "1 of 1")
        self.eq("q6", "decision->invoice links vs invoice->decision links",
                "decision side 4, invoice side 4, both 4, only decision side 0, only invoice side 0, same set yes")

    def test_q6_broken_links_are_counted(self):
        data = syn.rich()
        data["decisions"][0]["references"][0]["invoice"] = "RE-2024-89999"
        data["decisions"][2]["references"][0]["transaction"] = "TX899999"
        lines = decisions.report(data)
        self.assertEqual(syn.value(lines, "decisions", "q6", "invoice references -> invoices.json id"),
                         "3 of 4 resolve, 1 do not")
        self.assertEqual(syn.value(lines, "decisions", "q6", "transaction references -> bank_transactions.json id"),
                         "2 of 3 resolve, 1 do not")


class Invoices(Base):
    module, section = invoices, "invoices"

    def test_q1_kind_and_currency(self):
        self.eq("q1", "Invoices", "6")
        self.eq("q1", "By id prefix / type / direction: prefix RE / invoice / receivable",
                "original gross per currency (count) EUR 1,309.00 (2); USD 110.00 (1)")
        self.eq("q1", "By id prefix / type / direction: prefix RE / credit_note / receivable",
                "original gross per currency (count) EUR -59.50 (1)")
        self.eq("q1", "By id prefix / type / direction: prefix ER / invoice / payable",
                "original gross per currency (count) EUR 288.00 (2)")
        self.eq("q1", "By original currency", "EUR 5, USD 1")
        self.eq("q1", "By booked currency", "EUR 6")

    def test_q2_decided_by(self):
        self.eq("q2", "classification.decided_by", "model 3, rule 3")
        self.eq("q2", "Name or role on person-decided classifications",
                "not in data: no classification has decided_by = person")
        self.eq("q2", "decided_by anywhere in the record files (path value count)",
                "bank_transactions.match.decided_by fuzzy_reference 2, bank_transactions.match.decided_by rule 4, "
                "invoices.classification.decided_by model 3, invoices.classification.decided_by rule 3")

    def test_q3_confidence_and_below_080(self):
        self.eq("q3", f"decided_by model by confidence {BANDS}", "0.5-0.8 2, 0.9-1.0 excl. 1")
        self.eq("q3", f"decided_by rule by confidence {BANDS}", "0.8-0.9 1, =1.0 2")  # 0.8 is not below 0.80
        self.eq("q3", "Confidence overall", "min 0.62, max 1.0")
        self.eq("q3", "Below 0.80", "2")
        self.eq("q3", "Below 0.80 vs invoices linked to an uncertain_classification decision",
                "below 0.80 2, classification decisions 2, both 2, only below 0.80 0, "
                "only classification decisions 0, same set yes")
        self.eq("q3", "Below 0.80 vs invoices linked to any decision",
                "below 0.80 2, any decision 3, both 2, only below 0.80 0, only any decision 1, same set no")
        self.eq("q3", "Model-decided and not flagged for review", "1")

    def test_q3_low_confidence_invoice_without_a_decision_shows_up(self):
        data = syn.rich()
        data["invoices"][4]["classification"]["confidence"] = 0.4
        lines = invoices.report(data)
        self.assertEqual(syn.value(lines, "invoices", "q3", "Below 0.80 vs invoices linked to an uncertain_classification decision"),
                         "below 0.80 3, classification decisions 2, both 2, only below 0.80 1, "
                         "only classification decisions 0, same set no")

    def test_q4_history_versions(self):
        self.eq("q4", "Invoices by number of history versions", "1 4, 2 2")
        self.eq("q4", "Invoices with more than one version", "2")
        self.eq("q4", "What changed between consecutive versions (invoices)",
                "gross amount + status_in_export 1, nothing but file/row/load 1")
        self.eq("q4", "Status sequence across versions (invoices)", "open>corrected 1, open>open 1")
        self.eq("q4", "Gross amount changes: up / down / net change per currency", "0 / 1 / USD -10.00 (1)")
        self.eq("q4", "Latest version's gross equals original.gross / differs", "2 / 0")
        self.eq("q4", "source equals the latest history entry (load and row)", "6 of 6")
        self.eq("q4", "VAT change between versions",
                "not in data: history entries carry no VAT or net field, only gross_in_export")

    def test_q5_source_and_load03(self):
        self.eq("q5", "Failed load ids checked", "load-03")
        self.eq("q5", "invoices: records 6; source fields present", "file 6, load 6, row 6")
        self.eq("q5", "invoices: records by source.load", "load-01 4, load-02 2")
        self.eq("q5", "invoices: source or history pointing at a failed load", "0 / 0")
        self.eq("q5", "bank_transactions: records by source.load", "load-04 9")
        self.eq("q5", "invoices: records by source.file", f"'invoices.csv' 4, '{syn.DELTA}' 2")

    def test_q6_fx_on_usd(self):
        self.eq("q6", "Non-EUR invoices by currency", "USD 1")
        self.eq("q6", "Non-EUR invoices with an fx block / EUR invoices with an fx block", "1 of 1 / 0")
        self.eq("q6", "fx.rate_usd_per_eur", "min 1.1000, max 1.1000 (1 numeric)")
        self.eq("q6", "fx.rate_date vs invoice date", "rate_date = invoice date 1")
        self.eq("q6", "Booked EUR = original / rate within 0.01 (gross, net, vat lines)", "3 yes, 0 no, largest difference 0.00")

    def test_q6_wrong_conversion_is_caught(self):
        data = syn.rich()
        data["invoices"][1]["booked"]["gross"]["amount"] = "100.05"
        data["invoices"][1]["fx"]["rate_date"] = "2024-02-07"
        lines = invoices.report(data)
        self.assertEqual(syn.value(lines, "invoices", "q6", "Booked EUR = original / rate within 0.01 (gross, net, vat lines)"),
                         "2 yes, 1 no, largest difference 0.05")
        self.assertEqual(syn.value(lines, "invoices", "q6", "fx.rate_date vs invoice date"),
                         "rate_date before invoice date (3 d) 1")

    def test_q7_credit_notes(self):
        self.eq("q7", "Credit notes", "1")
        self.eq("q7", "Credit notes whose description names an existing invoice / of those same partner", "1 / 1")
        self.eq("q7", "Credit notes by sign of original gross", "negative 1")

    def test_q8_postings_balance_per_invoice(self):
        self.eq("q8", "Invoices whose postings balance / do not / have no postings", "5 / 1 / 0")
        self.eq("q8", "Sum of absolute imbalances EUR", "0.01")
        self.eq("q8", "Negative lines for receivable:credit_note", "debit 2, credit 1")
        self.eq("q8", "booked.gross equals total debit or total credit / does not", "6 / 0")


class Bank(Base):
    module, section = bank, "bank"

    def test_q1_unmatched_in_and_out(self):
        self.eq("q1", "Unmatched transactions", "3")
        self.eq("q1", "Unmatched money in (amount > 0) per currency (count)", "EUR 75.25 (1); USD 33.00 (1)")
        self.eq("q1", "Unmatched money out (amount <= 0) per currency (count)", "EUR -20.10 (1)")
        self.eq("q1", "Unmatched with a decision id", "2 of 3")
        self.eq("q1", "Decision types on unmatched transactions", "unexplained_refund 1, unmatched_receipt 1")
        self.eq("q1", "All transactions in / out per currency (count)", "in EUR 884.25 (4); USD 33.00 (1) | out EUR -370.60 (4)")
        self.eq("q1", "Transactions with an empty counterparty IBAN, by currency", "USD 1")

    def test_q2_below_080(self):
        self.eq("q2", "Matches below 0.80", "1")  # 0.79 counts, 0.8 does not
        self.eq("q2", "Below 0.80 in / out per currency (count)", "in EUR 190.00 (1) | out none")
        self.eq("q2", "Match confidence overall", "min 0.79, max 1.0")
        self.eq("q2", f"decided_by/kind fuzzy_reference/partial {BANDS}", "0.5-0.8 1, 0.8-0.9 1")

    def test_q3_runner_up_and_reference(self):
        self.eq("q3", "Runner-up match", "not in data: no runner-up, candidate or alternative field on transactions or matches")
        self.eq("q3", "decided_by rule: transaction reference vs matched invoice ids",
                "no matched invoice 1, reference contains a matched invoice id 2, reference does not contain a matched invoice id 1")

    def test_q4_one_to_many(self):
        self.eq("q4", "Transactions matched to more than one invoice", "1")
        self.eq("q4", "Invoices matched by several transactions", "2")
        self.eq("q4", "Kind combinations on those invoices", "combined + overpayment 1, partial + partial 1")
        self.eq("q4", "Matched invoice ids not in invoices.json", "0")
        self.eq("q4", "match.account values", "6855 1")


class Partners(Base):
    module, section = partners, "partners"

    def test_q1_customers_and_suppliers(self):
        self.eq("q1", "Partners", "5")
        self.eq("q1", "By id first letter / type", "K/customer 3, L/supplier 2")
        self.eq("q1", "Summary partners_loaded", "5")
        self.eq("q1", "Repeated partner ids", "0")
        self.eq("q1", "By country and type", "(missing)/customer 1, AT/customer 1, DE/customer 1, DE/supplier 1, FR/supplier 1")

    def test_q2_flags(self):
        self.eq("q2", "Flags", "malformed_vat_id 2, missing_country 1, possible_duplicate 2")
        self.eq("q2", "Partners by number of flags", "0 1, 1 3, 2 1")
        self.eq("q2", "possible_duplicate partners / all of one type", "2 / no")

    def test_q3_missing_country_and_vat_id_vs_decisions(self):
        self.eq("q3", "Partners without a country", "1")
        self.eq("q3", "No country vs partners of missing_country decisions (1 decisions)",
                "no country 1, decision 1, both 1, only no country 0, only decision 0, same set yes")
        self.eq("q3", "VAT IDs failing the format rule / empty or missing", "2 / 0")
        self.eq("q3", "malformed_vat_id flag vs partners of malformed_vat_id decisions (2 decisions)",
                "flag 2, decision 2, both 2, only flag 0, only decision 0, same set yes")
        self.eq("q3", "VAT ID country prefix differs from country field", "1")

    def test_q3_decision_without_flag_shows_as_mismatch(self):
        data = syn.rich()
        data["partners"][3]["flags"] = []  # L20001 keeps its malformed VAT ID and decision, loses the flag
        lines = partners.report(data)
        self.assertEqual(syn.value(lines, "partners", "q3", "malformed_vat_id flag vs partners of malformed_vat_id decisions (2 decisions)"),
                         "flag 1, decision 2, both 1, only flag 0, only decision 1, same set no")


class Accounts(Base):
    module, section = accounts, "accounts"

    def test_used_but_missing(self):
        self.eq("q1", "Accounts in accounts.json", "10")
        self.eq("q1", "postings[].account: distinct accounts / missing from accounts.json", "7 / 1 (6837; lines or uses 1)")
        self.eq("q1", "classification.account: distinct accounts / missing from accounts.json", "3 / 1 (6837; lines or uses 1)")
        self.eq("q1", "bank match.account: distinct accounts / missing from accounts.json", "1 / 0")
        self.eq("q1", "decision option ids that are account numbers: distinct accounts / missing from accounts.json", "4 / 0")
        self.eq("q1", "Every account used exists in accounts.json", "no")
        self.eq("q1", "Accounts in the chart never used", "1 (1200)")
        self.eq("q1", "Posting lines by account type", "asset 5, expense 1, liability 5, not_in_chart 1, revenue 4")

    def test_all_present(self):
        data = syn.rich()
        data["accounts"].append({"account": "6837", "name": "Fremdleistungen", "type": "expense"})
        lines = accounts.report(data)
        self.assertEqual(syn.value(lines, "accounts", "q1", "Every account used exists in accounts.json"), "yes")


class Extra(Base):
    module, section = extra, "extra"

    def test_n6_open_items_with_usd_beside_eur(self):
        self.eq("n6", "Open items receivable per currency (count of invoices with open != 0)", "EUR 749.50 (2); USD 110.00 (1)")
        self.eq("n6", "Open items payable per currency (count of invoices with open != 0)", "EUR 238.00 (1)")
        self.assertTrue(self.v("n6", "EUR receivables: summary 749.50; recount variants").endswith(
            "| variants equal to summary: all types and statuses"))

    def test_n8_overdue_age(self):
        self.eq("n8", "Overdue open amount receivable 91-180 d per currency (count)", "USD 110.00 (1)")

    def test_n10_zero_vat_by_country(self):
        self.eq("n10", "0% VAT invoices by partner country and direction", "AT/receivable 1, FR/payable 1")

    def test_o1_overpaid_vs_decisions(self):
        self.eq("o1", "Overpaid invoices vs invoices in an overpayment-kind bank match",
                "overpaid 1, bank match 1, both 1, only overpaid 0, only bank match 0, same set yes")


class SummaryRich(Base):
    module, section = summary, "summary"

    def test_q3_roles_and_can_see(self):
        self.eq("q3", "Users", "3")
        self.eq("q3", "Role finance_lead", "can_see 'everything'")
        self.eq("q3", "Role tax_advisor", "can_see 'books and lineage; read-only'")
        self.eq("q3", "Role owner", "can_see 'overview'")

    def test_x2_totals_by_currency(self):
        self.eq("x2", "Total original gross payable:invoice:EUR", "summary 288.01 | recount 288.00 | MISMATCH")
        self.eq("x2", "Total original gross receivable:invoice:USD", "summary 110.00 | recount 110.00 | MATCH")
        self.eq("x2", "Total original gross receivable:invoice:EUR", "summary 1,309.00 | recount 1,309.00 | MATCH")

    def test_x4_open_items_note(self):
        self.eq("x4", "Open items EUR only: note", f"'{syn.OPEN_NOTE}'")
        self.eq("x4", "Open items EUR only: receivables / payables", "749.50 / 238.00")


if __name__ == "__main__":
    unittest.main()
