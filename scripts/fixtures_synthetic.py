"""Synthetic engine output for scripts/test_make_fixtures.py. Every value is made up.

Nothing here reads, lists or points at the real engine output. build() returns the six files,
field for field as in profile/profile.txt and shaped after docs/data-findings-checklist.md:
customers and suppliers, credit notes, USD invoices with fx, corrected and plain-repeat
versions (one booked version that is not the latest), rule and model classifications on both
sides of 0.80, every bank match kind and decided_by, combined payments, bank fees, unmatched in
and out, overpaid invoices with and without a decision, every decision type, every partner flag,
a partner without invoices, decisions without an amount, the failed load and its retry. Small
enough (42 partners, 200 invoices) that a run takes a fraction of a second.

Planted markers
- Every personal or free-text value contains CANARY ("zqx", any letter case), so a test can
  assert that "zqx" appears nowhere in a written fixture, whatever form a name took on the way.
- IBANs carry the bank code IBAN_BANK_CODE and VAT IDs the digit run VAT_CORE (digits cannot
  carry letters); planted_runs() lists what to look for once text is reduced to letters+digits.
- Values the scrubber keeps on purpose carry no marker: ids, amounts, dates, accounts, account
  names, flags, load texts, model_input, the fx rule, rule texts shared by 3+ partners and the
  customer name (public).
"""
import re
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

CANARY = "zqx"
IBAN_BANK_CODE = "91827364"
VAT_CORE = "9753"
INITIAL = "invoices.csv"
DELTA = "invoices_delta_2024-03-01.csv"
BANK_FILE = "bank_transactions.json"
MODEL_INPUT = "description and supplier category only; no names, IBANs or amounts"
FX_RULE = "ECB-style reference rate of the invoice date; previous business day when none was published"
LOAD_ERROR = "Timed out after 600 s while matching payments. Nothing was booked; the load can be retried safely."
OPEN_NOTE = "USD items are not included; see totals_by_currency_original for them."
CUSTOMER_NAME = "Probewerk Testkunde GmbH"
CENT = Decimal("0.01")
ZERO = Decimal("0")

ACCOUNTS = [
    ("1200", "Bank", "asset"),
    ("1400", "Forderungen aus Lieferungen und Leistungen", "asset"),
    ("1406", "Abziehbare Vorsteuer 19 %", "asset"),
    ("1600", "Verbindlichkeiten aus Lieferungen und Leistungen", "liability"),
    ("3801", "Umsatzsteuer 7 %", "liability"),
    ("3806", "Umsatzsteuer 19 %", "liability"),
    ("4125", "Steuerfreie innergemeinschaftliche Lieferungen", "revenue"),
    ("4300", "Erlöse 7 % USt", "revenue"),
    ("4338", "Erlöse aus im Drittland steuerbaren Leistungen", "revenue"),
    ("4400", "Erlöse 19 % USt", "revenue"),
    ("6300", "Sonstige betriebliche Aufwendungen", "expense"),
    ("6450", "Reparaturen und Instandhaltung", "expense"),
    ("6600", "Werbekosten", "expense"),
    ("6815", "Bürobedarf", "expense"),
    ("6825", "Rechts- und Beratungskosten", "expense"),
    ("6855", "Nebenkosten des Geldverkehrs", "expense"),
]
ACC = {a: n for a, n, _ in ACCOUNTS}

LEGAL = ["GmbH", "KG", "e.K.", "GmbH & Co. KG", "AG"]
SYL = ["ba", "ke", "di", "fo", "gu", "ha", "je", "li", "mo", "nu",
       "pa", "re", "si", "to", "vu", "wa", "ze", "bo", "ki", "lu"]

# Partners with fixed names, so attack tests can aim at them.
SPECIAL_NAMES = {
    "K00001": "Zqxbrünner Zqxstähl GmbH",     # umlauts
    "K00002": "Zqxweiß Zqxhandel e.K.",       # sharp s
    "K00007": "Zqxhof Zqxtechnik GmbH",       # possible duplicate of K00008 (legal form only differs)
    "K00008": "Zqxhof Zqxtechnik",
    "L00001": "Zqxmueller Zqxbau KG",         # umlaut written as ue in the data
}
SPECIAL_CONTACTS = {"K00001": "Zqxjürgen Zqxkontakt", "L00001": "Zqxanke Zqxlieferkontakt"}
SPECIAL_EMAILS = {"K00001": "zqxjuergen.post@zqxbruenner-01.test",
                  "L00001": "zqxanke.bestellung@zqxmueller-bau.test"}
SPECIAL_CITIES = {"K00001": "Zqxbürg", "L00001": "Zqxkoeln", "K00010": None}
CITIES = ["Zqxdorf", "Zqxhafen", "Zqxfeld", "Zqxtal", "Zqxberg", "Zqxau", "Zqxbürg", "Zqxkoeln"]
COUNTRIES = {11: "AT", 12: "AT", 13: "AT", 14: "AT", 15: "FR", 16: "FR", 17: "NL", 18: "PL", 19: "DK"}
MALFORMED_VAT = {"K00009": "DE97531", "L00002": "n/a"}
FLAGS = {"K00007": ["possible_duplicate"], "K00008": ["possible_duplicate"],
         "K00009": ["malformed_vat_id"], "L00002": ["malformed_vat_id"], "K00010": ["missing_country"]}

REV_DESCS = ["Zqxakku Zqxbohrer", "Zqxwerkzeug Zqxkoffer", "Zqxschrauben Zqxset",
             "Zqxwinkel Zqxschleifer", "Zqxmess Zqxschieber", "Zqxbit Zqxbox"]
MODEL_DESCS = ["Zqxbohr Zqxset", "Zqxlager Zqxregal", "Zqxmesse Zqxstand", "Zqxberatung Zqxpaket"]
RULE_DESCS = ["Zqxdrucker Zqxpapier", "Zqxtoner", "Zqxanzeige Zqxzeitung", "Zqxordner Zqxrücken",
              "Zqxflyer Zqxdruck"]
REV_RULES = {19: "Revenue rule, 19 % USt", 7: "Revenue rule, 7 % USt",
             0: "EU customer with VAT ID, reverse charge: tax-free supply",
             "usd": "Third-country customer, export: tax-free supply"}
SUPPLIER_DEFAULT_RULE = "Supplier default account, 19 % VSt"
PARTNER_SPECIFIC_RULE = "Zqxsonderregel Zqxlager only"   # used by one partner: must be replaced whole
CONFS = [0.34, 0.45, 0.62, 0.79, 0.81, 0.88, 0.93, 0.55, 0.97, 0.71, 0.86, 0.38, 0.99, 0.66]
OVERPAID_WITH_DECISION = (20, 41, 62)
OVERPAID_PLAIN = 83          # overpaid, plain full match, no decision
ROUNDING_R = (8, 19, 30, 41)  # 41 also has an overpayment decision
ROUNDING_P = 9               # payable that also has a classification decision
CORRECTED_R, REPEAT_R = (3, 25, 47), (6, 28, 50)
CORRECTED_P, REPEAT_P = (7, 19), (10,)
BOOKED_NOT_LATEST = 6
COMBINED_P = (1, 13)         # two payables of L00002 paid by one transfer
UNMATCHED_IN = [("75.25", "Zqxunbe Zqxkannt OHG", "Zqxanzahlung Zqxprojekt"),
                ("1200.00", "Zqxfremd Zqxzahler GmbH", "Zqxvorkasse Zqxauftrag 7"),
                ("310.40", "Zqxneu Zqxkunde e.K.", "Zqxrest Zqxbetrag"),
                ("88.10", "Zqxunbe Zqxkannt OHG", "Zqxnachzahlung"),
                ("5000.00", "Zqxgross Zqxanleger AG", "Zqxsicherheit Zqxleistung")]
UNMATCHED_OUT = [("-20.10", "Zqxrueck Zqxempfaenger GmbH", "Zqxerstattung Zqxmaerz"),
                 ("-150.00", "Zqxservice Zqxpartner KG", "Zqxgutschrift Zqxalt"),
                 ("-45.00", "Zqxrueck Zqxempfaenger GmbH", "Zqxkorrektur")]
USERS = [("Zqxlena Zqxleiter", "finance_lead", "everything"),
         ("Zqxbodo Zqxberater (extern)", "tax_advisor", "books and lineage; read-only"),
         ("Zqxhella Zqxinhaber", "owner", "overview")]


def tag(k):
    return SYL[k % 20] + SYL[(k // 20) % 20] + SYL[(k * 7 + 3) % 20]


def de_iban(bank_code, account):
    """German IBAN with valid check digits for a made-up bank code and account number."""
    bban = f"{bank_code}{account:010d}"
    check = 98 - int(bban + "131400") % 97  # D=13, E=14, then 00
    return f"DE{check:02d}{bban}"


def q(d):
    return str(Decimal(d).quantize(CENT, rounding=ROUND_HALF_UP))


def money(amount, currency="EUR"):
    return {"amount": q(amount), "currency": currency}


def core(name):
    """The name without its legal form, for the names this builder makes."""
    for form in sorted(LEGAL, key=len, reverse=True):
        if name.endswith(" " + form):
            return name[: -len(form) - 1]
    return name


def day(n):
    return (date(2024, 1, 2) + timedelta(days=n)).isoformat()


def _posting(account, debit=ZERO, credit=ZERO):
    return {"account": account, "debit": q(debit), "credit": q(credit)}


def _hist(file, row, load, gross, currency, status="open"):
    return {"file": file, "row": row, "load": load, "gross_in_export": money(gross, currency),
            "status_in_export": status}


def _opt(oid, label, effect):
    return {"id": oid, "label": label, "effect": effect}


def _partners():
    rows = [(f"K{i:05d}", "customer", i) for i in range(1, 31)] + \
           [(f"L{j:05d}", "supplier", j) for j in range(1, 13)]
    out = []
    for g, (pid, ptype, i) in enumerate(rows):
        country = (COUNTRIES.get(i, "DE") if i != 10 else None) if ptype == "customer" else "DE"
        if pid in MALFORMED_VAT:
            vat = MALFORMED_VAT[pid]
        elif country == "AT":
            vat = f"ATU{VAT_CORE}{g:04d}"
        else:
            vat = f"{country or 'DE'}{VAT_CORE}{g:05d}"
        iban = de_iban(IBAN_BANK_CODE, 5500000000 + g)
        city = SPECIAL_CITIES[pid] if pid in SPECIAL_CITIES else (None if g % 9 == 4 else CITIES[g % 6])
        out.append({
            "id": pid,
            "type": ptype,
            "name": SPECIAL_NAMES.get(pid) or f"Zqx{tag(g)} Zqx{tag(g + 60)}werk {LEGAL[g % 5]}",
            "contact_person": SPECIAL_CONTACTS.get(pid) or f"Zqx{tag(g + 120)} Zqx{tag(g + 180)}mann",
            "email": SPECIAL_EMAILS.get(pid) or f"zqx{tag(g + 120)}.post@zqx{tag(g)}-{g:02d}.test",
            "iban": iban,
            "vat_id": vat,
            "city": city,
            "country": country,
            "flags": list(FLAGS.get(pid, [])),
            "source": {"file": "partners.csv", "row": g + 2, "load": "load-01"},
        })
    by = {p["id"]: p for p in out}
    by["K00008"]["iban"] = by["K00007"]["iban"]  # the possible duplicate shares the IBAN
    return out


def build():
    """The six engine files, freshly built on every call (tests may change them)."""
    partners = _partners()
    pby = {p["id"]: p for p in partners}
    cust = [p for p in partners if p["type"] == "customer" and p["id"] != "K00030"]  # K00030: no invoices
    supp = [p for p in partners if p["type"] == "supplier"]
    rows = Counter({INITIAL: 1, DELTA: 1})

    def nr(file):
        rows[file] += 1
        return rows[file]

    invoices, meta = [], {}

    def history(k, corrected, repeat, gross, cur, not_latest=False):
        if corrected:
            h = [_hist(INITIAL, nr(INITIAL), "load-01", gross + 5, cur),
                 _hist(DELTA, nr(DELTA), "load-02", gross, cur, "corrected")]
            return h, h[-1], ["corrected_in_later_export"]
        if repeat:
            h = [_hist(INITIAL, nr(INITIAL), "load-01", gross, cur), _hist(INITIAL, nr(INITIAL), "load-01", gross, cur)]
            flags = ["repeated_in_the_same_export_file"]
            if not_latest:
                return h, h[0], flags + ["booked_version_is_not_the_latest"]
            return h, h[-1], flags
        h = [_hist(INITIAL, nr(INITIAL), "load-01", gross, cur)]
        return h, h[0], []

    # Receivables: invoices, credit notes, USD with fx ---------------------------------------
    for k in range(160):
        p = cust[k % 29]
        pid = p["id"]
        kind = "credit_note" if 150 <= k < 158 else "invoice"
        foreign = p["country"] not in ("DE", None)
        usd = kind == "invoice" and foreign and k % 2 == 0
        rate = 0 if foreign else (7 if k % 9 == 4 else 19)
        net = Decimal(100 + (k * 37) % 900) + Decimal((k * 13) % 100) / 100
        if kind == "credit_note":
            net = -net
        vat = (net * rate / 100).quantize(CENT, rounding=ROUND_HALF_UP)
        gross = net + vat
        cur = "USD" if usd else "EUR"
        fx = None
        if usd:
            fxr = Decimal("1.0850") if k % 4 else Decimal("1.1000")
            b_net = (net / fxr).quantize(CENT, rounding=ROUND_HALF_UP)
            b_vat, b_gross = ZERO, b_net
            fx = {"rate_date": day(k), "rate_usd_per_eur": str(fxr), "rule": FX_RULE}
        else:
            b_net, b_vat, b_gross = net, vat, gross
        if rate == 19:
            acct, vat_acct = "4400", "3806"
        elif rate == 7:
            acct, vat_acct = "4300", "3801"
        else:
            acct, vat_acct = ("4338" if usd else "4125"), None
        postings = [_posting("1400", debit=b_gross), _posting(acct, credit=b_net)]
        if vat_acct:
            postings.append(_posting(vat_acct, credit=b_vat))
        if kind == "credit_note":
            status, paid, open_ = "open_credit", ZERO, -gross
        elif k in OVERPAID_WITH_DECISION or k == OVERPAID_PLAIN:
            status, paid, open_ = "overpaid", gross + 10, ZERO
        elif usd and k % 4 == 0:
            status, paid, open_ = "overdue", ZERO, gross
        elif k % 25 == 11:
            paid = (gross / 2).quantize(CENT, rounding=ROUND_HALF_UP)
            status, open_ = "partially_paid", gross - paid
        elif k % 10 == 3:
            status, paid, open_ = "overdue", ZERO, gross
        elif k % 10 == 7:
            status, paid, open_ = "open", ZERO, gross
        else:
            status, paid, open_ = "paid", gross, ZERO
        h, src, flags = history(k, k in CORRECTED_R, k in REPEAT_R, gross, cur, k == BOOKED_NOT_LATEST)
        pname = p["name"]
        if pid == "K00001" and k % 2:
            pname = pname.upper()
        elif pid == "K00004":
            pname = core(pname)
        iid = f"RE-2024-{k + 1:05d}"
        inv = {
            "id": iid, "type": kind, "direction": "receivable", "date": day(k), "due_date": day(k + 30),
            "partner_id": pid, "partner_name": pname, "description": REV_DESCS[k % 6],
            "original": {"gross": money(gross, cur), "net": money(net, cur), "vat": money(vat, cur),
                         "vat_rate_percent": rate},
            "booked": {"gross": money(b_gross), "net": money(b_net), "vat": money(b_vat)},
        }
        if fx:
            inv["fx"] = fx
        inv.update({
            "classification": {"account": acct, "account_name": ACC[acct], "decided_by": "rule", "confidence": 1.0,
                               "rule": REV_RULES["usd" if usd else rate]},
            "postings": postings,
            "payment": {"paid": money(paid, cur), "open": money(open_, cur), "status": status},
            "history": h,
            "source": {"file": src["file"], "row": src["row"], "load": src["load"]},
            "flags": flags,
            "decision_ids": [],
        })
        invoices.append(inv)
        meta[iid] = {"k": k, "paid": paid, "gross": gross, "cur": cur, "net": net}

    # Payables: rule and model classifications -----------------------------------------------
    for j in range(40):
        p = supp[j % 12]
        pid = p["id"]
        net = Decimal(200 + (j * 53) % 1500) + Decimal((j * 29) % 100) / 100
        vat = (net * 19 / 100).quantize(CENT, rounding=ROUND_HALF_UP)
        gross = net + vat
        if j % 3 == 0:
            conf = CONFS[j // 3]
            desc, acct = MODEL_DESCS[(j // 3) % 4], "6300"
            cl = {"account": acct, "account_name": ACC[acct], "decided_by": "model", "confidence": conf,
                  "model_input": MODEL_INPUT}
            if conf < 0.8:
                cl["needs_review"] = True
        else:
            conf = 1.0
            acct = "6815" if (j % 12) % 2 == 0 else "6600"
            desc = RULE_DESCS[j % 5]
            rule = {"L00004": PARTNER_SPECIFIC_RULE, "L00005": f"Supplier rule '{core(p['name'])}'"}.get(
                pid, SUPPLIER_DEFAULT_RULE)
            cl = {"account": acct, "account_name": ACC[acct], "decided_by": "rule", "confidence": 1.0, "rule": rule}
        if j % 5 == 2:
            status, paid, open_ = "open", ZERO, gross
        elif j % 5 == 4:
            status, paid, open_ = "overdue", ZERO, gross
        else:
            status, paid, open_ = "paid", gross, ZERO
        h, src, flags = history(j, j in CORRECTED_P, j in REPEAT_P, gross, "EUR")
        iid = f"ER-{pid}-{161 + j:05d}"
        invoices.append({
            "id": iid, "type": "invoice", "direction": "payable", "date": day(j * 3), "due_date": day(j * 3 + 14),
            "partner_id": pid, "partner_name": p["name"], "description": desc,
            "original": {"gross": money(gross), "net": money(net), "vat": money(vat), "vat_rate_percent": 19},
            "booked": {"gross": money(gross), "net": money(net), "vat": money(vat)},
            "classification": cl,
            "postings": [_posting(acct, debit=net), _posting("1406", debit=vat), _posting("1600", credit=gross)],
            "payment": {"paid": money(paid), "open": money(open_), "status": status},
            "history": h,
            "source": {"file": src["file"], "row": src["row"], "load": src["load"]},
            "flags": flags,
            "decision_ids": [],
        })
        meta[iid] = {"j": j, "paid": paid, "gross": gross, "cur": "EUR", "net": net, "conf": conf}
    inv_by = {r["id"]: r for r in invoices}

    # Bank transactions -----------------------------------------------------------------------
    bank = []

    def tx(amount, currency, name, iban, reference, match, when, decision_ids=None):
        tid = f"TX{len(bank) + 1:06d}"
        t = {"id": tid, "booking_date": day(when), "value_date": day(when), "amount": money(amount, currency),
             "currency": currency, "counterparty_name": name, "counterparty_iban": iban, "reference": reference,
             "match": match, "source": {"file": BANK_FILE, "id": tid, "load": "load-04"}}
        if decision_ids is not None:
            t["decision_ids"] = decision_ids
        bank.append(t)
        return t

    def match(iids, kind, by, conf, account=None):
        m = {"invoices": iids, "kind": kind, "decided_by": by, "confidence": conf}
        if account:
            m["account"] = account
        return m

    def counterparty(p, n):
        if p["id"] == "K00001":
            return p["name"].upper()
        if p["id"] == "K00002":
            return "Zqxweiss Zqxhandel"          # sharp s written as ss, no legal form
        if p["id"] == "L00001":
            return "Zqxmüller Zqxbau KG"         # the data spells it ue
        return core(p["name"]) if n % 4 == 1 else p["name"]

    overpay_tx = {}
    for r in invoices:
        m_ = meta[r["id"]]
        p = pby[r["partner_id"]]
        status = r["payment"]["status"]
        if r["direction"] == "receivable":
            k = m_["k"]
            if status not in ("paid", "partially_paid", "overpaid"):
                continue
            kind = {"partially_paid": "partial", "overpaid": "overpayment"}.get(status, "full")
            if k == OVERPAID_PLAIN:
                kind = "full"
            fuzzy = k % 7 == 2
            if fuzzy:
                ref = f"Zqxzahlung {r['id']}" if k % 2 == 0 else f"Zqxzahlung Zqx{tag(k)} Maerz"
                by, conf = "fuzzy_reference", round(0.82 + (k % 17) / 100, 2)
            else:
                ref = f"Rechnung {r['id']} danke" if k % 5 == 1 else r["id"]
                by, conf = "rule", 1.0
            iban = "" if m_["cur"] == "USD" else p["iban"]
            t = tx(m_["paid"], m_["cur"], counterparty(p, k), iban, ref, match([r["id"]], kind, by, conf), k + 12,
                   [] if k in OVERPAID_WITH_DECISION else None)
            if k in OVERPAID_WITH_DECISION:
                overpay_tx[r["id"]] = t
        else:
            j = m_["j"]
            if status != "paid" or j in COMBINED_P:
                continue
            tx(-m_["gross"], "EUR", counterparty(p, j), p["iban"], r["id"], match([r["id"]], "full", "rule", 1.0), j * 3 + 10)
    a, b = (f"ER-L00002-{161 + j:05d}" for j in COMBINED_P)
    tx(-(meta[a]["gross"] + meta[b]["gross"]), "EUR", pby["L00002"]["name"], pby["L00002"]["iban"], f"{a} {b}",
       match([a, b], "combined", "rule", 1.0), 50)
    house_iban = de_iban(IBAN_BANK_CODE, 5599999999)
    for m in (1, 2, 3):
        tx(Decimal("-4.90"), "EUR", "Zqxhausbank eG", house_iban, f"Zqxkontofuehrung {m:02d}/2024",
           match([], "bank_fee", "rule", 1.0, "6855"), m * 30)
    unmatched_in, unmatched_out = [], []
    for n, (amount, name, ref) in enumerate(UNMATCHED_IN):
        unmatched_in.append(tx(Decimal(amount), "EUR", name, de_iban(IBAN_BANK_CODE, 5588000000 + n), ref, None,
                               60 + n, []))
    for n, (amount, name, ref) in enumerate(UNMATCHED_OUT):
        unmatched_out.append(tx(Decimal(amount), "EUR", name, de_iban(IBAN_BANK_CODE, 5577000000 + n), ref, None,
                                70 + n, []))

    # Decisions -------------------------------------------------------------------------------
    decisions = []

    def decision(dtype, title, question, options, suggested, refs, amount=None, why=None, conf=None):
        d = {"id": f"D{len(decisions) + 1:04d}", "type": dtype, "status": "open", "title": title,
             "question": question, "options": options, "suggested_option": suggested}
        if why is not None:
            d["why_suggested"] = why
        if conf is not None:
            d["confidence"] = conf
        d["amount_affected"] = amount
        d["references"] = refs
        decisions.append(d)
        return d

    def src_ref(iid):
        s = inv_by[iid]["source"]
        return {"invoice": iid, "file": s["file"], "row": s["row"]}

    for r in invoices:
        m_ = meta[r["id"]]
        if r["classification"]["decided_by"] == "model" and m_["conf"] < 0.8:
            d = decision(
                "uncertain_classification", f"{r['id']}: '{r['description']}' could be booked to another account",
                "Which account should this supplier invoice be booked to?",
                [_opt(a, f"{a} {ACC[a]}", f"Books the net amount to {a}.") for a in ("6300", "6600", "6815", "6825")],
                "6815", [src_ref(r["id"])], amount=money(m_["net"]),
                why="Similar invoices from this supplier went to 6815; the model's confidence is below 0.80.",
                conf=m_["conf"])
            r["decision_ids"].append(d["id"])
    for t in unmatched_in:
        amount = t["amount"]["amount"]
        d = decision("unmatched_receipt", f"Receipt of {amount} EUR from {t['counterparty_name']} without an invoice",
                     "Where should this money go?",
                     [_opt("leave_open", "Leave open", "Stays on the suspense account."),
                      _opt("book_as_revenue", "Book as other income", "Books it as other income."),
                      _opt("pick_invoice", "Pick an invoice", "Links the payment to an open invoice.")],
                     "leave_open", [{"transaction": t["id"]}], amount=money(amount),
                     why=f"The bank text '{t['reference']}' has no invoice number in it.")
        t["decision_ids"].append(d["id"])
    rounding = [f"RE-2024-{k + 1:05d}" for k in ROUNDING_R] + \
        [r["id"] for r in invoices if r["direction"] == "payable" and meta[r["id"]]["j"] == ROUNDING_P]
    for iid in rounding:
        d = decision("rounding_difference", f"Difference of 0.01 EUR on {iid}", "Which amount should count?",
                     [_opt("use_net_plus_vat", "Use net plus VAT", "Changes the VAT by 0.01 EUR."),
                      _opt("keep_gross", "Keep the gross amount", "Books the difference as rounding.")],
                     "use_net_plus_vat", [src_ref(iid)], amount=money("0.01"),
                     why="Net plus VAT gives 0.01 EUR more than the gross; the export rounded each line.")
        inv_by[iid]["decision_ids"].append(d["id"])
    for k in OVERPAID_WITH_DECISION:
        iid = f"RE-2024-{k + 1:05d}"
        t = overpay_tx[iid]
        d = decision("overpayment", f"Overpayment of 10.00 EUR on {iid}", "What should happen to the extra amount?",
                     [_opt("keep_as_credit", "Keep as credit", "Keeps the money as credit for the customer."),
                      _opt("refund_customer", "Pay it back", "Pays the money back to the customer.")],
                     "keep_as_credit", [{"invoice": iid}, {"transaction": t["id"]}], amount=money("10.00"))
        t["decision_ids"].append(d["id"])   # not mirrored on the invoice, as in the engine output
    for t in unmatched_out:
        amount = t["amount"]["amount"].lstrip("-")
        d = decision("unexplained_refund", f"Refund of {amount} EUR to {t['counterparty_name']}",
                     "What was this refund for?",
                     [_opt("pick_credit_note", "Pick a credit note", "Links the refund to an open credit note."),
                      _opt("book_as_expense", "Book as expense", "Books it as other expense.")],
                     "pick_credit_note", [{"transaction": t["id"]}], amount=money(amount))
        t["decision_ids"].append(d["id"])
    for pid in ("K00009", "L00002"):
        p = pby[pid]
        decision("malformed_vat_id", f"VAT ID '{p['vat_id']}' of {p['name']} is malformed",
                 "What should happen with this VAT ID?",
                 [_opt("ask_partner", "Ask the partner", "Sends a request for the VAT ID."),
                  _opt("keep_as_is", "Keep as it is", "Keeps the value; the VAT return may need it.")],
                 None, [{"partner": pid}])
    decision("missing_country", f"{pby['K00010']['name']} has no country", "Which country is this partner in?",
             [_opt("set_country_de", "Set to Germany", "Sets the country to DE."),
              _opt("ask_partner", "Ask the partner", "Sends a request for the address.")],
             None, [{"partner": "K00010"}])
    decision("possible_duplicate_partner",
             f"'{pby['K00007']['name']}' and '{pby['K00008']['name']}' may be the same partner",
             "Are these two records one partner?",
             [_opt("merge", "Merge them", "Keeps one record and moves the invoices to it."),
              _opt("keep_both", "Keep both", "Keeps two separate records.")],
             "keep_both", [{"partner": "K00007"}, {"partner": "K00008"}],
             why="Same IBAN, and the names differ only in the legal form; same city.")

    accounts = [{"account": a, "name": n, "type": t} for a, n, t in ACCOUNTS]
    summary = _summary(invoices, bank, decisions, partners)
    return {"summary": summary, "invoices": invoices, "bank_transactions": bank, "decisions": decisions,
            "partners": partners, "accounts": accounts}


def _summary(invoices, bank, decisions, partners):
    debit = sum(Decimal(p["debit"]) for r in invoices for p in r["postings"])
    credit = sum(Decimal(p["credit"]) for r in invoices for p in r["postings"])
    totals = defaultdict(Decimal)
    open_items = {"receivable": ZERO, "payable": ZERO}
    for r in invoices:
        g = r["original"]["gross"]
        totals[f"{r['direction']}:{r['type']}:{g['currency']}"] += Decimal(g["amount"])
        if r["type"] == "invoice" and r["payment"]["open"]["currency"] == "EUR":
            open_items[r["direction"]] += Decimal(r["payment"]["open"]["amount"])
    by_type = Counter(d["type"] for d in decisions)
    t0, t1 = "2024-06-30T09:00:00+02:00", "2024-06-30T09:12:00+02:00"
    return {
        "customer": {
            "name": CUSTOMER_NAME, "base_currency": "EUR", "chart_of_accounts": "SKR04",
            "migration_started": "2024-06-30",
            "users": [{"name": n, "role": r, "can_see": c} for n, r, c in USERS],
        },
        "loads": [
            {"id": "load-01", "kind": "initial_export", "file": INITIAL, "status": "succeeded",
             "started_at": t0, "finished_at": t1},
            {"id": "load-02", "kind": "delta_export", "file": DELTA, "status": "succeeded",
             "started_at": t0, "finished_at": t1},
            {"id": "load-03", "kind": "bank_statement", "file": BANK_FILE, "status": "failed",
             "started_at": t0, "finished_at": t1, "failed_step": "reconcile",
             "rows_processed_before_failure": 811, "error": LOAD_ERROR},
            {"id": "load-04", "kind": "bank_statement", "file": BANK_FILE, "status": "succeeded",
             "started_at": t0, "finished_at": t1, "retry_of": "load-03"},
        ],
        "counts": {
            "invoice_rows_read": sum(len(r["history"]) for r in invoices) + 5,
            "duplicate_rows_removed": 5,
            "rows_rejected": 0,
            "invoices_loaded": len(invoices),
            "invoices_corrected_in_later_export": sum(
                1 for r in invoices if any(h["status_in_export"] == "corrected" for h in r["history"])),
            "partners_loaded": len(partners),
            "bank_transactions_loaded": len(bank),
            "bank_transactions_matched": sum(1 for t in bank if t["match"] is not None),
            "open_decisions": len(decisions),
            "open_decisions_by_type": {t: by_type[t] for t in sorted(by_type)},
        },
        "balance_check": {"balanced": debit == credit, "debits_eur": q(debit), "credits_eur": q(credit)},
        "open_items_eur_only": {"note": OPEN_NOTE, "receivables": q(open_items["receivable"]),
                                "payables": q(open_items["payable"])},
        "totals_by_currency_original": {k: q(v) for k, v in sorted(totals.items())},
    }


# --------------------------------------------------------------------------- lookups for tests

def partner(data, pid):
    return next(p for p in data["partners"] if p["id"] == pid)


def decisions_of(data, dtype):
    return [d for d in data["decisions"] if d["type"] == dtype]


def planted_runs(data):
    """Letters+digits forms (case-folded, everything else removed) of the planted IBANs and VAT IDs.

    Every planted IBAN carries IBAN_BANK_CODE; fake IBANs use bank code 00000000, so the bank code
    turning up in any output string means an original IBAN survived in some form. VAT IDs: the full
    value and, when it has 7+ digits, its digit run.
    """
    runs = {IBAN_BANK_CODE}
    for p in data.get("partners", []):
        v = p.get("vat_id")
        if isinstance(v, str):
            norm = re.sub(r"[\W_]+", "", v.casefold())
            digits = re.sub(r"\D", "", v)
            if len(digits) >= 5:
                runs.add(norm)
            if len(digits) >= 7:
                runs.add(digits)
    return sorted(runs)
