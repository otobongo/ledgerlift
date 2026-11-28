#!/usr/bin/env python3
"""Run every findings module in checklist order. Aggregates only.

    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/findings/run_all.py > profile/findings.txt

Exit codes: 0 ok; 1 a guard refused a value (nothing printed); 2 DATA_DIR problem.
Every line has the form `[<section>.<question-id>] <label>: <value>`, so the
checklist can be filled from the output.
"""
import sys
from pathlib import Path

_HERE = str(Path(__file__).resolve().parent)
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # python3 -I leaves the script folder off sys.path
import common as c  # noqa: E402
import accounts  # noqa: E402
import bank  # noqa: E402
import decisions  # noqa: E402
import expected  # noqa: E402
import extra  # noqa: E402
import invoices  # noqa: E402
import partners  # noqa: E402
import summary  # noqa: E402

SECTIONS = [
    ("Expected values", expected.report),
    ("summary.json", summary.report),
    ("decisions.json", decisions.report),
    ("invoices.json", invoices.report),
    ("bank_transactions.json", bank.report),
    ("partners.json", partners.report),
    ("accounts.json", accounts.report),
    ("NOTES.md extra questions", extra.report),
]


def main(env=None, out=None, err=None):
    return c.main(SECTIONS, env=env, out=out, err=err)


if __name__ == "__main__":
    sys.exit(main())
