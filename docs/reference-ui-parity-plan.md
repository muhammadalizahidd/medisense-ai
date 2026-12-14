# Reference UI parity plan: therapist side and patient profile

Executor: Claude Sonnet 5.5, run as one goal. Reference: `design-reference/workflow-video/` (frame index with video times in its `README.md`). Written 14 Dec 2026 against branch `feat/staff-apps-redesign`.

## 0. Start here

### 0.1 Goal

Every therapist screen and the patient profile look like the reference frames, in a new theme called **Clinical Ink**, and every feature that works today still works. Controls the frames show but the app lacks are built for real: they save, reload and print.

### 0.2 Prompt that starts the run

> Carry out `docs/reference-ui-parity-plan.md` from start to finish. Work section by section in order. For each section: open its reference frames, build it, run its "Keep working" and "Done when" checks, do its "Propagate" step, commit locally, and tick it in `docs/reference-ui-parity-progress.md`. Don't stop between sections. Don't push. The goal is met only when section 15 passes.

### 0.3 The loop for every section

1. Open every frame listed for the section at full size. Frames are the source of truth for layout, order, wording and emphasis. This document is the source of truth for data, rules and exceptions.
2. Read the current files listed. Reuse the existing hooks, actions and API calls; change what renders them.
3. Build the shared part first, then the screen.
4. Compare with the frame side by side (0.6) and fix the differences. Repeat until only the exceptions in section 1 are left.
5. Run the section's functional checks in the browser, signed in as a therapist.
6. Propagate: apply the finished pattern to the pages listed. Search for the old pattern and replace it there too.
7. Run `pnpm check`, `pnpm check:design` and `pnpm build`.
8. Commit locally (`feat(ui): …`, lower case, 72 characters or fewer, **no attribution trailer**: `CLAUDE.md` forbids it). Update the progress file: done, checks run and their result, anything left open.

If the context is cleared, read this file and the progress file, then carry on from the first unticked section.

### 0.4 Decide without asking

Take the closest option that keeps existing behaviour, write one line under "Decisions" in the progress file, and continue. Stop for the user only if a step would delete or rewrite stored records, or needs a credential you don't have.

### 0.5 Safety

- **`CONNECTION_STRING` points to a remote database, not a local one.** Treat it as shared. Never write a migration, bulk update, reseed or delete. New fields are optional and get their defaults when read.
- Test only on test patients (`src/lib/live/test-patients.ts`, accounts in `docs/MANUAL_TEST_GUIDE.md`). Signing is permanent, so create a new test patient's service for each full run. List what you created in the progress file.
- Don't print, commit or copy anything from `.env.local`.
- Don't send emails or SMS to real addresses while testing.

### 0.6 Comparing with the frames

- The app UI starts at about **x = 600** of each 1920 × 1080 frame. The dark green panel on the left is video narration. Don't build it; its bullets describe behaviour and are already worked into the sections below.
- Frames are drawn at about **0.82 of real size**: real px = frame px ÷ 0.82. Capture the app at **1480 px wide**.
- Section 2 adds `scripts/parity-shot.mjs`: it starts installed Chrome headless with `--remote-debugging-port`, drives it over Node 22's built-in `WebSocket` (no new dependency), signs in, sets the width, saves a full-page PNG and places it beside the frame's crop (`sharp` is already installed through Next). Save to `.parity/`, which you add to `.gitignore`. If your environment has browser tools, use those instead.
- Names, dates and figures in frames (Walter Reid, Arslan Zafar, "8 of 12") are examples. Always show the real record. **Never hard-code sample content to look like a frame.**

## 1. Decisions and exceptions

These are settled. The user asked for an exact match, so the frames win over `CLAUDE.design.md` except where listed here.

| #   | Topic            | Decision                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Sidebar          | The request says "navy rail", but every frame with a sidebar shows a **white** one with a solid green active item. Match the frames. The rest comes from Navy rail. Keep the sidebar colours as tokens so the navy rail is a token change away.                                                                            |
| 2   | Selection        | Near-black ink fill is the selected state of **chips, filter pills, visit-type tabs, the Assessments / Treatment plans switch and avatar circles**.                                                                                                                                                                        |
| 3   | What stays green | Primary buttons, active sidebar item, tab underline, step-card outline, ticked cards and declarations, goal number circles, progress bars. Review decisions stay semantic: Achieved and Continue green, Modify amber, Stop red. Frames 26–29 show green chips while frame 30 shows the same chips in ink; use ink in both. |
| 4   | AI symbol        | Frames show sparkles. Use the existing hollow-diamond `AiMark`. No sparkle or wand icons.                                                                                                                                                                                                                                  |
| 5   | Emoji            | 🏠 🔒 🖐 ⏳ in frames become lucide icons.                                                                                                                                                                                                                                                                                 |
| 6   | Words            | "Patient", never "client" ("Not confirmed by patient", "Reported by patient"). "Did not attend". Australian English.                                                                                                                                                                                                       |
| 7   | Top bar          | The frames crop it out. Keep it (Ask Medisense, + New, bell, audit, appearance, account), on the page colour with no heavy border, so the content below matches.                                                                                                                                                           |
| 8   | Interpretation   | AI never writes it, as the frame also says.                                                                                                                                                                                                                                                                                |
| 9   | AI off           | With the organisation switch off, AI briefs, AI drafts, AI suggestions and AI checks disappear and the page still works by hand: `<AiOnly>`, `data-ai-only`, `aiEnabledNow()`, `rethrowDisabled`.                                                                                                                          |
| 10  | Typeface         | Frames use Inter for Today, Schedule, session steps, AI note and patient profile, and Plus Jakarta Sans inside the care workspace. Match both through one scoped token (3.2).                                                                                                                                              |
| 11  | Tags             | Frames use fully round, tinted tags, often several in a row. Allowed in this theme, replacing the "one tinted tag" rule on these screens. Every tag keeps a text label.                                                                                                                                                    |
| 12  | Other themes     | All 13 stay selectable and correct. **Layout changes apply to every theme; colours change only in Clinical Ink.**                                                                                                                                                                                                          |
| 13  | Phone apps       | `/mobile/*` is out of scope and must look unchanged.                                                                                                                                                                                                                                                                       |
| 14  | Signed records   | Read-only. Changes create a new version or an amendment.                                                                                                                                                                                                                                                                   |

## 2. Baseline and tools

- [ ] Create branch `feat/clinical-ink-parity` from the current branch. Don't commit `.env.local`.
- [ ] Create `docs/reference-ui-parity-progress.md`: a tick list of sections 2–15 (14a and 14b separately), then Decisions, Test data created, Open items.
- [ ] Run `pnpm check`, `pnpm check:design` and `pnpm build`. Write down any failure that already exists, so it isn't blamed on this work.
- [ ] Add `scripts/parity-shot.mjs` and capture "before" images of: `/therapist/home`, `/therapist/schedule`, `/therapist/patients`, a patient profile, `/therapist/records`, an assessment at each of its four steps, plan, sessions, review, `/therapist/sessions/[id]`, `/therapist/documentation` and one note, `/therapist/coordination`, `/therapist/progress`, plus `/overview` and `/mobile/therapist` as regression controls.
- [ ] Write the **feature inventory** in the progress file: for each screen above, every button, link, form, dialog, tab and keyboard action, with the API action it calls. This list is how "everything still works" is judged in section 15. Nothing on it may disappear; it may move, and then the inventory says where.

**Done when** the before images and the inventory exist.

## 3. The Clinical Ink theme

Files: `src/app/globals.css`, `src/app/theme-script.tsx`, `src/app/layout.tsx`, `src/app/fonts.ts`, `src/lib/appearance.ts`, `src/components/shell/theme-menu.tsx`, `src/features/appearance/*`, `CLAUDE.design.md`, `CLAUDE.md`.

### 3.1 Theme tokens

Add `clinical-ink: { dark: false, pair: "evergreen", name: "Clinical Ink" }` and a `:root[data-theme="clinical-ink"]` block. Start from a copy of the `navy-rail` block (the full token list must be present), then set the values below. They were sampled from compressed images, so they are accurate to a few units. If one fails AA contrast, darken the text, not the background.

| Token                                                       | Value                                         | Seen on                         |
| ----------------------------------------------------------- | --------------------------------------------- | ------------------------------- |
| `--color-page`, `--color-canvas`, `--color-topbar`          | `#EDF2F0`                                     | page                            |
| `--color-surface`, `--color-raised`                         | `#FFFFFF`                                     | cards                           |
| `--color-sunken`                                            | `#F3F5F5`                                     | inner tiles, locked fields      |
| `--color-border` / `--color-border-strong`                  | `#E6EBE9` / `#D3DBD8`                         | card edge / chip and input edge |
| `--color-ink-900` / `700` / `500` / `400`                   | `#11212C` / `#3F4F59` / `#5B6A73` / `#63727B` | text                            |
| `--color-sidebar` / `-ink` / `-muted` / `-border`           | `#FFFFFF` / `#3F4F59` / `#63727B` / `#E6EBE9` | sidebar                         |
| `--color-sidebar-hover`                                     | `#F0F5F2`                                     |                                 |
| `--color-sidebar-active` / `-active-ink`                    | `#097739` / `#FFFFFF`                         | active item                     |
| `--color-accent` / `-hover`                                 | `#086C34` / `#075A2B`                         | links                           |
| `--color-accent-fill` / `-hover` / `-pressed`               | `#097739` / `#08682F` / `#075A2B`             | buttons                         |
| `--color-accent-tint`                                       | `#E8F5EC`                                     | ticked card, target tile        |
| `--color-focus`                                             | `#097739`                                     |                                 |
| `--color-draft` / `--color-draft-rule`                      | `#F2F8F4` / `#7FBF9A`                         | AI boxes                        |
| `--color-healthy` / `-bg`                                   | `#0A6B3C` / `#E1EFE8`                         | green tag                       |
| `--color-watch` / `-bg`                                     | `#8F500C` / `#FAECDA`                         | amber tag                       |
| `--color-over` / `-bg`                                      | `#B0201A` / `#FBE4E1`                         | red tag                         |
| `--color-available` / `-bg`                                 | `#1D5FA8` / `#E5EEFA`                         | blue tag, telehealth            |
| `--radius-card` / `-control` / `-field` / `-tag` / `-sheet` | `16px` / `10px` / `10px` / `999px` / `20px`   |                                 |
| `--shadow-lift` / `--shadow-overlay`                        | as Navy rail                                  |                                 |

Check where `--radius-tag` is also used on things that aren't tags before making it round.

**New tokens, defined in every theme** (so no component ever has a missing value):

| Token                                                           | Clinical Ink                               | Every other theme                                                |
| --------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| `--color-select` / `--color-on-select` / `--color-select-hover` | `#11222E` / `#FFFFFF` / `#1E3341`          | that theme's accent fill, on-accent, accent-fill-hover           |
| `--color-avatar` / `--color-on-avatar`                          | `#11222E` / `#FFFFFF`                      | what its avatars use today                                       |
| `--color-track`                                                 | `#E9EDEB`                                  | its border colour                                                |
| `--color-program-ndis` / `-bg`                                  | `#6741B8` / `#ECE7F8`                      | same in light themes; a light text on a dark tint in dark themes |
| `--color-program-aged` / `-bg`                                  | `#0F6E6E` / `#DFEFEF`                      | "                                                                |
| `--color-program-workers` / `-bg`                               | `#9A4F08` / `#FBEBD9`                      | "                                                                |
| `--color-program-early` / `-bg`                                 | `#B02A66` / `#FBE5EE`                      | "                                                                |
| `--color-program-private` / `-bg`                               | `#475661` / `#EDF1F0`                      | "                                                                |
| `--color-visit-session`, `-assessment`, `-review`, `-meeting`   | `#097739`, `#6741B8`, `#B07A0A`, `#8A969C` | "                                                                |

Add all of them to `@theme` so Tailwind utilities exist (`bg-select`, `text-on-select`, `bg-program-ndis-bg`…). The accent blocks in `globals.css` (from about line 961) must not override `--color-select`.

### 3.2 Type

Add a type option `clinical`: sans and display both Inter, mono JetBrains Mono, display weight 700, tracking `-0.015em`, `"tnum"`. Add to `TYPES`, the Appearance page list and the globals block. Add `--font-work: var(--ff-jakarta)` for this type and `--font-work: var(--font-sans)` for all others, and one rule: `[data-face="work"] { --font-sans: var(--font-work); --font-display: var(--font-work); }`. Only the care workspace root carries `data-face="work"`.

Sizes after ÷ 0.82, weight in brackets. Map each to an existing `text-*` utility where it is within 1px; otherwise add a named token.

| Use                                           | Size                                 |
| --------------------------------------------- | ------------------------------------ |
| Today greeting, page title                    | 28 (700)                             |
| Patient name on profile / in workspace header | 30 (700) / 24 (700)                  |
| KPI figure                                    | 30 (700)                             |
| Card title                                    | 18 (600–700)                         |
| Body, chip and button label                   | 14 (500–600)                         |
| Secondary line                                | 13 (400), `ink-500`                  |
| Caps label                                    | 12 (700), tracking 0.05em, `ink-500` |
| Tag                                           | 12 (600)                             |

### 3.3 Make it the default

- `DEFAULT_APPEARANCE`: theme and `lightTheme` `clinical-ink`, type `clinical`. Change the fallback attributes in `layout.tsx` and preload Inter instead of Instrument.
- A person's saved choice still wins. The server validates against `THEMES` and `TYPES`, so it accepts the new ids without another change; confirm it.
- Add the preview and origin entries in `appearance.ts` and the swatch in `theme-menu.tsx` (`Record<ThemeId, …>` makes TypeScript list them). Move the "current" label to Clinical Ink.
- PDF colours stay tied to `navy-rail` (`src/lib/pdf/theme.ts`, tested). Don't change that test.

### 3.4 Record the rules

In `CLAUDE.design.md` add a short "Clinical Ink" section with decisions 2, 3, 10 and 11 from section 1, the `select` token rule, and "titles are bold sans in this type". Update the default theme line in `CLAUDE.md`.

**Done when** every theme renders without a missing variable; contrast of text pairs in the new block is at least 4.5:1 (3:1 for figures of 24px and up), checked by a small unit test; reload shows no flash of the old theme; `/overview` is readable in the new theme, the old default and one dark theme.

**Propagate:** open each role's landing page in Clinical Ink and fix anything that assumed a dark sidebar (logo, search field, badges, section labels, collapsed 64px rail, mobile drawer).

## 4. Shared parts

Change these once; everything else uses them. Check each caller by searching for its import.

| Part                                 | File                                               | Now              | Make it                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chip (single and multi)              | `unified/bits.tsx` `Pills`, `Scale`, `pillOn`      | accent fill      | 32px high, fully round, white with strong border; selected `bg-select text-on-select border-select`. Optional icon, optional count, optional ✓                              |
| Add chip                             | `bits.tsx` `AddPill`                               | –                | dashed border, green "+ Add"                                                                                                                                                |
| Filter chips                         | `components/ui/filter-chips.tsx`                   | accent tint      | same chip, with icon and count                                                                                                                                              |
| Segmented                            | `components/ui/segmented.tsx`                      | accent fill      | two looks: `soft` (grey well, white raised selected item, green text: Current / History, frame 38) and `ink` (ink selected item: Assessments / Treatment plans, frame 41)   |
| Dropdown chip                        | new, on the existing custom listbox                | –                | chip with icon and ▾ ("Therapy: All ▾"). Never a native select                                                                                                              |
| Tag                                  | `components/ui/tag.tsx`                            | rectangular      | round, 24px, tinted, optional icon                                                                                                                                          |
| ProgramTag, SettingTag, VisitKind    | new `components/ui/care-tags.tsx`                  | –                | program icon and colour; Home / Telehealth / Clinic / School; session / assessment / review / meeting                                                                       |
| Button                               | `components/ui/button.tsx`                         | `soft` is tinted | outline secondary: white, strong border, ink text, 600. Keep all variant names; change callers that use `soft` where a frame shows white                                    |
| Avatar                               | shared avatar                                      | varies           | round, `bg-avatar`, bold initials: 62, 46, 36px                                                                                                                             |
| Tick card                            | `bits.tsx` `Tick` and area cards                   | –                | white with border; ticked: 2px green border, tint fill, green ✓ before the title                                                                                            |
| Step cards                           | `unified/steps.tsx`                                | close            | 4 equal cards: number circle, title, aside. Current: 2px green outline, green ring number. Done: filled green circle ✓. `tint` option fills the current card (frames 26–29) |
| Journey                              | `unified/assess-header.tsx`                        | close            | 5 bars, 6px, round; done = full, current = part-filled, overdue = amber. Bold label and a grey line under it                                                                |
| Figure tile                          | `bits.tsx` `FigureRow`                             | –                | sunken tile, caps label, bold value; tones default, target (green), over (red)                                                                                              |
| KPI card                             | new `KpiCard`                                      | `KpiBand`        | 3px coloured top border, icon tile top right, big coloured figure, sub-line, arrow; the whole card is a link                                                                |
| Goal card                            | `unified/plan-goals.tsx` `GoalMeter`, `GoalNumber` | /10 only         | G circle, title, status tag, Baseline / Latest / Target with unit, bar                                                                                                      |
| Rail card, Next card, Before signing | `bits.tsx`, `plan-rail.tsx`                        | close            | Next = solid green with a white button. Before signing = ✓/! rows with a "4 of 4" tag and the sign button inside                                                            |
| Suggestion row                       | new                                                | –                | dashed border tick row, with `RuleMark` or `AiMark` beside the group title                                                                                                  |
| AI box                               | `surface-draft`                                    | –                | dashed green edge, AI mark, caps label, source line on the right                                                                                                            |
| Check tile                           | new                                                | –                | icon and text; grey = fine, amber = to do, red = precaution; a button when it can be fixed                                                                                  |
| Visit row                            | new `components/care/visit-row.tsx`                | –                | see section 6                                                                                                                                                               |
| Drawer                               | `components/ui/sheet.tsx`                          | –                | about 440px right drawer, header tags and title, scrolling body, sticky action bar. On a phone, a bottom sheet                                                              |

Keep the roles and keyboard behaviour the current parts have (`radiogroup`, `aria-pressed`, arrow keys, focus ring). Touch targets stay 44px on tablet and phone even though chips look 32px.

**Done when** a dev-only check page or the real screens show every state (rest, hover, focus, selected, disabled, locked) and `pnpm check:design` passes.

**Propagate:** the new chips, tags, buttons and avatars now show on every page, admin and finance included. Open each nav item for Admin, Supervisor and Leadership roles; fix wrapping, clipping and tags that were relying on square corners.

## 5. Sidebar and shell

Frames 04–06. Files: `src/components/shell/sidebar.tsx`, `chrome.tsx`, `src/lib/navigation.ts`.

| Reference                                                                                     | Gap today               | Fill                                                                                                               |
| --------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| White sidebar, "Medisense", "Therapist · Sarah Thompson" under it                             | Dark rail, no name line | Tokens plus a subtitle from the signed-in user (role · name)                                                       |
| Today, Schedule, Patients, Notes, Clinical work, Follow-ups, Messages, Reports, in that order | "Clinical" and "Tasks"  | Rename to "Clinical work" and "Follow-ups". Routes unchanged                                                       |
| Red round counts: Notes 8, Follow-ups 2, Messages 1                                           | Some missing            | Notes = notes to finish, Follow-ups = overdue, Messages = unread, from the counts the shell and Today already load |
| Only these eight items                                                                        | More groups below       | Keep other entries under a quiet collapsed "More" so nothing is lost                                               |

**Keep working:** menu search, collapse to 64px, phone drawer and bottom bar, permission-based hiding, `Ask Medisense`, breadcrumbs (update the labels there too), notification links, old routes.

**Propagate:** use "Follow-ups" and "Clinical work" wherever those two pages are named for therapists: breadcrumbs, page titles, command search, Ask Medisense page list, empty states, guides in `docs/`. Admin's "Tasks" keeps its name.

## 6. Today

Frames 04, 05, 06. Files: `src/features/live/today-page.tsx`, `src/server/workspace.ts`, `src/lib/live/workspace.ts`, `src/server/care-therapist.ts`.

### Layout, top to bottom

1. **Header:** "Good morning, {first name}"; "Saturday 12 December · no visits today"; right: My schedule (outline), Finish notes (n) (green).
2. **Filters:** Program chips (All, Early Childhood, NDIS, Workers Comp, Aged Care, Private); Therapy ▾ and Setting ▾ on the right. They filter the KPIs, Up next, visit list and right rail together, and stay in the URL.
3. **Six KPI cards:** Visits this week (split by program), Telehealth (n home visits), Notes to finish (n late · oldest n d), Visits to close off (+ n billing to confirm), Follow-ups due (n overdue), Messages (unread · from {name}).
4. **Two columns, about 665 : 287.** Left: Up next; visit-type chips; This week; My patients figures. Right: Notes to write · by type; Other work; AI suggestions.

**Up next:** 5px green left edge; caps "UP NEXT · MON 14 DEC · 12:00 PM"; name; program, "Session 3 of 8", setting tags; "OT · suburb · 60 min"; Open patient, Start visit →; the AI brief; four check tiles (consent, confirmation, access notes, main precaution).

**Visit row** (shared with Schedule): left edge in the visit-kind colour; time and length; kind icon, "Session" and "3 of 8 · OT"; name, program tag, readiness tag, one grey line; setting tag; one action.

### Gaps and how they're filled

| Reference                    | Data today                                                             | Fill                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Program                      | Patient `funding` stream                                               | Pure helper `programOf(funding, dateOfBirth)` in `src/lib/live/program.ts`: NDIS and under 9 years → Early Childhood; NDIS; Aged Care; Workers Compensation → "Workers Comp"; Private. DVA and Other get their own chip only when present. Unit test it. Add `program` to the visit DTOs |
| "Session 3 of 8"             | `series {index,total}`                                                 | Use it. Without a series, show "Session" alone                                                                                                                                                                                                                                           |
| Readiness tag                | `consent`, `readiness`, `blockers`, confirmation, cancellation request | One helper `readinessOf(visit)`, first match wins: Cancel request (red), Address to check (red), Consent to confirm (amber), Awaiting confirmation (amber), Ready (green). It carries `RuleMark` in its tooltip, never AI                                                                |
| Action                       | –                                                                      | Cancel request → Review; unbooked review → Book; visit in progress → Resume; due now → Start visit; otherwise Prepare (opens the visit drawer)                                                                                                                                           |
| AI brief                     | `/api/visits/[id]/ai-briefing` and `/briefing` exist                   | Use it, generated once per visit and stored. If it isn't there yet, show the rule-built facts (last session, goals, approvals left) without an AI label and a "Draft brief" button                                                                                                       |
| Notes by type                | `WsNote` list                                                          | Group into Assessment, Session and Contact notes by visit purpose; each row opens the filtered Notes page                                                                                                                                                                                |
| Other work                   | Workspace tasks, reports due, meetings                                 | Top three by due date, tagged Meeting, Overdue or Follow-up                                                                                                                                                                                                                              |
| AI suggestions               | Morning brief actions and draft endpoints                              | Up to three real, available actions only: draft a late note, prepare an upcoming assessment, draft a reply. "Do it" runs the draft and opens it for review. It never sends, signs or books                                                                                               |
| Active plan, no visit booked | Plans and appointments                                                 | Count on the server, from the therapist's own patients                                                                                                                                                                                                                                   |

Add fields to the existing workspace response. Don't add one request per row.

**Keep working:** everything in today's inventory (week figures, to-dos, next visit, pending items, close-off and billing), live updates without layout shift, empty day, no patients, AI off, errors with Retry.

**Done when** each filter changes every figure consistently, KPI counts equal the pages they open, and the page matches all three frames.

**Propagate:** the KPI card, visit row and filter row go to `/therapist/workspace` and `/therapist/sessions`. `/therapist/today` keeps redirecting or rendering as it does now.

## 7. Schedule and visit drawer

Frame 25. Files: `my-schedule.tsx`, `therapist-billing.tsx`, `visit-sheet.tsx`, `/api/visits/[id]/briefing`.

**Page:** same Program chips; range chips (Today, Next 7 days, Next 30 days, Past 30 days) in ink; day headings "MONDAY 14 DECEMBER · 1 VISIT · 1 H"; the visit row from section 6; the selected row stays marked while the drawer is open. Calendar view keeps its toggle and gets the new chips, tags and visit colours.

**Drawer, in order:** tags; name; "OT · Mon 14 Dec · 12:00 pm · 60 min"; six-stage bar; Where; Safety & consent; Goals for today; AI brief; program block; Contact; sticky actions Start visit, Reschedule, Make telehealth, Cancel, Open patient.

| Reference                                                      | Gap                                   | Fill                                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Booked → Confirmed → On the way → Arrived → Done → Note signed | No "on the way" in the visit statuses | Derive from what exists: status, confirmation, check-in, check-out, note signed. For "On the way" add an optional `onTheWayAt` timestamp set by one button, therapist only. It sends nothing to the patient unless that already exists |
| Where: address, Map, drive time, access notes                  | Partly present                        | Use address, `travelMinutes` and `site.access`. Map is a plain link to a map search, opened only on click. Hide drive time when unknown. "Add" saves the access note                                                                   |
| Program block (insurer, approved, left, report due)            | Funding lives in the funding module   | Read-only, and **only fields a therapist can already see**. Don't widen permissions or show the therapist finance details. No value, no row                                                                                            |
| Make telehealth                                                | `/api/visits/[id]/modality` exists    | Wire it, with a confirmation                                                                                                                                                                                                           |
| Reschedule, Cancel                                             | `rebook`, `cancel` exist              | Keep the current dialogs and reasons                                                                                                                                                                                                   |

**Keep working:** list and calendar, ranges, past visits, billing panel, booking from the calendar, notes on blocked starts with their remedy, cancellation notice rules, deep links to a visit.

**Propagate:** use the drawer wherever a therapist opens a visit: Today, Patients, patient profile Visits tab, Clinical work, notifications.

## 8. Assessment steps 1 to 4

Frames 08–13. Files: `src/features/live/unified/*`, `src/lib/live/ot-flow.ts`, `templates.ts`, `ot-report.ts`, `report-paper.ts`, `src/server/assess.ts`, `src/lib/pdf/*`. Earlier work: `docs/assessment-four-tabs-plan.md`. This section overrides two choices made there: measures and recommendation chips are now in, and chosen chips are ink. Addresses in `unified/places.ts` (`?tab=…` and anchors) must keep working.

### 8.1 Workspace frame

Breadcrumb "‹ Back Clinical work › {Name} · Occupational therapy"; 46px ink avatar, name, status tag, ✓ Consent tag; meta line "MRN · 81 years · suburb · program · OT with … · Home visit"; red precaution tags and a grey Reason tag; journey; attached tabs; step cards; main column and rail about 874 : 288, 14px apart. Root gets `data-face="work"`. Most of this exists: restyle, don't rebuild.

### 8.2 Data: areas and item results

Today OT asks condition questions (falls, stroke…), and a separate "Observed activities" list holds help levels. The frames use nine functional areas with 3–4 items each, and one measured result per item.

1. **Areas.** Add functional area sections to the OT bank: Personal care; Mobility and transfers; Home environment; Assistive technology; Instrumental daily activities; Cognitive functional tasks; Sensory and environment; Community participation; Carer and support needs. The unused `ot-fca` template already lists most of them, but with up to 7 items; use the 3–5 key items the frames show (Personal care: Bathing / showering, Dressing, Toileting, Grooming).
2. **Keep the condition questions.** They drive flags, recommendations and escalation rules. Show them, with COPM and standardised tools, under "Also record" in the left list, as optional. Drafts and signed assessments that used them open exactly as before.
3. **Item results.** Add to `OtFlow`, default `{}` in `blankFlow` and `flowOf`:

   ```ts
   items: Record<
     string,
     {
       help: string; // one of itemHelpLevels, or ""
       how: string; // Observed | Reported by patient | Reported by carer | Not assessed
       reason: string; // why, when how is "Not assessed"
       value: string;
       unit: string;
       conditions: string;
       baseline: boolean; // the star
       note: string;
     }
   >;
   ```

   Keys come from `itemId(template, domain, item)`. New action `ot-item` in `otActions` with a zod schema; the server merges one item, checks that the id exists, keeps the audit entry and follows the same lock and permission rules as `ot-answer`. Unit is free text with suggestions ("min", "of 5 safe").

4. **Help levels:** Independent, Set-up only, Supervision, Minimal help, Moderate help, Maximal help, Dependent.
5. **Other disciplines** use the same item editor for their template items. When an item has no `items` entry, show the older `answers[itemId]` level. Never write over the old answer.
6. **Recommendations.** Add `recommendations: string[]`: OT sessions, Home modification, Assistive equipment, Carer training, Refer to physiotherapy, plus own text. Wording follows the discipline. `recsAgreed` (rule suggestions) stays separate.

### 8.3 Screens

| Step             | Build                                                                                                                                                                                                                                                                                                                                               | Notes                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1 Choose areas   | Title, "{Program} · suggested from the referral", 3-column tick cards; Before you start chips (Consent given, Present: Patient, others, Interpreter); History and precautions chips and + Add; rail Next and From the referral; footer "Next: Assess →"                                                                                             | Areas are pre-ticked by a plain keyword rule on the services requested and the reason. Mark it Rule. The therapist can untick |
| 2 Assess         | Left "Your areas" with n of m; right accordion. Open item: HELP NEEDED, HOW YOU KNOW, MEASURE with the star ("becomes the goal baseline"), NOTE. Closed: "Supervision · 12 minutes to dress" or a "To do" tag. Rail: Next ("Finish Grooming, then Assistive technology", "Go to Grooming →") and Measured so far                                    | Saves as you go, with the "Saved · 2:48 pm" text. Keyboard works through the whole item                                       |
| 3 Interpretation | "Suggested from your answers" (Rule) dashed tick rows; Strengths; Limits; Clinical interpretation (Required, "In your own words · AI never writes this"); Recommendations; Agreed next step                                                                                                                                                         | Suggestions come from items and `ruleResults`. Ticking adds a chip, never interpretation text                                 |
| 4 Report & sign  | "Assessment report · Built from your answers · looks exactly like the PDF", Preview PDF; the paper with Medisense letterhead, CONFIDENTIAL, details grid, numbered sections each with Edit, findings table (Area · activity / Help needed / Measure / How we know), signature strip; rail Before signing, Ready tag, Optional; Sign the report card | Page and PDF must be built from the same data (`report-paper.ts`). Add the findings table to both. Print only filled sections |

### 8.4 Signing

- For assessments that use items: consent given; every item in the chosen areas scored or "Not assessed" with a reason; interpretation; next step; and at least one starred baseline when the next step is to start a treatment plan. Add these to `reportBlockers`, on the server too.
- For older drafts with no items, keep today's blockers, so none gets stuck.
- Each unmet row in the rail is a link to the field.
- Signature shows name, profession, AHPRA number and time. The number is in the staff record's credential of kind "Registration" (`src/server/staff.ts`); store a copy with the signature. If it is missing, show "Registration not recorded" and let the person sign. Exercise Physiology is registered with ESSA, so use the credential's own body name.

**Keep working:** offline edits (`use-queued.ts`), recording and audio, escalation to the Clinical Lead, co-sign, comments, own report sections, amendments, reopen, PDF, telehealth assessments, all disciplines, cancelled and read-only views.

**Tests:** schema defaults on an old record, `ot-item` merge, blockers for old and new drafts, program and area suggestion rules, findings rows in `pdf.test.ts`.

**Propagate:** the same step cards, tick cards, rail and footer go to the first-visit flow (`first-visit-flow.tsx`), `src/features/live/assessment/*` and `assess-workspace.tsx` where still reachable. Clinical work (`/therapist/records`) and `/therapist/assessments` lists get the new tags, program and stage.

## 9. Plan and goals

Frames 15–21. Files: `unified/plan-*.tsx`, `plan-paper.ts`, `src/lib/live/tplan.ts`, `src/server/tplan.ts`, `plan-dates.ts`, `plan-workspace.tsx`.

### 9.1 Draft (frames 15–17)

| Part                     | Build                                                                                                                                                                                                                                                                                           | Gap and fill                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Goals                  | Suggested goals as tick cards from starred results and the patient's priorities; open goal shows a locked Baseline, Target, Conditions, By; "How we'll get there" ink chips + Add; blue SMART line; closed goals on one line "2 → 5 of 5 by Fri 5 Feb", Edit; own-goal input; amber Scope check | `GoalDto` already has unit, baseline, target, context and target date, but `plan-goals.tsx` only edits /10 goals. Edit any unit. Ticking a suggestion calls the existing `goal` action with type Numeric, the item's value and unit, and the item id in a new optional `sourceItem`, so the baseline stays locked. Direction follows: target above baseline = Increase. Existing /10 goals and ratings still work |
| 2 Sessions               | Number, first session, setting, delivered by; How often, Which days, Session length chips; green summary strip with date chips and "+5 more"; review date and session                                                                                                                           | Exists. Restyle. Show the total from frequency × weeks. Dates fall Monday to Friday. Public holidays aren't known to the app: add a small list of Queensland holidays as reviewed data, skip them in `sessionDates` callers that book, and say so in the strip. Test it                                                                                                                                           |
| 3 Actions & home program | Text, ink owner pill, due date, ×; add row with Owner ▾, Due ▾, Add; home program chips                                                                                                                                                                                                         | `PlanOtDto.actions` has no due date. Add optional `due` and `status`. When the plan is signed, an action with a due date becomes one follow-up task, with an idempotency key so signing a revision never makes a duplicate                                                                                                                                                                                        |
| 4 Agree & sign           | "Why this plan", prefilled from the signed interpretation; two tick cards (agreed with the patient, risks understood); Sign plan                                                                                                                                                                | Uses the existing header fields                                                                                                                                                                                                                                                                                                                                                                                   |
| Rail                     | Before signing n of 4 with Sign plan and "what happens after"; From the assessment facts                                                                                                                                                                                                        | Required: a goal with baseline, target and date; sessions set; agreement; why                                                                                                                                                                                                                                                                                                                                     |

"Scope check" is a rule: it lists goals or interventions outside the discipline or the approved number of sessions, when those are known. It advises; it doesn't block beyond today's rules.

### 9.2 Plan as a report (frames 18–20)

Centred paper about 750px in the frame (915 real), toolbar Back to plan / "Preview · looks exactly like the PDF" / Download PDF / Sign & send. Sections: Patient, Why this plan, Priorities, Goals (#, Goal, Measure, Baseline, Target, By), Sessions, Interventions, Actions (who, due), Agreement, signature with AHPRA, Sent to. Page and PDF share `plan-paper.ts`. "Sign & send" signs, then uses the existing plan `share` action; it always shows who will receive it first and asks to confirm.

### 9.3 Signed plan (frame 21)

Four tiles (Goals, Sessions, Visits, Review), goal cards "8 → 12 → 20 min" with On track / Slow / Not measured yet, Revise plan (v2), Plan PDF, home program and actions; rail Next step, Plan facts, Versions.

Status rule, one helper used everywhere and marked Rule: no result after the baseline → Not measured yet; target reached → Achieved; share of target covered at or above share of sessions attended → On track; otherwise Slow. Handle decreasing goals. Unit test it.

**Keep working:** AI goal wording (AI draft, approved by a person), co-sign, booking on sign, revise, decline, pause, sharing and revoke, offline drafts, plans without an assessment.

**Propagate:** `/therapist/plans/[id]`, `plan-list.tsx`, `plan-editor.tsx` and the plan part of the patient profile use the same goal card and paper.

## 10. Sessions list and the four session steps

Frames 23, 24, 26–29. Files: `unified/sessions-list.tsx`, `sessions-tab.tsx`, `session-page.tsx`, `session-optimistic.ts`, `src/lib/live/sessions.ts`, `src/server/sessions.ts`, `plan-sessions.ts`, `goal-progress.ts`.

**List:** four tiles (Sessions, Attendance, Goal results, Notes); Goal progress; table Session / When / Attendance / Goal results / Note / action; today's row tinted with Record session; Review tag on the review session; rail Next step, Before the visit, Follow-ups.

**Steps:** header "← My sessions {Name} Home visit · OT · Session 3 of 8 · SES-…", Full record, Live; precautions and "Draft autosaved 11:02"; four tinted step cards; one centred panel.

| Reference                                                                                                   | Gap                                                 | Fill                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Attended, Late, Cancelled, Did not attend                                                                   | No Late                                             | Late is attended with an optional `late: true` and minutes. Attendance values in storage don't change                                                             |
| Start and end time editable                                                                                 | `times` action exists                               | Edit inline. A change still asks for its reason                                                                                                                   |
| Who is present, + Other; Safety All clear / Concern; Remember box                                           | Exists as attendees, safety, precautions            | Re-lay. A concern keeps today's escalation                                                                                                                        |
| Recording consent Yes / No; No skips step 2                                                                 | `check-in.record` exists                            | No shows step 2 as "Recording off" and moves on. Recording stays off until consent is given                                                                       |
| **Goal result today, in the goal's own unit**, beside Baseline, Last session, Target, with ▲ and conditions | Sessions save "Worse / Better" ratings (`GAS_UNIT`) | Save with the existing `intervention` action: `resultType` Numeric, `result`, the goal's `unit`, `goalIds`. No schema change                                      |
| "Not measured today because…"                                                                               | None                                                | Optional `notMeasured: Record<goalId, string>` on the session, with reasons Not today's focus, Patient tired or unwell, Ran out of time, Equipment missing, Other |
| What was done, response, home program, safety issues chips                                                  | Partly                                              | Chips from the plan's interventions and home program. Save as optional fields so they reload, and feed the note                                                   |
| AI-drafted note; Dictate, Edit, "I've checked this note"                                                    | `ai-note`, `verify-ai` exist                        | Draft from ticks and results. The tick calls `verify-ai`. With AI off, an empty note with a plain template from the ticks                                         |
| Follow-ups + Add                                                                                            | `end.followUps` exists                              | Keep the choice "No follow-up planned"                                                                                                                            |

**Signing a session needs:** checked in; a result or reason for every live goal; note of at least 50 characters, ticked as checked; end time. Server-side too. Notes for visits without a plan have no goal rule. A note unsigned after 2 business days shows as late; use the existing lateness rule if there is one.

**Changing from ratings to results.** In `recordGoalProgress` and `goal-progress.ts`, accept a numeric result whose unit equals the goal's unit: it updates `current` and adds a history entry. Keep reading old `GAS_UNIT` ratings: old sessions show "Better" as text and are left out of number comparisons. Goals with no numeric unit keep the five-word scale, in ink chips. A plan can therefore hold both; test that.

**Keep working:** telehealth sessions and room recording, no-show, cancel and abort, conflicts between devices, offline queue, addenda, assessment visits, billing verification task, `/therapist/sessions/[id]` for old sessions, and the phone app, which reads the same records.

**Propagate:** `session-workspace.tsx` ("Full record") and `session-list.tsx` show measured results and the same tags. Check `/mobile/therapist` and the patient's progress view still show sensible values with the new results.

## 11. Notes and the AI note

Frames 30, 31. Files: `notes-page.tsx`, `doc-workspace.tsx`, `src/lib/live/docs.ts`.

- **Header card:** ink avatar, "← Notes · DOC-… · autosaved", "Session note: {Name}", tags, Draft, More ▾.
- **Three step cards:** Capture, Draft, Review & sign. They replace seven tabs: overview, capture and transcript → Capture; draft → Draft; sign → Review & sign. Share and history move to More ▾. Keep the old `?tab=` values working with a map like `places.ts`.
- **Draft:** goal results table; "What was done" ink chips; the session note in a dashed box with Reported, Observed, Progress & plan and inline source chips (S3, G1), Redraft, Edit all; follow-ups AI suggests, with Dismiss / Accept.
- **Rail:** Sources for the draft (tick boxes), AI checks, Time & billing, ← Capture / Next: Review & sign.

This is a re-layout: sections, `cites`, sources, warnings and actions already exist in `docs.ts`. Map SOAP to the three headings for display only and keep the stored fields. "Accept" on a follow-up creates the task; nothing is created before that. "AI checks" lists existing warnings; a missing source or unsupported statement links to its place.

**Notes list page:** type chips (All, Assessment, Session, Contact) with counts, program filter, lateness tag, "Write note".

**Keep working:** dictation, upload, transcript with corrections, redraft keeping edits, sign, amend, share, versions, AI off.

**Propagate:** `record-page.tsx`, `/therapist/ai`, and contact notes use the same note box, source chips and sign card.

## 12. Review and progress report

Frames 33–37 and 42. Files: `unified/progress-tab.tsx`, `review-checks.ts`, `review-rail.tsx`, `review-paper.ts`, `src/server/assess.ts` (`ot-review`, `ot-review-sign`), `src/server/tplan.ts`.

| Reference                                                                                | Gap                                    | Fill                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tiles: Sessions, Hours delivered, Goal results recorded, Home program                    | Partly                                 | Compute from sessions                                                                                                                                                                    |
| Re-measure each goal: Baseline, Last session, **Measured today**, Target; "% of the way" | Only COPM 1–10 scores                  | Optional `review.goals: Record<goalId, { measured: string; conditions: string; decision: string; wording: string; target: string; by: string }>`. COPM re-score stays, shown as optional |
| Decision per goal: Achieved, Continue, Modify, Stop                                      | None                                   | Coloured pills. Modify opens New wording, New target, By                                                                                                                                 |
| Outcome cards: Continue · plan v2, Reassess first, Discharge, Refer on                   | Continue plan, Revise goals, Discharge | Extend the list; the old values stay readable                                                                                                                                            |
| "Sign review → create plan v2"                                                           | Only "Revise goals" makes a version    | See below                                                                                                                                                                                |
| Rail: Before signing, Reports with status and PDF, Blocking a goal                       | Partly                                 | "Blocking a goal" lists overdue plan actions linked to a goal                                                                                                                            |
| Progress report with Edit on each section, Send to chips, Sign and send                  | Preview only                           | Optional `review.sections`, the same shape as `report.sections`. Page and PDF share `review-paper.ts`                                                                                    |

**On signing,** the server does this in order, and repeating it must be safe:

1. Record each measured value through the plan `measure` action.
2. **Continue · plan v2:** if every goal is Continue with no change, continue the same plan with a new review date. If any goal is Achieved, Modify or Stop, draft v2 with `reviseVersion`, carry the changes into v2, and open it. The therapist signs v2; v1 stays active until then.
3. **Reassess first:** continue the plan and create a reassessment task. **Refer on:** continue and create a referral task. Neither books or sends by itself.
4. **Discharge:** existing path: needs outcomes and a signature.

**Required to sign:** all notes signed, a final result for every goal (or Stop with a reason), a decision per goal, an outcome, and the reviewed-with tick. Give the API the same rules. Reviews already in progress keep their scores and only need the new parts.

**Send to:** only people on the record with consent to share; show the list before sending. Use the sharing that exists. Where only naming recipients exists today, keep the current words ("nothing is sent from here") and label the button "Sign report". Don't pretend to send.

**Keep working:** `pr-review`, `pr-goals`, `pr-sign` anchors, discharge reasons, the notes format in `review-paper.ts` (tested), existing signed reviews.

**Propagate:** `/therapist/progress`, `episode-workspace.tsx` and `progress/reports/[id]` get the same goal tiles, paper, Before signing list and Reports card.

## 13. Patient profile

Frames 38–41. Files: `src/features/live/profile/*` (shared by `/therapist/patients/[id]` and `/care/[clientId]`), `patient-list.tsx`.

1. **Header card:** ← Patients, 62px ink avatar, name, "74 years · suburb · funding · MRN", tags (Active · 3 therapies, Risks not reviewed, Interpreter); ··· More, Open next visit, + Book visit.
2. **Tab bar in a card,** current tab light green, counts in small pills: Overview, Therapies, Visits, Documents & reports, Details, History.
3. **Therapies:** one chip per service with a status dot and stage, + Add therapy; the therapy card with journey, overdue tag, Book visit and "Open OT care →"; Current / History switch.
4. **Current:** two columns, about 515 : 645. Left, current assessment: Consent / Present / Areas tiles, key results table, interpretation quote with a green left edge, recommendations, strip for a reassessment in progress, View full report. Right, active plan: Sessions / Dates / Review tiles, goal cards, interventions, actions with status, View plan, Revise plan (v2), Start review. Then earlier episodes, "Open (read only) →".
5. **History:** Assessments / Treatment plans switch (ink), rows, and a right drawer: ref · version, Superseded, read-only notice, final result per goal, sessions and interventions, "What changed in the next version", Download PDF, Open full plan, Previous / Next.

| Gap                                            | Fill                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three tabs now (Treatments, Details, Activity) | Move each existing panel: Overview = summary, next visit, precautions, outstanding items; Visits = booking and visits; Documents & reports = files, reports, notes; Details = contacts, consent, funding summary, app access, embedded phone; History = activity timeline. Extend the `legacy` map so old `?tab=` links still land |
| Version comparison                             | Pure helper `planChanges(previous, next)`: goals added, stopped, reworded, new target or date, sessions, interventions. Test it. Show changed cells in amber                                                                                                                                                                       |
| Key results                                    | From starred items; for older assessments, from scores and observed function. Hide the table when there are none                                                                                                                                                                                                                   |
| Action status                                  | `status` and `due` from section 9                                                                                                                                                                                                                                                                                                  |
| Superseded versions                            | Already stored through `supersedes`. Reading one must never offer an edit                                                                                                                                                                                                                                                          |

Hide clinical content from roles that can't see it today. This page is shared: check it as therapist, admin, supervisor and Clinical Lead, and confirm the same data is hidden as before.

**Keep working:** discharge, intake completion, clinical review, booking, add service, status control, consent, contacts, documents, app access, phone preview, patients with no assessment, one therapy, or a discharge.

**Propagate:** `patient-list.tsx` (avatar, program and stage tags, program chips, next visit), `patients-hub.tsx`, `participant-profile.tsx`, `/care/[clientId]`, and the `clients` list rows.

## 14. The remaining therapist pages

The frames don't show these. Apply the finished parts so no page looks like the old design. **No behaviour changes here.**

**14a, therapist pages:** `/therapist/records` (Clinical work), `/therapist/coordination` and `[id]` and `/therapist/tasks` (Follow-ups), `/therapist/progress` and reports, Messages, `/therapist/workspace`, `/therapist` (new patients), `/therapist/ai`, `/therapist/reports`, leave, timesheet, earnings, telehealth recordings, therapist profile. For each: page header, filter chips in ink, tags, buttons, table header, rail cards, empty, loading and error states.

**14b, everyone else:** Leadership, Admin and Supervisor pages. Colours and shared parts come from the theme; fix only what looks broken. KPI figures in `docs/demo-dataset.md` don't change.

Skeletons must match the new layouts, so pages don't jump when loaded. Update the guides and any in-app help that name old tabs.

## 15. Final acceptance

Do all of it. Put results in the progress file, with failures stated as failures.

1. **Commands:** `pnpm check`, `pnpm check:design`, `pnpm build` pass.
2. **Frames:** for every UI frame (04–06, 08–13, 15–21, 23–31, 33–41) a side-by-side image exists and has been looked at. Differences left are only those in section 1 or listed under Decisions.
3. **One full run in the browser** on a new test patient: Today → Prepare → assessment steps 1–4 with three measured items and two stars → sign → plan with goals from those baselines → sign and book → session with one measured goal and one "not measured" → AI note → sign → second session marked Late → review with Achieved, Continue and Modify → sign → plan v2 drafted with the changes → sign v2 → profile shows v2 as current and v1 in History, read-only, with the right "what changed" → download all four PDFs and compare them with the page.
4. **Old records:** open a signed assessment, plan, session and review made before this work, and an old draft of each. Nothing missing, nothing blocked, no error.
5. **Feature inventory** from section 2: every line works or says where it moved.
6. **Roles:** therapist, admin, supervisor, Clinical Lead, leadership. Permission tests pass. A patient sees no clinical notes, risks or recordings.
7. **AI off:** no AI labels or drafts anywhere on the therapist side, and the full run in step 3 can still be finished by hand.
8. **AI failure:** with the provider failing, every draft box shows a message and Retry, and typed text is kept.
9. **Themes:** Clinical Ink, Navy rail, High Contrast and Premium Dark on Today, workspace, session steps and profile.
10. **Widths:** 1480, 1280, 1024, 768, 390. No sideways scroll; the rail drops under the main column; tables become cards; drawers become bottom sheets.
11. **Accessibility:** keyboard only through one assessment item, one session and the visit drawer; focus visible on ink chips; focus returns when a drawer closes; state never shown by colour alone; reduced motion respected.
12. **Regression controls:** `/mobile/therapist`, `/mobile/patient`, `/login` and the video room match their "before" images.
13. **Clean-up:** remove unused components, styles and the old `KpiBand` if nothing uses it. No `TODO`s, no raw colours in components, no sample names in code.

Finish with a short summary for the user: what changed, what was decided, test data created, and anything that doesn't match a frame and why.

## Appendix A: saved data added

All optional, all additive, all read with a default.

| Record                                           | Field                                                        | Section  |
| ------------------------------------------------ | ------------------------------------------------------------ | -------- |
| Assessment `ot`                                  | `items`, `recommendations`                                   | 8        |
| Assessment `ot.review`                           | `goals`, `sections`; more outcomes                           | 12       |
| Signatures                                       | `registration: { body, number }`                             | 8, 9, 12 |
| Plan goal                                        | `sourceItem`                                                 | 9        |
| Plan action                                      | `due`, `status`                                              | 9        |
| Session                                          | `late`, `notMeasured`, what was done, response, home program | 10       |
| Visit                                            | `onTheWayAt`                                                 | 7        |
| Today and visit responses (computed, not stored) | `program`, readiness, notes by type, plans with no visit     | 6        |

Any new response field must pass the role checks of the endpoint it is on.

## Appendix B: which frame belongs where

| Frames                | Screen                        | Section      |
| --------------------- | ----------------------------- | ------------ |
| 04–06                 | Today                         | 5, 6         |
| 08–13                 | Assessment steps 1–4          | 8            |
| 15–17                 | Plan draft                    | 9            |
| 18–20                 | Plan report                   | 9            |
| 21                    | Signed plan                   | 9            |
| 23–24                 | Sessions list                 | 10           |
| 25                    | Schedule and visit drawer     | 7            |
| 26–29                 | Session steps                 | 10           |
| 30–31                 | AI note                       | 11           |
| 33–35                 | Review                        | 12           |
| 36–37                 | Progress report               | 12           |
| 38–41                 | Patient profile and history   | 13           |
| 42                    | Required before signing       | 8, 9, 10, 12 |
| 00–03, 07, 14, 22, 32 | Slides only, nothing to build | –            |
