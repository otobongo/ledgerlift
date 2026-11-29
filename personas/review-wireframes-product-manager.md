# Wireframe review: product manager (round 2)

Read: my round 1 file, all ten boards (Index, S0 to S9), `docs/decisions.md`, `docs/data-findings-checklist.md`. I quote no data figures here. State counts are counted from the boards. Every target in my round 1 file stays a hypothesis without a baseline. Product choices below are questions for Otobong.

## 1. Needs and hidden requirements against the boards

| # | Need or requirement (round 1) | Verdict | Where | Why |
|---|---|---|---|---|
| N1 | See what loaded, what did not, how sure | Covered | S1 "What came in", "Who decided and how sure" | Per kind and per decider, gaps shown as "Not loaded", never 0 |
| N2 | Failed and retried load, honestly | Covered | S1 status line, load history, states Failed and Retried; S8 load history with verbatim error | One line on top, error text one click down |
| N3 | Open any number to its source | Covered | S4, opened from S1, S2, S5, S6, S7, S8, S9 | One panel for every figure; "Not in the data" state avoids dead clicks |
| N4 | Decisions in a sensible order | Covered | S2 order control, c9, decision O2 | Grouped by partner, money first. The rule is a dropdown label, not explained on screen |
| N5 | See the effect of each decision | Partly | S3 "What this changes" | Drawn for account choice only. Other types and the effect on headline figures are not drawn (see section 4, item 1) |
| N6 | Hand over to the advisor with confidence | Covered | S5 checks table, S6 changes first, S7 signed version | Complete chain from checks to a signed, readable version |
| N7 | Next customer gets own version | Partly | c-tags on every board, S0 c1 to c4 | Words are config. Roles, currencies and rules are not (section 3) |
| N8 | Clean checkout, one command, tests | Not covered | none | Not a screen. Build and README item, still unproven |
| N9 | Who sees what | Covered | S4 "Visible to" and masked fields (c4), S9 "Not shown to this role", S0 | Masking by role drawn. Real access stays open (O7) |
| N10 | Same numbers at two depths | Covered | S4 "Show accounting detail" (c3), depth per role | Same fields, plain on top, accounting below |
| N11 | MD: did it work, what needs me | Covered | S9 status word, "What is left", questions above config amount | Status word follows sign-off only; balance and loads sit under Details |
| N12 | Watch the books arrive | Partly | S1 states Waiting, Running, Retried; load history | No time column on any load row, so no timeline. Waiting and Running need data the finished engine run does not hold |
| N13 | Advisor raises a question on a figure | Covered | S4 note, S8 "Add note", S2 "From advisor" | Note travels with the figure |
| N14 | Bulk handling | Covered | S2 "Accept N suggestions", bulk-done and bulk-blocked states | Blocked for VAT changes and above the config amount, each action recorded |
| H1 | Failure states are the product | Covered | State strips on every board, 72 states in all | Failed load, file missing, imbalance, running load, save failed all drawn |
| H2 | Prioritisation judgment | Partly | S2 c9 | Order exists. Nothing on screen says why the top row is on top or where "done for today" is |
| H3 | Provenance everywhere, two depths | Covered | S4 | Totals made of and "leaves out" drawn. Depth is per role |
| H4 | Who sees what | Covered | S4, S8, S9 | No-data-leaves-the-machine statement appears on no screen (rationale item) |
| H5 | Next customer is not a tool wholesaler | Partly | c-tags | No board shows a differently shaped customer |
| H6 | How AI agents are directed | Not covered | none | Process, not a screen. Lives in the agent log |
| H7 | Order of work | Not covered | none | Git history. Customer document commit exists before this stage |
| H8 | Finding out what the data says | Partly | S1 note "counted, not listed", S4 "Not in the data", versions (O10), "leaves out" | Open credit notes with no invoice link, a missing counterparty bank account, and the missing "overdue" reference date have no drawn state |
| H9 | Finished beats big | Partly | all boards | 72 states is the largest risk (section 5) |

Counts: Covered 13, Partly 7, Not covered 3, Not in the data 0 as a verdict. Four drawn states depend on facts the data does not hold: Waiting and Running load (S1), "Opened by the tax advisor" (S5), and a named person on every answer (S2, S6, S7).

## 2. Instrumentation

All events need a store the design has not named. Decision O6 covers saved answers and versions. Hand-over, opened, note and view events are not placed anywhere. CLAUDE.md rule 4 forbids runtime analytics, so the events are paper design: the screens must be able to emit them.

| Event | Capturable? | Screen and caveat |
|---|---|---|
| `session_start` | Yes, with a limit | S0. Under B (link) and C (role switch) there is no person, only a role. Under C one browser plays all three roles |
| `load_status_viewed` | Yes | S1 |
| `provenance_opened`, depth reached | Yes | S4. The trace is in the address. Advisor depth opens by default, so "reached depth" cannot show whether it was read |
| `decision_viewed`, time on card | Partly | S3. The returning-visit state opens the last question for you, and Save and next opens the next one. Both start a clock nobody read |
| `decision_made`, followed suggestion | Yes | S3 Saved. Bulk accept (S2) is one recorded action, not N events |
| evidence opened before a decision | Yes | S4 trace address while S3 is open |
| `decision_changed` | Yes | S3 Saved: versions v1, v2, Undo |
| `handoff_sent` | Yes | S5 "Handed over on [DATE]" |
| `advisor_first_login` | Partly | S5 "Opened by". Yes under A, link opened under B, impossible under C |
| `advisor_query_raised` | Yes | S4 and S8 Send note |
| `signoff` | Yes | S6, S7 |
| `signoff_reopened` | Depends on a choice | S7 option A has it. Under B it cannot occur; "Change after sign-off" is the nearest proxy |
| load completed to sign-off | No | S1 and S8 load history rows carry no time |
| post-sign-off survey, support tickets | No | No screen asks or links. Both stay outside the product |
| data exposure guardrail | No | "Show" on masked bank and e-mail fields has no recorded event on S4 or S8 |
| "decisions later changed" by advisor | Partly | The advisor sends notes, the finance lead changes. No field links a note to the answer it caused |

Distorted rather than impossible: median time per decision and "share of top-ranked answered in first session" are polluted by bulk accept unless each bulk item is counted with a bulk flag. Per-person trust metrics for the advisor are impossible under options B and C.

## 3. Config versus code

Tagged and fine: company name and logo (c1), screen names (c2), status sentences (c3), record kinds (c4), decided-by words (c5), review line (c6), action labels (c7), role labels (c8), default order (c9), question types (c10), large amount (c11), masking per role (c4 on S4, S8).

Looks hard-coded or untagged:
- **Role set and routing.** S0 text "Finance lead opens S1, tax advisor S8, managing director S9". Labels are config (c8), but the three role ids, their landing screens and their read-only status are code. A customer with a second finance user, or no external advisor, cannot be written down.
- **Currencies.** S8 draws EUR and USD rows and the sentence "EUR and USD are never added together". S4 says "Booked in EUR". No tag for base currency or the foreign list.
- **"Can change VAT".** Filter (S2, S8), chip (S2), column (S7) and the bulk block all use it. It is a rule per question type, with no config key.
- **One key, two jobs.** c11 `thresholds.largeAmount` sets the bulk limit (S2) and the MD escalation list (S9). Two different decisions share one number.
- **Hand-over and sign-off policy.** S5 "Handing over with open questions is allowed", "Attention does not block", and sign-off by the finance lead alone are fixed behaviour, not config.
- **Order labels.** "By type, rounding last" (S2 dropdown) names a data-specific type inside a label. Ranking weights from my round 1 file appear nowhere; c9 is an order name only.
- **Accounting block labels.** `decided_by`, "Rule text", "Source", "Rate" on S4 have no tag.
- **Source shape.** "[ROW] of [FILE NAME], read in [LOAD ID]" assumes file and row as the source for every customer.
- **Detail view per question type.** S3 shows one template. Each other type needs its own preview logic, which is code however the label is configured.

## 4. What I cannot answer from these screens

1. **S3, "What this changes" panel.** I cannot tell what the effect of a payment match, a VAT code, a rounding, an overpayment or an unmatched receipt looks like. Only account choice is drawn, with a posting preview. After Saved, "the changed figure is marked where it lives" but no board shows a headline figure (S1 balance, S2 "still open", S5 checks) moving. Need 5 is a must in my needs table and the brief says "see the effect of each".
2. **S0 with S2, S6, S7 ("Saved by [PERSON]", "signed by [PERSON]").** The sign-in board leaves access open (O7), yet every later board assumes a named person. Under B and C there is only a role, so "who and when" (decision O6) and my per-person metrics fail. I cannot tell which option the rest of the screens really depend on.
3. **S1 "What came in" columns Read, Loaded, Not loaded.** I cannot tell from the layout whether Read minus Loaded equals Not loaded. The findings checklist shows it does not, because of removed duplicates and doubled versions. The Note column carries the explanation in prose. A finance lead will subtract and read a gap as an error.
4. **S1 states "Load failed", "Load waiting", "Load running"; S5 "Not ready".** The engine run is finished and the failed load is already retried. "Retry load" reads as a button, yet there is no write endpoint. I cannot tell which states are real, which exist only for a fixture, and what Retry does.
5. **S0 c8, S8 Books table, S2 "Can change VAT".** I cannot tell what a second customer with other roles, another base currency or another VAT rule would see. No board shows a differently shaped customer, and the live session depends on it.

## 5. Scope risk

72 states across nine boards (S0 8, S1 8, S2 12, S4 8, S5 8, S6 6, S7 8, S8 8, S9 6) is more than two days with tests. The expensive parts:
- **Versions and snapshots.** "Changed since hand-over" appears on S5, S6, S7, S8 and S9. It needs a snapshot at hand-over, one at sign-off, and a new version after sign-off. That is one data model carrying five screens.
- **Concurrent saves.** S2 "Conflict: answered elsewhere" needs more than one writer on a JSON file, while the demo runs in one browser.
- **S0 three options.** Only one gets built; eight states are drawn.
- **Drill-down chain in S4** (invoice, then posting line, with Back) and **Undo bulk action**.

Cut first, in this order, as a proposal for Otobong:
1. Build only the role switch (C) from S0; keep A and B as text in the rationale.
2. S2 conflict, "Touches another question" and Undo bulk action; keep Saving, Saved, Save failed.
3. S1 Waiting and Running states, and the returning-visit variants.
4. S7 version select and the difference list, if note handling takes the cheaper listed form (option B).
5. S9 shrinks to one card, as in my round 1 cut order.

Keep: S1, S2 and S3 with one real effect preview, S4, S5 and S6.

## Questions for Otobong

- Which access option does the rest of the design assume, and what do saved answers say when it is B or C?
- Is "Retry load" a real action, a display only, or removed?
- What does the effect preview show for the question types other than account choice, and does a headline figure move on screen after Save?
- Are roles, base currency and the "can change VAT" rule config, or fixed for this take-home and listed in "left out"?
- Should the bulk limit and the MD escalation amount be two config keys?
- Where are hand-over, opened, note and unmask events stored, and does the load history carry a time?
