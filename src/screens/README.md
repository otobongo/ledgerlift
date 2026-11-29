# Building a screen

Each file here is one screen. Replace the placeholder; keep the default export and the file name.
Routes, the role guard, the app bar, the sidebar, the page column and the S4 panel container are already in place. Each screen stacks its `PageHeader` and its cards in `.page-stack` (24 apart).

| File | Screen | Route | Brief section |
|---|---|---|---|
| `SignIn.tsx` | S0 Sign in (demo role switch, keep `DemoUserSwitch`) | `/` | 2 (S0) |
| `Arrived.tsx` | S1 What arrived | `/arrived` | 2 (S1), 4, 5 |
| `Questions.tsx` | S2 Questions | `/questions` | 2 (S2), 7 (keyboard path) |
| `Question.tsx` | S3 Answer one question | `/questions/:id` | 2 (S3) |
| `components/app/trace-sheet.tsx` | S4 Where a number came from | `?trace=<ref>` on any route | 2 (S4), 5 |
| `Handover.tsx` | S5 Hand-over | `/handover` | 2 (S5) |
| `SignOff.tsx` | S6 Sign off | `/sign-off` | 2 (S6) |
| `Signed.tsx` | S7 Signed version | `/versions/:n` | 2 (S7) |
| `Advisor.tsx` | S8 Tax advisor | `/advisor` | 2 (S8) |
| `Overview.tsx` | S9 Managing director | `/overview` | 2 (S9) |

Read first: `docs/design-brief.md` sections 3 to 7 and the screen's section 2 entry, the approved
wireframes, and `docs/decisions.md` (Decided).

## Hooks (`src/app/data.tsx`)

| Hook | Gives |
|---|---|
| `useWords()` | `t(key, vars)`: every user-facing word, from config. Plurals: pass `{ count }` |
| `useFormat()` | `money`, `count`, `date`, `dateTime`, `time`, `month`, `confidence`, `percent` in the customer's locale |
| `useConfig()` | Company, users, roles, thresholds, rules, ranking, currencies |
| `useCurrentUser()` | `{ user, roleId, role, can(capability) }`; `role.defaultDepth`, `role.fields` |
| `useArrival()` | `ArrivalSummary` for S1 (kinds, rows, loads, failed load, balance, bank, open balances, months, who decided) |
| `useQueue(order?)` | `{ items, groups, progress }` for S2; use `filterItems` and `nextOpen` from `@/domain/queue` |
| `useHandover()` | Checks, blockers, unreviewed engine decisions, "not checked here", state, for S5, S6, S8, S9 |
| `useStages()` | Sidebar statuses |
| `useAnswers()` | Current answer per question, versions, hand-over, opened, signed, `canSignOff`, changed since hand-over, notes, `notesAfterSignOff` (list them on S7) |
| `useActions()` | `answer`, `bulkAccept`, `undo` (question or bulk), `addNote`, `event("handover" | "opened" | "signoff", confirm)`, `reveal(record, field)` |
| `useEngineData()` / `useLoadState()` | Raw files; loading, error and missing-file state |

## Domain functions (`@/domain/...`)

- `answerEffect(data, config, answers, decisionId, optionId)`: S3 "What this changes", per question type, with the headline before and after.
- `trace(data, config, parseTraceRef(param))`: S4 for any figure. Refs: `invoice:<id>`, `transaction:<id>`, `partner:<id>`, `decision:<id>`, `load:<id>`, `account:<no>`, `total:open-receivables:EUR`, `total:open-payables:EUR`, `total:kind:<recordKind>:<CUR>`, `total:balance`, `total:duplicates-removed`, `total:unreviewed-model`, `total:approximate-matches`, `total:bank-unmatched`.
- `canChangeVat`, `bulkEligibility`, `isAboveDirectorAmount` (`rules.ts`): the product rules, stated once.
- Who sees what is enforced on the server: data arrives already redacted for the demo user's role. Masked fields are masked strings listed in the record's `_masked`; hidden fields are absent (the managing director gets no contact person, e-mail, IBAN or VAT ID; partner names stay). To show one masked value, call `useActions().reveal("partner:<id>" | "transaction:<id>", "<data field>")`; the server returns it and records a reveal event. Render personal fields with `showField(config, roleId, field, value, revealedValue)`.
- Sign-off: only after a hand-over (the server answers 409 otherwise). Use `useHandover().canSignOff` to enable the S6 button.
- `api.journalUrl(userId)` (`@/app/api`): the CSV journal download.
- Money: `formatMoney` via `useFormat().money`; sums with `MoneyBag`. Never add two currencies; never use floats.

## Components already there

- `Figure` (`components/app/figure.tsx`): every figure is one of these. It opens S4 with `?trace=`.
- `PageHeader` (`components/app/page-header.tsx`): the page template's title row (title left, primary action right, status sentence below), one h1 per route focused on arrival; `EmptyState` for empty and not-yet states. `usePageTitle` (`components/app/placeholder.tsx`) sets the page title.
- shadcn/ui in `components/ui/` (stone theme; state colours as Tailwind classes `text-failed`, `bg-attention-surface`, `border-verified-edge`, `text-changed`, `text-not-final` and so on).

## Rules

1. Every user-facing word comes from `t()`. Add your new keys to your own file: S0 to S4 in `customers/_base/words.s0-s4.en.json`, S5 to S9 in `customers/_base/words.s5-s9.en.json` (all `words*.en.json` files are merged; do not edit `words.en.json`). A key defined in two files stops start-up and names the key. `tests/words.test.ts` fails on a missing key.
2. The customer's name, its trade and its products never appear under `src/`: the banned words are listed in `tests/forbidden-words.test.ts`, which fails on any hit, in this README too.
3. No placeholders on screen: real values from the data, through the hooks. A missing value says so in words ("Not in the data", "No amount"), never 0 or a dash.
4. Every figure is a `Figure` and opens its source.
5. Personal fields go through `showField`. The managing director sees none.
6. Tests for a screen run against `fixtures/` (see `src/app/App.test.tsx` for the fetch stub).
