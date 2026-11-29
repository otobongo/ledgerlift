#!/usr/bin/env python3
"""Checklist questions on summary.json (q1-q3), plus loads, totals and customer codes (x1-x4).

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/summary.py
"""
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "summary"
ZERO = Decimal("0")


def q1(r, data):
    s = c.summary_obj(data, r)
    bc = s.get("balance_check")
    if not isinstance(bc, dict):
        r.missing("q1", "Balance check", "summary.balance_check is missing")
        return
    r.add("q1", "Balance check fields", ", ".join(f"{c.code(k)} ({type(v).__name__})" for k, v in sorted(bc.items())))
    r.add("q1", "Balance check as stated",
          f"balanced {c.code(bc.get('balanced'))}, debits_eur {c.fmt(c.dec(bc.get('debits_eur')))}, "
          f"credits_eur {c.fmt(c.dec(bc.get('credits_eur')))}")
    invs = c.records(data, "invoices", r)
    deb = cred = deb_abs = cred_abs = ZERO
    lines = neg_d = neg_c = both = neither = bad = 0
    for i in invs:
        for p in c.as_list(i.get("postings")):
            d, k = c.dec(c.get(p, "debit")), c.dec(c.get(p, "credit"))
            lines += 1
            if d is None or k is None:
                bad += 1
                continue
            deb, cred = deb + d, cred + k
            deb_abs, cred_abs = deb_abs + abs(d), cred_abs + abs(k)
            neg_d += d < 0
            neg_c += k < 0
            both += d != 0 and k != 0
            neither += d == 0 and k == 0
    if bad:
        r.odd("posting lines with a missing or non-numeric debit/credit")
    r.add("q1", "Recount over all invoice postings (signed)",
          f"{c.fmt_int(lines)} lines, debits {c.fmt(deb)}, credits {c.fmt(cred)}, equal {c.yes_no(deb == cred)}")
    r.add("q1", "Recount over all invoice postings (absolute values)",
          f"debits {c.fmt(deb_abs)}, credits {c.fmt(cred_abs)}")
    sd, sc = c.dec(bc.get("debits_eur")), c.dec(bc.get("credits_eur"))
    r.add("q1", "Stated totals equal signed recount",
          f"debits {c.yes_no(sd == deb)}, credits {c.yes_no(sc == cred)}")
    r.add("q1", "Stated totals equal absolute recount",
          f"debits {c.yes_no(sd == deb_abs)}, credits {c.yes_no(sc == cred_abs)}")
    r.add("q1", "Posting lines: negative debit / negative credit / both sides non-zero / both zero",
          f"{neg_d} / {neg_c} / {both} / {neither}")
    r.add("q1", "Rule", "the check is read as: sum of every postings[].debit vs every postings[].credit across invoices.json; bank fees and bank postings are not in any postings list")


def q2(r, data):
    s = c.summary_obj(data, r)
    invs = c.records(data, "invoices", r)
    cnt = c.get(s, "counts")
    if not isinstance(cnt, dict):
        r.odd("summary.counts missing or not an object")
        cnt = {}
    read, dup = cnt.get("invoice_rows_read"), cnt.get("duplicate_rows_removed")
    rej, loaded = cnt.get("rows_rejected"), cnt.get("invoices_loaded")
    if not all(isinstance(x, int) for x in (read, dup, rej, loaded)):
        r.odd("summary counts for rows read/removed/rejected/loaded not all integers")
        read = dup = rej = loaded = None
    hist_total = 0
    extra_versions = 0
    multi = 0
    patterns = Counter()
    multi_corrected = Counter()
    for i in invs:
        h = [x for x in c.as_list(i.get("history")) if isinstance(x, dict)]
        hist_total += len(h)
        extra_versions += max(0, len(h) - 1)
        if len(h) > 1:
            multi += 1
            patterns[">".join(c.code(x.get("load")) for x in h)] += 1
            multi_corrected["with a corrected entry" if any(x.get("status_in_export") == "corrected" for x in h)
                            else "without a corrected entry"] += 1
    if read is not None:
        after = read - dup - rej
        r.add("q2", "Rows read - duplicates removed - rejected", c.fmt_int(after))
        r.add("q2", "Invoices loaded (summary) / records in invoices.json", f"{c.fmt_int(loaded)} / {c.fmt_int(len(invs))}")
        r.add("q2", "Gap (rows after de-duplication - invoices loaded)", c.fmt_int(after - loaded))
        r.add("q2", "History entries / extra versions (entries beyond one per invoice)",
              f"{c.fmt_int(hist_total)} / {c.fmt_int(extra_versions)}")
        r.add("q2", "Rows after de-duplication equal history entries", c.yes_no(after == hist_total))
        r.add("q2", "Gap equals extra versions", c.yes_no(after - loaded == extra_versions))
    r.add("q2", "Invoices with more than one history version", c.fmt_int(multi))
    r.add("q2", "Multi-version invoices by corrected flag", c.fmt_counter(multi_corrected, codes=False))
    r.add("q2", "Multi-version invoices by load sequence", c.fmt_counter(patterns, codes=False))
    r.add("q2", "Summary invoices_corrected_in_later_export", c.code(cnt.get("invoices_corrected_in_later_export")))
    # Where the removed rows were: per source file, row numbers that no history entry uses.
    rows_by_file = {}
    for i in invs:
        for h in c.as_list(i.get("history")):
            if isinstance(h, dict) and isinstance(h.get("row"), int):
                rows_by_file.setdefault(c.system_text(h.get("file")), []).append(h["row"])
    for f, rows in sorted(rows_by_file.items()):
        distinct = set(rows)
        lo, hi = min(rows), max(rows)
        gaps = len(set(range(2, hi + 1)) - distinct)
        r.add("q2", f"History rows in file '{f}'",
              f"{len(rows)} entries, {len(distinct)} distinct rows, min row {lo}, max row {hi}, "
              f"unused row numbers between 2 and max {gaps}")
    used = set()
    for i in invs:
        for h in c.as_list(i.get("history")):
            if isinstance(h, dict):
                used.add((h.get("file"), h.get("row")))
    refs = [(c.get(x, "file"), c.get(x, "row")) for d in c.records(data, "decisions")
            for x in c.as_list(d.get("references")) if isinstance(x, dict) and "row" in x]
    r.add("q2", "Decision (file,row) references to rows no history entry uses",
          f"{sum(1 for x in refs if x not in used)} of {len(refs)}")
    r.add("q2", "Rule", "the gap is explained if it equals the extra history versions (re-exported invoices kept as one record)")


def q3(r, data):
    s = c.summary_obj(data, r)
    users = [u for u in c.as_list(c.get(s, "customer", "users")) if isinstance(u, dict)]
    if not users:
        r.missing("q3", "Users", "summary.customer.users is empty or missing")
        return
    r.add("q3", "Users", len(users))
    r.add("q3", "Fields on user objects", c.fmt_counter(Counter(k for u in users for k in u)))
    for u in sorted(users, key=lambda u: str(u.get("role"))):
        r.add("q3", f"Role {c.code(u.get('role'))}", f"can_see '{c.system_text(u.get('can_see'))}'")
    r.add("q3", "Users without a role / without can_see",
          f"{sum(1 for u in users if not u.get('role'))} / {sum(1 for u in users if not u.get('can_see'))}")


def x1(r, data):
    s = c.summary_obj(data, r)
    loads = [x for x in c.as_list(s.get("loads")) if isinstance(x, dict)]
    r.add("x1", "Loads", len(loads))
    text_keys = ("file", "error", "started_at", "finished_at")
    for ld in loads:
        parts = []
        for k in ("kind", "file", "status", "failed_step", "error", "retry_of",
                  "rows_processed_before_failure", "started_at", "finished_at"):
            if k in ld:
                v = c.system_text(ld[k]) if k in text_keys else c.code(ld[k])
                parts.append(f"{k}={v}")
        others = sorted(set(ld) - {"id", "kind", "file", "status", "failed_step", "error", "retry_of",
                                   "rows_processed_before_failure", "started_at", "finished_at"})
        if others:
            parts.append("other fields: " + ", ".join(c.code(k) for k in others))
        r.add("x1", f"Load {c.code(ld.get('id'))}", "; ".join(parts))


def x2(r, data):
    s = c.summary_obj(data, r)
    stated = s.get("totals_by_currency_original")
    if not isinstance(stated, dict):
        r.missing("x2", "Totals by currency (original)", "summary.totals_by_currency_original missing")
        return
    recount = {}
    for i in c.records(data, "invoices", r):
        m = c.money(c.get(i, "original", "gross"))
        if m is None:
            r.odd("invoices without a numeric original.gross")
            continue
        key = f"{i.get('direction')}:{i.get('type')}:{m[1]}"
        recount[key] = recount.get(key, ZERO) + m[0]
    for key in sorted(set(stated) | set(recount)):
        sv = c.dec(stated.get(key))
        rv = recount.get(key)
        r.add("x2", f"Total original gross {':'.join(c.code(p) for p in str(key).split(':'))}",
              f"summary {c.fmt(sv) if sv is not None else 'absent'} | recount {c.fmt(rv) if rv is not None else 'absent'} | "
              f"{'MATCH' if sv is not None and sv == rv else 'MISMATCH'}")
    r.add("x2", "Rule", "recount = sum of original.gross.amount grouped by direction:type:currency")


def x3(r, data):
    s = c.summary_obj(data, r)
    cust = s.get("customer") if isinstance(s.get("customer"), dict) else {}
    r.add("x3", "Customer fields", ", ".join(c.code(k) for k in sorted(cust)) or "none")
    r.add("x3", "Base currency / chart of accounts / migration started",
          f"{c.code(cust.get('base_currency'))} / {c.code(cust.get('chart_of_accounts'))} / "
          f"{c.date_text(cust.get('migration_started'))}")
    r.add("x3", "Top-level summary fields", ", ".join(c.code(k) for k in sorted(s)))
    counts = s.get("counts") if isinstance(s.get("counts"), dict) else {}
    r.add("x3", "Count fields", ", ".join(f"{c.code(k)}={c.code(v)}" for k, v in sorted(counts.items())
                                          if not isinstance(v, dict)))


def x4(r, data):
    s = c.summary_obj(data, r)
    oi = s.get("open_items_eur_only")
    if not isinstance(oi, dict):
        r.missing("x4", "Open items note", "summary.open_items_eur_only missing")
        return
    r.add("x4", "Open items EUR only: note", f"'{c.system_text(oi.get('note'))}'")
    r.add("x4", "Open items EUR only: receivables / payables",
          f"{c.fmt(c.dec(oi.get('receivables')))} / {c.fmt(c.dec(oi.get('payables')))}")


QUESTIONS = [
    ("q1", "What the balance check compares", q1),
    ("q2", "The 35-invoice gap", q2),
    ("q3", "Roles and can_see", q3),
    ("x1", "The four loads", x1),
    ("x2", "Totals by currency (original)", x2),
    ("x3", "Customer codes and count fields", x3),
    ("x4", "Open items note", x4),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("summary.json", report)]))
