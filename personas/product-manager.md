# Product manager: problem, needs, metrics, expected result (round 1)

Source: `brief/case-study.html` and `engine-output/README.md` only. The JSON files are not in the folder yet, so nothing below assumes what they contain beyond the readme. Persona input has not been read and will be reconciled later.

## 1. Problem statement

**The customer's problem.** Nordlicht Werkzeuge GmbH is moving years of invoices, payments, customers and suppliers into a new accounting system. Today that history disappears into a system they cannot see, numbers come back without explanation, and the questions only they can answer get lost in exports and e-mail threads. The finance lead has to stand behind every number before the first VAT return, without being an accountant.

**Agent F's business problem.** The brief calls migration "the moment customers lose trust" across the industry. If the first weeks feel opaque, the customer starts the relationship doubting the product's numbers. Agent F also has to onboard every new customer, each "a different business with different people, words and priorities", without a custom build for each.

**The problem we solve:** a finance lead who is not an accountant can watch their books arrive, answer the questions only they can answer in a sensible order, and hand their tax advisor numbers that each open to their source, in a product the next customer gets through configuration instead of a copy of the code.

## 2. Users and their jobs

| User | Job to be done | Success for them | What they need from the same numbers |
|---|---|---|---|
| Finance lead (runs the migration, knows the business, not an accountant) | Get the books into the new system and be able to stand behind every number | Every open question answered or knowingly deferred, the result handed to the advisor, no surprise calls back | Plain-language explanations: "this payment was matched to this invoice because the reference matched", with the business name and amount first, accounts second |
| Tax advisor (external, an accountant) | Check the books before the first VAT return and trace any figure to its source | Can go from any total to postings, account, source file and row, and decision history without asking the finance lead | Accounting depth: SKR04 account, double-entry postings in EUR, original currency, `decided_by`, confidence, version history |
| Managing director | Know whether the move worked and whether anything needs them | One answer in under a minute: done, not done, or "these items need you" | A status and a short list, no ledger detail |

**Where needs conflict.**
- **Depth versus clarity.** The advisor wants postings and account numbers on first view; the finance lead would read that as noise and lose confidence. Same numbers, two layers: plain language on top, accounting detail one click down, never a separate set of figures.
- **Authority over decisions.** The finance lead owns the decisions; the advisor may disagree with one. The product needs a way for the advisor to question a decision without silently overriding it. Who can change what is a candidate decision (section 9b).
- **Detail versus reassurance.** The MD wants "it worked" while the finance lead still has open items. The MD view must not show green while decisions are open or a load is incomplete.
- **Access to sensitive data.** The data holds names, e-mail addresses and bank account numbers. The MD probably does not need bank account numbers; the advisor may need them to trace a payment.

## 3. Needs analysis

Ranked for a 2 to 3 day build. Must = the hand-in fails without it. Should = clearly expected, build if time allows on day 2. Could = mention in "left out" if skipped.

| # | Need | Traced to the brief | Rank |
|---|---|---|---|
| 1 | See what loaded, what did not, and how sure the system is | "To see their books arrive and understand what loaded, what did not, and how sure the system is." | Must |
| 2 | Show the failed and retried load honestly | "one load that failed and was retried"; "Something will be missing, wrong or still loading. Decide what the customer sees then." | Must |
| 3 | Open any number to its source | "To open any number and see where it came from."; "Nobody trusts a number they cannot open." | Must |
| 4 | Make the customer's decisions in a sensible order | "To make the decisions that are theirs, in a sensible order"; "There are 168 open questions. They are not equally important." | Must |
| 5 | See the effect of each decision | "and to see the effect of each" | Must |
| 6 | Hand the result to the tax advisor with confidence (sign-off) | "To hand the result to their tax advisor with confidence."; recording ends at "sign-off" | Must |
| 7 | Next customer gets their own version without a code copy | "Build this so that the next customer can get their own version without a copy of your code." | Must |
| 8 | Runs from a clean checkout with one command, tests included | "Runs from a clean checkout with one documented command ... Tests included" | Must |
| 9 | Decide who sees what | "This is the customer's data. Decide who sees what on screen." | Must (role views and masking); Should (real login) |
| 10 | Same numbers at two levels of expertise | "The finance lead is not an accountant. The tax advisor is. They look at the same numbers." | Should (advisor lens on provenance is Must via #3) |
| 11 | MD sees whether it worked and what needs them | "wants to know whether the move worked and whether anything needs them" | Should |
| 12 | Watch the books arrive (progress over time) | "the customer watches their books arrive" | Should (load history timeline); Could (animated replay) |
| 13 | Advisor can raise a question on a figure | Implied by the advisor's role "check the books" | Could |
| 14 | Bulk handling of similar questions | Implied by 168 questions | Could, depends on what the data shows |

## 4. The hidden requirements

What the brief is testing beyond "build a dashboard", and where each should show up.

1. **Failure states are the product.** The brief guarantees a failed load and says something "will be missing, wrong or still loading". Show up as: a load history with the failed load visible, what it affected and what the retry replaced; no total ever shown as final while its inputs are incomplete; designed empty, loading and error states for every screen, covered by tests. The walkthrough should show at least one of them on purpose.
2. **Prioritization judgment.** "168 open questions. They are not equally important." Show up as: a stated ranking rule (for example amount affected, effect on VAT, whether it blocks other items, confidence) written in the design rationale with what was rejected; the top of the queue looks meaningfully different from the bottom.
3. **Provenance everywhere, two depths.** Show up as: one consistent "open this number" pattern used for every figure, totals included; the finance lead's layer in words, the advisor's layer in postings, account, source file and row, `decided_by`, confidence and version history.
4. **Who sees what.** Show up as: role-based views driven by the users and roles in `summary.json`; bank account numbers masked by default; an explicit statement that no data leaves the machine (no hosted AI calls, no third-party analytics, fonts and assets local). If there is no real login, say so in "left out" and show the role switch as a demo device.
5. **Next customer is not a tool wholesaler.** This is the live half of the walkthrough. Show up as: everything customer-specific (company name, user names and roles, vocabulary, which decision types matter most, ranking weights, branding) in one config or data folder per customer; no word like "tools" or "wholesaler" in the code; a written "new customer in N steps" guide; a second sample config in the repo proving it works for a different business.
6. **How AI agents are directed.** "We are interested in how you direct them, and in what you decide yourself." Show up as: an agent log with briefs, transcripts, what agents got wrong and how it was caught; a clear list of decisions the candidate made personally. This document and the persona files are themselves evidence.
7. **Order of work.** The customer document is "written before you build". Show up as: a commit of the customer document before any front-end code, visible in git history.
8. **Finding out what the data says.** "Nothing else is documented." Show up as: a short data findings section in the design rationale (anomalies, inconsistencies, how the UI handles each), and parsing that does not crash on an unexpected value.
9. **Finished beats big.** Show up as: a written "left out and why" list and a recording that runs the whole journey in under five minutes without dead ends.

## 5. Scope recommendation

**Build (in this order):**
1. Arrival and status screen: what loaded, what did not, the four loads including the failed one, confidence at a glance, balance check.
2. Decision queue: ranked, grouped, each decision with options, the suggestion where one exists, the amount affected, evidence links, and a visible effect after deciding.
3. Provenance panel: opens from any number; plain layer and accounting layer.
4. Hand-off and sign-off: a checklist of what is decided, deferred and still open, then a hand-off to the advisor.
5. Role views: finance lead (full), tax advisor (accounting lens, all provenance), MD (one status page).
6. Customer config: one folder per customer with vocabulary, roles, ranking weights, branding; a second example customer.
7. Tests: data parsing and invariants (totals, balance), ranking, role visibility and masking, failure states.

**Leave out (and write down why):**
- Real authentication and user management: no identity provider in scope; replaced by a role switch, flagged as not production security.
- Writing decisions back to an engine: there is no write endpoint in the readme; decisions are stored locally and the storage choice is documented.
- Live streaming of a running migration: the engine has already run; the load history is shown instead. An animated replay is the first thing to add if time remains.
- A full ledger, reports and VAT return preparation: the advisor's own tools do that; we only need trace-back.
- Notifications, e-mail and comment threads: useful for the advisor, but they add a back end. A "question this figure" note stored locally is the most to attempt.
- Data import and file upload for a new customer: the live session needs a new version, not a new pipeline. Handle it by pointing the app at a different data folder.
- Mobile layout: the finance lead and advisor will do this at a desk. Keep it from breaking on a narrow screen, nothing more.

Cut first if time runs short: the MD view becomes a single summary card; then grouping and bulk actions in the queue; then the second example customer (keep the guide).

## 6. Success metrics

No baseline exists. Every target below is a hypothesis to be replaced once the first five to ten migrations give real numbers.

**Instrumentation (events, all with user role, customer id and timestamp, no customer data in the payload):** `session_start`, `load_status_viewed`, `provenance_opened` (figure type, depth reached), `decision_viewed`, `decision_made` (option, followed suggestion yes/no, evidence opened yes/no, time on card), `decision_changed`, `handoff_sent`, `advisor_first_login`, `advisor_query_raised`, `signoff`, `signoff_reopened`. Plus support tickets tagged to the migration and a two-question survey after sign-off.

**Faster**

| Type | Metric | How measured | Target (hypothesis) |
|---|---|---|---|
| Leading | Time from first login to first decision made | `session_start` to first `decision_made` | Under 15 minutes |
| Leading | Share of high-ranked decisions answered in the first session | `decision_made` on top-ranked items / top-ranked items | 50% or more of the top 20 |
| Leading | Median time per decision | time on card from `decision_viewed` to `decision_made` | Under 2 minutes |
| Lagging | Time from migration load complete to finance lead sign-off | last successful load timestamp to `signoff` | Within 5 working days |
| Lagging | Time from hand-off to advisor approval | `handoff_sent` to advisor confirmation (or `signoff` if one step) | Within 3 working days |

**Trusts it more**

| Type | Metric | How measured | Target (hypothesis) |
|---|---|---|---|
| Leading | Share of finance leads who open provenance at least once before sign-off | `provenance_opened` per user before `signoff` | 80% or more |
| Leading | Advisor reaches the source without asking the finance lead | advisor `provenance_opened` to source depth vs `advisor_query_raised` | More traces than queries, ratio to be set after baseline |
| Leading | Share of suggestions accepted with evidence opened, for high-amount items | `decision_made` where followed suggestion and evidence opened | Rising over time; no target until baseline |
| Lagging | Post sign-off survey: "I can explain any number in my books to my advisor" (1 to 5) | in-product survey after `signoff` | Median 4 or higher |
| Lagging | Support tickets per migration asking "where does this number come from" or disputing a figure | ticket tags | Fewer than 2 per migration |
| Lagging | Corrections to migrated data in the first 90 days, and sign-offs reopened | `signoff_reopened`, correction bookings referencing migrated items | Under 5% of sign-offs reopened |

**Guardrails (must not get worse):**
- Correctness: balance check still balances after decisions; share of decisions later changed by the advisor. Faster must not come from rubber-stamping.
- High-amount decisions accepted without opening evidence: watch that it does not rise as the queue gets faster.
- Data exposure: zero incidents of a role seeing data it should not (bank account numbers, other customers' data).
- Abandonment: share of migrations with no session for 7 or more days before sign-off.
- Onboarding cost for Agent F: hours to configure a new customer's version. Hypothesis: under one day, and it must not require a code change.

Note on interpretation: many provenance opens can mean healthy checking or distrust. Read it together with tickets and the survey, never alone.

## 7. Expected result

| Deliverable | What "done" looks like |
|---|---|
| Customer document | One to two pages, press release and FAQ, committed before front-end code. Names the three users, what they see and do, and the questions they will ask (including "why is this number here?", "what happened to the failed load?", "what needs me?") |
| Working front end | `git clone` then one documented command starts it against `engine-output/` [corrected 2026-11-27: the raw data lives outside the repo and is read through `DATA_DIR`; the front end and tests run against `fixtures/`]. Covers arrival, decision queue with effects, provenance from any number, hand-off and sign-off, three role views. Tests run with one command and pass; numbers reported in the README |
| Design rationale | The journey, key screens and why each is shaped that way; the ranking rule; how failure states look; who sees what; what was tried and rejected; data findings; how a new customer gets their own version, step by step |
| Agent log | How work was split, the briefs given, transcripts, what agents got wrong and how it was caught, and the decisions the candidate kept for themselves |
| Screen recording | Five minutes or less, narrated: finance lead's first login, sees the books and the failed load, works the top decisions and sees their effect, opens a number to its source, hands off and signs off |
| What you would measure | Section 6 of this document, rewritten in the candidate's voice |
| Left out and why | The list in section 5, kept current |

**The walkthrough must demonstrate:**
1. Starting from the customer, not the code: who they are and what they fear.
2. One number opened end to end, at the finance lead's depth and at the advisor's.
3. The failed load and what the customer sees about it.
4. The live new-customer session: creating a new customer's folder (name, users and roles, vocabulary, ranking weights, branding, data path), starting the app for them, and showing that no code changed. Rehearse it once with a deliberately different business (for example a service company with no stock) so the first real attempt is not in front of the team.

## 8. Risks and assumptions

**Risks**
- The data contradicts the readme or holds anomalies that break a naive UI. Mitigation: explore the data before designing screens; tolerant parsing with visible "could not read" states.
- 168 decisions overwhelm the finance lead. Mitigation: ranking, grouping and a clear "done for today" point.
- Building too much and finishing too little. Mitigation: the cut order in section 5; freeze features at the end of day 2.
- The config approach is too narrow for the live customer (new roles, new decision types, another chart of accounts). Mitigation: keep config to data and words, keep logic generic, rehearse with a different business.
- A role switch is read as weak security. Mitigation: label it as a demo, state what production needs.
- Customer data leaks through tooling (AI agents with network access, hosted fonts, analytics). Mitigation: no external calls at runtime; agents work on the local folder only.
- The recording runs over five minutes. Mitigation: script it against the walkthrough list.

**Assumptions** (to verify when the data arrives)
- The six files match the readme and each acts as one endpoint response.
- `summary.json` lists users and roles that can drive who sees what.
- `decisions.json` holds the 168 open questions and carries the amount affected, which a ranking can use.
- There is no write endpoint, so decisions live in the front end or a local file.
- The next customer is also German and books to SKR04. Unverified; another chart (for example SKR03) would change account labels.

## 9. Open questions

**(a) For the data once it arrives**
1. Does `decisions.json` hold exactly 168 items, and do they carry a type, a priority, dependencies or a deadline we can rank on?
2. What does the failed load look like in `summary.json`: which load, why, what the retry replaced, and are any records still missing?
3. Does the balance check pass? If not, by how much and why?
4. Which currencies appear, and how is the conversion to EUR recorded?
5. What does `history` show: corrections, duplicates, credit notes replacing invoices?
6. How many decisions have a suggestion, and how is confidence spread around the 0.80 review line?
7. What roles exist in `summary.json`, and do they say anything about permissions?
8. What do the partner flags mean, and do any partners appear in decisions or failed matches?
9. Who is `person` in `decided_by`: someone at the customer, Agent F staff, or unknown?
10. Are there records that disagree with each other (bank match versus invoice payment status, totals versus sum of items)?

**(b) Decisions that belong to the candidate**
1. **What is configuration and what is code** for a new customer (vocabulary, roles, ranking weights, branding, decision types), and in what format. This decides how the live session goes.
2. **The ranking rule for the 168 questions**, and whether bulk-accepting suggestions is allowed (faster, but a rubber-stamping risk).
3. **Who sees and does what:** can the advisor decide or only question; does the MD see bank account numbers; what sign-off means (finance lead alone, or finance lead then advisor).
4. UI language: German, English or both.
5. Where decisions are stored, and whether they can be undone.
6. Whether "watch the books arrive" is a replay of the load history or a static timeline.
7. Stack and test framework.
