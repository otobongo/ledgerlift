# What we would measure

Draft for Otobong to edit and own. Source: section 6 of `personas/product-manager.md`.

**No baseline exists.** Every target below is a hypothesis, to be replaced once the first five to ten migrations give real numbers.

## What the app records today

The app sends no analytics (no external calls at runtime). What it records is the answers file the local server writes (`src/domain/answers.ts`):

- **Answer versions**: every answer, bulk accept and undo, with question, option, previous option, user, role and time (`kind`: `answer`, `bulk`, `undo`).
- **Advisor notes**: figure, text, user, role, time.
- **Events**: `handover`, `opened` (the advisor opened the handed-over books), `signoff`, and `reveal` (a masked personal field shown in full, with record and field).

Anything else in the table is marked **not recorded yet**. Recording it would need an event log beside the answers file, with role, customer id and time and no customer data in the payload, as the product manager's list proposes.

## Faster

| Metric | Measured from | Recorded? | Target (hypothesis) |
|---|---|---|---|
| Time from first login to first answer | session start to first `answer` version | Partly: the first answer is recorded, session start is not recorded yet | Under 15 minutes |
| Share of the top-ranked questions answered in the first session | `answer` versions on the top 20 in the ranking, per session | Partly: answers yes, sessions not recorded yet | 50 % or more of the top 20 |
| Median time per question | question viewed to `answer` | Not recorded yet (no "viewed" event) | Under 2 minutes |
| Time from load complete to sign-off | last successful load's `finished_at` in the engine output to the `signoff` event | Yes | Within 5 working days |
| Time from hand-over to the advisor opening the books | `handover` to `opened` | Yes | Within 3 working days |

The product manager's last row measured hand-off to advisor approval. Sign-off is by the finance lead alone, so the advisor approves nothing in this product; the closest recorded step is the advisor opening the books.

## Trusts it more

| Metric | Measured from | Recorded? | Target (hypothesis) |
|---|---|---|---|
| Share of finance leads who open a source at least once before sign-off | source panel opened, per user, before `signoff` | Not recorded yet | 80 % or more |
| Advisor traces a figure instead of asking | advisor source opens against advisor notes | Partly: notes yes, source opens not recorded yet | More traces than notes; ratio set after a baseline |
| Suggestions accepted with the source opened, on high-amount questions | `answer` where the option equals the suggestion, plus a source open before it | Partly: whether the suggestion was followed can be derived from the answer and the engine's suggestion; source opens not recorded yet | Rising over time; no target before a baseline |
| Survey after sign-off: "I can explain any number in my books to my advisor" (1 to 5) | in-product survey | Not recorded yet (no survey built) | Median 4 or higher |
| Support tickets per migration asking where a number comes from | ticket tags | Outside the app | Fewer than 2 per migration |
| Notes after sign-off, and corrections in the first 90 days | advisor notes dated after `signoff`; correction bookings | Partly: notes yes; corrections outside the app | Under 5 % of migrations |

Signed books are not reopened in this product (an advisor note on a signed version is listed, the books stay frozen), so the product manager's "sign-offs reopened" becomes "notes after sign-off".

## Guardrails (must not get worse)

| Guardrail | Recorded? |
|---|---|
| Books still balance after the answers | Not recorded yet as a check over time; the engine's balance check is shown |
| Share of answers the advisor later questions in a note | Partly: notes yes, a link from a note to an answer is not recorded |
| High-amount suggestions accepted in bulk or without opening the source | Partly: bulk versions yes; source opens not recorded yet |
| A role seeing data it should not | The server drops personal fields for the managing director; every `reveal` is recorded. Target: zero incidents |
| Migrations with no activity for 7 days or more before sign-off | Yes, from the times on answer versions and events |
| Hours to configure a new customer | Outside the app. Hypothesis: under one day, with no code change |

Many source opens can mean healthy checking or distrust. Read them together with notes, tickets and the survey, never alone.
