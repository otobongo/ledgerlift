# Decisions

Only decisions Otobong has stated. Format: date, decision, options considered, why, what was rejected. Anything the orchestrator thinks needs deciding goes under "Open" as a question, not an answer.

Project rules (data access, numbers, git, no external calls, config not code, scope, tests) are set in `CLAUDE.md` and not repeated here.

## Decided

### 2026-11-27: Bring the repo in line with CLAUDE.md
- **Decision:** realign now.
- **Options considered:** realign now; not now.
- **Why:** not stated.
- **Rejected:** not now.

### 2026-11-27: Keep the repo `otobongo/ledgerlift`
- **Decision:** keep the private repo and its name (chosen by the orchestrator before `CLAUDE.md`). Otobong commits and pushes from here on.
- **Options considered:** keep; rename; replace with a fresh repo.
- **Why:** not stated.
- **Rejected:** rename; replace.

### 2026-11-27: Keep the orchestrator's two commits
- **Decision:** keep `7171dd0` (`main`) and `9c02c64` (`feat/role-agents`) as they are. (On 2026-11-30 Otobong had the branch commits reworded; `9c02c64` is now `fb54733`.) The agent log records that the orchestrator made them.
- **Options considered:** keep; redo them under Otobong's hand.
- **Why:** not stated.
- **Rejected:** redo.

### 2026-11-27: Agent evidence goes in the repo
- **Decision:** commit the agent definitions (`.claude/agents/`), the scrubbed transcripts (`docs/transcripts/`) and `scripts/export_transcript.py`. Raw transcripts stay local and gitignored.
- **Options considered:** all of it; transcripts only; none yet.
- **Why:** not stated.
- **Rejected:** transcripts only; none yet.

### 2026-11-27: Data findings checklist
- **Decision:** Otobong has `docs/data-findings-checklist.md` and adds it. The orchestrator does not draft one.
- **Options considered:** Otobong adds it; orchestrator drafts it for review.
- **Why:** not stated.
- **Rejected:** orchestrator draft.

### 2026-11-27: Data readme lives in `brief/`
- **Decision:** move the data readme (`README.md`, `README.html`) from `engine-output/` to `brief/`. (The orchestrator's wording at the time also said Otobong would place the raw data in a gitignored `engine-output/` inside the project. That was the orchestrator's assumption, not Otobong's decision, and it is superseded by the next entry.)
- **Options considered:** move the readme to `brief/`; leave it in `engine-output/` (tracked inside an ignored folder).
- **Why:** not stated.
- **Rejected:** leave it in place.

### 2026-11-27: Agent log is written by Otobong
- **Decision:** `docs/agent-log.md` starts from Otobong's heading and first entry, with a placeholder for Otobong to fill in what the round 1 agents got wrong. The orchestrator's earlier, fuller notes are kept in `docs/agent-log-orchestrator-notes.md` as source material.
- **Options considered:** Otobong's version with the orchestrator's notes kept aside; keep the orchestrator's log and add a placeholder; Otobong's version only.
- **Why:** not stated.
- **Rejected:** keep the orchestrator's log as the main log; discard the orchestrator's notes.

### 2026-11-27: Raw data lives outside the project, read only through DATA_DIR
- **Decision:** the raw data lives at `../agent-f-data/engine-output/`, outside the repository. Otobong creates that folder and copies the files. No agent creates, reads, lists or searches `engine-output/` inside the project or `../agent-f-data/`. Any script that needs the data reads the path from `DATA_DIR`; nothing hard-codes `./engine-output`.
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
- **Options considered:** canvas: Claude design canvas; Figma file. Flow: repo Mermaid plus rendered page; FigJam; rendered page only; Otobong chose the canvas.
- **Why:** not stated.
- **Rejected:** Figma file; FigJam; flow as repo Mermaid.

### 2026-11-28: Design system
- **Decision:** shadcn/ui with the stone theme.
- **Options considered:** a new small config-driven token set; GInspired; Material 3 defaults; Otobong named shadcn stone instead.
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
- **Options considered:** in the browser, editable until sign-off; on a server, versioned; Otobong chose a JSON file instead.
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
- **Decision:** not decided at first. Otobong asked to see all options designed first (own login, shared read-only link, role switch for the demo) and then chose (next entry).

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

### 2026-11-28: Design brief approved
- **Decision:** Otobong reviewed `docs/design-brief.md` and approved it as written, with no edits, including its assumptions: IBM Plex Sans and Mono, light theme only this round, the three stone contrast fixes, the provenance panel as a slide-out, sidebar navigation.
- **Options considered:** accept all; change the font only; review first (chosen first, then approved after review).
- **Why:** not stated.

### 2026-11-28: Wireframes first, build after screen approval
- **Decision:** low-fi wireframes on the canvas first. Each wireframe shows its states, its connected flow (where it comes from and goes to) and the reasoning behind it. After Otobong approves them he picks how to size the rest (lean plan, full plan or another) when asked. No build work (skeleton, data layer) starts before the screens are approved.
- **Options considered:** lean plan; full plan as briefed; canvas wireframes only. In parallel or after approval: skeleton and data layer now; after screen approval.
- **Why:** stated in part: about 18 % of the weekly usage was left until after the deadline.
- **Rejected:** starting the build in parallel.

### 2026-11-28: Access for advisor and managing director (O7)
- **Decision:** role switch for the demo: pick a named user from the customer config, clearly labelled as a demo; real login goes to `docs/left-out.md` with what production needs.
- **Options considered:** role switch; own login; shared read-only link (all three drawn on S0 first).
- **Why:** not stated. (The persona review noted a shared link records a role, not a name.)
- **Rejected:** own login; shared read-only link.

### 2026-11-28: Wireframe revisions after the persona review
- **Decision:** add all gaps B1 to B7 from `docs/wireframe-review.md`: money totals per type and currency and open balances per customer and supplier (B1); VAT amount, rate and month on postings, and a "not checked here" list (B2, B3); the sign-off dialog names the unreviewed bookings and approximate matches, and the managing director overview shows what needs them plus receivables, payables and bank match (B4, B5); "what this changes" for every question type, and a CSV journal export for the advisor (B6, B7).
- **Options considered:** each gap pair could be added or left out.
- **Why:** not stated.
- **Rejected:** none.

### 2026-11-28: Failed-load line on the managing director overview
- **Decision:** removed; the managing director overview shows only whether the move worked and what needs them.
- **Options considered:** remove; keep.
- **Why:** not stated. (The managing director persona did not want it.)
- **Rejected:** keep.

### 2026-11-28: Build cut order
- **Decision:** if time runs short, cut in this order: S0 to the chosen access option; S2 conflict and bulk-undo states; S1 running-load states (they never occur with this data); S7 version comparison; managing director overview as one card.
- **Options considered:** adopt the cut order; build every drawn state.
- **Why:** not stated.
- **Rejected:** build every state.

### 2026-11-28: The goal as the filter for remaining gaps
- **Decision:** the goal (the finance lead, from first login to trusting the result; a smaller finished product beats a larger one) decides what is added. Keep: a VAT row in the hand-over check (S5) and a "months covered" line on the arrival screen (S1). Leave out, each with its reason in `docs/left-out.md`: trial balance per account and month, a booking-rules document, posting IDs (not in the data), switching off the old system, reminders (no single overdue reference date in the data).
- **Options considered:** keep two, leave out the rest; keep more for the advisor (trial balance, booking rules).
- **Why:** not stated beyond the goal itself.
- **Rejected:** keep more for the advisor.

### 2026-11-28: Wireframes approved
- **Decision:** the revised wireframes (canvas version 5) are approved as the spec for the build; the two additions above are made directly in the build, no new canvas round.
- **Options considered:** approve; personas re-check first.
- **Why:** not stated.
- **Rejected:** a persona re-check first.

### 2026-11-28: Build directly, shadcn stone, lean
- **Decision:** no hi-fi canvas round; the build starts now from the approved wireframes and design brief. Design system stays shadcn/ui stone (Otobong's three saved design systems in claude.ai, GInspired, Dropoff and duely, were listed and not chosen). Lean sizing: Opus for the foundation (data layer, local server, config), Sonnet for the screens, cut order applied.
- **Options considered:** hi-fi screens on the canvas first, or build directly; shadcn stone, shadcn components with one of Otobong's design system tokens, or one of Otobong's systems in full.
- **Why:** about 11 % of the weekly usage left until after the deadline; a hi-fi round was estimated at about 3 points.
- **Rejected:** hi-fi canvas round; Otobong's own design systems for this build.

### 2026-11-28: Config defaults for undecided business values
- **Decision:** keep the values the foundation agent filled in as config defaults, editable per customer, and label them in the rationale as placeholder business rules the customer sets: bulk-accept limit EUR 1,000; managing director list from EUR 10,000; confidence words very sure at 0.95 or above, fairly sure at 0.80, unsure at 0.50, guessing below; VAT accounts 1406, 3801, 3806; brand color stone-900.
- **Options considered:** keep as defaults; Otobong sets the values.
- **Why:** not stated.

### 2026-11-28: Who-sees-what enforced on the server
- **Decision:** the local server masks or drops personal fields per role of the selected demo user before sending; the managing director never receives them. Still no real authentication (the role switch is a demo).
- **Options considered:** filter on the server; screens only, with a note in left-out.
- **Why:** not stated.
- **Rejected:** screens only.

### 2026-11-28: Advisor note on a signed version
- **Decision:** the note is listed on the signed version and in the finance lead's list; the books stay signed and frozen.
- **Options considered:** listed on the signed version; reopens the books.
- **Why:** not stated.
- **Rejected:** reopening the books.

### 2026-11-28: Hand over before sign-off
- **Decision:** sign-off is only possible after hand-over, as in the approved flow.
- **Options considered:** hand over first; either order.
- **Why:** not stated.
- **Rejected:** either order.

### 2026-11-28: Fix all five critique issues
- **Decision:** fix all five priority issues from the Impeccable critique: currency correctness in the queue (take the currency from the linked invoice, flag the engine's mismatch, totals per currency); a calmer queue (one filter line, bulk bar only on selection, first question opened, shorter rows); a clearer owner view (one sentence on whether the move worked, the same load wording as the arrival screen, titles instead of ids, role switch in view); sign-off signposted (sidebar step, "Available after hand-over"); stacked rows at phone width. Plus the skipped heading level the detector found.
- **Options considered:** all five; only the three P1 issues.
- **Why:** not stated.
- **Rejected:** P1 only.

### 2026-11-29: Move the app to GInspired
- **Decision:** the app moves from shadcn stone to Otobong's GInspired design system, after comparing the queue screen in both on the canvas. GInspired is vendored from Otobong's claude.ai design system (tokens and stylesheet, with its version id) because the `@otobongo/ginspired` package is not published; its tokens are mapped onto the existing shadcn components; project overrides live in `ginspired.custom.css` with the header log. Type: an openly licensed twin of Google Sans, self-hosted from npm, because GInspired's stylesheet loads Google Sans from Google's servers at runtime, which the project forbids.
- **Options considered:** keep shadcn stone; move to GInspired. Source: vendor from claude.ai; publish the package first. Font: self-host an open twin; keep IBM Plex.
- **Why:** not stated. (The comparison noted GInspired's decided type scale, targets, focus and chip states, and its weaker fit for dense tables.)
- **Rejected:** shadcn stone as the look; publishing the package first; IBM Plex.
- **Replaces:** the 2026-11-28 design system decision (shadcn stone) and the brief's IBM Plex assumption.

### 2026-11-29: Readability and layout pass
- **Decision:** run the readability and layout pass from the orchestrator's Impeccable evaluation ("unreadable and bare"): table header hierarchy and right-aligned tabular numbers; openable figures in primary color with the underline only on hover and focus; tonal page surface with white section cards and a status band; two columns on wide screens for arrival and hand-over; facts as label and value pairs; larger sidebar items and the demo switch as one compact menu. Refinement within GInspired; no KPI tiles, charts or colored side stripes.
- **Options considered:** run it now; not now.
- **Why:** Otobong: the screens were "unreadable and bare".

### 2026-11-29: ERP review: positions, pickers, payment status, scope
- **Decision:** (1) "Positions" means all three views, with amounts: open item positions per customer and supplier (invoices, credit notes and overpayments netted, per currency), account balances from the postings (balance sheet and profit and loss accounts), and the posting lines behind each invoice; shown per role within who-sees-what. (2) Answers that need a second choice get pickers: a searchable list of the partner's open invoices or credit notes, and a VAT ID field, saved with the answer. (3) The engine's payment status per invoice is shown, except "overdue", which shows as open with a note that overdue is not checked here. (4) Build items 1 to 9 of the plan in `docs/erp-design-review.md`.
- **Options considered:** positions: open items, balance sheet, line items (Otobong chose all three); pickers or reword; payment status shown without overdue, all as the engine says, or not shown; plan items 1 to 9, all 20, or read first.
- **Why:** not stated.
- **Rejected:** rewording the options; showing "overdue"; all 20 items.
- **Replaces:** the 2026-11-28 left-out entry for a trial balance per account (account balances are now shown; per month stays out).

### 2026-11-29: Layout: one shell modelled on a console layout
- **Decision:** build the target layout in `docs/layout-review.md`: full-width sticky 64 px top bar; company name at top left linking to the user's start page; one role switch at top right on every page and role; 256 px sidebar for the finance lead and advisor; the owner keeps a full-width page under the same top bar (no sidebar); content max 1200 px (GInspired token); title row with the primary action on the right, status sentence below the title; filter chips; 44 px table rows. Built by an Opus agent.
- **Options considered:** approve or read first; owner with a one-item sidebar or none; width 1200, 1280 or full; actions in the title row or where they are.
- **Why:** Otobong's reference layout; "a lot of padding and structural issues".
- **Rejected:** a sidebar for the owner; 1280 px and full width; actions inside cards.

### 2026-11-30: Hand-in
- **Decision:** reviewers use their own copy of the data through `DATA_DIR`; no data in the repository. The orchestrator commits, pushes and merges `feat/role-agents` into `main` for this hand-in (an exception to the git rule in `CLAUDE.md`). Commits carry no co-author line, and the line is removed from the earlier commits on the branch.
- **Options considered:** data as a private archive; Otobong commits himself; leave the earlier commits as they are.
- **Why:** not stated, beyond being out of time.
- **Rejected:** the alternatives above.

### 2026-11-30: Arrival summary, start page, names and receivables
- **Decision:** a Summary tab and a Details tab on the arrival screen; sidebar words "Ready" and "After hand-over"; the small start page in place of the sign-in screen; partner names hidden from the managing director; the steps from open invoices to the balance shown under Receivables; frontend review items 5 to 10 stay out; no phone layout for the signed books and the advisor's tables, because they are desk work.
- **Options considered:** summary on the page, as tabs, or not before hand-in; sidebar words kept; start page kept; names shown with the note corrected; receivables left as they were; items 5 to 10 removed from the list; "no time" as the phone reason.
- **Why:** the summary gives a brief view before a lot of data and communicates trust. Other reasons not stated.
- **Rejected:** the alternatives above.

### 2026-11-30: Managing director page
- **Decision:** one table in the Summary tab's style replaces the details list and the account totals by type; what customers owe is shown after credit notes and overpayments; the lines under "What needs you" carry the question number. The account balances for the finance lead and the tax advisor say that payments and opening balances are not included.
- **Options considered:** keep the details list and the account totals.
- **Why:** Otobong said the page "can be better". The account totals add up invoice postings only, so they do not show what the company owns, and revenue carried a minus sign.
- **Rejected:** account totals for the managing director (replaces the 2026-11-29 build).

## Open

- Which invoice version counts when the booked one is not the latest (O10; the source panel shows both without a verdict)
- What is config versus code: the split was built as `docs/design-brief.md` section 6 assumed; Otobong never ruled on it
