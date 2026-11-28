# Mobile apps redesign plan

Handoff for the implementing agent (Sonnet 5.5). Read all of it before you edit anything.

**Goal:** every screen of every mobile app should look like the approved reference,
[`design-reference/mobile-home-reference.webp`](../design-reference/mobile-home-reference.webp)
(the patient app home). Colours must still follow the active theme and accent. Nothing is
hard-coded green, so the same screens look right in Blue, Navy rail, Midnight and the others.

**This is a visual refinement only.** Data, API calls, routes, tab ids, state, sheets, flows,
audit entries, AI guardrails and copy meaning all stay as they are. If a step seems to need a
behaviour change, stop and leave it out.

---

## 0. Read first

- `CLAUDE.md` and `CLAUDE.design.md`. Every rule there still applies unless §2 below lists an
  exception.
- `src/features/mobile/phone-frame.tsx` is the shared shell: `PhoneFrame`, `AppHeader`, `AppCard`,
  `AppSection`, `AppEmpty`, `AppSheet`, `AppWebView`, `IconBadge`. Most of the redesign happens
  here, and every screen inherits it.
- `src/app/globals.css` holds the tokens. Read one full theme block, for example
  `:root[data-theme="green"]`, plus the `data-accent` and `data-scheme="dark"` blocks.

## 1. The apps and their screens (scope)

| App             | Route               | Entry component                                        | Tabs                                                                               |
| --------------- | ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Patient         | `/mobile/patient`   | `src/features/live/client-app.tsx` → `ClientApp`       | Home · Visits · My care · Messages · Me                                            |
| Therapist       | `/mobile/therapist` | `src/features/live/therapist-app.tsx` → `TherapistApp` | Today · Schedule · Patients · Clinical · Messages (+ Tasks, Me reached from Today) |
| Staff / Admin   | `/mobile/staff`     | `src/features/live/admin-app.tsx` → `AdminApp`         | Home · Schedule · Ask AI · Chat · Work · Me                                        |
| Family (sample) | `/mobile/family`    | `src/features/mobile/family-app.tsx` → `FamilyApp`     | Home · Visits · Progress · Messages · More                                         |

Files that render inside the phone and must be restyled (they all import from `phone-frame`):

```
src/features/mobile/phone-frame.tsx        shared shell (Phase 1)
src/features/live/client-app.tsx           patient: sign-in, welcome, messages, me, banner
src/features/live/patient-home.tsx         patient: home, NextVisit, Journey, care team
src/features/live/patient-portal.tsx       patient: home tiles, Visits, My care, Me + all their sheets
src/features/live/enhance-patient.tsx      patient: Ask Medisense card, concern, follow-ups, coach, check-in
src/features/live/patient-progress.tsx     patient: progress block in My care
src/features/live/patient-panels.tsx       patient: details, sign-in card, rate visit
src/features/live/client-visits.tsx        patient visit list parts
src/features/live/app-referral.tsx         referral overlay, pending referral, sent card
src/features/live/app-assessment.tsx       in-app assessment
src/features/live/therapist-app.tsx        therapist: every tab and sheet
src/features/live/enhance-therapist.tsx    therapist AI inbox and related cards
src/features/live/admin-app.tsx            admin: every tab and sheet
src/features/live/admin-agent.tsx          admin: agent / ask chat parts
src/features/live/agent-ui.tsx             shared agent chat UI
src/features/live/booking-agent.tsx        booking agent (opened in a sheet)
src/features/live/staff-inbox.tsx          staff inbox list
src/features/mobile/family-app.tsx         family: every tab
src/features/live/chat-overlay.tsx         chat screen (all apps)
src/features/live/conversations.tsx        conversation list (all apps)
src/features/live/sign-in-form.tsx         sign-in form (all apps)
src/features/live/cancel-visit.tsx         cancel / change sheet
```

Out of scope:

- `src/features/mobile/staff-app.tsx`. Nothing imports it (the staff route uses `AdminApp`). Leave
  it alone.
- The pages shown inside `AppWebView` (they are desktop portal pages). Restyle only the
  `AppWebView` header.
- `/portal` (web family portal preview).
- Anything outside the phone: the desktop description column and the device switch in
  `PhoneFrame`.

## 2. Rule exceptions this design needs (approved with this plan)

The reference breaks a few desktop rules. Allow these **inside the mobile apps only**, then
record them as a new "Mobile apps" bullet list in `CLAUDE.design.md` §11 so later work doesn't
undo them:

1. **Bold sans headings.** Greetings, card titles and hero figures use the sans face at 700
   (`type-app-title`, §3.2), not `type-display`. Display serif is no longer used inside the
   phone.
2. **Accent on hero surfaces.** The "next thing" hero card (next visit, today's briefing) is
   `bg-accent-fill text-on-accent`, and the second line of the greeting (the person's name) is
   `text-accent`.
3. **Soft shadow on resting cards.** Mobile cards keep `shadow-lift`, as they already do. No new
   shadow values.
4. **Decorative header shape.** A flat, layered "hills" shape behind the header, drawn in
   `accent-tint` with opacity. **No gradients.** It's an inline SVG with flat fills only.

These rules stay in force without exceptions: no gradients (the reference's green gradient
becomes a flat `bg-accent-fill`), no sparkle icons (the reference's sparkle becomes `AiMark`), no
raw colours, no glassmorphism (remove the `backdrop-blur-xl` on the tab bar), AI labelled as AI,
AA contrast in every theme × accent, 44px touch targets.

## 3. Design language: what the reference is made of

Measured at 390px wide (the phone is `w-95`, about 380px).

### 3.1 Page

- Background `bg-page`. Content gutter **16px** (`px-4`). Vertical rhythm between blocks **12px**
  (`gap-3`); between a section heading and its card **8px**.
- There's no visible scrollbar (`no-scrollbar` is already there).

### 3.2 Type (add these utilities to `globals.css`, sans only, token sizes)

| Utility                                | Use                                                                          | Spec                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `type-app-hero`                        | Greeting ("Good afternoon, / Harper")                                        | `font-sans`, 700, 32px/36px, tracking -0.02em                                                                          |
| `type-app-title`                       | Section titles ("For you today", "Your care team"), hero numbers ("4:00 pm") | `font-sans`, 700, 20px/26px (hero numbers 28px via `text-[28px]` is **not** allowed, so add `--text-app-figure: 28px`) |
| `type-app-card`                        | Card titles ("Ask Medisense", list row titles)                               | `font-sans`, 600–700, 16px/22px (row titles 15px semibold)                                                             |
| existing `text-small` / `text-caption` | Sub-lines                                                                    | `text-ink-500` / `text-ink-700`                                                                                        |

Add the needed size tokens (`--text-app-hero`, `--text-app-figure`) once in the base `@theme`.
They don't change per theme. Give each new utility the `data-text="large|larger"` scaling the
existing sizes already get.

Small uppercase eyebrows (`label-caps`) go away inside the app. The reference uses sentence case,
like "Saturday, 28 November" in `text-small text-ink-500`.

### 3.3 Surfaces

| Piece             | Classes                                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card              | `rounded-card bg-surface border border-border/60 shadow-lift` (border is almost invisible, the shadow does the work)                                                              |
| Grouped list card | Same card with `p-0` and rows divided by `divide-y divide-border` inset 16px from the left of the text (`[&>li]:ml-16`-style inset or per-row `border-b` starting after the icon) |
| Hero card         | `rounded-card bg-accent-fill text-on-accent p-4`, with no border. Inner divider `border-on-accent/20`. Watermark icon (see 3.6)                                                   |
| Sheet             | Keep `AppSheet`. Top radius `rounded-t-sheet`. Add a 36×4 grab handle (`bg-border-strong rounded-full mx-auto mt-2`). The title uses `type-app-title`                             |

### 3.4 Icon tiles: the main visual motif

The reference's rows all start with a **soft tinted rounded-square tile** that holds a coloured
outline icon (orange document, green book, blue calendar, purple coins). Today `IconBadge` is a
**solid** fill with a white icon. Change it:

- Add `variant?: "soft" | "solid"` to `IconBadge`, with `"soft"` as the **default**. Keep
  `"solid"` for any place that needs it, though nothing should.
- Soft = `bg-{tone}/12 text-{tone} rounded-control`. The icon is stroke 1.75 at 50% of the tile. Sizes: **44** (feature rows), **40** (list rows), **48**
  (stat tiles).
- Tone map for soft. Every value is a token with Tailwind opacity, so it follows the theme:
  `blue → series-1`, `orange → series-2`, `teal → series-3`, `violet → series-4`,
  `green → healthy`, `amber → watch`, `red → over`, `indigo → available`, `ink → ink-700`, and add
  `accent → accent`.
- Contrast: the icon is a non-text graphic and needs 3:1 against its tile. Check `series-2`
  (orange) and `watch` in light themes. Where one fails, use the matching `-ink`/text token if it
  exists (for example `text-watch`, not `text-watch-dot`).
- **Meaning stays consistent across apps.** Use one tone per kind of thing everywhere:
  visits/calendar = `blue`, documents/forms/referrals = `orange`, plans/goals/progress = `green`,
  money/invoices/pay = `violet`, messages = `accent`, tasks = `teal`, alerts/concerns = `red`,
  AI = `accent` tile with `AiMark` (never violet; purple AI colours are banned). Put this map in
  one exported constant, `kindTone`, in `phone-frame.tsx`, and use it everywhere instead of
  choosing per screen.

### 3.5 Pills, counts and badges

- Count pill (for example "7 items ›"): `rounded-full bg-accent-tint text-accent text-caption
font-semibold px-3 h-7` with a trailing `ChevronRight size-3.5`. It replaces the black number
  circle in "For you today".
- Hero chip ("In 4 days"): `rounded-full bg-on-accent/15 text-on-accent px-3 h-8 text-small
font-semibold`.
- Unread badge on tab icons and the bell: `bg-over-dot text-on-accent`, ring `border-2
border-surface`. It already exists in `SectionButton`; reuse it for the bell.
- Status `Tag` (Healthy/Watch/At Risk, and so on) is unchanged. It's still the one primary status per
  row.

### 3.6 Decorative layers

- **Header hills:** new `AppHeaderArt` component. It's an inline SVG of 2–3 overlapping flat wave
  shapes, `fill-accent-tint` at opacity 1 / .7 / .5, absolutely positioned top-right behind the
  header text, `aria-hidden`, `pointer-events-none`. Use it on **landing tabs only** (patient
  Home, therapist Today, admin Home, family Home). Other tabs get a plain header.
- **Hero watermark:** a large lucide icon (CalendarDays for visits, Sunrise for briefing) at
  `size-24 text-on-accent/10`, absolutely positioned at the right middle, `aria-hidden`.

### 3.7 Bottom tab bar (`SectionButton` + phone `<nav>`)

The current bar is already close. Change it to:

- `bg-surface` with a solid surface and `border-t border-border`. **Remove `bg-surface/90
backdrop-blur-xl`** (glassmorphism).
- Active tab: pill `h-9 w-16 rounded-full bg-accent-tint`, icon `text-accent` **filled**
  (lucide has no filled variants, so keep stroke 2.25 and add `fill-accent/15`). Label
  `text-caption font-semibold text-accent`.
- Inactive: icon `text-ink-500` stroke 1.75, label `text-caption font-medium text-ink-500`.
- Label size goes from `text-label` (11px) to `text-caption` (12px), as in the reference.
- The tablet rail uses the same component, so it inherits the change.

### 3.8 Status bar and brand row

- The `StatusBar` stays, but it should sit on the header's own background so the hills show
  through (`bg-transparent` when the page header has art, otherwise `bg-page`).
- New **brand row** at the top of landing tabs: `BrandMark` (new, see §4.1) + "Medisense" in
  `text-[20px]` → add `--text-app-brand: 20px` + `font-bold tracking-tight text-ink-900` on the left;
  on the right a bell button (`size-11`, `rounded-full`, optional unread dot) and the avatar
  (`size-14`, `ring-4 ring-surface`, live presence dot `bg-healthy-dot` / `bg-watch-dot` as today).

## 4. Phase 1: shared shell (`phone-frame.tsx` + `globals.css`)

Do this first and get it reviewed. Phases 2–5 mostly swap components.

1. **Tokens/utilities** (globals.css): `--text-app-hero`, `--text-app-figure`, `--text-app-brand`;
   utilities `type-app-hero`, `type-app-title`, `type-app-card`; large-text scaling.
2. **`BrandMark`** (new, in `phone-frame.tsx`): two-leaf mark as inline SVG, `fill-accent` for the
   left leaf and `fill-accent-fill` for the right. It's drawn from scratch, isn't copied from
   anywhere, and has no hex values.
3. **`AppHeader`**: new props, all optional, so existing calls keep working:
   - `variant: "landing" | "plain"` (default `"plain"`).
   - `landing` renders the brand row (§3.8), `AppHeaderArt`, the eyebrow as a sentence-case date line,
     and the title in `type-app-hero` split over two lines: `greeting,` / `name` in `text-accent`.
     Take a new `name?: string` prop for the second line. When it's absent, render `title` on one
     line.
   - `plain`: `px-4 pt-14 pb-4`, eyebrow `text-small text-ink-500` (no caps), title
     `type-app-title text-[26px]` → use `--text-app-figure`-like token `--text-app-page: 26px`.
     `aside` stays on the right.
   - Add `onBell?` and `bellCount?` for the landing variant.
4. **`AppHeroCard`** (new): the accent hero. Props `label` (with leading icon), `chip`, `watermark`
   icon, `children`, `footer`. Layout from the reference:
   - Row 1: icon + label (`type-app-card text-on-accent`), chip on the right.
   - Row 2: `children` (each app puts its date tile + time + discipline here).
   - Divider `border-on-accent/20`, then `footer` (avatar + name + sub-line, round ghost icon button
     `size-12 bg-on-accent/12`, and a primary pill button `bg-surface text-accent h-12 px-5
rounded-full font-semibold` with a leading icon).
5. **`DateTile`** (new): white tile `bg-surface text-ink-900 rounded-control w-[76px]` → define
   `w-19`, weekday `text-caption font-semibold text-ink-500`, day `type-app-figure` (700), month
   `text-caption font-bold text-accent`. Use it in every hero and visit list.
6. **`AppCard`**: apply §3.3. Title switches to `type-app-card`. Add `subtitle?` and keep `action`.
7. **`AppSection`**: the uppercase caps become `type-app-title` with an optional `subtitle` (for example
   "Needs your attention") and `action` (count pill, §3.5). `mt-6 mb-2 px-0.5`.
8. **`AppListCard` + `AppRow`** (new): the grouped list used by "For you today", "Your care team",
   messages, documents, invoices and tasks. `AppRow` props: `icon` + `tone` _or_ `avatar`, `title`,
   `subtitle`, `meta?` (right-aligned text), `trailing?` (defaults to `ChevronRight text-ink-400`),
   `onClick`, `badge?`. Row height ≥ 64px, padding `px-4 py-3`, title `type-app-card text-[15px]`
   → use `text-body font-semibold`, subtitle `text-small text-ink-500` truncate. The divider is
   inset to start at the text.
9. **`AppStatTiles`** (new): the 3-up tiles ("5 Visits / 2 New files / $608.79 To pay"). These are
   separate cards in a `grid grid-cols-3 gap-3`, not one divided strip. Each is a card with `p-3`,
   soft `IconBadge` 48 on the left, value `type-app-title`, and label `text-small text-ink-700`. On
   narrow widths (`@max-[360px]`) the icon stacks above the value. Long values like `$608.79` must
   not wrap. Use `tabular-nums whitespace-nowrap` and let the text shrink to `text-section`.
10. **`AppFeatureCard`** (new): the "Ask Medisense" pattern. It's a card with a 56px soft tile + title +
    sub-line + chevron, then an optional split footer of 2 actions separated by a 1px vertical
    rule. A destructive/alert action uses `text-over` with its icon.
11. **`IconBadge`**: the soft variant and `kindTone` (§3.4).
12. **`AppEmpty`**: soft tile instead of the ringed circle. The title uses `type-app-card`; keep the dashed
    border.
13. **`AppSheet`**: grab handle, title `type-app-title`, close button `size-10 bg-sunken`, and the
    footer buttons are full-width `rounded-full h-12`.
14. **`AppWebView`** header: `bg-page`, back button `size-10 rounded-full bg-surface shadow-lift`,
    title `type-app-card`.
15. **Tab bar** (§3.7) and **status bar** (§3.8).
16. **Buttons inside the phone**: primary actions are `rounded-full h-12`. Add a `shape="pill"`
    option to `Button` in `src/components/ui/button.tsx` (default unchanged) rather than
    restyling `Button` globally.

Acceptance for Phase 1: `/mobile/patient` already looks noticeably closer without screen edits,
and no screen is broken in any theme.

## 5. Phase 2: patient app (matches the reference one to one)

**Home** (`patient-home.tsx`, `patient-portal.tsx` `PortalHomeCards`, `enhance-patient.tsx`
`PatientAiHome`, `client-app.tsx`). The order must match the reference:

1. `AppHeader variant="landing"`: date line, greeting / first name, bell (count = unread
   notifications or messages, opens Messages tab), avatar with presence dot (tap → Me).
2. `NextVisit` → `AppHeroCard` with label "Your next visit", chip = `countdown()`, `DateTile`,
   time in `type-app-figure` with a `Clock` icon, discipline with a `Stethoscope` icon, footer =
   clinician avatar + name + "Your clinician", message icon button, **Change** pill with a
   `RefreshCw` icon. Keep the series text ("visit 2 of 6") as a third line under the discipline
   if present.
3. `PatientAiHome` → `AppFeatureCard`: `AiMark` in an accent soft tile (**not** a sparkle and not
   `BotMessageSquare` violet), title "Ask Medisense", sub-line as today, footer actions
   "Report a concern" (`AlertTriangle`, `text-over`) and "My follow-ups" (`ClipboardList`,
   `text-ink-900`, with the count pill). The AI-off variant ("Book or change a visit") keeps the
   same card with a calendar tile. The caregiver banners above it become `AppCard`s with the soft
   tile.
4. `PortalHomeCards` tiles → `AppStatTiles` (Visits = blue calendar, New files = blue/orange
   document, To pay = violet coins).
5. "For you today" → `AppSection` (title + "Needs your attention" subtitle + count pill "{n}
   items ›") + `AppListCard` of `AppRow`s with the kind tones. The "All done" state is a
   `Tag tone="healthy"` in the action slot. The reference ID (`REF-MRN-…`) sub-line uses
   `font-mono text-caption`.
6. Rate-visit prompts become `AppRow`s with an amber star tile inside one `AppListCard`.
7. "Your care team" → `AppSection` + `AppListCard`, rows with 48px avatar, name, "Your
   occupational therapist", trailing `MessageCircle text-accent` (or the unread badge).
8. "{n} more visits booked" → single-row `AppListCard`: calendar tile, bold text, meta "after Wed,
   2 Dec, 4:00 pm", chevron.
9. `Journey` timeline: same structure, card per §3.3, header tile soft.

**Sign-in / welcome** (`client-app.tsx`): plain header with the brand row. Keep `WelcomeHero` but
remove the floating pill over the photo, put the `BrandMark` in the brand row instead, and turn the
three feature chips into soft tiles. "New to Medisense?" becomes an `AppHeroCard`-styled button
(accent fill, watermark `ClipboardPlus`).

**Visits** (`PortalVisits`, `VisitCard`, `VisitSheet`, `BookingSheet`, `client-visits.tsx`):
plain header "Visits". Group by "Upcoming" / "Past" with `AppSection`. Each visit is an `AppRow`-like
card with a **small `DateTile`** (56px) on the left, time + discipline, clinician, and a status `Tag`.
The next visit is the hero at the top. Sheets follow §4.13.

**My care** (`PortalCare`, `PlanCard`, `Spark`, `CheckIn`, `ActivitySheet`, `ClarifySheet`,
`PatientCareAi`, `CoachSheet`, `patient-progress.tsx`): plain header. Plan cards = `AppCard` with
a green book tile, "Read and acknowledge" as a pill primary button. Goal progress bars are
`h-2 rounded-full bg-accent-tint` with an `bg-accent-fill` fill. Sparklines keep chart tokens. AI coach
outputs keep `AiDraft`/`AiMark`.

**Messages** (`client-app.tsx` messages tab, `conversations.tsx`, `chat-overlay.tsx`): plain
header. The dark `bg-ink-900` team carousel cards become surface cards (avatar 56, name, discipline,
`Message` pill in `bg-accent-tint text-accent`). The conversation list moves into `AppListCard` with
avatar rows, last message as the subtitle, time as meta and the unread badge. Chat: incoming bubbles
`bg-surface shadow-lift`, outgoing `bg-accent-fill text-on-accent`, `rounded-card` with one
squared corner, and a composer in a `rounded-full` field with a round send button.

**Me** (`PortalMe`, `ProfileView`, `FundingView`, `DocumentsView`, `PaymentsView`,
`ReferralsView`, all their sheets, `patient-panels.tsx`): profile header card (avatar 64, name,
MRN in `font-mono`). Each sub-area is an `AppListCard` menu row with its kind tone. Detail
views use `AppRow` lists; amounts are right-aligned `meta`. Sign out is a full-width ghost
pill in `text-over`.

**Overlays**: `MessageBanner`: `rounded-card bg-surface shadow-overlay`, avatar 40 and the soft
tile style. `ReferralOverlay`/`PendingReferral`/`SentCard`: step headers use `type-app-title`, and
the progress uses the Journey style.

## 6. Phase 3: therapist app (`therapist-app.tsx`, `enhance-therapist.tsx`)

- **Today**: landing header (brand row, date, "Good morning, / {first}", bell = task/notification
  count, avatar → Me). The next-visit `bg-ink-900` section → `AppHeroCard` "Next visit", chip =
  `untilLabel`, a patient avatar + name (`type-app-title`) + discipline/series, `DateTile`-less
  time block (`type-app-figure` "9:30 am" + "to 10:30 am"), primary pill "Open briefing" /
  "Continue visit", and a message icon button if a conversation exists. `TherapistAiInbox` →
  `AppFeatureCard` with `AiMark`. "Your day" ring card → `AppStatTiles` (Visits done ring stays in
  the first tile at 48px; Notes to write = orange doc, Tasks = teal, New patients = blue). The
  booking-agent button becomes an `AppFeatureCard`. Later visits become `AppSection` "Later this week" +
  an `AppListCard` with small `DateTile`s.
- **Schedule**: plain header "My schedule". The day selector becomes a horizontal strip of 52px day
  pills (`rounded-control`, selected = `bg-accent-fill text-on-accent`, today = accent dot).
  Visits are rows with a time column, a status `Tag` and kind tiles.
- **Patients** + `PatientScreen`: plain header with the caseload count as the eyebrow. A search field
  `rounded-full bg-surface shadow-lift h-12`. Patient rows have a 48 avatar, name, funding ·
  suburb, and the primary status `Tag`. Inside `PatientScreen`: profile hero card (surface, not
  accent), `GoalCard` per §5 My care, and Measure/Goal/Observe sheets per §4.13.
- **Clinical**: the "Everything in the portal" grid becomes `AppListCard` groups with kind tiles that open
  `AppWebView`.
- **Tasks** + `TaskSheet`: segmented filter (keep the existing control, restyled `rounded-full`),
  task rows with teal tiles, overdue `Tag tone="over"`.
- **Messages**: same as patient messages.
- **Me**: profile card + menu `AppListCard` + sign out pill.
- **VisitSheet / NoteSheet / RequestSheet**: the sheet styling from §4.13. The note's AI draft
  keeps `surface-draft` + `AiMark` + approve flow unchanged. Facts lists become `dl` rows
  with `text-ink-500` labels and right-aligned values.

## 7. Phase 4: staff/admin app (`admin-app.tsx`, `admin-agent.tsx`, `agent-ui.tsx`, `booking-agent.tsx`, `staff-inbox.tsx`)

- **Home**: landing header (roles line under the greeting stays, `text-small text-ink-500`). The
  `bg-ink-900` "Today's briefing" → `AppHeroCard` (watermark `Sunrise`, chip = Live dot +
  "Live"). Headline in `type-app-title text-on-accent`. The briefing figures stay in a 2-col grid
  of `bg-on-accent/10 rounded-control` cells, figure `type-app-title`, label `text-caption`.
  The shortcuts (Booking agent, Ask Medisense, Work agent) become `AppStatTiles`-style feature tiles
  (Booking = blue, Ask = accent + `AiMark`, Work agent = accent + `AiMark`). Replace the `Bot`
  icon, a robot icon that is banned. The week bar chart is a card with `type-app-title` heading,
  bars `bg-accent-fill`, today `bg-accent`. Capacity uses a progress bar per §5. Open tasks go in an
  `AppListCard`.
- **Schedule** + `VisitSheet`: as in the therapist Schedule.
- **Ask AI** (`AskIntro`, `AskChat`, `OpsChat`, `Composer`, `Thinking`): the intro uses suggestion
  chips as `AppRow`s with an accent tile, chat bubbles as patient chat, and the composer as patient
  chat. `Thinking` stays as the calm shimmer (no typing effect). Tab icon `Bot` → `AiMark`-style
  icon or `MessageCircleQuestion` (no robot).
- **Chat** (`MessagesTab`, `staff-inbox.tsx`): segmented filter + conversation `AppListCard`.
- **Work**: like the therapist Clinical tab.
- **Me**: profile card + menu + sign out.

## 8. Phase 5: family app (`family-app.tsx`)

Sample data via `useDemoStore`. Keep every figure.

- **Home**: landing header "Hi, / {firstName}". The ring + sentence move into an `AppStatTiles`
  row (Home activities ring tile, Goals, Next visit). `VisitCard` → `AppHeroCard` with
  `DateTile` and a **Change** pill (opens `ChangePanel`). "Practice at home" → `AppCard` with check
  rows (`rounded-full` tick, `bg-accent-fill` when done). "{client}'s goals" → `AppListCard` row.
- **Visits / Progress / Messages / More**: plain headers. Lists as `AppListCard`, progress bars per
  §5, and More as a menu list.

## 9. Order of work and commits

One branch `feat/mobile-redesign` off the current branch. Commit after each phase. Use
Conventional Commits and lower case, with **no attribution trailers**:

1. `feat(mobile): shell components and tokens for refined app design`
2. `feat(mobile): patient app in refined design`
3. `feat(mobile): therapist app in refined design`
4. `feat(mobile): staff app in refined design`
5. `feat(mobile): family app in refined design`
6. `docs(design): record mobile app exceptions`

Run `pnpm check && pnpm build` before each commit.

## 10. How to verify each phase

Use the built-in browser with `preview_start` (dev server from `.claude/launch.json`, port
3000). Never ask the user to check by hand.

1. Open `/mobile/patient` (and the others). Sign in with the seeded test accounts from the
   project's seed files. Don't type real credentials.
2. Compare the patient Home side by side with `design-reference/mobile-home-reference.webp`. Check
   the order, spacing, tile colours, hero, tab bar and badge.
3. Switch the theme and accent from the appearance menu in at least **Green, Blue (premium-light),
   Navy rail, Midnight (dark) and High contrast**, plus the Rose and Amber accents. The hero
   should change colour with the accent, and every text and icon must stay readable.
4. Set the **AI switch off** (presenter panel) and confirm the AI cards switch to their plain form
   and that no "AI" label is left.
5. Check `data-text="larger"`: the stat tiles must not overflow and `$608.79` must stay on one line.
6. Check the tablet device (the device switch at the top): the rail and the 2-column layouts must
   still work.
7. Read the console for errors and check sheet focus trap and Escape. Tab targets are ≥ 44px.
8. Take a screenshot of each tab per app as proof in the PR.

## 11. Don't

- Don't change data, API calls, DTOs, routes, tab ids or flows.
- Don't hard-code green or any hex. The reference's green is just the Green theme's accent.
- Don't use gradients, blur, glow, sparkle/wand/robot icons or purple for AI.
- Don't drop the AI provenance (`AiMark`, "AI draft, needs your approval", approve steps).
- Don't put model or provider names in the UI.
- Don't use bold display serif. Inside the phone, headings are bold **sans** (§2.1).
- Don't edit `staff-app.tsx` or `src/app/design-preview`.
