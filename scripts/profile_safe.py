#!/usr/bin/env python3
"""Profile the shape of JSON files without printing customer data.

Usage (Otobong runs this; the orchestrator never does):
    DATA_DIR=../agent-f-data/engine-output python3 -I scripts/profile_safe.py > profile/profile.txt

The raw data folder comes only from the DATA_DIR environment variable. The
script refuses to run if DATA_DIR is unset, is not a folder, or points inside
this repository. By default it profiles every *.json file in DATA_DIR; file
names (not paths) may be given to profile only some. Output labels use the
file name only.

For every field path it prints: types, how often the field occurs, how often it
is missing or null, string length range, value shapes ("A-9999" style masks:
a letter run becomes A or a, each digit becomes 9), numeric range, and the
distinct values of enum-like fields.

A raw string value is printed only if ALL of these hold:
  1. the field name, or the object it sits in, does not look personal
     (name, e-mail, IBAN, address, user, free text ...)
  2. the field has at most --max-enum distinct values
  3. the value has no '@', no whitespace, no run of 5+ digits, and is not IBAN-like
  4. the value occurs at least --min-count times, OR it is a lowercase code
     (like "failed") in a category-like field (status, type, role, decided_by ...),
     or a three-letter code in a currency field
A last check refuses to run if an e-mail- or IBAN-like value still gets through.
Numeric ranges are skipped for personal-looking fields and for 8+ digit integers.
"""
import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

SENSITIVE_KEY = re.compile(
    r"name|mail|iban|bic|bank|phone|fax|mobile|street|address|city|zip|postal|"
    r"contact|person|owner|holder|birth|comment|note|description|text|memo|"
    r"purpose|reference|subject|login|handle|initials|vat_?id|tax_?id|ust_?id|"
    r"account_?(?:no|number)|user|author|editor|creator|approver|(?<!decided)_by$",
    re.I,
)
CATEGORY_KEY = re.compile(
    r"status|state|type|kind|role|level|decided_by|currency|category|method|"
    r"result|outcome|mode|severity|priority|reason|flag|stage|phase|unit|side",
    re.I,
)
LOWER_CODE = re.compile(r"^[a-z][a-z0-9_.:-]{0,31}$")
SAFE_CODE = re.compile(r"^[A-Za-z0-9_.:-]{1,24}$")
EMAIL_LIKE = re.compile(r"[^\s@]+@[^\s@]+")
IBAN_LIKE = re.compile(r"[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){10,30}")
LONG_DIGITS = re.compile(r"\d{5,}")
DECIMAL = re.compile(r"^-?\d+(?:\.\d+)?$")
MAX_MASKS = 50


class UnsafeOutput(Exception):
    pass


class ConfigError(Exception):
    pass


class Stat:
    def __init__(self):
        self.n = 0
        self.types = Counter()
        self.items = 0  # total array length, for array paths
        self.values = Counter()
        self.values_overflow = False
        self.masks = Counter()
        self.len_min = self.len_max = None
        self.num_min = self.num_max = None


def last_key(path):
    key = path.rsplit(".", 1)[-1]
    return key.replace("[]", "")


def is_sensitive(path):
    """The field itself, or the object it sits in (e.g. name.first, contact.email), looks personal."""
    segments = path.split(".")
    keys = [segments[-1].replace("[]", "")]
    if len(segments) > 2 and not segments[-2].endswith("[]"):
        keys.append(segments[-2])
    return any(SENSITIVE_KEY.search(k) for k in keys)


def mask(s, limit=32):
    out, prev = [], None
    for ch in s:
        if ch.isalpha():
            c = "A" if ch.isupper() else "a"
        elif ch.isdigit():
            c = "9"
        elif ch.isspace():
            c = " "
        else:
            c = ch
        if c in "Aa " and c == prev:
            continue
        out.append(c)
        prev = c
    m = "".join(out)
    return m if len(m) <= limit else m[:limit] + "..."


def walk(node, path, stats, max_enum):
    st = stats.setdefault(path, Stat())
    st.n += 1
    if isinstance(node, dict):
        st.types["object"] += 1
        for k, v in node.items():
            walk(v, f"{path}.{k}", stats, max_enum)
        return
    if isinstance(node, list):
        st.types["array"] += 1
        st.items += len(node)
        for item in node:
            walk(item, path + "[]", stats, max_enum)
        return
    if node is None:
        st.types["null"] += 1
        return
    if isinstance(node, bool):
        st.types["bool"] += 1
        st.values["true" if node else "false"] += 1
        return
    if isinstance(node, (int, float)):
        st.types[type(node).__name__] += 1
        _num(st, node, str(node))
        return
    s = str(node)
    st.types["str"] += 1
    st.len_min = len(s) if st.len_min is None else min(st.len_min, len(s))
    st.len_max = len(s) if st.len_max is None else max(st.len_max, len(s))
    m = mask(s)
    if m in st.masks or len(st.masks) < MAX_MASKS:
        st.masks[m] += 1
    else:
        st.masks["(other shapes)"] += 1
    if DECIMAL.match(s):
        _num(st, float(s), s)
    if not st.values_overflow:
        if s in st.values or len(st.values) < max_enum:
            st.values[s] += 1
        else:
            st.values_overflow = True
            st.values.clear()


def _num(st, value, text):
    if st.num_min is None or value < st.num_min[0]:
        st.num_min = (value, text)
    if st.num_max is None or value > st.num_max[0]:
        st.num_max = (value, text)


def value_is_printable(path, value, count, min_count):
    key = last_key(path)
    if is_sensitive(path):
        return False
    if "@" in value or any(c.isspace() for c in value):
        return False
    if LONG_DIGITS.search(value) or IBAN_LIKE.search(value):
        return False
    if not SAFE_CODE.match(value):
        return False
    if count >= min_count:
        return True
    if re.fullmatch(r"[A-Z]{3}", value) and "currency" in key.lower():
        return True  # ISO currency code, e.g. a single USD invoice
    return bool(LOWER_CODE.match(value) and CATEGORY_KEY.search(key))


def guard(text):
    """Last line of defence: refuse anything e-mail- or IBAN-like."""
    if EMAIL_LIKE.search(text) or IBAN_LIKE.search(text):
        raise UnsafeOutput("refusing to print a value that looks like an e-mail address or IBAN")
    return text


def describe(path, st, stats, min_count):
    sensitive = is_sensitive(path)
    parts = [path]
    types = ", ".join(f"{t} x{c}" for t, c in sorted(st.types.items()))
    parts.append(types)
    if "." in path and not path.endswith("[]"):
        parent = stats.get(path.rsplit(".", 1)[0])
        if parent is not None:
            objects = parent.types.get("object", 0)
            parts.append(f"present {st.n}/{objects}")
    if st.types.get("array"):
        parts.append(f"{st.items} items")
    if st.len_min is not None:
        parts.append(f"len {st.len_min}-{st.len_max}")
    if st.masks:
        top = st.masks.most_common(4)
        shapes = ", ".join(f"{m!r} ({c})" for m, c in top)
        extra = len(st.masks) - len(top)
        parts.append(f"shapes: {shapes}" + (f" +{extra} more" if extra > 0 else ""))
    if st.num_min is not None and not sensitive:
        big = any(abs(v) >= 10_000_000 and float(v).is_integer() for v, _ in (st.num_min, st.num_max))
        if not big:
            parts.append(f"range {st.num_min[1]}..{st.num_max[1]}")
    if st.values and not st.values_overflow:
        shown, hidden = [], 0
        for v, c in sorted(st.values.items()):
            if v in ("true", "false") and st.types.get("bool"):
                shown.append(f"{v} ({c})")
            elif value_is_printable(path, v, c, min_count):
                shown.append(f"{guard(v)} ({c})")
            else:
                hidden += 1
        if shown:
            parts.append("values: " + ", ".join(shown) + (f" [+{hidden} hidden]" if hidden else ""))
        elif hidden:
            parts.append(f"{hidden} distinct values, hidden")
    elif st.values_overflow:
        parts.append("many distinct values")
    return "  |  ".join(parts)


def profile_text(data, label, max_enum=12, min_count=3):
    stats = {}
    walk(data, "$", stats, max_enum)
    lines = [f"== {label}"]
    for path in sorted(stats):
        lines.append(describe(path, stats[path], stats, min_count))
    return "\n".join(lines)


REPO_ROOT = Path(__file__).resolve().parents[1]


def data_dir(env):
    """The raw data folder, from DATA_DIR only. It must exist and sit outside this repository."""
    raw = env.get("DATA_DIR", "").strip()
    if not raw:
        raise ConfigError("DATA_DIR is not set. Point it at the raw data folder outside this repository.")
    path = Path(raw).expanduser().resolve()
    if path == REPO_ROOT or REPO_ROOT in path.parents:
        raise ConfigError("DATA_DIR points inside this repository. The raw data must live outside it.")
    if not path.is_dir():
        raise ConfigError("DATA_DIR is not a folder.")
    return path


def main(argv=None, env=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("names", nargs="*", help="file names inside DATA_DIR (default: every *.json there)")
    ap.add_argument("--max-enum", type=int, default=12, help="max distinct values to treat a field as an enum")
    ap.add_argument("--min-count", type=int, default=3, help="min occurrences before a non-code value is shown")
    args = ap.parse_args(argv)
    root = data_dir(os.environ if env is None else env)
    for name in args.names:
        if Path(name).name != name:
            raise ConfigError("give file names only, not paths; the folder comes from DATA_DIR")
    files = [root / n for n in args.names] if args.names else sorted(root.glob("*.json"))
    if not files:
        raise ConfigError("no .json files found in DATA_DIR")
    blocks = []
    for f in files:
        with open(f, encoding="utf-8") as fh:
            data = json.load(fh)
        blocks.append(profile_text(data, f.name, args.max_enum, args.min_count))
    sys.stdout.write("\n\n".join(blocks) + "\n")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except UnsafeOutput as e:
        sys.stderr.write(f"profile_safe: {e}. Nothing was printed.\n")
        sys.exit(1)
    except ConfigError as e:
        sys.stderr.write(f"profile_safe: {e}\n")
        sys.exit(2)
