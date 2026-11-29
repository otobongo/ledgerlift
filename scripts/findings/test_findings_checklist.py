"""Expected-values table and the 35-invoice gap, on a full-size synthetic dataset where every
checklist value holds (synthetic.checklist()), then with one figure broken at a time.
"""
import sys
import unittest
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import expected  # noqa: E402
import invoices  # noqa: E402
import summary  # noqa: E402
import synthetic as syn  # noqa: E402

V = syn.value


def row_verdict(lines, qid, label):
    return V(lines, "expected", qid, label).rsplit(" | ", 1)[-1]


class ExpectedAllMatch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = syn.checklist()
        cls.lines = expected.report(cls.data)

    def test_every_row_matches(self):
        verdicts = [line for line in self.lines if line.endswith(("| MATCH", "| MISMATCH", "| NO DATA"))]
        self.assertEqual(len(verdicts), 25)  # e1-e5 5, e6 3, e7 1, e8 1, e9 8, e10 2, e11 2, e12 3
        self.assertEqual([v for v in verdicts if not v.endswith("| MATCH")], [])

    def test_row_values(self):
        L = self.lines
        self.assertEqual(V(L, "expected", "e1", "Invoice rows read"),
                         "expected 1,877 | summary 1,877 | recount 1,877 "
                         "(history entries + summary duplicate_rows_removed + rows_rejected) | MATCH")
        self.assertEqual(V(L, "expected", "e2", "Duplicate rows removed"),
                         "expected 72 | summary 72 | recount not possible | MATCH")
        self.assertEqual(V(L, "expected", "e3", "Invoices loaded"),
                         "expected 1,770 | summary 1,770 | recount 1,770 (records in invoices.json) | MATCH")
        self.assertEqual(V(L, "expected", "e3", "Gap rows read - duplicates - rejected - loaded"),
                         "35 (see summary.q2 for the explanation)")
        self.assertTrue(V(L, "expected", "e4", "Invoices corrected in later export").startswith(
            "expected 17 | summary 17 | recount 17 "))
        self.assertTrue(V(L, "expected", "e5", "Partners loaded").startswith("expected 161 | summary 161 | recount 161 "))
        self.assertTrue(V(L, "expected", "e6", "Bank transactions loaded").startswith(
            "expected 1,362 | summary 1,362 | recount 1,362 "))
        self.assertTrue(V(L, "expected", "e6", "Bank transactions matched").startswith(
            "expected 1,329 | summary 1,329 | recount 1,329 "))
        self.assertTrue(V(L, "expected", "e6", "Bank transactions unmatched").startswith(
            "expected 33 | summary n/a | recount 33 "))
        self.assertEqual(V(L, "expected", "e7", "Rows rejected"), "expected 0 | summary 0 | recount not possible | MATCH")
        self.assertTrue(V(L, "expected", "e8", "Open decisions").startswith("expected 168 | summary 168 | recount 168 "))
        self.assertEqual(V(L, "expected", "e8", "Decisions in file, any status"), "168; statuses open 168")
        for dtype, n in syn.EXPECTED_TYPES.items():
            self.assertTrue(V(L, "expected", "e9", f"Decisions of type {dtype}").startswith(
                f"expected {n} | summary {n} | recount {n} "), dtype)
        self.assertEqual(V(L, "expected", "e9", "Decision types not in the checklist"), "0")
        self.assertEqual(V(L, "expected", "e10", "Balance check debits EUR"),
                         "expected 24,929,183.08 | summary 24,929,183.08 | recount 24,929,183.08 "
                         "(sum of all postings[].debit) | MATCH")
        self.assertTrue(V(L, "expected", "e10", "Balance check credits EUR").startswith(
            "expected 24,929,183.08 | summary 24,929,183.08 | recount 24,929,183.08 "))
        self.assertEqual(V(L, "expected", "e10", "Balance check balanced flag"), "true")
        # The one USD open item (1,000.00 USD) must not be added to the EUR figure.
        self.assertTrue(V(L, "expected", "e11", "Open receivables EUR only").startswith(
            "expected 5,216,558.36 | summary 5,216,558.36 | recount 5,216,558.36 "))
        self.assertTrue(V(L, "expected", "e11", "Open payables EUR only").startswith(
            "expected 999,978.99 | summary 999,978.99 | recount 999,978.99 "))
        self.assertEqual(V(L, "expected", "e12", "load-03 status / failed_step / rows before failure"),
                         "failed / reconcile / 811 | expected failed / reconcile / 811 | MATCH")
        self.assertEqual(V(L, "expected", "e12", "load-04 retry_of / status"),
                         "load-03 / succeeded | expected load-03 / succeeded | MATCH")
        self.assertEqual(V(L, "expected", "e12", "Records or history entries from load-03 (nothing booked)"),
                         "0 | expected 0 | MATCH")
        self.assertEqual(L[-1], "[expected.unexpected] none: 0")


class ExpectedMismatch(unittest.TestCase):
    """Break one figure at a time; only that row turns to MISMATCH."""

    def check(self, mutate, qid, label, start=None):
        data = syn.checklist()
        mutate(data)
        lines = expected.report(data)
        self.assertEqual(row_verdict(lines, qid, label), "MISMATCH")
        if start:
            self.assertTrue(V(lines, "expected", qid, label).startswith(start), V(lines, "expected", qid, label))
        return lines

    def test_summary_count_off(self):
        lines = self.check(lambda d: syn.put(d, ("summary", "counts", "invoice_rows_read"), 1878),
                           "e1", "Invoice rows read", "expected 1,877 | summary 1,878 | recount 1,877 ")
        self.assertEqual(row_verdict(lines, "e3", "Invoices loaded"), "MATCH")

    def test_recount_off_while_summary_agrees(self):
        self.check(lambda d: d["invoices"][0]["history"].pop(), "e1", "Invoice rows read",
                   "expected 1,877 | summary 1,877 | recount 1,876 ")
        self.check(lambda d: d["invoices"].pop(), "e3", "Invoices loaded",
                   "expected 1,770 | summary 1,770 | recount 1,769 ")
        self.check(lambda d: d["partners"].pop(), "e5", "Partners loaded")
        self.check(lambda d: syn.put(d, ("bank_transactions", 0, "match"), None), "e6", "Bank transactions matched",
                   "expected 1,329 | summary 1,329 | recount 1,328 ")
        self.check(lambda d: syn.put(d, ("decisions", 0, "status"), "decided"), "e8", "Open decisions",
                   "expected 168 | summary 168 | recount 167 ")
        self.check(lambda d: syn.put(d, ("decisions", 0, "type"), "overpayment"), "e9",
                   "Decisions of type uncertain_classification", "expected 89 | summary 89 | recount 88 ")

    def test_corrected_count(self):
        self.check(lambda d: syn.put(d, ("invoices", 20, "history", 1, "status_in_export"), "corrected"),
                   "e4", "Invoices corrected in later export", "expected 17 | summary 17 | recount 18 ")

    def test_balance_one_cent_off(self):
        lines = self.check(lambda d: syn.put(d, ("invoices", 5, "postings", 0, "debit"), "10000.01"),
                           "e10", "Balance check debits EUR",
                           "expected 24,929,183.08 | summary 24,929,183.08 | recount 24,929,183.09 ")
        self.assertEqual(row_verdict(lines, "e10", "Balance check credits EUR"), "MATCH")

    def test_open_items_ignore_usd_but_count_eur(self):
        self.check(lambda d: syn.put(d, ("invoices", 7, "payment", "open"), syn.m("0.01")),
                   "e11", "Open receivables EUR only", "expected 5,216,558.36 | summary 5,216,558.36 | recount 5,216,558.37 ")

    def test_failed_load_and_records_from_it(self):
        self.check(lambda d: syn.put(d, ("summary", "loads", 2, "status"), "succeeded"),
                   "e12", "load-03 status / failed_step / rows before failure")
        self.check(lambda d: syn.put(d, ("summary", "loads", 3, "retry_of"), "load-02"), "e12", "load-04 retry_of / status")
        lines = self.check(lambda d: syn.put(d, ("invoices", 50, "source", "load"), "load-03"),
                           "e12", "Records or history entries from load-03 (nothing booked)")
        self.assertTrue(V(lines, "expected", "e12", "Records or history entries from load-03 (nothing booked)").startswith("1 | "))

    def test_unknown_decision_type_is_listed_as_a_shape_safe_code(self):
        data = syn.checklist()
        data["decisions"][0]["type"] = "new_kind"
        lines = expected.report(data)
        self.assertEqual(V(lines, "expected", "e9", "Decision types not in the checklist"), "1 (new_kind 1)")

    def test_missing_summary_gives_no_data_not_match(self):
        data = syn.checklist()
        del data["summary"]
        lines = expected.report(data)
        self.assertEqual(row_verdict(lines, "e2", "Duplicate rows removed"), "NO DATA")
        self.assertEqual(row_verdict(lines, "e3", "Invoices loaded"), "MATCH")  # recount alone still checks out
        self.assertNotIn("error:", "\n".join(lines))


class TheGap(unittest.TestCase):
    """summary.q2: rows read - duplicates - rejected - loaded vs extra history versions."""

    def test_gap_is_explained_by_extra_versions(self):
        lines = summary.report(syn.checklist())
        q = lambda label: V(lines, "summary", "q2", label)  # noqa: E731
        self.assertEqual(q("Rows read - duplicates removed - rejected"), "1,805")
        self.assertEqual(q("Invoices loaded (summary) / records in invoices.json"), "1,770 / 1,770")
        self.assertEqual(q("Gap (rows after de-duplication - invoices loaded)"), "35")
        self.assertEqual(q("History entries / extra versions (entries beyond one per invoice)"), "1,805 / 35")
        self.assertEqual(q("Rows after de-duplication equal history entries"), "yes")
        self.assertEqual(q("Gap equals extra versions"), "yes")
        self.assertEqual(q("Invoices with more than one history version"), "35")
        self.assertEqual(q("Multi-version invoices by corrected flag"), "with a corrected entry 17, without a corrected entry 18")
        self.assertEqual(q("Multi-version invoices by load sequence"), "load-01>load-02 35")
        self.assertEqual(q("Summary invoices_corrected_in_later_export"), "17")
        self.assertEqual(q("History rows in file 'invoices.csv'"),
                         "1770 entries, 1770 distinct rows, min row 2, max row 1771, unused row numbers between 2 and max 0")
        self.assertEqual(q(f"History rows in file '{syn.DELTA}'"),
                         "35 entries, 35 distinct rows, min row 2, max row 36, unused row numbers between 2 and max 0")

    def test_gap_not_explained_when_a_version_is_missing(self):
        data = syn.checklist()
        data["invoices"][3]["history"].pop()
        lines = summary.report(data)
        self.assertEqual(V(lines, "summary", "q2", "History entries / extra versions (entries beyond one per invoice)"),
                         "1,804 / 34")
        self.assertEqual(V(lines, "summary", "q2", "Rows after de-duplication equal history entries"), "no")
        self.assertEqual(V(lines, "summary", "q2", "Gap equals extra versions"), "no")

    def test_rejected_rows_are_taken_off(self):
        data = syn.checklist()
        data["summary"]["counts"]["rows_rejected"] = 5
        lines = summary.report(data)
        self.assertEqual(V(lines, "summary", "q2", "Rows read - duplicates removed - rejected"), "1,800")
        self.assertEqual(V(lines, "summary", "q2", "Gap (rows after de-duplication - invoices loaded)"), "30")
        self.assertEqual(V(lines, "summary", "q2", "Gap equals extra versions"), "no")

    def test_non_integer_counts_are_unexpected_not_guessed(self):
        data = syn.checklist()
        data["summary"]["counts"]["duplicate_rows_removed"] = "72"
        lines = summary.report(data)
        self.assertEqual(syn.values(lines, "summary", "q2", "Gap equals extra versions"), [])
        self.assertIn("[summary.unexpected] summary counts for rows read/removed/rejected/loaded not all integers: 1",
                      lines)

    def test_invoice_without_history_does_not_shrink_extra_versions(self):
        # Two re-exported invoices (one extra version each) and one invoice with an empty history.
        # Extra versions "beyond one per invoice" are 2; summary.py line 86 computes entries - invoices
        # = 7 - 6 = 1, contradicting its own "more than one history version: 2", and then reports the
        # gap of 2 as not explained by extra versions.
        data = syn.rich()
        data["invoices"][0]["history"] = []
        lines = summary.report(data)
        self.assertEqual(V(lines, "summary", "q2", "Invoices with more than one history version"), "2")
        self.assertEqual(V(lines, "summary", "q2", "History entries / extra versions (entries beyond one per invoice)"),
                         "7 / 2")


class LoadsAndBalance(unittest.TestCase):
    def test_loads_described_with_system_texts(self):
        lines = summary.report(syn.rich())
        self.assertEqual(V(lines, "summary", "x1", "Loads"), "4")
        load3 = V(lines, "summary", "x1", "Load load-03")
        self.assertIn("kind=bank_statement; file=bank_statement.csv; status=failed; failed_step=reconcile; ", load3)
        self.assertIn(f"error={syn.LOAD_ERROR}; rows_processed_before_failure=811", load3)
        self.assertIn("retry_of=load-03", V(lines, "summary", "x1", "Load load-04"))

    def test_balance_recount_signed_and_absolute(self):
        lines = summary.report(syn.rich())
        q = lambda label: V(lines, "summary", "q1", label)  # noqa: E731
        self.assertEqual(q("Balance check as stated"), "balanced true, debits_eur 1,637.50, credits_eur 1,637.49")
        self.assertEqual(q("Recount over all invoice postings (signed)"),
                         "16 lines, debits 1,637.50, credits 1,637.49, equal no")
        self.assertEqual(q("Recount over all invoice postings (absolute values)"), "debits 1,756.50, credits 1,756.49")
        self.assertEqual(q("Stated totals equal signed recount"), "debits yes, credits yes")
        self.assertEqual(q("Stated totals equal absolute recount"), "debits no, credits no")
        self.assertEqual(q("Posting lines: negative debit / negative credit / both sides non-zero / both zero"),
                         "2 / 1 / 0 / 0")

    def test_failed_load_records_counted_by_invoices_q5(self):
        data = syn.rich()
        data["bank_transactions"][0]["source"]["load"] = "load-03"
        data["invoices"][1]["history"][0]["load"] = "load-03"
        lines = invoices.report(data)
        self.assertEqual(V(lines, "invoices", "q5", "bank_transactions: source or history pointing at a failed load"),
                         "1 / 0")
        self.assertEqual(V(lines, "invoices", "q5", "invoices: source or history pointing at a failed load"), "0 / 1")


if __name__ == "__main__":
    unittest.main()
