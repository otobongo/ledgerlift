#!/usr/bin/env python3
"""Checklist questions on bank_transactions.json (q1-q4).

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/bank.py
"""
import sys
from collections import Counter, defaultdict
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "bank"


def _bank(data, r):
    return c.records(data, "bank_transactions", r)


def _in_out(txs, r):
    inn, out = c.Sums(), c.Sums()
    for t in txs:
        m = c.money(t.get("amount"))
        if m is None:
            r.odd("transactions without a numeric amount")
            continue
        (inn if m[0] > 0 else out).add(*m)
    return inn, out


def q1(r, data):
    bank = _bank(data, r)
    un = [t for t in bank if not isinstance(t.get("match"), dict)]
    r.add("q1", "Unmatched transactions", len(un))
    inn, out = _in_out(un, r)
    r.add("q1", "Unmatched money in (amount > 0) per currency (count)", str(inn))
    r.add("q1", "Unmatched money out (amount <= 0) per currency (count)", str(out))
    with_dec = sum(1 for t in un if c.as_list(t.get("decision_ids")))
    r.add("q1", "Unmatched with a decision id", f"{with_dec} of {len(un)}")
    dec_type = {d.get("id"): d.get("type") for d in c.records(data, "decisions", r)}
    types = Counter(dec_type.get(did, "not_in_decisions_json") for t in un for did in c.as_list(t.get("decision_ids")))
    r.add("q1", "Decision types on unmatched transactions", c.fmt_counter(types))
    links = c.decision_links(data)
    dec_tx = set()
    for did, l in links.items():
        if dec_type.get(did) in ("unmatched_receipt", "unexplained_refund"):
            dec_tx |= l["transactions"]
    r.add("q1", "Unmatched vs transactions of unmatched_receipt + unexplained_refund decisions",
          c.set_compare(c.str_ids(un), dec_tx, "unmatched", "decision"))
    r.add("q1", "Matched transactions carrying a decision id",
          sum(1 for t in bank if isinstance(t.get("match"), dict) and c.as_list(t.get("decision_ids"))))
    inn_all, out_all = _in_out(bank, r)
    r.add("q1", "All transactions in / out per currency (count)", f"in {inn_all} | out {out_all}")
    empty_iban = Counter(c.get(t, "amount", "currency") for t in bank if not t.get("counterparty_iban"))
    r.add("q1", "Transactions with an empty counterparty IBAN, by currency", c.fmt_counter(empty_iban))


def q2(r, data):
    bank = _bank(data, r)
    matched = [t for t in bank if isinstance(t.get("match"), dict)]
    low = []
    grid = defaultdict(Counter)
    for t in matched:
        conf = c.get(t, "match", "confidence")
        b = c.conf_band(conf)
        if b is None:
            r.odd("matches without a numeric confidence")
            continue
        grid[f"{c.code(c.get(t, 'match', 'decided_by'))}/{c.code(c.get(t, 'match', 'kind'))}"][b] += 1
        if conf < 0.8:
            low.append(t)
    inn, out = _in_out(low, r)
    r.add("q2", "Matches below 0.80", len(low))
    r.add("q2", "Below 0.80 in / out per currency (count)", f"in {inn} | out {out}")
    confs = [c.get(t, "match", "confidence") for t in matched]
    r.add("q2", "Match confidence overall", c.minmax([x for x in confs if c.conf_band(x) is not None]))
    for key in sorted(grid):
        r.add("q2", f"decided_by/kind {key} ({c.CONF_RULE})", c.fmt_counter(grid[key], order=c.CONF_BANDS, codes=False))


def q3(r, data):
    bank = _bank(data, r)
    matched = [t for t in bank if isinstance(t.get("match"), dict)]
    mkeys = Counter(k for t in matched for k in t["match"])
    r.add("q3", "Fields on match objects", c.fmt_counter(mkeys))
    tkeys = Counter(k for t in bank for k in t)
    r.add("q3", "Fields on transactions", c.fmt_counter(tkeys))
    alt = [k for k in set(mkeys) | set(tkeys)
           if any(w in str(k).lower() for w in ("runner", "candidate", "alternative", "second", "score"))]
    if alt:
        r.add("q3", "Runner-up or candidate fields", ", ".join(c.code(k) for k in sorted(alt)))
    else:
        r.missing("q3", "Runner-up match", "no runner-up, candidate or alternative field on transactions or matches")
    hit = defaultdict(Counter)
    for t in matched:
        ref = str(t.get("reference") or "")
        invs = [x for x in c.as_list(c.get(t, "match", "invoices")) if isinstance(x, str)]
        if not ref:
            res = "no reference"
        elif not invs:
            res = "no matched invoice"
        elif any(x in ref for x in invs):
            res = "reference contains a matched invoice id"
        else:
            res = "reference does not contain a matched invoice id"
        hit[c.code(c.get(t, "match", "decided_by"))][res] += 1
    for who in sorted(hit):
        r.add("q3", f"decided_by {who}: transaction reference vs matched invoice ids", c.fmt_counter(hit[who], codes=False))
    r.add("q3", "Rule", "the reference text is only searched for the matched invoice ids, never printed")


def q4(r, data):
    bank = _bank(data, r)
    inv_ids = c.str_ids(c.records(data, "invoices", r))
    matched = [t for t in bank if isinstance(t.get("match"), dict)]
    per_kind = defaultdict(Counter)
    paid_by = defaultdict(list)
    unresolved = 0
    for t in matched:
        invs = [x for x in c.as_list(c.get(t, "match", "invoices")) if isinstance(x, str)]
        n = len(invs)
        per_kind[c.code(c.get(t, "match", "kind"))]["0" if n == 0 else "1" if n == 1 else "2" if n == 2 else "3+"] += 1
        for x in invs:
            paid_by[x].append(c.get(t, "match", "kind"))
            unresolved += x not in inv_ids
    for kind in sorted(per_kind):
        r.add("q4", f"Kind {kind}: transactions by number of matched invoices", c.fmt_counter(per_kind[kind], order=("0", "1", "2", "3+"), codes=False))
    r.add("q4", "Transactions matched to more than one invoice",
          sum(1 for t in matched if len(c.as_list(c.get(t, "match", "invoices"))) > 1))
    dist = Counter(len(v) for v in paid_by.values())
    r.add("q4", "Invoices by number of matching transactions (transactions: invoices)", c.fmt_counter(dist, codes=False))
    multi = {k: v for k, v in paid_by.items() if len(v) > 1}
    r.add("q4", "Invoices matched by several transactions", len(multi))
    r.add("q4", "Kind combinations on those invoices",
          c.fmt_counter(Counter(" + ".join(sorted(c.code(x) for x in v)) for v in multi.values()), codes=False))
    r.add("q4", "Matched invoice ids not in invoices.json", unresolved)
    acc = Counter(c.get(t, "match", "account") for t in matched if c.get(t, "match", "account") is not None)
    r.add("q4", "match.account values", c.fmt_counter(acc))
    status = Counter(c.get(i, "payment", "status") for i in c.records(data, "invoices") if i.get("id") in paid_by)
    r.add("q4", "payment.status of invoices that have a match", c.fmt_counter(status))
    status_none = Counter(c.get(i, "payment", "status") for i in c.records(data, "invoices") if i.get("id") not in paid_by)
    r.add("q4", "payment.status of invoices with no match", c.fmt_counter(status_none))


QUESTIONS = [
    ("q1", "The unmatched transactions", q1),
    ("q2", "Matches below 0.80", q2),
    ("q3", "Runner-up match or matching reference", q3),
    ("q4", "One-to-many matches", q4),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("bank_transactions.json", report)]))
