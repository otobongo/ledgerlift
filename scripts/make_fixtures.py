#!/usr/bin/env python3
"""Make scrubbed test fixtures from the engine output.

Otobong runs this; agents never do (they never see the raw data):

    DATA_DIR=../agent-f-data/engine-output python3 -I -B scripts/make_fixtures.py
    DATA_DIR=../agent-f-data/engine-output python3 -I -B scripts/make_fixtures.py --full --out <folder in the repo>

Options: --sample (default) or --full, --seed N (sample only), --out FOLDER (default fixtures/,
must be inside this repository), --customer-name NAME (replaces summary.customer.name).

What it does
- Reads the six engine files from DATA_DIR (a folder outside this repository; exit 2 otherwise).
- Replaces every personal or free-text value with an obvious fake, the same fake for the same
  original everywhere in the run, so joins and cross-file mentions still line up. Ids, accounts,
  amounts, dates, currencies, confidences, flags, decided_by and sources are kept.
- --sample writes a small, linked, deterministic subset that still shows every situation the UI
  has to handle, and recomputes the summary figures for that subset. --full writes every record.
- Before writing anything it checks the output: no original personal value (4+ characters) may
  appear anywhere, no e-mail outside example.com / example.org, no IBAN-shaped text the faker did
  not make, and every reference must resolve. If a check fails it writes nothing and exits 1.
- Prints counts only, never a value.

Python 3 standard library only. Works with `python3 -I -B`. No network, no git.
"""
import argparse
import copy
import json
import os
import random
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
FILES = ("summary", "invoices", "bank_transactions", "decisions", "partners", "accounts")
RECORD_FILES = ("invoices", "bank_transactions", "decisions", "partners", "accounts")
SAMPLED_FILES = ("invoices", "bank_transactions", "decisions", "partners")
DEFAULT_OUT = "fixtures"
DEFAULT_SEED = 1130
MAX_PER_TYPE = 5
MIN_RULE_PARTNERS = 3  # a rule text used by fewer partners may be partner-specific: replaced whole
REVIEW_LINE = 0.80
MIN_CHECK_LEN = 4
RESERVED_DOMAINS = ("example.com", "example.org")
FAKE_BANK_CODE = "00000000"  # not a real German bank code; makes every fake IBAN obviously fake
PARTNER_LEVEL_TYPES = frozenset({"malformed_vat_id", "missing_country", "possible_duplicate_partner"})

TEMPLATE_MIN = 3  # a word in 3+ distinct free texts linked to 3+ partners is template text
OPTION_TEMPLATE_MIN = 2  # an option text identical in 2+ questions of a type about 2+ partners is template text
REDACTED = "redacted"  # what a personal word left in free text is replaced with

EMAIL_LIKE = re.compile(r"[^\s@]+@[^\s@]+")
IBAN_LIKE = re.compile(r"(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ \t-]?[A-Za-z0-9]){10,30}")
# Record ids inside free text (bank references): invoice ids such as RE-2024-00001 or
# ER-L00012-00001 (also when glued to other text), partner and transaction ids such as K00001.
ID_SPAN = re.compile(r"[A-Z]{1,4}-[A-Z]?\d{3,6}-\d{3,6}|(?<![A-Za-z0-9])[A-Z]{1,2}\d{4,7}(?![A-Za-z0-9])")
ID_FULL = re.compile(r"(?:[A-Z]{1,4}-[A-Z]?\d{3,6}-\d{3,6}|[A-Z]{1,2}\d{4,7})")
NUMERIC = re.compile(r"[\d\s.,:%+\-/€$]+")
WORD = re.compile(r"\w+")
TOKEN = re.compile(r"[^\W_]+")  # a word: a run of letters and digits (any script)
INVOICE_ID = re.compile(r"[A-Z]{1,4}-[A-Z]?\d{3,6}-\d{3,6}")
# A quoted segment: an opening quote not glued to a word before it, a closing quote not glued
# to a word after it ("invoice's" is not a quote).
QUOTED = re.compile(r"(?<!\w)(['\"„“‘«])(?=\S)(.+?)(?<=\S)(['\"“”‘’»])(?!\w)")
LEGAL_FORM = re.compile(
    r"(?:[\s,]+(?:GmbH\s*&\s*Co\.?\s*KG(?:aA)?|gGmbH|GmbH|GesmbH|mbH|AG|KGaA|KG|OHG|GbR|"
    r"UG(?:\s*\(haftungsbeschränkt\))?|e\.\s?K\.|e\.\s?Kfm\.|e\.\s?V\.|SE|S\.?A\.?R\.?L\.?|S\.?A\.?S\.?|"
    r"S\.A\.|SA|B\.?V\.?|N\.?V\.?|Sp\.\s?z\s?o\.\s?o\.|ApS|A/S|AB|Ltd\.?|Limited|Inc\.?|LLC|Corp\.?|"
    r"S\.r\.l\.|Srl|S\.p\.A\.|SpA|Co\.?))+\s*$")
_TRANSLIT = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss", "æ": "ae", "ø": "oe", "å": "aa"})
# Words the scrubber itself writes, and legal-form words. Part of the safe vocabulary.
NEUTRAL_WORDS = ("Payment", "and", "ref", "Transfer", "Item", "item", "Term", "Customer", "Supplier",
                 "Partner", "Contact", "City", "Counterparty", "Bank", "sample", "Partner-specific rule",
                 "User", "example", "com", "org", REDACTED)
LEGAL_WORDS = ("GmbH", "gGmbH", "GesmbH", "mbH", "KGaA", "SARL", "Limited", "haftungsbeschränkt", "Corp",
               "Kfm", "OHG", "GbR", "Ltd", "Inc", "LLC", "SpA", "Srl", "ApS")
# Fields replaced by fakes or scrubbed as free text: never a source of safe words.
SCRUBBED_PATHS = frozenset({
    "partners[].name", "partners[].contact_person", "partners[].email", "partners[].iban",
    "partners[].vat_id", "partners[].city", "invoices[].partner_name", "invoices[].description",
    "invoices[].classification.rule", "bank_transactions[].counterparty_name",
    "bank_transactions[].counterparty_iban", "bank_transactions[].reference", "decisions[].title",
    "decisions[].question", "decisions[].why_suggested", "decisions[].options[].label",
    "decisions[].options[].effect", "summary.customer.users[].name", "summary.customer.name",
})
# Kept texts: kept as they are, but any personal word inside is scrubbed like free text.
KEPT_TEXT_PATHS = frozenset({
    "invoices[].classification.model_input", "invoices[].fx.rule", "summary.loads[].error",
    "summary.open_items_eur_only.note", "summary.customer.users[].can_see",
})


def norm_token(tok):
    """One canonical form per word: case folded, accents and umlauts reduced to the base letter,
    ae/oe/ue/ss reduced the same way (so ü, ue and a dropped umlaut all meet), and a trailing
    genitive or plural s dropped."""
    t = unicodedata.normalize("NFKD", tok.casefold())
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = t.replace("ae", "a").replace("oe", "o").replace("ue", "u").replace("ss", "s")
    if len(t) > 3 and t.endswith("s"):
        t = t[:-1]
    return t


def norm_tokens(text):
    return [norm_token(t) for t in TOKEN.findall(text)] if isinstance(text, str) else []


class ConfigError(Exception):
    """DATA_DIR or --out is not usable, or a file is missing or cannot be parsed (exit 2)."""


# --------------------------------------------------------------------------- folders and loading

def data_dir(env):
    """The raw data folder, from DATA_DIR only. It must exist and sit outside this repository.

    Same rules as scripts/findings/common.py data_dir.
    """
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
    repo = REPO_ROOT
    if path == repo or repo in path.parents:
        return True
    repo_key = os.path.normcase(str(repo)).casefold()
    for p in (path, *path.parents):
        if os.path.normcase(str(p)).casefold() == repo_key:
            try:
                if not p.exists() or os.path.samefile(p, repo):
                    return True
            except OSError:
                return True
        try:
            if p.exists() and os.path.samefile(p, repo):
                return True
        except OSError:
            pass
    return False


def _is_repo_root(path):
    if path == REPO_ROOT:
        return True
    if os.path.normcase(str(path)).casefold() == os.path.normcase(str(REPO_ROOT)).casefold():
        return True
    try:
        return path.exists() and os.path.samefile(path, REPO_ROOT)
    except OSError:
        return False


def out_dir(raw=None, cwd=None):
    """The output folder: --out, default fixtures/. Must be inside this repository, below its root."""
    if raw is None:
        path = REPO_ROOT / DEFAULT_OUT
    else:
        raw = str(raw).strip()
        if not raw:
            raise ConfigError("--out is empty.")
        path = Path(raw).expanduser()
        if not path.is_absolute():
            path = Path(cwd or os.getcwd()) / path
    path = path.resolve()
    if not _inside_repo(path) or _is_repo_root(path):
        raise ConfigError("--out must be a folder inside this repository, below its root.")
    if any(part.casefold() == ".git" for part in path.parts):
        raise ConfigError("--out must not be inside .git.")
    if path.exists() and not path.is_dir():
        raise ConfigError("--out exists and is not a folder.")
    return path


def load_all(root):
    """Parse the six files in root. All six must be there."""
    data = {}
    for stem in FILES:
        p = Path(root) / f"{stem}.json"
        if not p.is_file():
            raise ConfigError(f"{stem}.json is missing in DATA_DIR.")
        try:
            with open(p, encoding="utf-8") as fh:
                data[stem] = json.load(fh)
        except (OSError, ValueError):
            raise ConfigError(f"could not read or parse {stem}.json") from None
    if not isinstance(data["summary"], dict):
        raise ConfigError("summary.json is not an object.")
    for stem in RECORD_FILES:
        if not isinstance(data[stem], list):
            raise ConfigError(f"{stem}.json is not a list.")
    return data


# --------------------------------------------------------------------------- small helpers

def recs(data, stem):
    v = data.get(stem) if isinstance(data, dict) else None
    return [r for r in v if isinstance(r, dict)] if isinstance(v, list) else []


def sid(x):
    return x if isinstance(x, str) else None


def as_list(v):
    return v if isinstance(v, list) else []


def dget(obj, *path, default=None):
    for k in path:
        if isinstance(obj, dict) and k in obj:
            obj = obj[k]
        else:
            return default
    return obj


def by_id(records, key="id"):
    out = {}
    for r in records:
        k = r.get(key)
        if isinstance(k, str) and k not in out:
            out[k] = r
    return out


def dec(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, float):
        v = repr(v)
    try:
        d = Decimal(str(v).strip())
    except (InvalidOperation, ValueError):
        return None
    return d if d.is_finite() else None


def fmt2(d):
    return f"{d:.2f}"


def norm_name(s):
    """Loose company-name key: case, umlauts, accents, spaces and punctuation ignored."""
    s = unicodedata.normalize("NFKD", s.casefold().translate(_TRANSLIT))
    return "".join(c for c in s if c.isalnum() and not unicodedata.combining(c))


def name_core(name):
    """Company name without its trailing legal form ("Becker Werkzeuge GmbH" -> "Becker Werkzeuge")."""
    if not isinstance(name, str):
        return None
    full = name.strip()
    core = LEGAL_FORM.sub("", full).strip(" ,")
    return core if core and core != full and len(core) >= MIN_CHECK_LEN else None


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.casefold()).strip("-") or "partner"


def fake_iban(n):
    """A German IBAN with valid check digits, bank code 00000000 (not a real bank) and account n."""
    bban = f"{FAKE_BANK_CODE}{n:010d}"
    check = 98 - int(bban + "131400") % 97  # D=13, E=14, then 00
    return f"DE{check:02d}{bban}"


def fake_vat(original, n):
    """Same shape as the original: leading country letters kept, digits replaced by a counter,
    other letters by X/x, punctuation kept. A malformed original stays malformed the same way."""
    m = re.match(r"^[A-Z]{2,3}(?=\d)", original) or re.match(r"^[A-Z]{2}", original)
    prefix = m.group(0) if m else ""
    rest = original[len(prefix):]
    k = sum(c.isdigit() for c in rest)
    digits = str(n).zfill(k)[-k:] if k else ""
    out, i = [], 0
    for c in rest:
        if c.isdigit():
            out.append(digits[i])
            i += 1
        elif c.isalpha():
            out.append("X" if c.isupper() else "x")
        else:
            out.append(c)
    return prefix + "".join(out)


def generic_path(path):
    return re.sub(r"\[\d+\]", "[]", path)


def walk_strings(node, path=""):
    """(path, value) for every string value (keys are fixed schema names and not returned)."""
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk_strings(v, f"{path}.{k}" if path else str(k))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk_strings(v, f"{path}[{i}]")
    elif isinstance(node, str):
        yield path, node


# --------------------------------------------------------------------------- substitution

class Substituter:
    """Replaces known originals inside free text with their fakes (whole words, any letter case)."""

    def __init__(self):
        self.map = {}
        self.by_first = defaultdict(list)
        self.always = []
        self._cache = {}

    def add(self, original, fake, min_len=3):
        if not isinstance(original, str) or not isinstance(fake, str):
            return
        o = original.strip()
        key = o.casefold()
        if len(o) < min_len or key in self.map or key == fake.casefold():
            return
        self.map[key] = fake
        toks = WORD.findall(key)
        (self.by_first[toks[0]] if toks else self.always).append(o)
        self._cache.clear()

    def apply(self, text):
        if not isinstance(text, str) or not text:
            return text
        cands = set(self.always)
        for t in set(WORD.findall(text.casefold())):
            cands.update(self.by_first.get(t, ()))
        if not cands:
            return text
        key = frozenset(cands)
        rx = self._cache.get(key)
        if rx is None:
            alts = "|".join(re.escape(c) for c in sorted(cands, key=lambda s: (-len(s), s)))
            rx = re.compile(r"(?<!\w)(?:" + alts + r")(?!\w)", re.IGNORECASE)
            self._cache[key] = rx
        # A match whose case-fold misses the map (Unicode corner cases) is still removed.
        return rx.sub(lambda m: self.map.get(m.group(0).casefold(), "[removed]"), text)


# --------------------------------------------------------------------------- the context (all fakes)

class Context:
    """Every original -> fake mapping of one run, the substituter and the forbidden originals."""

    def __init__(self):
        self.partner_fake = {}      # partner id -> fake name
        self.partner_type = {}      # partner id -> type
        self.name = {}              # casefold partner / invoice partner name -> fake
        self.contact = {}
        self.email = {}
        self.email_used = set()
        self.city = {}
        self.iban = {}              # normalised IBAN -> fake
        self.vat = {}               # exact VAT id -> fake
        self.desc = {}              # casefold description -> fake
        self.counterparty = {}      # casefold counterparty name -> fake
        self.user = {}              # casefold user name -> fake
        self.reference = {}         # casefold original reference -> scrubbed reference
        self.terms = {}             # casefold quoted term -> neutral label
        self.rules = {}             # original rule text -> scrubbed rule text
        self.rule_partners = defaultdict(set)  # original rule text -> partner ids using it
        self.counters = Counter()
        self.subst = Substituter()
        self.forbidden = {}         # casefold original -> category
        self.fakes = set()          # every fake string written
        self.fake_ibans = set()
        self.structural_terms = set()   # casefold kept terms allowed inside quotes (account names ...)
        self.forbidden_tokens = {}      # normalised personal word -> category (safe words removed)
        self.safe_count = 0             # size of the safe vocabulary
        self.tokens_scrubbed = 0        # personal words replaced inside free and kept texts
        self.digit_runs = {}            # digits of original IBANs / VAT IDs (7+) -> category
        self.alnum_runs = {}            # letters+digits of original IBANs / VAT IDs (5+ digits) -> category
        self.known_ids = set()          # record ids of every file
        self.vat_ci = {}                # casefold original VAT ID -> fake (any length)
        self._variant_sources = []      # (original name, fake): legal-form-free variants added last
        self.odd_invoice_ids = []       # invoice ids that ID_SPAN would not find in a reference
        self.customer_name = None

    # -- bookkeeping
    def forbid(self, value, category):
        if isinstance(value, str):
            v = value.strip().casefold()
            if len(v) >= MIN_CHECK_LEN:
                self.forbidden.setdefault(v, category)

    def _new(self, label, width=3):
        self.counters[label] += 1
        fake = f"{label} {self.counters[label]:0{width}d}"
        self.fakes.add(fake)
        return fake

    # -- get-or-create fakes (deterministic: build_context walks the data in id order first)
    def fake_name(self, original, pid=None):
        key = original.strip().casefold() if isinstance(original, str) else None
        if key and key in self.name:
            return self.name[key]
        fake = self.partner_fake.get(pid) if pid else None
        if fake is None:
            fake = self._new("Partner")
        if key:
            self.name[key] = fake
            self.subst.add(original, fake)
            self._variant_sources.append((original, fake))
        return fake

    def _add_name_variants(self, original, fake):
        """Free-text substitution also for the name without legal form, and for the first two
        words of a longer name ("Alpha Beta Export AG" mentioned as "Alpha Beta")."""
        core = name_core(original)
        if core:
            self.subst.add(core, fake)
        words = (core or original.strip()).split()
        if len(words) >= 3 and len(" ".join(words[:2])) >= 6:
            self.subst.add(" ".join(words[:2]), fake)

    def fake_contact(self, original):
        key = original.strip().casefold()
        if key not in self.contact:
            self.contact[key] = self._new("Contact")
            self.subst.add(original, self.contact[key])
        return self.contact[key]

    def fake_email(self, original, pid=None):
        key = original.strip().casefold()
        if key not in self.email:
            ptype = self.partner_type.get(pid)
            domain = RESERVED_DOMAINS[0] if ptype == "customer" else RESERVED_DOMAINS[1]
            local = slug(self.partner_fake.get(pid) or "partner")
            cand, i = f"{local}@{domain}", 2
            while cand in self.email_used:
                cand, i = f"{local}-{i}@{domain}", i + 1
            self.email_used.add(cand)
            self.email[key] = cand
            self.fakes.add(cand)
            self.subst.add(original, cand)
        return self.email[key]

    def fake_city(self, original):
        key = original.strip().casefold()
        if key not in self.city:
            self.city[key] = self._new("City", 2)
            self.subst.add(original, self.city[key], min_len=3)
        return self.city[key]

    def fake_iban_for(self, original):
        key = re.sub(r"\s+", "", original).upper()
        if key not in self.iban:
            fake = fake_iban(len(self.iban) + 1)
            self.iban[key] = fake
            self.fake_ibans.add(fake)
            self.fakes.add(fake)
            self.subst.add(original, fake)
            self.subst.add(key, fake)
        return self.iban[key]

    def fake_vat_for(self, original):
        if original not in self.vat:
            fake = fake_vat(original, len(self.vat) + 1)
            self.vat[original] = fake
            self.vat_ci.setdefault(original.strip().casefold(), fake)
            self.fakes.add(fake)
            self.subst.add(original, fake, min_len=4)
        return self.vat[original]

    def fake_desc(self, original, category=None):
        key = original.strip().casefold()
        if key not in self.desc:
            self.counters["desc"] += 1
            n = self.counters["desc"]
            fake = f"{category}: item {n:03d}" if category else f"Item {n:03d}"
            self.desc[key] = fake
            self.fakes.add(fake)
            self.subst.add(original, fake)
        return self.desc[key]

    def fake_counterparty(self, original, pid=None, bank_fee=False):
        key = original.strip().casefold()
        if key not in self.counterparty:
            if pid and pid in self.partner_fake:
                fake = self.partner_fake[pid]
            elif bank_fee:
                fake = self._new("Bank", 2)
            else:
                fake = self._new("Counterparty")
            self.counterparty[key] = fake
            self.subst.add(original, fake)
            self._variant_sources.append((original, fake))
        return self.counterparty[key]

    def fake_user(self, original, role):
        key = original.strip().casefold()
        if key not in self.user:
            base = (role.replace("_", " ").title() if isinstance(role, str) and role.strip() else "User")
            fake = f"{base} (sample)"
            taken = set(self.user.values())
            i = 2
            while fake in taken:
                fake = f"{base} {i} (sample)"
                i += 1
            self.user[key] = fake
            self.fakes.add(fake)
            self.subst.add(original, fake)
        return self.user[key]

    # -- free text
    def scrub_tokens(self, text):
        """Every remaining personal word (normalised) replaced by REDACTED; runs collapse to one."""
        if not isinstance(text, str) or not text or not self.forbidden_tokens:
            return text
        hit = False

        def one(m):
            nonlocal hit
            if norm_token(m.group(0)) in self.forbidden_tokens:
                self.tokens_scrubbed += 1
                hit = True
                return REDACTED
            return m.group(0)
        t = TOKEN.sub(one, text)
        if hit:
            t = re.sub(REDACTED + r"(?:[\s\-&.,'’/+]+" + REDACTED + r")+", REDACTED, t)
        return t

    def scrub_text(self, text):
        """Free text: known originals replaced by their fakes, quoted bank texts and VAT IDs by
        their scrubbed forms, remaining personal words by REDACTED, then any quoted term that is
        not a fake or a kept structural term (account name ...) by a neutral label."""
        if not isinstance(text, str) or not text:
            return text
        t = self.subst.apply(text)
        if t != text:
            self.forbid(text, "free_text")
        t = QUOTED.sub(self._quoted_known, t)
        t = self.scrub_tokens(t)
        return QUOTED.sub(self._quoted, t)

    def scrub_kept(self, text):
        """Kept text (load error, model_input ...): kept, except known values and personal words."""
        if not isinstance(text, str) or not text:
            return text
        return self.scrub_tokens(self.subst.apply(text))

    def scrub_rule(self, text):
        """classification.rule: a rule naming a known value is scrubbed as free text; a rule with
        no known value is kept (personal words still scrubbed) when at least MIN_RULE_PARTNERS
        partners share it, else replaced whole, since it may describe one partner in words we
        cannot see."""
        if not isinstance(text, str) or not text:
            return text
        if text not in self.rules:
            if self.subst.apply(text) != text:
                self.rules[text] = self.scrub_text(text)
            elif len(self.rule_partners.get(text, ())) >= MIN_RULE_PARTNERS:
                self.rules[text] = self.scrub_kept(text)
            else:
                self.rules[text] = self._new("Partner-specific rule", 2)
        return self.rules[text]

    def _quoted_known(self, m):
        """A quoted original bank reference or VAT ID becomes its scrubbed form."""
        open_, content, close = m.group(1), m.group(2), m.group(3)
        key = content.strip().casefold()
        if key in self.reference:
            return f"{open_}{self.reference[key]}{close}"
        if key in self.vat_ci:
            return f"{open_}{self.vat_ci[key]}{close}"
        return m.group(0)

    def _quoted(self, m):
        open_, content, close = m.group(1), m.group(2), m.group(3)
        c = content.strip()
        if (c in self.fakes or c == REDACTED or c.casefold() in self.structural_terms
                or NUMERIC.fullmatch(c) or ID_FULL.fullmatch(c)):
            return m.group(0)
        key = c.casefold()
        if key not in self.terms:
            self.terms[key] = f"Term {len(self.terms) + 1:02d}"
            self.fakes.add(self.terms[key])
        return f"{open_}{self.terms[key]}{close}"

    def scrub_reference(self, text):
        """Bank reference: record ids kept exactly, every other word replaced by neutral words.
        "Reference contains the invoice id" stays true or false as it was."""
        if not isinstance(text, str) or not text.strip():
            return text
        key = text.strip().casefold()
        if key in self.reference:
            return self.reference[key]
        spans = [(m.start(), m.end()) for m in ID_SPAN.finditer(text)
                 if INVOICE_ID.fullmatch(m.group(0)) or m.group(0) in self.known_ids]
        for iid in self.odd_invoice_ids:
            start = text.find(iid)
            while start != -1:
                spans.append((start, start + len(iid)))
                start = text.find(iid, start + 1)
        merged = []
        for s, e in sorted(spans):
            if merged and s <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], e))
            else:
                merged.append((s, e))
        if not merged:
            out = self._new("Transfer")
        else:
            pieces, pos = [], 0
            for i, (s, e) in enumerate(merged):
                pieces.append(self._neutral(text[pos:s], "lead" if i == 0 else "mid"))
                pieces.append(text[s:e])
                pos = e
            pieces.append(self._neutral(text[pos:], "tail"))
            out = "".join(pieces)
        if self.subst.apply(text) != text:
            self.forbid(text, "free_text")
        self.reference[key] = out
        return out

    @staticmethod
    def _neutral(segment, where):
        if not any(c.isalnum() for c in segment):
            return segment
        return {"lead": "Payment ", "mid": " and ", "tail": " ref"}[where]


def collect_originals(data, customer_name=None):
    """casefold original -> category, for every personal value in the raw data (4+ characters).

    Collected straight from the data, independent of the faker, so a faker bug cannot hide a leak.
    """
    found = {}

    def add(value, category):
        if isinstance(value, str):
            v = value.strip().casefold()
            if len(v) >= MIN_CHECK_LEN:
                found.setdefault(v, category)

    def add_name(value, category):
        add(value, category)
        add(name_core(value), category)

    def add_iban(value):
        if isinstance(value, str) and value.strip():
            key = re.sub(r"\s+", "", value).upper()
            add(value, "iban")
            add(key, "iban")
            if len(key) >= 14:
                add(key[4:], "iban")

    for p in recs(data, "partners"):
        add_name(p.get("name"), "partner_name")
        add(p.get("contact_person"), "contact_person")
        add(p.get("email"), "email")
        add_iban(p.get("iban"))
        add(p.get("city"), "city")
        vat = p.get("vat_id")
        add(vat, "vat_id")
        if isinstance(vat, str) and sum(c.isdigit() for c in vat) >= 7:
            add("".join(c for c in vat if c.isdigit()), "vat_id")
    for inv in recs(data, "invoices"):
        add_name(inv.get("partner_name"), "partner_name")
        add(inv.get("description"), "description")
    for tx in recs(data, "bank_transactions"):
        add_name(tx.get("counterparty_name"), "counterparty_name")
        add_iban(tx.get("counterparty_iban"))
    customer = dget(data, "summary", "customer", default={})
    if isinstance(customer, dict):
        for u in as_list(customer.get("users")):
            if isinstance(u, dict):
                add(u.get("name"), "user_name")
        orig = sid(customer.get("name"))
        if customer_name is not None and orig and orig.strip() != customer_name.strip():
            add(orig, "customer_name")
    return found


def build_context(data, customer_name=None):
    """All fakes for one run, assigned in id order so the same data always gives the same fakes."""
    ctx = Context()
    ctx.forbidden = collect_originals(data, customer_name)
    partners = sorted(recs(data, "partners"), key=lambda p: str(p.get("id")))
    invoices = sorted(recs(data, "invoices"), key=lambda r: str(r.get("id")))
    bank = sorted(recs(data, "bank_transactions"), key=lambda r: str(r.get("id")))
    decisions = recs(data, "decisions")

    # Partners named in a possible-duplicate decision: later ones get the first one's fake + B, C ...
    dup = {}
    for d in decisions:
        if d.get("type") != "possible_duplicate_partner":
            continue
        ids = sorted({r["partner"] for r in as_list(d.get("references"))
                      if isinstance(r, dict) and isinstance(r.get("partner"), str)})
        for k, pid in enumerate(ids[1:], start=1):
            dup.setdefault(pid, (ids[0], chr(ord("A") + k) if k < 26 else str(k)))

    for p in partners:
        pid, name = sid(p.get("id")), sid(p.get("name"))
        if pid:
            ctx.partner_type[pid] = p.get("type")
        key = name.strip().casefold() if name else None
        if key and key in ctx.name:
            fake = ctx.name[key]
        elif pid in dup and dup[pid][0] in ctx.partner_fake and ctx.partner_type.get(dup[pid][0]) == p.get("type"):
            fake = f"{ctx.partner_fake[dup[pid][0]]} {dup[pid][1]}"
            ctx.fakes.add(fake)
        else:
            label = {"customer": "Customer", "supplier": "Supplier"}.get(p.get("type"), "Partner")
            fake = ctx._new(label)
        if pid:
            ctx.partner_fake[pid] = fake
        if name:
            ctx.fake_name(name, pid)
    for p in partners:
        pid = sid(p.get("id"))
        if sid(p.get("contact_person")):
            ctx.fake_contact(p["contact_person"])
        if sid(p.get("email")) and p["email"].strip():
            ctx.fake_email(p["email"], pid)
        if sid(p.get("city")) and p["city"].strip():
            ctx.fake_city(p["city"])
        if sid(p.get("iban")) and p["iban"].strip():
            ctx.fake_iban_for(p["iban"])
        if sid(p.get("vat_id")) and p["vat_id"].strip():
            ctx.fake_vat_for(p["vat_id"])

    # Invoice partner names that differ from the partner record, then descriptions.
    for inv in invoices:
        if sid(inv.get("partner_name")):
            ctx.fake_name(inv["partner_name"], sid(inv.get("partner_id")))
        rule = dget(inv, "classification", "rule")
        if sid(rule):
            ctx.rule_partners[rule].add(str(inv.get("partner_id")))
    # Category = the expense account a rule booked the description to. Not used when a model
    # classified that description anywhere (the category would pre-empt the open decision).
    expense = {a.get("account") for a in recs(data, "accounts") if a.get("type") == "expense"}
    cats, model_desc = defaultdict(Counter), set()
    for inv in invoices:
        d, cl = sid(inv.get("description")), inv.get("classification")
        if not d or not isinstance(cl, dict):
            continue
        if cl.get("decided_by") != "rule":
            model_desc.add(d.strip().casefold())
        elif cl.get("account") in expense and sid(cl.get("account_name")):
            cats[d.strip().casefold()][cl["account_name"].strip()] += 1
    for key in model_desc:
        cats.pop(key, None)
    for inv in invoices:
        d = sid(inv.get("description"))
        if d and d.strip():
            c = cats.get(d.strip().casefold())
            cat = sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[0][0] if c else None
            ctx.fake_desc(d, cat)

    # Counterparties: the partner's fake when the name is (loosely) the partner's name.
    full_idx, core_idx = {}, {}
    for p in partners:
        pid, name = sid(p.get("id")), sid(p.get("name"))
        if pid and name:
            full_idx.setdefault(norm_name(name), pid)
            core = name_core(name)
            core_idx.setdefault(norm_name(core) if core else norm_name(name), pid)
    for tx in bank:
        name = sid(tx.get("counterparty_name"))
        if name and name.strip():
            n = norm_name(name)
            core = name_core(name)
            pid = full_idx.get(n) or core_idx.get(n) or (core_idx.get(norm_name(core)) if core else None)
            ctx.fake_counterparty(name, pid, dget(tx, "match", "kind") == "bank_fee")
        if sid(tx.get("counterparty_iban")) and tx["counterparty_iban"].strip():
            ctx.fake_iban_for(tx["counterparty_iban"])

    customer = dget(data, "summary", "customer", default={})
    if isinstance(customer, dict):
        for u in as_list(customer.get("users")):
            if isinstance(u, dict) and sid(u.get("name")) and u["name"].strip():
                ctx.fake_user(u["name"], u.get("role"))
        orig = sid(customer.get("name"))
        if customer_name is not None:
            ctx.customer_name = customer_name
            ctx.fakes.add(customer_name)
            if orig and orig.strip() != customer_name.strip():
                ctx.subst.add(orig, customer_name)

    # Invoice ids a reference must keep even when ID_SPAN would not see them.
    ctx.odd_invoice_ids = sorted({r["id"] for r in invoices if isinstance(r.get("id"), str)
                                  and not ID_FULL.fullmatch(r["id"])}, key=lambda s: (-len(s), s))

    # Legal-form-free and shortened name variants, only after every exact name is registered, so
    # "X" (one partner's exact name) never resolves to "X GmbH" (another partner's) fake.
    for original, fake in ctx._variant_sources:
        ctx._add_name_variants(original, fake)

    # Terms a quoted segment may keep: account numbers and names, option ids.
    terms = set()
    for a in recs(data, "accounts"):
        terms.update(a[k].strip().casefold() for k in ("account", "name") if sid(a.get(k)))
    for inv in recs(data, "invoices"):
        cl = inv.get("classification") if isinstance(inv.get("classification"), dict) else {}
        terms.update(v.strip().casefold() for v in (cl.get("account"), cl.get("account_name")) if sid(v))
    for d in decisions:
        for o in as_list(d.get("options")):
            if isinstance(o, dict) and sid(o.get("id")):
                terms.add(o["id"].strip().casefold())
    ctx.structural_terms = terms
    for stem in SAMPLED_FILES:
        ctx.known_ids.update(r["id"] for r in recs(data, stem) if isinstance(r.get("id"), str))
    build_vocab(data, ctx, customer_name)
    return ctx


def _free_texts(data, option_texts=None):
    """(text, owner keys) for every free text: decision texts, classification rules, bank
    references. Owners are partner ids, or "cp:<name>" for a counterparty with no partner.
    When `option_texts` is a dict, it is filled per (decision type, option id, field) with
    [distinct texts, owner keys, number of questions]."""
    inv_by = by_id(recs(data, "invoices"))
    tx_by = by_id(recs(data, "bank_transactions"))

    def tx_owners(t):
        keys = set()
        m = t.get("match")
        if isinstance(m, dict):
            for iid in as_list(m.get("invoices")):
                pid = inv_by.get(iid, {}).get("partner_id") if isinstance(iid, str) else None
                if isinstance(pid, str):
                    keys.add(pid)
        if not keys and sid(t.get("counterparty_name")):
            keys.add("cp:" + norm_name(t["counterparty_name"]))
        return keys

    out = []
    for inv in recs(data, "invoices"):
        rule = dget(inv, "classification", "rule")
        if sid(rule):
            out.append((rule, {str(inv.get("partner_id"))}))
    for t in recs(data, "bank_transactions"):
        if sid(t.get("reference")):
            out.append((t["reference"], tx_owners(t)))
    links = decision_links(data)
    for d in recs(data, "decisions"):
        e = links.get(d.get("id"), {"partners": set(), "invoices": set(), "transactions": set()})
        keys = set(e["partners"])
        for iid in e["invoices"]:
            pid = inv_by.get(iid, {}).get("partner_id")
            if isinstance(pid, str):
                keys.add(pid)
        for tid in e["transactions"]:
            if tid in tx_by:
                keys |= tx_owners(tx_by[tid])
        texts = [d.get(k) for k in ("title", "question", "why_suggested")]
        texts += [o.get(k) for o in as_list(d.get("options")) if isinstance(o, dict) for k in ("label", "effect")]
        if option_texts is not None:
            for o in as_list(d.get("options")):
                if not isinstance(o, dict):
                    continue
                for k in ("label", "effect"):
                    if sid(o.get(k)):
                        slot = option_texts.setdefault((str(d.get("type")), str(o.get("id")), k), [set(), set(), 0])
                        slot[0].add(o[k])
                        slot[1].update(keys)
                        slot[2] += 1
        out += [(x, keys) for x in texts if sid(x)]
    return out


def build_vocab(data, ctx, customer_name=None):
    """Personal words (normalised) that must not reach the output, minus the safe vocabulary;
    and the IBAN / VAT digit runs.

    Personal words: every 4+ letter word of partner names (also as written on invoices and bank
    lines), contact persons, user names, cities, e-mail local parts and domain labels (not the
    top-level domain), descriptions, bank reference texts, and the customer name when replaced.
    Safe vocabulary: words of every field that is not personal or free text (ids, codes, account
    names, file names ...), legal forms, the scrubber's own words and fakes, the kept customer
    name, and template words (in TEMPLATE_MIN+ distinct free texts linked to TEMPLATE_MIN+ partners,
    counted after known names are replaced), and the words of fixed option texts (a label or
    effect identical in OPTION_TEMPLATE_MIN+ questions of one type about OPTION_TEMPLATE_MIN+
    partners).
    """
    forb = {}

    def add(text, cat, drop_last=False):
        toks = norm_tokens(text)
        if drop_last:
            toks = toks[:-1]
        for t in toks:
            if len(t) >= MIN_CHECK_LEN and not t.isdigit():
                forb.setdefault(t, cat)

    for p in recs(data, "partners"):
        add(p.get("name"), "partner_name")
        add(p.get("contact_person"), "contact_person")
        add(p.get("city"), "city")
        email = p.get("email")
        if sid(email):
            local, _, domain = email.partition("@")
            add(local, "email")
            add(domain, "email", drop_last=True)
    for inv in recs(data, "invoices"):
        add(inv.get("partner_name"), "partner_name")
        add(inv.get("description"), "description")
    for t in recs(data, "bank_transactions"):
        add(t.get("counterparty_name"), "counterparty_name")
        if sid(t.get("reference")):
            add(ID_SPAN.sub(" ", t["reference"]), "reference")
    customer = dget(data, "summary", "customer", default={})
    customer = customer if isinstance(customer, dict) else {}
    for u in as_list(customer.get("users")):
        if isinstance(u, dict):
            add(u.get("name"), "user_name")
    orig_customer = sid(customer.get("name"))
    if customer_name is not None and orig_customer and orig_customer.strip() != customer_name.strip():
        add(orig_customer, "customer_name")

    safe = set()
    for w in NEUTRAL_WORDS + LEGAL_WORDS:
        safe.update(norm_tokens(w))
    for f in ctx.fakes:
        safe.update(norm_tokens(f))
    for path, v in walk_strings(data):
        g = generic_path(path)
        if g not in SCRUBBED_PATHS and g not in KEPT_TEXT_PATHS:
            safe.update(norm_tokens(v))
    if customer_name is not None:
        safe.update(norm_tokens(customer_name))
    elif orig_customer:
        safe.update(norm_tokens(orig_customer))
    seen = defaultdict(lambda: (set(), set()))
    option_texts = {}
    for text, owners in _free_texts(data, option_texts):
        t = ctx.subst.apply(text)
        for tok in set(norm_tokens(t)):
            if tok in forb:
                seen[tok][0].add(t)
                seen[tok][1].update(owners)
    safe.update(tok for tok, (texts, owners) in seen.items()
                if len(texts) >= TEMPLATE_MIN and len(owners) >= TEMPLATE_MIN)
    # Fixed option vocabulary: the same label or effect, word for word after known names are
    # replaced, in every question of a type that has OPTION_TEMPLATE_MIN+ questions about
    # OPTION_TEMPLATE_MIN+ partners. Such a text describes the option, not one partner.
    for texts, owners, n in option_texts.values():
        replaced = {ctx.subst.apply(t) for t in texts}
        if n >= OPTION_TEMPLATE_MIN and len(replaced) == 1 and len(owners) >= OPTION_TEMPLATE_MIN:
            safe.update(norm_tokens(next(iter(replaced))))
    ctx.forbidden_tokens = {t: c for t, c in forb.items() if t not in safe}
    ctx.safe_count = len(safe)

    def runs(value, cat, iban=False):
        if not sid(value) or not value.strip():
            return
        digits = re.sub(r"\D", "", value)
        parts = [digits, re.sub(r"\D", "", value.strip()[4:])] if iban else [digits]
        for d in parts:
            if len(d) >= 7:
                ctx.digit_runs.setdefault(d, cat)
        if len(digits) >= 5:
            ctx.alnum_runs.setdefault(re.sub(r"[\W_]+", "", value.casefold()), cat)

    for p in recs(data, "partners"):
        runs(p.get("iban"), "iban", iban=True)
        runs(p.get("vat_id"), "vat_id")
    for t in recs(data, "bank_transactions"):
        runs(t.get("counterparty_iban"), "iban", iban=True)


# --------------------------------------------------------------------------- scrubbing

def scrub_all(data, ctx):
    """Deep copy of data with every personal / free-text field replaced. Field order is kept.

    Returns (scrubbed, changes) where changes maps (file, record id) -> Counter of field labels
    whose value was replaced (summary uses the id "summary").
    """
    out = copy.deepcopy(data)
    changes = defaultdict(Counter)

    def put(obj, key, new, file, rid, label):
        if key in obj and obj[key] != new:
            changes[(file, rid)][label] += 1
        if key in obj:
            obj[key] = new

    for p in recs(out, "partners"):
        pid = sid(p.get("id"))
        if sid(p.get("name")):
            put(p, "name", ctx.fake_name(p["name"], pid), "partners", pid, "partners.name")
        elif pid in ctx.partner_fake and "name" in p and p["name"] is not None:
            put(p, "name", ctx.partner_fake[pid], "partners", pid, "partners.name")
        if sid(p.get("contact_person")):
            put(p, "contact_person", ctx.fake_contact(p["contact_person"]), "partners", pid, "partners.contact_person")
        if sid(p.get("email")) and p["email"].strip():
            put(p, "email", ctx.fake_email(p["email"], pid), "partners", pid, "partners.email")
        if sid(p.get("iban")) and p["iban"].strip():
            put(p, "iban", ctx.fake_iban_for(p["iban"]), "partners", pid, "partners.iban")
        if sid(p.get("vat_id")) and p["vat_id"].strip():
            put(p, "vat_id", ctx.fake_vat_for(p["vat_id"]), "partners", pid, "partners.vat_id")
        if sid(p.get("city")) and p["city"].strip():
            put(p, "city", ctx.fake_city(p["city"]), "partners", pid, "partners.city")

    for inv in recs(out, "invoices"):
        iid = sid(inv.get("id"))
        if sid(inv.get("partner_name")):
            put(inv, "partner_name", ctx.fake_name(inv["partner_name"], sid(inv.get("partner_id"))),
                "invoices", iid, "invoices.partner_name")
        if sid(inv.get("description")) and inv["description"].strip():
            put(inv, "description", ctx.fake_desc(inv["description"]), "invoices", iid, "invoices.description")
        cl = inv.get("classification")
        if isinstance(cl, dict) and sid(cl.get("rule")):
            put(cl, "rule", ctx.scrub_rule(cl["rule"]), "invoices", iid, "invoices.classification.rule")
        if isinstance(cl, dict) and sid(cl.get("model_input")):
            put(cl, "model_input", ctx.scrub_kept(cl["model_input"]), "invoices", iid,
                "invoices.classification.model_input")
        fx = inv.get("fx")
        if isinstance(fx, dict) and sid(fx.get("rule")):
            put(fx, "rule", ctx.scrub_kept(fx["rule"]), "invoices", iid, "invoices.fx.rule")

    for tx in recs(out, "bank_transactions"):
        tid = sid(tx.get("id"))
        if sid(tx.get("counterparty_name")) and tx["counterparty_name"].strip():
            put(tx, "counterparty_name", ctx.fake_counterparty(tx["counterparty_name"]),
                "bank_transactions", tid, "bank_transactions.counterparty_name")
        if sid(tx.get("counterparty_iban")) and tx["counterparty_iban"].strip():
            put(tx, "counterparty_iban", ctx.fake_iban_for(tx["counterparty_iban"]),
                "bank_transactions", tid, "bank_transactions.counterparty_iban")
        if sid(tx.get("reference")):
            put(tx, "reference", ctx.scrub_reference(tx["reference"]),
                "bank_transactions", tid, "bank_transactions.reference")

    for d in recs(out, "decisions"):
        did = sid(d.get("id"))
        for key in ("title", "question", "why_suggested"):
            if sid(d.get(key)):
                put(d, key, ctx.scrub_text(d[key]), "decisions", did, f"decisions.{key}")
        for o in as_list(d.get("options")):
            if isinstance(o, dict):
                for key in ("label", "effect"):
                    if sid(o.get(key)):
                        put(o, key, ctx.scrub_text(o[key]), "decisions", did, f"decisions.options.{key}")

    customer = dget(out, "summary", "customer")
    if isinstance(customer, dict):
        for u in as_list(customer.get("users")):
            if isinstance(u, dict) and sid(u.get("name")) and u["name"].strip():
                put(u, "name", ctx.fake_user(u["name"], u.get("role")), "summary", "summary",
                    "summary.customer.users.name")
        if ctx.customer_name is not None and "name" in customer:
            put(customer, "name", ctx.customer_name, "summary", "summary", "summary.customer.name")
        for u in as_list(customer.get("users")):
            if isinstance(u, dict) and sid(u.get("can_see")):
                put(u, "can_see", ctx.scrub_kept(u["can_see"]), "summary", "summary", "summary.customer.users.can_see")
    summary = out.get("summary") if isinstance(out.get("summary"), dict) else {}
    for load in as_list(summary.get("loads")):
        if isinstance(load, dict) and sid(load.get("error")):
            put(load, "error", ctx.scrub_kept(load["error"]), "summary", "summary", "summary.loads.error")
    oi = summary.get("open_items_eur_only")
    if isinstance(oi, dict) and sid(oi.get("note")):
        put(oi, "note", ctx.scrub_kept(oi["note"]), "summary", "summary", "summary.open_items_eur_only.note")
    return out, changes


def change_counts(out, changes):
    """Values replaced per field, over the records that are in out."""
    total = Counter()
    for stem in SAMPLED_FILES + ("accounts",):
        for r in recs(out, stem):
            total.update(changes.get((stem, sid(r.get("id"))), Counter()))
    total.update(changes.get(("summary", "summary"), Counter()))
    return total


# --------------------------------------------------------------------------- linking and the sample

def decision_links(data):
    """decision id -> {"invoices", "transactions", "partners"}: its references, plus decision_ids
    listed on invoices and transactions, plus (file,row) references resolved to invoices."""
    rows = row_index(recs(data, "invoices"))
    links = {}
    for d in recs(data, "decisions"):
        did = sid(d.get("id"))
        if not did:
            continue
        e = links.setdefault(did, {"invoices": set(), "transactions": set(), "partners": set()})
        for ref in as_list(d.get("references")):
            if not isinstance(ref, dict):
                continue
            if sid(ref.get("invoice")):
                e["invoices"].add(ref["invoice"])
            if sid(ref.get("transaction")):
                e["transactions"].add(ref["transaction"])
            if sid(ref.get("partner")):
                e["partners"].add(ref["partner"])
            key = (ref.get("file"), ref.get("row"))
            if key in rows:
                e["invoices"].add(rows[key])
    for inv in recs(data, "invoices"):
        for did in as_list(inv.get("decision_ids")):
            if did in links and sid(inv.get("id")):
                links[did]["invoices"].add(inv["id"])
    for tx in recs(data, "bank_transactions"):
        for did in as_list(tx.get("decision_ids")):
            if did in links and sid(tx.get("id")):
                links[did]["transactions"].add(tx["id"])
    return links


def row_index(invoices):
    """(file,row) -> invoice id, from source and from every history entry."""
    idx = {}
    for inv in invoices:
        iid = sid(inv.get("id"))
        src = inv.get("source")
        if isinstance(src, dict) and sid(src.get("file")) and isinstance(src.get("row"), int):
            idx.setdefault((src["file"], src["row"]), iid)
        for h in as_list(inv.get("history")):
            if isinstance(h, dict) and sid(h.get("file")) and isinstance(h.get("row"), int):
                idx.setdefault((h["file"], h["row"]), iid)
    return idx


def _conf_band(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return None
    if x < 0.5:
        return "below 0.5"
    if x < REVIEW_LINE:
        return "0.5 to 0.8"
    if x < 0.9:
        return "0.8 to 0.9"
    if x < 1.0:
        return "0.9 to 1.0"
    return "1.0"


def close_links(data, chosen):
    """Add every record a chosen record points to, until nothing changes. Also adds the bank
    transaction that pays a chosen invoice, so a paid invoice shows its payment."""
    inv_by = by_id(recs(data, "invoices"))
    tx_by = by_id(recs(data, "bank_transactions"))
    dec_by = by_id(recs(data, "decisions"))
    part_by = by_id(recs(data, "partners"))
    rows = row_index(recs(data, "invoices"))
    tx_by_inv = defaultdict(set)
    for tid, tx in tx_by.items():
        m = tx.get("match")
        if isinstance(m, dict):
            for iid in as_list(m.get("invoices")):
                if isinstance(iid, str):
                    tx_by_inv[iid].add(tid)

    def add(file, key, pool):
        if isinstance(key, str) and key in pool:
            chosen[file].add(key)

    while True:
        before = sum(len(s) for s in chosen.values())
        for iid in sorted(chosen["invoices"]):
            r = inv_by.get(iid)
            if not r:
                continue
            add("partners", r.get("partner_id"), part_by)
            for did in as_list(r.get("decision_ids")):
                add("decisions", did, dec_by)
            for tid in tx_by_inv.get(iid, ()):
                add("bank_transactions", tid, tx_by)
        for tid in sorted(chosen["bank_transactions"]):
            t = tx_by.get(tid)
            if not t:
                continue
            m = t.get("match")
            if isinstance(m, dict):
                for iid in as_list(m.get("invoices")):
                    add("invoices", iid, inv_by)
            for did in as_list(t.get("decision_ids")):
                add("decisions", did, dec_by)
        for did in sorted(chosen["decisions"]):
            d = dec_by.get(did)
            if not d:
                continue
            for ref in as_list(d.get("references")):
                if not isinstance(ref, dict):
                    continue
                add("invoices", ref.get("invoice"), inv_by)
                add("bank_transactions", ref.get("transaction"), tx_by)
                add("partners", ref.get("partner"), part_by)
                add("invoices", rows.get((ref.get("file"), ref.get("row"))), inv_by)
        if sum(len(s) for s in chosen.values()) == before:
            return chosen


def select_sample(data, seed=DEFAULT_SEED):
    """Ids per file for a small, linked, deterministic sample.

    Returns (chosen, coverage): chosen maps file -> set of ids; coverage maps a fixed situation
    label -> number of groups found in the data (0 = the situation does not occur).
    """
    rng = random.Random(seed)
    invoices, bank = recs(data, "invoices"), recs(data, "bank_transactions")
    decisions, partners = recs(data, "decisions"), recs(data, "partners")
    chosen = {f: set() for f in SAMPLED_FILES}
    coverage = {}
    links = decision_links(data)
    dec_type = {d["id"]: d.get("type") for d in decisions if sid(d.get("id"))}
    inv_by = by_id(invoices)
    inv_decs = defaultdict(set)
    for did, e in links.items():
        for iid in e["invoices"]:
            inv_decs[iid].add(did)

    def pick(file, cands, k=1):
        cands = sorted({c for c in cands if isinstance(c, str)})
        have = sum(1 for c in cands if c in chosen[file])
        need = k - have
        if need > 0:
            rest = [c for c in cands if c not in chosen[file]]
            chosen[file].update(rng.sample(rest, min(need, len(rest))))

    def pick_groups(label, file, records, keys, k=1):
        groups = defaultdict(list)
        for r in records:
            for key in keys(r):
                if key is not None and sid(r.get("id")):
                    groups[key].append(r["id"])
        for key in sorted(groups, key=repr):
            pick(file, groups[key], k)
        coverage[label] = len(groups)

    def one(fn):
        return lambda r: [fn(r)]

    # Decisions -------------------------------------------------------------
    multi = [inv_by[i] for i, ds in inv_decs.items() if len(ds) >= 2 and i in inv_by]
    pick_groups("invoice with two decisions, per type combination", "invoices", multi,
                one(lambda r: tuple(sorted(str(dec_type.get(d)) for d in inv_decs[r["id"]]))))
    for iid in sorted(chosen["invoices"]):
        chosen["decisions"].update(inv_decs[iid])

    partner_level = [d["id"] for d in decisions if sid(d.get("id"))
                     and (d.get("type") in PARTNER_LEVEL_TYPES or links[d["id"]]["partners"])]
    chosen["decisions"].update(partner_level)
    coverage["partner-level decisions (all kept)"] = len(partner_level)

    partner_of = defaultdict(set)
    for did, e in links.items():
        partner_of[did].update(e["partners"])
        for iid in e["invoices"]:
            if iid in inv_by and sid(inv_by[iid].get("partner_id")):
                partner_of[did].add(inv_by[iid]["partner_id"])
    cls = [d for d in decisions if d.get("type") == "uncertain_classification" and sid(d.get("id"))]
    per_partner = Counter(p for d in cls for p in partner_of[d["id"]])
    if per_partner:
        top = sorted(per_partner.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        pick("decisions", [d["id"] for d in cls if top in partner_of[d["id"]]], 3)
    coverage["classification decisions sharing one partner"] = 1 if per_partner else 0
    pick_groups("classification decision per confidence band", "decisions", cls,
                one(lambda d: _conf_band(d.get("confidence"))))
    types = sorted({t for t in dec_type.values() if isinstance(t, str)})
    for t in types:
        pick("decisions", [did for did, tt in dec_type.items() if tt == t], MAX_PER_TYPE)
    coverage["decision types"] = len(types)
    close_links(data, chosen)

    # Invoices ---------------------------------------------------------------
    pick_groups("invoice per direction, type and original currency", "invoices", invoices,
                one(lambda r: (r.get("direction"), r.get("type"), dget(r, "original", "gross", "currency"))))
    pick_groups("invoice per direction, payment status and currency", "invoices", invoices,
                one(lambda r: (r.get("direction"), dget(r, "payment", "status"), dget(r, "payment", "open", "currency"))))
    pick_groups("invoice per direction and VAT rate", "invoices", invoices,
                one(lambda r: (r.get("direction"), dget(r, "original", "vat_rate_percent"))))
    pick_groups("invoice per flag", "invoices", invoices,
                lambda r: [f for f in as_list(r.get("flags")) if isinstance(f, str)])

    def history_keys(r):
        h = [x for x in as_list(r.get("history")) if isinstance(x, dict)]
        keys = []
        if len(h) >= 2:
            keys.append("corrected" if any(x.get("status_in_export") == "corrected" for x in h) else "plain repeat")
            src, last = r.get("source") if isinstance(r.get("source"), dict) else {}, h[-1]
            if (src.get("file"), src.get("row"), src.get("load")) != (last.get("file"), last.get("row"), last.get("load")):
                keys.append("booked version is not the latest")
        return keys
    pick_groups("invoice with two versions (corrected, plain repeat, booked not latest)", "invoices",
                invoices, history_keys)

    def class_key(r):
        cl = r.get("classification") if isinstance(r.get("classification"), dict) else {}
        by = cl.get("decided_by")
        if by == "model":
            c = cl.get("confidence")
            if isinstance(c, (int, float)) and not isinstance(c, bool):
                return ("model", "below 0.80" if c < REVIEW_LINE else ("0.80 to 0.90" if c < 0.9 else "0.90 and above"))
        return (by,) if isinstance(by, str) else None
    pick_groups("invoice per classifier and confidence band", "invoices", invoices, one(class_key))

    overpaid_no_dec = [r for r in invoices if dget(r, "payment", "status") == "overpaid"
                       and not any(dec_type.get(d) == "overpayment" for d in inv_decs.get(r.get("id"), ()))]
    pick("invoices", [r.get("id") for r in overpaid_no_dec], 10)
    coverage["overpaid invoice without an overpayment decision (up to 10)"] = len(overpaid_no_dec)

    # Partners ----------------------------------------------------------------
    pick_groups("partner per flag", "partners", partners,
                lambda p: [f for f in as_list(p.get("flags")) if isinstance(f, str)], 2)
    pick_groups("partner per type and country", "partners", partners,
                one(lambda p: (p.get("type"), p.get("country"))))
    used = {r.get("partner_id") for r in invoices}
    unused = [p for p in partners if p.get("id") not in used]
    pick("partners", [p.get("id") for p in unused], 1)
    coverage["partner without invoices"] = len(unused)

    # Bank transactions -------------------------------------------------------
    def match_key(t):
        m = t.get("match")
        if isinstance(m, dict):
            return ("matched", m.get("kind"), m.get("decided_by"))
        amount = dec(dget(t, "amount", "amount"))
        return ("unmatched", "in" if amount is not None and amount > 0 else "out")
    pick_groups("transaction per match kind and decided_by, unmatched in and out", "bank_transactions",
                bank, one(match_key))

    def fuzzy_key(t):
        m = t.get("match")
        if isinstance(m, dict) and m.get("decided_by") == "fuzzy_reference":
            ref = t.get("reference") if isinstance(t.get("reference"), str) else ""
            return any(isinstance(i, str) and i in ref for i in as_list(m.get("invoices")))
        return None
    pick_groups("fuzzy match with and without the invoice id in the reference", "bank_transactions",
                bank, one(fuzzy_key))

    def tx_misc(t):
        amount = dec(dget(t, "amount", "amount"))
        keys = [("currency", t.get("currency"), "in" if amount is not None and amount > 0 else "out")]
        if t.get("counterparty_iban") == "":
            keys.append(("empty counterparty iban",))
        if isinstance(t.get("match"), dict) and as_list(t.get("decision_ids")):
            keys.append(("matched with a decision",))
        return keys
    pick_groups("transaction per currency and direction, empty IBAN, matched with a decision",
                "bank_transactions", bank, tx_misc)

    close_links(data, chosen)
    return chosen, coverage


def subset(scrubbed, chosen):
    out = {}
    for stem in FILES:
        if stem == "summary":
            out[stem] = copy.deepcopy(scrubbed["summary"])
        elif stem in chosen:
            out[stem] = [r for r in scrubbed[stem] if isinstance(r, dict) and r.get("id") in chosen[stem]]
        else:
            out[stem] = copy.deepcopy(scrubbed[stem])
    return out


def _sum_postings(invoices):
    debit, credit = Decimal("0"), Decimal("0")
    for inv in invoices:
        for p in as_list(inv.get("postings")):
            if isinstance(p, dict):
                debit += dec(p.get("debit")) or Decimal("0")
                credit += dec(p.get("credit")) or Decimal("0")
    return debit, credit


def recompute_summary(summary, out, source_counts, seed):
    """Summary figures for the sample, with the same definitions as the engine:
    - balance: signed sum of every posting debit vs every posting credit;
    - totals_by_currency_original: original gross summed per direction:type:currency;
    - open_items_eur_only: open amount of receivable / payable invoices in EUR (credit notes and
      other currencies excluded);
    - duplicate_rows_removed and rows_rejected are copied (removed rows are not in the data), so
      invoice_rows_read = history entries + duplicates + rejected.
    """
    s = copy.deepcopy(summary)
    invoices, bank = recs(out, "invoices"), recs(out, "bank_transactions")
    decisions, partners = recs(out, "decisions"), recs(out, "partners")
    counts = s.get("counts") if isinstance(s.get("counts"), dict) else None
    if counts is not None:
        history = sum(len([h for h in as_list(r.get("history")) if isinstance(h, dict)]) for r in invoices)
        dup = counts.get("duplicate_rows_removed")
        rej = counts.get("rows_rejected")
        extra = sum(x for x in (dup, rej) if isinstance(x, int) and not isinstance(x, bool))
        by_type = Counter(d.get("type") for d in decisions if d.get("status") == "open")
        values = {
            "invoice_rows_read": history + extra,
            "invoices_loaded": len(invoices),
            "invoices_corrected_in_later_export": sum(
                1 for r in invoices if any(isinstance(h, dict) and h.get("status_in_export") == "corrected"
                                           for h in as_list(r.get("history")))),
            "partners_loaded": len(partners),
            "bank_transactions_loaded": len(bank),
            "bank_transactions_matched": sum(1 for t in bank if isinstance(t.get("match"), dict)),
            "open_decisions": sum(by_type.values()),
        }
        for k, v in values.items():
            if k in counts:
                counts[k] = v
        if isinstance(counts.get("open_decisions_by_type"), dict):
            old = counts["open_decisions_by_type"]
            new = {k: by_type.get(k, 0) for k in old}
            for k in sorted(t for t in by_type if t not in new and isinstance(t, str)):
                new[k] = by_type[k]
            counts["open_decisions_by_type"] = new
    if isinstance(s.get("balance_check"), dict):
        debit, credit = _sum_postings(invoices)
        bc = s["balance_check"]
        for k, v in (("balanced", debit == credit), ("debits_eur", fmt2(debit)), ("credits_eur", fmt2(credit))):
            bc[k] = v
    if isinstance(s.get("totals_by_currency_original"), dict):
        groups = defaultdict(lambda: Decimal("0"))
        for r in invoices:
            amount = dec(dget(r, "original", "gross", "amount"))
            cur = dget(r, "original", "gross", "currency")
            if amount is not None and isinstance(cur, str):
                groups[f"{r.get('direction')}:{r.get('type')}:{cur}"] += amount
        old = s["totals_by_currency_original"]
        new = {k: fmt2(groups[k]) for k in old if k in groups}
        for k in sorted(groups):
            new.setdefault(k, fmt2(groups[k]))
        s["totals_by_currency_original"] = new
    if isinstance(s.get("open_items_eur_only"), dict):
        sums = {"receivable": Decimal("0"), "payable": Decimal("0")}
        for r in invoices:
            if r.get("type") != "invoice" or r.get("direction") not in sums:
                continue
            if dget(r, "payment", "open", "currency") != "EUR":
                continue
            sums[r["direction"]] += dec(dget(r, "payment", "open", "amount")) or Decimal("0")
        oi = s["open_items_eur_only"]
        oi["receivables"] = fmt2(sums["receivable"])
        oi["payables"] = fmt2(sums["payable"])
    s["fixture"] = {
        "mode": "sample",
        "seed": seed,
        "source_counts": dict(source_counts),
        "note": ("Scrubbed sample, not the real totals. counts, balance_check, totals_by_currency_original "
                 "and open_items_eur_only describe this sample only; duplicate_rows_removed and "
                 "rows_rejected are copied from the source."),
    }
    return s


# --------------------------------------------------------------------------- checks

def check_integrity(out):
    """(problems, references checked). Every reference in the output must resolve."""
    problems = Counter()
    checked = 0
    inv, tx = by_id(recs(out, "invoices")), by_id(recs(out, "bank_transactions"))
    decs, parts = by_id(recs(out, "decisions")), by_id(recs(out, "partners"))
    accounts = {a.get("account") for a in recs(out, "accounts") if sid(a.get("account"))}
    summary = out.get("summary") if isinstance(out.get("summary"), dict) else {}
    loads = {l.get("id") for l in as_list(summary.get("loads")) if isinstance(l, dict) and sid(l.get("id"))}
    rows = row_index(recs(out, "invoices"))

    def need(ok, label):
        nonlocal checked
        checked += 1
        if not ok:
            problems[label] += 1

    for stem in SAMPLED_FILES:
        ids = [r.get("id") for r in recs(out, stem)]
        if len(ids) != len(set(ids)):
            problems[f"{stem}: repeated ids"] += len(ids) - len(set(ids))
    for r in recs(out, "invoices"):
        need(r.get("partner_id") in parts, "invoices[].partner_id")
        for did in as_list(r.get("decision_ids")):
            need(did in decs, "invoices[].decision_ids[]")
        for p in as_list(r.get("postings")):
            if isinstance(p, dict):
                need(p.get("account") in accounts, "invoices[].postings[].account")
        need(dget(r, "classification", "account") in accounts, "invoices[].classification.account")
        need(dget(r, "source", "load") in loads, "invoices[].source.load")
        for h in as_list(r.get("history")):
            if isinstance(h, dict):
                need(h.get("load") in loads, "invoices[].history[].load")
    for t in recs(out, "bank_transactions"):
        m = t.get("match")
        if isinstance(m, dict):
            for iid in as_list(m.get("invoices")):
                need(iid in inv, "bank_transactions[].match.invoices[]")
            if "account" in m:
                need(m.get("account") in accounts, "bank_transactions[].match.account")
        for did in as_list(t.get("decision_ids")):
            need(did in decs, "bank_transactions[].decision_ids[]")
        need(dget(t, "source", "load") in loads, "bank_transactions[].source.load")
    for d in recs(out, "decisions"):
        for ref in as_list(d.get("references")):
            if not isinstance(ref, dict):
                continue
            if "invoice" in ref:
                need(ref.get("invoice") in inv, "decisions[].references[].invoice")
            if "transaction" in ref:
                need(ref.get("transaction") in tx, "decisions[].references[].transaction")
            if "partner" in ref:
                need(ref.get("partner") in parts, "decisions[].references[].partner")
            if "file" in ref or "row" in ref:
                hit = rows.get((ref.get("file"), ref.get("row")))
                need(hit is not None and ("invoice" not in ref or hit == ref.get("invoice")),
                     "decisions[].references[].file+row")
        option_ids = [o.get("id") for o in as_list(d.get("options")) if isinstance(o, dict)]
        if d.get("suggested_option") is not None:
            need(d.get("suggested_option") in option_ids, "decisions[].suggested_option")
        for oid in option_ids:
            if isinstance(oid, str) and re.fullmatch(r"\d{4}", oid):
                need(oid in accounts, "decisions[].options[].id (account)")
    for p in recs(out, "partners"):
        need(dget(p, "source", "load") in loads, "partners[].source.load")
    for l in as_list(summary.get("loads")):
        if isinstance(l, dict) and "retry_of" in l:
            need(l.get("retry_of") in loads, "summary.loads[].retry_of")
    return [f"{label}: {n} unresolved" for label, n in sorted(problems.items())], checked


def self_check(out, extra_texts, ctx):
    """Leak checks on everything that would be written. Returns (problems, stats).

    - Personal words: every word of every written record string, normalised like the personal
      words (norm_token), must not be a forbidden word. Nothing is exempt.
    - IBAN / VAT runs: within each written string (README included), with faker-made IBANs and
      VAT IDs masked, the digits must not contain an original IBAN / VAT digit run (7+ digits),
      and letters+digits must not contain an original IBAN / VAT ID with 5+ digits. Catches
      spaced, dashed and split forms.
    - E-mails only at example.com / example.org; no IBAN-shaped text the faker did not make
      (record ids masked first); no fake equal to an original value.
    """
    problems = []
    records = list(walk_strings(out))
    # Extra texts (the README) are checked line by line, so counts on different lines never join.
    strings = records + [(f"<{name}>", line) for name, text in extra_texts for line in text.splitlines()]

    hits, paths = Counter(), defaultdict(set)
    checked = 0
    for path, v in records:
        for tok in norm_tokens(v):
            checked += 1
            cat = ctx.forbidden_tokens.get(tok)
            if cat:
                hits[cat] += 1
                paths[cat].add(generic_path(path))

    made = sorted(ctx.fake_ibans | set(ctx.vat.values()), key=len, reverse=True)
    made_rx = re.compile("|".join(re.escape(f) for f in made if len(f) >= MIN_CHECK_LEN)) \
        if any(len(f) >= MIN_CHECK_LEN for f in made) else None
    digits, alnums = [], []
    for _, v in strings:
        m = made_rx.sub(" ", v) if made_rx and any(c.isdigit() for c in v) else v
        digits.append(re.sub(r"\D", "", m))
        alnums.append(re.sub(r"[\W_]+", "", m.casefold()))
    big_d, big_a = "\x00".join(digits), "\x00".join(alnums)
    for runs, parts, big in ((ctx.digit_runs, digits, big_d), (ctx.alnum_runs, alnums, big_a)):
        for run, cat in sorted(runs.items()):
            if run in big:
                hits[cat] += 1
                paths[cat].update(generic_path(strings[i][0]) for i, x in enumerate(parts) if run in x)
    for cat in sorted(hits):
        problems.append(f"original {cat} value found in the output: {hits[cat]} value(s), in "
                        + ", ".join(sorted(paths[cat])))

    clash = Counter(ctx.forbidden[f.casefold()] for f in ctx.fakes if f.casefold() in ctx.forbidden)
    for cat, n in sorted(clash.items()):
        problems.append(f"a fake equals an original {cat} value: {n}")

    fake_rx = re.compile("|".join(re.escape(f) for f in sorted(ctx.fake_ibans, key=len, reverse=True))) \
        if ctx.fake_ibans else None
    bad_mail, bad_iban = Counter(), Counter()
    for path, v in strings:
        for m in EMAIL_LIKE.finditer(v):
            domain = re.sub(r"[^0-9a-z]+$", "", m.group(0).split("@", 1)[1].casefold())
            if not any(domain == d or domain.endswith("." + d) for d in RESERVED_DOMAINS):
                bad_mail[generic_path(path)] += 1
        if _looks_like_iban(v):
            rest = fake_rx.sub(" ", v) if fake_rx else v
            rest = ID_SPAN.sub(" ", rest)
            if _looks_like_iban(rest):
                bad_iban[generic_path(path)] += 1
    for path, n in sorted(bad_mail.items()):
        problems.append(f"e-mail outside {' / '.join(RESERVED_DOMAINS)}: {n} in {path}")
    for path, n in sorted(bad_iban.items()):
        problems.append(f"IBAN-shaped text the faker did not make: {n} in {path}")
    stats = {"tokens": checked, "scrubbed": ctx.tokens_scrubbed, "safe": ctx.safe_count,
             "forbidden": len(ctx.forbidden_tokens), "runs": len(ctx.digit_runs) + len(ctx.alnum_runs)}
    return problems, stats


def _looks_like_iban(text):
    for m in IBAN_LIKE.finditer(text):
        if sum(ch.isdigit() for ch in m.group(0)) >= 10:
            return True
    return False


# --------------------------------------------------------------------------- build and write

def build(data, mode="sample", seed=DEFAULT_SEED, customer_name=None):
    """Pure: (output data, report dict). Nothing is written."""
    ctx = build_context(data, customer_name)
    scrubbed, changes = scrub_all(data, ctx)
    source_counts = {stem: len(recs(data, stem)) for stem in RECORD_FILES}
    coverage = {}
    if mode == "sample":
        chosen, coverage = select_sample(data, seed)
        out = subset(scrubbed, chosen)
        out["summary"] = recompute_summary(out["summary"], out, source_counts, seed)
    else:
        out = scrubbed
    report = {"mode": mode, "seed": seed if mode == "sample" else None, "ctx": ctx,
              "scrubbed": change_counts(out, changes), "coverage": coverage,
              "records": {stem: (1 if stem == "summary" else len(recs(out, stem))) for stem in FILES},
              "decision_types": Counter(d.get("type") for d in recs(out, "decisions")),
              "source_counts": source_counts}
    return out, report


def command_line(mode, seed, out_rel, customer_name):
    parts = ["DATA_DIR=<raw data folder outside the repo>", "python3 -I -B scripts/make_fixtures.py"]
    parts.append("--full" if mode == "full" else f"--sample --seed {seed}")
    parts.append(f"--out {out_rel}")
    if customer_name is not None:
        parts.append(f"--customer-name {json.dumps(customer_name, ensure_ascii=False)}")
    return " ".join(parts)


def render_readme(report, cmd):
    rec = report["records"]
    lines = [
        "# Test fixtures (scrubbed)",
        "",
        "Generated by `scripts/make_fixtures.py` from the engine output. Do not edit by hand; run the",
        "command again. Tests run against these files, never against the raw data.",
        "",
        "## How it was made",
        "",
        "```",
        cmd,
        "```",
        "",
        f"Mode: **{report['mode']}**" + (f", seed {report['seed']}." if report["mode"] == "sample" else "."),
        "",
        "| File | Records |",
        "|---|---|",
    ]
    lines += [f"| `{stem}.json` | {rec[stem]} |" for stem in FILES]
    lines += [
        "",
        "Same six files, same schema and field order as the engine output.",
        "",
        "## What was scrubbed",
        "",
        "Every personal or free-text value was replaced by an obvious fake. The same original always got",
        "the same fake in this run, so joins and mentions across files still line up.",
        "",
        "| Field | Replacement |",
        "|---|---|",
        "| `partners.name`, `invoices.partner_name` | `Customer 001` / `Supplier 001` by partner type, numbered in id order. A partner named in a possible-duplicate decision gets the first partner's fake plus `B`, `C` |",
        "| `partners.contact_person` | `Contact 001` |",
        "| `partners.email` | `customer-001@example.com` (customers), `supplier-001@example.org` (suppliers): reserved domains |",
        f"| `partners.iban`, `bank_transactions.counterparty_iban` | German IBAN with valid check digits and bank code `{FAKE_BANK_CODE}` (no real bank), account number = counter. Same original IBAN, same fake. Empty stays empty |",
        "| `partners.vat_id` | Same shape: country letters kept, digits replaced by a counter, other letters by `X`/`x`, punctuation kept. A malformed VAT ID stays malformed in the same way |",
        "| `partners.city` | `City 01`; null stays null |",
        "| `invoices.description` | `<expense account name>: item 001` when a rule booked that description to an expense account and no model classified it anywhere (the category comes from the classification), otherwise `Item 001` |",
        f"| `invoices.classification.rule` | A rule naming a known value (partner name ...) gets the fakes inside, and any other quoted term becomes `Term 01` unless it is an account name. A rule naming no known value is kept when {MIN_RULE_PARTNERS}+ partners share it, otherwise replaced whole by `Partner-specific rule 01` |",
        "| `bank_transactions.counterparty_name` | The partner's fake when the name is the partner's name (ignoring case, umlauts, punctuation, legal form), else `Counterparty 001` (`Bank 01` for bank fees) |",
        "| `bank_transactions.reference` | Record ids kept exactly; every other word replaced (`Payment`, `and`, `ref`); a reference without ids becomes `Transfer 001`. \"Reference contains the invoice id\" stays as it was |",
        "| `decisions.title`, `question`, `why_suggested`, `options[].label`, `options[].effect` | Rebuilt with the fakes above (descriptions, partner and counterparty names); quoted bank texts and VAT IDs replaced by their scrubbed forms; any other personal word (in any spelling: case, umlaut as ue or dropped, genitive s) replaced by `redacted`, except inside an option text that is the same fixed template in two or more questions about two or more partners; record ids, account numbers and amounts kept |",
        "| Kept texts (`summary.loads[].error`, `classification.model_input`, `fx.rule`, open-items note, `can_see`) | Kept, except that any personal word inside is replaced by `redacted` |",
        "| `summary.customer.users[].name` | Role name plus `(sample)`, for example `Finance Lead (sample)` |",
        "| `summary.customer.name` | Kept (public in the brief) unless `--customer-name` was given |",
        "",
        "Kept as they are: all ids (invoice, partner, decision, transaction, load), accounts, amounts,",
        "dates, currencies, confidences, flags, `decided_by`, `source`, `model_input`, `fx`, loads.",
        "",
        "Values replaced in this output, per field:",
        "",
        "| Field | Values replaced |",
        "|---|---|",
    ]
    lines += [f"| `{k}` | {v} |" for k, v in sorted(report["scrubbed"].items())]
    if report["mode"] == "sample":
        lines += [
            "",
            "## How the sample was chosen",
            "",
            f"Deterministic: the same data and seed give the same files. Every decision type, up to {MAX_PER_TYPE}",
            "per type, and every partner-level decision. Then at least one record of each situation the UI",
            "must handle: invoice per direction, type and currency (EUR, USD with fx, credit note, payable);",
            "per payment status; per VAT rate; per invoice flag; invoices with two versions (corrected, plain",
            "repeat, booked version not the latest); model classifications below and above 0.80; an invoice",
            "with two decisions; overpaid invoices without an overpayment decision; partners with each flag,",
            "per type and country, and one without invoices; transactions per match kind and `decided_by`,",
            "unmatched in and out, fuzzy matches with and without the invoice id in the reference, USD,",
            "empty IBAN. Then every record a chosen record points to (partners of invoices, invoices of",
            "matches and decisions, transactions and partners of decisions, the transaction paying a chosen",
            "invoice), so no reference dangles. All accounts and all loads are kept.",
            "",
            "Decisions in the sample, per type:",
            "",
            "| Type | Decisions |",
            "|---|---|",
        ]
        lines += [f"| `{t}` | {n} |" for t, n in sorted(report["decision_types"].items(), key=lambda kv: str(kv[0]))]
        lines += [
            "",
            "`summary.json` figures (`counts`, `balance_check`, `totals_by_currency_original`,",
            "`open_items_eur_only`) are **recomputed for the sample** with the engine's definitions and are",
            "not the real totals. `duplicate_rows_removed` and `rows_rejected` are copied from the source",
            "(removed rows are not in the data). `summary.fixture` records the mode, seed and source counts.",
        ]
    else:
        lines += ["", "## Full mode", "", "Every record, scrubbed. `summary.json` figures are the engine's own and stay true."]
    lines += [
        "",
        "## Checks that ran before writing",
        "",
        "- No personal word of 4+ letters (from names, contacts, users, cities, e-mails, descriptions, bank texts),",
        "  compared case-, umlaut- and genitive-insensitively word by word, appears in any record. Only words of",
        "  ids, codes, account names, legal forms, the scrubber's own words and template words shared by 3+",
        "  partners are safe.",
        "- No original IBAN or VAT ID digits appear in any string, also when spaced, dashed or split.",
        "- No e-mail address outside example.com / example.org, no IBAN-shaped text the faker did not make.",
        "- Every reference resolves (partners, invoices, transactions, decisions, accounts, loads, file+row).",
        "",
    ]
    return "\n".join(lines)


def write_outputs(folder, out, readme):
    folder.mkdir(parents=True, exist_ok=True)
    payloads = [(f"{stem}.json", json.dumps(out[stem], ensure_ascii=False, indent=2) + "\n") for stem in FILES]
    payloads.append(("README.md", readme))
    for name, text in payloads:
        tmp = folder / f".{name}.tmp"
        tmp.write_text(text, encoding="utf-8")
        os.replace(tmp, folder / name)
    return [name for name, _ in payloads]


def parse_args(argv):
    ap = argparse.ArgumentParser(description="Make scrubbed test fixtures from the engine output (DATA_DIR).")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--sample", dest="mode", action="store_const", const="sample",
                      help="small linked subset (default)")
    mode.add_argument("--full", dest="mode", action="store_const", const="full", help="every record, scrubbed")
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED, help=f"sample seed (default {DEFAULT_SEED})")
    ap.add_argument("--out", default=None, help=f"output folder inside the repo (default {DEFAULT_OUT}/)")
    ap.add_argument("--customer-name", default=None, help="replace summary.customer.name")
    ns = ap.parse_args(argv)
    ns.mode = ns.mode or "sample"
    return ns


def main(argv=None, env=None, stdout=None, stderr=None):
    stdout = stdout or sys.stdout
    stderr = stderr or sys.stderr
    try:
        args = parse_args(sys.argv[1:] if argv is None else argv)
    except SystemExit as e:
        return 2 if e.code else 0
    try:
        if args.customer_name is not None and not args.customer_name.strip():
            raise ConfigError("--customer-name is empty.")
        root = data_dir(os.environ if env is None else env)
        folder = out_dir(args.out)
        data = load_all(root)
    except ConfigError as e:
        stderr.write(f"make_fixtures: {e}\n")
        return 2

    try:
        out_rel = folder.relative_to(REPO_ROOT).as_posix()
    except ValueError:
        out_rel = folder.name
    try:
        out, report = build(data, args.mode, args.seed, args.customer_name)
        cmd = command_line(args.mode, args.seed, out_rel + "/", args.customer_name)
        readme = render_readme(report, cmd)
        integrity, refs_checked = check_integrity(out)
        leaks, leak_stats = self_check(out, [("README.md", readme)], report["ctx"])
    except Exception as e:  # never let a traceback print a data value
        stderr.write(f"make_fixtures: unexpected data shape ({type(e).__name__}); nothing was written.\n")
        return 1
    problems = leaks + integrity
    if problems:
        stderr.write("make_fixtures: refused, nothing was written.\n")
        for p in problems:
            stderr.write(f"  - {p}\n")
        return 1

    names = write_outputs(folder, out, readme)
    w = stdout.write
    w(f"mode: {args.mode}" + (f", seed {args.seed}" if args.mode == "sample" else "") + "\n")
    w("records written: " + ", ".join(f"{stem} {report['records'][stem]}" for stem in FILES) + "\n")
    w("source records: " + ", ".join(f"{k} {v}" for k, v in report["source_counts"].items()) + "\n")
    w("values scrubbed: " + (", ".join(f"{k} {v}" for k, v in sorted(report["scrubbed"].items())) or "none") + "\n")
    if args.mode == "sample":
        w("decisions by type: " + ", ".join(f"{t} {n}" for t, n in sorted(report["decision_types"].items(),
                                                                         key=lambda kv: str(kv[0]))) + "\n")
        cov = report["coverage"]
        missing = sum(1 for v in cov.values() if not v)
        w(f"sample situations: {len(cov)} checked, {len(cov) - missing} found in the data, {missing} not in the data\n")
        for label, n in cov.items():
            w(f"  {label}: {n} group(s)\n")
    w(f"self-check: {leak_stats['tokens']} words checked against {leak_stats['forbidden']} personal words, 0 found; "
      f"{leak_stats['scrubbed']} personal words scrubbed in free and kept texts; "
      f"safe vocabulary {leak_stats['safe']} words; {leak_stats['runs']} IBAN / VAT runs checked, 0 found; "
      "e-mails outside reserved domains 0; unknown IBAN-shaped strings 0: passed\n")
    w(f"integrity: {refs_checked} references checked, 0 unresolved: passed\n")
    w(f"wrote {len(names)} files to {out_rel}/\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
