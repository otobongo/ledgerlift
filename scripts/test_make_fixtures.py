"""Tests for scripts/make_fixtures.py, on synthetic data only (scripts/fixtures_synthetic.py).

The real engine output is never read, listed or named here. DATA_DIR is always a fresh temp
folder outside the repository holding synthetic files; --out is always a fresh temp folder
inside the repository (the script refuses anything else) and is removed after each test.

Run from the repo root:
    python3 -B -m unittest discover -s scripts -p 'test_*.py'

Leak tests plant "zqx" in every personal value (see fixtures_synthetic.py), feed the script
names in other forms, and pass when the script either refuses (exit 1, nothing written) or
writes files in which no planted value survives in any form.
"""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import fixtures_synthetic as syn  # noqa: E402
import make_fixtures as mf  # noqa: E402

REPO_ROOT = HERE.parent
SCRIPT = HERE / "make_fixtures.py"
FILES = ("summary", "invoices", "bank_transactions", "decisions", "partners", "accounts")
OUTPUT_NAMES = sorted([f"{s}.json" for s in FILES] + ["README.md"])
TMP_PREFIX = ".tmp-test-make-fixtures-"
MODES = ("--full", "--sample")
CANARY = syn.CANARY

# Fields the script may replace; everything else must come out exactly as it went in.
SCRUBBED = {
    "partners": {"name", "contact_person", "email", "iban", "vat_id", "city"},
    "invoices": {"partner_name", "description", "classification.rule"},
    "bank_transactions": {"counterparty_name", "counterparty_iban", "reference"},
    "decisions": {"title", "question", "why_suggested", "options[].label", "options[].effect"},
    "accounts": set(),
}
SAMPLE_SUMMARY_RECOMPUTED = ("counts", "balance_check", "totals_by_currency_original")
PATH_TOKEN = re.compile(r"<README\.md>|[A-Za-z_]+(?:\[\])?(?:\.[A-Za-z_:]+(?:\[\])?)*")


# --------------------------------------------------------------------------- helpers

def inside_repo(path):
    p = Path(path).resolve()
    return p == REPO_ROOT or REPO_ROOT in p.parents


def strings_of(node):
    if isinstance(node, dict):
        for v in node.values():
            yield from strings_of(v)
    elif isinstance(node, list):
        for v in node:
            yield from strings_of(v)
    elif isinstance(node, str):
        yield node


def planted_hits(texts, runs):
    """Planted values found in {name: text}: the canary in any letter case anywhere, and planted
    IBAN / VAT digit runs inside any one string once spaces and punctuation are removed."""
    hits = []
    for name, text in texts.items():
        low = text.casefold()
        i = low.find(CANARY)
        if i >= 0:
            hits.append(f"{name}: ...{text[max(0, i - 40):i + 40]!r}...")
        try:
            pieces = list(strings_of(json.loads(text))) if name.endswith(".json") else text.splitlines()
        except ValueError:
            pieces = text.splitlines()
        for s in pieces:
            norm = re.sub(r"[\W_]+", "", s.casefold())
            for run in runs:
                if run in norm:
                    hits.append(f"{name}: planted IBAN/VAT run {run!r} in {s!r}")
    return hits


def diff_paths(a, b, path=""):
    """(generic path, kind) where b differs from a. kind: keys (set or order), length, type, value."""
    if isinstance(a, dict):
        if not isinstance(b, dict):
            return [(path, "type")]
        if list(a) != list(b):
            return [(path, "keys")]
        out = []
        for k in a:
            out += diff_paths(a[k], b[k], f"{path}.{k}" if path else k)
        return out
    if isinstance(a, list):
        if not isinstance(b, list):
            return [(path, "type")]
        if len(a) != len(b):
            return [(path, "length")]
        out = []
        for x, y in zip(a, b):
            out += diff_paths(x, y, path + "[]")
        return out
    if type(a) is not type(b):
        return [(path, "type")]
    return [] if a == b else [(path, "value")]


def shape(s):
    return re.sub(r"[a-z]", "a", re.sub(r"[A-Z]", "A", re.sub(r"\d", "9", s)))


def problem_line_ok(line):
    m = re.fullmatch(r"  - original [a-z_]+ value found in the output: \d+ value\(s\), in (.+)", line)
    if m:
        return all(PATH_TOKEN.fullmatch(x) for x in m.group(1).split(", "))
    m = re.fullmatch(r"  - (?:e-mail outside example\.com / example\.org|IBAN-shaped text the faker did "
                     r"not make): \d+ in (.+)", line)
    if m:
        return bool(PATH_TOKEN.fullmatch(m.group(1)))
    return bool(re.fullmatch(r"  - a fake equals an original [a-z_]+ value: \d+", line)
                or re.fullmatch(r"  - [a-z_.\[\]+ ():]+: \d+ unresolved", line))


class Result:
    def __init__(self, code, stdout, stderr, out):
        self.code, self.stdout, self.stderr, self.out = code, stdout, stderr, out
        self.exists = out.exists()
        self.names = sorted(p.name for p in out.iterdir()) if self.exists else []
        self.texts = {n: (out / n).read_text(encoding="utf-8") for n in self.names if (out / n).is_file()}
        self.data = {}
        for s in FILES:
            try:
                self.data[s] = json.loads(self.texts[f"{s}.json"])
            except (KeyError, ValueError):
                pass
        self.raw = {n: (out / n).read_bytes() for n in self.names if (out / n).is_file()}


class Base(unittest.TestCase):
    def setUp(self):
        self.repo_tmp = Path(tempfile.mkdtemp(prefix=TMP_PREFIX, dir=REPO_ROOT))
        self.addCleanup(shutil.rmtree, self.repo_tmp, True)
        self.ext_tmp = Path(tempfile.mkdtemp(prefix="make-fixtures-test-")).resolve()
        self.addCleanup(shutil.rmtree, self.ext_tmp, True)
        if inside_repo(self.ext_tmp):
            self.fail("the system temp folder sits inside the repository")
        self._n = 0

    def fresh(self, parent):
        self._n += 1
        return parent / f"t{self._n:03d}"

    def write_data(self, data):
        folder = self.fresh(self.ext_tmp)
        folder.mkdir()
        for stem, value in data.items():
            (folder / f"{stem}.json").write_text(json.dumps(value, ensure_ascii=False, indent=1), encoding="utf-8")
        return folder

    def run_main(self, data, *args, out=None, env=None):
        out = out or self.fresh(self.repo_tmp)
        if env is None:
            env = {"DATA_DIR": str(self.write_data(data))}
        so, se = io.StringIO(), io.StringIO()
        code = mf.main(list(args) + ["--out", str(out)], env=env, stdout=so, stderr=se)
        return Result(code, so.getvalue(), se.getvalue(), out)

    def run_ok(self, data, *args):
        r = self.run_main(data, *args)
        self.assertEqual(r.code, 0, f"exit {r.code}: {r.stderr}")
        self.assertEqual(r.names, OUTPUT_NAMES)
        return r

    def assert_nothing_written(self, r):
        self.assertFalse(r.exists, f"exit {r.code} but the output folder was created: {r.names}")

    def assert_safe(self, r, runs):
        """Refused with nothing written, or written with no planted value in any form."""
        self.assertEqual(planted_hits({"stdout": r.stdout, "stderr": r.stderr}, runs), [],
                         "a planted value was printed")
        self.assertIn(r.code, (0, 1), r.stderr)
        if r.code == 1:
            self.assert_nothing_written(r)
            for line in r.stderr.splitlines()[1:]:
                self.assertTrue(problem_line_ok(line), f"refusal line is not counts and paths: {line!r}")
            return
        self.assertEqual(r.names, OUTPUT_NAMES)
        hits = planted_hits(r.texts, runs)
        self.assertEqual(hits, [], "planted personal value written to the fixtures:\n  " + "\n  ".join(hits))

    def assert_safe_both(self, data, *extra):
        runs = syn.planted_runs(data)
        for mode in MODES:
            with self.subTest(mode=mode):
                self.assert_safe(self.run_main(data, mode, *extra), runs)

    # attack helpers: put text into the malformed-VAT decision of K00009 (partner-level, so it is
    # always in the sample too)
    def attack(self, text, field="title", option=None):
        data = syn.build()
        d = next(d for d in syn.decisions_of(data, "malformed_vat_id") if d["references"] == [{"partner": "K00009"}])
        if option is None:
            d[field] = text
        else:
            d["options"][0][option] = text
        self.assert_safe_both(data)


def k1(data=None):
    return syn.partner(data or syn.build(), "K00001")


# --------------------------------------------------------------------------- 1. leaks

class LeakBaseline(Base):
    def test_base_data_writes_no_planted_value_in_either_mode(self):
        data = syn.build()
        runs = syn.planted_runs(data)
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode)
                self.assert_safe(r, runs)
                self.assertNotIn("@", r.stdout)

    def test_every_personal_field_is_replaced(self):
        data = syn.build()
        r = self.run_ok(data, "--full")
        pin = {p["id"]: p for p in data["partners"]}
        for p in r.data["partners"]:
            for f in ("name", "contact_person", "email", "iban"):
                self.assertNotEqual(p[f], pin[p["id"]][f], f"{p['id']}.{f}")
            self.assertTrue(p["email"].endswith(("@example.com", "@example.org")), p["email"])
            self.assertTrue(p["iban"].startswith("DE") and p["iban"][4:12] == "00000000", p["iban"])
            self.assertEqual(int(p["iban"][4:] + "1314" + p["iban"][2:4]) % 97, 1, "fake IBAN check digits")
            if p["vat_id"] is not None:
                self.assertNotEqual(p["vat_id"], pin[p["id"]]["vat_id"])
        users = r.data["summary"]["customer"]["users"]
        self.assertTrue(all(u["name"].endswith("(sample)") for u in users), users)

    def test_partner_specific_rule_is_replaced_whole_and_shared_rule_kept(self):
        data = syn.build()
        r = self.run_ok(data, "--full")
        rules = Counter(dget(i, "classification", "rule") for i in r.data["invoices"])
        self.assertNotIn(syn.PARTNER_SPECIFIC_RULE, rules)
        self.assertIn(syn.SUPPLIER_DEFAULT_RULE, rules)
        self.assertIn(syn.REV_RULES[19], rules)


def dget(obj, *path):
    for k in path:
        obj = obj.get(k) if isinstance(obj, dict) else None
    return obj


class OptionTemplateWords(Base):
    """Option texts that are the same fixed template in every question of a type (two or more
    questions about two or more partners) are not personal: a word in them that also occurs in a
    personal field must not be replaced by `redacted`."""

    def test_shared_option_effect_keeps_a_word_that_is_also_in_a_description(self):
        data = syn.build()
        data["invoices"][0]["description"] = "Service contract"
        effect = "Validated against the EU VIES service."
        for d in syn.decisions_of(data, "malformed_vat_id"):
            d["options"][0]["effect"] = effect
        r = self.run_ok(data, "--full")
        effects = [o["effect"] for d in r.data["decisions"] if d["type"] == "malformed_vat_id" for o in d["options"]]
        self.assertIn(effect, effects)
        self.assertFalse(any(mf.REDACTED in o.get(k, "") for d in r.data["decisions"] for o in d["options"] for k in ("label", "effect")))
        self.assert_safe(r, syn.planted_runs(data))

    def test_option_text_in_one_question_only_is_still_scrubbed(self):
        data = syn.build()
        data["invoices"][0]["description"] = "Service contract"
        d = next(d for d in syn.decisions_of(data, "malformed_vat_id"))
        d["options"][0]["effect"] = "Validated against the EU VIES service."
        r = self.run_ok(data, "--full")
        out = next(x for x in r.data["decisions"] if x["id"] == d["id"])
        self.assertEqual(out["options"][0]["effect"], f"Validated against the EU VIES {mf.REDACTED}.")


class LeakDecisionTextHandled(Base):
    """Forms the script is expected to catch (replace, or refuse)."""

    def test_partner_name_in_every_decision_field(self):
        name = k1()["name"]
        for field in ("title", "question", "why_suggested"):
            with self.subTest(field=field):
                self.attack(f"Booked for {name} last year", field)
        for option in ("label", "effect"):
            with self.subTest(option=option):
                self.attack(f"Booked for {name} last year", option=option)

    def test_partner_name_upper_and_lower_case(self):
        name = k1()["name"]
        self.attack(f"Booked for {name.upper()} last year")
        self.attack(f"Booked for {name.lower()} last year")

    def test_partner_name_without_or_with_other_legal_form(self):
        self.attack("Booked for Zqxbrünner Zqxstähl last year")
        self.attack("Booked for Zqxbrünner Zqxstähl AG last year")

    def test_partner_name_english_possessive(self):
        self.attack("Zqxbrünner Zqxstähl's order")

    def test_partner_name_german_genitive(self):
        self.attack("Zqxbrünner Zqxstähls Bestellung")

    def test_sharp_s_written_as_ss(self):
        self.attack("Booked for Zqxweiss Zqxhandel last year")
        self.attack("Booked for ZQXWEISS ZQXHANDEL last year")

    def test_partner_first_word_inside_quotes(self):
        self.attack("Partner 'Zqxbrünner' asked for a new VAT ID")

    def test_contact_person_full_name_other_case(self):
        self.attack(f"Ask {k1()['contact_person'].upper()} for the VAT ID")

    def test_contact_person_possessive(self):
        self.attack("Ask Zqxjürgen Zqxkontakts office")

    def test_email_exact_and_upper_case(self):
        email = k1()["email"]
        self.attack(f"Ask {email} for the VAT ID")
        self.attack(f"Ask mailto:{email.upper()} for the VAT ID")

    def test_iban_exact_lower_case_spaced_dashed(self):
        iban = k1()["iban"]
        spaced = " ".join(iban[i:i + 4] for i in range(0, len(iban), 4))
        for text in (f"Paid from {iban}", f"Paid from {iban.lower()}", f"Paid from {spaced}",
                     f"Paid from {spaced.replace(' ', '-')}", f"Paid from {spaced.lower()}"):
            with self.subTest(text=text):
                self.attack(text)

    def test_vat_id_exact_lower_case_digits_only(self):
        vat = syn.partner(syn.build(), "K00003")["vat_id"]
        for text in (f"VAT ID {vat} is valid", f"VAT ID {vat.lower()} is valid",
                     f"Tax number {vat[2:]} is valid"):
            with self.subTest(text=text):
                self.attack(text)

    def test_city_exact_and_upper_case(self):
        self.attack("Delivered to Zqxbürg last year")
        self.attack("Delivered to ZQXBÜRG last year")

    def test_user_name_exact(self):
        self.attack("Checked by Zqxlena Zqxleiter on Monday")

    def test_description_exact_unquoted(self):
        self.attack("Mostly Zqxakku Zqxbohrer orders")

    def test_bank_reference_quoted_whole_and_part(self):
        self.attack("The bank text 'Zqxanzahlung Zqxprojekt' has no invoice number in it.", "why_suggested")
        self.attack("The bank text 'Zqxanzahlung' has no invoice number in it.", "why_suggested")

    def test_unknown_email_or_iban_in_decision_text_is_refused(self):
        self.attack("Ask zqxfremd@zqxirgendwo.test for the VAT ID")
        other = syn.de_iban(syn.IBAN_BANK_CODE, 5512345678)
        self.attack(f"Paid from {other}")

    def test_classification_rule_naming_a_partner(self):
        data = syn.build()
        for inv in data["invoices"]:
            if inv["partner_id"] in ("K00003", "K00005", "K00006") and inv["classification"]["decided_by"] == "rule":
                inv["classification"]["rule"] = "Rule for Zqxbrünner Zqxstähl orders, 19 % USt"
        self.assert_safe_both(data)


class LeakBankReference(Base):
    """References are rebuilt from record ids plus neutral words."""

    def put_reference(self, text):
        data = syn.build()
        tx = next(t for t in data["bank_transactions"] if t["reference"] == syn.UNMATCHED_IN[0][2])
        tx["reference"] = text
        self.assert_safe_both(data)

    def test_contact_surname_partner_name_city_in_reference(self):
        for text in ("Zqxkontakt RE-2024-00001", "Zqxbrünner RE-2024-00001 Zqxbürg",
                     "ZQXBRUENNER ZQXSTAEHL Rechnung RE-2024-00001", "zqxjuergen.post"):
            with self.subTest(text=text):
                self.put_reference(text)

    def test_iban_and_vat_in_reference_whole_or_split(self):
        iban = k1()["iban"]
        vat = syn.partner(syn.build(), "K00003")["vat_id"]
        for text in (f"IBAN {iban} RE-2024-00001", f"IBAN {iban[:12]} / {iban[12:]} RE-2024-00001",
                     f"{iban[:4]} {iban[4:8]} {iban[8:12]}, {iban[12:16]} {iban[16:]}", f"USt-ID {vat}",
                     f"USt {vat[:5]} {vat[5:]}"):
            with self.subTest(text=text):
                self.put_reference(text)

    def test_short_malformed_vat_in_reference(self):
        # "DE97531" has the shape of a record id (2 letters + 5 digits), which the reference
        # scrubber keeps; the self-check must then refuse.
        self.put_reference("VAT DE97531 RE-2024-00001")


class LeakDecisionTextVariants(Base):
    """Name forms the scrubber does not know. Each one must not reach a written file."""

    def test_leak_partner_umlaut_written_as_ue(self):
        self.attack("Booked for Zqxbruenner Zqxstaehl last year")

    def test_leak_partner_ue_in_data_written_as_umlaut(self):
        # The base data spells L00001's bank counterparty with ü, which teaches the scrubber that
        # spelling. Here the ü form appears only in the decision text.
        data = syn.build()
        for t in data["bank_transactions"]:
            if t["counterparty_name"] == "Zqxmüller Zqxbau KG":
                t["counterparty_name"] = "Zqxmueller Zqxbau KG"
        d = next(d for d in syn.decisions_of(data, "malformed_vat_id") if d["references"] == [{"partner": "K00009"}])
        d["title"] = "Booked for Zqxmüller Zqxbau last year"
        self.assert_safe_both(data)

    def test_partner_ue_in_data_written_as_umlaut_known_from_bank(self):
        # Same text, but the ü spelling also occurs as a bank counterparty: the scrubber knows it.
        self.attack("Booked for Zqxmüller Zqxbau last year")

    def test_leak_partner_umlaut_dropped(self):
        self.attack("Booked for Zqxbrunner Zqxstahl last year")

    def test_leak_partner_name_with_extra_spaces(self):
        self.attack("Booked for Zqxbrünner  Zqxstähl GmbH last year")

    def test_leak_partner_name_with_punctuation(self):
        self.attack("Booked for Zqxbrünner-Zqxstähl last year")

    def test_leak_partner_first_word_only(self):
        self.attack("Booked for Zqxbrünner last year")

    def test_leak_partner_last_word_only(self):
        self.attack("Booked for Zqxstähl last year")

    def test_leak_contact_surname_alone(self):
        self.attack("Ask Mr Zqxkontakt for the VAT ID")

    def test_leak_contact_first_name_alone(self):
        self.attack("Ask Zqxjürgen for the VAT ID")

    def test_leak_email_local_part_alone(self):
        self.attack("Ask zqxjuergen.post for the VAT ID")

    def test_leak_email_domain_alone(self):
        self.attack("See zqxbruenner-01.test for the VAT ID")

    def test_leak_iban_split_in_two_pieces(self):
        iban = k1()["iban"]
        self.attack(f"Paid from {iban[:4]} {iban[4:8]} {iban[8:12]}, account {iban[12:16]} {iban[16:]}")

    def test_leak_vat_id_with_spaces(self):
        vat = syn.partner(syn.build(), "K00003")["vat_id"]
        self.attack(f"VAT ID {vat[:2]} {vat[2:5]} {vat[5:8]} {vat[8:]} is valid")

    def test_leak_city_umlaut_written_as_ue(self):
        self.attack("Delivered to Zqxbuerg last year")

    def test_leak_bank_reference_text_unquoted(self):
        self.attack("The bank text Zqxanzahlung Zqxprojekt has no invoice number in it.", "why_suggested")

    def test_leak_user_name_possessive(self):
        # user names are a "soft" category: exempt from the check when inside a text the
        # scrubber left unchanged, which is exactly what an unrecognised form produces.
        self.attack("Checked against Zqxlena Zqxleiters notes")

    def test_leak_description_with_suffix(self):
        self.attack("Mostly Zqxakku Zqxbohrers and spare parts")

    def test_leak_contact_surname_in_rule_shared_by_three_partners(self):
        data = syn.build()
        done = set()
        for inv in data["invoices"]:
            if inv["partner_id"] in ("K00003", "K00005", "K00006") and inv["partner_id"] not in done:
                inv["classification"]["rule"] = "Revenue rule signed off by Zqxkontakt, 19 % USt"
                done.add(inv["partner_id"])
        self.assertEqual(len(done), 3)
        self.assert_safe_both(data)

    def test_leak_contact_name_inside_kept_load_error(self):
        data = syn.build()
        data["summary"]["loads"][2]["error"] = "Timed out while matching the payment from Zqxjürgen Zqxkontakt."
        self.assert_safe_both(data)


# --------------------------------------------------------------------------- 2. refusals

class Refusals(Base):
    def forced_leak(self):
        data = syn.build()
        vat = syn.partner(data, "K00003")["vat_id"]
        d = syn.decisions_of(data, "malformed_vat_id")[0]
        d["title"] = f"Tax number {vat[2:]} and {k1(data)['contact_person']}s office"
        return data

    def test_forced_leak_refuses_and_writes_no_folder(self):
        data = self.forced_leak()
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_main(data, mode)
                self.assertEqual(r.code, 1, r.stderr)
                self.assert_nothing_written(r)
                self.assertEqual(r.stdout, "")
                lines = r.stderr.splitlines()
                self.assertEqual(lines[0], "make_fixtures: refused, nothing was written.")
                self.assertGreater(len(lines), 1)
                for line in lines[1:]:
                    self.assertTrue(problem_line_ok(line), repr(line))
                self.assertEqual(planted_hits({"stderr": r.stderr}, syn.planted_runs(data)), [])

    def test_forced_leak_leaves_existing_output_folder_untouched(self):
        out = self.fresh(self.repo_tmp)
        out.mkdir()
        (out / "summary.json").write_text("old\n", encoding="utf-8")
        r = self.run_main(self.forced_leak(), "--sample", out=out)
        self.assertEqual(r.code, 1)
        self.assertEqual(r.names, ["summary.json"])
        self.assertEqual(r.texts["summary.json"], "old\n")

    def test_unknown_email_iban_and_dangling_reference_refuse(self):
        data = syn.build()
        d = syn.decisions_of(data, "malformed_vat_id")[0]
        d["why_suggested"] = "Ask zqxother@zqxmail.test"
        r = self.run_main(data, "--full")
        self.assertEqual(r.code, 1)
        self.assert_nothing_written(r)
        self.assertIn("e-mail outside example.com / example.org: 1 in decisions[].why_suggested", r.stderr)
        data = syn.build()
        data["invoices"][0]["partner_id"] = "K99999"
        r = self.run_main(data, "--full")
        self.assertEqual(r.code, 1)
        self.assert_nothing_written(r)
        self.assertIn("invoices[].partner_id: 1 unresolved", r.stderr)

    def test_unexpected_shape_refuses_and_prints_type_only(self):
        data = syn.build()
        data["invoices"][0]["decision_ids"] = [["zqxlist"]]
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_main(data, mode)
                self.assertEqual(r.code, 1)
                self.assert_nothing_written(r)
                self.assertEqual(r.stderr, "make_fixtures: unexpected data shape (TypeError); nothing was written.\n")

    # DATA_DIR ----------------------------------------------------------------------------------
    def data_dir_refused(self, env, needle):
        out = self.fresh(self.repo_tmp)
        so, se = io.StringIO(), io.StringIO()
        code = mf.main(["--out", str(out)], env=env, stdout=so, stderr=se)
        self.assertEqual(code, 2, se.getvalue())
        self.assertIn(needle, se.getvalue())
        self.assertFalse(out.exists())
        self.assertEqual(so.getvalue(), "")

    def test_data_dir_unset_blank_not_a_folder(self):
        self.data_dir_refused({}, "DATA_DIR is not set")
        self.data_dir_refused({"DATA_DIR": ""}, "DATA_DIR is not set")
        self.data_dir_refused({"DATA_DIR": "   \t"}, "DATA_DIR is not set")
        f = self.ext_tmp / "a-file.json"
        f.write_text("{}", encoding="utf-8")
        self.data_dir_refused({"DATA_DIR": str(f)}, "not a folder")
        self.data_dir_refused({"DATA_DIR": str(self.ext_tmp / "missing")}, "not a folder")

    def test_data_dir_inside_repo_any_spelling(self):
        msg = "inside this repository"
        scripts = REPO_ROOT / "scripts"
        link = self.ext_tmp / "link-into-repo"
        link.symlink_to(scripts, target_is_directory=True)
        cases = {
            "root": str(REPO_ROOT),
            "subfolder": str(scripts),
            "root swapped case": str(REPO_ROOT).swapcase(),
            "subfolder, repo name upper case": str(REPO_ROOT.parent / REPO_ROOT.name.upper() / "scripts"),
            "trailing slash": str(scripts) + "/",
            "dot dot": str(scripts / ".." / "scripts"),
            "relative": os.path.relpath(scripts, os.getcwd()),
            "symlink from outside": str(link),
            "not yet existing subfolder": str(REPO_ROOT / "no-such-folder"),
        }
        for label, value in cases.items():
            with self.subTest(case=label):
                self.data_dir_refused({"DATA_DIR": value}, msg)

    # --out ---------------------------------------------------------------------------------------
    def out_refused(self, out_arg, data_dir=None):
        empty = self.fresh(self.ext_tmp)
        empty.mkdir()
        so, se = io.StringIO(), io.StringIO()
        code = mf.main(["--out", out_arg], env={"DATA_DIR": str(data_dir or empty)}, stdout=so, stderr=se)
        self.assertEqual(code, 2, se.getvalue())
        self.assertIn("--out", se.getvalue())
        self.assertEqual(so.getvalue(), "")

    def test_out_outside_repo_root_or_git(self):
        # DATA_DIR is an empty folder, so a broken check would still fail before writing.
        a_file = self.repo_tmp / "a-file"
        a_file.write_text("x", encoding="utf-8")
        cases = {
            "repo root": str(REPO_ROOT),
            "repo root, trailing slash": str(REPO_ROOT) + "/",
            "repo root, swapped case": str(REPO_ROOT).swapcase(),
            "repo root via dot dot": str(REPO_ROOT / "scripts" / ".."),
            "escape via dot dot": str(REPO_ROOT / "scripts" / ".." / ".." / "x-out"),
            ".git": str(REPO_ROOT / ".git"),
            ".git subfolder": str(REPO_ROOT / ".git" / "x-out"),
            ".GIT upper case": str(REPO_ROOT / ".GIT" / "x-out"),
            "empty": "",
            "blank": "   ",
            "existing file": str(a_file),
        }
        for label, value in cases.items():
            with self.subTest(case=label):
                self.out_refused(value)

    def test_out_outside_repo_with_real_data_writes_nothing(self):
        outside = self.fresh(self.ext_tmp)
        outside.mkdir()
        link = self.repo_tmp / "link-out"
        link.symlink_to(outside, target_is_directory=True)
        data_dir = self.write_data(syn.build())
        for label, value in {"outside": str(outside), "symlink inside repo to outside": str(link)}.items():
            with self.subTest(case=label):
                self.out_refused(value, data_dir)
                self.assertEqual(list(outside.iterdir()), [])

    def test_empty_customer_name_and_bad_args(self):
        data = syn.build()
        r = self.run_main(data, "--customer-name", "  ")
        self.assertEqual(r.code, 2)
        self.assert_nothing_written(r)
        for args in (("--seed", "abc"), ("--full", "--sample")):
            with redirect_stderr(io.StringIO()):  # argparse prints its usage to sys.stderr
                r = self.run_main(data, *args)
            self.assertEqual(r.code, 2)
            self.assert_nothing_written(r)

    def test_missing_or_broken_input_file(self):
        data = syn.build()
        folder = self.write_data(data)
        (folder / "accounts.json").unlink()
        r = self.run_main(None, env={"DATA_DIR": str(folder)})
        self.assertEqual(r.code, 2)
        self.assertIn("accounts.json is missing", r.stderr)
        (folder / "accounts.json").write_text("[{\"zqx\": ", encoding="utf-8")
        r = self.run_main(None, env={"DATA_DIR": str(folder)})
        self.assertEqual(r.code, 2)
        self.assertNotIn(CANARY, r.stderr.casefold())
        self.assert_nothing_written(r)


# --------------------------------------------------------------------------- 3. links

def link_problems(out):
    """Every reference in a written fixture set that does not resolve (independent of the script)."""
    bad = []
    inv = {r["id"]: r for r in out["invoices"]}
    txs = {t["id"]: t for t in out["bank_transactions"]}
    dec = {d["id"]: d for d in out["decisions"]}
    par = {p["id"]: p for p in out["partners"]}
    acc = {a["account"] for a in out["accounts"]}
    loads = {ld["id"] for ld in out["summary"]["loads"]}
    rows = {}
    for r in out["invoices"]:
        for h in r["history"]:
            rows.setdefault((h["file"], h["row"]), r["id"])
        rows.setdefault((r["source"]["file"], r["source"]["row"]), r["id"])

    def refs_of(d, key):
        return {x.get(key) for x in d["references"] if key in x}

    for stem in ("invoices", "bank_transactions", "decisions", "partners"):
        ids = [x["id"] for x in out[stem]]
        if len(ids) != len(set(ids)):
            bad.append(f"{stem}: repeated ids")
    for r in out["invoices"]:
        iid = r["id"]
        if r["partner_id"] not in par:
            bad.append(f"{iid}: partner_id")
        for did in r["decision_ids"]:
            if did not in dec:
                bad.append(f"{iid}: decision {did} missing")
            elif iid not in refs_of(dec[did], "invoice"):
                bad.append(f"{iid}: decision {did} does not reference it back")
        for p in r["postings"]:
            if p["account"] not in acc:
                bad.append(f"{iid}: posting account")
        if r["classification"]["account"] not in acc:
            bad.append(f"{iid}: classification account")
        if r["source"]["load"] not in loads or any(h["load"] not in loads for h in r["history"]):
            bad.append(f"{iid}: load")
    for t in out["bank_transactions"]:
        tid = t["id"]
        m = t["match"]
        if m is not None:
            bad += [f"{tid}: match invoice {i}" for i in m["invoices"] if i not in inv]
            if "account" in m and m["account"] not in acc:
                bad.append(f"{tid}: match account")
        for did in t.get("decision_ids", []):
            if did not in dec:
                bad.append(f"{tid}: decision {did} missing")
            elif tid not in refs_of(dec[did], "transaction"):
                bad.append(f"{tid}: decision {did} does not reference it back")
        if t["source"]["load"] not in loads or t["source"]["id"] != tid:
            bad.append(f"{tid}: source")
    for d in out["decisions"]:
        did = d["id"]
        for ref in d["references"]:
            if "invoice" in ref and ref["invoice"] not in inv:
                bad.append(f"{did}: invoice {ref['invoice']}")
            if "transaction" in ref:
                if ref["transaction"] not in txs:
                    bad.append(f"{did}: transaction {ref['transaction']}")
                elif did not in txs[ref["transaction"]].get("decision_ids", []):
                    bad.append(f"{did}: transaction does not list it back")
            if "partner" in ref and ref["partner"] not in par:
                bad.append(f"{did}: partner {ref['partner']}")
            if "row" in ref:
                hit = rows.get((ref.get("file"), ref["row"]))
                if hit is None or hit != ref.get("invoice", hit):
                    bad.append(f"{did}: file+row")
                elif did not in inv[hit]["decision_ids"]:
                    bad.append(f"{did}: invoice {hit} does not list it back")
        opts = [o["id"] for o in d["options"]]
        if d["suggested_option"] is not None and d["suggested_option"] not in opts:
            bad.append(f"{did}: suggested_option")
        bad += [f"{did}: option account {o}" for o in opts if re.fullmatch(r"\d{4}", o) and o not in acc]
    for p in out["partners"]:
        if p["source"]["load"] not in loads:
            bad.append(f"{p['id']}: load")
    for ld in out["summary"]["loads"]:
        if "retry_of" in ld and ld["retry_of"] not in loads:
            bad.append(f"{ld['id']}: retry_of")
    return bad


class Links(Base):
    @classmethod
    def setUpClass(cls):
        cls.data = syn.build()

    def outputs(self):
        return {mode: self.run_ok(self.data, mode) for mode in MODES}

    def test_every_reference_resolves_both_ways(self):
        self.assertEqual(link_problems(self.data), [], "the synthetic input itself must be linked")
        for mode, r in self.outputs().items():
            with self.subTest(mode=mode):
                self.assertEqual(link_problems(r.data), [])

    def test_unscrubbed_fields_ids_amounts_order_unchanged(self):
        for mode, r in self.outputs().items():
            for stem in ("invoices", "bank_transactions", "decisions", "partners", "accounts"):
                ins = {x.get("id", x.get("account")): x for x in self.data[stem]}
                outs = r.data[stem]
                order = [x.get("id", x.get("account")) for x in self.data[stem]]
                kept = [x.get("id", x.get("account")) for x in outs]
                with self.subTest(mode=mode, file=stem):
                    self.assertEqual(kept, [i for i in order if i in set(kept)], "record order changed")
                    for x in outs:
                        rid = x.get("id", x.get("account"))
                        bad = [(p, k) for p, k in diff_paths(ins[rid], x) if k != "value" or p not in SCRUBBED[stem]]
                        self.assertEqual(bad, [], f"{rid} changed outside the scrubbed fields")
            with self.subTest(mode=mode, file="summary"):
                s_in, s_out = json.loads(json.dumps(self.data["summary"])), json.loads(json.dumps(r.data["summary"]))
                allowed = {"customer.users[].name"}
                if mode == "--sample":
                    self.assertEqual(list(s_out)[:-1], list(s_in))
                    self.assertEqual(list(s_out)[-1], "fixture")
                    del s_out["fixture"]
                    for key in SAMPLE_SUMMARY_RECOMPUTED:
                        s_in.pop(key), s_out.pop(key)
                    for key in ("receivables", "payables"):
                        s_in["open_items_eur_only"].pop(key), s_out["open_items_eur_only"].pop(key)
                bad = [(p, k) for p, k in diff_paths(s_in, s_out) if k != "value" or p not in allowed]
                self.assertEqual(bad, [])

    def test_sample_records_equal_the_full_records(self):
        outs = self.outputs()
        full, sample = outs["--full"].data, outs["--sample"].data
        for stem in ("invoices", "bank_transactions", "decisions", "partners", "accounts"):
            by = {x.get("id", x.get("account")): x for x in full[stem]}
            for x in sample[stem]:
                self.assertEqual(x, by[x.get("id", x.get("account"))], f"{stem} {x.get('id')}")

    def test_same_original_same_fake_across_files(self):
        for mode, r in self.outputs().items():
            with self.subTest(mode=mode):
                out = r.data
                pin = {p["id"]: p for p in self.data["partners"]}
                fake = {p["id"]: p for p in out["partners"]}
                inv = {i["id"]: i for i in out["invoices"]}
                for i in out["invoices"]:  # includes upper-case and no-legal-form partner_name variants
                    self.assertEqual(i["partner_name"], fake[i["partner_id"]]["name"], i["id"])
                tin = {t["id"]: t for t in self.data["bank_transactions"]}
                by_original = defaultdict(set)
                for t in out["bank_transactions"]:
                    by_original[tin[t["id"]]["counterparty_name"]].add(t["counterparty_name"])
                    if t["match"] and t["match"]["invoices"]:
                        pid = inv[t["match"]["invoices"][0]]["partner_id"]
                        # counterparty spelled in upper case, without legal form, ss for ß, ü for ue
                        self.assertEqual(t["counterparty_name"], fake[pid]["name"], t["id"])
                        if tin[t["id"]]["counterparty_iban"]:
                            self.assertEqual(t["counterparty_iban"], fake[pid]["iban"], t["id"])
                        else:
                            self.assertEqual(t["counterparty_iban"], "")
                self.assertTrue(all(len(v) == 1 for v in by_original.values()), by_original)
                if "K00007" in fake and "K00008" in fake:
                    self.assertEqual(pin["K00007"]["iban"], pin["K00008"]["iban"])
                    self.assertEqual(fake["K00007"]["iban"], fake["K00008"]["iban"])

    def test_decision_titles_name_the_same_fakes_as_the_records(self):
        for mode, r in self.outputs().items():
            with self.subTest(mode=mode):
                out = r.data
                txs = {t["id"]: t for t in out["bank_transactions"]}
                inv = {i["id"]: i for i in out["invoices"]}
                par = {p["id"]: p for p in out["partners"]}
                for d in out["decisions"]:
                    ref = d["references"][0]
                    if d["type"] == "unmatched_receipt":
                        t = txs[ref["transaction"]]
                        self.assertEqual(d["title"], f"Receipt of {t['amount']['amount']} EUR from "
                                                     f"{t['counterparty_name']} without an invoice")
                        self.assertEqual(d["why_suggested"],
                                         f"The bank text '{t['reference']}' has no invoice number in it.")
                    elif d["type"] == "unexplained_refund":
                        t = txs[ref["transaction"]]
                        self.assertEqual(d["title"], f"Refund of {t['amount']['amount'].lstrip('-')} EUR to "
                                                     f"{t['counterparty_name']}")
                    elif d["type"] == "uncertain_classification":
                        i = inv[ref["invoice"]]
                        self.assertEqual(d["title"], f"{i['id']}: '{i['description']}' could be booked to "
                                                     "another account")
                    elif d["type"] == "missing_country":
                        self.assertEqual(d["title"], f"{par[ref['partner']]['name']} has no country")
                    elif d["type"] == "malformed_vat_id" and ref["partner"] == "K00009":
                        p = par["K00009"]
                        self.assertEqual(d["title"], f"VAT ID '{p['vat_id']}' of {p['name']} is malformed")

    def test_malformed_vat_title_quotes_the_partners_fake_vat_id(self):
        # The partner's VAT ID "n/a" becomes "x/x"; the decision title quoting it must say the same.
        for mode, r in self.outputs().items():
            with self.subTest(mode=mode):
                p = next(p for p in r.data["partners"] if p["id"] == "L00002")
                d = next(d for d in r.data["decisions"] if d["references"] == [{"partner": "L00002"}])
                self.assertEqual(d["title"], f"VAT ID '{p['vat_id']}' of {p['name']} is malformed")

    def test_duplicate_partner_title_keeps_the_two_partners_apart(self):
        # K00007 "X GmbH" and K00008 "X" (legal form only differs): fakes "Customer 007" and
        # "Customer 007 B". The duplicate decision's title must name both, not one of them twice.
        for mode, r in self.outputs().items():
            with self.subTest(mode=mode):
                par = {p["id"]: p for p in r.data["partners"]}
                d = syn.decisions_of(r.data, "possible_duplicate_partner")[0]
                a, b = par["K00007"]["name"], par["K00008"]["name"]
                self.assertNotEqual(a, b)
                self.assertEqual(d["title"], f"'{a}' and '{b}' may be the same partner")


# --------------------------------------------------------------------------- 4. sample coverage

class SampleCoverage(Base):
    @classmethod
    def setUpClass(cls):
        cls.data = syn.build()

    def test_sample_shows_every_case(self):
        r = self.run_ok(self.data, "--sample")
        s, full = r.data, self.data
        self.assertLess(len(s["invoices"]), len(full["invoices"]))
        self.assertLess(len(s["bank_transactions"]), len(full["bank_transactions"]))

        def setof(records, fn):
            return {fn(x) for x in records}
        checks = {
            "decision types": lambda x: x["type"],
        }
        self.assertEqual(setof(s["decisions"], checks["decision types"]), setof(full["decisions"], checks["decision types"]))
        for label, fn in {
            "invoice type": lambda i: i["type"],
            "direction, type, original currency": lambda i: (i["direction"], i["type"], i["original"]["gross"]["currency"]),
            "payment status": lambda i: i["payment"]["status"],
            "direction and payment status": lambda i: (i["direction"], i["payment"]["status"]),
            "vat rate": lambda i: i["original"]["vat_rate_percent"],
        }.items():
            with self.subTest(label):
                self.assertEqual(setof(s["invoices"], fn), setof(full["invoices"], fn))
        self.assertEqual({f for i in s["invoices"] for f in i["flags"]}, {f for i in full["invoices"] for f in i["flags"]})
        inv = s["invoices"]
        self.assertTrue(any(i["original"]["gross"]["currency"] == "USD" and "fx" in i for i in inv), "USD with fx")
        self.assertTrue(any(any(h["status_in_export"] == "corrected" for h in i["history"]) for i in inv), "corrected")
        self.assertTrue(any(len(i["history"]) >= 2 and all(h["status_in_export"] != "corrected" for h in i["history"])
                            for i in inv), "plain repeat")
        self.assertTrue(any(i["source"]["row"] != i["history"][-1]["row"] for i in inv if i["history"]),
                        "booked version not the latest")
        model = [i["classification"]["confidence"] for i in inv if i["classification"]["decided_by"] == "model"]
        self.assertTrue(any(c < 0.8 for c in model) and any(c >= 0.8 for c in model), model)
        self.assertTrue(any(i["payment"]["status"] == "overpaid" and not i["decision_ids"]
                            and not any(i["id"] in [x.get("invoice") for x in d["references"]]
                                        for d in s["decisions"] if d["type"] == "overpayment")
                            for i in inv), "overpaid without an overpayment decision")
        self.assertTrue(any(len(i["decision_ids"]) >= 2 for i in inv), "invoice with two decisions")

        def mk(t):
            return (t["match"]["kind"], t["match"]["decided_by"]) if t["match"] else None
        self.assertEqual(setof(s["bank_transactions"], mk), setof(full["bank_transactions"], mk))
        unmatched = [Decimal(t["amount"]["amount"]) for t in s["bank_transactions"] if t["match"] is None]
        self.assertTrue(any(a > 0 for a in unmatched) and any(a < 0 for a in unmatched), "unmatched in and out")
        self.assertTrue(any(t["counterparty_iban"] == "" for t in s["bank_transactions"]), "empty IBAN")
        fuzzy = [t for t in s["bank_transactions"] if t["match"] and t["match"]["decided_by"] == "fuzzy_reference"]
        self.assertEqual({any(i in t["reference"] for i in t["match"]["invoices"]) for t in fuzzy}, {True, False})

        def flags(ps):
            return {f for p in ps for f in p["flags"]}
        self.assertEqual(flags(s["partners"]), flags(full["partners"]))
        used = {i["partner_id"] for i in s["invoices"]}
        self.assertTrue(any(p["id"] not in used and p["id"] not in {i["partner_id"] for i in full["invoices"]}
                            for p in s["partners"]), "partner without invoices")
        self.assertTrue(any(d["amount_affected"] is None for d in s["decisions"]), "decision without an amount")
        self.assertEqual(s["accounts"], full["accounts"])
        self.assertEqual(s["summary"]["loads"], full["summary"]["loads"])
        self.assertEqual([ld["status"] for ld in s["summary"]["loads"]].count("failed"), 1)


# --------------------------------------------------------------------------- 5. summary

class Summary(Base):
    def test_sample_summary_is_recomputed_from_the_written_records(self):
        data = syn.build()
        for seed in ("1130", "7"):
            with self.subTest(seed=seed):
                r = self.run_ok(data, "--sample", "--seed", seed)
                out, s = r.data, r.data["summary"]
                inv, txs, decs = out["invoices"], out["bank_transactions"], out["decisions"]
                c = s["counts"]
                src = data["summary"]["counts"]
                self.assertEqual(c["invoices_loaded"], len(inv))
                self.assertEqual(c["partners_loaded"], len(out["partners"]))
                self.assertEqual(c["bank_transactions_loaded"], len(txs))
                self.assertEqual(c["bank_transactions_matched"], sum(1 for t in txs if t["match"] is not None))
                self.assertEqual(c["open_decisions"], sum(1 for d in decs if d["status"] == "open"))
                by_type = Counter(d["type"] for d in decs)
                self.assertEqual({k: v for k, v in c["open_decisions_by_type"].items() if v}, dict(by_type))
                self.assertEqual(set(c["open_decisions_by_type"]), set(src["open_decisions_by_type"]))
                self.assertEqual(c["invoices_corrected_in_later_export"],
                                 sum(1 for i in inv if any(h["status_in_export"] == "corrected" for h in i["history"])))
                self.assertEqual(c["duplicate_rows_removed"], src["duplicate_rows_removed"])
                self.assertEqual(c["rows_rejected"], src["rows_rejected"])
                self.assertEqual(c["invoice_rows_read"], sum(len(i["history"]) for i in inv)
                                 + src["duplicate_rows_removed"] + src["rows_rejected"])
                debit = sum(Decimal(p["debit"]) for i in inv for p in i["postings"])
                credit = sum(Decimal(p["credit"]) for i in inv for p in i["postings"])
                self.assertEqual(s["balance_check"], {"balanced": debit == credit, "debits_eur": syn.q(debit),
                                                      "credits_eur": syn.q(credit)})
                totals = defaultdict(Decimal)
                for i in inv:
                    g = i["original"]["gross"]
                    totals[f"{i['direction']}:{i['type']}:{g['currency']}"] += Decimal(g["amount"])
                self.assertEqual(s["totals_by_currency_original"], {k: syn.q(v) for k, v in totals.items()})
                oi = {"receivable": Decimal("0"), "payable": Decimal("0")}
                for i in inv:
                    if i["type"] == "invoice" and i["payment"]["open"]["currency"] == "EUR":
                        oi[i["direction"]] += Decimal(i["payment"]["open"]["amount"])
                self.assertEqual(s["open_items_eur_only"]["receivables"], syn.q(oi["receivable"]))
                self.assertEqual(s["open_items_eur_only"]["payables"], syn.q(oi["payable"]))
                self.assertEqual(s["open_items_eur_only"]["note"], data["summary"]["open_items_eur_only"]["note"])
                fx = s["fixture"]
                self.assertEqual(fx["mode"], "sample")
                self.assertEqual(fx["seed"], int(seed))
                self.assertEqual(fx["source_counts"], {k: len(data[k]) for k in
                                                       ("invoices", "bank_transactions", "decisions", "partners", "accounts")})
                self.assertIsInstance(fx["note"], str)

    def test_full_summary_is_the_engines_own(self):
        data = syn.build()
        r = self.run_ok(data, "--full")
        s_in, s_out = data["summary"], r.data["summary"]
        self.assertNotIn("fixture", s_out)
        for key in s_in:
            if key != "customer":
                self.assertEqual(s_out[key], s_in[key], key)
        self.assertEqual([u["role"] for u in s_out["customer"]["users"]], [u["role"] for u in s_in["customer"]["users"]])
        self.assertEqual(s_out["customer"]["name"], syn.CUSTOMER_NAME)

    def test_customer_name_option_replaces_the_name_everywhere(self):
        data = syn.build()
        syn.decisions_of(data, "missing_country")[0]["question"] = f"Does {syn.CUSTOMER_NAME} deliver there?"
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode, "--customer-name", "Sample Customer GmbH")
                self.assertEqual(r.data["summary"]["customer"]["name"], "Sample Customer GmbH")
                for name, text in r.texts.items():
                    self.assertNotIn(syn.CUSTOMER_NAME.casefold(), text.casefold(), name)
                self.assertIn("Sample Customer GmbH", r.texts["README.md"])


# --------------------------------------------------------------------------- 6. determinism

class Determinism(Base):
    def test_same_seed_same_bytes_in_process(self):
        data = syn.build()
        for mode in MODES:
            with self.subTest(mode=mode):
                out = self.fresh(self.repo_tmp)
                first = self.run_main(data, mode, "--seed", "1130", out=out).raw
                shutil.rmtree(out)
                second = self.run_main(data, mode, "--seed", "1130", out=out).raw
                self.assertEqual(sorted(first), OUTPUT_NAMES)
                self.assertEqual(first, second)

    def test_same_seed_same_bytes_across_processes_and_hash_seeds(self):
        data_dir = self.write_data(syn.build())
        out = self.fresh(self.repo_tmp)
        results = []
        for flags, hash_seed in ((["-B"], "1"), (["-B"], "2"), (["-I", "-B"], None)):
            env = {"PATH": os.environ.get("PATH", ""), "DATA_DIR": str(data_dir)}
            if hash_seed:
                env["PYTHONHASHSEED"] = hash_seed
            p = subprocess.run([sys.executable, *flags, str(SCRIPT), "--sample", "--seed", "1130", "--out", str(out)],
                               env=env, capture_output=True, text=True, timeout=120)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertNotIn(CANARY, (p.stdout + p.stderr).casefold())
            results.append({n.name: n.read_bytes() for n in sorted(out.iterdir())})
            shutil.rmtree(out)
        self.assertEqual(sorted(results[0]), OUTPUT_NAMES)
        self.assertEqual(results[0], results[1])
        self.assertEqual(results[0], results[2])

    def test_different_seed_different_sample_same_guarantees(self):
        data = syn.build()
        runs = syn.planted_runs(data)
        ids = {}
        for seed in ("1130", "7", "424242"):
            with self.subTest(seed=seed):
                r = self.run_ok(data, "--sample", "--seed", seed)
                self.assert_safe(r, runs)
                self.assertEqual(link_problems(r.data), [])
                self.assertEqual({d["type"] for d in r.data["decisions"]}, {d["type"] for d in data["decisions"]})
                ids[seed] = tuple(sorted(i["id"] for i in r.data["invoices"])) + \
                    tuple(sorted(t["id"] for t in r.data["bank_transactions"]))
        self.assertEqual(len(set(ids.values())), 3, "different seeds gave the same sample")


# --------------------------------------------------------------------------- 7. edge cases

class EdgeCases(Base):
    def test_all_record_files_empty(self):
        data = syn.build()
        for stem in ("invoices", "bank_transactions", "decisions", "partners", "accounts"):
            data[stem] = []
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode)
                self.assert_safe(r, syn.planted_runs(syn.build()))
                for stem in ("invoices", "bank_transactions", "decisions", "partners", "accounts"):
                    self.assertEqual(r.data[stem], [])
                if mode == "--sample":
                    c = r.data["summary"]["counts"]
                    self.assertEqual((c["invoices_loaded"], c["open_decisions"], c["partners_loaded"]), (0, 0, 0))
                    self.assertEqual(r.data["summary"]["balance_check"],
                                     {"balanced": True, "debits_eur": "0.00", "credits_eur": "0.00"})

    def test_empty_inner_lists_stay_empty(self):
        data = syn.build()
        d = syn.decisions_of(data, "missing_country")[0]
        d["options"], d["references"], d["suggested_option"] = [], [], None
        data["summary"]["customer"]["users"] = []
        payable = next(i for i in data["invoices"] if i["direction"] == "payable" and not i["decision_ids"])
        payable["history"] = []
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode)
                self.assert_safe(r, syn.planted_runs(data))
                d_out = next(x for x in r.data["decisions"] if x["id"] == d["id"])
                self.assertEqual((d_out["options"], d_out["references"], d_out["suggested_option"]), ([], [], None))
                self.assertEqual(r.data["summary"]["customer"]["users"], [])
                p_out = [i for i in r.data["invoices"] if i["id"] == payable["id"]]
                self.assertTrue(all(i["history"] == [] for i in p_out))

    def test_missing_optional_fields_stay_missing(self):
        data = syn.build()
        cls = syn.decisions_of(data, "uncertain_classification")[0]
        del cls["why_suggested"], cls["confidence"]
        usd = next(i for i in data["invoices"] if "fx" in i)
        del usd["fx"]
        rule_inv = next(i for i in data["invoices"] if "rule" in i["classification"])
        del rule_inv["classification"]["rule"]
        model_inv = next(i for i in data["invoices"] if "model_input" in i["classification"])
        del model_inv["classification"]["model_input"]
        r = self.run_ok(data, "--full")
        out = {x["id"]: x for stem in ("invoices", "decisions") for x in r.data[stem]}
        self.assertNotIn("why_suggested", out[cls["id"]])
        self.assertNotIn("confidence", out[cls["id"]])
        self.assertNotIn("fx", out[usd["id"]])
        self.assertNotIn("rule", out[rule_inv["id"]]["classification"])
        self.assertNotIn("model_input", out[model_inv["id"]]["classification"])
        self.assertTrue(all("decision_ids" not in t for t in r.data["bank_transactions"]
                            if t["match"] and t["match"]["kind"] == "full"))

    def test_nulls_and_empty_strings_stay_as_they_are(self):
        data = syn.build()
        p2 = syn.partner(data, "K00005")
        p2["email"], p2["iban"], p2["city"] = "", "", ""
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode)
                par = {p["id"]: p for p in r.data["partners"]}
                self.assertIsNone(par["K00010"]["city"])
                self.assertIsNone(par["K00010"]["country"])
                if "K00005" in par:
                    self.assertEqual((par["K00005"]["email"], par["K00005"]["iban"], par["K00005"]["city"]), ("", "", ""))
                usd_tx = [t for t in r.data["bank_transactions"] if t["currency"] == "USD"]
                self.assertTrue(usd_tx)
                self.assertTrue(all(t["counterparty_iban"] == "" for t in usd_tx))
                self.assertTrue(any(t["match"] is None for t in r.data["bank_transactions"]))
                partner_level = [d for d in r.data["decisions"] if d["type"] in ("malformed_vat_id", "missing_country")]
                self.assertEqual(len(partner_level), 3)
                self.assertTrue(all(d["amount_affected"] is None and d["suggested_option"] is None for d in partner_level))

    def test_vat_ids_keep_their_shape(self):
        data = syn.build()
        r = self.run_ok(data, "--full")
        pin = {p["id"]: p["vat_id"] for p in data["partners"]}
        for p in r.data["partners"]:
            with self.subTest(partner=p["id"]):
                self.assertEqual(shape(p["vat_id"]), shape(pin[p["id"]]))
                if re.match(r"[A-Z]{2}", pin[p["id"]]):
                    self.assertEqual(p["vat_id"][:2], pin[p["id"]][:2])
                self.assertNotEqual(p["vat_id"], pin[p["id"]])
        out = {p["id"]: p["vat_id"] for p in r.data["partners"]}
        self.assertEqual(shape(out["K00009"]), "AA99999")       # DE + 5 digits stays too short
        self.assertEqual(shape(out["L00002"]), "a/a")           # "n/a" stays a non-number
        self.assertRegex(out["K00011"], r"^ATU\d{8}$")
        self.assertRegex(out["K00003"], r"^DE\d{9}$")

    def test_partner_without_invoices_and_decision_without_amount(self):
        data = syn.build()
        for mode in MODES:
            with self.subTest(mode=mode):
                r = self.run_ok(data, mode)
                par = {p["id"]: p for p in r.data["partners"]}
                self.assertIn("K00030", par)
                self.assertNotEqual(par["K00030"]["name"], syn.partner(data, "K00030")["name"])
                self.assertFalse(any(i["partner_id"] == "K00030" for i in r.data["invoices"]))
                no_amount = [d for d in r.data["decisions"] if d["amount_affected"] is None]
                self.assertEqual(len(no_amount), 4)


if __name__ == "__main__":
    unittest.main()
