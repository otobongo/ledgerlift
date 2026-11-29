#!/usr/bin/env python3
"""Shared helpers for the aggregate-only findings scripts in scripts/findings/.

Otobong runs these against the engine output; agents never do:
    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/run_all.py > profile/findings.txt

Safety model
- The data folder comes only from the DATA_DIR environment variable. It must be a
  folder and must sit outside this repository (exit code 2 otherwise).
- Modules print aggregates only: counts, sums per currency, min/max, bands,
  distinct values of low-variety code fields and yes/no set comparisons.
- Code values (types, statuses, option ids ...) go through code(): anything that
  is not a short plain code is printed as its shape only.
- Allowed system texts (load errors, can_see, model_input, fx.rule ...) go through
  system_text(): record ids are masked, e-mail- or IBAN-like text is refused, and
  the text is capped at 200 characters.
- Every output line passes check_line() before anything is printed. If one line
  looks like it carries an e-mail, an IBAN or a record id, nothing is printed and
  the run exits with code 1.

Python 3 standard library only. Works with `python3 -I`.
"""
import datetime as _dt
import json
import os
import re
import sys
from collections import Counter
from decimal import Decimal, InvalidOperation
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
FILES = ("summary", "invoices", "bank_transactions", "decisions", "partners", "accounts")

EMAIL_LIKE = re.compile(r"[^\s@]+@[^\s@]+")
# Loose IBAN candidate: two letters, two digits, then 10-30 letters/digits with optional single
# space or dash separators, any letter case. looks_like_iban() then requires 10+ digits.
IBAN_LIKE = re.compile(r"(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ \t-]?[A-Za-z0-9]){10,30}")
# Invoice ids (RE-2024-00001, ER-L00012-00001), partner ids (K00001), decision
# ids (D0001) and transaction ids (T000001) all have one of these shapes. The
# lookarounds treat "_" as a separator too (export_K10001.csv).
RECORD_ID_LIKE = re.compile(r"(?<![A-Za-z0-9])(?:[A-Z]{1,4}-[A-Z]?\d{3,6}-\d{3,6}|[A-Z]{1,2}\d{4,7})(?![A-Za-z0-9])")
LONG_DIGITS = re.compile(r"\d{5,}")
# Values printed in clear from code fields: lowercase codes (decision types, statuses,
# load-04), 2-3 capital letters (country, currency), up to 4 digits (accounts) or a
# chart-of-accounts code (3-4 capital letters and 2 digits, e.g. SKR04).
CLEAR_CODE = re.compile(r"^(?:[a-z][a-z0-9_-]{0,39}|[A-Z]{2,3}|\d{1,4}|[A-Z]{3,4}\d{2})$")
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Keys whose value is legitimately an object or a list; any other key holding one is odd.
OBJECT_KEYS = {"amount", "amount_affected", "match", "source", "original", "booked", "gross", "net", "vat",
               "classification", "payment", "open", "paid", "fx", "gross_in_export", "customer", "counts",
               "balance_check", "open_items_eur_only", "totals_by_currency_original", "open_decisions_by_type"}
LIST_KEYS = {"options", "references", "history", "postings", "users", "loads",
             "flags", "decision_ids", "invoices"}
SCALAR_LIST_KEYS = {"flags", "decision_ids", "invoices"}
MAX_TEXT = 200


class ConfigError(Exception):
    """DATA_DIR is missing, not a folder, inside the repo, or a file cannot be parsed."""


class UnsafeOutput(Exception):
    """A value about to be printed looks personal or record-identifying."""


# --------------------------------------------------------------------------- data folder

def data_dir(env):
    """The raw data folder, from DATA_DIR only. It must exist and sit outside this repository."""
    raw = (env.get("DATA_DIR") or "").strip()
    if not raw:
        raise ConfigError("DATA_DIR is not set. Point it at the raw data folder outside this repository.")
    path = Path(raw).expanduser().resolve()
    if _inside_repo(path):
        raise ConfigError("DATA_DIR points inside this repository. The raw data must live outside it.")
    if not path.is_dir():
        raise ConfigError("DATA_DIR is not a folder.")
    return path


def _inside_repo(path):
    """True if path is the repo or below it, also when spelled in another letter case."""
    if path == REPO_ROOT or REPO_ROOT in path.parents:
        return True
    repo_key = os.path.normcase(str(REPO_ROOT)).casefold()
    for p in (path, *path.parents):
        if os.path.normcase(str(p)).casefold() == repo_key:
            try:
                if not p.exists() or os.path.samefile(p, REPO_ROOT):
                    return True
            except OSError:
                return True
        try:
            if p.exists() and os.path.samefile(p, REPO_ROOT):
                return True
        except OSError:
            pass
    return False


def load_all(root):
    """Parse the six known files in root. Missing files are left out of the dict."""
    data = {}
    for stem in FILES:
        p = Path(root) / f"{stem}.json"
        if not p.is_file():
            continue
        try:
            with open(p, encoding="utf-8") as fh:
                data[stem] = json.load(fh)
        except (OSError, ValueError):
            raise ConfigError(f"could not read or parse {stem}.json") from None
    return data


# --------------------------------------------------------------------------- guards

def mask(s, limit=32):
    """Shape of a string: a letter run becomes A or a, each digit 9 (same as profile_safe)."""
    out, prev = [], None
    for ch in str(s):
        if ch.isalpha():
            ch2 = "A" if ch.isupper() else "a"
        elif ch.isdigit():
            ch2 = "9"
        elif ch.isspace():
            ch2 = " "
        else:
            ch2 = ch
        if ch2 in "Aa " and ch2 == prev:
            continue
        out.append(ch2)
        prev = ch2
    m = "".join(out)
    return m if len(m) <= limit else m[:limit] + "..."


def looks_like_iban(text):
    for m in IBAN_LIKE.finditer(str(text)):
        if sum(ch.isdigit() for ch in m.group(0)) >= 10:
            return True
    return False


def guard(text):
    """Refuse e-mail- or IBAN-like text; cap the length at 200 characters."""
    s = str(text)
    if EMAIL_LIKE.search(s) or looks_like_iban(s):
        raise UnsafeOutput("refusing to print a value that looks like an e-mail address or IBAN")
    if len(s) > MAX_TEXT:
        s = s[:MAX_TEXT] + "...(cut)"
    return s


def system_text(value):
    """An allowed system text (load error, can_see, fx.rule ...): ids masked, then guarded."""
    if value is None:
        return "null"
    s = " ".join(str(value).split())
    s = RECORD_ID_LIKE.sub("<id>", s)
    return guard(s)


def code(value):
    """A low-variety code (type, status, option id ...). Anything else prints as its shape."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        # Counts and account numbers are short; 7+ digits could be a bank account or phone number.
        return str(value) if abs(value) < 1_000_000 else "shape:" + mask(str(value))
    if isinstance(value, (list, dict, tuple, set)):
        return "shape:" + type(value).__name__
    s = str(value)
    if s == "":
        return "(empty)"
    if CLEAR_CODE.match(s):
        return s
    return "shape:" + mask(s)


def date_text(value):
    """An ISO date (YYYY-MM-DD) in clear; anything else as its shape."""
    if isinstance(value, str) and ISO_DATE.match(value):
        return value
    return code(value)


def check_line(line):
    """Final check on every output line."""
    if EMAIL_LIKE.search(line) or looks_like_iban(line):
        raise UnsafeOutput("an output line looks like it carries an e-mail address or IBAN")
    if RECORD_ID_LIKE.search(line):
        raise UnsafeOutput("an output line looks like it carries a record id")
    return line


# --------------------------------------------------------------------------- access helpers

def get(obj, *path, default=None):
    """Walk dict keys / list indexes; return default on any miss."""
    for k in path:
        if isinstance(obj, dict) and k in obj:
            obj = obj[k]
        elif isinstance(obj, list) and isinstance(k, int) and -len(obj) <= k < len(obj):
            obj = obj[k]
        else:
            return default
    return obj


def as_list(value):
    return value if isinstance(value, list) else []


def records(data, stem, r=None):
    """The list of dict records in a file; counts anything odd under `unexpected`."""
    v = data.get(stem) if isinstance(data, dict) else None
    first = r is not None and r.first_look(stem)
    if v is None:
        if first:
            r.odd(f"{stem}.json missing")
        return []
    if not isinstance(v, list):
        if first:
            r.odd(f"{stem}.json is not a list")
        return []
    out = [x for x in v if isinstance(x, dict)]
    if first and len(out) != len(v):
        r.odd(f"{stem}.json items that are not objects", len(v) - len(out))
    return out


def summary_obj(data, r=None):
    v = data.get("summary") if isinstance(data, dict) else None
    if not isinstance(v, dict):
        if r is not None and r.first_look("summary"):
            r.odd("summary.json missing or not an object")
        return {}
    return v


def str_ids(recs, key="id"):
    return {x.get(key) for x in recs if isinstance(x.get(key), str)}


def by_id(recs, key="id"):
    out = {}
    for x in recs:
        k = x.get(key)
        if isinstance(k, str):
            out[k] = x
    return out


def to_date(value):
    if not isinstance(value, str) or len(value) < 10:
        return None
    try:
        return _dt.date.fromisoformat(value[:10])
    except ValueError:
        return None


# --------------------------------------------------------------------------- money

def dec(value):
    """Decimal from a decimal string (or int). None if missing or not a number."""
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, float):
        value = repr(value)
    try:
        d = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None
    if not d.is_finite() or d.adjusted() > 15 or d.adjusted() < -15:
        return None  # not a plausible money amount (and would blow up formatting)
    return d


def money(obj):
    """(Decimal, currency) from {"amount": "...", "currency": "EUR"}, or None."""
    if not isinstance(obj, dict):
        return None
    amount = dec(obj.get("amount"))
    cur = obj.get("currency")
    if amount is None or not isinstance(cur, str) or not cur:
        return None
    return amount, cur


class Sums:
    """Sums and counts per currency. Currencies are never mixed."""

    def __init__(self):
        self.total = {}
        self.n = Counter()

    def add(self, amount, currency):
        self.total[currency] = self.total.get(currency, Decimal("0")) + amount
        self.n[currency] += 1

    def add_money(self, obj):
        m = money(obj)
        if m is None:
            return False
        self.add(*m)
        return True

    def get(self, currency):
        return self.total.get(currency, Decimal("0"))

    def __str__(self):
        if not self.total:
            return "none"
        return "; ".join(f"{code(c)} {fmt(self.total[c])} ({self.n[c]})" for c in sorted(self.total))


def fmt(d):
    """Decimal with thousands separators and two decimals."""
    if d is None:
        return "n/a"
    return f"{Decimal(d):,.2f}"


def fmt_int(n):
    return f"{n:,}"


def pct(part, whole):
    if not whole:
        return "n/a"
    return f"{(Decimal(part) * 100 / Decimal(whole)):.1f}%"


def yes_no(flag):
    return "yes" if flag else "no"


# --------------------------------------------------------------------------- bands and counters

CONF_BANDS = ("<0.5", "0.5-0.8", "0.8-0.9", "0.9-1.0 excl.", "=1.0")
CONF_RULE = "bands <0.5, 0.5-<0.8, 0.8-<0.9, 0.9-<1.0, =1.0"


def conf_band(x):
    """Band of a confidence in [0, 1]. None for non-numbers, NaN, infinities and values outside [0, 1]."""
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return None
    if x != x or x < 0 or x > 1:  # NaN fails every comparison; inf is > 1 or < 0
        return None
    if x < 0.5:
        return "<0.5"
    if x < 0.8:
        return "0.5-0.8"
    if x < 0.9:
        return "0.8-0.9"
    if x < 1.0:
        return "0.9-1.0 excl."
    return "=1.0"


def fmt_counter(counter, order=None, codes=True):
    """'a 3, b 2'. Keys go through code() unless codes=False (caller already made them safe)."""
    if not counter:
        return "none"
    keys = list(order) if order else sorted(counter, key=lambda k: (str(type(k)), str(k)))
    parts = []
    for k in keys:
        if k in counter:
            parts.append(f"{code(k) if codes else k} {counter[k]}")
    return ", ".join(parts) if parts else "none"


def set_compare(a, b, name_a, name_b):
    """Yes/no set comparison with sizes, never the members."""
    a, b = set(a), set(b)
    return (f"{name_a} {len(a)}, {name_b} {len(b)}, both {len(a & b)}, "
            f"only {name_a} {len(a - b)}, only {name_b} {len(b - a)}, same set {yes_no(a == b)}")


def minmax(values):
    vals = [v for v in values if v is not None]
    if not vals:
        return "none"
    return f"min {min(vals)}, max {max(vals)}"


# --------------------------------------------------------------------------- cross-file links

def decision_links(data):
    """For each decision id: the invoices, transactions, partners and (file,row) it touches.

    Both directions count: a decision's own references, and decision_ids listed on
    invoices and bank transactions.
    """
    decisions = records(data, "decisions")
    invoices = records(data, "invoices")
    bank = records(data, "bank_transactions")
    links = {}
    for d in decisions:
        did = d.get("id")
        if not isinstance(did, str):
            continue
        entry = links.setdefault(did, {"invoices": set(), "transactions": set(), "partners": set(), "rows": set()})
        for ref in as_list(d.get("references")):
            if not isinstance(ref, dict):
                continue
            if isinstance(ref.get("invoice"), str):
                entry["invoices"].add(ref["invoice"])
            if isinstance(ref.get("transaction"), str):
                entry["transactions"].add(ref["transaction"])
            if isinstance(ref.get("partner"), str):
                entry["partners"].add(ref["partner"])
            if isinstance(ref.get("file"), str) and isinstance(ref.get("row"), int):
                entry["rows"].add((ref["file"], ref["row"]))
    for inv in invoices:
        for did in as_list(inv.get("decision_ids")):
            if did in links and isinstance(inv.get("id"), str):
                links[did]["invoices"].add(inv["id"])
    for tx in bank:
        for did in as_list(tx.get("decision_ids")):
            if did in links and isinstance(tx.get("id"), str):
                links[did]["transactions"].add(tx["id"])
    return links


def row_index(invoices):
    """(file,row) -> invoice id, from source and from every history entry."""
    idx = {}
    for inv in invoices:
        iid = inv.get("id")
        src = inv.get("source")
        if isinstance(src, dict) and isinstance(src.get("file"), str) and isinstance(src.get("row"), int):
            idx[(src["file"], src["row"])] = iid
        for h in as_list(inv.get("history")):
            if isinstance(h, dict) and isinstance(h.get("file"), str) and isinstance(h.get("row"), int):
                idx.setdefault((h["file"], h["row"]), iid)
    return idx


# --------------------------------------------------------------------------- report and runner

class Report:
    """Collects lines of the form `[<section>.<question-id>] <label>: <value>`."""

    def __init__(self, section):
        self.section = section
        self.lines = []
        self.unexpected = Counter()
        self._seen = set()

    def first_look(self, stem):
        """True the first time a section looks at a file, so file-level oddities count once."""
        if stem in self._seen:
            return False
        self._seen.add(stem)
        return True

    def add(self, qid, label, value):
        self.lines.append(f"[{self.section}.{qid}] {label}: {value}")

    def missing(self, qid, label, what):
        self.add(qid, label, f"not in data: {what}")

    def odd(self, what, n=1):
        self.unexpected[what] += n

    def run(self, qid, label, fn, data):
        try:
            fn(self, data)
        except UnsafeOutput:
            raise
        except Exception as e:  # one broken question must not stop the others
            self.add(qid, label, f"error: {type(e).__name__} (question skipped)")

    def finish(self):
        if self.unexpected:
            for what, n in sorted(self.unexpected.items()):
                self.lines.append(f"[{self.section}.unexpected] {what}: {n}")
        else:
            self.lines.append(f"[{self.section}.unexpected] none: 0")
        return [check_line(line) for line in self.lines]


def _clean(node, key, stem, r):
    """Copy of node where an object or list in a code position becomes a plain marker string."""
    if isinstance(node, dict):
        if key is not None and key not in OBJECT_KEYS:
            r.odd(f"{stem}: object where a code is expected")
            return "unexpected_object"
        return {k: _clean(v, k, stem, r) for k, v in node.items()}
    if isinstance(node, list):
        if key is not None and key not in LIST_KEYS:
            r.odd(f"{stem}: list where a code is expected")
            return "unexpected_list"
        if key in SCALAR_LIST_KEYS:
            out = []
            for v in node:
                if isinstance(v, (dict, list)):
                    r.odd(f"{stem}: object or list inside {key}")
                    out.append("unexpected_" + ("object" if isinstance(v, dict) else "list"))
                else:
                    out.append(v)
            return out
        return [_clean(v, None, stem, r) for v in node]
    return node


def sanitize(data, r):
    """Copy of the loaded data that never makes Counter()/set() raise on unhashable codes."""
    if not isinstance(data, dict):
        return {}
    out = {}
    for stem, v in data.items():
        if isinstance(v, list):
            out[stem] = [_clean(x, None, stem, r) if isinstance(x, dict) else x for x in v]
        elif isinstance(v, dict):
            out[stem] = {k: _clean(x, k, stem, r) for k, x in v.items()}
        else:
            out[stem] = v
    return out


def build_report(section, questions, data):
    """questions: list of (qid, label, fn(r, data))."""
    r = Report(section)
    data = sanitize(data, r)
    for qid, label, fn in questions:
        r.run(qid, label, fn, data)
    return r.finish()


def main(sections, env=None, out=None, err=None):
    """sections: list of (title, report_fn). Prints everything or nothing."""
    out = out or sys.stdout
    err = err or sys.stderr
    try:
        root = data_dir(os.environ if env is None else env)
        data = load_all(root)
        if not data:
            raise ConfigError("none of the six expected .json files was found in DATA_DIR")
        blocks = []
        for title, fn in sections:
            lines = fn(data)
            blocks.append("\n".join([f"== {title} =="] + [check_line(x) for x in lines]))
    except ConfigError as e:
        err.write(f"findings: {e}\n")
        return 2
    except UnsafeOutput as e:
        err.write(f"findings: {e}. Nothing was printed.\n")
        return 1
    out.write("\n\n".join(blocks) + "\n")
    return 0
