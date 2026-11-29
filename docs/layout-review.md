# Layout review: shell, spacing and page template

Date: 2026-11-29. Report only: no code was changed.
Method: the running app at 1440 x 900 on the scrubbed sample data, walked as Finance Lead (sample), Tax Advisor (sample) and Owner (sample). Measurements come from computed styles and element boxes in the browser, not from screenshots. Nothing was saved, accepted, handed over or signed. Not checked: widths below 1440 (icon rail, phone), dark mode.

Reference: Otobong's two console screenshots, used for layout structure only (full-width top bar, company name top left, user switch top right, grouped sidebar below the bar, one content width, title row with the primary action on the right, filter chips, quiet tables).

Tokens used below are GInspired's (`vendor/ginspired/tokens.json`): spacing 4, 8, 12, 16, 24, 32, 48, 64; `gi-size-bar` 64; `gi-size-control-sm` 36; `gi-size-target-web` 44; `gi-layout-content-max` 1200; desktop page margin `gi-space-48`; table cell side padding `gi-space-16`; card padding `gi-space-24`.

## 1. Current state in one paragraph

There are two shells. Finance lead and tax advisor get a shadcn sidebar (256 px, full window height) with a short company name in a 40 px sidebar header, the nav items, and the user switch as a dropdown in the sidebar footer (bottom left). The content side has its own 56 px header with a sidebar toggle and a breadcrumb ("company name > page"). The owner gets no sidebar: a full-width 56 px header with the breadcrumb on the left and a plain underlined "Switch user" text on the right that opens a different control (a details popover with radio buttons). The sign-in page uses the owner's header but shows no switch there. So the company name, the user switch and the left edge of the content all move depending on role.

## 2. Header and shell

| Where | Element | Measured | Problem |
|---|---|---|---|
| All signed-in pages | Top header | 56 px tall (`h-14`), padding 0 16, transparent background, not sticky | GInspired bar is 64 px (`gi-size-bar`). It scrolls away with the page, so the switch and the company name are gone on long pages (What arrived is 2007 px, Questions 4337 px). Transparent over the tonal canvas, so it reads as part of the page, not as a bar. |
| Finance lead, tax advisor | Header | starts at x 256, width 1169 | Not full width: it sits beside the sidebar, not above it. Reference wants it across the whole window. |
| Finance lead, tax advisor | Sidebar header | 40 px tall, padding 8, 16 px / 500, short name ("Nordlicht" style short name) | Second copy of the company name, in a different form (short vs full) and a different height (40 vs 56). Its text centre is 8 px above the header's text centre, so the two top bands do not line up. |
| Finance lead, tax advisor | Breadcrumb first item | a plain span, not a link | On the owner and sign-in pages the same item is a link to sign-in. Same text, two behaviours. |
| Owner | Breadcrumb | starts at x 16; page content starts at x 73 | Header text and page content have different left edges. |
| Sign-in | Company name | in the header and again as the first line of the page header | Shown twice on one screen. |
| Finance lead, tax advisor | User switch | sidebar footer, 48 px, name and role on two lines, chevrons, menu opens upward | Bottom left. |
| Owner | User switch | header right, 89 x 28 px, underlined 14 px text "Switch user", a `<details>` popover with radio buttons | Different place, different look, different component, and it does not show who is signed in. 28 px tall, under the 36 px control height. |
| Sign-in | User switch | none in the header; the radio list is the page itself | Fine as a page, but the header differs from every other page. |
| Finance lead, tax advisor | Sidebar toggle | 28 x 28 px | Passes the 24 px minimum, under the 36 px control height used elsewhere. |
| Finance lead, tax advisor | Landmarks | two `<main>` elements: shadcn `SidebarInset` renders `<main>`, and Shell puts `<main id="main">` inside it | Nested main landmarks. Screen readers announce two mains. |
| Sidebar vs canvas | Background | sidebar `surface-container` #F0F4F9 (blue grey); content canvas `surface-container-low` #F4F3FA (lavender) | Two different near-white tints meet at a hairline. Reads as a slight colour mismatch rather than a deliberate step. |
| All pages | Scrollbar | content width 1169 on long pages, 1184 on short ones (Signed version, advisor before hand-over) | The page jumps 15 px sideways when moving between a long and a short page. |
| Sidebar items | Items | 44 px pills, 4 px apart, icons 20 px, status word on the right | Good. No group labels, no chevrons. The questions count badge sits outside the button (fine). |
| Advisor sidebar | Order | Hand-over, then What arrived | Per brief section 3; fine. The advisor's page is also called "Hand-over", the same word as the finance lead's different page. |

## 3. Padding and spacing

### Page padding and width

| Page | Content left edge | Content width | Source |
|---|---|---|---|
| What arrived, Questions, Hand-over, Sign off (finance lead) | 288 (sidebar 256 + 32) | 1105 | `main p-8`, `.page` max 1280 |
| Signed version, advisor pages | 288 | 1120 (no scrollbar) | same |
| Overview (owner) | 73 | 1280 (centred) | same, no sidebar |
| Sign-in | 432 | 576 (centred column) | screen's own width |

Problems: page padding is 32, GInspired's desktop page margin is 48. Max width is 1280 in `ginspired.custom.css`, GInspired's `gi-layout-content-max` is 1200, and the design brief said 1120. Three different numbers for one thing. The left edge of the title moves between 288, 73 and 432 depending on role and page.

### Gap from page title to first block, and between blocks

| Page | Title to first block | Between blocks | Problem |
|---|---|---|---|
| What arrived | 24 | 24 | consistent |
| Hand-over | 24 | 24 | consistent |
| Overview | 24 | 24 | consistent |
| Sign off | 48 (`gap-12`), title group uses `gap-3` (12) | 48 | Twice the gap of every other page. |
| Sign-in | 40 (`gap-10`) | 40 | 40 is on the slide scale only ("Web and apps: not used"). |
| Questions | no page title row | list and detail columns 32 apart (`gap-8`) | 32 here, 24 between cards everywhere else. |
| Signed version (empty) | 12 | 12 | Bare text and a link on the canvas, no surface. |
| Advisor hand-over (not handed over yet) | 12 | n/a | Bare paragraph on the canvas, 587 px wide, no surface. Every other state sits in a white card. |

### Cards

All cards (`.surface`) measure padding 24, radius 16, hairline edge. No cards inside cards on any page walked (checked by selector on every page and in the source panel). Two-column card grids on What arrived and Hand-over are 721 + 24 + 360: consistent.

The source panel (S4 sheet) uses padding 16 (header 16, body 0 16 32), not the 24 used by cards and dialogs. Its close button is 16 x 16 px, under the 24 px minimum target.

### Tables

| Page, table | Header row | Cell padding (top/side) | Body row height |
|---|---|---|---|
| Sign-in, users | 40 | 8 / 12 | 40 |
| What arrived, what came in | 40 | 8 / 12 | 58 (two-line cells) |
| What arrived, who decided | 40 | 8 / 12 | 44 |
| Question detail, records | 40 | 8 / 12 | 40 |
| Hand-over, check table | 40 | 10 / 12 | 44 |
| Overview, what needs you | 40 | 10 / 12 | 41 |
| Overview, details | 40 | 6 / 12 | 36 |
| Positions tables (source code) | 40 | 6 / 12 (`py-1.5`) | about 36 |
| Source panel table | 40 | 8 / 12 | 40 |

Problems: the base `TableCell` in `src/components/ui/table.tsx` is `px-3 py-2.5` (12 and 10), and screens override it to 6, 8 or 10. Side padding 12 everywhere, where GInspired names 16 for table cells. 10 and 6 are off the 4 and 8 scale. Row height varies from 36 to 44 for single-line rows. Header style is consistent and already quiet (13 px, 500, on-surface-variant).

### Controls

| Where | Element | Measured | Problem |
|---|---|---|---|
| Questions list | Filters: native selects "All types", "Group" and a popover "All partners" | 32 px tall, 12 px text, radius 12 (field shape) | GInspired filter chip is 36 px (`gi-size-control-sm`), pill shape, 14 px label. They look like form fields, not filter chips. |
| Questions list | "Next open question" button | 32 px | Every other button is 36 px. |
| Questions list | List item | padding 10 0 | 10 is off scale. |
| What arrived | Disclosure headers ("Account balances", "Load history") | 24 to 26 px tall buttons | Small target for a whole-section toggle. |

## 4. Structure

| Page | What | Problem |
|---|---|---|
| All | Page header | Only a 22 px title (`ScreenH1`). No row with an action on the right. Primary actions sit inside the first card ("Start questions" on What arrived, "Hand over to advisor" on Hand-over) or at the bottom ("Sign off books" in a bar with a top rule on Sign off). The reference puts the primary action at the right of the title row. |
| What arrived, Hand-over, Overview | Title then status sentence | The status sentence in the first card is 28 px, the page title above it 22 px. Two headings in a row, and the second is larger. |
| Questions | Page header | There is no page title row. The only `h1` is the selected question's title inside the right-hand card, at x 785. The filter row and "Next open question" live inside the list card. |
| Questions | Column heights | The list card is one 4217 px tall block; the whole page scrolls (4337 px). The detail card ends at 1053 px, so below the first screen the right column is empty for about 3200 px and the open question scrolls out of view while you move down the list. |
| Sign off | Final action | A bar with a top border, outside any card, under three cards. The only place a section is separated by a rule instead of a card. |
| Signed version, advisor before hand-over | Empty states | Plain text on the tonal canvas, no card, 587 px wide, while the same pages' other states use cards. |
| Advisor, What arrived | Disclosures | Open by default for the advisor (page 4052 px), closed for the finance lead (2007 px). Fine as a role choice; worth confirming. |
| Sign-in | Width | A 576 px centred column, while the header above spans the window. |

No broken overlaps or clipped content were found at 1440 x 900.

## 5. Target layout

Mapped to the reference's structure, in GInspired tokens. One shell for every role and every page.

### Shell

- **Top bar** across the whole window: height 64 (`gi-size-bar`), background `gi-color-surface` (white), hairline bottom edge `outline-variant`, `position: sticky; top: 0`, above the sidebar. Padding inline 24 (`gi-space-24`), so the company name lines up with the sidebar icons below it (sidebar group 8 + item 16 = 24).
  - Left: `config.company.name` (full name, 16 px, weight 500) as a link to the current user's landing page; signed out, to sign-in. Below 1024 px the sidebar toggle sits before it (36 px icon button).
  - Right: one role switch, the same component on every page and for every role: a 36 px (`gi-size-control-sm`) pill button showing the user's name and role and a chevron, opening a dropdown with the demo users (name, role) and the "Demo" label. It replaces both `SidebarUserMenu` and `DemoUserMenu`.
  - No breadcrumb bar. The page title row carries the page name; a detail page (one question, a signed version) gets a back link above its title.
- **Sidebar** below the top bar: width 256, top 64, height `100svh - 64`, background the same tone as the content canvas (`surface-container-low`) with a hairline right edge, or white with the canvas behind; one tint, not two (question 8). Padding 8. No sidebar header (the company name lives in the top bar), no footer (the switch lives in the top bar).
  - Group labels: 13 px, weight 500, on-surface-variant, padding 16 24 8, sentence case, words from config. Proposed for the finance lead: "Books" (What arrived, Questions) and "Hand-over" (Hand-over, Sign off). Advisor: one group.
  - Items as now: 44 px pills, icon 20, 12 icon to label, current item on `primary-container`, status word or count on the right.
  - Chevron only on an item that opens sub-pages (none today; Signed versions could become one).
  - Owner: see question 1. If the owner gets a sidebar, it has one item (Overview), so the content edge matches every other role.
- **Canvas**: `surface-container-low`. `scrollbar-gutter: stable` on the scroller so pages do not jump 15 px. One `<main>` landmark.

### Page template

- Content column: max width 1200 (`gi-layout-content-max`), padding 32 top, 48 sides (`gi-space-48`, desktop page margin), 64 bottom. 24 sides from 600 to 1199 px, 16 below 600. At 1440 with the sidebar this gives a 1088 px column whose left edge is at 304 on every page.
- **Page header row**: flex, title left, actions right, items centred, min height 44. Title 22 / 32, weight 500. Optional one-line description under it in 14 px on-surface-variant, max 65ch, 4 below the title. Primary action: filled pill button, 36 px; secondary actions to its left, 8 apart.
- Title row to the first block: 24 (`gi-space-24`).
- **Filter bar** (lists and tables): a row of filter chips, 36 px, pill shape, 14 px, "Label: value" with a chevron, 8 apart (`gi-space-8`), optional search field first; 16 (`gi-space-16`) below it to the table.
- **Blocks**: white cards, padding 24, radius 16, never nested. 24 between cards, stacked or side by side (gutter `gi-space-24`). 32 (`gi-space-32`) only between unrelated groups on one page. Remove the page-specific 12, 40 and 48 gaps.
- **Status sentence**: keep it, but below the title row and no larger than the title (question 6), or make it the title on S1, S5 and S9.
- **Tables**: header row 40, label style as now, sticky. Cells 16 side padding (`gi-space-16`), 12 top and bottom (`gi-space-12`), giving 44 px single-line rows (`gi-size-target-web`). Two-line cells grow. One dense variant for the long position tables: 8 top and bottom, 36 px rows. No per-screen `py-*` overrides.
- **Side panel (source)**: padding 24 like cards and dialogs, close button 36 px.
- **Questions page**: page header row with "Questions", the count and "Next open question" on the right; filter chip row under it, full width; then the two columns 440 + 24 + rest. The list column scrolls on its own (height `100svh - 64 - header row`), the detail column stays in view.
- **Empty states**: in a card like every other state, max 448 (`gi-size-empty-max`).

## 6. Change list

| File | Change |
|---|---|
| `src/app/Shell.tsx` | One layout for every role: new full-width top bar above `SidebarProvider`; drop the breadcrumb and the `withSidebar` split for the header; inner `<main id="main">` becomes a `div` (or `SidebarInset` stops rendering `main`) so there is one main landmark. |
| `src/components/app/app-header.tsx` (new) | Top bar: toggle (below 1024), company name link to landing, role switch on the right. |
| `src/components/app/app-sidebar.tsx` | Remove `SidebarHeader` and `SidebarFooter`; add `SidebarGroupLabel` groups from config words; offset below the top bar. |
| `src/components/app/demo-user-switch.tsx` | One `HeaderUserMenu` dropdown replaces `SidebarUserMenu` and `DemoUserMenu`; `DemoUserSwitch` (radio list) stays for the sign-in page. |
| `src/ginspired.custom.css` | Top bar (64, white, sticky, hairline); sidebar top offset and one background tint; `.page` max 1200 and padding 32 / 48 / 64 with the smaller breakpoints; `scrollbar-gutter: stable`; table cell padding 12 / 16 and the dense variant; filter chip style; sheet padding 24. One header log line per change, `upstream: asked`. |
| `src/components/ui/table.tsx` | `TableCell` base `px-3 py-2.5` and `TableHead` `px-3` to 16 side, 12 vertical (or leave the file and set it in the custom layer). |
| `src/components/screens/s5-s9/ui.tsx` | `ScreenH1` grows into a `PageHeader` (title, optional description, actions slot). |
| `src/screens/Arrived.tsx`, `Handover.tsx`, `Overview.tsx`, `SignOff.tsx`, `Signed.tsx`, `Advisor.tsx`, `SignIn.tsx` | Use `PageHeader`; move the primary action into it; replace `gap-6`, `gap-10`, `gap-12` page stacks with the 24 template gap; empty states into a card; sign-off action bar into the header or a card. |
| `src/components/screens/s0-s4/queue-workspace.tsx`, `queue-list.tsx` | Page header row for Questions; filter chips (36 px, pill) out of the list card; column gap 24; list column with its own scroll; list item padding 12. |
| `src/components/screens/s0-s4/positions.tsx`, `arrived-sections.tsx`, `trace-body.tsx`, `src/screens/Overview.tsx` | Remove per-table `py-1.5`, `py-2` overrides; use the standard or dense table variant. |
| `src/components/app/trace-sheet.tsx` | Padding 24, 36 px close button. |
| `customers/<id>/config.json` (both example customers) | Words for the sidebar group labels and the switch button; no new code words in `src/`. |
| `tests/screens/*/harness.tsx`, `src/app/App.test.tsx` | Tests that look for the breadcrumb, the sidebar footer menu or "Switch user" by its old place need updating. Another agent is editing tests and error handling now; sequence this after that work lands. |

## 7. Questions for Otobong

1. **Owner's sidebar.** Brief section 3 says the managing director gets no sidebar. Keep that (content still uses the same template and top bar), or give the owner a one-item sidebar so every role has the same left edge? Recommended: one-item sidebar, for one shell.
2. **Company name link.** Goes to the current user's landing page (recommended), or always to sign-in?
3. **Role switch on the sign-in page.** Show the same top-right switch there too (recommended, it is "identical on every page"), or leave the header empty until someone is picked?
4. **Table row height.** 44 px rows with 16 side padding (recommended, close to the reference), 48 px (more air, fewer rows per screen: the queue's "8 rows at 1440 x 900" rule may fail), or keep 40? And a dense 36 px variant for the position tables: yes or no?
5. **Primary action placement.** Move "Start questions", "Hand over to advisor" and "Sign off books" to the right of the title row (recommended for the first two; the reason it is blocked stays as a sentence in the status card), or keep them in the status card?
6. **Status sentence size.** It is 28 px under a 22 px title. Keep, shrink it to the title size, or make the sentence the page title on S1, S5 and S9?
7. **Width and padding.** Content max 1200 (GInspired token, recommended), 1280 (current override) or 1120 (brief)? Side padding 48 (GInspired desktop margin, recommended) or keep 32?
8. **Sidebar tone.** Same tone as the canvas with a hairline (recommended), white, or keep the current slightly different blue grey?
9. **Sidebar group labels.** "Books" and "Hand-over" for the finance lead: right words, or different ones?
10. **GInspired upstream.** Should the 64 px top bar, the page header row and the filter chip become GInspired patterns, or stay project overrides?
