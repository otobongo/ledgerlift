# Agent log: orchestrator notes (source material)

The orchestrator's own record of round 1 and the realignment, written on 2026-11-27 before Otobong set up `docs/agent-log.md`. Kept as source material for Otobong's log; not the log itself. File and folder names are as they were at the time (`ORCHESTRATOR.md` is now `CLAUDE.md`, the data readme is now in `brief/`). Times are CET.

Setup: Claude Code desktop app. The main session acts as orchestrator (Claude Opus 5.5). Sub-agents run as separate Claude Code agents with their own context; they see only the brief they are given and the files they read.

---

## 2026-11-27, Round 1: four role agents introduce themselves

Four tasks, run in parallel, in the background, 22:25 to 22:27. Each agent was told not to read the other agents' files, so the four views are independent.

| | Finance lead | Tax advisor | Managing director | Product manager |
|---|---|---|---|---|
| Agent | `finance-lead` definition, run as a general-purpose agent | `tax-advisor` | `managing-director` | `product-manager` |
| Model | Opus 5.5, high effort | same | same | same |
| Output | `personas/finance-lead.md` | `personas/tax-advisor.md` | `personas/managing-director.md` | `personas/product-manager.md` |
| Length asked | 1 to 2 pages | 1 to 2 pages | about 1 page | 2 to 3 pages |
| Length returned | 1,890 words | 2,125 words | 1,131 words | 3,324 words |
| Transcript | [round1-finance-lead.md](transcripts/round1-finance-lead.md) | [round1-tax-advisor.md](transcripts/round1-tax-advisor.md) | [round1-managing-director.md](transcripts/round1-managing-director.md) | [round1-product-manager.md](transcripts/round1-product-manager.md) |

**Context given**
- A role definition written by the orchestrator in `.claude/agents/<role>.md`: what the case brief says about the role (marked as fact), how to behave, ground rules (facts only from the brief and the data, mark invented details "(assumed)", no customer data to outside services, writing style rules).
- The case brief (`brief/case-study.html`) and the data readme (`engine-output/README.md`). The data files were not in the folder.
- A fixed list of sections to write. Personas: profile, what "done" means, questions they will ask, what makes them lose trust, what is general to the role versus specific to this customer, open questions for the data. Product manager: problem statement, needs traced to the brief, hidden requirements, scope, success metrics, expected result, risks, open questions.

**What came back**
- All four wrote the file asked for and nothing else, and ran no git commands. All four passed a check for dashes and banned words.
- Finance lead: an invented profile (name, age, years at the company), a plain-language vocabulary list, 10 questions, a sign-off checklist.
- Tax advisor: a check table with German tax references, three rules it flagged itself as unsure, how it treats `model` and `fuzzy_reference` decisions and confidence scores.
- Managing director: what "worked" means in six points, what needs them and what never should, how they want to hear about it.
- Product manager: problem statement, a ranked needs table traced to brief quotes, nine hidden requirements, success metrics with every target marked as a hypothesis, seven decisions it said belong to the candidate.

**What was wrong, and how it was caught**
1. Two personas got the same first name (finance lead "Katrin Behrens", tax advisor "Katrin Albers"). Caught by the orchestrator when reading the files side by side. The orchestrator renamed the tax advisor to "Henrike Albers". Cause: the agents were independent by design and nobody owned the names.
2. The finance lead referred to the managing director as "he" with no basis in the brief, and the managing director wrote "he or she" for the tax advisor. Caught by the orchestrator with a search for gendered pronouns. Changed to "they".
3. Three of four agents went over the length asked (tax advisor, managing director, product manager). Noted, not cut.
4. The orchestrator told Otobong the tax advisor's legal references "hold up". That was a check from the model's own memory, not against a source. Otobong's orchestrator brief later classed them as unverified and not to be cited. That rule stands.
5. The orchestrator's role definitions and briefs told the agents to read the engine output data files "when they exist". That conflicts with the data rule Otobong set afterwards in `ORCHESTRATOR.md` (work only from `profile/` and `fixtures/`). No data had arrived, so nothing was read. Fixed in the definitions on 2026-11-27 (see below).

**What Otobong changed or overrode**
- Otobong's `ORCHESTRATOR.md` reframed the round 1 files: they are hypotheses written before the data, invented names stay out of deliverables, tax-law references are not cited, and from now on personas act as critics of screens and documents instead of being asked what they want.
- Otobong asked for the folder to be `personas/` (the orchestrator had used `team/`).

---

## 2026-11-27, Orchestrator work without sub-agents (recorded because it went wrong in places)

- **Git and repo, before `ORCHESTRATOR.md` was shared.** Following the operator's general defaults, the orchestrator created the private GitHub repo `otobongo/ledgerlift` (name chosen by the orchestrator), moved the brief into `brief/` and the data readme into `engine-output/`, and ran `git commit` and `git push` twice (`7171dd0` on `main`, `9c02c64` on `feat/role-agents`, now `fb54733` after the co-author line was removed on 2026-11-30). Under `ORCHESTRATOR.md` Otobong commits and pushes. The orchestrator has stopped running git commits or pushes. Otobong was asked and decided to keep the repo, its name and both commits; the folder layout is still open (`docs/decisions.md`).
- **Realigning with `ORCHESTRATOR.md`.** Moved `team/` to `personas/`. Rewrote the four agent definitions: data access only through `engine-output/README.md`, `profile/` and `fixtures/`; no figures unless they come from a committed script; invented details stay out of deliverables; agents act as critics; no git commands. Added `ORCHESTRATOR.md` and a `CLAUDE.md` that loads it in every session. Added `engine-output/*.json` to `.gitignore` as a provisional safeguard until Otobong decides how reviewers get the data.
- **Transcript export.** Wrote `scripts/export_transcript.py` to turn raw agent transcripts into readable markdown. Raw transcripts include the operator's private global instructions, so they stay in a gitignored folder and only scrubbed exports are committed. Two mistakes, both caught by the orchestrator before anything was committed:
  1. The first version of the script had private patterns hard-coded in its own deny list, which would have put them in the repo. Caught on reading the script back. Moved to a gitignored local file.
  2. The scrubbed exports still contained the local account name, from `ls -l` output inside tool results. Caught by searching the exports. The script now replaces the account name and refuses to write output if any deny-list pattern survives.
