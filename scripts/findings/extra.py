#!/usr/bin/env python3
"""Questions from the end of profile/NOTES.md not covered by the checklist modules.

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/extra.py

Ids: nN = NOTES question N; oN = an "Open" point from the NOTES body.
"""
import sys
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "extra"
ZERO = Decimal("0")
AGE_BANDS = ((0, "not yet due"), (30, "1-30 d"), (60, "31-60 d"), (90, "61-90 d"), (180, "91-180 d"), (None, ">180 d"))


def where(r, data):
    r.add("map", "NOTES questions answered elsewhere",
          "1 loads -> summary.x1; 2 re-exported invoices -> invoices.q4 and summary.q2; 3 decisions by type -> decisions.q2; "
          "4 model confidence bands -> invoices.q3; 5 fuzzy bank matches -> bank.q2; 7 postings negatives -> invoices.q8, "
          "missing accounts -> accounts.q1; 9 can_see -> summary.q3, fx.rule -> invoices.q6, open-items note -> summary.x4")


def n6(r, data):
    invs = c.records(data, "invoices", r)
    s = c.summary_obj(data, r)
    by_dir = defaultdict(c.Sums)
    by_dts = defaultdict(c.Sums)
    for i in invs:
        m = c.money(c.get(i, "payment", "open"))
        if m is None:
            r.odd("invoices without a numeric payment.open")
            continue
        if m[0] == 0:
            continue
        by_dir[c.code(i.get("direction"))].add(*m)
        by_dts[f"{c.code(i.get('direction'))}/{c.code(i.get('type'))}/{c.code(c.get(i, 'payment', 'status'))}"].add(*m)
    for k in sorted(by_dir):
        r.add("n6", f"Open items {k} per currency (count of invoices with open != 0)", str(by_dir[k]))
    for k in sorted(by_dts):
        r.add("n6", f"Open items {k} per currency (count)", str(by_dts[k]))
    # Which reading of payment.open gives the summary's EUR-only figures?
    for direction, key in (("receivable", "receivables"), ("payable", "payables")):
        stated = c.dec(c.get(s, "open_items_eur_only", key))
        variants = {"all types and statuses": ZERO, "invoices only": ZERO,
                    "invoices minus credit notes": ZERO, "excluding status open_credit": ZERO}
        for i in invs:
            m = c.money(c.get(i, "payment", "open"))
            if not m or m[1] != "EUR" or i.get("direction") != direction:
                continue
            cn = i.get("type") == "credit_note"
            variants["all types and statuses"] += m[0]
            if not cn:
                variants["invoices only"] += m[0]
            variants["invoices minus credit notes"] += -m[0] if cn else m[0]
            if c.get(i, "payment", "status") != "open_credit":
                variants["excluding status open_credit"] += m[0]
        same = [name for name, v in variants.items() if v == stated]
        r.add("n6", f"EUR {key}: summary {c.fmt(stated)}; recount variants",
              "; ".join(f"{name} {c.fmt(v)}" for name, v in variants.items())
              + f" | variants equal to summary: {', '.join(same) if same else 'none'}")


def n8(r, data):
    invs = c.records(data, "invoices", r)
    s = c.summary_obj(data, r)
    by_status = defaultdict(list)
    for i in invs:
        d = c.to_date(i.get("due_date"))
        if d is None:
            r.odd("invoices without a valid due_date")
            continue
        by_status[c.get(i, "payment", "status")].append(d)
    for st in sorted(by_status, key=str):
        r.add("n8", f"due_date range for payment.status {c.code(st)}", c.minmax(by_status[st]) + f" ({len(by_status[st])})")
    cands = {}
    ms = c.to_date(c.get(s, "customer", "migration_started"))
    if ms:
        cands["customer.migration_started"] = ms
    fins = [c.to_date(ld.get("finished_at")) for ld in c.as_list(s.get("loads")) if isinstance(ld, dict)]
    fins = [x for x in fins if x]
    if fins:
        cands["latest load finished_at"] = max(fins)
    dates = [c.to_date(i.get("date")) for i in invs]
    dates = [x for x in dates if x]
    if dates:
        cands["latest invoice date"] = max(dates)
    bank = c.records(data, "bank_transactions", r)
    for k in ("booking_date", "value_date"):
        bd = [c.to_date(t.get(k)) for t in bank]
        bd = [x for x in bd if x]
        if bd:
            cands[f"latest bank {k}"] = max(bd)
    overdue = by_status.get("overdue", [])
    open_unpaid = [c.to_date(i.get("due_date")) for i in invs if c.get(i, "payment", "status") in ("open", "partially_paid")]
    open_unpaid = [x for x in open_unpaid if x]
    for name, ref in cands.items():
        r.add("n8", f"Candidate reference date {name}",
              f"{ref}; overdue with due_date on/after it {sum(1 for d in overdue if d >= ref)}; "
              f"open/partially_paid with due_date before it {sum(1 for d in open_unpaid if d < ref)}")
    if overdue and open_unpaid:
        r.add("n8", "Latest overdue due_date / earliest open or partially_paid due_date",
              f"{max(overdue)} / {min(open_unpaid)} (a cut-off between them is consistent: {c.yes_no(max(overdue) < min(open_unpaid))})")
    ref = cands.get("customer.migration_started") or cands.get("latest load finished_at")
    if ref is None:
        r.missing("n8", "Overdue by age band", "no reference date found")
        return
    rule = "customer.migration_started" if "customer.migration_started" in cands else "latest load finished_at"
    bands = defaultdict(c.Sums)
    for i in invs:
        if c.get(i, "payment", "status") != "overdue":
            continue
        d = c.to_date(i.get("due_date"))
        m = c.money(c.get(i, "payment", "open"))
        if d is None or m is None:
            continue
        age = (ref - d).days
        label = next(lab for lim, lab in AGE_BANDS if lim is None or age <= lim)
        bands[f"{c.code(i.get('direction'))} {label}"].add(*m)
    r.add("n8", "Age band rule", f"days from due_date to {rule} ({ref}); bands {', '.join(l for _, l in AGE_BANDS)}")
    for k in sorted(bands):
        r.add("n8", f"Overdue open amount {k} per currency (count)", str(bands[k]))


def n9(r, data):
    invs = c.records(data, "invoices", r)
    texts = Counter(c.system_text(c.get(i, "classification", "model_input")) for i in invs
                    if c.get(i, "classification", "model_input") is not None)
    if not texts:
        r.missing("n9", "classification.model_input", "no invoice carries model_input")
    for t, n in sorted(texts.items()):
        r.add("n9", "classification.model_input text (count)", f"'{t}' ({n})")
    rules = {c.get(i, "classification", "rule") for i in invs if c.get(i, "classification", "rule") is not None}
    r.add("n9", "classification.rule distinct texts (not printed, may name partners)", len(rules))


def n10(r, data):
    invs = c.records(data, "invoices", r)
    parts = c.by_id(c.records(data, "partners", r))
    rate_dir = Counter(f"{c.code(c.get(i, 'original', 'vat_rate_percent'))}%/{c.code(i.get('direction'))}" for i in invs)
    r.add("n10", "Invoices by VAT rate and direction", c.fmt_counter(rate_dir, codes=False))

    def country(i):
        v = c.get(parts.get(i.get("partner_id")), "country")
        if i.get("partner_id") not in parts:
            return "partner_not_found"
        return c.code(v) if v else "(missing)"

    zero = Counter(f"{country(i)}/{c.code(i.get('direction'))}" for i in invs
                   if c.get(i, "original", "vat_rate_percent") == 0)
    r.add("n10", "0% VAT invoices by partner country and direction", c.fmt_counter(zero, codes=False))
    nonzero = Counter(f"{country(i)}/{c.code(i.get('direction'))}" for i in invs
                      if c.get(i, "original", "vat_rate_percent") not in (0, None))
    r.add("n10", "Non-zero VAT invoices by partner country and direction", c.fmt_counter(nonzero, codes=False))
    cur = Counter(f"{c.code(c.get(i, 'original', 'gross', 'currency'))}" for i in invs if c.get(i, "original", "vat_rate_percent") == 0)
    r.add("n10", "0% VAT invoices by original currency", c.fmt_counter(cur, codes=False))


def o1(r, data):
    invs = c.records(data, "invoices", r)
    bank = c.records(data, "bank_transactions", r)
    decs = c.records(data, "decisions", r)
    overpaid = {i.get("id") for i in invs if c.get(i, "payment", "status") == "overpaid"}
    links = c.decision_links(data)
    tx_by = c.by_id(bank)
    dec_inv = set()
    for d in decs:
        if d.get("type") != "overpayment":
            continue
        l = links.get(d.get("id"), {"invoices": set(), "transactions": set()})
        dec_inv |= l["invoices"]
        for t in l["transactions"]:
            dec_inv |= {x for x in c.as_list(c.get(tx_by.get(t), "match", "invoices")) if isinstance(x, str)}
    kind_inv = {x for t in bank if c.get(t, "match", "kind") == "overpayment"
                for x in c.as_list(c.get(t, "match", "invoices")) if isinstance(x, str)}
    r.add("o1", "Overpaid invoices vs invoices linked to an overpayment decision",
          c.set_compare(overpaid, dec_inv, "overpaid", "decision"))
    r.add("o1", "Overpaid invoices vs invoices in an overpayment-kind bank match",
          c.set_compare(overpaid, kind_inv, "overpaid", "bank match"))
    rest = overpaid - dec_inv
    r.add("o1", "Overpaid without an overpayment decision: by direction / by type",
          f"{c.fmt_counter(Counter(i.get('direction') for i in invs if i.get('id') in rest))} / "
          f"{c.fmt_counter(Counter(i.get('type') for i in invs if i.get('id') in rest))}")
    kinds = Counter(c.get(t, "match", "kind") for t in bank
                    if set(c.as_list(c.get(t, "match", "invoices"))) & rest)
    r.add("o1", "Bank match kinds on those invoices", c.fmt_counter(kinds))


def o2(r, data):
    invs = c.records(data, "invoices", r)
    bank = c.records(data, "bank_transactions", r)
    kind_inv = defaultdict(set)
    for t in bank:
        for x in c.as_list(c.get(t, "match", "invoices")):
            if isinstance(x, str):
                kind_inv[c.get(t, "match", "kind")].add(x)
    status = defaultdict(set)
    for i in invs:
        status[c.get(i, "payment", "status")].add(i.get("id"))
    r.add("o2", "payment.status partially_paid vs invoices in a partial match",
          c.set_compare(status["partially_paid"], kind_inv["partial"], "partially_paid", "partial match"))
    cns = {i.get("id") for i in invs if i.get("type") == "credit_note"}
    r.add("o2", "payment.status open_credit vs credit notes", c.set_compare(status["open_credit"], cns, "open_credit", "credit notes"))
    full = kind_inv["full"] | kind_inv["combined"]
    r.add("o2", "payment.status paid vs invoices in a full or combined match",
          c.set_compare(status["paid"], full, "paid", "full/combined match"))


QUESTIONS = [
    ("map", "Where the other NOTES questions are answered", where),
    ("n6", "Open items by direction and currency, including USD", n6),
    ("n8", "Overdue: reference date and age bands", n8),
    ("n9", "System texts: model_input", n9),
    ("n10", "0% VAT invoices by partner country", n10),
    ("o1", "Overpaid invoices without an overpayment decision", o1),
    ("o2", "Payment status vs bank match kinds", o2),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("NOTES.md extra questions", report)]))
