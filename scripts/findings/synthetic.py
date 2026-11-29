"""Synthetic engine output for the findings tests. Every value is made up.

Nothing here reads, lists or points at the real engine output. Two builders:

- rich(): a handful of records, field for field as in profile/profile.txt. Every
  personal or free-text value carries the planted marker CANARY ("qzv", any case);
  fake record ids, IBANs and VAT IDs are listed in MARKERS. Small enough that every
  expected figure in the tests was worked out by hand.
- checklist(): full-size records shaped so every expected value in
  docs/data-findings-checklist.md holds (1,877 rows read, 1,770 invoices, ...).

run_main() writes a dataset to a fresh temp folder outside the repository and runs
common.main() on it with DATA_DIR pointing there.
"""
import io
import json
import shutil
import sys
import tempfile
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
import common  # noqa: E402

REPO_ROOT = common.REPO_ROOT
CANARY = "qzv"


def de_iban(bank_code, account):
    """A valid-looking German IBAN (correct mod-97 check digits) for made-up numbers."""
    bban = f"{bank_code:08d}{account:010d}"
    check = 98 - int(bban + "131400") % 97  # D=13, E=14, then 00
    return f"DE{check:02d}{bban}"


IBANS = [de_iban(76543210, 9100000000 + n) for n in range(1, 7)]
VAT_IDS = ["DE813572468", "ATU81357246", "DE824681357", "DE81357", "qzv/na"]
INVOICE_IDS = ["RE-2024-81001", "RE-2024-81002", "RE-2024-81003",
               "ER-L20001-81004", "ER-L20002-81005", "RE-2024-81006"]
PARTNER_IDS = ["K10001", "K10002", "K10003", "L20001", "L20002"]
DECISION_IDS = [f"D{n:04d}" for n in range(1, 12)]
TX_IDS = [f"TX81000{n}" for n in range(1, 10)]
EMAILS = [f"kontakt.qzv{n}@example.invalid" for n in range(1, 6)]
RECORD_IDS = INVOICE_IDS + PARTNER_IDS + DECISION_IDS + TX_IDS
# Digit cores of the ids and accounts, in case a script printed an id without its letters.
ID_CORES = ["81001", "81002", "81003", "81004", "81005", "81006", "810001", "810009",
            "10001", "10002", "10003", "20001", "20002", "L20001", "L20002"]
MARKERS = IBANS + [i[4:] for i in IBANS] + VAT_IDS[:3] + ["813572468", "81357246", "DE81357"] + \
    EMAILS + RECORD_IDS + ID_CORES

LOAD_ERROR = "Bank statement row 812 could not be reconciled. Nothing was booked; the load was retried."
CAN_SEE = {"finance_lead": "everything", "tax_advisor": "books and lineage; read-only", "owner": "overview"}
MODEL_INPUT = "description and amount; partner country, VAT rate"
FX_RULE = "ECB reference rate of the invoice date; booked EUR = original USD / rate"
OPEN_NOTE = "USD items are not included; see totals_by_currency_original."
DELTA = "invoices_delta_2024-03-01.csv"


def m(amount, currency="EUR"):
    return {"amount": amount, "currency": currency}


def post(account, debit="0.00", credit="0.00"):
    return {"account": account, "debit": debit, "credit": credit}


def hist(file, row, load, gross, currency="EUR", status="open"):
    return {"file": file, "row": row, "load": load, "gross_in_export": m(gross, currency), "status_in_export": status}


def _invoice(iid, kind, direction, date, due, pid, pname, desc, amounts, rate, cl, postings, pay, history,
             currency="EUR", booked=None, fx=None, flags=(), decision_ids=()):
    gross, net, vat = amounts
    bg, bn, bv = booked or amounts
    last = history[-1]
    inv = {
        "id": iid, "type": kind, "direction": direction, "date": date, "due_date": due,
        "partner_id": pid, "partner_name": pname, "description": desc,
        "original": {"gross": m(gross, currency), "net": m(net, currency), "vat": m(vat, currency),
                     "vat_rate_percent": rate},
        "booked": {"gross": m(bg), "net": m(bn), "vat": m(bv)},
        "classification": cl, "postings": postings,
        "payment": {"paid": m(pay[0], currency), "open": m(pay[1], currency), "status": pay[2]},
        "history": history,
        "source": {"file": last["file"], "row": last["row"], "load": last["load"]},
        "flags": list(flags), "decision_ids": list(decision_ids),
    }
    if fx:
        inv["fx"] = fx
    return inv


def _cl(account, name, conf, by, extra):
    out = {"account": account, "account_name": name, "confidence": conf, "decided_by": by}
    out.update(extra)
    return out


def _tx(n, amount, ref, match, currency="EUR", iban_ix=0, name="Qzv Alpha Handel GmbH", decision_ids=None):
    tid = TX_IDS[n - 1]
    tx = {
        "id": tid, "amount": m(amount, currency), "currency": currency,
        "booking_date": f"2024-03-{n:02d}", "value_date": f"2024-03-{n:02d}",
        "counterparty_name": name, "counterparty_iban": "" if currency == "USD" else IBANS[iban_ix],
        "reference": ref, "match": match,
        "source": {"file": "bank_transactions.json", "id": tid, "load": "load-04"},
    }
    if decision_ids:
        tx["decision_ids"] = decision_ids
    return tx


def _match(invoices, kind, by, conf, account=None):
    out = {"invoices": invoices, "kind": kind, "decided_by": by, "confidence": conf}
    if account:
        out["account"] = account
    return out


def _opt(oid, label, effect):
    return {"id": oid, "label": label, "effect": effect}


def _decision(n, dtype, title, options, suggested, refs, amount=None, why=None, conf=None):
    d = {"id": DECISION_IDS[n - 1], "type": dtype, "status": "open", "title": title,
         "question": f"Qzv question {n}?", "options": options, "suggested_option": suggested,
         "amount_affected": amount, "references": refs}
    if why is not None:
        d["why_suggested"] = why
    if conf is not None:
        d["confidence"] = conf
    return d


def rich():
    """Small hand-checkable dataset with planted personal markers. A fresh copy on every call."""
    R, I = "rule", "invoices.csv"
    rule = {"rule": "Qzv rule for this partner, 19 % USt"}
    model = {"model_input": MODEL_INPUT}
    invoices = [
        _invoice(INVOICE_IDS[0], "invoice", "receivable", "2024-02-01", "2024-03-02", "K10001",
                 "Qzv Alpha Handel GmbH", "Qzv Werkzeugset Alpha", ("119.00", "100.00", "19.00"), 19,
                 _cl("4400", "Qzv Erloese 19 % USt", 1.0, R, rule),
                 [post("1400", debit="119.00"), post("4400", credit="100.00"), post("3806", credit="19.00")],
                 ("119.00", "0.00", "paid"), [hist(I, 2, "load-01", "119.00")]),
        _invoice(INVOICE_IDS[1], "invoice", "receivable", "2024-02-10", "2024-03-10", "K10002",
                 "Qzv Beta Export AG", "Qzv Bohrmaschine Export", ("110.00", "110.00", "0.00"), 0,
                 _cl("4400", "Qzv Erloese 19 % USt", 0.62, "model", dict(model, needs_review=True)),
                 [post("1400", debit="100.00"), post("4400", credit="100.00")],
                 ("0.00", "110.00", "overdue"),
                 [hist(I, 3, "load-01", "120.00", "USD"), hist(DELTA, 2, "load-02", "110.00", "USD", "corrected")],
                 currency="USD", booked=("100.00", "100.00", "0.00"),
                 fx={"rate_date": "2024-02-10", "rate_usd_per_eur": "1.1000", "rule": FX_RULE},
                 flags=["corrected_in_later_export"], decision_ids=["D0001", "D0011"]),
        _invoice(INVOICE_IDS[2], "credit_note", "receivable", "2024-02-15", "2024-03-15", "K10001",
                 "Qzv Alpha Handel GmbH", "Gutschrift Qzv zu RE-2024-81001", ("-59.50", "-50.00", "-9.50"), 19,
                 _cl("4400", "Qzv Erloese 19 % USt", 0.8, R, {"rule": "Qzv rule for credit notes"}),
                 [post("4400", debit="-50.00"), post("3806", debit="-9.50"), post("1400", credit="-59.50")],
                 ("0.00", "59.50", "open_credit"), [hist(I, 4, "load-01", "-59.50")]),
        _invoice(INVOICE_IDS[3], "invoice", "payable", "2024-02-20", "2024-03-20", "L20001",
                 "Qzv Gamma Lager KG", "Qzv Lagerregal", ("238.00", "200.00", "38.00"), 19,
                 _cl("6300", "Qzv Sonstige", 0.79, "model", dict(model, needs_review=True)),
                 [post("6300", debit="200.00"), post("1406", debit="38.00"), post("1600", credit="238.00")],
                 ("0.00", "238.00", "open"),
                 [hist(I, 5, "load-01", "238.00"), hist(DELTA, 3, "load-02", "238.00")],
                 decision_ids=["D0002"]),
        _invoice(INVOICE_IDS[4], "invoice", "payable", "2024-03-01", "2024-03-31", "L20002",
                 "Qzv Delta Fracht SARL", "Qzv Fracht", ("50.00", "50.00", "0.00"), 0,
                 _cl("6837", "Qzv Fremdleistungen", 1.0, R, {"rule": "Qzv rule for freight"}),
                 [post("6837", debit="50.00"), post("1600", credit="50.00")],
                 ("60.00", "0.00", "overpaid"), [hist(I, 6, "load-01", "50.00")]),
        _invoice(INVOICE_IDS[5], "invoice", "receivable", "2024-03-05", "2024-04-04", "K10003",
                 "Qzv Epsilon Bau GmbH", "Qzv Kompressor", ("1190.00", "1000.00", "190.00"), 19,
                 _cl("4400", "Qzv Erloese 19 % USt", 0.95, "model", dict(model)),
                 [post("1400", debit="1190.00"), post("4400", credit="1000.00"), post("3806", credit="189.99")],
                 ("500.00", "690.00", "partially_paid"), [hist(I, 7, "load-01", "1190.00")],
                 decision_ids=["D0005"]),
    ]
    bank = [
        _tx(1, "119.00", "RE-2024-81001", _match(["RE-2024-81001"], "full", R, 1.0)),
        _tx(2, "500.00", "Qzv Anzahlung Kompressor", _match(["RE-2024-81006"], "partial", "fuzzy_reference", 0.8),
            iban_ix=2, name="Qzv Epsilon Bau GmbH"),
        _tx(3, "-60.00", "Qzv Fracht ER-L20002-81005", _match(["ER-L20002-81005"], "overpayment", R, 0.95),
            iban_ix=4, name="Qzv Delta Fracht SARL", decision_ids=["D0006"]),
        _tx(4, "-2.50", "Qzv Kontofuehrung", _match([], "bank_fee", R, 1.0, account="6855"),
            iban_ix=5, name="Qzv Hausbank eG"),
        _tx(5, "75.25", "Qzv unbekannte Zahlung", None, iban_ix=1, name="Qzv Unbekannt OHG", decision_ids=["D0003"]),
        _tx(6, "-20.10", "Qzv Rueckbuchung", None, iban_ix=1, name="Qzv Unbekannt OHG", decision_ids=["D0004"]),
        _tx(7, "33.00", "Qzv USD Zahlung", None, currency="USD", name="Qzv Overseas Inc."),
        _tx(8, "190.00", "Qzv Rest Kompressor", _match(["RE-2024-81006"], "partial", "fuzzy_reference", 0.79),
            iban_ix=2, name="Qzv Epsilon Bau GmbH"),
        _tx(9, "-288.00", "Qzv Sammelzahlung", _match(["ER-L20001-81004", "ER-L20002-81005"], "combined", R, 0.9),
            iban_ix=3, name="Qzv Gamma Lager KG"),
    ]
    two = lambda a, b: [_opt(a[0], a[1], a[2]), _opt(b[0], b[1], b[2])]  # noqa: E731
    keep = two(("keep_as_credit", "Qzv keep as credit", "Qzv keeps the money as credit."),
               ("refund", "Qzv refund", "Qzv pays the money back."))
    vat_id_opts = two(("ask_partner", "Qzv ask partner", "Qzv sends a request for the VAT ID."),
                      ("ignore", "Qzv ignore", "Qzv keeps the value as it is."))
    decisions = [
        _decision(1, "uncertain_classification", "RE-2024-81002: 'Qzv Beta' could be booked elsewhere",
                  two(("4400", "4400 Qzv Erloese hoch", "Qzv books the sale at the higher rate."),
                      ("4300", "4300 Qzv Erloese niedrig", "Qzv books the sale at the lower rate.")),
                  "4400", [{"invoice": "RE-2024-81002"}, {"file": "invoices.csv", "row": 3}],
                  amount=m("100.00"), why="Qzv why one", conf=0.62),
        _decision(2, "uncertain_classification", "ER-L20001-81004: 'Qzv Gamma' could be advertising",
                  two(("6300", "6300 Qzv Sonstige", "Qzv books as other expense."),
                      ("6600", "6600 Qzv Werbung", "Qzv books as advertising.")),
                  "6600", [{"invoice": "ER-L20001-81004", "file": DELTA, "row": 3}],
                  amount=m("200.00"), conf=0.45),
        _decision(3, "unmatched_receipt", "Qzv receipt of 75.25 EUR without an invoice",
                  two(("leave_open", "Qzv leave open", "Qzv stays on the suspense account."),
                      ("book_as_revenue", "Qzv book as revenue", "Qzv books it as other income.")),
                  "leave_open", [{"transaction": "TX810005"}], amount=m("75.25"), why="Qzv why three"),
        _decision(4, "unexplained_refund", "Qzv refund of 20.10 EUR",
                  two(("pick_credit_note", "Qzv pick credit note", "Qzv links the refund to a credit note."),
                      ("book_as_expense", "Qzv book as expense", "Qzv books it as an expense.")),
                  "pick_credit_note", [{"transaction": "TX810006"}], amount=m("20.10"), why="Qzv why four"),
        _decision(5, "rounding_difference", "Qzv difference of 0.01 EUR on RE-2024-81006",
                  two(("use_net_plus_vat", "Qzv use net plus VAT", "Qzv changes the VAT by 0.01 EUR."),
                      ("keep_gross", "Qzv keep gross", "Qzv keeps the gross amount.")),
                  "use_net_plus_vat", [{"invoice": "RE-2024-81006"}], amount=m("0.01"), why="Qzv why five"),
        _decision(6, "overpayment", "Qzv overpayment of 10.00 EUR", keep, "keep_as_credit",
                  [{"transaction": "TX810003"}], amount=m("10.00"), why="Qzv why six"),
        _decision(7, "malformed_vat_id", "Qzv VAT ID of partner one", vat_id_opts, None, [{"partner": "L20001"}]),
        _decision(8, "malformed_vat_id", "Qzv VAT ID of partner two", vat_id_opts, None, [{"partner": "L20002"}]),
        _decision(9, "missing_country", "Qzv partner without country",
                  two(("set_country", "Qzv set country", "Qzv sets the country."),
                      ("ignore", "Qzv ignore", "Qzv keeps the value as it is.")),
                  None, [{"partner": "K10003"}]),
        _decision(10, "possible_duplicate_partner", "Qzv Beta and Qzv Delta may be one partner",
                  two(("merge", "Qzv merge", "Qzv merges the two partners."),
                      ("keep_both", "Qzv keep both", "Qzv keeps both partners.")),
                  "merge", [{"partner": "K10002"}, {"partner": "L20002"}]),
        _decision(11, "overpayment", "Qzv overpayment of 5.00 USD", keep, "keep_as_credit",
                  [{"invoice": "RE-2024-81002"}], amount=m("5.00", "USD"), why="Qzv why eleven"),
    ]
    partner_rows = [
        ("K10001", "customer", "Qzv Alpha Handel GmbH", "Erwina Qzvalpha", "Qzvburg", "DE", []),
        ("K10002", "customer", "Qzv Beta Export AG", "Bodo Qzvbeta", "Qzvdorf", "AT", ["possible_duplicate"]),
        ("K10003", "customer", "Qzv Epsilon Bau GmbH", "Hella Qzvepsilon", None, None, ["missing_country"]),
        ("L20001", "supplier", "Qzv Gamma Lager KG", "Udo Qzvgamma", "Qzvhafen", "DE", ["malformed_vat_id"]),
        ("L20002", "supplier", "Qzv Delta Fracht SARL", "Lise Qzvdelta", "Qzvville", "FR",
         ["malformed_vat_id", "possible_duplicate"]),
    ]
    partners = [{"id": pid, "type": t, "name": name, "contact_person": person, "email": EMAILS[k],
                 "iban": IBANS[k], "vat_id": VAT_IDS[k], "city": city, "country": country, "flags": flags,
                 "source": {"file": "partners.csv", "row": k + 2, "load": "load-01"}}
                for k, (pid, t, name, person, city, country, flags) in enumerate(partner_rows)]
    accounts = [{"account": a, "name": n, "type": t} for a, n, t in [
        ("1200", "Bank", "asset"),
        ("1400", "Forderungen aus Lieferungen und Leistungen", "asset"),
        ("1406", "Abziehbare Vorsteuer 19 %", "asset"),
        ("1600", "Verbindlichkeiten aus Lieferungen und Leistungen", "liability"),
        ("3806", "Umsatzsteuer 19 %", "liability"),
        ("4300", "Erloese 7 % USt", "revenue"),
        ("4400", "Erloese 19 % USt", "revenue"),
        ("6300", "Sonstige betriebliche Aufwendungen", "expense"),
        ("6600", "Werbekosten", "expense"),
        ("6855", "Nebenkosten des Geldverkehrs", "expense"),
    ]]
    by_type = {}
    for d in decisions:
        by_type[d["type"]] = by_type.get(d["type"], 0) + 1
    t0, t1 = "2024-06-30T09:00:00+02:00", "2024-06-30T09:05:00+02:00"
    summary = {
        "customer": {
            "name": "Qzv Probewerk GmbH", "base_currency": "EUR", "chart_of_accounts": "SKR04",
            "migration_started": "2024-06-30",
            "users": [{"name": "Erwina Qzvlead", "role": "finance_lead", "can_see": CAN_SEE["finance_lead"]},
                      {"name": "Bodo Qzvadvisor (extern)", "role": "tax_advisor", "can_see": CAN_SEE["tax_advisor"]},
                      {"name": "Hella Qzvowner", "role": "owner", "can_see": CAN_SEE["owner"]}],
        },
        "loads": [
            {"id": "load-01", "kind": "initial_export", "file": "invoices.csv", "status": "succeeded",
             "started_at": t0, "finished_at": t1},
            {"id": "load-02", "kind": "delta_export", "file": DELTA, "status": "succeeded",
             "started_at": t0, "finished_at": t1},
            {"id": "load-03", "kind": "bank_statement", "file": "bank_statement.csv", "status": "failed",
             "failed_step": "reconcile", "error": LOAD_ERROR, "rows_processed_before_failure": 811,
             "started_at": t0, "finished_at": t1},
            {"id": "load-04", "kind": "bank_statement", "file": "bank_statement.csv", "status": "succeeded",
             "retry_of": "load-03", "started_at": t0, "finished_at": t1},
        ],
        "counts": {
            "invoice_rows_read": 9, "duplicate_rows_removed": 1, "rows_rejected": 0, "invoices_loaded": 6,
            "invoices_corrected_in_later_export": 1, "partners_loaded": 5, "bank_transactions_loaded": 9,
            "bank_transactions_matched": 6, "open_decisions": 11, "open_decisions_by_type": by_type,
        },
        "balance_check": {"balanced": True, "debits_eur": "1637.50", "credits_eur": "1637.49"},
        "open_items_eur_only": {"note": OPEN_NOTE, "receivables": "749.50", "payables": "238.00"},
        "totals_by_currency_original": {
            "payable:invoice:EUR": "288.01",  # deliberately one cent off the recount (288.00)
            "receivable:credit_note:EUR": "-59.50",
            "receivable:invoice:EUR": "1309.00",
            "receivable:invoice:USD": "110.00",
        },
    }
    return {"summary": summary, "invoices": invoices, "bank_transactions": bank, "decisions": decisions,
            "partners": partners, "accounts": accounts}


EXPECTED_TYPES = {"uncertain_classification": 89, "unmatched_receipt": 25, "rounding_difference": 24,
                  "overpayment": 18, "unexplained_refund": 8, "malformed_vat_id": 2, "missing_country": 1,
                  "possible_duplicate_partner": 1}


def checklist():
    """Full-size dataset on which every checklist expected value holds. A fresh copy on every call."""
    invoices = []
    for k in range(1770):
        recv = k < 1320
        iid = f"RE-2024-{k + 1:05d}" if recv else f"ER-L{k % 60 + 1:05d}-{k + 1:05d}"
        pid = f"K{k % 101 + 1:05d}" if recv else f"L{k % 60 + 1:05d}"
        cur = "USD" if k == 200 else "EUR"
        amount = "7239183.08" if k == 1769 else "10000.00"  # 1,769 x 10,000 + 7,239,183.08 = 24,929,183.08
        is_open = {100: "5216558.36", 1400: "999978.99", 200: "1000.00"}.get(k, "0.00")
        h = [hist("invoices.csv", k + 2, "load-01", "1000.00", cur)]
        if k < 35:  # 35 re-exported invoices; 17 of them marked corrected
            h.append(hist(DELTA, k + 2, "load-02", "1000.00", cur, "corrected" if k < 17 else "open"))
        invoices.append({
            "id": iid, "type": "credit_note" if 1280 <= k < 1320 else "invoice",
            "direction": "receivable" if recv else "payable", "date": "2024-02-01", "due_date": "2024-03-01",
            "partner_id": pid, "partner_name": f"Qzv Partner {k % 7}", "description": "Qzv Ware",
            "original": {"gross": m("1000.00", cur), "net": m("1000.00", cur), "vat": m("0.00", cur),
                         "vat_rate_percent": 0},
            "booked": {"gross": m("1000.00"), "net": m("1000.00"), "vat": m("0.00")},
            "classification": {"account": "4400" if recv else "6300", "account_name": "Qzv Konto",
                               "confidence": 1.0, "decided_by": "rule", "rule": "Qzv rule"},
            "postings": [post("1400" if recv else "6300", debit=amount), post("4400" if recv else "1600", credit=amount)],
            "payment": {"paid": m("0.00", cur), "open": m(is_open, cur), "status": "open"},
            "history": h, "source": {"file": h[-1]["file"], "row": h[-1]["row"], "load": h[-1]["load"]},
            "flags": [], "decision_ids": [],
        })
    bank = [{"id": f"TX{n:06d}", "amount": m("10.00"), "currency": "EUR", "booking_date": "2024-03-01",
             "value_date": "2024-03-01", "counterparty_name": "Qzv Zahler", "counterparty_iban": IBANS[0],
             "reference": "Qzv Ref",
             "match": ({"invoices": [f"RE-2024-{n % 1280 + 1:05d}"], "kind": "full", "decided_by": "rule",
                        "confidence": 1.0} if n < 1329 else None),
             "source": {"file": "bank_transactions.json", "id": f"TX{n:06d}", "load": "load-04"}}
            for n in range(1362)]
    decisions = []
    for dtype, n in EXPECTED_TYPES.items():
        for _ in range(n):
            decisions.append({"id": f"D{len(decisions) + 1:04d}", "type": dtype, "status": "open",
                              "title": "Qzv title", "question": "Qzv question?",
                              "options": [_opt("leave_open", "Qzv label", "Qzv effect.")],
                              "suggested_option": "leave_open", "amount_affected": m("1.00"), "references": []})
    partners = [{"id": f"K{n:05d}", "type": "customer"} for n in range(1, 102)] + \
               [{"id": f"L{n:05d}", "type": "supplier"} for n in range(1, 61)]
    for k, p in enumerate(partners):
        p.update({"name": "Qzv Firma", "contact_person": "Qzv Person", "email": EMAILS[0], "iban": IBANS[0],
                  "vat_id": "DE813572468", "city": "Qzvstadt", "country": "DE", "flags": [],
                  "source": {"file": "partners.csv", "row": k + 2, "load": "load-01"}})
    summary = rich()["summary"]
    summary["counts"] = {
        "invoice_rows_read": 1877, "duplicate_rows_removed": 72, "rows_rejected": 0, "invoices_loaded": 1770,
        "invoices_corrected_in_later_export": 17, "partners_loaded": 161, "bank_transactions_loaded": 1362,
        "bank_transactions_matched": 1329, "open_decisions": 168, "open_decisions_by_type": dict(EXPECTED_TYPES),
    }
    summary["balance_check"] = {"balanced": True, "debits_eur": "24929183.08", "credits_eur": "24929183.08"}
    summary["open_items_eur_only"] = {"note": OPEN_NOTE, "receivables": "5216558.36", "payables": "999978.99"}
    summary.pop("totals_by_currency_original")
    accounts = rich()["accounts"]
    return {"summary": summary, "invoices": invoices, "bank_transactions": bank, "decisions": decisions,
            "partners": partners, "accounts": accounts}


# --------------------------------------------------------------------------- running

class TempFolder:
    """A fresh folder outside the repository, removed afterwards."""

    def __enter__(self):
        self.path = Path(tempfile.mkdtemp(prefix="findings-synthetic-")).resolve()
        if self.path == REPO_ROOT or REPO_ROOT in self.path.parents:
            shutil.rmtree(self.path)
            raise RuntimeError("the temp folder must sit outside the repository")
        return self.path

    def __exit__(self, *exc):
        shutil.rmtree(self.path, ignore_errors=True)
        return False


def write(data, folder):
    for stem, value in data.items():
        (Path(folder) / f"{stem}.json").write_text(json.dumps(value), encoding="utf-8")


def main_on(folder, sections=None):
    """common.main with DATA_DIR=folder. Returns (exit code, stdout, stderr)."""
    if sections is None:
        import run_all
        sections = run_all.SECTIONS
    out, err = io.StringIO(), io.StringIO()
    code = common.main(sections, env={"DATA_DIR": str(folder)}, out=out, err=err)
    return code, out.getvalue(), err.getvalue()


def run_main(data, sections=None):
    """Write data to a temp folder and run common.main on it. Returns (exit code, stdout, stderr)."""
    with TempFolder() as folder:
        write(data, folder)
        return main_on(folder, sections)


def put(data, path, value):
    """Set data[path[0]][path[1]]... = value."""
    node = data
    for key in path[:-1]:
        node = node[key]
    node[path[-1]] = value
    return data


def values(lines, section, qid, label):
    """Every value printed for `[section.qid] label: value`, from a list of lines or one text."""
    if isinstance(lines, str):
        lines = lines.splitlines()
    head = f"[{section}.{qid}] {label}: "
    return [line[len(head):] for line in lines if line.startswith(head)]


def value(lines, section, qid, label):
    found = values(lines, section, qid, label)
    if len(found) != 1:
        raise AssertionError(f"expected one line [{section}.{qid}] {label}, found {len(found)}")
    return found[0]
