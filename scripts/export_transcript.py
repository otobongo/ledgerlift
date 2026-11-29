#!/usr/bin/env python3
"""Turn a Claude Code subagent transcript (JSONL) into readable, scrubbed markdown.

Usage: python3 -I scripts/export_transcript.py <transcript.jsonl> <title> > out.md

Keeps: the brief given to the agent, the agent's own text, each tool call
(name and input) and a shortened tool result. Drops: injected system
reminders (they carry the operator's private global instructions), and
replaces local paths. Exits non-zero if anything on the deny list
(scripts/.transcript-denylist, gitignored) survives.
"""
import json
import os
import re
import sys
from pathlib import Path

REPO = str(Path(__file__).resolve().parents[1])
HOME = os.path.expanduser("~")
USER = os.path.basename(HOME)
RESULT_LIMIT = 1200
# Private patterns live in a gitignored file, one regex per line, so this script holds none.
DENY_FILE = Path(__file__).with_name(".transcript-denylist")
DENY = [re.escape(HOME), rf"\b{re.escape(USER)}\b"] + (
    [l.strip() for l in DENY_FILE.read_text().splitlines() if l.strip() and not l.startswith("#")]
    if DENY_FILE.exists() else []
)


def scrub(text: str) -> str:
    text = re.sub(r"(?s)<system-reminder>.*?</system-reminder>", "", text)
    text = text.replace(REPO, "<repo>")
    text = text.replace(HOME, "~")
    text = re.sub(rf"\b{re.escape(USER)}\b", "user", text)
    text = re.sub(r"/private/tmp/\S+", "<tmp>", text)
    return text.strip()


def blocks(content):
    if isinstance(content, str):
        return [{"type": "text", "text": content}]
    return content or []


def main(path: str, title: str) -> int:
    out = [f"# Transcript: {title}", "", "Exported and scrubbed by scripts/export_transcript.py. "
           "System reminders removed, local paths replaced, tool results shortened.", ""]
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            msg = rec.get("message") or {}
            role, ts = msg.get("role"), rec.get("timestamp", "")[:19]
            for b in blocks(msg.get("content")):
                kind = b.get("type")
                if kind == "text":
                    t = scrub(b.get("text", ""))
                    if t:
                        label = "Brief from orchestrator" if role == "user" else "Agent"
                        out += [f"## {label} ({ts})", "", t, ""]
                elif kind == "tool_use":
                    inp = scrub(json.dumps(b.get("input", {}), ensure_ascii=False, indent=2))
                    out += [f"### Tool call: {b.get('name')} ({ts})", "", "```json", inp, "```", ""]
                elif kind == "tool_result":
                    c = b.get("content")
                    if isinstance(c, list):
                        c = "\n".join(x.get("text", "") for x in c if x.get("type") == "text")
                    t = scrub(str(c or ""))
                    if len(t) > RESULT_LIMIT:
                        t = t[:RESULT_LIMIT] + f"\n... [{len(t) - RESULT_LIMIT} more characters cut]"
                    out += ["### Tool result", "", "```", t, "```", ""]
    md = "\n".join(out)
    hits = [p for p in DENY if re.search(p, md, re.I)]
    if hits:
        sys.stderr.write(f"Refusing to write: deny-list patterns found: {hits}\n")
        return 1
    sys.stdout.write(md)
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.stderr.write(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
