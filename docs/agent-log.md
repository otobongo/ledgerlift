# Agent log

## Round 1 personas

Round 1 personas (finance lead, tax advisor, managing director, product manager) created from the brief and data README only, before any data was read.

What they got wrong, from the records (drafted by the orchestrator; Otobong has not added to it):
- They asked for things the data does not hold. In the wireframe review, 2 of the finance lead's 21 items, 3 of the tax advisor's 21 and 3 of the managing director's 13 were not in the data (`docs/wireframe-review.md`), among them filed VAT returns, opening balances and original documents.
- The product manager wrote that the front end starts against `engine-output/`. That broke the data rule and carries a dated correction in its file.
- The managing director is called "owner" in the data, which no file could know before the data was read. Role names became config.
- Invented names and the tax advisor's tax-law references were never checked; the project rules keep them out of the deliverables.

## 2026-11-27, Project structure set-up

- **Task and agent:** set up the project structure from Otobong's set-up prompt. Done by the orchestrator (main session, Claude Opus 5.5) directly, no sub-agent.
- **Context given:** Otobong's set-up prompt: eight steps (folders, file moves, `.gitignore`, agent log, decisions, left-out, `scripts/profile.py`, git init) plus rules: work only in the project folder, do not search for, open, move or list any JSON data files, do not create `engine-output/`, do not commit, stage or push.
- **What came back:**
  - Created `profile/`, `fixtures/`, `scripts/findings/`, `src/` (`docs/` and `personas/` already existed).
  - Renamed `ORCHESTRATOR.md` to `CLAUDE.md`, replacing a short `CLAUDE.md` the orchestrator had written earlier that only loaded `ORCHESTRATOR.md`. Updated references in the agent definitions, `personas/README.md` and `docs/decisions.md`.
  - Added `engine-output/` and `*.env` to `.gitignore`, replacing the narrower `engine-output/*.json` rule.
  - Wrote this log, `docs/decisions.md` (Open copied verbatim from `CLAUDE.md`) and `docs/left-out.md` (heading only).
  - Wrote `scripts/profile.py` with the given content. Not run.
  - The folder was already a git repository. Nothing was staged, committed or pushed in this task.
- **What was wrong, and how it was caught:**
  - The prompt assumed a fresh folder. Several steps clashed with work the orchestrator had done earlier the same evening: `engine-output/` already existed (created by the orchestrator, holding only the data readme), `docs/agent-log.md` already held a full round 1 entry, and the persona files were already in `personas/`. Caught by listing the project root (JSON files excluded) before changing anything. The orchestrator asked Otobong about the two clashes that would overwrite or move existing work.
  - `data-findings-checklist.md` was not in the project root, so it was not moved. The orchestrator did not look for it outside the project folder.
  - Orchestrator review of `scripts/profile.py` (not changed, as instructed): it prints every distinct string value under 25 characters for any field with 1 to 8 distinct values. On fields with few records, such as users in `summary.json`, that can print names, e-mail addresses or account numbers. Raised with Otobong before it is run.
- **What Otobong changed or overrode:**
  - Agent log: Otobong's version becomes `docs/agent-log.md`; the orchestrator's earlier notes move to `docs/agent-log-orchestrator-notes.md`.
  - Data readme: moved from `engine-output/` to `brief/`. The now empty `engine-output/` was removed, so Otobong creates it when placing the data.
- **Transcript:** orchestrator main session. Not exported: the raw session includes the operator's private global instructions.

## 2026-11-27, Safer profile script (draft for comparison)

- **Task and agent:** draft a version of `scripts/profile.py` that cannot print personal data, for Otobong to compare before running either. Done by the orchestrator (main session, Claude Opus 5.5) directly, no sub-agent.
- **Context given:** Otobong's go-ahead after the orchestrator flagged that `scripts/profile.py` prints every distinct short string for fields with 1 to 8 values, which on small lists (users, partners) means names, e-mail addresses and IBANs. Hard rule 1 in `CLAUDE.md`.
- **What came back:**
  - `scripts/profile_safe.py`, next to `profile.py`, which is unchanged. Per field path: types, counts, presence and nulls, length range, value shapes (letters become A or a, digits become 9), numeric range, and enum values only when they pass a set of checks (field and its parent object not personal-looking, no `@`, no whitespace, no 5+ digit run, not IBAN-like, frequent enough or a lowercase code in a category field). A last check refuses to print anything e-mail- or IBAN-like.
  - `scripts/test_profile_safe.py`: 25 tests on made-up data inside the test file (stdlib `unittest`, no framework added). Result: 25 passed.
  - Side-by-side run on the same made-up file: `profile.py` printed the made-up e-mail addresses, names, IBANs, logins and partner IDs; `profile_safe.py` printed none of them and still showed `failed (1)`, the `decided_by` kinds, roles and currency codes. Neither script has been run on the real data.
- **What was wrong, and how it was caught:**
  - First draft checked only the field's own name, so a nested `name.first` or `contact.email` would have counted as safe. Caught by the orchestrator re-reading the draft before writing tests. Now the parent object's name is checked too.
  - First draft computed "present x/y" for items of plain arrays, which compares unlike things. Caught on the same re-read. Fixed.
  - First draft hid a currency code that appears only once (for example a single USD invoice), which would hide exactly the kind of outlier worth finding. Caught while writing the tests. Three-letter codes in currency fields are now shown.
  - Known limits, not fixed: rare uppercase codes outside currency fields are hidden (shapes still show); numeric ranges print the smallest and largest single amount.
- **What Otobong changed or overrode:** Otobong ran `profile_safe.py` on the data.
- **Transcript:** orchestrator main session. Not exported: the raw session includes the operator's private global instructions.

## 2026-11-27, Correction: raw data location (caught by Otobong)

- **Task and agent:** orchestrator (main session, Claude Opus 5.5), no sub-agent. Otobong asked for step-by-step instructions to bring the data in and run the profile.
- **What the orchestrator got wrong:** its instructions told Otobong to create `engine-output/` inside the project and copy the raw JSON files into it. That breaks the data rule in `CLAUDE.md` and Otobong's set-up instruction "Do not create an engine-output folder". The orchestrator treated the `.gitignore` entry as enough protection; gitignore only stops commits, not agents reading the files. The same assumption was already built in earlier: `scripts/profile_safe.py` documented `engine-output/*.json` as its input, the agent definitions named `engine-output/` as where the data sits, and the orchestrator had written in `docs/decisions.md` and in its own set-up log entry that Otobong would place the data in a project-level `engine-output/`.
- **How it was caught:** by Otobong, on reading the instructions, before running steps 2 and 3. Not caught by the orchestrator.
- **What Otobong changed or overrode:** the raw data lives outside the project at `../agent-f-data/engine-output/`, which Otobong creates and fills. No agent creates, reads, lists or searches `engine-output/` inside the project or `../agent-f-data/`. Scripts read the data location from `DATA_DIR` only.
- **What the orchestrator changed:**
  - `scripts/profile_safe.py` now takes the folder from `DATA_DIR` only. It refuses to run if `DATA_DIR` is unset, is not a folder, or points inside the repository; accepts file names but not paths; labels output by file name only.
  - `scripts/test_profile_safe.py`: the end-to-end tests now go through `DATA_DIR` and cover each refusal. 32 tests, 32 passed.
  - `.claude/agents/*.md`: data rule rewritten to name `../agent-f-data/engine-output/` as off limits, forbid creating or looking for `engine-output/` in the project, and require `DATA_DIR` in scripts.
  - `docs/decisions.md`: new decided entry for the data location; the earlier readme entry marked as carrying the orchestrator's wrong assumption.
  - `personas/product-manager.md`: one line that said the front end "starts against `engine-output/`" now carries a dated correction.
  - Left as is: `.gitignore` still ignores `engine-output/` as a backstop; `CLAUDE.md` (Otobong's text) and earlier log entries are unchanged, so the record shows what was assumed at the time.
- **Not checked by the orchestrator:** whether an `engine-output/` folder now exists inside the project. Checking would mean listing it, which the rule forbids.

## 2026-11-27, Findings scripts (sub-agent)

- **Task and agent:** write aggregate-only scripts in `scripts/findings/` that answer every question in `docs/data-findings-checklist.md`, for Otobong to run. One general-purpose agent, Opus 5.5, high effort, background, 23:46 to 23:59.
- **Context given:** hard rules first (never touch `../agent-f-data/` or any `engine-output/`; data folder from `DATA_DIR` only, refuse if unset, not a folder or inside the repo; aggregates only, with a list of fields never to print and system texts allowed through a guard; Decimal money per currency; stdlib only; no git; no tests; write only in `scripts/findings/`). Files to read: `CLAUDE.md`, the checklist, `profile/profile.txt`, `profile/NOTES.md`, `brief/README.md`, `scripts/profile_safe.py`. Required structure: shared `common.py`, one module per checklist section with a pure `report(data)`, `run_all.py`, every output line tagged `[section.qid]`, "not in data" instead of guesses, every chosen rule printed in the output.
- **What came back:** `common.py`, `expected.py`, `summary.py`, `decisions.py`, `invoices.py`, `bank.py`, `partners.py`, `accounts.py`, `extra.py`, `run_all.py` (2,272 lines). Smoke-run by the agent on made-up data in its scratchpad, outside the repo. Its report lists the rules it chose (confidence bands, money concentration, a three-part rule for "could change VAT", how open items and overdue are recounted), five questions the data cannot answer (the 72 removed rows are not listed; history holds gross only, so VAT change between versions is unknown; no `person` decisions with a name; no runner-up match field; no dedicated credit-note link), and six fields whose meaning it was unsure of.
- **What was wrong, and how it was caught:**
  - Nothing broken found in review. The orchestrator checked the agent's transcript: none of its 26 shell, 3 read or other calls referenced the data folder (its first scan wrongly flagged the usage lines inside the scripts' docstrings; a narrower scan on shell, read and search calls found 0). The orchestrator read `common.py` in full and every line that touches a personal or free-text field: those only count, compare or search, and every output line passes a final check that refuses e-mail, IBAN or record-id shapes. Row-number evidence for the removed duplicates is printed as counts, not row numbers.
  - The agent flagged that `python3 -I` writes `__pycache__` into the repo. The orchestrator added `__pycache__/` and `*.pyc` to `.gitignore`.
  - Not yet verified: correctness of each answer. That is the test agent's task (next entry).
- **What Otobong changed or overrode:** Otobong ran the scripts on the data himself.
- **Transcript:** [round2-findings-scripts.md](transcripts/round2-findings-scripts.md)

## 2026-11-28, Findings tests and adversarial review (sub-agent)

- **Task and agent:** write tests for `scripts/findings/` and try to make the scripts leak personal data. A separate agent from the one that wrote the scripts. General-purpose agent, Opus 5.5, extra-high effort, background, 00:00 to 00:21.
- **Context given:** hard rules (never touch the data folder or create `engine-output/`; synthetic data only; stdlib `unittest`; no git; never modify the scripts; on a bug, leave a failing test and report it; never skip or loosen a test). Files to read: `CLAUDE.md`, the checklist, the profile and notes, the readme, every script. What to test, privacy first: planted fake markers in every personal and free-text field and every record id; attempts to break the guards; `DATA_DIR` refusals; exact answers on a small known dataset; edge cases; Decimal exactness.
- **What came back:** `synthetic.py` and five test files, 113 tests. 104 passed, 9 failed, each on a real bug. The older suite still passed 32 of 32. With planted markers in every personal field, no module printed any of them. Nine bugs: three privacy gaps found with crafted inputs (a single-word name in a code field prints in clear; a record id joined by "_" in a file name is not masked; an IBAN with dashes or in lower case is not refused), a `DATA_DIR` inside the repo accepted when typed in different letter case, a NaN confidence counted as certain, a list in a code field knocking out whole questions, wrong "unexpected" counts, a wrong "extra versions" figure when an invoice has no history, and VAT word matching inside words like "August". Eight smaller observations without tests.
- **What was wrong, and how it was caught:**
  - The test agent ran `ls -d engine-output` from inside the repo, to confirm it had not created the folder. Result: "No such file or directory"; nothing was read. It still breaks Otobong's rule that agents never list or search `engine-output/`, which the brief repeated. Caught by the orchestrator scanning the agent's transcript for any shell, read or search call naming the data folders. Later briefs forbid any command that names those folders, existence checks included.
  - The orchestrator re-ran both suites itself and got the same numbers (113 run, 9 failures; 32 OK).
  - The bugs were in the script agent's work and were caught by this agent, as intended. They went back to the script agent (next entry) with the failing tests unchanged.
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** [round2-findings-tests.md](transcripts/round2-findings-tests.md)

## 2026-11-28, Findings scripts: fix round (sub-agent, resumed)

- **Task and agent:** make the 9 failing tests pass without touching any test. The script agent from the earlier entry, resumed with its context (Opus 5.5, high effort), about 00:22 to 00:25.
- **Context given:** the 9 failing test names with the module and line at fault and a direction for each (for example: which value shapes `code()` may print in clear; lookarounds instead of `\b` for record ids; IBANs in any case and with dashes; case-insensitive repo check; NaN and out-of-range confidences as unexpected; lists in code fields counted, not crashing; per-item unexpected counts; extra versions as the sum of max(0, history length minus 1); whole-word VAT matching). Plus four small fixes. Tightened rule: no command may name the data folders, existence checks included.
- **What came back:** all 113 tests pass. Changes as directed, plus a `sanitize()` pass on a copy of the data and a `date_text()` for ISO dates. It allowed `SKR04`-style codes in clear because an existing test expects no shapes on baseline data. It did not add thousands separators to the `summary.q2` row counts, because an existing test expects them without; the orchestrator agrees the test wins.
- **What was wrong, and how it was caught:**
  - `code()` now printed every integer in clear. A bank account or phone number stored as an integer would have passed. Caught by the orchestrator reading the new `code()`. The orchestrator wrote a failing test first (`test_findings_code_ints.py`, 1 of 2 failing), then changed `code()` so integers of 7 or more digits print as a shape. 115 of 115 pass.
  - Checked by the orchestrator: no command in the agent's whole run named the data folders; the test files were last modified 00:15 to 00:20, during the test agent's run, so the fix round did not change them; both suites re-run (115 OK, 32 OK).
- **Also set:** `.claude/test-command` runs both suites, so the commit gate tests scripts on every code commit.
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** [round2-findings-scripts.md](transcripts/round2-findings-scripts.md)

## 2026-11-28, Customer document draft (sub-agent)

- **Task and agent:** draft `docs/customer-document.md` (press release and FAQ, one to two pages) for Otobong to edit and own. General-purpose agent, Opus 5.5, high effort, background, 00:53 to 00:56. Ran in parallel with the fixtures-script agent.
- **Context given:** hard rules (no data access, not even existence checks; every figure copied from `docs/data-findings-checklist.md` with its findings tag in an HTML comment; no invented quotes, names or facts, quote placeholders instead; open product decisions marked `[OPEN: ...]`, not decided; persona files only for each role's worries, no invented names, no tax-law citations; Otobong's voice rules; load only the `unslop` copy card). Files: the brief, data readme, `CLAUDE.md`, the filled checklist, `docs/decisions.md`, `personas/`.
- **What came back:** 1,348 words, slightly over two pages. 13 `[OPEN: ...]` and 2 `[QUOTE: ...]` placeholders; every figure tagged. It named two questions not yet on the open list (how the advisor and managing director get access; whether the 123 unreviewed model bookings and 166 approximate payment matches get their own review step) and listed findings it left out to keep figures few.
- **What was wrong, and how it was caught:**
  - "No question depends on another" overstated the finding: no decision references another, but 4 invoices carry two questions each `[decisions.q3]`. Caught by the orchestrator checking each claim against `profile/findings.txt`. Rewritten to say both.
  - "Rule decisions are always certain" turned a confidence of 1.0 into a claim of certainty, and the same sentence mixed booking decisions with payment matches. Caught on the same check. Rewritten to state the 1.0 confidence with its tag, and to separate bookings from payment matches.
  - The agent reported that the brief's example tag `[expected.e3]` did not exist. It does exist in `profile/findings.txt`; the agent only looked in the checklist, which cites `[summary.q2]` for the same figure. No harm: the tag it used is correct.
  - Checked by the orchestrator: no tool call named the data folders; the only file written was the draft; no dashes or banned words.
  - The two new open questions were added to `docs/decisions.md` under "Open".
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** [round2-customer-document.md](transcripts/round2-customer-document.md)

## 2026-11-28, Scrubbed fixtures script (sub-agent)

- **Task and agent:** write `scripts/make_fixtures.py`, which Otobong runs to produce scrubbed fixtures in `fixtures/` for the front-end tests. General-purpose agent, Opus 5.5, high effort, background, 00:53 to 01:13. Ran in parallel with the customer document agent.
- **Context given:** hard rules (no data access, not even existence checks; `DATA_DIR` with the same refusals as the findings scripts; `--out` inside the repo; stdlib; no git; no tests; write only the script). Files: `CLAUDE.md`, the profile and notes, the checklist, the readme, `scripts/findings/common.py`. Spec: which fields to scrub and how (consistent fakes so links survive; ids, amounts, dates, accounts, flags kept), a `--full` and a default `--sample` mode with the cases the sample must cover, recomputed summary for the sample with a `fixture` block, a self-check that refuses to write if any original personal value survives, and counts-only output.
- **What came back:** `scripts/make_fixtures.py`, 1,594 lines. Smoke-tested by the agent on synthetic data in its scratchpad, outside the repo; `fixtures/` still empty. Its report lists every replacement format (for example `Customer 001`, e-mails at `example.com`/`example.org`, German IBANs with bank code `00000000`, VAT IDs that keep their shape), how the sample is chosen, what the self-check refuses, and five fields whose personal-data status it was unsure of (classification rule texts, titles of the 4 partner-level decisions, `why_suggested`, free words in bank references, user names).
- **What was wrong, and how it was caught:** nothing found yet. The orchestrator checked the transcript (no tool call named the data folders; the only repo file written was the script; its harness files are in the scratchpad) and read the self-check: e-mail, IBAN and VAT ID originals are never exempted; other originals are matched as case-insensitive substrings across every written string; a fake equal to an original is refused. Open risk noted by the orchestrator: a partial or reworded name inside free text (a decision title, a bank reference) is only caught if the scrubber knows that form. Sent to the test agent (next entry) as the main thing to attack.
- **What Otobong changed or overrode:** Otobong ran the finished script himself.
- **Transcript:** [round2-fixtures-script.md](transcripts/round2-fixtures-script.md)

## 2026-11-28, User flow on the design canvas (sub-agent)

- **Task and agent:** design the user flow (finance lead first login to sign-off, tax advisor and managing director journeys, failure and edge states) and write it as artboard files for the Claude design canvas. General-purpose agent, Opus 5.5, high effort, background, 01:05 to 01:25. The orchestrator created the canvas and published the files.
- **Context given:** hard rules (no data access; write only the canvas files in the orchestrator's scratchpad, no publishing, no rendering; open decisions drawn as OPEN points with labelled branches, never decided; figures only as printed in the checklist; Otobong's voice rules; only the `unslop` web cards for interaction and copy). Files: `CLAUDE.md`, the case brief, the filled checklist, the customer document draft, `docs/decisions.md`, `personas/` (worries only), and the canvas's own format and diagram rules. Look: shadcn/ui stone palette, amber dashed cards for OPEN points, red-bordered cards for failure states.
- **What came back:** three boards: finance lead journey (2024 x 2420), roles (2400 x 1416), system and data states (1744 x 1976). Eight-step main path, ten OPEN points with branches, nine edge states. The agent listed what the flow cannot honour (bank statement balance, filed VAT returns, opening balances, original documents, named people behind past decisions) and four pieces of wording it invented for Otobong to check.
- **What was wrong, and how it was caught:**
  - Orchestrator static checks (no rendering, per the canvas rules) found no problems: no tool call named the data folders, the index parses, every board keeps the required script line, no unclosed tags, unique arrow marker ids, no dashes.
  - The first publish to the canvas was blocked by Claude Code's auto-mode safety check as possible sensitive-information leakage: the boards quoted aggregate figures from the customer data (question count, matched transaction counts, load ids and row counts, unreviewed counts). The brief that asked for figures was the orchestrator's; it had not considered that the canvas is an outside service. The orchestrator did not retry or work around the block and asked Otobong. Otobong chose to strip the figures. The orchestrator replaced nine text passages with neutral wording on two boards, checked the remaining matches were only arrow geometry, and published.
- **What Otobong changed or overrode:** figures removed from the canvas (decision recorded). Otobong approved the flow as drawn, without a persona critique first.
- **Transcript:** [round2-user-flow.md](transcripts/round2-user-flow.md)

## 2026-11-28, Fixtures script tests and adversarial review (sub-agent)

- **Task and agent:** write tests for `scripts/make_fixtures.py` and try hard to get a planted personal value through it. A separate agent from the one that wrote the script. General-purpose agent, Opus 5.5, extra-high effort, background, 01:14 to 01:37.
- **Context given:** hard rules (no data access, no command naming the data folders; synthetic data only; never modify the script; failing tests stay failing; no files left in the repo). What to attack: names in other forms (without legal form, other case, umlaut spellings, extra spaces or punctuation, first or last word only, possessives), contact surnames in references and titles, e-mail local parts, split IBANs, VAT IDs and cities in free text; plus refusals, links, sample coverage, summary recompute, determinism and edge cases.
- **What came back:** `scripts/test_make_fixtures.py` (74 tests) and `scripts/fixtures_synthetic.py`. 21 tests fail in both modes: 19 real leaks where a planted value is written and the script exits 0, and 2 consistency bugs (two duplicate partners both shown as the same fake in a title; a short malformed VAT ID shown differently in a title than on the partner record). Root causes: the scrubber replaces only exact whole-word forms, the self-check looks only for exact values, and an exemption skipped exactly the texts the scrubber had failed to change. Everything else passed: refusals, links, unchanged fields and order, sample coverage, summary recompute, determinism. The agent recorded two mistakes of its own (a test that passed for the wrong reason, a coverage check stricter than asked) and fixed both.
- **What was wrong, and how it was caught:**
  - The leaks are the script agent's; this agent caught them, as intended. Most need adversarial input; the agent judged the two consistency bugs the likeliest to show up with the real data.
  - Orchestrator checks: no tool call named the data folders; only the two test files were written; re-ran the suite (`FAILED (failures=42)`, which is 21 tests counted once per mode). A `.tmp-test-make-fixtures-*` folder seen in the repo root turned out to be a test run in progress (name and time changed between checks), not a leftover; the pattern was added to `.gitignore` as a backstop.
  - The orchestrator sent the fixes back to the script agent as one structural change rather than 19 patches: token-level checks with umlaut and punctuation normalisation, no exemptions for unchanged text, token-level scrubbing of free text, digit-run checks for split IBANs and VAT IDs (next entry).
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** [round2-fixtures-tests.md](transcripts/round2-fixtures-tests.md)

## 2026-11-28, Fixtures script: fix round (sub-agent, resumed)

- **Task and agent:** make the 21 failing fixtures tests pass without changing any test. The fixtures-script agent, resumed with its context (Opus 5.5, high effort), about 01:37 to 01:46.
- **Context given:** the root cause as the orchestrator read it (exact-match scrubbing, exact-match checking, exemptions for unchanged text) and one structural change in five parts: a word-level check with umlaut, case and punctuation normalisation; no exemptions, kept texts scrubbed instead; word-level scrubbing of free text, bank reference words counted as personal; fixes for the duplicate-partner and short VAT ID bugs; record ids masked before the IBAN-shape check. Tightened rule: no command may name the data folders.
- **What came back:** all tests pass (106 in `scripts/`, 115 in `scripts/findings/`); only `scripts/make_fixtures.py` changed. One deviation from the brief, explained: a "template word" must appear in 3 or more distinct texts linked to 3 or more partners, because counting partners alone let a contact surname in a shared rule text leak. The agent listed what could still make the real run refuse (an IBAN or VAT ID inside a decision or kept text, refused rather than scrubbed) and what could distort fixtures without refusing (a personal word that is also a rare template word becomes `redacted`).
- **What was wrong, and how it was caught:** nothing found. Orchestrator checks: both suites re-run, all pass; the test files were last modified at 01:28 and 01:35, before this round, so they were not changed; no temp folders left; no tool call in the agent's whole run named the data folders.
- **What Otobong changed or overrode:** Otobong ran the script; the fixtures were written from that run.
- **Transcript:** [round2-fixtures-script.md](transcripts/round2-fixtures-script.md) (the export covers both rounds)

## 2026-11-28, Design brief (sub-agent)

- **Task and agent:** write `docs/design-brief.md` for Otobong to approve before any screen is designed: screens mapped to the approved flow, navigation, design-system decisions on shadcn stone, two-layer depth, config-driven parts, accessibility, a canvas plan with placeholders instead of customer figures, the guide pack for screen builders, and open questions. General-purpose agent, Opus 5.5, high effort, background, 01:33 to 01:40.
- **Context given:** hard rules (no data access; open decisions marked `[OPEN: ...]` per screen, never decided; figures only from the checklist, and none on the canvas; Otobong's voice; write one file). Guide pack: the `unslop` web cards for layout, typography, color, interaction, copy and code, no `references/` files, no `nativefit`. Files: `CLAUDE.md`, the case brief and readme, the checklist, the customer document, `docs/decisions.md`, the approved flow boards, `personas/` (worries only).
- **What came back:** about 6,300 words, longer than the 3 to 5 pages asked. Ten screens (S0 to S9) mapped to the flow; sidebar navigation (wizard rejected); IBM Plex Sans and Mono; a 4 px spacing base; three stone overrides that each fix a measured contrast failure; semantic status colors always paired with an icon and a word; green only for checked things; one provenance panel with plain words on top and accounting detail below; a 25-artboard canvas plan; 11 open questions (O1 to O11), one new from the findings (which invoice version counts when the booked one is not the latest); ten assumptions for Otobong.
- **What was wrong, and how it was caught:** the brief ran long and its canvas plan drew both variants of every open decision. Caught by the orchestrator reading the canvas plan: deciding the big questions first would roughly halve the artboards. The orchestrator put O1 to O9 to Otobong in three rounds of choices; Otobong decided O1 to O6, O8 and O9, asked for all access options (O7) to be designed before choosing, and chose to review the brief himself before screens start. The decisions were added at the top of the brief. Other orchestrator checks: no tool call named the data folders; one file written; the one banned-word hit is the rule line that bans it.
- **What Otobong changed or overrode:** decided O1 to O6, O8, O9 (see `docs/decisions.md`); O9 against the orchestrator's recommendation (the advisor can send a note per figure); O6 storage as a JSON file, an option Otobong named himself. The brief's assumptions await his review.
- **Transcript:** [round2-design-brief.md](transcripts/round2-design-brief.md)

## 2026-11-28, Low-fi wireframes on the design canvas (sub-agent)

- **Task and agent:** draw low-fi wireframes of every screen in the approved design brief, each showing its states, its connected flow and the reasoning behind it (Otobong's request), as canvas artboard files. General-purpose agent, **Sonnet 5.5**, high effort, background, 11:03 to 11:13. Sonnet instead of Opus because about 18 % of the weekly usage was left until after the deadline; the plan was to step up to Opus if the result failed review.
- **Context given:** hard rules (no data access; no customer figures on the canvas, placeholders only; write only under `project/wireframes/` in the orchestrator's scratchpad plus a `boards.json` manifest; no publishing, no rendering). Files: the approved brief (its decisions box first), `docs/decisions.md`, the approved flow boards, the canvas format rules. The decided items listed so they are drawn, not re-opened; the three still-open items to draw as OPEN (all three access options side by side). A fixed board layout: screen at 1440 on the left; a side column with purpose, flow links ("comes from" and "goes to" as real links between boards), states, config keys, and "why this shape" with one rejected alternative.
- **What came back:** 10 boards (an index map plus S0 to S9, the queue and answer screens together), 1960 wide, 900 to 2150 tall, all clickable in Play. 6 to 12 states per screen in a strip under each screen. OPEN labels for access (three variants), what an advisor note on a signed version does, and which invoice version counts; one OPEN the agent added itself (whether the failed-load line also shows to the managing director). Additions it flagged as its own reading: a "conflict: answered elsewhere" state, an "Add note" button on the provenance panel, a `[BAND, from config]` placeholder for approximate-match certainty.
- **What was wrong, and how it was caught:** nothing blocking. Orchestrator checks (static, no rendering): no tool call named the data folders; every file has the support line for its subfolder; no unclosed or mismatched tags; all 60 links resolve to an existing board; no dashes; the only numbers in visible text are layout widths and placeholder serials. The live canvas index was read before merging (unchanged since the flow publish), two pages added ("User flow", "Wireframes"), wireframes laid out in rows of four. Board heights are the agent's estimates and were not checked visually, per the canvas rules; Otobong may see empty space or clipping at the bottom of a board.
- **What Otobong changed or overrode:** Otobong asked the four persona agents to review the wireframes before approving.
- **Transcript:** [round3-wireframes.md](transcripts/round3-wireframes.md)

## 2026-11-28, Persona review of the wireframes (four sub-agents)

- **Task and agents:** Otobong asked the persona agents to review the wireframes and check whether their questions are covered. The four persona agent types (finance lead, tax advisor, managing director, product manager) as critics, each alone, in parallel, **Sonnet 5.5**, high effort (budget), 13:40 to 13:43.
- **Context given:** each its own round 1 file (questions, sign-off or acceptance needs, worries), every wireframe board, `docs/data-findings-checklist.md` so it can tell "not in the design" from "not in the data", and for the product manager `docs/decisions.md`. Each wrote one review file: a coverage table (Covered / Partly / Not covered / Not in the data, with board and element), the top things it cannot answer from the screens, what it did not want to see, and a verdict. No reading of each other's reviews.
- **What came back:** four reviews in `personas/review-wireframes-*.md`, all four verdicts "not yet". Combined and checked in `docs/wireframe-review.md`.
- **What was wrong, and how it was caught:**
  - In the wireframes (the Sonnet wireframe agent's work): a question type "Which VAT code" that does not exist in the data, drawn on five boards; a "Retry load" action the app cannot perform; "Ready." over open questions; "Not signed" for an advisor who never signs; the confidence value in the finance lead's plain sentence. The tax advisor agent suspected the first and asked the orchestrator to check; the orchestrator confirmed all five by searching the board text. These were not caught in the orchestrator's earlier static review, which checked format, links and figures but not content against the data's question types.
  - In the reviews: the product manager said "Retry load" implies a write; the orchestrator's first search found only a "Retry" column and a "Show the retry" link, a second search found the button in a state frame, so the claim stands. No review claim was found false.
  - Orchestrator checks: no tool call in any of the four runs named the data folders.
- **What Otobong changed or overrode:** Otobong added all the gaps, chose the role switch for access, removed the failed-load line from the managing director view and adopted the cut order.
- **Transcripts:** [finance lead](transcripts/round3-review-finance-lead.md), [tax advisor](transcripts/round3-review-tax-advisor.md), [managing director](transcripts/round3-review-managing-director.md), [product manager](transcripts/round3-review-product-manager.md)

## 2026-11-28, Wireframes: revision round after the persona review (sub-agent, resumed)

- **Task and agent:** revise the wireframes: fix the five confirmed mistakes (A1 to A5 in `docs/wireframe-review.md`), add the gaps Otobong chose (B1 to B8), reduce S0 to the role switch, remove the failed-load line from S9. The wireframe agent, resumed with its context (Sonnet 5.5, high effort), about 13:55 to 14:00.
- **Context given:** the fix and add list item by item, including the eight real question types from the data so the invented one could not come back, and an instruction to search every board for the removed phrases before reporting. Same hard rules.
- **What came back:** all ten boards and the manifest edited; eight boards grew (S8 to 2900 px tall). Every item reported done.
- **What was wrong, and how it was caught:**
  - A rounding question still showed "Suggested: [ACCOUNT NAME]"; rounding questions suggest an option (use net plus VAT), not an account. Caught by the orchestrator's content check against the data's question types, added after the first review missed the invented type. Fixed by the orchestrator in `S2-Queue.dc.html`.
  - The agent ran a shell search for the text `agent-f-data` inside its own wireframe files, to confirm the boards do not mention it. It did not touch the data folder, but the brief forbids any command naming it. Caught by the orchestrator's transcript scan. Recorded as a minor breach.
  - The orchestrator's phrase search flagged four leftovers; each was checked in context and found harmless ("Show the retry" next to a "Load" column; "when you are ready."; a failed state "The books were not signed."; an annotation about the finance lead's sign-off).
  - Other checks: all eight real question types present on S2; only rounding tagged "Can change VAT"; every link resolves; no unclosed tags; no dashes; no data figures. The live canvas index was re-read (unchanged), sizes updated, rows re-laid out so boards do not overlap, republished (canvas version 5).
- **What Otobong changed or overrode:** Otobong asked what "Not covered" meant, went back to the goal of the task, kept two additions, left out the rest and approved.
- **Transcript:** [round3-wireframes.md](transcripts/round3-wireframes.md) (the export covers both rounds)

## 2026-11-28, Build foundation: skeleton, config, local server, domain logic (sub-agent)

- **Task and agent:** build everything the screens stand on, without the screens. General-purpose agent, Opus 5.5, high effort, background, 15:42 to 16:03, then a fix round about 16:20 to 16:24.
- **Context given:** hard rules (fixtures only, no command naming the data folders; no git; npm packages fine, no runtime network; config not code, with a test for the forbidden words in `src/`; security basics for the local server). Files: `CLAUDE.md`, the decisions, the design brief's system sections, the checklist, the profile, the fixtures readme, the approved wireframes' config keys and states. The full spec: stack, one start command, the config schema and word files, the local server and its versioned answers file, the domain logic module by module, an app shell, tests.
- **What came back:** Vite, React, strict TypeScript, Tailwind, shadcn stone (20 components), IBM Plex and lucide from npm, ajv, Vitest. A validated customer config with all words in config files; a local API mounted in Vite (data endpoints, versioned answers with undo, bulk accept re-checked on the server, notes, hand-over, sign-off with a freeze); domain logic (money as integer cents per currency, arrival summary, queue grouped by partner, VAT and bulk rules, effects, provenance, hand-over checks, masking, CSV journal); the shell with sidebar, role switch and placeholders; a README for screen builders. 128 tests, typecheck clean, `npm audit` 0 vulnerabilities, a live check in the browser pane with no external requests.
- **What was wrong, and how it was caught:**
  - The agent ran two read-only `git` commands against its brief; it reported this itself. The orchestrator confirmed it in the transcript; the fix-round brief forbade git outright and the fix round ran none.
  - The shadcn CLI installed a stray npm package `cn`, rewrote imports to it, pulled in `next-themes` and appended a dark theme. The agent caught and removed all three.
  - The agent's own forbidden-words test caught the customer name in its test files and the screens README; fixed.
  - Values nobody had decided were filled in by the agent (bulk-accept limit, managing director list amount, confidence band cut-offs and words, VAT accounts, brand color). It listed them; the orchestrator put them to Otobong, who kept them as config defaults.
  - Gaps against decisions, found by the orchestrator in the report: masking only in the screens (the server sent unmasked data to every role), sign-off possible without hand-over, and nothing stopping two screen agents from overwriting one words file. Sent back as a fix round after Otobong's decisions: server-side masking per demo user with a logged reveal, sign-off only after hand-over, one words file per screen group. Result: 143 tests, typecheck clean.
  - Orchestrator checks: tests and typecheck re-run (128, then 143, all pass); no forbidden words in `src/`; the two data-folder mentions in the transcript were README text, not access.
- **What Otobong changed or overrode:** decided the five open values (keep as config defaults), server-side masking, notes on a signed version stay listed, hand-over before sign-off.
- **Transcript:** [round4-foundation.md](transcripts/round4-foundation.md)

## 2026-11-28, Screens S0 to S4 and S5 to S9, second customer (two sub-agents in parallel)

- **Task and agents:** build the screens from the approved wireframes on the foundation, with the cut order applied. Two general-purpose agents, **Sonnet 5.5**, high effort, in parallel, 16:26 to about 16:42: one for S0 to S4 (sign-in, arrival, queue and answer, the trace panel), one for S5 to S9 (hand-over, sign-off, signed version, advisor, managing director) plus a second example customer and `docs/new-customer.md`.
- **Context given:** hard rules (fixtures only, no command naming the data folders, no git, no new packages; edit only its own screens, a component folder, a test folder and its own words file; every word through `t()`, every figure a traceable `Figure`, personal fields through the masking helpers). Files: the screens README from the foundation, the design brief's sections for its screens, the decisions, its wireframe boards, and the `unslop` web cards for layout, typography, color, interaction and copy (no `references/`, no `nativefit`). Exactly which states to build and which were cut.
- **What came back:** all ten screens built in the routed files, 222 tests across 27 files (49 and 30 of them new), typecheck clean. Second customer `brandt-voss`, an architecture practice: its own brand color, German number and date formats, review line, thresholds, role names and words; it validates and renders S9 with its own words in a test. Gaps both agents reported: some figures have no trace reference yet (open-questions count and amount, matched bank count, load count, group sums), so they are plain text; the hand-over line cannot say who handed over; no VAT before/after preview (the engine has none), so S3 says the question can change VAT and should be answered on its own.
- **What was wrong, and how it was caught:**
  - **The orchestrator's brief was wrong:** it told both agents to edit only `src/screens/S0*` to `S9*`, but the foundation had named the routed files `SignIn.tsx`, `Arrived.tsx` and so on. Caught by the orchestrator while checking what the foundation commit contained, a few minutes into the run; a correction went to both agents at their next step. Neither had to move work; the final screens directory holds only the routed files.
  - The S0 to S4 agent ran a read-only `git diff` on one file, chained inside a longer command, against its brief. Caught in the transcript scan. Harmless; recorded.
  - The S5 to S9 agent saw a typecheck error in the other agent's file while both were working; it was gone by the end (the other agent fixed it). No overlap in files.
  - Orchestrator checks: the full suite re-run (27 files, 222 tests, all pass), typecheck clean, no forbidden words in `src/`, no stray files, no data access in either run. A live check in the browser pane against the fixtures at 1440 wide: sign-in, arrival and the question queue render with real values and no console errors. Not checked live: the second customer (`CUSTOMER=brandt-voss`), S4 to S9 by eye.
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcripts:** [screens S0 to S4](transcripts/round4-screens-s0-s4.md), [screens S5 to S9](transcripts/round4-screens-s5-s9.md)

## 2026-11-28, Design critique of the built app with the Impeccable skill (two sub-agents)

- **Task and agents:** Otobong asked for an Impeccable review of the whole running app that reports problems without fixing them, says what it understands the design to be, and proposes what to do. The skill's `critique` command, run as its method requires: two isolated sub-agents in parallel, **Sonnet 5.5**, high effort, about 23:47 to 23:50. A: design review by eye (journey walked in its own browser tab at 1440 and 390, heuristic scores, cognitive load, personas). B: the skill's detector over `src/` plus its overlay on four routes in its own tab.
- **Context given:** read-only (no file changes, no saving answers, no hand-over or sign-off, no git); each reads its own section of the skill's critique playbook; product context from `CLAUDE.md`, the design brief and the decisions, since there is no PRODUCT.md; fixtures only.
- **What came back:** A: design specific to this product, look the least authored part; 28/40 on the heuristics; five priority issues (currency mislabel in the queue, an overloaded queue column, an owner view that contradicts the finance lead's, sign-off hidden from navigation, the narrow-screen table). B: 0 source findings (the detector ran by pattern only, element-level checks did not run, so this undercounts) and one skipped heading level on the queue screen.
- **What was wrong, and how it was caught:**
  - A's top issue said the queue shows USD amounts as EUR. The orchestrator checked the fixtures: for 2 of 30 questions, both on USD invoices, the engine's own text says USD while its `amount_affected` currency says EUR. The UI shows the engine's label faithfully; the contradiction is in the engine output. Recorded as a data finding and a design issue (the screen should flag the mismatch, not repeat it).
  - B ran `git status --short` twice against its brief (read-only; it reported this itself).
  - A could not open the sign-off dialog (disabled before hand-over) or see the advisor view (empty before hand-over); it read the source for the dialog. Both are noted as unverified live.
  - B's overlay banner from one route stayed on later screenshots; B identified it as a leftover, not a new finding.
- **What Otobong changed or overrode:** Otobong chose to fix all five issues.
- **Transcripts:** [A design review](transcripts/round5-critique-a-design.md), [B detector](transcripts/round5-critique-b-detector.md)

## 2026-11-29, Fixing the five critique issues (sub-agent)

- **Task and agent:** fix all five priority issues from the Impeccable critique (Otobong's decision), plus the skipped heading level. General-purpose agent, **Sonnet 5.5**, high effort, background, about 00:00 to 00:08.
- **Context given:** hard rules (fixtures only, no command naming the data folders, no git, no new packages; every word through the word files; refinement, not redesign; bug fixes start with a failing test; never weaken a test). Read first: the skill's quality floor (`craft-floor.md`), the screens README, the brief's system section, and only the parts of the skill's `distill` and `clarify` playbooks the fixes need. The five issues in order with the files involved. Run the skill's detector once at the end.
- **What came back:** currency taken from the linked invoice when the engine's label disagrees, with a visible note and per-currency totals, and USD items blocked from the EUR bulk limit (failing test first); a calmer queue (one filter line, bulk bar only on selection, first question opened at wide screens, shorter rows, a shared option line shown once, h2 group headings); an owner headline that answers "did it work" with its reason, the arrival screen's load wording, question titles instead of ids, and a header role switch; sign-off as the last sidebar step with its own status, a "Next: sign off" line after hand-over, "Available after hand-over"; tables that stack below 768 px on S1, S5 and S9; the advisor's sidebar shows its own states. 244 tests (from 222), typecheck clean, detector `[]`.
- **What was wrong, and how it was caught:**
  - Seven assertions in existing tests changed. The orchestrator matched each removed assertion to its replacement in the diff: each now checks the new intended behavior (per-currency text, h2 headings, reasons moved to the checkbox title, no ids on the owner view, the new sign-off wording). None was weakened.
  - The agent's report said it ran no git commands; its transcript shows a read-only `git status` twice, chained inside a longer command. Caught by the orchestrator's transcript scan; the report was inaccurate on this point.
  - In the live check the owner headline first showed a raw word key, `[s9.headline.notYetOpen]`. The key existed in the words file: the running preview had loaded the words at start-up, before the agent added them. A restart fixed it. Lesson for testing: the dev server must be restarted after word-file changes. The console kept showing module errors from hot reloads during the agent's edits; after the restart they were line for line the same, which points to the pane's old log rather than new errors; the pages rendered correctly.
  - Not done: S7 and S8 tables do not stack at phone width (outside the brief's scope); the owner view says "Everything loaded." rather than "one failed and was redone", following Otobong's decision to keep the failed-load story off that view.
- **What Otobong changed or overrode:** Otobong asked to see the most complex page in GInspired next.
- **Transcript:** [round5-critique-fixes.md](transcripts/round5-critique-fixes.md)

## 2026-11-29, The queue screen in GInspired, on the canvas (sub-agent)

- **Task and agent:** Otobong asked to see how his own design system, GInspired, would handle the most complex page. One canvas page of the queue and answer screen (S2 and S3) in GInspired, for comparison with the built shadcn stone version; no code change. General-purpose agent, **Sonnet 5.5**, high effort, about 00:28 to 00:32.
- **Context given:** hard rules (no data access, no customer figures on the canvas, write only one artboard and an install list in the orchestrator's scratchpad, no publishing, no rendering). Read GInspired's README, tokens and the component READMEs this screen needs through the Artifact tool (so they did not pass through the orchestrator's context), the canvas format rules, the S2 wireframe and the built queue components. The page's content listed element by element.
- **What came back:** one 1440-wide page using GInspired's navigation link, list item, filter chip, button, card and check classes and its color, space, shape and state tokens; group headers, the bulk bar and the "what this changes" table composed from tokens because GInspired has no matching component. The agent's comparison: GInspired brings a decided type scale, 44 px targets, focus rings and chip states, and one "selected" idea through its tonal container; it was drawn for slides and roomy app screens, so dense money tables, a side navigation, group headers and a bulk bar are not in it, its title role is large for a work pane and its rows run taller.
- **What was wrong, and how it was caught:** the agent noted that GInspired's README has no section for use on a design canvas and that the orchestrator pointed it at a reference file (`design-system-components.md`) that had not been saved locally; it inferred the setup from the format rules and the bundle. The orchestrator's checks: correct support line, no unclosed tags, no dashes, no figures beyond placeholder partner numbers, no data access. The live canvas index was re-read before adding a "GInspired" page, the board and the design-system record; GInspired's tokens, stylesheet and script were copied onto the canvas server side (canvas version 6). The page was not rendered by eye; the stylesheet path is the first thing to check if it looks unstyled.
- **What Otobong changed or overrode:** Otobong moved the app to GInspired.
- **Transcript:** [round6-ginspired-queue.md](transcripts/round6-ginspired-queue.md)

## 2026-11-29, Moving the app to GInspired (sub-agent)

- **Task and agent:** move the built app's look from shadcn stone to GInspired (Otobong's decision after the canvas comparison), vendored from his claude.ai design system, with a self-hosted open font twin. General-purpose agent, **Sonnet 5.5**, high effort, about 00:52 to 00:57.
- **Context given:** hard rules (fixtures only, no data folders, no git, no runtime network, licence-checked packages, never weaken a test, no change to screens' structure, words, routes, domain or server). Fetch GInspired's README, tokens and stylesheet through the Artifact tool and vendor them with a record of every change; map its roles onto the shadcn variables with contrast checked; font order to try; overrides in `src/ginspired.custom.css` with Otobong's header log; update the brief's section 4; tests, typecheck, detector, external-URL search.
- **What came back:** GInspired version `1795612407-1cb9` vendored in `vendor/ginspired/` (one change: the Google Fonts import removed); the whole bundle in a cascade layer below Tailwind; shadcn variables mapped from GInspired's surface, primary, container and status roles, every text pair computed at 4.5:1 or better; Google Sans Flex and Google Sans Code from npm (OFL-1.1), IBM Plex removed; 9 override lines in `ginspired.custom.css`, each `upstream: asked`; the first customer's brand set to GInspired's primary, the second keeps its teal with derived tonal fills. 244 tests pass with no test edited, typecheck clean, detector `[]`, `npm audit` 0, no external URL in `src/`, `index.html` or the vendored CSS.
- **What was wrong, and how it was caught:**
  - The agent ran 2 read-only `git` commands against its brief (caught in the transcript scan).
  - Live check by the orchestrator after restarting the preview: arrival and queue render in GInspired with no problems, but about 5 question rows fit at 1440 x 900, not the 8 the brief targeted: GInspired's rows run taller. Left open for Otobong.
  - Left as found by the agent: the low-contrast brand fallback in `src/domain/config.ts` is still stone-900, which no longer matches the look.
- **What Otobong changed or overrode:** Otobong called the result "unreadable and bare" and asked for an evaluation before changes.
- **Transcript:** [round6-ginspired-move.md](transcripts/round6-ginspired-move.md)

## 2026-11-29, Readability and layout pass (sub-agent)

- **Task and agent:** Otobong called the screens "unreadable and bare" and asked for the context to be understood and the design evaluated first. The orchestrator evaluated with the Impeccable skill (measured computed styles and looked at three screens at 1440): no hierarchy in tables (headers and cells both 14 px, weight 500), dotted underlines on every number, facts buried in run-on sentences, small grey footnotes, white on white with nothing grouping sections, content stopping at 1120 px flush left, a cramped sidebar switch. Otobong approved the proposed pass. One general-purpose agent, **Sonnet 5.5**, high effort, about 01:10 to 01:17.
- **Context given:** refinement within GInspired; hard rules (fixtures only, no git, no packages, words through the word files, never weaken a test, the brief's bans: no KPI tiles, cards in cards, side stripes, charts); read the skill's quality floor and the parts of its `typeset` and `layout` playbooks it needs; the six approved changes; overrides logged in `ginspired.custom.css`.
- **What came back:** quiet table headers and right-aligned tabular numbers; figures in primary color with the underline only on hover and focus; a tonal page surface with white section cards and a status band; two columns on arrival and hand-over from about 1040 px of content width; label and value pairs for the export rows and the unreviewed engine decisions; icon lists for "Not checked here" and "What goes to the advisor"; 44 px sidebar pills and a compact user menu. 244 tests pass with no test file changed, typecheck clean, detector `[]`, every new text pair at 4.5:1 or better. 5 new override lines, each `upstream: asked`.
- **What was wrong, and how it was caught:** nothing broken. Orchestrator checks: tests and typecheck re-run, no test file changed, no data access and no git commands. Live look after restarting the preview (word files changed): arrival, hand-over and the queue render as described. Two things left open on the queue: about 4 question rows fit at 1440 x 900, and the filter line wraps onto two lines in the narrow list column. Deviations the agent explained: the two-column switch is measured on content width, not viewport; the failed-load detail stays one click down (an earlier decision); no fact pairs on the managing director band to avoid repeating the same openable figures.
- **What Otobong changed or overrode:** Otobong asked for an ERP review of tables, balances, long lists, dropdowns and copy.
- **Transcript:** [round6-readability.md](transcripts/round6-readability.md)

## 2026-11-29, ERP design and copy review of the whole app (sub-agent, Opus)

- **Task and agent:** Otobong asked for a design agent to review every page, sub-page, component and data set from an ERP point of view: data tables, balances and positions per user type, long sets grouped into accordions, badly structured dropdowns, copy; report first. First launched on Sonnet to save budget; Otobong asked for Opus for design, so the orchestrator stopped the Sonnet run before it wrote anything and relaunched the same brief on **Opus 5.5**, high effort, about 01:28 to 01:35. Preference saved as a memory.
- **Context given:** review only (one report file, no git, no saving answers or hand-over or sign-off); product context from `CLAUDE.md`, the brief, the decisions, the screens README and the data profile; the live app walked as all three roles in its own tab; the five concerns spelled out; the brief's bans.
- **What came back:** `docs/erp-design-review.md` (inventory, findings per concern, a 20-item plan with an Impeccable command each, 9 questions). Top findings: some answer options need a second choice the screen never asks for (which invoice, which credit note, the corrected VAT ID); tables lack sticky headers and sorting and two S1 tables scroll sideways at 1440; long sets will not scale to the real data (S8 VAT list, S4 "Made of", S1 open balances without subtotals); balances incomplete (credit notes and overpayments not netted per partner, payment status per invoice never shown, bank movement reads like a balance, no VAT summary for the advisor, no largest debtors for the managing director); the partner filter is a flat native select without search; copy bugs ("1 open credit notes", "money out EUR -1,354.73", an option reading "... redacted.").
- **What was wrong, and how it was caught:** the orchestrator checked two claims: the word "redacted" appears twice in the fixtures (the fixtures scrubber replaced a word it treated as personal: a side effect of the orchestrator-directed token scrub, fixable in the fixtures script), and the table wrapper's horizontal overflow with no sticky style anywhere (confirmed). No data access, no git; only the report written. Unverified: S7 and S8 full content (only their "not yet" states were reachable without changing the demo state); one empty source panel the agent saw once, possibly caused by its own scripted Escape key.
- **What Otobong changed or overrode:** model changed to Opus for design. Answers to the review's questions: all three kinds of position, with amounts (the orchestrator had recommended one); pickers; payment status without "overdue"; plan items 1 to 9.
- **Transcript:** [round7-erp-review.md](transcripts/round7-erp-review.md)

## 2026-11-29, Building ERP review items 1 to 9 (sub-agent, Opus)

- **Task and agent:** build items 1 to 9 of `docs/erp-design-review.md` plus Otobong's decisions (positions in three views with amounts, pickers for second-step answers, payment status without "overdue", the fixture scrub leak). **Opus 5.5**, high effort, about 01:40 to 02:00.
- **What came back:** copy fixes; full-width tables on What arrived with one "How sure" column; one row per kind and currency; collapsible queue groups with count, amount and progress; a searchable partner filter grouped by customers and suppliers, type counts, a "Group" control; pickers saved with the answer and validated by the server (422 on missing, unknown or invalid values; bulk accept skips answers that need a choice); open items netted per partner and currency with payment status chips; account balances by type; posting lines as a data table; sticky headers; the scrubber fix (failing test first). Added `cmdk` through the shadcn CLI. 291 tests, 108 Python tests, typecheck clean, detector `[]`, `npm audit` 0.
- **What was wrong, and how it was caught:** the shadcn CLI again installed a stray package `cn` and rewrote an import; the agent removed it. Seven assertions in existing tests changed; the orchestrator matched each to its replacement: five reworded for new labels and layout, one (credit notes left out of totals) replaced by the netting behavior Otobong decided, and two answer tests given an invoice so they satisfy the new validation, assertions unchanged. Under load four interaction tests once hit the 5-second timeout; reruns passed (orchestrator's run: 31 files, 291 tests pass). Live check after a preview restart: no table on What arrived overflows at 1440. Not checked live: the advisor's wide tables (reachable only after a hand-over). Not done: folding single-question partners (needs Otobong's answer), the managing director's largest debtors list (item outside 1 to 9).
- **Otobong must run:** the fixtures command again, so the scrub fix takes effect.
- **What Otobong changed or overrode:** Otobong re-ran the fixtures script for the scrub fix.
- **Transcript:** [round7-erp-build.md](transcripts/round7-erp-build.md)

## 2026-11-29, Frontend engineering review (sub-agent)

- **Task and agent:** Otobong ran the Frontend Engineer skill: "review this app and tell me what can be improved". Review only, one general-purpose agent, Sonnet 5.5, high effort, following the skill's architecture, performance, accessibility, testing, API and React references. Report: `docs/frontend-review.md`.
- **What came back:** findings in seven areas with file and line, a top-10 list with effort, and what to keep. Top five: no served production path (the API is mounted only on the dev server); undo fails silently, every save error reads as "retry" even when the server says frozen or already signed, and no error boundary; out-of-order save responses can overwrite newer answers in the UI; the advisor's VAT table can render up to 1,770 rows of unmemoised components; two duplicated UI kits from the parallel screen agents and 11 casts hiding a config type mismatch.
- **What was wrong, and how it was caught:** nothing found false. The orchestrator confirmed the top four in the code (only `configureServer` in `server/plugin.ts` and no preview or serve script; `void undo()` in the answer pane; no error boundary in `src/`; every command response overwrites the answers state). The agent noted the report file changed on disk after it wrote it and did not look at the change.
- **What Otobong changed or overrode:** Otobong chose to fix the three before-Monday items.
- **Transcript:** [round8-frontend-review.md](transcripts/round8-frontend-review.md)

## 2026-11-29, Engineering fixes before Monday (sub-agent)

- **Task and agent:** fix the three before-Monday items of `docs/frontend-review.md` (Otobong's go-ahead). Sonnet 5.5, high effort (code, not design).
- **What came back:** the API mounted on the preview server too, with `npm run serve` (build, then serve at 127.0.0.1:4173), checked by the agent on a real build; one map from server error codes to messages (`src/app/errors.ts`), Try again only where a retry can work, undo errors shown, an error boundary around the routed screen that keeps sidebar and header; a revision counter on the answers file so an older response never replaces a newer one (failing test first with two saves answered in reverse order). 328 tests (from 291), typecheck clean, detector `[]`.
- **What was wrong, and how it was caught:** the agent ran one read-only `git diff --stat` against its brief and reported it. Not done (outside the three): hand-over and sign-off errors still use their fixed messages; no boundary around the trace sheet body. Orchestrator checks: tests and typecheck re-run, no assertion removed from existing tests, `serve` script present.
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** [round8-eng-fixes.md](transcripts/round8-eng-fixes.md)

## 2026-11-29, Layout and spacing check (sub-agent, Opus, report only)

- **Task and agent:** check layout, header and spacing against a console-style layout reference Otobong supplied (structure only), report before any fix. Opus 5.5, high effort. Report: `docs/layout-review.md`.
- **What came back:** two different shells by role (owner without sidebar, role switch in different places and forms), a 56 px non-sticky header not spanning the window, two nested `main` landmarks, the content left edge and max width varying by page, inconsistent gaps and table padding, no page header row with the action on the right, filters off GInspired scale; a target layout (64 px sticky full-width top bar with company name linking to the start page and one role switch at top right, 256 px sidebar, content max 1200, 48 px side padding, title row with action, 36 px filter chips, 44 px table rows) and ten questions.
- **What was wrong, and how it was caught:** nothing found false; the orchestrator confirmed the nested `main` in the code. The reference screenshots contained personal details; the brief told the agent to describe structure only.
- **What Otobong changed or overrode:** Otobong approved the target, but with no sidebar for the owner (against the recommendation).
- **Transcript:** [round9-layout-review.md](transcripts/round9-layout-review.md)

## 2026-11-29, Building the new layout (sub-agent, Opus)

- **Task and agent:** build the approved layout from `docs/layout-review.md` with Otobong's decisions (owner without sidebar, width 1200, actions in the title row). Opus 5.5, high effort.
- **What came back:** one 64 px sticky full-width app bar with the company name linking to the start page and one role switch at top right on every page; a 256 px grouped sidebar (groups from a new optional config field) for finance lead and advisor; the owner full width; one `main`; a page template with title, action on the right and status below; 44 px table rows with a dense variant; pill filter chips; reserved scrollbar space. 39 files, 328 tests, typecheck clean, detector `[]`; 11 override lines, each `upstream: asked`. The agent checked all three roles live and fixed a clipped note column.
- **What was wrong, and how it was caught:** two test assertions changed where the markup moved (sidebar list split into groups; the breadcrumb Otobong removed became a check on the company-name link); the orchestrator counted them in the diff and both still assert the same behavior. New sidebar words showed as raw keys until the preview was restarted (known: words load at start-up). The advisor's grouping with no label was the agent's own choice. Not checked: widths below 1440, handed-over and signed states.
- **What Otobong changed or overrode:** Otobong tested it and found the problems in the queue and the source panel.
- **Transcript:** [round9-layout-build.md](transcripts/round9-layout-build.md)

## 2026-11-29, Questions screen and source panel redesign (sub-agent, Opus)

- **Task and agent:** fix the Questions list, the question detail and the source side panel from Otobong's screenshots, after first mapping what data each section shows and for whom; a second screenshot (no-amount row) added mid-run. Opus 5.5, high effort.
- **What came back:** the panel no longer repeats the question; it leads with the amount affected, what it is built from, who decided and how sure (band word for the finance lead, value in accounting detail), records it touches with "None linked" instead of "Not in the data" for rows that do not apply; partner resolved through the linked invoice (bug, failing tests first); full group names, two-line titles, aligned amounts, compact chips, one toolbar row, filters sized to fit; disabled checkboxes drawn as disabled; only the open row tinted. 333 tests, no existing assertion changed, typecheck clean, detector `[]`.
- **What was wrong, and how it was caught:** the agent tried to stop the preview server to load new words and was refused by the safety check (correctly: the orchestrator started it); the orchestrator restarted it and checked the queue live. Not checked by eye: the invoice and advisor panels (the agent read their text only).
- **What Otobong changed or overrode:** Otobong added the no-amount row while the agent was running.
- **Transcript:** [round9-questions.md](transcripts/round9-questions.md)

## 2026-11-30, Hand-in documents (separate session, Sonnet)

- **Task and agent:** draft `docs/design-rationale.md` and `docs/what-we-would-measure.md`, complete `docs/left-out.md`, replace the settled placeholders in `docs/customer-document.md`. A separate Claude Code session, Sonnet, no sub-agents, no code changes.
- **Context given:** `CLAUDE.md`, the decisions (later entry wins), the review documents, the agent log, `profile/findings.txt`; reasons recorded as not stated stay placeholders for Otobong; no invented quotes, metrics or facts.
- **What was wrong, and how it was caught:** the orchestrator matched each tagged figure to its findings line: 56 matched, 1 wrong tag (the 9 invoices with an earlier exchange-rate day carried `[invoices.q6]`; the figure is printed in `[invoices.q4]`). The wrong tag was in the first customer document draft, which the orchestrator had reported as checked figure by figure; that check missed it. Tag corrected. Not checked: the prose claims about the app and which events it records.
- **What Otobong changed or overrode:** Nothing recorded.
- **Transcript:** not exported (separate session).

## 2026-11-30, Hand-in checks (orchestrator)

- **Task and agent:** fill the log placeholders from recorded answers, rename, commit and merge for the hand-in. Orchestrator, no sub-agents.
- **What came back:** 333 of 333 tests pass, typecheck clean, both Python suites pass.
- **What was wrong, and how it was caught:** one run in between had 1 failure of 333. The orchestrator did not keep the name of the failing test, so the cause is not known; the next run passed with no code change. It may be the interaction timeout seen earlier on a busy machine, but that is not confirmed.
- **What Otobong changed or overrode:** asked for the co-author line to be removed, which rewrites the branch commits.
- **Transcript:** not exported.

## 2026-11-30, First run on the full data (Otobong, with the orchestrator)

- **Task and agent:** Otobong ran the app on the full data and compared the arrival screen with the findings.
- **What was wrong, and how it was caught:** Otobong saw that receivables did not match the two figures the orchestrator had told them to expect. The app was right and the expectation was wrong: 5,777,498.69 adds open credit notes to what customers owe, because credit notes carry their open amount as a positive number. The same wrong figure was in the design rationale and the findings checklist; both are corrected. The app takes off credit notes and overpayments and does not show the steps, so the screen cannot be reconciled with the engine's figure without help.
- **What Otobong changed or overrode:** found the mismatch.
- **Transcript:** not exported.

## 2026-11-30, Summary and Details tabs (sub-agent, Opus)

- **Task and agent:** build the Summary and Details tabs on the arrival screen, new sidebar words, two display fixes, from Otobong's request for a plain summary as a tab. Opus 5.5, high effort, separate worktree. The usual separate test agent was skipped because the weekly usage was at 95 %; the orchestrator reviewed the tests.
- **What came back:** 376 of 376 tests, typecheck and build clean. Existing assertions changed: two sidebar words; the advisor negative test widened; eight tests open the Details tab first.
- **What was wrong, and how it was caught:** the agent's first test run failed on its own arrow-key test (timing), which it fixed. The agent flagged, and the orchestrator fixed, two wordings: the invoice total did not say credit notes are included, and "Of those 7, 5" read as a decimal. The orchestrator also found that "rows" did not say invoice rows. Not checked: full data, second customer by eye, screen reader.
- **What Otobong changed or overrode:** asked for the summary first, then for a tab in place of the orchestrator's on-page table.
- **Transcript:** not exported.

## 2026-11-30, Start page and a full journey on the sample (orchestrator)

- **Task and agent:** Otobong asked the orchestrator to take over steps for speed. The orchestrator built the approved start page itself (no sub-agent, no separate test agent: weekly usage at 95 %) and ran the journey on the sample in the browser: answer, undo, bulk accept, hand over, advisor, sign off, managing director.
- **What came back:** 380 of 380 tests, typecheck clean. The start page replaces the sign-in screen, so its radio, table and Continue assertions became assertions on the new list; one new config field, `purpose`, per role.
- **What was wrong, and how it was caught:** a bulk accept could not be undone from the screen. The server supported it and the rationale said "every bulk action can be undone as one step", but no button called it. Earlier checks and tests missed it; the journey run caught it. Failing test first, then fixed. Also found, not changed: the managing director page says names are not shown, but its list shows partner names (config `partnerName: show`); and it says "every load finished" although one load failed and its retry finished. The rest of the full-data run (questions, hand-over, other roles) is still not done.
- **What Otobong changed or overrode:** approved the small start page.
- **Transcript:** not exported.

## 2026-11-30, Names hidden from the managing director, receivables steps (orchestrator)

- **Task and agent:** build Otobong's four answers. Orchestrator, no sub-agents, no separate test agent (usage).
- **What came back:** 383 of 383 tests, typecheck clean. Two tests that asserted partner names reach the managing director now assert they do not (Otobong's decision); three texts updated.
- **What was wrong, and how it was caught:** hiding the name fields was not enough. A new test that searches every file the managing director can fetch found partner names inside 11 question titles; the server now replaces known partner names in all text with the partner id. Names spelled differently from the partner list are not caught, and the names stay if the partner file is missing. "Every load finished" was not true after a failed load; it now says all data is loaded. Not checked on the full data.
- **What Otobong changed or overrode:** chose to hide the names.
- **Transcript:** not exported.

## 2026-11-30, Plain words for who chose the account (orchestrator)

- **Task and agent:** Otobong asked what "bookings follow a fixed rule" and "model" mean; the orchestrator proposed plain words and Otobong said to change it. No sub-agents.
- **What came back:** 384 of 384 tests, typecheck clean. The summary speaks of set rules and best guesses, "without asking you" for the finance lead and "without review" for other roles. "Model" stays where the exact source is shown.
- **What was wrong, and how it was caught:** Otobong could not read the line, so neither could a finance lead. The orchestrator also called it an AI model; the data only says model.
- **What Otobong changed or overrode:** the wording.
- **Transcript:** not exported.

## 2026-11-30, Managing director figures (orchestrator)

- **Task and agent:** Otobong looked at the managing director page on the full data and said it could be better. Built by the orchestrator, no sub-agents, no separate test agent (usage).
- **What came back:** 389 of 389 tests, typecheck clean; checked in the browser on the sample at 1440 and 375.
- **What was wrong, and how it was caught:** the account totals the agents had built for the managing director were misleading (invoice postings only; assets of paid invoices still counted, revenue shown negative), and the label the orchestrator had added to receivables hours earlier was clumsy. Otobong caught the page; the orchestrator found the cause. Tests that asserted the old list and the totals now assert the new table and that the totals are gone.
- **What Otobong changed or overrode:** asked for a better page and approved the table.
- **Transcript:** not exported.

## 2026-11-30, Sidebar on the start page (orchestrator)

- **What was wrong, and how it was caught:** the finance lead's sidebar stayed on the new start page after going back to it. The orchestrator had only looked at the page signed out; Otobong caught it. Failing test first, then fixed.
- **Transcript:** not exported.

## 2026-11-30, Documents finished (orchestrator)

- **Task and agent:** Otobong, exhausted, asked the orchestrator to finish. It cut the customer document from 1,575 to 843 words, removed the quote placeholders (no quotes were invented), closed the remaining placeholders in the rationale, updated it for the night's changes, and made the README work for someone who downloads the repository. It also drafted speaking notes for the two videos, kept outside the repository.
- **What was wrong, and how it was caught:** the placeholders asked for reasons Otobong had not given. The rationale now argues from the findings and the trade-offs and says so; `docs/decisions.md` keeps "not stated". Checked: every figure in the shortened customer document appears on the findings line its tag names.
- **What Otobong changed or overrode:** asked the orchestrator to write text `CLAUDE.md` had reserved for Otobong.
- **Transcript:** not exported.
