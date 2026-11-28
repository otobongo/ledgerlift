# Agent log

## Round 1 personas

Round 1 personas (finance lead, tax advisor, managing director, product manager) created from the brief and data README only, before any data was read.

What they got wrong: _(Otee to fill in)_

## 2026-11-27, Project structure set-up

- **Task and agent:** set up the project structure from Otee's set-up prompt. Done by the orchestrator (main session, Claude Opus 5.5) directly, no sub-agent.
- **Context given:** Otee's set-up prompt: eight steps (folders, file moves, `.gitignore`, agent log, decisions, left-out, `scripts/profile.py`, git init) plus rules: work only in the project folder, do not search for, open, move or list any JSON data files, do not create `engine-output/`, do not commit, stage or push.
- **What came back:**
  - Created `profile/`, `fixtures/`, `scripts/findings/`, `src/` (`docs/` and `personas/` already existed).
  - Renamed `ORCHESTRATOR.md` to `CLAUDE.md`, replacing a short `CLAUDE.md` the orchestrator had written earlier that only loaded `ORCHESTRATOR.md`. Updated references in the agent definitions, `personas/README.md` and `docs/decisions.md`.
  - Added `engine-output/` and `*.env` to `.gitignore`, replacing the narrower `engine-output/*.json` rule.
  - Wrote this log, `docs/decisions.md` (Open copied verbatim from `CLAUDE.md`) and `docs/left-out.md` (heading only).
  - Wrote `scripts/profile.py` with the given content. Not run.
  - The folder was already a git repository. Nothing was staged, committed or pushed in this task.
- **What was wrong, and how it was caught:**
  - The prompt assumed a fresh folder. Several steps clashed with work the orchestrator had done earlier the same evening: `engine-output/` already existed (created by the orchestrator, holding only the data readme), `docs/agent-log.md` already held a full round 1 entry, and the persona files were already in `personas/`. Caught by listing the project root (JSON files excluded) before changing anything. The orchestrator asked Otee about the two clashes that would overwrite or move existing work.
  - `data-findings-checklist.md` was not in the project root, so it was not moved. The orchestrator did not look for it outside the project folder.
  - Orchestrator review of `scripts/profile.py` (not changed, as instructed): it prints every distinct string value under 25 characters for any field with 1 to 8 distinct values. On fields with few records, such as users in `summary.json`, that can print names, e-mail addresses or account numbers. Raised with Otee before it is run.
- **What Otee changed or overrode:**
  - Agent log: Otee's version becomes `docs/agent-log.md`; the orchestrator's earlier notes move to `docs/agent-log-orchestrator-notes.md`.
  - Data readme: moved from `engine-output/` to `brief/`. The now empty `engine-output/` was removed, so Otee creates it when placing the data.
- **Transcript:** orchestrator main session. Not exported: the raw session includes the operator's private global instructions.

## 2026-11-27, Safer profile script (draft for comparison)

- **Task and agent:** draft a version of `scripts/profile.py` that cannot print personal data, for Otee to compare before running either. Done by the orchestrator (main session, Claude Opus 5.5) directly, no sub-agent.
- **Context given:** Otee's go-ahead after the orchestrator flagged that `scripts/profile.py` prints every distinct short string for fields with 1 to 8 values, which on small lists (users, partners) means names, e-mail addresses and IBANs. Hard rule 1 in `CLAUDE.md`.
- **What came back:**
  - `scripts/profile_safe.py`, next to `profile.py`, which is unchanged. Per field path: types, counts, presence and nulls, length range, value shapes (letters become A or a, digits become 9), numeric range, and enum values only when they pass a set of checks (field and its parent object not personal-looking, no `@`, no whitespace, no 5+ digit run, not IBAN-like, frequent enough or a lowercase code in a category field). A last check refuses to print anything e-mail- or IBAN-like.
  - `scripts/test_profile_safe.py`: 25 tests on made-up data inside the test file (stdlib `unittest`, no framework added). Result: 25 passed.
  - Side-by-side run on the same made-up file: `profile.py` printed the made-up e-mail addresses, names, IBANs, logins and partner IDs; `profile_safe.py` printed none of them and still showed `failed (1)`, the `decided_by` kinds, roles and currency codes. Neither script has been run on the real data.
- **What was wrong, and how it was caught:**
  - First draft checked only the field's own name, so a nested `name.first` or `contact.email` would have counted as safe. Caught by the orchestrator re-reading the draft before writing tests. Now the parent object's name is checked too.
  - First draft computed "present x/y" for items of plain arrays, which compares unlike things. Caught on the same re-read. Fixed.
  - First draft hid a currency code that appears only once (for example a single USD invoice), which would hide exactly the kind of outlier worth finding. Caught while writing the tests. Three-letter codes in currency fields are now shown.
  - Known limits, not fixed: rare uppercase codes outside currency fields are hidden (shapes still show); numeric ranges print the smallest and largest single amount.
- **What Otee changed or overrode:** _(Otee to fill in: which script to use)_
- **Transcript:** orchestrator main session. Not exported: the raw session includes the operator's private global instructions.

## 2026-11-27, Correction: raw data location (caught by Otee)

- **Task and agent:** orchestrator (main session, Claude Opus 5.5), no sub-agent. Otee asked for step-by-step instructions to bring the data in and run the profile.
- **What the orchestrator got wrong:** its instructions told Otee to create `engine-output/` inside the project and copy the raw JSON files into it. That breaks the data rule in `CLAUDE.md` and Otee's set-up instruction "Do not create an engine-output folder". The orchestrator treated the `.gitignore` entry as enough protection; gitignore only stops commits, not agents reading the files. The same assumption was already built in earlier: `scripts/profile_safe.py` documented `engine-output/*.json` as its input, the agent definitions named `engine-output/` as where the data sits, and the orchestrator had written in `docs/decisions.md` and in its own set-up log entry that Otee would place the data in a project-level `engine-output/`.
- **How it was caught:** by Otee, on reading the instructions, before running steps 2 and 3. Not caught by the orchestrator.
- **What Otee changed or overrode:** the raw data lives outside the project at `../agent-f-data/engine-output/`, which Otee creates and fills. No agent creates, reads, lists or searches `engine-output/` inside the project or `../agent-f-data/`. Scripts read the data location from `DATA_DIR` only.
- **What the orchestrator changed:**
  - `scripts/profile_safe.py` now takes the folder from `DATA_DIR` only. It refuses to run if `DATA_DIR` is unset, is not a folder, or points inside the repository; accepts file names but not paths; labels output by file name only.
  - `scripts/test_profile_safe.py`: the end-to-end tests now go through `DATA_DIR` and cover each refusal. 32 tests, 32 passed.
  - `.claude/agents/*.md`: data rule rewritten to name `../agent-f-data/engine-output/` as off limits, forbid creating or looking for `engine-output/` in the project, and require `DATA_DIR` in scripts.
  - `docs/decisions.md`: new decided entry for the data location; the earlier readme entry marked as carrying the orchestrator's wrong assumption.
  - `personas/product-manager.md`: one line that said the front end "starts against `engine-output/`" now carries a dated correction.
  - Left as is: `.gitignore` still ignores `engine-output/` as a backstop; `CLAUDE.md` (Otee's text) and earlier log entries are unchanged, so the record shows what was assumed at the time.
- **Not checked by the orchestrator:** whether an `engine-output/` folder now exists inside the project. Checking would mean listing it, which the rule forbids.

## 2026-11-27, Findings scripts (sub-agent)

- **Task and agent:** write aggregate-only scripts in `scripts/findings/` that answer every question in `docs/data-findings-checklist.md`, for Otee to run. One general-purpose agent, Opus 5.5, high effort, background, 23:46 to 23:59.
- **Context given:** hard rules first (never touch `../agent-f-data/` or any `engine-output/`; data folder from `DATA_DIR` only, refuse if unset, not a folder or inside the repo; aggregates only, with a list of fields never to print and system texts allowed through a guard; Decimal money per currency; stdlib only; no git; no tests; write only in `scripts/findings/`). Files to read: `CLAUDE.md`, the checklist, `profile/profile.txt`, `profile/NOTES.md`, `brief/README.md`, `scripts/profile_safe.py`. Required structure: shared `common.py`, one module per checklist section with a pure `report(data)`, `run_all.py`, every output line tagged `[section.qid]`, "not in data" instead of guesses, every chosen rule printed in the output.
- **What came back:** `common.py`, `expected.py`, `summary.py`, `decisions.py`, `invoices.py`, `bank.py`, `partners.py`, `accounts.py`, `extra.py`, `run_all.py` (2,272 lines). Smoke-run by the agent on made-up data in its scratchpad, outside the repo. Its report lists the rules it chose (confidence bands, money concentration, a three-part rule for "could change VAT", how open items and overdue are recounted), five questions the data cannot answer (the 72 removed rows are not listed; history holds gross only, so VAT change between versions is unknown; no `person` decisions with a name; no runner-up match field; no dedicated credit-note link), and six fields whose meaning it was unsure of.
- **What was wrong, and how it was caught:**
  - Nothing broken found in review. The orchestrator checked the agent's transcript: none of its 26 shell, 3 read or other calls referenced the data folder (its first scan wrongly flagged the usage lines inside the scripts' docstrings; a narrower scan on shell, read and search calls found 0). The orchestrator read `common.py` in full and every line that touches a personal or free-text field: those only count, compare or search, and every output line passes a final check that refuses e-mail, IBAN or record-id shapes. Row-number evidence for the removed duplicates is printed as counts, not row numbers.
  - The agent flagged that `python3 -I` writes `__pycache__` into the repo. The orchestrator added `__pycache__/` and `*.pyc` to `.gitignore`.
  - Not yet verified: correctness of each answer. That is the test agent's task (next entry).
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-findings-scripts.md](transcripts/round2-findings-scripts.md)

## 2026-11-28, Findings tests and adversarial review (sub-agent)

- **Task and agent:** write tests for `scripts/findings/` and try to make the scripts leak personal data. A separate agent from the one that wrote the scripts. General-purpose agent, Opus 5.5, extra-high effort, background, 00:00 to 00:21.
- **Context given:** hard rules (never touch the data folder or create `engine-output/`; synthetic data only; stdlib `unittest`; no git; never modify the scripts; on a bug, leave a failing test and report it; never skip or loosen a test). Files to read: `CLAUDE.md`, the checklist, the profile and notes, the readme, every script. What to test, privacy first: planted fake markers in every personal and free-text field and every record id; attempts to break the guards; `DATA_DIR` refusals; exact answers on a small known dataset; edge cases; Decimal exactness.
- **What came back:** `synthetic.py` and five test files, 113 tests. 104 passed, 9 failed, each on a real bug. The older suite still passed 32 of 32. With planted markers in every personal field, no module printed any of them. Nine bugs: three privacy gaps found with crafted inputs (a single-word name in a code field prints in clear; a record id joined by "_" in a file name is not masked; an IBAN with dashes or in lower case is not refused), a `DATA_DIR` inside the repo accepted when typed in different letter case, a NaN confidence counted as certain, a list in a code field knocking out whole questions, wrong "unexpected" counts, a wrong "extra versions" figure when an invoice has no history, and VAT word matching inside words like "August". Eight smaller observations without tests.
- **What was wrong, and how it was caught:**
  - The test agent ran `ls -d engine-output` from inside the repo, to confirm it had not created the folder. Result: "No such file or directory"; nothing was read. It still breaks Otee's rule that agents never list or search `engine-output/`, which the brief repeated. Caught by the orchestrator scanning the agent's transcript for any shell, read or search call naming the data folders. Later briefs forbid any command that names those folders, existence checks included.
  - The orchestrator re-ran both suites itself and got the same numbers (113 run, 9 failures; 32 OK).
  - The bugs were in the script agent's work and were caught by this agent, as intended. They went back to the script agent (next entry) with the failing tests unchanged.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-findings-tests.md](transcripts/round2-findings-tests.md)

## 2026-11-28, Findings scripts: fix round (sub-agent, resumed)

- **Task and agent:** make the 9 failing tests pass without touching any test. The script agent from the earlier entry, resumed with its context (Opus 5.5, high effort), about 00:22 to 00:25.
- **Context given:** the 9 failing test names with the module and line at fault and a direction for each (for example: which value shapes `code()` may print in clear; lookarounds instead of `\b` for record ids; IBANs in any case and with dashes; case-insensitive repo check; NaN and out-of-range confidences as unexpected; lists in code fields counted, not crashing; per-item unexpected counts; extra versions as the sum of max(0, history length minus 1); whole-word VAT matching). Plus four small fixes. Tightened rule: no command may name the data folders, existence checks included.
- **What came back:** all 113 tests pass. Changes as directed, plus a `sanitize()` pass on a copy of the data and a `date_text()` for ISO dates. It allowed `SKR04`-style codes in clear because an existing test expects no shapes on baseline data. It did not add thousands separators to the `summary.q2` row counts, because an existing test expects them without; the orchestrator agrees the test wins.
- **What was wrong, and how it was caught:**
  - `code()` now printed every integer in clear. A bank account or phone number stored as an integer would have passed. Caught by the orchestrator reading the new `code()`. The orchestrator wrote a failing test first (`test_findings_code_ints.py`, 1 of 2 failing), then changed `code()` so integers of 7 or more digits print as a shape. 115 of 115 pass.
  - Checked by the orchestrator: no command in the agent's whole run named the data folders; the test files were last modified 00:15 to 00:20, during the test agent's run, so the fix round did not change them; both suites re-run (115 OK, 32 OK).
- **Also set:** `.claude/test-command` runs both suites, so the commit gate tests scripts on every code commit.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-findings-scripts.md](transcripts/round2-findings-scripts.md)

## 2026-11-28, Customer document draft (sub-agent)

- **Task and agent:** draft `docs/customer-document.md` (press release and FAQ, one to two pages) for Otee to edit and own. General-purpose agent, Opus 5.5, high effort, background, 00:53 to 00:56. Ran in parallel with the fixtures-script agent.
- **Context given:** hard rules (no data access, not even existence checks; every figure copied from `docs/data-findings-checklist.md` with its findings tag in an HTML comment; no invented quotes, names or facts, quote placeholders instead; open product decisions marked `[OPEN: ...]`, not decided; persona files only for each role's worries, no invented names, no tax-law citations; Otee's voice rules; load only the `unslop` copy card). Files: the brief, data readme, `CLAUDE.md`, the filled checklist, `docs/decisions.md`, `personas/`.
- **What came back:** 1,348 words, slightly over two pages. 13 `[OPEN: ...]` and 2 `[QUOTE: ...]` placeholders; every figure tagged. It named two questions not yet on the open list (how the advisor and managing director get access; whether the 123 unreviewed model bookings and 166 approximate payment matches get their own review step) and listed findings it left out to keep figures few.
- **What was wrong, and how it was caught:**
  - "No question depends on another" overstated the finding: no decision references another, but 4 invoices carry two questions each `[decisions.q3]`. Caught by the orchestrator checking each claim against `profile/findings.txt`. Rewritten to say both.
  - "Rule decisions are always certain" turned a confidence of 1.0 into a claim of certainty, and the same sentence mixed booking decisions with payment matches. Caught on the same check. Rewritten to state the 1.0 confidence with its tag, and to separate bookings from payment matches.
  - The agent reported that the brief's example tag `[expected.e3]` did not exist. It does exist in `profile/findings.txt`; the agent only looked in the checklist, which cites `[summary.q2]` for the same figure. No harm: the tag it used is correct.
  - Checked by the orchestrator: no tool call named the data folders; the only file written was the draft; no dashes or banned words.
  - The two new open questions were added to `docs/decisions.md` under "Open".
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-customer-document.md](transcripts/round2-customer-document.md)

## 2026-11-28, Scrubbed fixtures script (sub-agent)

- **Task and agent:** write `scripts/make_fixtures.py`, which Otee runs to produce scrubbed fixtures in `fixtures/` for the front-end tests. General-purpose agent, Opus 5.5, high effort, background, 00:53 to 01:13. Ran in parallel with the customer document agent.
- **Context given:** hard rules (no data access, not even existence checks; `DATA_DIR` with the same refusals as the findings scripts; `--out` inside the repo; stdlib; no git; no tests; write only the script). Files: `CLAUDE.md`, the profile and notes, the checklist, the readme, `scripts/findings/common.py`. Spec: which fields to scrub and how (consistent fakes so links survive; ids, amounts, dates, accounts, flags kept), a `--full` and a default `--sample` mode with the cases the sample must cover, recomputed summary for the sample with a `fixture` block, a self-check that refuses to write if any original personal value survives, and counts-only output.
- **What came back:** `scripts/make_fixtures.py`, 1,594 lines. Smoke-tested by the agent on synthetic data in its scratchpad, outside the repo; `fixtures/` still empty. Its report lists every replacement format (for example `Customer 001`, e-mails at `example.com`/`example.org`, German IBANs with bank code `00000000`, VAT IDs that keep their shape), how the sample is chosen, what the self-check refuses, and five fields whose personal-data status it was unsure of (classification rule texts, titles of the 4 partner-level decisions, `why_suggested`, free words in bank references, user names).
- **What was wrong, and how it was caught:** nothing found yet. The orchestrator checked the transcript (no tool call named the data folders; the only repo file written was the script; its harness files are in the scratchpad) and read the self-check: e-mail, IBAN and VAT ID originals are never exempted; other originals are matched as case-insensitive substrings across every written string; a fake equal to an original is refused. Open risk noted by the orchestrator: a partial or reworded name inside free text (a decision title, a bank reference) is only caught if the scrubber knows that form. Sent to the test agent (next entry) as the main thing to attack.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-fixtures-script.md](transcripts/round2-fixtures-script.md)

## 2026-11-28, User flow on the design canvas (sub-agent)

- **Task and agent:** design the user flow (finance lead first login to sign-off, tax advisor and managing director journeys, failure and edge states) and write it as artboard files for the Claude design canvas. General-purpose agent, Opus 5.5, high effort, background, 01:05 to 01:25. The orchestrator created the canvas and published the files.
- **Context given:** hard rules (no data access; write only the canvas files in the orchestrator's scratchpad, no publishing, no rendering; open decisions drawn as OPEN points with labelled branches, never decided; figures only as printed in the checklist; Otee's voice rules; only the `unslop` web cards for interaction and copy). Files: `CLAUDE.md`, the case brief, the filled checklist, the customer document draft, `docs/decisions.md`, `personas/` (worries only), and the canvas's own format and diagram rules. Look: shadcn/ui stone palette, amber dashed cards for OPEN points, red-bordered cards for failure states.
- **What came back:** three boards: finance lead journey (2024 x 2420), roles (2400 x 1416), system and data states (1744 x 1976). Eight-step main path, ten OPEN points with branches, nine edge states. The agent listed what the flow cannot honour (bank statement balance, filed VAT returns, opening balances, original documents, named people behind past decisions) and four pieces of wording it invented for Otee to check.
- **What was wrong, and how it was caught:**
  - Orchestrator static checks (no rendering, per the canvas rules) found no problems: no tool call named the data folders, the index parses, every board keeps the required script line, no unclosed tags, unique arrow marker ids, no dashes.
  - The first publish to the canvas was blocked by Claude Code's auto-mode safety check as possible sensitive-information leakage: the boards quoted aggregate figures from the customer data (question count, matched transaction counts, load ids and row counts, unreviewed counts). The brief that asked for figures was the orchestrator's; it had not considered that the canvas is an outside service. The orchestrator did not retry or work around the block and asked Otee. Otee chose to strip the figures. The orchestrator replaced nine text passages with neutral wording on two boards, checked the remaining matches were only arrow geometry, and published.
- **What Otee changed or overrode:** figures removed from the canvas (decision recorded). Otee approved the flow as drawn, without a persona critique first.
- **Transcript:** [round2-user-flow.md](transcripts/round2-user-flow.md)

## 2026-11-28, Fixtures script tests and adversarial review (sub-agent)

- **Task and agent:** write tests for `scripts/make_fixtures.py` and try hard to get a planted personal value through it. A separate agent from the one that wrote the script. General-purpose agent, Opus 5.5, extra-high effort, background, 01:14 to 01:37.
- **Context given:** hard rules (no data access, no command naming the data folders; synthetic data only; never modify the script; failing tests stay failing; no files left in the repo). What to attack: names in other forms (without legal form, other case, umlaut spellings, extra spaces or punctuation, first or last word only, possessives), contact surnames in references and titles, e-mail local parts, split IBANs, VAT IDs and cities in free text; plus refusals, links, sample coverage, summary recompute, determinism and edge cases.
- **What came back:** `scripts/test_make_fixtures.py` (74 tests) and `scripts/fixtures_synthetic.py`. 21 tests fail in both modes: 19 real leaks where a planted value is written and the script exits 0, and 2 consistency bugs (two duplicate partners both shown as the same fake in a title; a short malformed VAT ID shown differently in a title than on the partner record). Root causes: the scrubber replaces only exact whole-word forms, the self-check looks only for exact values, and an exemption skipped exactly the texts the scrubber had failed to change. Everything else passed: refusals, links, unchanged fields and order, sample coverage, summary recompute, determinism. The agent recorded two mistakes of its own (a test that passed for the wrong reason, a coverage check stricter than asked) and fixed both.
- **What was wrong, and how it was caught:**
  - The leaks are the script agent's; this agent caught them, as intended. Most need adversarial input; the agent judged the two consistency bugs the likeliest to show up with the real data.
  - Orchestrator checks: no tool call named the data folders; only the two test files were written; re-ran the suite (`FAILED (failures=42)`, which is 21 tests counted once per mode). A `.tmp-test-make-fixtures-*` folder seen in the repo root turned out to be a test run in progress (name and time changed between checks), not a leftover; the pattern was added to `.gitignore` as a backstop.
  - The orchestrator sent the fixes back to the script agent as one structural change rather than 19 patches: token-level checks with umlaut and punctuation normalisation, no exemptions for unchanged text, token-level scrubbing of free text, digit-run checks for split IBANs and VAT IDs (next entry).
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-fixtures-tests.md](transcripts/round2-fixtures-tests.md)

## 2026-11-28, Fixtures script: fix round (sub-agent, resumed)

- **Task and agent:** make the 21 failing fixtures tests pass without changing any test. The fixtures-script agent, resumed with its context (Opus 5.5, high effort), about 01:37 to 01:46.
- **Context given:** the root cause as the orchestrator read it (exact-match scrubbing, exact-match checking, exemptions for unchanged text) and one structural change in five parts: a word-level check with umlaut, case and punctuation normalisation; no exemptions, kept texts scrubbed instead; word-level scrubbing of free text, bank reference words counted as personal; fixes for the duplicate-partner and short VAT ID bugs; record ids masked before the IBAN-shape check. Tightened rule: no command may name the data folders.
- **What came back:** all tests pass (106 in `scripts/`, 115 in `scripts/findings/`); only `scripts/make_fixtures.py` changed. One deviation from the brief, explained: a "template word" must appear in 3 or more distinct texts linked to 3 or more partners, because counting partners alone let a contact surname in a shared rule text leak. The agent listed what could still make the real run refuse (an IBAN or VAT ID inside a decision or kept text, refused rather than scrubbed) and what could distort fixtures without refusing (a personal word that is also a rare template word becomes `redacted`).
- **What was wrong, and how it was caught:** nothing found. Orchestrator checks: both suites re-run, all pass; the test files were last modified at 01:28 and 01:35, before this round, so they were not changed; no temp folders left; no tool call in the agent's whole run named the data folders.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round2-fixtures-script.md](transcripts/round2-fixtures-script.md) (the export covers both rounds)

## 2026-11-28, Design brief (sub-agent)

- **Task and agent:** write `docs/design-brief.md` for Otee to approve before any screen is designed: screens mapped to the approved flow, navigation, design-system decisions on shadcn stone, two-layer depth, config-driven parts, accessibility, a canvas plan with placeholders instead of customer figures, the guide pack for screen builders, and open questions. General-purpose agent, Opus 5.5, high effort, background, 01:33 to 01:40.
- **Context given:** hard rules (no data access; open decisions marked `[OPEN: ...]` per screen, never decided; figures only from the checklist, and none on the canvas; Otee's voice; write one file). Guide pack: the `unslop` web cards for layout, typography, color, interaction, copy and code, no `references/` files, no `nativefit`. Files: `CLAUDE.md`, the case brief and readme, the checklist, the customer document, `docs/decisions.md`, the approved flow boards, `personas/` (worries only).
- **What came back:** about 6,300 words, longer than the 3 to 5 pages asked. Ten screens (S0 to S9) mapped to the flow; sidebar navigation (wizard rejected); IBM Plex Sans and Mono; a 4 px spacing base; three stone overrides that each fix a measured contrast failure; semantic status colors always paired with an icon and a word; green only for checked things; one provenance panel with plain words on top and accounting detail below; a 25-artboard canvas plan; 11 open questions (O1 to O11), one new from the findings (which invoice version counts when the booked one is not the latest); ten assumptions for Otee.
- **What was wrong, and how it was caught:** the brief ran long and its canvas plan drew both variants of every open decision. Caught by the orchestrator reading the canvas plan: deciding the big questions first would roughly halve the artboards. The orchestrator put O1 to O9 to Otee in three rounds of choices; Otee decided O1 to O6, O8 and O9, asked for all access options (O7) to be designed before choosing, and chose to review the brief himself before screens start. The decisions were added at the top of the brief. Other orchestrator checks: no tool call named the data folders; one file written; the one banned-word hit is the rule line that bans it.
- **What Otee changed or overrode:** decided O1 to O6, O8, O9 (see `docs/decisions.md`); O9 against the orchestrator's recommendation (the advisor can send a note per figure); O6 storage as a JSON file, an option Otee named himself. The brief's assumptions await his review.
- **Transcript:** [round2-design-brief.md](transcripts/round2-design-brief.md)

## 2026-11-28, Low-fi wireframes on the design canvas (sub-agent)

- **Task and agent:** draw low-fi wireframes of every screen in the approved design brief, each showing its states, its connected flow and the reasoning behind it (Otee's request), as canvas artboard files. General-purpose agent, **Sonnet 5.5**, high effort, background, 11:03 to 11:13. Sonnet instead of Opus because about 18 % of the weekly usage was left until after the deadline; the plan was to step up to Opus if the result failed review.
- **Context given:** hard rules (no data access; no customer figures on the canvas, placeholders only; write only under `project/wireframes/` in the orchestrator's scratchpad plus a `boards.json` manifest; no publishing, no rendering). Files: the approved brief (its decisions box first), `docs/decisions.md`, the approved flow boards, the canvas format rules. The decided items listed so they are drawn, not re-opened; the three still-open items to draw as OPEN (all three access options side by side). A fixed board layout: screen at 1440 on the left; a side column with purpose, flow links ("comes from" and "goes to" as real links between boards), states, config keys, and "why this shape" with one rejected alternative.
- **What came back:** 10 boards (an index map plus S0 to S9, the queue and answer screens together), 1960 wide, 900 to 2150 tall, all clickable in Play. 6 to 12 states per screen in a strip under each screen. OPEN labels for access (three variants), what an advisor note on a signed version does, and which invoice version counts; one OPEN the agent added itself (whether the failed-load line also shows to the managing director). Additions it flagged as its own reading: a "conflict: answered elsewhere" state, an "Add note" button on the provenance panel, a `[BAND, from config]` placeholder for approximate-match certainty.
- **What was wrong, and how it was caught:** nothing blocking. Orchestrator checks (static, no rendering): no tool call named the data folders; every file has the support line for its subfolder; no unclosed or mismatched tags; all 60 links resolve to an existing board; no dashes; the only numbers in visible text are layout widths and placeholder serials. The live canvas index was read before merging (unchanged since the flow publish), two pages added ("User flow", "Wireframes"), wireframes laid out in rows of four. Board heights are the agent's estimates and were not checked visually, per the canvas rules; Otee may see empty space or clipping at the bottom of a board.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round3-wireframes.md](transcripts/round3-wireframes.md)

## 2026-11-28, Persona review of the wireframes (four sub-agents)

- **Task and agents:** Otee asked the persona agents to review the wireframes and check whether their questions are covered. The four persona agent types (finance lead, tax advisor, managing director, product manager) as critics, each alone, in parallel, **Sonnet 5.5**, high effort (budget), 13:40 to 13:43.
- **Context given:** each its own round 1 file (questions, sign-off or acceptance needs, worries), every wireframe board, `docs/data-findings-checklist.md` so it can tell "not in the design" from "not in the data", and for the product manager `docs/decisions.md`. Each wrote one review file: a coverage table (Covered / Partly / Not covered / Not in the data, with board and element), the top things it cannot answer from the screens, what it did not want to see, and a verdict. No reading of each other's reviews.
- **What came back:** four reviews in `personas/review-wireframes-*.md`, all four verdicts "not yet". Combined and checked in `docs/wireframe-review.md`.
- **What was wrong, and how it was caught:**
  - In the wireframes (the Sonnet wireframe agent's work): a question type "Which VAT code" that does not exist in the data, drawn on five boards; a "Retry load" action the app cannot perform; "Ready." over open questions; "Not signed" for an advisor who never signs; the confidence value in the finance lead's plain sentence. The tax advisor agent suspected the first and asked the orchestrator to check; the orchestrator confirmed all five by searching the board text. These were not caught in the orchestrator's earlier static review, which checked format, links and figures but not content against the data's question types.
  - In the reviews: the product manager said "Retry load" implies a write; the orchestrator's first search found only a "Retry" column and a "Show the retry" link, a second search found the button in a state frame, so the claim stands. No review claim was found false.
  - Orchestrator checks: no tool call in any of the four runs named the data folders.
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcripts:** [finance lead](transcripts/round3-review-finance-lead.md), [tax advisor](transcripts/round3-review-tax-advisor.md), [managing director](transcripts/round3-review-managing-director.md), [product manager](transcripts/round3-review-product-manager.md)

## 2026-11-28, Wireframes: revision round after the persona review (sub-agent, resumed)

- **Task and agent:** revise the wireframes: fix the five confirmed mistakes (A1 to A5 in `docs/wireframe-review.md`), add the gaps Otee chose (B1 to B8), reduce S0 to the role switch, remove the failed-load line from S9. The wireframe agent, resumed with its context (Sonnet 5.5, high effort), about 13:55 to 14:00.
- **Context given:** the fix and add list item by item, including the eight real question types from the data so the invented one could not come back, and an instruction to search every board for the removed phrases before reporting. Same hard rules.
- **What came back:** all ten boards and the manifest edited; eight boards grew (S8 to 2900 px tall). Every item reported done.
- **What was wrong, and how it was caught:**
  - A rounding question still showed "Suggested: [ACCOUNT NAME]"; rounding questions suggest an option (use net plus VAT), not an account. Caught by the orchestrator's content check against the data's question types, added after the first review missed the invented type. Fixed by the orchestrator in `S2-Queue.dc.html`.
  - The agent ran a shell search for the text `agent-f-data` inside its own wireframe files, to confirm the boards do not mention it. It did not touch the data folder, but the brief forbids any command naming it. Caught by the orchestrator's transcript scan. Recorded as a minor breach.
  - The orchestrator's phrase search flagged four leftovers; each was checked in context and found harmless ("Show the retry" next to a "Load" column; "when you are ready."; a failed state "The books were not signed."; an annotation about the finance lead's sign-off).
  - Other checks: all eight real question types present on S2; only rounding tagged "Can change VAT"; every link resolves; no unclosed tags; no dashes; no data figures. The live canvas index was re-read (unchanged), sizes updated, rows re-laid out so boards do not overlap, republished (canvas version 5).
- **What Otee changed or overrode:** _(Otee to fill in)_
- **Transcript:** [round3-wireframes.md](transcripts/round3-wireframes.md) (the export covers both rounds)

## 2026-11-28, Build foundation: skeleton, config, local server, domain logic (sub-agent)

- **Task and agent:** build everything the screens stand on, without the screens. General-purpose agent, Opus 5.5, high effort, background, 15:42 to 16:03, then a fix round about 16:20 to 16:24.
- **Context given:** hard rules (fixtures only, no command naming the data folders; no git; npm packages fine, no runtime network; config not code, with a test for the forbidden words in `src/`; security basics for the local server). Files: `CLAUDE.md`, the decisions, the design brief's system sections, the checklist, the profile, the fixtures readme, the approved wireframes' config keys and states. The full spec: stack, one start command, the config schema and word files, the local server and its versioned answers file, the domain logic module by module, an app shell, tests.
- **What came back:** Vite, React, strict TypeScript, Tailwind, shadcn stone (20 components), IBM Plex and lucide from npm, ajv, Vitest. A validated customer config with all words in config files; a local API mounted in Vite (data endpoints, versioned answers with undo, bulk accept re-checked on the server, notes, hand-over, sign-off with a freeze); domain logic (money as integer cents per currency, arrival summary, queue grouped by partner, VAT and bulk rules, effects, provenance, hand-over checks, masking, CSV journal); the shell with sidebar, role switch and placeholders; a README for screen builders. 128 tests, typecheck clean, `npm audit` 0 vulnerabilities, a live check in the browser pane with no external requests.
- **What was wrong, and how it was caught:**
  - The agent ran two read-only `git` commands against its brief; it reported this itself. The orchestrator confirmed it in the transcript; the fix-round brief forbade git outright and the fix round ran none.
  - The shadcn CLI installed a stray npm package `cn`, rewrote imports to it, pulled in `next-themes` and appended a dark theme. The agent caught and removed all three.
  - The agent's own forbidden-words test caught the customer name in its test files and the screens README; fixed.
  - Values nobody had decided were filled in by the agent (bulk-accept limit, managing director list amount, confidence band cut-offs and words, VAT accounts, brand color). It listed them; the orchestrator put them to Otee, who kept them as config defaults.
  - Gaps against decisions, found by the orchestrator in the report: masking only in the screens (the server sent unmasked data to every role), sign-off possible without hand-over, and nothing stopping two screen agents from overwriting one words file. Sent back as a fix round after Otee's decisions: server-side masking per demo user with a logged reveal, sign-off only after hand-over, one words file per screen group. Result: 143 tests, typecheck clean.
  - Orchestrator checks: tests and typecheck re-run (128, then 143, all pass); no forbidden words in `src/`; the two data-folder mentions in the transcript were README text, not access.
- **What Otee changed or overrode:** decided the five open values (keep as config defaults), server-side masking, notes on a signed version stay listed, hand-over before sign-off.
- **Transcript:** [round4-foundation.md](transcripts/round4-foundation.md)
