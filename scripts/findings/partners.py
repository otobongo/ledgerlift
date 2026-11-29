#!/usr/bin/env python3
"""Checklist questions on partners.json (q1-q3), plus personal-data field counts (x1).

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/partners.py
"""
import re
import sys
from collections import Counter
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "partners"
VAT_ID_FORMAT = re.compile(r"^[A-Z]{2}[A-Z0-9]{8,12}$")
COUNTRY = re.compile(r"^[A-Z]{2}$")


def _parts(data, r):
    return c.records(data, "partners", r)


def _first_letter(pid):
    if not isinstance(pid, str) or not pid:
        return "(none)"
    ch = pid[0]
    return ch if ch.isalpha() and ch.isupper() else "(other)"


def _country(v):
    if v is None or v == "":
        return "(missing)"
    return v if isinstance(v, str) and COUNTRY.match(v) else "shape:" + c.mask(str(v))


def q1(r, data):
    parts = _parts(data, r)
    s = c.summary_obj(data, r)
    combo = Counter(f"{_first_letter(p.get('id'))}/{c.code(p.get('type'))}" for p in parts)
    r.add("q1", "Partners", len(parts))
    r.add("q1", "By id first letter / type", c.fmt_counter(combo, codes=False))
    r.add("q1", "Summary partners_loaded", c.code(c.get(s, "counts", "partners_loaded")))
    ids = [p.get("id") for p in parts]
    r.add("q1", "Repeated partner ids", sum(n - 1 for n in Counter(ids).values() if n > 1))
    used = {i.get("partner_id") for i in c.records(data, "invoices", r)}
    pid = c.str_ids(parts)
    r.add("q1", "Partners used by invoices vs partners in file", c.set_compare(used, pid, "used by invoices", "in partners.json"))
    unused = Counter(c.code(p.get("type")) for p in parts if p.get("id") not in used)
    r.add("q1", "Partners with no invoice, by type", c.fmt_counter(unused, codes=False))
    dir_by_type = Counter()
    by = c.by_id(parts)
    for i in c.records(data, "invoices"):
        dir_by_type[f"{c.code(c.get(by.get(i.get('partner_id')), 'type'))}:{c.code(i.get('direction'))}"] += 1
    r.add("q1", "Invoices by partner type and direction", c.fmt_counter(dir_by_type, codes=False))
    r.add("q1", "By country and type",
          c.fmt_counter(Counter(f"{_country(p.get('country'))}/{c.code(p.get('type'))}" for p in parts), codes=False))


def q2(r, data):
    parts = _parts(data, r)
    flags = Counter(f for p in parts for f in c.as_list(p.get("flags")))
    r.add("q2", "Flags", c.fmt_counter(flags))
    r.add("q2", "Partners by number of flags", c.fmt_counter(Counter(len(c.as_list(p.get("flags"))) for p in parts), codes=False))
    combos = Counter(" + ".join(sorted(c.code(f) for f in c.as_list(p.get("flags")))) for p in parts if len(c.as_list(p.get("flags"))) > 1)
    r.add("q2", "Flag combinations on partners with more than one flag", c.fmt_counter(combos, codes=False))
    dup = [p for p in parts if "possible_duplicate" in c.as_list(p.get("flags"))]
    same_type = len({p.get("type") for p in dup}) == 1 if dup else False
    r.add("q2", "possible_duplicate partners / all of one type", f"{len(dup)} / {c.yes_no(same_type)}")


def _dec_partners(data, r, dtype):
    links = c.decision_links(data)
    out = set()
    n = 0
    for d in c.records(data, "decisions", r):
        if d.get("type") == dtype:
            n += 1
            out |= links.get(d.get("id"), {}).get("partners", set())
    return n, out


def q3(r, data):
    parts = _parts(data, r)
    no_country = {p.get("id") for p in parts if not p.get("country")}
    flag_country = {p.get("id") for p in parts if "missing_country" in c.as_list(p.get("flags"))}
    n, dec_country = _dec_partners(data, r, "missing_country")
    r.add("q3", "Partners without a country", len(no_country))
    r.add("q3", "No country vs missing_country flag", c.set_compare(no_country, flag_country, "no country", "flag"))
    r.add("q3", f"No country vs partners of missing_country decisions ({n} decisions)",
          c.set_compare(no_country, dec_country, "no country", "decision"))
    bad_format = {p.get("id") for p in parts if not (isinstance(p.get("vat_id"), str) and VAT_ID_FORMAT.match(p["vat_id"]))}
    flag_vat = {p.get("id") for p in parts if "malformed_vat_id" in c.as_list(p.get("flags"))}
    n, dec_vat = _dec_partners(data, r, "malformed_vat_id")
    r.add("q3", "VAT ID format rule", "two capital letters then 8-12 letters or digits, no spaces")
    r.add("q3", "VAT IDs failing the format rule / empty or missing",
          f"{len(bad_format)} / {sum(1 for p in parts if not p.get('vat_id'))}")
    r.add("q3", "Format failures vs malformed_vat_id flag", c.set_compare(bad_format, flag_vat, "format rule", "flag"))
    r.add("q3", f"malformed_vat_id flag vs partners of malformed_vat_id decisions ({n} decisions)",
          c.set_compare(flag_vat, dec_vat, "flag", "decision"))
    prefix_vs_country = sum(1 for p in parts if isinstance(p.get("vat_id"), str) and len(p["vat_id"]) >= 2
                            and isinstance(p.get("country"), str) and p["vat_id"][:2] != p["country"]
                            and p["vat_id"][:2].isalpha())
    r.add("q3", "VAT ID country prefix differs from country field", prefix_vs_country)
    dup_flag = {p.get("id") for p in parts if "possible_duplicate" in c.as_list(p.get("flags"))}
    n, dec_dup = _dec_partners(data, r, "possible_duplicate_partner")
    r.add("q3", f"possible_duplicate flag vs partners of possible_duplicate_partner decisions ({n} decisions)",
          c.set_compare(dup_flag, dec_dup, "flag", "decision"))


def x1(r, data):
    parts = _parts(data, r)
    for k in ("name", "contact_person", "email", "iban", "city", "vat_id", "country"):
        filled = sum(1 for p in parts if p.get(k) not in (None, ""))
        r.add("x1", f"Partners with {k} filled (never printed)", f"{filled} of {len(parts)}")


QUESTIONS = [
    ("q1", "Customers and suppliers", q1),
    ("q2", "Flags", q2),
    ("q3", "Missing country and malformed VAT IDs", q3),
    ("x1", "Personal-data fields present (for masking by role)", x1),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("partners.json", report)]))
