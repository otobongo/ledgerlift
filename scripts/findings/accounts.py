#!/usr/bin/env python3
"""Checklist question on accounts.json (q1): does every account used exist in the chart?

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/accounts.py

Account numbers are chart-of-accounts codes (4 digits), not personal data, so the
missing ones are printed. Account names are never printed.
"""
import re
import sys
from collections import Counter
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402

SECTION = "accounts"
ACCOUNT = re.compile(r"^\d{4}$")


def _codes(values):
    return ", ".join(c.code(v) for v in sorted(values, key=str)) or "none"


def q1(r, data):
    accs = c.records(data, "accounts", r)
    chart = [a.get("account") for a in accs]
    known = {a for a in chart if isinstance(a, str)}
    r.add("q1", "Accounts in accounts.json", len(accs))
    r.add("q1", "Repeated account numbers", sum(n - 1 for n in Counter(chart).values() if n > 1))
    r.add("q1", "By type", c.fmt_counter(Counter(a.get("type") for a in accs)))
    invs = c.records(data, "invoices", r)
    uses = {
        "postings[].account": Counter(p.get("account") for i in invs for p in c.as_list(i.get("postings")) if isinstance(p, dict)),
        "classification.account": Counter(c.get(i, "classification", "account") for i in invs),
        "bank match.account": Counter(c.get(t, "match", "account") for t in c.records(data, "bank_transactions", r)
                                      if c.get(t, "match", "account") is not None),
        "decision option ids that are account numbers": Counter(
            o.get("id") for d in c.records(data, "decisions", r) for o in c.as_list(d.get("options"))
            if isinstance(o, dict) and ACCOUNT.match(str(o.get("id") or ""))),
    }
    all_used = set()
    for where, cnt in uses.items():
        used = set(cnt)
        all_used |= used
        missing = used - known
        r.add("q1", f"{where}: distinct accounts / missing from accounts.json",
              f"{len(used)} / {len(missing)}" + (f" ({_codes(missing)}; lines or uses {sum(cnt[m] for m in missing)})" if missing else ""))
    r.add("q1", "Every account used exists in accounts.json", c.yes_no(all_used <= known))
    unused = known - all_used
    r.add("q1", "Accounts in the chart never used", f"{len(unused)} ({_codes(unused)})")
    by_type = {a.get("account"): a.get("type") for a in accs}
    post = uses["postings[].account"]
    r.add("q1", "Posting lines by account type",
          c.fmt_counter(Counter(by_type.get(a, "not_in_chart") for a in post.elements())))


QUESTIONS = [
    ("q1", "Every account used exists", q1),
]


def report(data):
    return c.build_report(SECTION, QUESTIONS, data)


if __name__ == "__main__":
    sys.exit(c.main([("accounts.json", report)]))
