# Frontend review

Review only. Nothing was run, built or changed except this file. Findings come from reading the code; anything that needs a browser to confirm is marked "verify". Sizes: S is under an hour, M is a few hours, L is a day or more.

## (a) How the app is built

A Vite 8 + React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) single-page app. A small Connect-style API (`server/api.ts`) is mounted on the Vite dev server by a plugin (`server/plugin.ts`). It serves the six engine files role-redacted, the config, and an append-only answers file written atomically. The browser has one context provider (`src/app/data.tsx`) that fetches config, answers and the six files, then exposes hooks that run pure domain functions (`src/domain/`, about 3,000 lines with tests) under `useMemo`. Eight screens are routed with react-router; the screen code lives in `src/screens/` and, mostly, in two component folders (`s0-s4/`, `s5-s9/`) that two agents built in parallel. UI is shadcn primitives (Radix, cmdk) with the GInspired skin. Every user-facing word comes from per-customer config.

## (b) Findings

### 1. Architecture

**High: no production path exists.** `server/plugin.ts:10` only implements `configureServer`. There is no `configurePreviewServer`, so `npm run build` then `vite preview` serves a page whose `/api` calls all 404. `npm start` is the dev server. See area 7.

**Medium: two parallel UI kits.** `components/screens/s5-s9/ui.tsx` and `s0-s4/shared.tsx` define the same ideas twice:
- `Tone` and the `TONES` map: `s5-s9/ui.tsx:11-18` and `s0-s4/shared.tsx:57-65`.
- `Fig` (differs only by the words key, `s59.openSource` versus `s4.openSource`): `ui.tsx:40` and `shared.tsx:19`.
- A status chip: `StatusBadge` (`ui.tsx:26`) versus `StateWord` (`shared.tsx:84`) versus `Notice`.
- Section headings and cards: `Section` and `SectionHeading` (`ui.tsx:92`, `shared.tsx:121`), plus `Label2`.
- The words files are split the same way (`words.s0-s4.en.json`, `words.s5-s9.en.json`).

Why it matters: a design-system change must be made twice, and the two copies are already drifting. The coupling also runs both ways: `s0-s4/arrived-sections.tsx:11` imports from `s5-s9/ui`, and `screens/Arrived|Advisor|Overview|SignIn` import from `s0-s4`. The folder names describe who built it, not what it is.
Fix: one `components/app/kit/` (tone, Fig, status, section, facts, notice), delete the duplicates, and regroup words by screen name, not by build batch. M.

**Medium: `PublicConfig` is cast to `CustomerConfig` in 11 places.** `data.tsx:192`, `queue-list.tsx:42,61`, `answer-pane.tsx:30`, `answer-picker.tsx:30`, `positions.tsx:81`, `trace-parts.tsx:56`, `masked-field.tsx:17`, `Overview.tsx:40`, `SignIn.tsx:17`, `trace-sheet.tsx:24`. The browser never has `data` or `answers`, and the domain does not need them, but the types say it does. The casts hide any future domain function that reads a server-only field. Fix: define `DomainConfig = PublicConfig` (or `Omit<CustomerConfig, "data"|"answers">`) and type the domain signatures with it. Then delete every cast. S to M.

**Medium: one fat context.** `data.tsx:110-121` builds `value` on every render and it is not memoised, and `reload` is a new function each time. Any provider state change re-renders every consumer, including each `NoteCell`. Fix: split into config, data and answers contexts, or `useMemo` the value and `useCallback` `reload`. S.

**Low: routing details.**
- `Shell.tsx:75` keeps a second hard-coded path-to-word map next to `SCREEN_PATH` in `routes.ts`. Derive it from one table.
- `queue-workspace.tsx:85-111` keeps both the list and the answer pane mounted at every width and hides one with CSS `hidden xl:block`, while `useWide` (lines 51-62) duplicates the 1280 breakpoint in JS. Below 1280 a hidden 168-row list stays mounted behind the open question.
- `Advisor.tsx:107` and `data.tsx:15-34` mix loading, error and data states into optional fields, then each screen re-guards with `if (!h || !answers || !data ...)` (for example `Advisor.tsx:98`). A discriminated union at `useApp` would remove the repeated null checks.
- `trace-sheet.tsx:28-34` derives `trail` in an effect plus state. It works, but it is one extra render per open; it could be derived from history state.

### 2. Performance at real data size

Real size: 1,770 invoices, 5,123 posting lines, 168 questions, 161 partners. The fixtures hide everything below because they have 30 questions.

**High (only when "Show all" is pressed): the Advisor VAT table renders up to 1,770 rows at once.** `Advisor.tsx:196` slices by `vat.limit`, which becomes `Infinity` after "Show all" (`ui.tsx:187-190`). Each row has 5 `Fig` buttons plus a `NoteCell`, so about 12,000 components, none memoised. Every `NoteCell` (`note-cell.tsx:11-16`) reads `useAnswers`, `useActions` and `useCurrentUser`, so any answers change re-renders all of them. Fix: virtualise (`@tanstack/react-virtual`, about 3 KB, no network) or page by 100; wrap row and `NoteCell` in `memo`; pass `notesByFigure` down once instead of every cell filtering `answers.notes` (`note-cell.tsx:18`). M.

**High (verify): every `Figure` subscribes to the URL.** `figure.tsx:8` calls `useSearchParams()` in each of thousands of instances. Opening the trace sheet changes the query, which re-renders every figure on the page. In the long table that is a visible hitch on every click. Fix: one handler from a context (or a delegated click on `[data-figure]` at the page level), and `<Link>` or a stable `onOpen(trace)` so figures do not subscribe. S to M.

**Medium: recomputed on every render, not memoised.** `Advisor.tsx:102,105,107` run `changesSinceHandover`, `byAmountDesc(queue.items.filter(...))` and `vatRows(data)` (all invoices) each render, so toggling "can change VAT" re-derives the whole VAT table. Move to `useMemo` keyed on `data` and `answers`. S.

**Medium: each hook caller recomputes the domain.** `useQueue`, `useArrival`, `useHandover` and `useStages` (`data.tsx:195-217`) do `useMemo` per call site. On the question screen `queueItems` runs separately in `QueueList`, `AnswerPane`, `QueueWorkspace` (three `useFilteredGroups` calls: `queue-list.tsx:43,75`, `answer-pane.tsx:38`, `queue-workspace.tsx:74`) and the sidebar's `useStages`. Every Overview, Handover and Advisor screen also calls three or four of them. At 168 questions the cost is small, but it triples with every consumer and it will show in the "Save and next" path. Fix: compute `queue`, `arrival` and `handover` once in the provider (lazily, keyed on data, config, answers) and let hooks read the result. Also pass `queue`/`groups` down from `QueueWorkspace` instead of calling `useFilteredGroups` three times. S to M.

**Medium: queue list re-renders all rows on each checkbox click.** `Row` (`queue-list.tsx:346`) is not memoised and receives fresh inline closures (`onCheck`, line 329) and a new `limit` string. 168 rows is fine today, but the per-partner and per-type tallies at lines 112-120 (`queue.items.filter` inside `partnerIds.map`, 161 x 168) also rerun on every pick or keystroke. Fix: `memo(Row)` with stable callbacks (one `toggle(id)`), and `useMemo` the filter option lists. S.

**Medium: invoice picker renders every open invoice in a cmdk list.** `pickers.ts:50-62` returns all open receivable invoices or credit notes, and `answer-picker.tsx:97-98` renders them all. cmdk scores every item per keystroke. At around 1,770 invoices this lags. Fix: cap what renders (same partner first, then the 50 nearest, "type to search for more"), or virtualise the list. S to M.

**Medium: no code splitting.** `App.tsx:4-12` imports all nine screens eagerly, including `trace-body.tsx` (614 lines), `positions.tsx` and `Advisor.tsx`, which most roles never open. Fix: `React.lazy` per screen plus one `Suspense` fallback using the existing `PageSkeleton`. S. (The `radix-ui` umbrella package and `lucide-react` named imports tree-shake in production, so the real cost is the screens, not the libraries.)

**Low: unused weight.** `sonner` and `components/ui/sonner.tsx` ship in the bundle (`Shell.tsx:10,121`) but `toast(` is never called. `ajv` is only used by `server/` and could be a devDependency. `cmdk` and the popover are needed. Fonts are fine: `@fontsource-variable` `wght.css` uses unicode-range, so the browser fetches only the Latin files (about 51 KB Flex plus 35 KB Code). Optional: preload the Latin `woff2` in `index.html` to avoid a flash of fallback text.

**Low: payload.** `/api/data/*` is sent as plain JSON per request (six requests per user switch), and `readData` in `api.ts:183-197` does `JSON.parse` on the event loop. There is no compression in the dev server. Measure the real `invoices.json` size; in production add gzip or brotli.

### 3. Correctness and robustness

**High: out-of-order saves can show stale answers.** `data.tsx:234-237` does `setAnswersFile(r.answers)` as each response arrives. The server serialises writes, but two quick saves can come back in the other order (bulk plus a single answer, or two tabs), and the older file then overwrites the newer one in the UI until the next reload. `AnswersFile` has no revision, but `versions.length + events.length + notes.length` only grows. Fix: ignore any response whose count is lower than the current one, or add a `rev` to the file. S.

**High: Undo on the question page fails silently.** `answer-pane.tsx:111-120` has `try/finally` and no `catch`, and the call site is `void undo()` (line 341). A rejected request becomes an unhandled promise rejection with no message to the user, on the most sensitive action in the app. Compare `queue-workspace.tsx:41-46`, which does handle it. Fix: catch, show a `Notice`, and reuse the "save failed" pattern. S.

**Medium: every save error looks the same.** `answer-pane.tsx:104-106` and `queue-list.tsx:137-138` swallow the server's code. After sign-off the server returns 409 `frozen`/`already_signed`, but the screen shows "Save failed, retry", and retry can never succeed. The server returns clear codes (`api.ts:85-101`); `ApiError.code` exists (`api.ts:265`). Fix: map code to a words key (`frozen`, `forbidden`, `unknown_option` and a network fallback) and drop Retry for permanent errors. S.

**Medium: no error boundary.** Nothing catches a render exception (`grep ErrorBoundary` finds none). A BigInt parse failure on one malformed amount blanks the app. For a demo on real data this is the main risk. Fix: one boundary around `<Outlet />` in `Shell.tsx` with a words-driven message and a reload button, and one around the trace sheet body. S.

**Medium: document language is not set.** `index.html:2` hard-codes `lang="en"` and nothing sets `document.documentElement.lang` from `config.locale.language`. A German customer would be read by a screen reader with the English voice. Set it in `applyBrand` or the provider. S.

**Medium: error screens cannot tell causes apart.** `Shell.tsx:28-41` shows one generic message for every load failure. A corrupt answers file (`answersStore.ts:16-30` throws, the API returns a bare 500) looks the same as an unreachable API. Show a words-driven message per code. S.

**Medium: user switch flashes the whole app to a skeleton.** `data.tsx:68` sets `loading` on every `userId` change, which unmounts all routes and loses scroll, open filters and the trace sheet. Reloading config and answers there (lines 72-78) contradicts the comment "load once". Split the effect: config and answers once, data per user, and keep the old view until the new data lands. S to M.

**Low: double submit.** `answer-pane.tsx:91` guards with `saving` state, which is stale between two key events in the same tick (Cmd+Enter pressed twice). Use a ref. `Advisor.tsx:85-91` sets `marked.current` before the call, so a failed `event("opened")` is never retried.

**Low: typing gaps.**
- 18 non-null assertions in non-test code. The ones worth removing: `answer-pane.tsx:88` (`pick!`), and `:228-230` (`d!` after a `filter((d) => !!d)`, which needs a type guard `(d): d is Decision`), `Advisor.tsx` `handedOverAt!`.
- `server/api.ts:206,233` casts to `EngineData` and to `Record<string, unknown>[]`. The server does not check the shape of the six files it reads (`readData` is `JSON.parse` only), so a bad file fails far from its cause in the browser. Validate shape (or at least array-ness and required id fields) once on load and name the file. S to M.
- `ajv` for config uses `strict: false` (`server/config.ts:39`), so a typo in a schema keyword is silently ignored.
- `SavedLine` is driven by `location.state` (`queue-workspace.tsx:68`), which survives refresh and Back, so an old "Saved. Undo" can reappear and undo a later answer for that question. Clear it with `replace` after first show, or scope the undo to the version `seq`. S.

### 4. Accessibility

Good base: skip link, focus on the h1 at arrival (`PageHeading`, `ScreenH1`), `aria-sort` on sortable heads, tone always paired with icon and word, native `<select>` for simple filters, labelled sheet with description, `aria-current` on the selected row, arrow-key movement through rows (`queue-list.tsx:144-151`).

**Medium (verify): focus after drilling inside the trace sheet.** `trace-sheet.tsx` changes content in place when a figure inside the sheet is clicked (`go(r)`), so the focused button unmounts and focus drops to the dialog container. Move focus to the sheet title or breadcrumb on each change. Also check that closing returns focus to the figure that opened it, since the sheet is opened by URL and not by a Radix trigger. S.

**Medium: live regions are mounted together with their text.** `role="status"` elements that appear already filled (the "Saved by" line at `answer-pane.tsx:324`, `SavedLine` at `queue-workspace.tsx:32`, bulk result `Notice` at `queue-list.tsx:218`) are not reliably announced. Keep one always-present polite region in `Shell` (`aria-live="polite"`) and write the result into it, or mount the container first and set text on the next tick. After "Save and next" the user also lands on a new page with focus on the new h1, so the save result is only reachable by reading on. S.

**Medium: combobox buttons are incomplete.** `answer-picker.tsx:81` and `queue-list.tsx:426` put `role="combobox"` on a button without `aria-haspopup="listbox"` or `aria-controls`. cmdk's list is outside the trigger's tree. Fix: add both, or use a plain button with `aria-haspopup="dialog"`; ensure the selected item is announced. S.

**Medium: the stacked-table CSS may drop table semantics.** `positions.tsx:115`, `check-table.tsx:99` and others use `stack-table` with `data-label` for narrow screens. If it sets `display:block` on `tr` and `td`, Safari and VoiceOver stop treating it as a table. Verify; keep roles with `role="table|row|cell"` if so. None of the tables has a `<caption>` or `aria-label`, so a screen reader gets no table name (`Advisor.tsx:148,181,237`, `positions.tsx:248,312`). S.

**Low:**
- A 1,770-row table of `<button>`s makes a very long tab sequence; once paged, add "skip table".
- `SortHead` builds `aria-label` from `children` only when it is a string (`positions.tsx:54`).
- Collapse toggles (`queue-list.tsx:313`) have `aria-expanded` but no `aria-controls`.
- No automated check: no axe run in the tests (see area 6).

### 5. API and server

Overall solid: strict JSON schemas with `additionalProperties:false` (`api.ts:34-83`), a 32 KB body cap, 415 for non-JSON, fixed file names so no request input reaches a path (`api.ts:183-187`), same-origin checks, generic errors, atomic write with fsync and rename plus an in-process queue (`answersStore.ts:32-60`), no data in logs, CSV formula guard in `journalCsv.ts:13`.

**Medium: identity is whatever the client says.** GET data uses `X-Demo-User` (`api.ts:210-216`), but every POST trusts `userId` in the body (schemas at lines 36-81) and the CSV export takes `?user=` from the URL (line 260). Any page that can reach the origin can act as the finance lead or request an unmasked export. Documented as demo identity, so acceptable for the recording; before real use, move to a session cookie and ignore ids sent in the body. Also keep identity out of URLs. M.

**Medium: reads outside the write queue and no revision check.** `GET /api/answers` (line 249) reads directly while writes go through the queue; fine because rename is atomic. But commands carry no `baseRev`, so "undo" by `decisionId` undoes whatever the latest version is, even if someone else answered after the user looked. Add an optional `expectedSeq` to answer and undo and return 409 `stale`. M.

**Low:**
- `api.ts:223-224` rebuilds `engineData()` as a fresh object per write, so the `WeakMap` cache in `indexes.ts:17` never hits. Each POST rebuilds five maps over about 7,000 records. Cache the assembled `EngineData` next to the mtime cache.
- A second server process on the same answers file bypasses the in-process queue (`answersStore.ts:9`). A lock file or compare-and-rename would close it. Low risk for one demo.
- Invalid JSON in the answers file becomes a bare 500 (`answersStore.ts:24`); wrap `JSON.parse` and throw `answers_file_unreadable`.
- No directory fsync after rename; stray `.tmp` files after a crash are never cleaned.
- `checkOrigin` has no `Host` allow-list. Vite's own `allowedHosts` covers dev; a production server needs its own (DNS rebinding).
- Errors that the client needs (`frozen`, `stale`) are in the body, but `ApiError` drops everything except `file` (see area 3).

### 6. Tests

Covered well: the domain (14 test files: answers, queue, handover, arrival, provenance, visibility, pickers, effects, positions, money, rules, CSV), the server API (26 cases including atomic concurrent writes, role limits, freeze after sign-off, body limits, cross-origin), config loading and word merging, forbidden words, and about 15 screen tests that run the real app against fixtures through a fake `fetch` built from the same `applyCommand` and `redactForRole` code (`tests/screens/*/harness.tsx`). Using the real domain code in the harness is a good call.

**Medium: the slow, timing-sensitive pattern.** Screen tests render the whole app and drive it with `userEvent` at default speed, one `setTimeout` per keystroke, with no `testTimeout` set (`vitest.config.ts:11-15`), so the 5 s default applies and load makes them flaky. Fixes, in order of value: set `testTimeout: 15000` and `hookTimeout`; `userEvent.setup({ delay: null })` (and `advanceTimers` if fake timers are used); use `fireEvent` or direct state for repeated setup steps (select all eligible, bulk accept); stop calling `items()` (which re-reads the fixture JSON and recomputes the queue) inside assertions (`s2.test.tsx:15,40-50`); cache `fixtures()` parse once and `structuredClone` per test. The two harness files are near copies (`s0-s4/harness.tsx`, `s5-s9/harness.tsx`); merge them. S to M.

**Medium: gaps.**
- No test for the stale-response race (area 3), a failed undo, a permanent save error (frozen), a corrupt answers file, or the API being down on first load (`App.test.tsx` has four cases and no error state).
- No accessibility test: add `vitest-axe` (jest-axe) on each screen render. Cheap and catches name, label and landmark issues. S.
- No scale test. All tests use 30 questions. `scripts/fixtures_synthetic.py` exists, so generate a synthetic `EngineData` at the real counts (1,770, 1,362, 5,123, 168, 161) and assert that `queueItems`, `arrivalSummary` and `handoverReport` finish under a budget, and that the Advisor table with "Show all" renders under a set time. This is how the High items in area 2 get caught. M.
- No coverage report configured, no `exactOptionalPropertyTypes`, and `tsc` for `tests/` is included but vitest does not typecheck. `npm test` only runs vitest; `.claude/test-command` also runs Python tests.

**Low:** the screen tests rely on English strings from words files, so a copy edit breaks them; prefer roles and a few test ids for structure. `tests/forbidden-words.test.ts` is a good guard for the config rule.

### 7. Production readiness

**High: `npm start` is the Vite dev server and there is no served build.** `package.json:7`. The dev server serves hundreds of unbundled modules, includes the HMR socket, and is slower on first load than a built bundle, which matters on a recording. `npm run build` produces `dist/`, but nothing serves it with the API (area 1). Fix, in order of effort: (1) add `configurePreviewServer` in `server/plugin.ts` that mounts the same `createApi`, and a `"serve": "vite build && vite preview"` script; (2) for a real deployment, a small Node server (`server/serve.ts`) that serves `dist/` with SPA fallback, gzip, immutable cache on hashed assets, and the API. S for (1), M for (2).

**Medium: config validation is good but incomplete.**
- Good: schema check at start-up that stops with a field name, duplicate word keys refused, brand colour contrast corrected on the server, `DATA_DIR` warning for answers (`server/config.ts`).
- Missing: no check that every `words` key the screens use exists (a missing key shows a raw key at runtime); no check that role `screens` and `landing` and user `roleId` references resolve; `strict: false` on Ajv. Add a start-up cross-check, and a test that loads both customers (`nordlicht`, `brandt-voss`) and asserts every `t("...")` key used in `src/` exists. M.
- `vite.config.ts:11-24` calls `process.exit(1)` inside config evaluation. Fine for start-up, but it also runs for `vite build`, which then needs a valid customer and data path it does not need. Skip data checks when `command === "build"`. S.

**Low:**
- No `.env` use; environment is `CUSTOMER` and `DATA_DIR` only, documented in the README. Good.
- No Content-Security-Policy. The app loads only local assets, so `default-src 'self'` is cheap and also enforces the "no runtime network" rule. Add it in the production server and in `index.html`. S.
- `Cache-Control: no-store` on everything (`api.ts:126`) is right for data, wrong for hashed assets in production.
- `typescript ^7.0.2` and `vite ^8.4.0` are new majors; the lockfile is committed, which is what matters. `engines` says Node 20.19, matching Vite's requirement.

## (c) Top 10 improvements

"Before Monday" means before the demo recording on 30 November.

| # | Improvement | Where | Effort | When |
|---|---|---|---|---|
| 1 | Add a served production path (`configurePreviewServer` plus a `serve` script) so the demo runs from a built bundle | `server/plugin.ts`, `package.json` | S | Before Monday |
| 2 | Add an error boundary around the routed content and the trace sheet, so one bad record cannot blank the screen on real data | `Shell.tsx`, `trace-sheet.tsx` | S | Before Monday |
| 3 | Fix silent Undo failure and map server error codes (frozen, forbidden) to clear messages, with no Retry on permanent errors | `answer-pane.tsx:111,104`, `queue-list.tsx:137` | S | Before Monday |
| 4 | Guard against out-of-order save responses (ignore older answers files) | `data.tsx:234` | S | Before Monday |
| 5 | Stop the `Figure` buttons subscribing to the URL, memoise Advisor derivations, and paginate or virtualise the VAT table behind "Show all" | `figure.tsx`, `Advisor.tsx:102-107,196`, `note-cell.tsx` | M | Before Monday if the recording opens that table; otherwise later |
| 6 | Compute queue, arrival and handover once in the provider and memoise the context value; `memo(Row)` | `data.tsx:110,195-217`, `queue-list.tsx:346` | S to M | Later (tidy, small gain at 168) |
| 7 | Merge the two UI kits and the two words files into one kit and per-screen words; remove the 11 `PublicConfig` casts | `s0-s4/shared.tsx`, `s5-s9/ui.tsx`, `data.tsx:192` and others | M | Later (do after the demo; risky to refactor now) |
| 8 | Test stability and coverage: set timeouts, `userEvent` without delay, merge harnesses, add axe tests and a real-size synthetic scale test | `vitest.config.ts`, `tests/` | M | Timeouts and `delay:null` before Monday (S); axe and scale tests later |
| 9 | Accessibility pass: focus handling inside the trace sheet, a persistent live region for save results, combobox ARIA, table captions, `lang` from config | `trace-sheet.tsx`, `Shell.tsx`, `answer-picker.tsx`, `index.html` | M | `lang` and live region before Monday (S); rest later |
| 10 | Code-split screens with `React.lazy`; cap the invoice picker list; real session identity and `expectedSeq` on the server | `App.tsx`, `pickers.ts:50`, `server/api.ts` | M to L | Later |

## (d) What is good and should stay

- Domain logic is pure TypeScript with its own tests, separate from React and from the server, and the server reuses it (`applyCommand`, `redactForRole`, `indexData`). The test harness uses the same code, so tests and runtime agree.
- Config over code is real: words, roles, thresholds, brand and data path are config, schema-checked at start-up with readable errors, and a test guards forbidden words in `src/`.
- Hooks hide the data layer: screens call `useQueue()`, `useActions()` and friends, so the performance fixes above are changes in one file.
- The API is small and defensive: fixed file names, strict schemas, size limit, same-origin check, generic errors, no data in logs, role redaction on the server, atomic writes with a serialised queue, and CSV formula escaping.
- Money handling is done with BigInt-based `Money`, never floats, and amounts in different currencies are never added.
- Every state pairs colour with an icon and a word; skip link, focus on the page heading, `aria-sort`, labelled sheet, keyboard arrows in the list, and `key={selectedId}` on `AnswerPane` so form state resets per question.
- Strict TypeScript with `noUncheckedIndexedAccess`, a committed lockfile, no CDN fonts, no analytics, no runtime network.
