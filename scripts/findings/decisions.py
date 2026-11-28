#!/usr/bin/env python3
"""Checklist questions on decisions.json (q1-q6).

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/decisions.py
"""
import re
import sys
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "decisions"
ZERO = Decimal("0")
ACCOUNT = re.compile(r"^\d{4}$")
# Whole words only ("_" counts as a separator, so use_net_plus_vat matches but private/adjust/August/must
# do not); "steuer" also inside German compounds (Umsatzsteuer, Vorsteuer).
VAT_WORD = re.compile(r"(?<![a-z])(?:vat|ust|mwst|tax)(?![a-z])|steuer", re.I)
VAT_ACCOUNT_NAME = re.compile(r"umsatzsteuer|vorsteuer|\bust\b|\bvst\b|mwst|\bvat\b|steuer", re.I)
VAT_ID_WORD = re.compile(r"vat[ _-]?id|ust[ _-]?id(nr)?", re.I)  # a VAT ID is partner data, not a VAT amount
PERCENT = re.compile(r"(\d+(?:[.,]\d+)?)\s*%")
AMOUNT_BANDS = ((Decimal("10"), "<10"), (Decimal("100"), "10-<100"), (Decimal("1000"), "100-<1k"),
                (Decimal("10000"), "1k-<10k"), (None, ">=10k"))


def _decs(data, r):
    return c.records(data, "decisions", r)


def q1(r, data):
    decs = _decs(data, r)
    r.add("q1", "Decisions", len(decs))
    keys = Counter(k for d in decs for k in d)
    r.add("q1", "Fields and how many decisions carry them", c.fmt_counter(keys))
    checks = {
        "type": lambda d: isinstance(d.get("type"), str) and d["type"] != "",
        "options (non-empty list)": lambda d: bool(c.as_list(d.get("options"))),
        "suggested_option (not null)": lambda d: d.get("suggested_option") is not None,
        "why_suggested (not null)": lambda d: bool(d.get("why_suggested")),
        "amount_affected (amount + currency)": lambda d: c.money(d.get("amount_affected")) is not None,
        "references (non-empty list)": lambda d: bool(c.as_list(d.get("references"))),
        "confidence (number)": lambda d: isinstance(d.get("confidence"), (int, float)) and not isinstance(d.get("confidence"), bool),
    }
    for name, fn in checks.items():
        n = sum(1 for d in decs if fn(d))
        r.add("q1", f"Has {name}", f"{n} of {len(decs)}, on every item {c.yes_no(n == len(decs))}")
    nopts = [len(c.as_list(d.get("options"))) for d in decs]
    r.add("q1", "Options per decision", c.minmax(nopts) + f"; distribution {c.fmt_counter(Counter(nopts), codes=False)}")
    okeys = Counter(k for d in decs for o in c.as_list(d.get("options")) if isinstance(o, dict) for k in o)
    r.add("q1", "Option fields", c.fmt_counter(okeys))
    bad = sum(1 for d in decs if d.get("suggested_option") is not None and d.get("suggested_option") not in
              {o.get("id") for o in c.as_list(d.get("options")) if isinstance(o, dict)})
    r.add("q1", "Suggested option not among the decision's option ids", bad)


def q2(r, data):
    decs = _decs(data, r)
    total = c.Sums()
    by_type = defaultdict(lambda: {"n": 0, "sugg": 0, "why": 0, "sugg_no_why": 0, "amt": 0, "conf": 0, "sums": c.Sums()})
    for d in decs:
        t = by_type[d.get("type")]
        t["n"] += 1
        t["sugg"] += d.get("suggested_option") is not None
        t["why"] += bool(d.get("why_suggested"))
        t["sugg_no_why"] += d.get("suggested_option") is not None and not d.get("why_suggested")
        t["conf"] += c.conf_band(d.get("confidence")) is not None
        if d.get("amount_affected") is not None:
            if t["sums"].add_money(d.get("amount_affected")):
                t["amt"] += 1
                total.add_money(d.get("amount_affected"))
            else:
                r.odd("amount_affected present but not amount + currency")
    r.add("q2", "With a suggestion", sum(v["sugg"] for v in by_type.values()))
    r.add("q2", "With a suggestion but no why_suggested", sum(v["sugg_no_why"] for v in by_type.values()))
    r.add("q2", "With an amount", sum(v["amt"] for v in by_type.values()))
    r.add("q2", "Total amount affected per currency (count)", str(total))
    for t in sorted(by_type, key=lambda k: -by_type[k]["n"]):
        v = by_type[t]
        r.add("q2", f"Type {c.code(t)}",
              f"{v['n']} items, suggestion {v['sugg']}, why_suggested {v['why']}, suggestion without why {v['sugg_no_why']}, "
              f"confidence {v['conf']}, amount {v['amt']}, sum {v['sums']}")
    sugg = Counter((d.get("type"), d.get("suggested_option")) for d in decs)
    r.add("q2", "Suggested option by type", ", ".join(f"{c.code(t)}->{c.code(o)} {n}" for (t, o), n in
                                                      sorted(sugg.items(), key=lambda kv: (str(kv[0][0]), str(kv[0][1])))))
    bands = Counter(c.conf_band(d.get("confidence")) for d in decs if c.conf_band(d.get("confidence")) is not None)
    odd_conf = sum(1 for d in decs if d.get("confidence") is not None and c.conf_band(d.get("confidence")) is None)
    if odd_conf:
        r.odd("decisions with a confidence that is not a number in [0, 1]", odd_conf)
    r.add("q2", f"Decision confidence ({c.CONF_RULE})", c.fmt_counter(bands, order=c.CONF_BANDS, codes=False))
    conf_types = Counter(d.get("type") for d in decs if c.conf_band(d.get("confidence")) is not None)
    r.add("q2", "Types carrying a confidence", c.fmt_counter(conf_types))


def _partners_of(links, inv_by_id, tx_by_id):
    out = set(links["partners"])
    invs = set(links["invoices"])
    for tid in links["transactions"]:
        for iid in c.as_list(c.get(tx_by_id.get(tid), "match", "invoices")):
            invs.add(iid)
    for iid in invs:
        p = c.get(inv_by_id.get(iid), "partner_id")
        if isinstance(p, str):
            out.add(p)
    return out


def q3(r, data):
    decs = _decs(data, r)
    dec_ids = c.str_ids(decs)
    # Direct references between decisions: any string inside a decision equal to another decision's id.
    cross = 0

    def walk(node, own):
        nonlocal cross
        if isinstance(node, dict):
            for k, v in node.items():
                if k != "id":
                    walk(v, own)
        elif isinstance(node, list):
            for v in node:
                walk(v, own)
        elif isinstance(node, str) and node in dec_ids and node != own:
            cross += 1

    for d in decs:
        walk(d, d.get("id"))
    ref_keys = Counter(k for d in decs for x in c.as_list(d.get("references")) if isinstance(x, dict) for k in x)
    r.add("q3", "Reference fields that could point at another decision",
          c.fmt_counter(Counter({k: n for k, n in ref_keys.items() if "decision" in str(k).lower()})))
    r.add("q3", "Values inside a decision equal to another decision's id", cross)
    links = c.decision_links(data)
    inv_by_id = c.by_id(c.records(data, "invoices", r))
    tx_by_id = c.by_id(c.records(data, "bank_transactions", r))
    type_of = {d.get("id"): d.get("type") for d in decs}
    for kind in ("invoices", "transactions"):
        users = defaultdict(set)
        for did, l in links.items():
            for x in l[kind]:
                users[x].add(did)
        shared = {x: ds for x, ds in users.items() if len(ds) > 1}
        involved = set().union(*shared.values()) if shared else set()
        pairs = Counter(" + ".join(sorted(c.code(type_of.get(d)) for d in ds)) for ds in shared.values())
        r.add("q3", f"{kind.capitalize()} linked to more than one decision",
              f"{len(shared)}; decisions involved {len(involved)}; type combinations {c.fmt_counter(pairs, codes=False)}")
    per_partner = defaultdict(set)
    no_partner = 0
    for did, l in links.items():
        ps = _partners_of(l, inv_by_id, tx_by_id)
        if not ps:
            no_partner += 1
        for p in ps:
            per_partner[p].add(did)
    dist = Counter(len(v) for v in per_partner.values())
    multi = {p: v for p, v in per_partner.items() if len(v) > 1}
    r.add("q3", "Decisions with no partner reachable", no_partner)
    r.add("q3", "Partners with at least one decision", len(per_partner))
    r.add("q3", "Decisions per partner (decisions: partners)", c.fmt_counter(dist, codes=False))
    r.add("q3", "Partners with more than one decision / decisions involved",
          f"{len(multi)} / {len(set().union(*multi.values())) if multi else 0}")
    mixed = sum(1 for v in multi.values() if len({type_of.get(d) for d in v}) > 1)
    r.add("q3", "Partners whose decisions span more than one type", mixed)
    r.add("q3", "Rule", "partner of a decision = referenced partner, partner_id of linked invoices, and partner_id of invoices matched to linked transactions")


def _accounts(data, r):
    accs = {}
    for a in c.records(data, "accounts", r):
        num = a.get("account")
        if isinstance(num, str):
            accs[num] = a
    return accs


def _rates(name):
    return {p.replace(",", ".") for p in PERCENT.findall(name or "")}


def q4(r, data):
    decs = _decs(data, r)
    accs = _accounts(data, r)
    vat_accounts = {n for n, a in accs.items()
                    if a.get("type") in ("asset", "liability") and VAT_ACCOUNT_NAME.search(str(a.get("name") or ""))}
    rate_accounts = {n for n, a in accs.items() if _rates(str(a.get("name") or ""))}
    r.add("q4", "VAT accounts (asset/liability whose name mentions a tax word)",
          ", ".join(c.code(a) for a in sorted(vat_accounts)) or "none")
    r.add("q4", "Accounts whose name carries a VAT percentage", ", ".join(c.code(a) for a in sorted(rate_accounts)) or "none")
    inv_by_id = c.by_id(c.records(data, "invoices", r))
    links = c.decision_links(data)
    hit = {"R1": set(), "R2": set(), "R3": set(), "R4": set()}
    for d in decs:
        did = d.get("id")
        opts = [o for o in c.as_list(d.get("options")) if isinstance(o, dict)]
        texts = [str(o.get("id") or "") for o in opts] + [str(o.get("effect") or "") for o in opts]
        texts.append(str(d.get("suggested_option") or ""))
        if any(VAT_WORD.search(VAT_ID_WORD.sub(" ", t)) for t in texts):
            hit["R1"].add(did)
        acc_opts = [str(o.get("id")) for o in opts if ACCOUNT.match(str(o.get("id") or ""))]
        if any(a in vat_accounts for a in acc_opts):
            hit["R2"].add(did)
        rate_sets = {frozenset(_rates(str(c.get(accs.get(a), "name") or ""))) for a in acc_opts}
        if len(acc_opts) > 1 and len(rate_sets) > 1:
            hit["R3"].add(did)
        types = {c.get(accs.get(a), "type") for a in acc_opts}
        if len(types) > 1:
            hit["R4"].add(did)
    rules = {
        "R1": "an option id, option effect or suggested option mentions VAT/USt/MwSt/Steuer/tax (mentions of a VAT ID do not count)",
        "R2": "an option is a VAT account",
        "R3": "option accounts carry different VAT percentages in their names",
        "R4": "option accounts have different account types (changes account class, not VAT by itself)",
    }
    type_of = {d.get("id"): d.get("type") for d in decs}
    amt = {d.get("id"): d.get("amount_affected") for d in decs}
    for k, text in rules.items():
        r.add("q4", f"Rule {k}: {text}",
              f"{len(hit[k])}; by type {c.fmt_counter(Counter(type_of.get(x) for x in hit[k]))}")
    union = hit["R1"] | hit["R2"] | hit["R3"]
    sums = c.Sums()
    for x in union:
        sums.add_money(amt.get(x))
    r.add("q4", "Could change a VAT amount or VAT account (R1 or R2 or R3)",
          f"{len(union)}; by type {c.fmt_counter(Counter(type_of.get(x) for x in union))}; amount {sums}")
    # Context for uncertain_classification: VAT rate and direction of the linked invoice.
    rates, dirs = Counter(), Counter()
    for d in decs:
        if d.get("type") != "uncertain_classification":
            continue
        for iid in links.get(d.get("id"), {}).get("invoices", ()):
            inv = inv_by_id.get(iid)
            rates[c.get(inv, "original", "vat_rate_percent")] += 1
            dirs[c.get(inv, "direction")] += 1
    r.add("q4", "uncertain_classification: linked invoices by VAT rate percent", c.fmt_counter(rates))
    r.add("q4", "uncertain_classification: linked invoices by direction", c.fmt_counter(dirs))
    opt_types = Counter(c.get(accs.get(str(o.get("id"))), "type", default="not_in_accounts_json")
                        for d in decs if d.get("type") == "uncertain_classification"
                        for o in c.as_list(d.get("options")) if isinstance(o, dict) and ACCOUNT.match(str(o.get("id") or "")))
    r.add("q4", "uncertain_classification: option accounts by account type", c.fmt_counter(opt_types))


def _band(amount):
    a = abs(amount)
    for limit, label in AMOUNT_BANDS:
        if limit is None or a < limit:
            return label
    return AMOUNT_BANDS[-1][1]


def q5(r, data):
    decs = _decs(data, r)
    per_cur = defaultdict(list)
    for d in decs:
        m = c.money(d.get("amount_affected"))
        if m:
            per_cur[m[1]].append((abs(m[0]), d.get("type")))
    if not per_cur:
        r.missing("q5", "Amount distribution", "no decision carries an amount")
        return
    r.add("q5", "Rule", "amounts ranked by absolute value per currency; share = top-N sum / currency total")
    for cur, items in sorted(per_cur.items()):
        cc = c.code(cur)
        vals = sorted((a for a, _ in items), reverse=True)
        total = sum(vals, ZERO)
        r.add("q5", f"{cc} items / total", f"{len(vals)} / {c.fmt(total)}")
        for n in (5, 10, 20):
            top = sum(vals[:n], ZERO)
            r.add("q5", f"{cc} top {n} carry", f"{c.fmt(top)} = {c.pct(top, total)}")
        for share in (Decimal("0.5"), Decimal("0.8"), Decimal("0.9")):
            run, k = ZERO, 0
            for v in vals:
                if total and run >= total * share:
                    break
                run += v
                k += 1
            r.add("q5", f"{cc} items needed to reach {int(share * 100)}%", f"{k} of {len(vals)}")
        bands = defaultdict(lambda: [0, ZERO])
        for a, _ in items:
            b = bands[_band(a)]
            b[0] += 1
            b[1] += a
        r.add("q5", f"{cc} by amount band",
              ", ".join(f"{lab} {bands[lab][0]} ({c.fmt(bands[lab][1])})" for _, lab in AMOUNT_BANDS if lab in bands))
        top20_types = Counter(t for a, t in sorted(items, key=lambda x: x[0], reverse=True)[:20])
        r.add("q5", f"{cc} types among the top 20", c.fmt_counter(top20_types))
        by_t = defaultdict(list)
        for a, t in items:
            by_t[t].append(a)
        for t, vs in sorted(by_t.items(), key=lambda kv: str(kv[0])):
            vs.sort()
            mid = len(vs) // 2
            med = vs[mid] if len(vs) % 2 else (vs[mid - 1] + vs[mid]) / 2
            r.add("q5", f"{cc} type {c.code(t)}",
                  f"{len(vs)} items, min {c.fmt(vs[0])}, median {c.fmt(med)}, max {c.fmt(vs[-1])}, sum {c.fmt(sum(vs, ZERO))}")


def q6(r, data):
    decs = _decs(data, r)
    invs = c.records(data, "invoices", r)
    bank = c.records(data, "bank_transactions", r)
    inv_ids, tx_ids = c.str_ids(invs), c.str_ids(bank)
    partner_ids = c.str_ids(c.records(data, "partners", r))
    dec_ids = c.str_ids(decs)
    rows = c.row_index(invs)
    src_rows = {(c.get(i, "source", "file"), c.get(i, "source", "row")) for i in invs}
    refs = [x for d in decs for x in c.as_list(d.get("references")) if isinstance(x, dict)]
    r.add("q6", "References", len(refs))
    r.add("q6", "Reference field combinations", c.fmt_counter(Counter("+".join(sorted(c.code(k) for k in x)) for x in refs), codes=False))
    files = Counter(c.system_text(x.get("file")) for x in refs if "file" in x)
    r.add("q6", "Referenced files", ", ".join(f"'{f}' {n}" for f, n in sorted(files.items())) or "none")

    def res(key, pool):
        vals = [x.get(key) for x in refs if key in x]
        ok = sum(1 for v in vals if v in pool)
        return f"{ok} of {len(vals)} resolve, {len(vals) - ok} do not"

    r.add("q6", "invoice references -> invoices.json id", res("invoice", inv_ids))
    r.add("q6", "transaction references -> bank_transactions.json id", res("transaction", tx_ids))
    r.add("q6", "partner references -> partners.json id", res("partner", partner_ids))
    fr = [(x.get("file"), x.get("row")) for x in refs if "file" in x or "row" in x]
    via_src = sum(1 for k in fr if k in src_rows)
    via_hist = sum(1 for k in fr if k in rows and k not in src_rows)
    r.add("q6", "(file,row) references -> invoice source / older history version / nothing",
          f"{via_src} / {via_hist} / {len(fr) - via_src - via_hist}")
    both = [x for x in refs if "invoice" in x and "row" in x]
    agree = sum(1 for x in both if rows.get((x.get("file"), x.get("row"))) == x.get("invoice"))
    r.add("q6", "References with invoice and (file,row) that point at the same invoice", f"{agree} of {len(both)}")
    without = sum(1 for d in decs if not c.as_list(d.get("references")))
    r.add("q6", "Decisions with no reference", without)
    back_inv = [did for i in invs for did in c.as_list(i.get("decision_ids"))]
    back_tx = [did for t in bank for did in c.as_list(t.get("decision_ids"))]
    r.add("q6", "invoices[].decision_ids -> decisions.json id",
          f"{sum(1 for x in back_inv if x in dec_ids)} of {len(back_inv)} resolve")
    r.add("q6", "bank_transactions[].decision_ids -> decisions.json id",
          f"{sum(1 for x in back_tx if x in dec_ids)} of {len(back_tx)} resolve")
    fwd = {(d.get("id"), x.get("invoice")) for d in decs for x in c.as_list(d.get("references"))
           if isinstance(x, dict) and isinstance(x.get("invoice"), str)}
    back = {(did, i.get("id")) for i in invs for did in c.as_list(i.get("decision_ids"))}
    r.add("q6", "decision->invoice links vs invoice->decision links", c.set_compare(fwd, back, "decision side", "invoice side"))
    fwd_t = {(d.get("id"), x.get("transaction")) for d in decs for x in c.as_list(d.get("references"))
             if isinstance(x, dict) and isinstance(x.get("transaction"), str)}
    back_t = {(did, t.get("id")) for t in bank for did in c.as_list(t.get("decision_ids"))}
    r.add("q6", "decision->transaction links vs transaction->decision links",
          c.set_compare(fwd_t, back_t, "decision side", "transaction side"))


QUESTIONS = [
    ("q1", "Count and fields present", q1),
    ("q2", "Suggestions and amounts", q2),
    ("q3", "Dependencies and shared partners or invoices", q3),
    ("q4", "Decisions that could change VAT", q4),
    ("q5", "Amount distribution", q5),
    ("q6", "Evidence links", q6),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("decisions.json", report)]))
