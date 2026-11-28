import json, sys
from collections import defaultdict

def walk(node, path, out):
    if isinstance(node, dict):
        for k, v in node.items():
            walk(v, f"{path}.{k}" if path else k, out)
    elif isinstance(node, list):
        out[path + "[]"]["count"] += len(node)
        for item in node[:200]:
            walk(item, path + "[]", out)
    else:
        e = out[path]
        e["types"].add(type(node).__name__)
        if isinstance(node, str) and len(node) < 25:
            e["values"].add(node)

for f in sys.argv[1:]:
    out = defaultdict(lambda: {"types": set(), "values": set(), "count": 0})
    walk(json.load(open(f)), "", out)
    print(f"\n== {f}")
    for p, e in sorted(out.items()):
        vals = sorted(e["values"]) if 0 < len(e["values"]) <= 8 else ""
        print(p, sorted(e["types"]), e["count"] or "", vals)
