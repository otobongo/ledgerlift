"""Tests for scripts/profile_safe.py. Synthetic data only; never the engine output.

Run: python3 -m unittest discover -s scripts -p 'test_*.py'
"""
import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout

import profile_safe as ps

# Made-up personal data. Nothing here may ever appear in profile output.
NAMES = ["Erika Mustermann", "Max Beispiel", "Jana Test"]
EMAILS = ["erika@example.com", "max@example.org", "jana@example.net"]
IBANS = ["DE89370400440532013000", "DE02 1203 0000 0000 2020 51"]
LOGINS = ["emuster", "mbeispiel"]


def sample():
    return {
        "customer": {"name": "Beispiel GmbH", "country": "DE"},
        "users": [
            {"name": NAMES[0], "email": EMAILS[0], "role": "finance_lead"},
            {"name": NAMES[1], "email": EMAILS[1], "role": "tax_advisor"},
            {"name": {"first": "Jana", "last": "Test"}, "email": EMAILS[2], "role": "managing_director"},
        ],
        "loads": [
            {"id": 1, "status": "succeeded"},
            {"id": 2, "status": "failed"},
            {"id": 3, "status": "succeeded"},
            {"id": 4, "status": "succeeded"},
        ],
        "partners": [
            {"id": "K10001", "bank": {"iban": IBANS[0]}, "contact": {"phone": "+49 30 1234567"}},
            {"id": "L20001", "bank": {"iban": IBANS[1]}, "contact": None},
            {"id": "K10002", "iban": IBANS[0], "account_number": 532013000},
        ],
        "invoices": [
            {"number": f"RE-2024-{i:04d}", "amount": f"{100 + i}.50", "currency": "EUR",
             "decided_by": d, "changed_by": LOGINS[i % 2], "confidence": c}
            for i, (d, c) in enumerate([("rule", 1.0), ("model", 0.62), ("fuzzy_reference", 0.79),
                                        ("person", 1.0), ("rule", 0.95)])
        ] + [{"number": "RE-2024-9999", "amount": "-20.00", "currency": "USD",
              "decided_by": "rule", "changed_by": LOGINS[0], "confidence": 0.9}],
        "notes": [f"free text {i} about {NAMES[i % 3]}" for i in range(30)],
    }


def run(data, **kw):
    return ps.profile_text(data, "sample.json", **kw)


class NoPersonalData(unittest.TestCase):
    def setUp(self):
        self.out = run(sample())

    def test_no_names_emails_ibans_or_logins(self):
        for secret in NAMES + EMAILS + IBANS + LOGINS + ["Jana", "Test", "Beispiel GmbH", "1234567"]:
            self.assertNotIn(secret, self.out, secret)

    def test_no_at_sign_in_shown_values(self):
        for line in self.out.splitlines():
            if "values:" in line:
                self.assertNotIn("@", line.split("values:", 1)[1])

    def test_bank_account_number_range_hidden(self):
        self.assertNotIn("532013000", self.out)

    def test_nested_name_parts_hidden(self):
        line = next(l for l in self.out.splitlines() if l.startswith("$.users[].name.first"))
        self.assertNotIn("values:", line)

    def test_changed_by_logins_hidden_even_when_frequent(self):
        line = next(l for l in self.out.splitlines() if l.startswith("$.invoices[].changed_by"))
        self.assertIn("hidden", line)


class UsefulOutput(unittest.TestCase):
    def setUp(self):
        self.lines = {l.split("  |  ")[0]: l for l in run(sample()).splitlines()[1:]}

    def test_rare_status_code_is_shown(self):
        self.assertIn("failed (1)", self.lines["$.loads[].status"])
        self.assertIn("succeeded (3)", self.lines["$.loads[].status"])

    def test_decided_by_values_shown(self):
        line = self.lines["$.invoices[].decided_by"]
        for v in ("rule (3)", "model (1)", "fuzzy_reference (1)", "person (1)"):
            self.assertIn(v, line)

    def test_roles_shown(self):
        self.assertIn("finance_lead (1)", self.lines["$.users[].role"])

    def test_currency_codes_shown_including_rare_one(self):
        line = self.lines["$.invoices[].currency"]
        self.assertIn("EUR (5)", line)
        self.assertIn("USD (1)", line)

    def test_rare_uppercase_ids_hidden(self):
        self.assertNotIn("K10001", self.lines["$.partners[].id"])

    def test_array_counts(self):
        self.assertIn("6 items", self.lines["$.invoices"])
        self.assertIn("4 items", self.lines["$.loads"])

    def test_presence_and_null(self):
        self.assertIn("present 2/3", self.lines["$.partners[].bank"])
        self.assertIn("null x1", self.lines["$.partners[].contact"])

    def test_decimal_string_range(self):
        self.assertIn("range -20.00..104.50", self.lines["$.invoices[].amount"])

    def test_confidence_range(self):
        self.assertIn("range 0.62..1.0", self.lines["$.invoices[].confidence"])

    def test_shapes(self):
        self.assertIn("'A-9999-9999' (6)", self.lines["$.invoices[].number"])

    def test_free_text_reports_many_values_without_content(self):
        line = self.lines["$.notes[]"]
        self.assertIn("many distinct values", line)
        self.assertNotIn("free text", line)


class EdgeCases(unittest.TestCase):
    def test_empty_object_and_list(self):
        self.assertIn("$  |  object x1", run({}))
        self.assertIn("0 items", run([]))

    def test_scalar_root(self):
        self.assertIn("str x1", run("x"))

    def test_max_enum_boundary(self):
        data = {"s": [{"status": f"s{i}"} for i in range(12)]}
        self.assertIn("values:", run(data, max_enum=12, min_count=1))
        self.assertIn("many distinct values", run(data, max_enum=11, min_count=1))

    def test_big_integer_range_hidden(self):
        out = run({"x": [12345678, 1]})
        self.assertNotIn("12345678", out)

    def test_mask(self):
        self.assertEqual(ps.mask("RE-2024-0001"), "A-9999-9999")
        self.assertEqual(ps.mask("Erika Mustermann"), "Aa Aa")
        self.assertTrue(ps.mask("x" * 10 + "-" * 40).endswith("..."))


class Guard(unittest.TestCase):
    def test_guard_refuses_email_and_iban(self):
        with self.assertRaises(ps.UnsafeOutput):
            ps.guard("someone@example.com")
        with self.assertRaises(ps.UnsafeOutput):
            ps.guard(IBANS[0])

    def test_guard_passes_codes(self):
        self.assertEqual(ps.guard("fuzzy_reference"), "fuzzy_reference")


class Main(unittest.TestCase):
    """main() takes the data folder from DATA_DIR only, and only outside the repo."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        for name in ("summary.json", "loads.json"):
            with open(os.path.join(self.dir, name), "w", encoding="utf-8") as fh:
                json.dump(sample(), fh)
        with open(os.path.join(self.dir, "notes.txt"), "w") as fh:
            fh.write("not json")

    def tearDown(self):
        self.tmp.cleanup()

    def run_main(self, argv=(), env=None):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = ps.main(list(argv), env={"DATA_DIR": self.dir} if env is None else env)
        return code, buf.getvalue()

    def test_profiles_every_json_file_in_data_dir(self):
        code, out = self.run_main()
        self.assertEqual(code, 0)
        self.assertIn("== loads.json", out)
        self.assertIn("== summary.json", out)
        self.assertNotIn("notes.txt", out)
        for secret in NAMES + EMAILS + IBANS:
            self.assertNotIn(secret, out)

    def test_labels_are_file_names_not_paths(self):
        _, out = self.run_main()
        self.assertNotIn(self.dir, out)

    def test_named_files_only(self):
        _, out = self.run_main(["summary.json"])
        self.assertIn("== summary.json", out)
        self.assertNotIn("== loads.json", out)

    def test_refuses_paths_as_names(self):
        with self.assertRaises(ps.ConfigError):
            self.run_main([os.path.join(self.dir, "summary.json")])
        with self.assertRaises(ps.ConfigError):
            self.run_main(["../summary.json"])

    def test_refuses_without_data_dir(self):
        for env in ({}, {"DATA_DIR": ""}, {"DATA_DIR": "   "}):
            with self.assertRaises(ps.ConfigError):
                self.run_main(env=env)

    def test_refuses_data_dir_inside_repo(self):
        for inside in (ps.REPO_ROOT, ps.REPO_ROOT / "engine-output", ps.REPO_ROOT / "fixtures"):
            with self.assertRaises(ps.ConfigError):
                self.run_main(env={"DATA_DIR": str(inside)})

    def test_refuses_missing_folder(self):
        with self.assertRaises(ps.ConfigError):
            self.run_main(env={"DATA_DIR": os.path.join(self.dir, "nope")})

    def test_refuses_empty_folder(self):
        with tempfile.TemporaryDirectory() as empty:
            with self.assertRaises(ps.ConfigError):
                self.run_main(env={"DATA_DIR": empty})

    def test_missing_named_file_errors(self):
        with self.assertRaises(FileNotFoundError):
            self.run_main(["absent.json"])


if __name__ == "__main__":
    unittest.main()
