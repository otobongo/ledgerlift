"""Edge cases, odd input and money exactness for scripts/findings. Synthetic data only."""
import sys
import unittest
from decimal import Decimal
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import bank  # noqa: E402
import common as c  # noqa: E402
import decisions  # noqa: E402
import invoices  # noqa: E402
import run_all  # noqa: E402
import summary  # noqa: E402
import synthetic as syn  # noqa: E402

LIST_STEMS = ("invoices", "bank_transactions", "decisions", "partners", "accounts")


def report_all(data):
    """Every section's lines, as run_all would print them (without the file round trip)."""
    return [line for _, fn in run_all.SECTIONS for line in fn(data)]


def errors(lines):
    return [line for line in lines if ": error: " in line]


class MissingAndEmpty(unittest.TestCase):
    def test_no_data_at_all(self):
        lines = report_all({})
        self.assertEqual(errors(lines), [])
        for stem in LIST_STEMS:
            self.assertTrue(any(f".unexpected] {stem}.json missing: " in line for line in lines), stem)
        self.assertIn("[decisions.q5] Amount distribution: not in data: no decision carries an amount", lines)

    def test_empty_lists_and_empty_summary(self):
        data = {stem: [] for stem in LIST_STEMS}
        data["summary"] = {}
        lines = report_all(data)
        self.assertEqual(errors(lines), [])
        self.assertIn("[invoices.q1] Invoices: 0", lines)
        self.assertIn("[bank.q1] Unmatched transactions: 0", lines)
        self.assertIn("[bank.q1] Unmatched money in (amount > 0) per currency (count): none", lines)
        self.assertIn("[summary.q3] Users: not in data: summary.customer.users is empty or missing", lines)
        self.assertIn("[accounts.q1] Every account used exists in accounts.json: yes", lines)

    def test_each_file_missing_alone(self):
        for missing in c.FILES:
            with self.subTest(missing=missing):
                data = syn.rich()
                del data[missing]
                code, out, err = syn.run_main(data)
                self.assertEqual(code, 0, err)
                self.assertEqual(errors(out.splitlines()), [])
                self.assertIn(f"{missing}.json missing", out)


class OddValues(unittest.TestCase):
    maxDiff = None

    def test_nulls_everywhere(self):
        data = syn.rich()
        for stem in LIST_STEMS:
            data[stem] = [{k: None for k in rec} for rec in data[stem]]
        data["summary"] = {k: None for k in data["summary"]}
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 0, err)
        self.assertEqual(errors(out.splitlines()), [])
        self.assertIn("[summary.unexpected] summary counts for rows read/removed/rejected/loaded not all integers: ", out)

    def test_items_that_are_not_objects_are_skipped(self):
        data = syn.rich()
        data["invoices"] += [1, "x", None, []]
        lines = report_all(data)
        self.assertEqual(errors(lines), [])
        self.assertIn("[invoices.q1] Invoices: 6", lines)

    def test_wrong_scalar_types_show_up_as_unexpected(self):
        data = syn.rich()
        data["invoices"][0]["original"]["gross"]["amount"] = "12,50"
        data["invoices"][0]["classification"]["confidence"] = "0.9"
        data["invoices"][1]["history"] = {"file": "invoices.csv"}
        data["invoices"][2]["postings"] = "none"
        data["invoices"][3]["payment"] = "paid"
        data["bank_transactions"][0]["amount"]["amount"] = "abc"
        data["bank_transactions"][1]["match"] = "yes"
        data["bank_transactions"][2]["match"]["confidence"] = "0.9"
        data["decisions"][0]["amount_affected"] = {"amount": "x", "currency": "EUR"}
        data["decisions"][1]["options"] = "x"
        data["decisions"][1]["references"] = {"invoice": "RE-2024-81004"}
        data["partners"][0]["flags"] = "possible_duplicate"
        data["partners"][0]["country"] = 3
        data["accounts"][0]["account"] = 1200
        data["summary"]["counts"]["invoice_rows_read"] = "1877"
        data["summary"]["loads"] = "four"
        data["summary"]["customer"]["users"] = "three"
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 0, err)
        self.assertEqual(errors(out.splitlines()), [])
        for what in ("[invoices.unexpected] invoices without a numeric original.gross: ",
                     "[invoices.unexpected] invoices without a numeric classification.confidence: ",
                     "[bank.unexpected] transactions without a numeric amount: ",
                     "[bank.unexpected] matches without a numeric confidence: ",
                     "[decisions.unexpected] amount_affected present but not amount + currency: ",
                     "[summary.unexpected] summary counts for rows read/removed/rejected/loaded not all integers: "):
            self.assertIn(what, out)
        self.assertIn("[partners.q1] By country and type: ", out)
        self.assertIn("shape:9/customer 1", out)

    def test_main_survives_list_or_object_in_code_fields(self):
        for label, path, value in self.UNHASHABLE:
            with self.subTest(field=label):
                code, out, err = syn.run_main(syn.put(syn.rich(), path, value))
                self.assertEqual(code, 0, err)
                self.assertNotIn(syn.CANARY, out.lower())

    UNHASHABLE = [
        ("decisions.type", ("decisions", 0, "type"), ["overpayment"]),
        ("decisions.suggested_option", ("decisions", 0, "suggested_option"), {"id": "4400"}),
        ("invoices.classification.decided_by", ("invoices", 0, "classification", "decided_by"), ["rule"]),
        ("invoices.payment.status", ("invoices", 0, "payment", "status"), {"code": "paid"}),
        ("invoices.partner_id", ("invoices", 0, "partner_id"), ["K10001"]),
        ("invoices.postings[].account", ("invoices", 0, "postings", 0, "account"), ["1400"]),
        ("bank.match.kind", ("bank_transactions", 0, "match", "kind"), ["full"]),
        ("partners.flags[]", ("partners", 0, "flags"), [{"code": "possible_duplicate"}]),
        ("partners.type", ("partners", 0, "type"), ["customer"]),
        ("accounts.account", ("accounts", 0, "account"), ["1200"]),
    ]

    def test_list_or_object_in_code_field_does_not_skip_questions(self):
        # One record with a list or object where a code is expected makes Counter()/set() raise
        # TypeError (unhashable), and Report.run then drops the whole question for every record:
        # "[...] error: TypeError (question skipped)". The odd record should be counted under
        # [<section>.unexpected] and the question answered for the rest.
        skipped = {}
        for label, path, value in self.UNHASHABLE:
            found = errors(report_all(syn.put(syn.rich(), path, value)))
            if found:
                skipped[label] = [line.split("]")[0] + "]" for line in found]
        self.assertEqual(skipped, {})


class ConfidenceBoundaries(unittest.TestCase):
    def test_conf_band_edges(self):
        cases = {0: "<0.5", 0.4999: "<0.5", 0.5: "0.5-0.8", 0.7999: "0.5-0.8", 0.8: "0.8-0.9", 0.8999: "0.8-0.9",
                 0.9: "0.9-1.0 excl.", 0.9999: "0.9-1.0 excl.", 1.0: "=1.0", 1: "=1.0"}
        for x, band in cases.items():
            self.assertEqual(c.conf_band(x), band, x)
        for x in (None, True, False, "0.9", [0.9]):
            self.assertIsNone(c.conf_band(x), x)

    def test_exactly_080_is_not_below_and_exactly_1_is_its_own_band(self):
        data = syn.rich()
        confs = [0.8, 0.79999, 1.0, 1, 0.5, 0.0]
        for inv, conf in zip(data["invoices"], confs):
            inv["classification"]["confidence"] = conf
            inv["classification"]["decided_by"] = "model"
        data["bank_transactions"][0]["match"]["confidence"] = 0.8
        data["bank_transactions"][1]["match"]["confidence"] = 0.79999
        data["bank_transactions"][2]["match"]["confidence"] = 1
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 0, err)
        self.assertEqual(syn.value(out, "invoices", "q3", "Below 0.80"), "3")
        self.assertEqual(syn.value(out, "invoices", "q3", f"decided_by model by confidence ({c.CONF_RULE})"),
                         "<0.5 1, 0.5-0.8 2, 0.8-0.9 1, =1.0 2")
        self.assertEqual(syn.value(out, "bank", "q2", "Matches below 0.80"), "2")  # 0.79999 and the existing 0.79

    def test_nan_confidence_is_unexpected_not_certain(self):
        # Python's json accepts NaN. conf_band(nan) falls through every "<" test and returns "=1.0",
        # so a missing score is reported as full certainty (common.py conf_band, lines 296-307).
        data = syn.rich()
        data["invoices"][0]["classification"]["confidence"] = float("nan")
        data["bank_transactions"][0]["match"]["confidence"] = float("nan")
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 0, err)
        missing = [want for want in ("[invoices.unexpected] invoices without a numeric classification.confidence: 1",
                                     "[bank.unexpected] matches without a numeric confidence: 1")
                   if want not in out.splitlines()]
        self.assertEqual(missing, [], "NaN confidences counted as =1.0 instead: "
                         + syn.value(out, "invoices", "q3", f"decided_by rule by confidence ({c.CONF_RULE})"))


class Amounts(unittest.TestCase):
    def test_zero_and_negative_bank_amounts_count_as_out(self):
        data = syn.rich()
        data["bank_transactions"][4]["amount"]["amount"] = "0.00"   # was +75.25, unmatched
        lines = bank.report(data)
        self.assertEqual(syn.value(lines, "bank", "q1", "Unmatched money in (amount > 0) per currency (count)"),
                         "USD 33.00 (1)")
        self.assertEqual(syn.value(lines, "bank", "q1", "Unmatched money out (amount <= 0) per currency (count)"),
                         "EUR -20.10 (2)")

    def test_negative_decision_amount_signed_in_total_absolute_in_ranking(self):
        data = syn.rich()
        data["decisions"][0]["amount_affected"]["amount"] = "-100.00"
        lines = decisions.report(data)
        self.assertEqual(syn.value(lines, "decisions", "q2", "Total amount affected per currency (count)"),
                         "EUR 205.36 (6); USD 5.00 (1)")
        self.assertEqual(syn.value(lines, "decisions", "q5", "EUR items / total"), "6 / 405.36")

    def test_zero_amount_is_still_an_amount(self):
        data = syn.rich()
        data["decisions"][7]["amount_affected"] = syn.m("0.00")
        lines = decisions.report(data)
        self.assertEqual(syn.value(lines, "decisions", "q2", "With an amount"), "8")
        self.assertEqual(syn.value(lines, "decisions", "q2", "Total amount affected per currency (count)"),
                         "EUR 405.36 (7); USD 5.00 (1)")

    def test_amount_without_currency_is_not_summed(self):
        data = syn.rich()
        data["decisions"][0]["amount_affected"] = {"amount": "100.00"}
        lines = decisions.report(data)
        self.assertEqual(syn.value(lines, "decisions", "q2", "With an amount"), "6")
        self.assertIn("[decisions.unexpected] amount_affected present but not amount + currency: 1", lines)


class Exactness(unittest.TestCase):
    def decision_total(self, amounts):
        data = syn.rich()
        for d in data["decisions"]:
            d["amount_affected"] = None
        for d, amount in zip(data["decisions"], amounts):
            d["amount_affected"] = amount
        code, out, err = syn.run_main(data)  # through JSON, so floats really are JSON numbers
        self.assertEqual(code, 0, err)
        return syn.value(out, "decisions", "q2", "Total amount affected per currency (count)")

    def test_decimal_strings_sum_exactly(self):
        self.assertEqual(self.decision_total([syn.m("0.10"), syn.m("0.20")]), "EUR 0.30 (2)")

    def test_json_numbers_sum_exactly(self):
        self.assertEqual(self.decision_total([{"amount": 0.1, "currency": "EUR"}, {"amount": 0.2, "currency": "EUR"}]),
                         "EUR 0.30 (2)")

    def test_thousands_separators(self):
        self.assertEqual(self.decision_total([syn.m("1234567.80"), syn.m("1000000.00")]), "EUR 2,234,567.80 (2)")

    def test_currencies_never_mixed(self):
        self.assertEqual(self.decision_total([syn.m("100.00"), syn.m("100.00", "USD"), syn.m("0.10", "CHF")]),
                         "CHF 0.10 (1); EUR 100.00 (1); USD 100.00 (1)")

    def test_many_cents_and_negative_thousands(self):
        data = syn.rich()
        template = data["bank_transactions"][4]
        data["bank_transactions"] = [dict(template, amount=syn.m("0.01")) for _ in range(1000)]
        data["bank_transactions"].append(dict(template, amount=syn.m("-1234567.89")))
        lines = bank.report(data)
        self.assertEqual(syn.value(lines, "bank", "q1", "Unmatched money in (amount > 0) per currency (count)"),
                         "EUR 10.00 (1000)")
        self.assertEqual(syn.value(lines, "bank", "q1", "Unmatched money out (amount <= 0) per currency (count)"),
                         "EUR -1,234,567.89 (1)")

    def test_balance_recount_is_exact(self):
        data = syn.rich()
        data["invoices"] = data["invoices"][:1]
        data["invoices"][0]["postings"] = [syn.post("1400", debit="0.10"), syn.post("1400", debit="0.20"),
                                           syn.post("4400", credit="0.30")]
        data["summary"]["balance_check"] = {"balanced": True, "debits_eur": "0.30", "credits_eur": "0.3"}
        lines = summary.report(data)
        self.assertEqual(syn.value(lines, "summary", "q1", "Stated totals equal signed recount"), "debits yes, credits yes")
        self.assertEqual(syn.value(invoices.report(data), "invoices", "q8",
                                   "Invoices whose postings balance / do not / have no postings"), "1 / 0 / 0")

    def test_helpers(self):
        self.assertEqual(c.fmt(Decimal("1234567.5")), "1,234,567.50")
        self.assertEqual(c.fmt(Decimal("-0.5")), "-0.50")
        self.assertEqual(c.fmt(None), "n/a")
        self.assertEqual(c.dec("0.10") + c.dec("0.20"), Decimal("0.30"))
        self.assertEqual(c.dec(0.1), Decimal("0.1"))
        self.assertEqual(c.dec(" 12.5 "), Decimal("12.5"))
        for bad in ("1,5", "abc", "", None, True, "NaN", "Infinity", "1e400", [1]):
            self.assertIsNone(c.dec(bad), bad)
        s = c.Sums()
        s.add(Decimal("0.10"), "EUR")
        s.add(Decimal("0.20"), "EUR")
        s.add(Decimal("1"), "USD")
        self.assertEqual(str(s), "EUR 0.30 (2); USD 1.00 (1)")
        self.assertEqual(str(c.Sums()), "none")


class UnexpectedCounts(unittest.TestCase):
    def test_unexpected_counts_are_item_counts(self):
        # records() calls r.odd() once per call, not once per odd item, and each section calls it many
        # times (common.py lines 170-179). Two non-object items in invoices.json print as
        # "items that are not objects: 8", and one missing file as "missing: <number of questions>".
        data = syn.rich()
        data["invoices"] += [1, "x"]
        wrong = [line for line in invoices.report(data)
                 if line.startswith("[invoices.unexpected] invoices.json items that are not objects: ")
                 and not line.endswith(": 2")]
        data = syn.rich()
        del data["bank_transactions"]
        wrong += [line for line in bank.report(data)
                  if line.startswith("[bank.unexpected] bank_transactions.json missing: ") and not line.endswith(": 1")]
        self.assertEqual(wrong, [])


if __name__ == "__main__":
    unittest.main()
