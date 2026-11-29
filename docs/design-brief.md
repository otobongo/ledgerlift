# Design brief: migration review and sign-off

> **Decided after this brief was drafted (2026-11-28, see `docs/decisions.md`):** O1 failed load: one plain line on top of S1, history one click down. O2 queue: grouped by partner, groups ordered by money. O3 bulk accept: yes, blocked for anything that changes VAT or is above a config amount, each bulk action recorded. O4 sign-off: finance lead alone; advisor gets the signed, read-only version. O5 who sees what: finance lead and advisor see personal and bank data masked until opened; managing director overview without personal data, plus questions above a config amount. O6 storage: answers in a JSON file at a config path beside the data, outside the repo, written by the app's local server, nothing in the browser; every save adds a version, undo goes back one version. O8: no extra review step; the unreviewed bookings and approximate matches are listed for the advisor. O9: the advisor can attach a note per figure, which appears in the finance lead's list (what a note on a signed version does is still open). Still open: O7 access (Otobong wants all three options designed: own login, shared read-only link, role switch), O10, O11, and this brief's assumptions, which Otobong is reviewing.

Status: draft for Otobong to approve. Nothing is designed until he does. Written 2026-11-28 from `CLAUDE.md`, `brief/case-study.html`, `brief/README.md`, `docs/data-findings-checklist.md`, `docs/customer-document.md`, `docs/decisions.md`, the approved flow (canvas boards Main, Roles, States, version 3) and the personas' trust lists.

Conventions in this file:
- `[OPEN Ox: ...]` is a product decision Otobong has not made. The designer draws what the line says and does not pick an option. The full list is in section 10.
- `[ASSUMED: ...]` is a choice this brief made so screens can start. Otobong can overrule any of them.
- Figures quoted here are copied from `docs/data-findings-checklist.md`. **The canvas holds no customer figures** (Otobong, 2026-11-28): mockups use the placeholders in section 8.

## 1. Goal, users, platform, done

**Goal.** The finance lead goes from first sign-in to signing off books they can stand behind, and can show anyone where any figure came from. The engine has already run; we design the review on top of its output.

| Role (config id) | Job on this product | Depth | Trust breaks when (personas) |
|---|---|---|---|
| Finance lead (`finance_lead`) | See what arrived, answer the open questions, hand over, sign off | Plain words first, accounting detail one click down | A number that will not open; a guess shown like a fact; a green tick while something loads; totals that move with no reason; an accepted suggestion that changes other things |
| Tax advisor (`tax_advisor`) | Check the books read-only, trace any figure to posting, version, file, row and load | Accounting detail by default | A clean status after a failed load; confidence shown as reassurance; currencies added together; "decided by person" with no name or time |
| Managing director (data calls it `owner`) | Did the move work, does anything need me, how much money is still uncertain | Overview only | "Done" turning into "almost done"; numbers that change between visits; personal data where it should not be |

**Platform.** Desktop web first, designed at 1440 px. Must work at tablet (768 to 1279) and phone (320 to 767) width. Light theme only for this round `[ASSUMED: dark theme left out, see section 10]`.

**Surface mode.** Operate (a working tool), with Read moments (the provenance panel, the signed version). The one thing to remember: *every figure opens.*

**Done for this design round.**
- Every screen in section 2 has a 1440 artboard on the canvas, plus the state and variant artboards listed in section 8.
- Every `[OPEN]` is drawn as the line says (both variants, or neutral), labelled on the artboard.
- No customer figure, name, e-mail or bank number anywhere on the canvas.
- Built only from the tokens in section 4 and shadcn/ui components that exist.
- Otobong has looked at it and either approved it or asked for changes. Checks (unslop quick check) run only if he asks.

## 2. Screen inventory, mapped to the approved flow

Every screen maps to steps on the flow boards. Nothing outside the flow is drawn (for example: no journal export, no search, no settings page; these are not on the flow).

### S0 Sign in
| | |
|---|---|
| Flow step | Main: "Sign in". Lands on What arrived, nothing to set up first |
| Purpose | Get the person in and onto their landing screen |
| Primary action | Continue (or pick a role, see OPEN) |
| Content | Company logo and name from config, one field or one choice, nothing else |
| Roles | All. Landing per role: finance lead S1 (or where they stopped), tax advisor S8, managing director S9 |
| States | Default; error ("That address has no access to these books. Ask your finance lead.") |
| Depends on | `[OPEN O7: access]` Draw two artboards side by side: A, e-mail sign-in; C, role switch for the demo (three roles as a RadioGroup, labels from config). B (shared link) needs no sign-in screen; note it on the artboard |

### S1 What arrived
| | |
|---|---|
| Flow steps | Main: "See what arrived", "Next visit", edge "Still loading, failed or missing". States: the "A load" band and "A file and its figures" band |
| Purpose | Show what loaded, what did not, and how sure the engine is, before any question |
| Primary action | Start questions (returning: Continue questions, which opens the question where they stopped) |
| Key content, top to bottom | 1. One status sentence (plain, start-aligned, 30 px). 2. **What came in**: a Table by record kind (sales invoices, supplier invoices, credit notes, bank transactions, customers, suppliers) with columns Read, Loaded, Not loaded, and a note column naming each gap in words (duplicates removed are counted, not listed; versions kept). 3. **Loads**: the load history as an ordered list, one row per load: kind, status Badge, rows, what it booked, retry link. 4. **Who decided and how sure**: a Table with rows Rule, Model, Approximate match; columns count, confidence band split, "sent to you as questions", "not sent for review". 5. Books balance: one line, debits and credits, opens to postings |
| Roles | Finance lead full. Tax advisor read-only, accounting depth (load ids, failed step, error text verbatim). Managing director does not see this screen |
| States | Loading (Skeleton in the shape of sections 2 to 4, after 200 ms). Load waiting (listed with what it will bring, no figures). Load running (rows read so far, figures in `not-final` style, no tick anywhere). Load failed (Alert in `failed` role: where it stopped, rows read, "booked nothing", retry named). Retried (retry row names the load it redid and that it finished). File missing or unreadable (names the file and what is missing; the affected cells say "Not loaded", never 0). Returning (one line above the status sentence: "You stopped at [QUESTION TITLE]. Continue") |
| Never | KPI tile row, charts, a green "complete" while a load runs or a figure is missing |
| Depends on | `[OPEN O1: failed-load placement]` Draw both: A, the failed load in the status sentence at the top; B, the status sentence says all loads finished and the failed load sits in the Loads list with its Alert. `[OPEN O8: review step for unreviewed bookings]` Draw neutral: the "not sent for review" column is shown and opens, with no review action |

### S2 Questions (the queue)
| | |
|---|---|
| Flow steps | Main: "Work through the questions", "next question", returning. States: "Open" |
| Purpose | All open questions in one ordered list, each with its amount; progress always visible |
| Primary action | Open the first unanswered question (Continue) |
| Key content | Progress line above the list: answered of total, amount still open (both open as figures). Filters: type, partner, "can change VAT" (Select and Checkbox; state in the URL). List rows: question title, type label, partner, amount (right, tabular), suggestion in a few words, status (Open / Answered / Save failed), markers (two questions on one record; from advisor) |
| Layout | At 1440: list and detail side by side (list 440 px fixed, detail fills). Below 1280: list only, a row opens S3 as its own route |
| Roles | Finance lead full. Tax advisor sees open questions inside S8, read-only. Managing director: see S9 |
| States | Loading (row Skeletons). Empty after all answered ("No open questions. Next, check the books before hand-over." with button Check before hand-over). Filter with no results ("No questions match these filters." Clear filters). Partial: a load still running puts a `not-final` line above the list. Next visit: the row where they stopped is selected |
| Depends on | `[OPEN O2: order]` Draw two artboards: a flat list (fits A, most money first) and a grouped list with group headers (fits B by partner and C by type; draw B). The Sort control lists all three options. `[OPEN O3: bulk accept]` Draw A as the default artboard (no checkboxes) and B as its own artboard: row checkboxes, a bar "Accept [COUNT] suggestions", rows that change VAT or are above the config amount show a disabled Checkbox with the reason in text. `[OPEN O9: advisor sends a question back]` Draw the "From advisor" marker on one row, labelled as depending on O9 |

### S3 Answer one question
| | |
|---|---|
| Flow steps | Main: "Answer one question", edge "Answer touches another question". States: the "An answer to a question" band |
| Purpose | Decide one question with the suggestion, the amount and the records it touches, and see what the answer changes before saving |
| Primary action | Save and next |
| Key content, top to bottom | Title as question (h1 of the detail), type label, amount. **Suggestion**: the option and why, in plain words. If the engine gave no reason: "The engine gave no reason for this suggestion." If no suggestion: "No suggestion. Pick the option that matches what happened." **Options**: RadioGroup, each option one line plus a short consequence. **What this changes**: shown as soon as an option is picked, before saving: account from and to, posting lines affected (old value struck through, new value in `changed` role), VAT ("No VAT change" or the VAT amount). **Records it touches**: invoices, transactions, partners as rows; every amount and id opens S4 |
| Roles | Finance lead only. Tax advisor sees the same question read-only from S8 (no options, no Save) |
| States | Option picked (preview shown, nothing saved). Saving (Save button keeps its width and shows a spinner; nothing else changes). Saved (counts in S2 update; the changed figure shows the `changed` marker where it lives; announce "Saved. [COUNT] open." via role=status; no success toast). Save failed (answer stays selected; inline Alert in `failed` role with Retry; row stays Open). Touches another question (inline Alert in `attention` role above Save, naming the other question with a link; Save still allowed). No amount on the question ("No amount on this question", never 0) |
| Depends on | `[OPEN O6: storage and undo]` Draw the saved state twice: A, "Saved in this browser. You can change it until sign-off." with Change answer; B, "Saved by [ROLE] on [DATE] at [TIME]" with Change answer that adds a version, and a small Versions list. `[OPEN O3]` B variant shows "Answer one at a time" note on VAT or large-amount questions |

### S4 Where a number came from (provenance panel)
| | |
|---|---|
| Flow step | Main: "Where a number came from" (opens from every number on every screen). States: "Figure shown", "Its source", "Does not match the old system" |
| Purpose | Any figure opens to its source: export file, row and load; versions; postings; who decided and how sure |
| Primary action | None. It is a reading surface. Secondary: Show accounting detail (Collapsible), Back (Breadcrumb inside the panel), Close |
| Container | shadcn Sheet from the right, 560 px at desktop, full width below 768. Drilling deeper stays in the same Sheet with a Breadcrumb; never a Sheet on a Sheet. URL holds the trace (`?trace=<kind>:<id>`) so a figure is linkable and Back works |
| Key content | See section 5 for the two layers. For a total or count: plain sentence, then **Made of** (a Table of the records, with a sum row that equals the figure), then **Leaves out** when a gap is known (for example a receivables total that leaves out open credit notes). For a record: who decided and how sure, where it came from, versions (booked version and latest marked), postings, exchange rate and rate date with the rule text for foreign currency |
| Roles | All three; depth by role (section 5). Masked fields per `[OPEN O5]` |
| States | Loading (Skeleton in panel). Not in the data: a figure with no listable records (for example duplicates removed) opens to a sentence saying the engine counted them and did not list them. File missing (names the file). Record has two versions where the booked one is not the latest: both shown, booked marked, `[OPEN O10: which version counts]` |
| Depends on | `[OPEN O5: masking]` Draw the partner bank field as `[IBAN, masked]` with a label "Visible to: [ROLES]" and note both options. `[OPEN O6]` "Decided by" shows Rule, Model or Approximate match; a person row appears only under B |

### S5 Hand-over (check, hand over, status)
| | |
|---|---|
| Flow steps | Main: "Check before hand-over", "Hand over to the tax advisor", edges "Not ready", "Advisor has not opened it", "Changed since hand-over". States: "Not ready", "Ready", "Handed over" |
| Purpose | One page that says whether the books can go to the advisor, sends them, then shows what happened |
| Primary action | Hand over to advisor (disabled while blocked, with the reason in text beside it) |
| Key content | **Check** list (a Table, not ticks in cards): books balance; loads finished; bank transactions matched and unmatched; questions answered and open, with amount open. Each line has a status (`verified`, `attention` or `failed` role with icon and word) and opens S4. **What goes to the advisor**: books, trail, open questions by amount. After hand-over: status line "Handed over on [DATE]. Not opened yet" or "Opened on [DATE]", with Send access again |
| Roles | Finance lead only |
| States | Not ready (blocker named and linked: a load not finished, books not balancing). Ready (open questions listed with amounts; handing over with open questions is allowed, they go with the books). Handed over, not opened. Opened. Changed since hand-over (list of answers changed after the advisor got the books, each linked) |
| Depends on | `[OPEN O7]` "Send access again" wording differs by access type; draw A and note B/C. `[OPEN O8]` Draw neutral: a Check line "Engine decisions not sent for review" that opens S4, no review action |

### S6 Sign off
| | |
|---|---|
| Flow steps | Main: "Sign off", edge "Changed since hand-over" (sign-off lists those first). Roles: "Sign off", "Advisor accepts", "Returned" |
| Purpose | The finance lead confirms the books are complete as far as they know |
| Primary action | Sign off books, then a Dialog (short, irreversible decision): one sentence of what signing means, the changes since hand-over, a Checkbox "I confirm the books are complete as far as I know", buttons Sign off books and Cancel |
| Roles | Finance lead signs. Others see the result in S7, S8, S9 |
| States | Changes since hand-over present (listed first, each opens). No changes. Returned by advisor (only under O4 B): an Alert with the advisor's reason, sign-off open again |
| Depends on | `[OPEN O4: what sign-off means]` Draw both: A, signed and done; B, "Signed. Waiting for the advisor to accept", then Accepted or Returned |

### S7 Signed version
| | |
|---|---|
| Flow steps | Main: "Signed version", edge "Change after sign-off". States: "Signed", "Changed after sign-off" |
| Purpose | What was signed stays readable exactly as it was |
| Primary action | Change after sign-off (finance lead only), which opens a new version |
| Key content | Signed on, by role; what was still open, with amounts; the books as signed (same sections as S5 Check, read-only). After a change: a version Select (Signed version, Current) and a difference list in the `changed` role |
| Roles | All three can read it. Only the finance lead can start a change |
| Depends on | `[OPEN O4]` B adds "Accepted by advisor on [DATE]". `[OPEN O6]` A has no named person; B shows name and time |

### S8 Tax advisor: the hand-over, read-only
| | |
|---|---|
| Flow steps | Roles: "Opens the hand-over", "Trace a figure", "Advisor accepts", "Returned" |
| Purpose | Check the books and trace any figure without changing anything |
| Primary action | None by default (read-only). Under O4 B: Accept books, or Return with reason |
| Key content | Header: handed over by role on date, read-only Badge. **Books**: balance check, posting totals. **Open questions by amount**, with a "Can change VAT" filter and marker. **Engine decisions not sent for review** (see O8). **Load history**, including the failed load with the error text verbatim. Every figure opens S4 at accounting depth |
| States | Loading; nothing handed over yet ("The finance lead has not handed the books over yet."); handed over; changed since hand-over (difference list); signed |
| Depends on | `[OPEN O4]` accept/return buttons only in B; draw both. `[OPEN O9]` Draw a secondary "Ask the finance lead" button on a question row, labelled as depending on O9. `[OPEN O5]` masking. `[OPEN O8]` A: a list the finance lead reviewed; B: the list with how sure each one is. Draw neutral B-shaped list without review status |

### S9 Managing director: overview
| | |
|---|---|
| Flow steps | Roles: "Opens the overview", "Signed version" |
| Purpose | Did the move work, what is left, money behind open questions |
| Primary action | Open signed version (when there is one); otherwise none |
| Key content | One status word and one sentence (Not yet / Signed, wording from config). What is left: open questions and money behind them. Advisor: handed over, opened, accepted. Five lines at most, then the details below a Separator. Figures open S4 at plain depth |
| Roles | Managing director (label from config) |
| States | Not handed over; handed over; signed; changed after sign-off |
| Depends on | `[OPEN O5: how much the managing director sees]` Draw both: A, overview only; B, overview plus a read-only list of questions above the config amount. `[OPEN O1]` whether the failed load appears here: draw one line "One load failed and was redone; nothing was booked from it" as removable |

## 3. Navigation and information architecture

| Role | Destinations (shadcn Sidebar) | Landing |
|---|---|---|
| Finance lead | What arrived · Questions (open count Badge) · Hand-over (status word: Not ready, Ready, Handed over, Signed) | S1, or where they stopped |
| Tax advisor | Hand-over · What arrived (both read-only) | S8 |
| Managing director | No sidebar. One page with the company header | S9 |

- **Pattern:** shadcn `Sidebar` (Material 3 navigation drawer at expanded width, rail at medium). At 1440 expanded (256 px); 768 to 1279 collapsed to icons (`collapsible="icon"`) with Tooltips; below 768 it opens as a Sheet from a `SidebarTrigger`. Content header: `SidebarTrigger` and `Breadcrumb`. Sidebar footer: signed-in role and, under `[OPEN O7]` C, the role switch.
- **Why:** the journey has three stages a person leaves and comes back to over several sittings. The sidebar shows each stage's live status (open count, Not ready, Signed) on every screen, so it doubles as the progress indicator, and the queue's list-and-detail layout keeps its full width.
- **Rejected: a step-by-step wizard** (Arrive, Decide, Hand over as numbered steps). It forces one order, hides the other stages, and fights "leave at any point, come back where you stopped". The order is suggested by the primary button on each screen instead.
- Routes: `/arrived`, `/questions`, `/questions/:id`, `/handover`, `/versions/:n`, `/overview`; `?trace=` opens S4 on any route. Filters and sort live in the URL. `aria-current` on the active item.

## 4. Design system on shadcn/ui, stone theme

> **Moved to GInspired on 2026-11-29.** The look moved from shadcn/ui stone to Otobong's design system GInspired (vendored in `vendor/ginspired/`, version `1795612407-1cb9`). Structure, behaviour, copy and tests did not change. The rest of this section is kept as history. Overrides are logged in `src/ginspired.custom.css`.
>
> | Role | GInspired token | Value |
> | --- | --- | --- |
> | `--background`, `--card` | `gi-color-surface` | #FFFFFF |
> | `--foreground` | `gi-color-on-surface` | #1F1F1F (16.48:1 on surface) |
> | `--muted`, `--sidebar` | `gi-color-surface-container` | #F0F4F9 |
> | `--muted-foreground` | `gi-color-on-surface-variant` | #444746 (9.39:1 on surface, 8.51:1 on muted) |
> | `--accent` | `gi-color-surface-container-high` | #E9EEF6 |
> | `--popover` | `gi-color-surface-container` | #F0F4F9 |
> | `--primary`, `--ring` | `gi-color-primary`, or the customer's `brand.primary` | #0B57D0 (6.39:1 on surface) |
> | `--primary-foreground` | `gi-color-on-primary` | #FFFFFF |
> | `--secondary`, `--sidebar-accent` | `gi-color-primary-container` | #D3E3FD, text #041E49 (12.57:1) |
> | `--destructive` | `gi-color-error` | #B3261E (white on it 6.54:1) |
> | `--border`, `--sidebar-border` | `gi-color-outline-variant` | #C4C7C5 (decorative only) |
> | `--input` | `gi-color-outline` | #747775 (4.53:1 on surface, 3:1 needed for an edge) |
> | failed | text `on-error-container` on `error-container`, icon `error` | #8C1D18 on #F9DEDC 7.17:1; icon #B3261E 5.14:1 |
> | attention | text `warning` on `warning-container`, icon `warning` | #7C5800 on #FFDEA8 5.00:1 |
> | verified | text and icon `success` on `success-container` | #146C2E on #C4EED0 5.13:1 |
> | changed | text `on-info-container` on `info-container`, icon `info` | #0040A1 on #DAE2FF 7.25:1; icon #0856CF 5.03:1 |
> | not final | text `on-surface-variant`, edge `outline` | #444746 / #747775 |
>
> Every status text also passes on white (6.5:1 to 9.1:1) and on the surface-container tone (5.8:1 to 8.3:1). Each state still shows icon and word. Edges of status banners equal their fill: GInspired separates by tone, not by line.
>
> **Type.** GInspired names Google Sans, which its stylesheet loads from Google's servers. The app makes no external calls, so the font is self-hosted from npm: `@fontsource-variable/google-sans-flex` 5.3.2 (SIL Open Font License 1.1, same family, has tabular figures) for text, and `@fontsource-variable/google-sans-code` 5.3.2 (OFL 1.1) for ids, in place of IBM Plex. Roles map to Tailwind sizes: caption 12 (`text-xs`), small and label 14 (`text-sm`, the body of this dense app), body 16 (`text-base`), lead 18 (`text-lg`), subtitle 22 (`text-2xl`, page titles; GInspired's title role at 36 px is too large for a work pane). Weights are 400 and 500; "semibold" resolves to 500. No shadows; corners by role (pill buttons, 16 cards, 28 dialogs, 12 fields).


Base: shadcn/ui stone (Otobong's decision). The overrides below exist because the stock values fail a rule; they are not taste.

### Type
| Role token | Size / line height | Weight | Use |
|---|---|---|---|
| `status` | 30 / 36, tracking -0.02em | 600 | The one status sentence on S1 and S9 only |
| `title` | 24 / 32, tracking -0.01em | 600 | Page h1 |
| `section` | 18 / 26 | 600 | h2 |
| `prose` | 16 / 24 | 400 | Plain-words explanations, max 65ch |
| `body` | 14 / 20 | 400, 500 for emphasis | Tables, lists, controls |
| `id` | 13 / 20, mono | 400 | Invoice numbers, account numbers, file names, rows, load ids |
| `label` | 12 / 16 | 500 | Column headers, Badges, field labels |

- Family: **IBM Plex Sans** (400, 500, 600) and **IBM Plex Mono** (400), self-hosted WOFF2 (no CDN). Reason: the product is numbers; Plex has true tabular figures, clear 1/l/I and 0/O, full German character set, OFL licence. `[ASSUMED: font choice, replaces shadcn's default]`
- `font-variant-numeric: tabular-nums` on every figure, everywhere. Sentence case everywhere; no uppercase labels, no eyebrows.

### Spacing, grid, widths
- 4 px base. Scale: 4, 8, 12, 16, 24, 32, 48, 64. Tiers: 4 to 12 inside a group, 24 to 32 between groups, 48 between page sections. Space above a heading 1.5x to 2x the space below.
- 1440: sidebar 256, content padding 32, 12-column grid, 24 gutter. Content max 1120 except S2 (list 440 + detail fill) and tables (fill). Prose capped at 65ch.
- 768 to 1279: icon rail 48, padding 24, 8 columns. Below 768: 16 margin, 4 columns, tables turn into stacked rows (label left, value right) with one divider per row.
- Density: table rows 40 px desktop, 48 px at touch widths.

### Color roles (light), all measured
| Role | shadcn variable or new token | Value | Contrast |
|---|---|---|---|
| Background | `--background` | #ffffff | |
| Text | `--foreground` | stone-950 #0c0a09 | 19.8:1 |
| Muted surface | `--muted`, `--secondary` | stone-100 #f5f5f4 | |
| Muted text | `--muted-foreground` | **stone-600 #57534e** (stock stone-500 is 4.4:1 on muted, fails) | 7.6 on white, 7.0 on muted |
| Divider | `--border` | stone-200 #e7e5e4 | decorative only |
| Input and control edge | `--input` | **stone-500 #78716c** (stock stone-200 fails 3:1) | 4.8:1 |
| Focus ring | `--ring` | **stone-700 #44403c**, 2 px solid, 2 px offset (stock stone-400 is 2.5:1, fails) | 10.3:1 |
| Primary action | `--primary` / `--primary-foreground` | config `brand.primary`, default stone-900 #1c1917 / stone-50 #fafaf9 | 16.7:1 default; config is rejected at start-up below 4.5:1 |
| Destructive | `--destructive` | red-600 #dc2626, white text | 4.8:1 |
| `failed` | text / surface / edge / icon | #991b1b / #fef2f2 / #fecaca / #b91c1c | 7.6 / icon 5.9 |
| `attention` (needs a look, below review line, touches another question) | same four | #92400e / #fffbeb / #fde68a / #b45309 | 6.8 / icon 4.8 |
| `verified` (finished load, books balance, ready, signed) | same four | #166534 / #f0fdf4 / #bbf7d0 / #15803d | 6.8 / icon 4.8 |
| `changed` (since hand-over, new version, preview of an answer) | same four | #1e40af / #eff6ff / #bfdbfe / #1d4ed8 | 8.0 / icon 6.2 |
| `not-final` (running load) | text + 1 px dashed edge | #57534e + #78716c | 7.6 / 4.8 |

Rules for these roles:
- Every role pairs with an icon and a word. Color is never the only signal.
- **Green only for things checked:** a finished load, books that balance, ready, signed. Never for confidence, never for "answered".
- **Decided by** (Rule, Model, Approximate match; Person only under O6 B) and **open/answered** are neutral: outline Badge plus icon. They are categories, not states.
- **Confidence** has no color of its own. Shown as the engine's value plus a band word from config ("[CONFIDENCE], fairly sure"), with an optional 48 px neutral bar that marks the review line. Values below the line use `attention`. One confidence for a whole ledger is never shown.
- Negative amounts are not red: a credit note is normal. A minus sign carries it.

### Radius, elevation, icons, motion
- Radius (`--radius: 0.5rem`): 4 px Badges and Checkboxes, 6 px Buttons, inputs, Select; 8 px Cards, Popovers, Dialog, table containers; full only for the count Badge. Sheet: 0 on its screen edge. Inner radius = outer minus padding.
- Elevation: resting surfaces flat with a 1 px `--border`, no shadow. Popover, DropdownMenu, Tooltip: one small shadow. Sheet and Dialog: one large shadow over a plain stone-950 scrim at 40%. No blur.
- Icons: lucide only, 16 px in text and tables, 20 px in the sidebar, stroke 1.75, `aria-hidden` when next to a word. Fixed meanings: Rule `ListChecks`, Model `Cpu`, Approximate match `EqualApproximately`, Person `UserCheck`, failed `CircleX`, attention `TriangleAlert`, verified `CircleCheck`, changed `GitCompare`, not final `LoaderCircle` (static), not in the data `CircleDashed`, from advisor `MessageSquare`. No sparkles, no icon tiles.
- Motion: Sheet in 200 ms ease-out, out 150 ms; Collapsible 150 ms; nothing else animates. No count-ups when figures change. Reduced motion: 150 ms crossfade.

### Data tables (shadcn Table)
- Text start-aligned; numbers and amounts end-aligned, tabular; ids in `id` mono, never truncated.
- Amount format: ISO code then number, `EUR #,###.##`, negatives as `EUR -#,###.##` (minus before the number, as the findings file prints them). Grouping and decimal marks from config locale. A column with one currency puts the code in the header; mixed columns show it per cell. EUR and USD are never summed together.
- Missing value: the words "Not in the data" (or "No amount", "No suggestion"), never 0, never a dash.
- Long text (partner names, descriptions): one line with ellipsis in tables, full text in S4 and on hover via `title`; wraps everywhere else. Test with a 60-character name.
- Header row `label` style in `--muted-foreground`, sticky; sortable headers are buttons with `aria-sort`. Totals row 600 weight with a stone-300 top rule. One divider per row, no zebra.

### "Open any number": one behaviour everywhere
- Every figure (count, amount, rate, confidence, id) is a `<button>` styled as the figure with a 1 px dotted underline (offset 3 px). Hover: solid underline and stone-100 background. Focus: the ring. Accessible name: "Open source of [label]".
- Click or Enter opens S4 for that figure. Esc closes and returns focus to the figure.
- A figure with no listable records still opens and says why (never a dead click). A figure from a running load opens with "Not final" at the top.

## 5. Two layers of depth, one set of numbers

| | Finance lead (plain, default) | Tax advisor (accounting, default) |
|---|---|---|
| Who decided | "A model chose this account. It was fairly sure ([CONFIDENCE]), above the review line, so it did not become a question." | `decided_by: model`, confidence [CONFIDENCE], review line 0.80, model inputs as stated by the engine |
| Where from | "Row [ROW] of [FILE NAME], read in [LOAD ID]." | file, row, load as ids; booked version and latest version |
| What it booked | "Booked to [ACCOUNT NAME]." | Posting lines: account no., account name, debit, credit, sum row |
| Foreign currency | "Booked in EUR at the rate of [DATE]." | rate, rate date, rule text verbatim, original and booked amount |

- **One component, two depths.** S4 always renders both; the plain sentences sit on top and the accounting block sits in a Collapsible ("Show accounting detail") below. The role's default comes from config: finance lead and managing director collapsed, tax advisor expanded (and the plain block shrinks to one line). The finance lead can always expand.
- **No second set of numbers.** Every number in a sentence is a slot filled from the same record field the table shows. The sentence templates live in config vocabulary; they never compute. Build note for later: a test asserts the numbers in each sentence equal the fields below.
- Engine words (`model`, `fuzzy_reference`, `rule`) appear only in the accounting block. Plain labels come from config (Model, Approximate match, Rule).

## 6. What comes from `customers/<id>/config.json`

| Config area | Examples on screen |
|---|---|
| Company | name, short name, logo (local file), `brand.primary` |
| Locale | number grouping, decimal mark, date format |
| Roles | role ids from the data mapped to labels (data `owner` shown as "Managing director"), which screens each sees, landing screen, default depth |
| Vocabulary | record kinds (invoice, supplier invoice, credit note, customer, supplier), decided-by labels, question type labels and their one-line plain explanation, status words (Not ready, Handed over, Signed), every button and heading |
| Thresholds | review line (0.80 in this data), confidence bands and their words, amount above which a question counts as large `[OPEN O3, O5]` |
| Ranking | order weights `[OPEN O2]` |
| Visibility | masked fields per role `[OPEN O5]` |
| Data | path to the engine output (read from `DATA_DIR`) |

How designers mark it: write the default English words on the mockup so it reads naturally, and give each config-driven string a numbered callout outside the artboard frame that names the key (for example `vocabulary.roles.owner`). Logo and company name use the `[COMPANY NAME]` placeholder and a neutral logo slot. One legend artboard lists every key used. The words "tool", "wholesaler" and the customer's name appear on no artboard.

## 7. Accessibility floor

- WCAG 2.2 AA. Contrast as measured in section 4. Targets 24 px minimum with 8 px gaps on desktop, 44 px at touch widths.
- One h1 per route; headings in order; skip link; `main` landmark; page title per route; focus moves to the h1 on route change.
- Focus: 2 px stone-700 ring, 2 px offset, on every interactive element, including figure buttons and table rows.
- **Keyboard path for the queue (S2 and S3):**
  1. Tab into the list; Arrow Up and Down move between rows; Enter opens the question.
  2. Focus lands on the question title. Tab reaches the options (RadioGroup, arrows change the pick), then "What this changes", then Save and next.
  3. Ctrl or Cmd + Enter saves and moves to the next open question; focus goes to its title; the result is announced via `role=status`.
  4. Any figure: Enter opens S4; Esc closes it and returns focus.
  - No single-key shortcuts.
- Dialog (S6) and Sheet (S4, mobile sidebar): focus trapped, Esc closes, focus returns to the trigger.
- Disabled actions (Hand over while blocked, bulk-blocked rows) always carry the reason as visible text.
- Status changes (saved, save failed, load finished) announced; errors stay until dismissed.

## 8. Canvas plan

Claude design canvas, one artboard per screen, PAGE format, 1440 wide, `expand: fill`. Order follows the flow. Variant pairs sit side by side with the `[OPEN]` label on the frame.

| # | Artboard | Notes |
|---|---|---|
| 0 | Foundations | Type ramp, color roles with their icon and word, radius, the figure-button in all states, Badges, one table sample. Config legend |
| 1a, 1b | S0 Sign in: A e-mail / C role switch | O7 |
| 2a, 2b | S1 What arrived: failed load on top / one layer down | O1 |
| 3 | S1 while a load runs, with one file missing | not-final, missing |
| 4 | S1 returning visit | "Continue" line |
| 5a, 5b | S2 + S3 at 1440: flat list / grouped by partner | O2; S3 shows option picked and the preview |
| 6 | S2 bulk accept variant | O3 B |
| 7 | S3 states strip: saving, saved (O6 A and B), save failed, touches another question | |
| 8 | S2 empty: all answered | |
| 9a, 9b | S4 the same figure: plain depth / accounting depth | proves one set of numbers |
| 10 | S4 for a total: Made of, Leaves out, and a "not in the data" figure | |
| 11 | S5 Not ready / Ready | |
| 12 | S5 Handed over, not opened, with changes since hand-over | |
| 13a, 13b | S6 Sign off with the Dialog: A alone / B waiting for advisor | O4 |
| 14 | S7 Signed version, and changed after sign-off | |
| 15 | S8 Tax advisor hand-over | O4, O5, O8, O9 marked |
| 16a, 16b | S9 overview: A / B | O5 |
| 17 | Phone, 390 wide: S1 and S3 | stacked rows, Sheet sidebar |
| 18 | Tablet, 834 wide: S2 | icon rail, list then route |

**Placeholders (no customer figures on the canvas):** `[COUNT]`, `[EUR AMOUNT]`, `[USD AMOUNT]`, `[RATE]`, `[CONFIDENCE]`, `[DATE]`, `[TIME]`, `[ACCOUNT NO]`, `[ACCOUNT NAME]`, `[INVOICE NO]`, `[FILE NAME]`, `[ROW]`, `[LOAD ID]`, `[COMPANY NAME]`, `[PERSON]`, `[ROLE]`, `[IBAN, masked]`, partners as `Customer 001`, `Supplier 001`. Use placeholders of realistic length (for example `Customer 001 with a long registered name`). Label any example table "Sample layout, no customer data".

## 9. Guide pack for the screen builders

Load before starting, once, and nothing else:
- `unslop` web cards: `guide/layout.md`, `guide/typography.md`, `guide/color.md`, `guide/interaction.md`, `guide/copy.md`. Add `guide/code.md` when building in code. Open a rule in `references/` only by its ID when a card line is not enough. Do not load `nativefit`.
- Foundations line: shadcn/ui stone and this brief decide first; Material 3 is the reference for web structure where both leave a gap; the unslop cards fill the rest.
- Follow, without re-deciding: section 3 (navigation), section 4 (type, spacing, grid, color roles, radius, elevation, icons, motion, tables, figure button), section 5 (depth), section 6 (config marking), section 7 (keyboard and focus), section 8 (placeholders).
- Copy in Otobong's voice: plain, concrete, sentence case. No em or en dashes. None of: leverage, spearhead, orchestrate, foster, empower, transformative, cutting-edge, seamless, "deep dive". No "it's not X, it's Y". No "Oops", no exclamation marks, no "successfully". Buttons are verb plus object: Start questions, Save and next, Hand over to advisor, Sign off books, Send access again, Show accounting detail.
- Deliberate choices a reviewer might flag (do not "fix" them): the shadcn stone base (Otobong's decision; COL-19, CODE-01), the near-black default primary, ticks reserved for checked things, negative amounts not in red, no charts on any screen.
- Never: KPI tile rows, cards inside cards, colored side stripes, a green tick while anything loads, a figure that does not open, a modal for anything except S6.

## 10. Open questions for Otobong

Product decisions from `docs/decisions.md` (Open), with the screens each blocks:

| Id | Question | Options from the flow | Blocks |
|---|---|---|---|
| O1 | Where does the failed-load story sit? | A on S1 in one sentence at the top; B one layer down | S1, S9 |
| O2 | In what order do the open questions come? | A most money first; B by partner, then money; C by type, rounding last | S2 |
| O3 | Bulk accept? | A no, one at a time; B yes, except where VAT or a large amount is involved | S2, S3, config |
| O4 | What does sign-off mean? | A finance lead alone; B finance lead signs, advisor accepts or returns | S6, S7, S8, S9 |
| O5 | Who sees bank details, names, e-mails; how much the managing director sees | Masking: A finance lead only, B finance lead and advisor. MD: A overview only, B plus questions above a config amount | S4, S8, S9 |
| O6 | Where are answers saved, can they be changed? | A in this browser, changeable until sign-off; B on the server with name and time, a change adds a version | S3, S4, S7 |
| O7 | How do the advisor and managing director get access? | A own login; B shared read-only link; C role switch for the demo | S0, S5, sidebar |
| O8 | Own review step for model bookings at or above the review line and approximate matches never sent for review? | A review step before hand-over; B listed for the advisor with how sure each one is | S1, S5, S8 |
| O9 | Can the advisor send a question back? | A yes, it lands in the finance lead's list; B settled outside the product | S2, S8 |
| O10 | Which invoice version counts when the booked one is not the latest? (raised by the findings, not on the flow) | not yet framed | S4 |
| O11 | What is config versus code? (format decided) | this brief assumes section 6 | all |

Assumptions this brief made, for Otobong to confirm or overrule:
1. IBM Plex Sans and Plex Mono, self-hosted, instead of shadcn's default face.
2. Light theme only this round; dark theme goes to `docs/left-out.md` if Otobong agrees.
3. Overrides to stone: muted text stone-600, input edge stone-500, focus ring stone-700 (each fixes a measured AA failure).
4. `brand.primary` from config drives buttons and focus; start-up rejects a color under 4.5:1 and falls back to stone-900.
5. Sidebar navigation; the wizard was rejected.
6. S4 is a modal Sheet with in-panel Breadcrumb, not a separate page.
7. Sign-off confirmation is the only Dialog in the product.
8. The data's `owner` role is labelled "Managing director" through config.
9. Amounts shown as `EUR #,###.##` with locale from config; no red negatives.
10. Not drawn because the flow does not have them: journal or CSV export for the advisor, search, settings, notifications. If Otobong wants any, the flow changes first.
11. "Overdue" has no single reference date in the data, so no screen computes or sorts by overdue; the status is shown as the engine gave it.
