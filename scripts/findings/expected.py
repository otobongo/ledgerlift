#!/usr/bin/env python3
"""Expected values table from docs/data-findings-checklist.md: expected, summary, recount, MATCH.

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/expected.py

Each row prints the checklist's expected value, the value summary.json states and,
where the record files allow it, an independent recount. MATCH means every
available figure equals the expected one.
"""
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "expected"

EXPECTED_BY_TYPE = {
    "uncertain_classification": 89,
    "unmatched_receipt": 25,
    "rounding_difference": 24,
    "overpayment": 18,
    "unexplained_refund": 8,
    "malformed_vat_id": 2,
    "missing_country": 1,
    "possible_duplicate_partner": 1,
}


def verdict(expected, *found):
    vals = [v for v in found if v is not None]
    if not vals:
        return "NO DATA"
    return "MATCH" if all(v == expected for v in vals) else "MISMATCH"


def show(v, money=False):
    if v is None:
        return "n/a"
    if money:
        return c.fmt(v)
    return c.fmt_int(v) if isinstance(v, int) and not isinstance(v, bool) else str(v)


def count(s, key):
    v = c.get(s, "counts", key)
    return v if isinstance(v, int) and not isinstance(v, bool) else None


def row(r, qid, label, expected, summary_value, recount=None, recount_rule=None, money=False):
    parts = [f"expected {show(expected, money)}", f"summary {show(summary_value, money)}"]
    if recount_rule:
        parts.append(f"recount {show(recount, money)} ({recount_rule})")
    else:
        parts.append("recount not possible")
    parts.append(verdict(expected, summary_value, recount if recount_rule else None))
    r.add(qid, label, " | ".join(parts))


def e1(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    hist = sum(len(c.as_list(i.get("history"))) for i in invs)
    dup, rej = count(s, "duplicate_rows_removed"), count(s, "rows_rejected")
    rec = hist + dup + rej if dup is not None and rej is not None else None
    row(r, "e1", "Invoice rows read", 1877, count(s, "invoice_rows_read"), rec,
        "history entries + summary duplicate_rows_removed + rows_rejected")


def e2(r, data):
    s = c.summary_obj(data, r)
    row(r, "e2", "Duplicate rows removed", 72, count(s, "duplicate_rows_removed"))
    r.missing("e2", "Duplicate rows removed, listed anywhere", "removed rows are only counted in summary.json")


def e3(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    row(r, "e3", "Invoices loaded", 1770, count(s, "invoices_loaded"), len(invs), "records in invoices.json")
    read, dup, rej = count(s, "invoice_rows_read"), count(s, "duplicate_rows_removed"), count(s, "rows_rejected")
    if None not in (read, dup, rej, count(s, "invoices_loaded")):
        r.add("e3", "Gap rows read - duplicates - rejected - loaded",
              f"{read - dup - rej - count(s, 'invoices_loaded')} (see summary.q2 for the explanation)")


def e4(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    corrected = sum(1 for i in invs if any(c.get(h, "status_in_export") == "corrected"
                                           for h in c.as_list(i.get("history"))))
    row(r, "e4", "Invoices corrected in later export", 17, count(s, "invoices_corrected_in_later_export"),
        corrected, "invoices with a history entry status_in_export = corrected")


def e5(r, data):
    s = c.summary_obj(data, r)
    parts = c.records(data, "partners", r)
    row(r, "e5", "Partners loaded", 161, count(s, "partners_loaded"), len(parts), "records in partners.json")


def e6(r, data):
    s = c.summary_obj(data, r)
    bank = c.records(data, "bank_transactions", r)
    matched = sum(1 for t in bank if isinstance(t.get("match"), dict))
    row(r, "e6", "Bank transactions loaded", 1362, count(s, "bank_transactions_loaded"), len(bank),
        "records in bank_transactions.json")
    row(r, "e6", "Bank transactions matched", 1329, count(s, "bank_transactions_matched"), matched,
        "transactions whose match is an object")
    row(r, "e6", "Bank transactions unmatched", 33, None, len(bank) - matched, "transactions whose match is not an object")


def e7(r, data):
    s = c.summary_obj(data, r)
    row(r, "e7", "Rows rejected", 0, count(s, "rows_rejected"))


def e8(r, data):
    s = c.summary_obj(data, r)
    decs = c.records(data, "decisions", r)
    row(r, "e8", "Open decisions", 168, count(s, "open_decisions"),
        sum(1 for d in decs if d.get("status") == "open"), "decisions with status = open")
    r.add("e8", "Decisions in file, any status", f"{len(decs)}; statuses {c.fmt_counter(Counter(d.get('status') for d in decs))}")


def e9(r, data):
    s = c.summary_obj(data, r)
    decs = c.records(data, "decisions", r)
    recount = Counter(d.get("type") for d in decs)
    stated = c.get(s, "counts", "open_decisions_by_type", default={})
    if not isinstance(stated, dict):
        r.odd("summary counts.open_decisions_by_type is not an object")
        stated = {}
    for t, exp in EXPECTED_BY_TYPE.items():
        sv = stated.get(t)
        row(r, "e9", f"Decisions of type {t}", exp, sv if isinstance(sv, int) else None, recount.get(t, 0),
            "decisions.json records of this type")
    others = {k for k in set(recount) | set(stated) if k not in EXPECTED_BY_TYPE}
    r.add("e9", "Decision types not in the checklist", f"{len(others)}" + (f" ({c.fmt_counter(Counter({k: recount.get(k, 0) for k in others}))})" if others else ""))


def e10(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    deb, cred, bad = Decimal("0"), Decimal("0"), 0
    for i in invs:
        for p in c.as_list(i.get("postings")):
            d, k = c.dec(c.get(p, "debit")), c.dec(c.get(p, "credit"))
            if d is None or k is None:
                bad += 1
                continue
            deb += d
            cred += k
    if bad:
        r.odd("posting lines with a missing or non-numeric debit/credit")
    exp = Decimal("24929183.08")
    row(r, "e10", "Balance check debits EUR", exp, c.dec(c.get(s, "balance_check", "debits_eur")), deb,
        "sum of all postings[].debit", money=True)
    row(r, "e10", "Balance check credits EUR", exp, c.dec(c.get(s, "balance_check", "credits_eur")), cred,
        "sum of all postings[].credit", money=True)
    r.add("e10", "Balance check balanced flag", c.code(c.get(s, "balance_check", "balanced")))


def e11(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    all_open = {"receivable": Decimal("0"), "payable": Decimal("0")}
    for i in invs:
        m = c.money(c.get(i, "payment", "open"))
        if m and m[1] == "EUR" and i.get("direction") in all_open:
            all_open[i["direction"]] += m[0]
    row(r, "e11", "Open receivables EUR only", Decimal("5216558.36"),
        c.dec(c.get(s, "open_items_eur_only", "receivables")), all_open["receivable"],
        "sum of payment.open in EUR, direction receivable, all types and statuses", money=True)
    row(r, "e11", "Open payables EUR only", Decimal("999978.99"),
        c.dec(c.get(s, "open_items_eur_only", "payables")), all_open["payable"],
        "sum of payment.open in EUR, direction payable, all types and statuses", money=True)
    r.add("e11", "Variants of the recount", "see extra.n6 (open items by direction, type, status and currency)")


def e12(r, data):
    s = c.summary_obj(data, r)
    loads = [x for x in c.as_list(s.get("loads")) if isinstance(x, dict)]
    by = {x.get("id"): x for x in loads}
    l3, l4 = by.get("load-03", {}), by.get("load-04", {})
    ok3 = (l3.get("status") == "failed" and l3.get("failed_step") == "reconcile"
           and l3.get("rows_processed_before_failure") == 811)
    ok4 = l4.get("retry_of") == "load-03" and l4.get("status") == "succeeded"
    r.add("e12", "load-03 status / failed_step / rows before failure",
          f"{c.code(l3.get('status'))} / {c.code(l3.get('failed_step'))} / {c.code(l3.get('rows_processed_before_failure'))} | expected failed / reconcile / 811 | {'MATCH' if ok3 else 'MISMATCH'}")
    r.add("e12", "load-04 retry_of / status",
          f"{c.code(l4.get('retry_of'))} / {c.code(l4.get('status'))} | expected load-03 / succeeded | {'MATCH' if ok4 else 'MISMATCH'}")
    hits = 0
    for stem in ("invoices", "bank_transactions", "partners"):
        for rec in c.records(data, stem):
            if c.get(rec, "source", "load") == "load-03":
                hits += 1
            hits += sum(1 for h in c.as_list(rec.get("history")) if c.get(h, "load") == "load-03")
    r.add("e12", "Records or history entries from load-03 (nothing booked)",
          f"{hits} | expected 0 | {'MATCH' if hits == 0 else 'MISMATCH'}")


QUESTIONS = [
    ("e1", "Invoice rows read", e1),
    ("e2", "Duplicate rows removed", e2),
    ("e3", "Invoices loaded", e3),
    ("e4", "Invoices corrected in later export", e4),
    ("e5", "Partners loaded", e5),
    ("e6", "Bank transactions loaded / matched", e6),
    ("e7", "Rows rejected", e7),
    ("e8", "Open decisions", e8),
    ("e9", "Decisions by type", e9),
    ("e10", "Balance check", e10),
    ("e11", "Open items EUR only", e11),
    ("e12", "Loads", e12),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("Expected values", report)]))
