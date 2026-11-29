#!/usr/bin/env python3
"""Checklist questions on invoices.json (q1-q8).

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/invoices.py
"""
import re
import sys
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "invoices"
ZERO = Decimal("0")
CENT = Decimal("0.01")
INVOICE_ID_IN_TEXT = re.compile(r"[A-Z]{1,4}-[A-Z]?\d{3,6}-\d{3,6}")


def _invs(data, r):
    return c.records(data, "invoices", r)


def _prefix(iid):
    if not isinstance(iid, str) or "-" not in iid:
        return "(no prefix)"
    return c.code(iid.split("-", 1)[0])


def q1(r, data):
    invs = _invs(data, r)
    r.add("q1", "Invoices", len(invs))
    combo = defaultdict(c.Sums)
    for i in invs:
        key = f"prefix {_prefix(i.get('id'))} / {c.code(i.get('type'))} / {c.code(i.get('direction'))}"
        if not combo[key].add_money(c.get(i, "original", "gross")):
            r.odd("invoices without a numeric original.gross")
    for key, sums in sorted(combo.items()):
        r.add("q1", f"By id prefix / type / direction: {key}", f"original gross per currency (count) {sums}")
    r.add("q1", "By type", c.fmt_counter(Counter(i.get("type") for i in invs)))
    r.add("q1", "By original currency", c.fmt_counter(Counter(c.get(i, "original", "gross", "currency") for i in invs)))
    r.add("q1", "By booked currency", c.fmt_counter(Counter(c.get(i, "booked", "gross", "currency") for i in invs)))
    cur_dir = Counter(f"{c.code(i.get('direction'))}:{c.code(c.get(i, 'original', 'gross', 'currency'))}" for i in invs)
    r.add("q1", "By direction and original currency", c.fmt_counter(cur_dir, codes=False))


def _decided_by_paths(node, path, out):
    if isinstance(node, dict):
        for k, v in node.items():
            p = f"{path}.{k}"
            if k == "decided_by":
                out[(p, c.code(v) if not isinstance(v, (dict, list)) else type(v).__name__)] += 1
            _decided_by_paths(v, p, out)
    elif isinstance(node, list):
        for v in node:
            _decided_by_paths(v, path + "[]", out)


def q2(r, data):
    invs = _invs(data, r)
    split = Counter(c.get(i, "classification", "decided_by") for i in invs)
    r.add("q2", "classification.decided_by", c.fmt_counter(split))
    keys = defaultdict(Counter)
    for i in invs:
        cl = i.get("classification")
        if isinstance(cl, dict):
            for k in cl:
                keys[cl.get("decided_by")][k] += 1
    for who, ks in sorted(keys.items(), key=lambda kv: str(kv[0])):
        r.add("q2", f"Classification fields when decided_by = {c.code(who)}", c.fmt_counter(ks))
    person = [i for i in invs if c.get(i, "classification", "decided_by") == "person"]
    if not person:
        r.missing("q2", "Name or role on person-decided classifications", "no classification has decided_by = person")
    else:
        fields = Counter(k for i in person for k in i["classification"])
        named = sum(1 for i in person if any(k in i["classification"] for k in ("name", "user", "decided_by_name", "person")))
        role = sum(1 for i in person if "role" in i["classification"])
        r.add("q2", "Person-decided: fields / with a name-like field / with a role field",
              f"{c.fmt_counter(fields)} / {named} / {role}")
    everywhere = Counter()
    for stem in ("invoices", "bank_transactions", "decisions", "partners"):
        for rec in c.records(data, stem):
            _decided_by_paths(rec, stem, everywhere)
    r.add("q2", "decided_by anywhere in the record files (path value count)",
          ", ".join(f"{p} {v} {n}" for (p, v), n in sorted(everywhere.items())) or "none")


def q3(r, data):
    invs = _invs(data, r)
    bands = defaultdict(Counter)
    review = defaultdict(Counter)
    low, review_set = set(), set()
    for i in invs:
        conf = c.get(i, "classification", "confidence")
        who = c.get(i, "classification", "decided_by")
        b = c.conf_band(conf)
        if b is None:
            r.odd("invoices without a numeric classification.confidence")
            continue
        bands[who][b] += 1
        if c.get(i, "classification", "needs_review") is True:
            review[who][b] += 1
            review_set.add(i.get("id"))
        if conf < 0.8:
            low.add(i.get("id"))
    for who in sorted(bands, key=str):
        r.add("q3", f"decided_by {c.code(who)} by confidence ({c.CONF_RULE})",
              c.fmt_counter(bands[who], order=c.CONF_BANDS, codes=False))
        r.add("q3", f"decided_by {c.code(who)} flagged needs_review by band",
              c.fmt_counter(review[who], order=c.CONF_BANDS, codes=False))
    confs = [c.get(i, "classification", "confidence") for i in invs]
    r.add("q3", "Confidence overall", c.minmax([x for x in confs if c.conf_band(x) is not None]))
    r.add("q3", "Below 0.80", len(low))
    decs = c.records(data, "decisions", r)
    links = c.decision_links(data)
    uc = set()
    anyd = set()
    for d in decs:
        l = links.get(d.get("id"), {"invoices": set()})
        anyd |= l["invoices"]
        if d.get("type") == "uncertain_classification":
            uc |= l["invoices"]
    r.add("q3", "Below 0.80 vs invoices linked to an uncertain_classification decision",
          c.set_compare(low, uc, "below 0.80", "classification decisions"))
    r.add("q3", "Below 0.80 vs invoices linked to any decision", c.set_compare(low, anyd, "below 0.80", "any decision"))
    r.add("q3", "Below 0.80 vs needs_review = true", c.set_compare(low, review_set, "below 0.80", "needs_review"))
    model_not_flagged = sum(1 for i in invs if c.get(i, "classification", "decided_by") == "model"
                            and c.get(i, "classification", "needs_review") is not True)
    r.add("q3", "Model-decided and not flagged for review", model_not_flagged)


def _gross(h):
    return c.money(c.get(h, "gross_in_export"))


def q4(r, data):
    invs = _invs(data, r)
    nver = Counter(len(c.as_list(i.get("history"))) for i in invs)
    r.add("q4", "Invoices by number of history versions", c.fmt_counter(nver, codes=False))
    hkeys = Counter(k for i in invs for h in c.as_list(i.get("history")) if isinstance(h, dict) for k in h)
    r.add("q4", "Fields on history entries", c.fmt_counter(hkeys))
    if not any(("vat" in str(k).lower() or "net" == str(k).lower()) for k in hkeys):
        r.missing("q4", "VAT change between versions", "history entries carry no VAT or net field, only gross_in_export")
    changed = Counter()
    status_seq = Counter()
    diff = c.Sums()
    up = down = 0
    last_eq_orig = last_ne_orig = 0
    multi = 0
    for i in invs:
        hs = [h for h in c.as_list(i.get("history")) if isinstance(h, dict)]
        if len(hs) < 2:
            continue
        multi += 1
        status_seq[">".join(c.code(h.get("status_in_export")) for h in hs)] += 1
        what = set()
        for a, b in zip(hs, hs[1:]):
            ga, gb = _gross(a), _gross(b)
            if ga is None or gb is None:
                r.odd("history entries without a numeric gross_in_export")
            else:
                if ga[1] != gb[1]:
                    what.add("currency")
                elif ga[0] != gb[0]:
                    what.add("gross amount")
                    diff.add(gb[0] - ga[0], gb[1])
                    up += gb[0] > ga[0]
                    down += gb[0] < ga[0]
            for k in set(a) | set(b):
                if k in ("gross_in_export", "file", "row", "load"):
                    continue
                if a.get(k) != b.get(k):
                    what.add(c.code(k))
        changed[" + ".join(sorted(what)) if what else "nothing but file/row/load"] += 1
        lg, og = _gross(hs[-1]), c.money(c.get(i, "original", "gross"))
        if lg and og and lg == og:
            last_eq_orig += 1
        else:
            last_ne_orig += 1
    r.add("q4", "Invoices with more than one version", multi)
    r.add("q4", "What changed between consecutive versions (invoices)", c.fmt_counter(changed, codes=False))
    r.add("q4", "Status sequence across versions (invoices)", c.fmt_counter(status_seq, codes=False))
    r.add("q4", "Gross amount changes: up / down / net change per currency",
          f"{up} / {down} / {diff}")
    r.add("q4", "Latest version's gross equals original.gross / differs", f"{last_eq_orig} / {last_ne_orig}")
    src_is_last = sum(1 for i in invs if c.as_list(i.get("history"))
                      and c.get(i, "source", "load") == c.get(i, "history", -1, "load")
                      and c.get(i, "source", "row") == c.get(i, "history", -1, "row"))
    r.add("q4", "source equals the latest history entry (load and row)", f"{src_is_last} of {len(invs)}")
    flags = Counter(f for i in invs for f in c.as_list(i.get("flags")))
    r.add("q4", "Invoice flags", c.fmt_counter(flags))
    flag_multi = Counter(f for i in invs if len(c.as_list(i.get("history"))) > 1 for f in c.as_list(i.get("flags")))
    r.add("q4", "Invoice flags on multi-version invoices", c.fmt_counter(flag_multi))


def q5(r, data):
    s = c.summary_obj(data, r)
    failed = {ld.get("id") for ld in c.as_list(s.get("loads")) if isinstance(ld, dict) and ld.get("status") == "failed"}
    failed.add("load-03")
    r.add("q5", "Failed load ids checked", ", ".join(c.code(x) for x in sorted(failed, key=str)))
    for stem in ("invoices", "bank_transactions", "partners"):
        recs = c.records(data, stem, r)
        fields = Counter()
        for rec in recs:
            src = rec.get("source")
            if not isinstance(src, dict):
                fields["(no source)"] += 1
                continue
            for k in ("file", "row", "load", "id"):
                if src.get(k) not in (None, ""):
                    fields[k] += 1
        r.add("q5", f"{stem}: records {len(recs)}; source fields present", c.fmt_counter(fields, codes=False))
        loads = Counter(c.get(rec, "source", "load") for rec in recs)
        r.add("q5", f"{stem}: records by source.load", c.fmt_counter(loads))
        hits = sum(1 for rec in recs if c.get(rec, "source", "load") in failed)
        hits_h = sum(1 for rec in recs for h in c.as_list(rec.get("history")) if c.get(h, "load") in failed)
        r.add("q5", f"{stem}: source or history pointing at a failed load", f"{hits} / {hits_h}")
    invs = c.records(data, "invoices")
    hist_loads = Counter(c.get(h, "load") for i in invs for h in c.as_list(i.get("history")))
    r.add("q5", "invoices: history entries by load", c.fmt_counter(hist_loads))
    files = Counter(c.system_text(c.get(i, "source", "file")) for i in invs)
    r.add("q5", "invoices: records by source.file", ", ".join(f"'{f}' {n}" for f, n in sorted(files.items())))


def q6(r, data):
    invs = _invs(data, r)
    foreign = [i for i in invs if c.get(i, "original", "gross", "currency") not in ("EUR", None)]
    with_fx = [i for i in invs if isinstance(i.get("fx"), dict)]
    r.add("q6", "Non-EUR invoices by currency", c.fmt_counter(Counter(c.get(i, "original", "gross", "currency") for i in foreign)))
    r.add("q6", "Non-EUR invoices with an fx block / EUR invoices with an fx block",
          f"{sum(1 for i in foreign if isinstance(i.get('fx'), dict))} of {len(foreign)} / "
          f"{sum(1 for i in with_fx if i not in foreign)}")
    fk = Counter(k for i in with_fx for k in i["fx"])
    r.add("q6", "fx fields", c.fmt_counter(fk))
    rates = [c.dec(c.get(i, "fx", "rate_usd_per_eur")) for i in with_fx]
    rates = [x for x in rates if x is not None]
    r.add("q6", "fx.rate_usd_per_eur", c.minmax(rates) + f" ({len(rates)} numeric)")
    rel = Counter()
    for i in with_fx:
        rd, d = c.to_date(c.get(i, "fx", "rate_date")), c.to_date(i.get("date"))
        if rd is None or d is None:
            rel["rate_date or invoice date missing"] += 1
        elif rd == d:
            rel["rate_date = invoice date"] += 1
        elif rd < d:
            rel[f"rate_date before invoice date ({(d - rd).days} d)"] += 1
        else:
            rel[f"rate_date after invoice date ({(rd - d).days} d)"] += 1
    r.add("q6", "fx.rate_date vs invoice date", c.fmt_counter(rel, codes=False))
    rules = Counter(c.system_text(c.get(i, "fx", "rule")) for i in with_fx)
    for text, n in sorted(rules.items()):
        r.add("q6", "fx.rule text (count)", f"'{text}' ({n})")
    ok = off = 0
    max_off = ZERO
    for i in with_fx:
        rate = c.dec(c.get(i, "fx", "rate_usd_per_eur"))
        for part in ("gross", "net", "vat"):
            o, b = c.money(c.get(i, "original", part)), c.money(c.get(i, "booked", part))
            if rate in (None, ZERO) or o is None or b is None:
                continue
            conv = (o[0] / rate).quantize(CENT, rounding=ROUND_HALF_UP)
            d = abs(conv - b[0])
            if d <= CENT:
                ok += 1
            else:
                off += 1
                max_off = max(max_off, d)
    r.add("q6", "Booked EUR = original / rate within 0.01 (gross, net, vat lines)",
          f"{ok} yes, {off} no, largest difference {c.fmt(max_off)}")


def q7(r, data):
    invs = _invs(data, r)
    by = c.by_id(invs)
    cns = [i for i in invs if i.get("type") == "credit_note"]
    r.add("q7", "Credit notes", len(cns))
    if not cns:
        return
    inv_keys = set(k for i in invs if i.get("type") != "credit_note" for k in i)
    cn_keys = Counter(k for i in cns for k in i)
    only = {k: n for k, n in cn_keys.items() if k not in inv_keys}
    r.add("q7", "Fields only credit notes carry", c.fmt_counter(Counter(only)) if only else "none")
    ref_field = 0
    text_ref = text_ref_same_partner = 0
    for cn in cns:
        found_field = found_text = False
        for k, v in cn.items():
            if k in ("id", "decision_ids", "description"):
                continue
            vals = v if isinstance(v, list) else [v]
            if any(isinstance(x, str) and x in by and x != cn.get("id") for x in vals):
                found_field = True
        targets = [m for m in INVOICE_ID_IN_TEXT.findall(str(cn.get("description") or ""))
                   if m in by and m != cn.get("id")]
        if targets:
            found_text = True
            if any(by[t].get("partner_id") == cn.get("partner_id") for t in targets):
                text_ref_same_partner += 1
        ref_field += found_field
        text_ref += found_text
    r.add("q7", "Credit notes with a field holding another invoice's id", ref_field)
    r.add("q7", "Credit notes whose description names an existing invoice / of those same partner",
          f"{text_ref} / {text_ref_same_partner}")
    r.add("q7", "Credit notes by direction / payment.status",
          f"{c.fmt_counter(Counter(i.get('direction') for i in cns))} / {c.fmt_counter(Counter(c.get(i, 'payment', 'status') for i in cns))}")
    sign = Counter("negative" if (c.dec(c.get(i, "original", "gross", "amount")) or ZERO) < 0 else "zero or positive" for i in cns)
    r.add("q7", "Credit notes by sign of original gross", c.fmt_counter(sign, codes=False))
    r.add("q7", "Rule", "a reference is a non-id field equal to another invoice id, or an invoice id inside the description (searched, never printed)")


def q8(r, data):
    invs = _invs(data, r)
    balanced = unbalanced = empty = 0
    diff = ZERO
    nlines = Counter()
    neg = defaultdict(lambda: [0, 0])
    gross_match = gross_off = 0
    for i in invs:
        ps = [p for p in c.as_list(i.get("postings")) if isinstance(p, dict)]
        nlines[len(ps)] += 1
        if not ps:
            empty += 1
            continue
        d = sum((c.dec(p.get("debit")) or ZERO for p in ps), ZERO)
        k = sum((c.dec(p.get("credit")) or ZERO for p in ps), ZERO)
        if d == k:
            balanced += 1
        else:
            unbalanced += 1
            diff += abs(d - k)
        key = f"{c.code(i.get('direction'))}:{c.code(i.get('type'))}"
        for p in ps:
            neg[key][0] += (c.dec(p.get("debit")) or ZERO) < 0
            neg[key][1] += (c.dec(p.get("credit")) or ZERO) < 0
        g = c.money(c.get(i, "booked", "gross"))
        if g and g[0] in (d, k):
            gross_match += 1
        else:
            gross_off += 1
    r.add("q8", "Invoices whose postings balance / do not / have no postings", f"{balanced} / {unbalanced} / {empty}")
    r.add("q8", "Sum of absolute imbalances EUR", c.fmt(diff))
    r.add("q8", "Posting lines per invoice (lines: invoices)", c.fmt_counter(nlines, codes=False))
    for key, (nd, nc) in sorted(neg.items()):
        r.add("q8", f"Negative lines for {key}", f"debit {nd}, credit {nc}")
    r.add("q8", "booked.gross equals total debit or total credit / does not", f"{gross_match} / {gross_off}")
    acc_side = Counter()
    for i in invs:
        for p in c.as_list(i.get("postings")):
            if not isinstance(p, dict):
                continue
            d, k = c.dec(p.get("debit")) or ZERO, c.dec(p.get("credit")) or ZERO
            side = "debit" if d != 0 and k == 0 else "credit" if k != 0 and d == 0 else "both or none"
            acc_side[f"{c.code(p.get('account'))}:{side}"] += 1
    r.add("q8", "Posting lines by account and side", c.fmt_counter(acc_side, codes=False))


QUESTIONS = [
    ("q1", "Counts by kind and currency", q1),
    ("q2", "decided_by split and person names", q2),
    ("q3", "Confidence spread and below 0.80", q3),
    ("q4", "History versions and what changed", q4),
    ("q5", "Source and the failed load", q5),
    ("q6", "USD exchange rates", q6),
    ("q7", "Credit notes and the invoices they correct", q7),
    ("q8", "Postings balance per invoice", q8),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("invoices.json", report)]))
