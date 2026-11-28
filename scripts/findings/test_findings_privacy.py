"""Privacy tests for scripts/findings: no personal value or record id may reach the output.

Synthetic data only (synthetic.py); the real engine output is never touched.
Run from the repo root:
    python3 -B -m unittest discover -s scripts/findings -p 'test_*.py'
"""
import sys
import unittest
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import run_all  # noqa: E402
import synthetic as syn  # noqa: E402

EMAIL = "erwina.qzvmail@example.invalid"
IBAN = syn.de_iban(50010517, 5407324)
IBAN_SPACED = " ".join(IBAN[i:i + 4] for i in range(0, len(IBAN), 4))
IDS = ["RE-2024-81001", "ER-L20001-81004", "K10001", "D0001", "TX810001"]

# Allowed system texts (printed after masking ids and refusing e-mail/IBAN).
SYSTEM_TEXTS = {
    "load error": ("summary", "loads", 2, "error"),
    "can_see": ("summary", "customer", "users", 0, "can_see"),
    "model_input": ("invoices", 1, "classification", "model_input"),
    "fx.rule": ("invoices", 1, "fx", "rule"),
    "open-items note": ("summary", "open_items_eur_only", "note"),
    "load file": ("summary", "loads", 0, "file"),
    "load started_at": ("summary", "loads", 0, "started_at"),
    "invoice source.file": ("invoices", 0, "source", "file"),
    "history file": ("invoices", 0, "history", 0, "file"),
    "decision reference file": ("decisions", 0, "references", 1, "file"),
}

# Code fields: (path, value goes inside a list). Each one is printed somewhere in run_all.
CODE_FIELDS = {
    "decisions.type": (("decisions", 0, "type"), False),
    "decisions.status": (("decisions", 0, "status"), False),
    "decisions.suggested_option": (("decisions", 2, "suggested_option"), False),
    "decisions.amount_affected.currency": (("decisions", 0, "amount_affected", "currency"), False),
    "invoices.type": (("invoices", 0, "type"), False),
    "invoices.direction": (("invoices", 0, "direction"), False),
    "invoices.classification.decided_by": (("invoices", 0, "classification", "decided_by"), False),
    "invoices.payment.status": (("invoices", 0, "payment", "status"), False),
    "invoices.original.gross.currency": (("invoices", 0, "original", "gross", "currency"), False),
    "invoices.flags[]": (("invoices", 0, "flags"), True),
    "invoices.postings[].account": (("invoices", 0, "postings", 0, "account"), False),
    "bank.match.decided_by": (("bank_transactions", 0, "match", "decided_by"), False),
    "bank.match.kind": (("bank_transactions", 0, "match", "kind"), False),
    "bank.amount.currency": (("bank_transactions", 4, "amount", "currency"), False),
    "partners.type": (("partners", 0, "type"), False),
    "partners.flags[]": (("partners", 0, "flags"), True),
    "partners.country": (("partners", 0, "country"), False),
    "accounts.type": (("accounts", 0, "type"), False),
    "summary.users[].role": (("summary", "customer", "users", 0, "role"), False),
    "summary.loads[].kind": (("summary", "loads", 0, "kind"), False),
    "summary.loads[].status": (("summary", "loads", 0, "status"), False),
    "summary.customer.chart_of_accounts": (("summary", "customer", "chart_of_accounts"), False),
}
# Code-like fields no question prints; a value there must still never appear.
UNPRINTED_CODE_FIELDS = {
    "decisions.options[].id": (("decisions", 2, "options", 0, "id"), False),
}


def leaks(text, markers):
    low = text.lower()
    return [m for m in markers if m.lower() in low]


def inject(path, wrap, v):
    data = syn.rich()
    return syn.put(data, path, [v] if wrap else v)


def safe(code, out, err, secret):
    """True if secret is not in the output: printed run without it, or a refused run that printed nothing."""
    if code == 0:
        return secret.lower() not in out.lower() and secret.lower() not in err.lower()
    return code == 1 and out == "" and secret.lower() not in err.lower()


class NoMarkersInOutput(unittest.TestCase):
    """Every personal or free-text field and every record id is planted; none may be printed."""

    @classmethod
    def setUpClass(cls):
        cls.code, cls.out, cls.err = syn.run_main(syn.rich())

    def assert_clean(self, code, out, err):
        self.assertEqual(code, 0, err)
        self.assertNotIn(syn.CANARY, out.lower())
        self.assertNotIn(syn.CANARY, err.lower())
        self.assertEqual(leaks(out + err, syn.MARKERS), [])

    def test_run_all_prints_no_marker(self):
        self.assert_clean(self.code, self.out, self.err)
        self.assertEqual(self.err, "")

    def test_each_module_alone_prints_no_marker(self):
        for title, fn in run_all.SECTIONS:
            with self.subTest(section=title):
                code, out, err = syn.run_main(syn.rich(), sections=[(title, fn)])
                self.assert_clean(code, out, err)
                self.assertTrue(out.startswith(f"== {title} =="))

    def test_no_question_is_skipped_on_well_formed_data(self):
        self.assertNotIn("error:", self.out)

    def test_allowed_system_texts_are_printed(self):
        # Proves the system-text paths are exercised, so the guard tests below mean something.
        for text in [syn.LOAD_ERROR, syn.MODEL_INPUT, syn.FX_RULE, syn.OPEN_NOTE] + list(syn.CAN_SEE.values()):
            self.assertIn(text, self.out)

    def test_planted_values_really_are_in_the_input(self):
        import json
        blob = json.dumps(syn.rich())
        for marker in syn.RECORD_IDS + syn.IBANS + syn.EMAILS + syn.VAT_IDS:
            self.assertIn(marker, blob)
        for field in ('"contact_person"', '"counterparty_name"', '"why_suggested"', '"question"', '"title"',
                      '"label"', '"effect"', '"description"', '"reference"', '"city"', '"partner_name"'):
            self.assertIn(field, blob)

    def test_checklist_sized_data_prints_no_id_or_marker(self):
        data = syn.checklist()
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 0, err)
        self.assertNotIn(syn.CANARY, out.lower())
        sample_ids = [data["invoices"][0]["id"], data["invoices"][-1]["id"], data["partners"][0]["id"],
                      data["partners"][-1]["id"], data["decisions"][0]["id"], data["bank_transactions"][0]["id"]]
        self.assertEqual(leaks(out, sample_ids + syn.IBANS[:1] + syn.EMAILS[:1] + ["DE813572468"]), [])

    def test_person_decided_classification_name_not_printed(self):
        data = syn.rich()
        cl = data["invoices"][0]["classification"]
        cl.update({"decided_by": "person", "name": "Erwina Qzvperson", "role": "finance_lead"})
        code, out, err = syn.run_main(data)
        self.assert_clean(code, out, err)
        line = syn.value(out, "invoices", "q2", "Person-decided: fields / with a name-like field / with a role field")
        self.assertTrue(line.endswith(" / 1 / 1"), line)


class SystemTextGuards(unittest.TestCase):
    """Allowed system texts: ids masked; e-mail or IBAN refuses the whole run."""

    maxDiff = None

    def assert_refused(self, data, label):
        code, out, err = syn.run_main(data)
        self.assertEqual(code, 1, f"{label}: exit {code}")
        self.assertEqual(out, "", label)
        self.assertIn("Nothing was printed", err)
        self.assertEqual(leaks(err, [EMAIL, IBAN, IBAN_SPACED]), [])

    def test_email_in_system_text_refuses_everything(self):
        for label, path in SYSTEM_TEXTS.items():
            with self.subTest(field=label):
                self.assert_refused(syn.put(syn.rich(), path, f"contact {EMAIL} for help"), label)

    def test_iban_in_system_text_refuses_everything(self):
        for form, iban in (("compact", IBAN), ("spaced", IBAN_SPACED)):
            for label, path in SYSTEM_TEXTS.items():
                with self.subTest(field=label, form=form):
                    self.assert_refused(syn.put(syn.rich(), path, f"paid from {iban} today"), label)

    def test_email_after_the_200_character_cut_still_refuses(self):
        self.assert_refused(syn.put(syn.rich(), SYSTEM_TEXTS["load error"], "x" * 250 + " " + EMAIL), "long")

    def test_long_system_text_is_cut(self):
        code, out, err = syn.run_main(syn.put(syn.rich(), SYSTEM_TEXTS["load error"], "y" * 250 + " TAILMARK"))
        self.assertEqual(code, 0, err)
        self.assertIn("...(cut)", out)
        self.assertNotIn("TAILMARK", out)

    def test_record_id_in_system_text_is_masked_or_refused(self):
        for rid in IDS:
            for label, path in SYSTEM_TEXTS.items():
                with self.subTest(field=label, id=rid):
                    code, out, err = syn.run_main(syn.put(syn.rich(), path, f"see {rid} for details"))
                    self.assertTrue(safe(code, out, err, rid), f"{rid} printed from {label}")
                    if code == 0:
                        self.assertIn("see <id> for details", out)

    def test_record_id_joined_by_underscore_in_system_text_is_masked_or_refused(self):
        # File names and error texts often join words with "_" (export_K10001.csv). The id pattern
        # needs a word boundary, so "_K10001" is neither masked by system_text() nor caught by check_line().
        leaked = []
        for rid in IDS:
            for label in ("load file", "invoice source.file", "load error"):
                for text in (f"export_{rid}.csv", f"{rid}_v2.csv"):
                    code, out, err = syn.run_main(syn.put(syn.rich(), SYSTEM_TEXTS[label], text))
                    if not safe(code, out, err, rid):
                        leaked.append(f"{label}: {text}")
        self.assertEqual(leaked, [], "record ids printed in clear")

    def test_iban_written_with_dashes_or_in_lower_case_is_refused(self):
        # IBAN_LIKE only knows upper-case letters and optional single spaces between characters.
        dashed = "-".join(IBAN[i:i + 4] for i in range(0, len(IBAN), 4))
        leaked = []
        for form, iban in (("dashes", dashed), ("lower case", IBAN.lower())):
            for label in ("load error", "can_see", "fx.rule"):
                code, out, err = syn.run_main(syn.put(syn.rich(), SYSTEM_TEXTS[label], f"paid from {iban} today"))
                if not safe(code, out, err, iban):
                    leaked.append(f"{label}: {form}")
        self.assertEqual(leaked, [], "IBANs printed in clear")


class CodeFieldGuards(unittest.TestCase):
    """A personal value inside a code field may print only as a shape (or the run is refused)."""

    maxDiff = None

    @classmethod
    def setUpClass(cls):
        cls.base = syn.run_main(syn.rich())[1]

    def test_baseline_prints_no_shapes(self):
        self.assertNotIn("shape:", self.base)

    def test_two_word_name_in_code_field_prints_as_shape(self):
        name = "Erwina Qzvcode"
        for label, (path, wrap) in CODE_FIELDS.items():
            with self.subTest(field=label):
                code, out, err = syn.run_main(inject(path, wrap, name))
                self.assertEqual(code, 0, err)
                self.assertNotIn(syn.CANARY, out.lower())
                self.assertIn("shape:Aa Aa", out, f"{label} was not printed at all")

    def test_single_word_name_in_code_field_prints_as_shape(self):
        # code() lets any value through that matches ^[A-Za-z0-9_.:-]{1,40}$, so a surname, a login
        # ("e.qzvmeier") or a city in a code field prints in clear. Realistic for decided_by = person.
        leaked = []
        for value in ("Qzvmeier", "e.qzvmeier"):
            for label, (path, wrap) in {**CODE_FIELDS, **UNPRINTED_CODE_FIELDS}.items():
                code, out, err = syn.run_main(inject(path, wrap, value))
                if not safe(code, out, err, value):
                    leaked.append(f"{label}={value}")
        self.assertEqual(leaked, [], "names printed in clear from code fields")

    def test_email_or_iban_in_code_field_never_prints(self):
        for secret in (EMAIL, IBAN, IBAN_SPACED, "DE813572468"):
            for label, (path, wrap) in {**CODE_FIELDS, **UNPRINTED_CODE_FIELDS}.items():
                with self.subTest(field=label, value=secret):
                    code, out, err = syn.run_main(inject(path, wrap, secret))
                    self.assertTrue(safe(code, out, err, secret), f"{secret} printed from {label}")

    def test_record_id_in_code_field_never_prints(self):
        for rid in IDS:
            for label, (path, wrap) in {**CODE_FIELDS, **UNPRINTED_CODE_FIELDS}.items():
                with self.subTest(field=label, id=rid):
                    code, out, err = syn.run_main(inject(path, wrap, rid))
                    self.assertTrue(safe(code, out, err, rid), f"{rid} printed from {label}")


if __name__ == "__main__":
    unittest.main()
