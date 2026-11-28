# Decisions

Only decisions Otee has stated. Format: date, decision, options considered, why, what was rejected. Anything the orchestrator thinks needs deciding goes under "Open" as a question, not an answer.

Project rules (data access, numbers, git, no external calls, config not code, scope, tests) are set in `CLAUDE.md` and not repeated here.

## Decided

### 2026-11-27: Bring the repo in line with CLAUDE.md
- **Decision:** realign now.
- **Options considered:** realign now; not now.
- **Why:** not stated.
- **Rejected:** not now.

### 2026-11-27: Keep the repo `otobongo/ledgerlift`
- **Decision:** keep the private repo and its name (chosen by the orchestrator before `CLAUDE.md`). Otee commits and pushes from here on.
- **Options considered:** keep; rename; replace with a fresh repo.
- **Why:** not stated.
- **Rejected:** rename; replace.

### 2026-11-27: Keep the orchestrator's two commits
- **Decision:** keep `7171dd0` (`main`) and `9c02c64` (`feat/role-agents`) as they are. The agent log records that the orchestrator made them.
- **Options considered:** keep; redo them under Otee's hand.
- **Why:** not stated.
- **Rejected:** redo.

### 2026-11-27: Agent evidence goes in the repo
- **Decision:** commit the agent definitions (`.claude/agents/`), the scrubbed transcripts (`docs/transcripts/`) and `scripts/export_transcript.py`. Raw transcripts stay local and gitignored.
- **Options considered:** all of it; transcripts only; none yet.
- **Why:** not stated.
- **Rejected:** transcripts only; none yet.

### 2026-11-27: Data findings checklist
- **Decision:** Otee has `docs/data-findings-checklist.md` and adds it. The orchestrator does not draft one.
- **Options considered:** Otee adds it; orchestrator drafts it for review.
- **Why:** not stated.
- **Rejected:** orchestrator draft.

### 2026-11-27: Data readme lives in `brief/`
- **Decision:** move the data readme (`README.md`, `README.html`) from `engine-output/` to `brief/`. (The orchestrator's wording at the time also said Otee would place the raw data in a gitignored `engine-output/` inside the project. That was the orchestrator's assumption, not Otee's decision, and it is superseded by the next entry.)
- **Options considered:** move the readme to `brief/`; leave it in `engine-output/` (tracked inside an ignored folder).
- **Why:** not stated.
- **Rejected:** leave it in place.

### 2026-11-27: Agent log is written by Otee
- **Decision:** `docs/agent-log.md` starts from Otee's heading and first entry, with a placeholder for Otee to fill in what the round 1 agents got wrong. The orchestrator's earlier, fuller notes are kept in `docs/agent-log-orchestrator-notes.md` as source material.
- **Options considered:** Otee's version with the orchestrator's notes kept aside; keep the orchestrator's log and add a placeholder; Otee's version only.
- **Why:** not stated.
- **Rejected:** keep the orchestrator's log as the main log; discard the orchestrator's notes.

### 2026-11-27: Raw data lives outside the project, read only through DATA_DIR
- **Decision:** the raw data lives at `../agent-f-data/engine-output/`, outside the repository. Otee creates that folder and copies the files. No agent creates, reads, lists or searches `engine-output/` inside the project or `../agent-f-data/`. Any script that needs the data reads the path from `DATA_DIR`; nothing hard-codes `./engine-output`.
- **Options considered:** data inside the project in a gitignored `engine-output/` (proposed by the orchestrator); data outside the project.
- **Why:** gitignore stops commits, not agents reading the data. Keeping it outside the project keeps it out of agents' reach and matches the data rule in `CLAUDE.md`.
- **Rejected:** a gitignored `engine-output/` inside the project.

### 2026-11-28: Stack and test framework
- **Decision:** React with TypeScript on Vite; the dev server reads the data folder from `DATA_DIR`. Tests with Vitest and Testing Library.
- **Options considered:** React + Vite + TypeScript; SvelteKit + TypeScript; plain HTML/JS.
- **Why:** not stated. (The option offered it as the most common choice and the easiest for reviewers to read.)
- **Rejected:** SvelteKit; plain HTML/JS.

### 2026-11-28: UI language
- **Decision:** English interface, with every user-facing word in the customer config, so another language is a config change.
- **Options considered:** English with words in config; German; English strings in code.
- **Why:** not stated.
- **Rejected:** German; English strings in code.

### 2026-11-28: Config format
- **Decision:** one folder per customer, `customers/<id>/config.json`, validated against a JSON schema at start-up. A new customer is a new folder.
- **Options considered:** JSON with a schema; YAML; a TypeScript file.
- **Why:** not stated.
- **Rejected:** YAML; TypeScript file.

### 2026-11-28: Flow and designs on the canvas before anything is built
- **Decision:** a user flow diagram comes first, before anything is built, and the screen designs go on a canvas for approval before building. Both live on the Claude design canvas (a private Design artifact in claude.ai).
- **Options considered:** canvas: Claude design canvas; Figma file. Flow: repo Mermaid plus rendered page; FigJam; rendered page only; Otee chose the canvas.
- **Why:** not stated.
- **Rejected:** Figma file; FigJam; flow as repo Mermaid.

### 2026-11-28: Design system
- **Decision:** shadcn/ui with the stone theme.
- **Options considered:** a new small config-driven token set; GInspired; Material 3 defaults; Otee named shadcn stone instead.
- **Why:** not stated.
- **Rejected:** the three options offered.

### 2026-11-28: No customer data figures on the canvas
- **Decision:** the design canvas holds no figures from the customer data; the flow uses neutral wording instead (for example "all open questions" rather than a count).
- **Options considered:** strip figures, then publish; publish with the aggregate figures; keep the flow local as an HTML page in the repo.
- **Why:** not stated. (The question was raised after Claude Code's safety check blocked publishing the figures to claude.ai.)
- **Rejected:** publishing with figures; keeping it local.

### 2026-11-28: User flow approved
- **Decision:** the user flow on the design canvas (finance lead journey, roles, data states; version 3 of the canvas) is approved as drawn, with its OPEN points still open.
- **Options considered:** approve; ask the persona agents to critique it first.
- **Why:** not stated.
- **Rejected:** persona critique before approval.

### 2026-11-28: Order of the open questions (O2)
- **Decision:** grouped by partner, groups ordered by the money at stake.
- **Options considered:** by partner then money; most money first; by type with rounding last.
- **Why:** not stated. (The option cited the findings: about a third of the items carry 80 % of the money, and a few partners hold most of the questions.)
- **Rejected:** most money first; by type.

### 2026-11-28: Bulk accept (O3)
- **Decision:** yes, with limits: suggestions can be accepted in bulk, blocked for anything that changes VAT or is above an amount set in the customer config; each bulk action is recorded.
- **Options considered:** yes with limits; no, one at a time.
- **Why:** not stated.
- **Rejected:** one at a time only.

### 2026-11-28: What sign-off means (O4)
- **Decision:** the finance lead signs off alone; the tax advisor gets the signed, read-only version.
- **Options considered:** finance lead alone; finance lead then advisor accepts or returns.
- **Why:** not stated.
- **Rejected:** finance lead then advisor.

### 2026-11-28: Where answers are saved (O6, part)
- **Decision:** answers are saved to a JSON file. Nothing is kept in the browser.
- **Options considered:** in the browser, editable until sign-off; on a server, versioned; Otee chose a JSON file instead.
- **Why:** not stated.
- **Rejected:** browser storage.
- **Settled the same day:** see "Answers file location and versions" below.

### 2026-11-28: Failed-load story (O1)
- **Decision:** one plain line on top of the arrival screen (one load failed, nothing was booked, the retry succeeded); the load history with the error one click down.
- **Options considered:** one line on top with detail below; one layer down only.
- **Why:** not stated.
- **Rejected:** one layer down only.

### 2026-11-28: Who sees what (O5)
- **Decision:** finance lead and tax advisor see bank details, names and e-mail addresses, masked until opened; the managing director sees the overview with no personal data, plus questions above an amount set in the customer config.
- **Options considered:** finance lead and advisor, MD overview; finance lead only, MD overview.
- **Why:** not stated.
- **Rejected:** finance lead only.

### 2026-11-28: Review step for bookings never sent for review (O8)
- **Decision:** no extra step for the finance lead; the high-confidence model bookings and approximate payment matches are listed for the tax advisor in the hand-over, with how sure each one is.
- **Options considered:** listed for the advisor; a review step before hand-over.
- **Why:** not stated.
- **Rejected:** a review step before hand-over.

### 2026-11-28: Access for advisor and managing director (O7): explore first
- **Decision:** not decided yet. Otee asked to see all options designed first (own login, shared read-only link, role switch for the demo) and will then choose.

### 2026-11-28: Answers file location and versions (O6, rest)
- **Decision:** the answers JSON lives at a path set in the customer config, by default beside the data outside the repository; the app's local server writes it; it is never committed. Every save appends a version (who, role, time, old and new answer); the latest counts, and undo means going back to the previous version.
- **Options considered:** location: next to the data via config; inside the repo, gitignored. Changes: add a version; replace the answer.
- **Why:** not stated.
- **Rejected:** inside the repo; replace the answer.

### 2026-11-28: Tax advisor can send a question back (O9)
- **Decision:** yes, as a note per figure, which appears in the finance lead's list.
- **Options considered:** no, settled outside the product; yes, a note per figure.
- **Why:** not stated.
- **Rejected:** settled outside the product.
- **Follows from it, not yet decided:** with sign-off by the finance lead alone, what an advisor note on a signed version does (reopen, or a list of notes on the signed version).

### 2026-11-28: Design brief review
- **Decision:** Otee reviews `docs/design-brief.md` before any screen is designed; the brief's assumptions (fonts, light theme only, stone contrast fixes, slide-out provenance panel, sidebar navigation) stay unconfirmed until then.
- **Options considered:** accept all; change the font only; review first.

## Open

Copied from `CLAUDE.md`, "Open decisions (Otee's to make)", with the ones decided above removed:

- What sits on top of the failed-load story, and what is one layer down
- Ranking rule for the 168 open decisions; whether bulk accept exists, and where it is blocked
- What sign-off means: finance lead alone, or finance lead then advisor
- Who sees what: bank account masking, how much detail the MD sees
- What is config versus code (the format is decided)
- Where decisions are stored, and whether they can be undone
- How reviewers get the data (gitignored `engine-output/` with instructions, or included in a private repo or archive)

Raised while drafting the customer document (2026-11-28), not yet on the `CLAUDE.md` list:

- How the tax advisor and the managing director get access (their own login, a shared link, or a role switch in the demo)
- Whether the 123 model bookings at 0.80 or above and the 166 approximate payment matches, which the engine never sent for review, get their own review step
