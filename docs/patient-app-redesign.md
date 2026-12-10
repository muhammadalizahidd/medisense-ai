# Patient app: full redesign plan

Handoff for the implementing agent. Read all of it before you edit anything. Scope is the
**patient app only** (`/mobile/patient`). The therapist, staff and family apps keep the layout from
[`mobile-design.md`](mobile-design.md) and are not touched, except through shared parts that are
explicitly scoped below.

This plan replaces §9.1 of `mobile-design.md` for the patient app. The shared parts in
`src/features/mobile/ui/*` stay and are reused. Where this plan says "new", it means a part that
only the patient app uses.

---

## 0. The brief in one paragraph

A calm, warm therapy companion that patients open every day and like opening. The layout comes
from two references the client supplied: a green medical app kit (reference A: home, find a doctor,
booking with a date strip and time slots, appointments list, messages, video call) and the Medisense
therapy app concept (reference B: sign-in, home with a next-visit card and a 3×2 tile grid, today's
task, and an exercise screen). The colours come in **two app themes** with their own switch,
separate from the website's appearance menu:

| Theme         | Source                                         | Feeling                                     |
| ------------- | ---------------------------------------------- | ------------------------------------------- |
| **Green**     | References A and B (deep green, mint surfaces) | Clinical calm, soft and trustworthy         |
| **Medisense** | medisense.com.au (magenta, aqua, orange)       | The real brand: bright, friendly, confident |

The sign-in screen copies reference B's sign-in exactly in structure and proportion. Everything
reference B doesn't show (calendars, slot pickers, lists, message rows, profiles) follows
reference A.

> **Rule change, approved by the client on 30 Nov 2026.** Inside the patient app the colours no
> longer follow the website's theme and accent. They follow the app theme. Record this in
> `CLAUDE.design.md` §11 when Phase 0 lands (§12 of this file has the wording).

---

## 1. What we take from each reference, and what we don't

**Take from reference B (Medisense concept)**

- Sign-in: logo + wordmark with a small spaced tagline, a two-line bold headline, one sentence, a
  soft flat blob behind a warm illustration of a therapist and patient, carousel dots, a solid
  primary button, an outline secondary button, and a "New to Medisense? Make a referral" line.
- Home: avatar left of a two-line greeting ("Good afternoon," / **Harper**), bell with a red dot
  on the right; a white "Next visit" card with a tinted icon tile, bold date and time, discipline
  line and an arrow; a 3×2 grid of square tiles (icon over label, message badge); a "Today's task"
  card with an icon tile, title, meta, round play button and a progress bar with "60% completed".
- Exercise screen: back arrow + centred title, large rounded media card with a play button and
  duration chip, bold title, description, a meta row of three icon+text items, a list of
  exercises with a thumbnail, "reps · sets" and a check circle, and a full-width "Start exercise"
  pill button with a play icon.
- Tab bar: five tabs, filled pill behind the active icon, label under every icon.

**Take from reference A (medical app kit)**

- Date strip: square day cells (big number over a short weekday), the chosen day filled.
- Time of day segmented control (Morning · Afternoon · Evening) and time-slot chips under a
  "Afternoon schedule" heading inside a soft well.
- Full-width primary pill at the bottom ("Book appointment").
- Appointments: "Welcome back / Appointments" header with round search and bell buttons, a
  three-way segmented control (Past · Upcoming · Cancelled), day group headings with the date on
  the right ("Today · 02 Oct"), rows with a 56px rounded portrait, name, credentials line and a
  tinted status chip ("Scheduled · 9:00–10:00 am").
- Messages: portrait, name in the theme colour, two-line preview, day on the right, a read tick.
- Care team profile: portrait, name, credentials, specialty chips, "About" paragraph, the
  next-available date strip.
- People row: round portraits with names under them and an "Add" circle (used for "People who
  can act for me").
- Search field with a separate square filter button, and removable filter chips.
- Video call screen layout (Phase 6, optional).

**Do not copy**

- Star ratings, review counts, fees per doctor, "Popular doctors", "Find your doctor" by organ.
  None of this exists in a patient's own NDIS / aged care record, and inventing it would break the
  data rules.
- The floating centre calendar button in reference A's tab bar. Reference B's bar is cleaner and
  booking is one tap from Home and Visits.
- Stock photos of people doing exercises. We have no media for activities. Use illustrations
  (§4.4); never imply a video exists when it doesn't.
- Any artwork pixel for pixel. Both references are inspiration; every illustration, logo mark and
  icon we ship is drawn by us or comes from Phosphor, apart from the client's own Medisense logo.

---

## 2. Process (how to get to "impeccable")

1. **Phase by phase, screen by screen** (§11). Each phase ends with screenshots of every screen it
   touched, in **both themes**, at 390×844.
2. Load the `impeccable` skill before Phase 0 and use it for each phase's critique pass
   (hierarchy, spacing, type, colour, states). Load `emil-design-eng` before Phase 6 for motion and
   interaction detail.
3. At the end, run the `impeccable-finish-reviewer` agent against this file and the screenshots,
   and fix what it returns before calling the redesign done.
4. Every colour pair is contrast-checked in both themes (§3.3). A theme isn't done until every
   text and icon pair passes.

---

## 3. The app theme system (Phase 0)

### 3.1 How it works

- A new attribute on `<html>`: `data-app-theme="green" | "medisense"`. Default `green`.
- Saved per browser in `localStorage["medisense-app-theme"]`. A tiny inline script in a new
  `src/app/mobile/patient/layout.tsx` sets the attribute before first paint, the same pattern as
  `src/app/theme-script.tsx`, so there's no flash.
- The tokens are overridden **only inside the patient app's device**:
  `html[data-app-theme="…"] [data-app][data-app-kind="patient"] { … }`. `PhoneFrame` takes a new
  prop `kind: "patient" | "therapist" | "staff" | "family"` and writes `data-app-kind`. Other apps
  are untouched until the client asks.
- The overrides reuse the **existing token names** (`--color-page`, `--color-surface`,
  `--color-accent`, `--color-accent-fill`, `--color-accent-tint`, `--color-on-accent`,
  `--color-ink-900/700/500/400`, `--color-border`, `--color-border-strong`, `--color-sunken`,
  `--color-kind-*`, status colours). So every shared part in `src/features/mobile/ui` re-themes
  with no code change.
- Two new token families exist only in the app themes, for the second and third brand colours:
  `--color-app-2` / `-tint` / `-ink` and `--color-app-3` / `-tint` / `-ink`. Expose them as Tailwind
  colours (`bg-app-2-tint`, `text-app-3-ink` and so on) in the `@theme` block, with a neutral
  fallback value at `:root` so they never resolve to nothing elsewhere.
- The app is **light only**. The website's dark scheme, accents, type and density don't reach
  inside the patient phone; the override sets every token it needs. The text size setting
  (`data-text`) still applies.

### 3.2 Token values

Starting values, measured from the references. Adjust only to pass contrast (§3.3).

| Token                      | Green                                                | Medisense                                            |
| -------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| `page`                     | `#F3F7F5`                                            | `#EEF9FB` (the site's pale aqua)                     |
| `surface`                  | `#FFFFFF`                                            | `#FFFFFF`                                            |
| `sunken`                   | `#EAF1ED`                                            | `#E3F4F7`                                            |
| `border`                   | `#E1EAE5`                                            | `#D9EEF2`                                            |
| `border-strong`            | `#C6D4CC`                                            | `#BCDDE4`                                            |
| `ink-900`                  | `#14211B`                                            | `#1B1A2E`                                            |
| `ink-700`                  | `#3C4A43`                                            | `#3E3D55`                                            |
| `ink-500`                  | `#5F6E67`                                            | `#5E5D75`                                            |
| `ink-400`                  | `#8A9892`                                            | `#8A89A0`                                            |
| `accent` (text, links)     | `#17663B`                                            | `#C2124F`                                            |
| `accent-fill` (buttons)    | `#1D7A47`                                            | `#D4145F` (site pink, darkened for 4.5:1 with white) |
| `accent-fill-hover`        | `#17663B`                                            | `#B8104F`                                            |
| `accent-tint`              | `#E4F2E9`                                            | `#FCE4EE`                                            |
| `on-accent`                | `#FFFFFF`                                            | `#FFFFFF`                                            |
| `app-2` / `-tint` / `-ink` | `#3F8A78` / `#E2F0EC` / `#235A4D` (reference A teal) | `#27B5D9` / `#DDF4FA` / `#0B6A82` (site aqua)        |
| `app-3` / `-tint` / `-ink` | `#E9A23B` / `#FCF1DE` / `#8A5A10` (warm highlight)   | `#F26A21` / `#FEE9DC` / `#A8460F` (site orange)      |
| `kind-blue` etc.           | keep current hues                                    | keep current hues                                    |

Where each colour goes, so the Medisense theme reads as the brand and not as "pink everywhere":

- `accent-fill`: the one primary button per screen, the active tab pill, the selected day, chosen
  segment, progress fill, unread dot.
- `app-2` (aqua / teal): secondary buttons ("I have an MRN" in Medisense theme gets an aqua
  outline), the hero blob behind the sign-in illustration, the Next visit icon tile, info chips.
- `app-3` (orange / warm): anything to do with referrals and the "Make a referral" link, the
  "Today's task" play button and the exercise duration chip. Never body text on a light fill;
  use `app-3-ink` for text.
- White text sits only on `accent-fill`. Never white on `app-2` or `app-3` fills; those take
  `ink-900` text or are used as tints.

### 3.3 Contrast checks (blocking)

Write `scripts/check-app-themes.mjs` (no dependencies): for each theme, check every pair in this
list and fail the script below the threshold. Run it in Phase 0 and in every phase after.

- 4.5:1: `ink-900`, `ink-700`, `ink-500` on `page`, `surface`, `sunken`; `accent` on `surface`
  and `accent-tint`; `on-accent` on `accent-fill`; `app-2-ink` on `app-2-tint`; `app-3-ink` on
  `app-3-tint`; every status text colour on its `-bg`.
- 3:1: `ink-400` icons on `surface`; tile icons (`icon-soft` mix) on their tiles; `border-strong`
  input edges on `surface`; `accent-fill` focus ring on `page`.

### 3.4 The switch (two places)

1. **On the computer, beside the device.** On `/mobile/patient` the floating "Appearance" button
   (`ThemeMenu floating` in `PhoneFrame`) is replaced by **App appearance**: a small popover with
   two large swatch cards (a mini phone drawn in each theme's page, fill and app-2 colours, the
   theme name, a check on the chosen one). `role="radiogroup"`, arrow keys, Escape closes.
2. **Inside the app,** Me → Appearance: the same two swatch cards as a list. This is the one a real
   patient on a real phone uses.

Both call one `setAppTheme()` in `src/features/mobile/app-theme.ts` (store + attribute + event, the
same shape as `chooseDevice` in `phone-frame.tsx`). A theme change cross-fades over 260ms; under
reduced motion it swaps.

### 3.5 Type

- One family for both themes: **Plus Jakarta Sans** (`jakarta` in `src/app/fonts.ts`, already loaded
  for the sign-in screen). Its rounded geometry matches both references. Set it as `--font-sans`
  inside the patient device only.
- Keep the app scale from `mobile-design.md` §4.3 with three changes for this look: greeting name
  30/34 bold, screen titles 24/30 bold (the references use smaller titles than our 28),
  and tile labels 15/20 medium.

### 3.6 Shape and depth

- Cards: `rounded-card` (14px, the token maximum) and a softer resting shadow than today, defined
  as a new app-only token `--shadow-app-card` (a single 1px 3px 8% ink shadow, no glow). Borders on
  cards go away inside the patient app; the shadow and the page tint separate them, as in both
  references.
- Buttons: pill (`rounded-full`), 52px tall for full-width primary and secondary, 44px for inline.
- Icon tiles: 48px rounded squares on Home tiles' icons are **not** used; the 3×2 grid shows the
  icon bare at 32px in the accent colour, as in reference B. Tinted 44px tiles stay for list rows.
- Portraits: rounded squares (`rounded-card`) at 56px in appointment and message rows, as in
  reference A; circles everywhere else.

---

## 4. Shared pieces for the patient app (Phase 0)

New files in `src/features/mobile/patient/` (patient-only parts; the generic ones stay in `ui/`).

### 4.1 `logo.tsx`

- **Green theme:** our own mark, four rounded squares in a plus shape, two in `accent-fill` and
  two in `app-2`, beside "Medisense" in 26px bold and a spaced 11px "THERAPY CARE" tagline. Drawn
  in SVG from scratch, flat fills only.
- **Medisense theme:** the client's real logo. **Blocked on an asset:** ask the client for the
  logo as SVG (or a 512px PNG) and put it in `public/brand/medisense-logo.svg`. Do not download it
  from the website. Until it arrives, the Medisense theme shows the wordmark alone in `accent`.

### 4.2 `illustrations.tsx`

Flat, original SVG illustrations whose fills are CSS variables, so they recolour per theme: skin
and hair tones fixed (a small natural palette), clothing in `accent-fill` and `app-2`, plants and
blobs in `accent-tint` and `app-2-tint`.

| Name           | Where                       | Content                                                                                                                              |
| -------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `CareTogether` | Sign-in slide 1             | Therapist and older patient seated, holding a resistance band, two plants                                                            |
| `VisitsArt`    | Sign-in slide 2             | Calendar card with a tick and a small clock                                                                                          |
| `ProgressArt`  | Sign-in slide 3             | Rising bars with a small flag and a heart                                                                                            |
| `ExerciseArt`  | Exercise header, thumbnails | One figure in four poses (arm raise, band pull, stretch, step) chosen by activity name keywords, with a plain figure as the fallback |
| `EmptyArt`     | Empty states                | A small calm scene per kind: no visits, no messages, no documents                                                                    |

Keep each under 6KB. Give them `role="img"` and an `aria-label` only where they carry meaning
(sign-in slides); elsewhere `aria-hidden`.

### 4.3 Updated shared parts (patient-scoped by `data-app-kind="patient"` CSS or a prop)

- `AppTabBar`: reference B look. Bar `bg-surface`, no top border, a 1px soft shadow upward. Active:
  `h-9 w-16` pill in `accent-tint`, icon `fill` in `accent`, label `accent` semibold. Inactive:
  `ink-500`. Labels 12px.
- `AppSegmented`: reference A look. Track `bg-sunken` (tinted), selected thumb `bg-accent-fill`
  with white text (reference A shows the filled thumb, not white).
- `AppButton`: 52px pills; `secondary` is a 1.5px `border-strong` outline on `surface`.

### 4.4 New patient-only parts

- `DateStrip`: horizontally scrolling row of 56×64 day cells (`rounded-control`), number 20/24
  bold over weekday 12px; selected = `bg-accent-fill text-on-accent`; others `bg-surface` with the
  soft shadow; days with no availability are `text-ink-400` and disabled. Month label and a chevron
  menu on the right of its heading, as in reference A. Scrolls the chosen day into view.
- `TimeOfDay`: `AppSegmented` with Morning / Afternoon / Evening.
- `SlotGrid`: inside a `bg-sunken rounded-card p-4` well, a heading ("Afternoon times"), then a
  wrap of 40px chips; chosen = `accent-fill`; unavailable chips aren't rendered.
- `TaskCard`: reference B's "Today's task" card (icon tile, title, meta, round 44px play button in
  `app-3`, progress bar, "60% done" right-aligned under it).
- `NextVisitCard`: reference B's white card (tile, small label, bold date and time, discipline,
  arrow button).
- `TileGrid`: 3 columns × 2 rows, 104px-tall white tiles, icon 32px in `accent`, label 15px, badge
  top-right.
- `PortraitRow`: reference A's appointment / message row (56px rounded-square portrait, name,
  credentials or preview, status chip or day + tick on the right).
- `PeopleRow`: round 64px portraits with names, plus an "Add" circle with a dashed edge.
- `StickyAction`: the full-width bottom button area (`bg-surface/0` above the tab bar, 16px
  padding, safe area), used by Book and Exercise.

---

## 5. Navigation

Tabs: **Home · Visits · Exercises · Messages · Me** (reference B).

- Tab ids: `home`, `visits`, `exercises` (new), `messages`, `me`. `care` stays as a pushed screen
  ("My care plan") reached from the Home grid; any code that sends the user to `"care"` opens that
  screen instead. Search for `onTab("care")` and `go("care…")`.
- Everything else is a pushed `AppScreen` with reference A/B's header: back arrow left, centred
  20px bold title, optional round action on the right.
- Sheets only for short decisions (confirm, cancel, rate, log an exercise, upload).

---

## 6. Screens

Wireframes are at 390px. "→" means the tap target opens that screen.

### 6.1 Sign-in (Phase 1): reference B, exactly

```
┌──────────────────────────────────┐
│ 9:41                        ▮▮ ▲ │
│                  ░░░ blob (tint) │
│   [mark] Medisense               │  logo centred, 40px from top
│          THERAPY CARE            │
│                                  │
│   Therapy care                   │  34/40 bold, ink-900, left aligned
│   made simple                    │
│   Manage your therapy, visits,   │  15/22 ink-700
│   exercises and progress — all   │
│   in one place.                  │
│                                  │
│   ░░ [ CareTogether art ] ░░░    │  ~240px tall, flat blob behind
│                                  │
│              ● ○ ○               │  carousel dots
│                                  │
│  ( ████████ Sign in ████████ )   │  52px primary pill
│  (        I have an MRN       )  │  52px outline pill
│                                  │
│   New to Medisense? Make a referral │  ink-700 + app-3-ink link, semibold
└──────────────────────────────────┘
```

- The three slides swipe (pointer and touch, with snap) and auto-advance every 6s until touched;
  only the illustration and headline change. Slides: "Therapy care made simple", "Your visits,
  always in view", "See your progress grow". Reduced motion: no auto-advance.
- **Sign in** opens a sheet with the existing email + password form (`SignInForm` in "sign in"
  mode). **I have an MRN** opens the same sheet in "activate" mode. **Make a referral** opens the
  existing `ReferralOverlay`. Nothing about how sign-in works changes.
- The quick demo sign-in stays, but moves out of the composition: a small "Demo accounts" text
  button under the referral line (only rendered when demo accounts exist).
- No tab bar on this screen (the frame hides it while signed out).
- Staff signed in: the existing warning becomes a soft `watch` banner above the logo.
- Referral pending and "sent" states keep their content, restyled as a screen with the logo header.

### 6.2 Home (Phase 2): reference B

```
│ (AV) Good afternoon,         🔔• │  avatar 48 → Me; bell → Notifications
│      Harper                      │  name 30/34 bold
│                                  │
│ ┌──────────────────────────────┐ │
│ │ [📅]  Next visit           → │ │  NextVisitCard → Visit screen
│ │       Wed, 2 Dec at 4:00 pm  │ │
│ │       Occupational Therapy   │ │
│ └──────────────────────────────┘ │
│ ┌────────┐┌────────┐┌────────┐   │
│ │ Visits ││Exercise││CarePlan│   │  TileGrid
│ ├────────┤├────────┤├────────┤   │
│ │Progress││  Docs  ││Messages│²  │
│ └────────┘└────────┘└────────┘   │
│ Today's task                     │
│ ┌──────────────────────────────┐ │
│ │ [🏃] Meal preparation     ▶  │ │  TaskCard → Exercise screen
│ │      3 times a week · 20 min │ │
│ │ ███████████░░░░░  2 of 3 this week │
│ └──────────────────────────────┘ │
│ For you                    7 ›   │  up to 3 rows, rest in a screen
│ ┌──────────────────────────────┐ │
│ │ [≡] Information needed …   › │ │
│ └──────────────────────────────┘ │
│ ┌ Ask Medisense ───────────── › ┐│  AI card, AI-only, as today
```

- The greeting no longer has the brand row or the header hills; reference B is cleaner.
- **Next visit** card: nothing booked → "No visit booked yet" with a "Request a visit" link. The
  "Change" and "Message" actions move into the Visit screen.
- **Tiles**: Visits → Visits tab; Exercises → Exercises tab; Care plan → plan screen; My progress →
  progress screen; Documents → documents screen; Messages → tab (badge = unread).
- **Today's task** is the next home activity due this week from the shared plan, and progress is
  real: logs this week ÷ the frequency ("2 of 3 this week"). With no activities the card is not
  shown. Never show a percentage we can't compute.
- **For you** keeps today's "needs your attention" list (referral info, plan to read, visits to
  confirm, invoices, check-in, visits to rate), max three rows plus "See all".
- **Ask Medisense** card stays (AI-only, `AiMark`, "answers from your own records"), and the
  concern and follow-up actions stay with it. With AI off it becomes "Book or change a visit".
- Caregiver notice stays above the next visit when present.

### 6.3 Visits (Phase 3): reference A appointments

```
│ (AV) Welcome back          (🔍)(🔔)│
│      Visits                       │
│ [ Past | ▓Upcoming▓ | Cancelled ] │
│ Today                    2 Dec   │
│ [img] Sarah Thompson             │  PortraitRow
│       Occupational therapist     │
│       ( Confirmed · 4:00–5:00 pm )│
│ Tomorrow                 3 Dec   │
│ …                                 │
│                       ( + Book )  │  floating pill bottom-right above tabs
```

- Groups: Today, Tomorrow, This week, Later (Upcoming); by month (Past, Cancelled).
- Visit requests (today's "Requests" segment) show as one row at the top of Upcoming: "2 visit
  requests waiting" → a requests screen.
- The status chip: "Confirmed", "Booked", "Change requested" with the time range. Video visits add
  a small video icon before the time.
- Search opens an inline search field (reference A's field with the clear button) that filters by
  clinician or service.

**Visit screen** (pushed): portrait 72, clinician, discipline chips (reference A), then the date
strip with only this visit's day selected (read-only, gives instant "when" context), a facts card
(time, where, reference in mono), "Before your visit" checklist, check-in button, what happened
timeline. Bottom: "I'll be there" / "Join video" primary, "Change" and "Cancel" as text buttons
in a row above it. Change and cancel keep their existing sheets (48-hour notice tick box included).

**Book a visit** (pushed, replaces the request sheet), reference A's booking screen:

1. Service chips (from the care team), mode chips (Home, Clinic, Telehealth, School, …).
2. `DateStrip` for the next 21 days.
3. `TimeOfDay` segmented control.
4. `SlotGrid`, **only if** the booking agent's API returns real free times for that service and
   day (check `booking-agent.tsx` and its route for the call it uses). If it does, a chosen slot
   books through that same API and wording. If it doesn't, the well says "Scheduling confirms an
   exact time with you" and the request is sent as today, with the window filled from the chosen
   days and time of day (for example "Wed 3 Dec or Thu 4 Dec, afternoon").
5. Address / site contact / device fields as today, shown for the matching mode only.
6. `StickyAction`: "Send request" (or "Book 4:00 pm" when a real slot is chosen).

### 6.4 Exercises (Phase 4): reference B exercise screen

**Exercises tab** (list):

```
│ Exercises                         │
│ This week  ███████░░  5 of 8 done │  one summary card
│ ┌ [art] Meal preparation      ✓ ┐│  one card per home activity
│ │ 3 times a week · 20 min        ││  status chip from last log
│ └────────────────────────────────┘│
│ Home coach                         │  only when a clinician approved coaching
```

**Exercise screen** (pushed):

```
│ ←          Exercise              │
│ ┌──────────────────────────────┐ │
│ │      [ ExerciseArt ]    ▶    │ │  play = start guided coach (only if approved)
│ │                     (20 min) │ │  duration chip in app-3
│ └──────────────────────────────┘ │
│ Meal preparation routine          │  24/30 bold
│ Use the picture recipe card; sit  │  instructions from the plan
│ to prepare.                       │
│ ⏱ 20 min   ↻ 3× a week   📈 From your OT plan │
│ This week (3)                     │
│ [art] Mon 30 Nov   Completed   ✓  │  one row per expected session
│ [art] Wed 2 Dec                ○  │  tap circle → log sheet
│ [art] Fri 4 Dec                ○  │
│ ( ▶ Start exercise )              │  StickyAction
```

- The data is the plan's home activities (`PortalPlan.activities`: name, frequency, dose,
  instructions, logs) and the home coach (`PatientCareAi` / `CoachSheet`). There are no videos,
  reps or sets in our data, so the meta row shows dose, frequency and source, and the list shows
  this week's sessions, not invented sub-exercises.
- **Start exercise** opens the existing guided `CoachSheet` when the clinician approved coaching
  for that activity; otherwise it opens the log sheet. The check circle opens the log sheet with
  "Completed" preselected. Logging keeps "Self-reported" and the therapist-review wording.
- The safety line stays visible on this screen: "If you feel unwell or are hurt, stop and call
  us."

### 6.5 Care plan, progress, check-in (Phase 5, pushed from Home)

- **My care plan**: clinician portrait row, review date chip, precautions callout (unchanged
  rules), goals as cards with Started / Now / Aim and the sparkline, "I've read my plan" primary,
  "Ask a question" secondary.
- **My progress**: the progress block, AI insights (AI-labelled as today), service agreements.
- **Weekly check-in**: one question per step, chips or text, progress at the top, Save / Submit.

### 6.6 Messages and chat (Phase 5): reference A messages

- Header "Messages" with a search button. Rows = `PortraitRow`: name in `accent` semibold, two-line
  preview, day on the right, a check (read) or unread count. Care team members without a
  conversation as rows ending in "Start a conversation".
- Chat keeps the current behaviour; header becomes back + portrait + name + "Occupational
  therapist · online", bubbles: mine `accent-fill`, theirs `surface` with the soft shadow.

### 6.7 Me (Phase 5)

- Profile card: portrait 80, name, MRN chip, status.
- `PeopleRow`: "People who can act for me" (reference A family members).
- Menu list: Profile, Funding and care team, Documents, Payments, Referrals, **Appearance**,
  Sign-in details, Request another service. Sign out at the bottom.
- **Care team member screen** (from Funding and care team, and from a visit): portrait, name,
  discipline chips, "About" only if the record has a bio, next booked visit, Message button.

### 6.8 Video visit (Phase 6, optional)

Reference A's call screen for `AppWebView` telehealth visits is a separate project: the room is a
web page today. Only if time allows, wrap the room with reference A's controls bar; otherwise leave
it.

---

## 7. States

- **Loading**: skeletons in the exact shapes above (next visit card, 6 tiles, task card, rows).
- **Empty**: `EmptyArt` + one sentence + one action, never a blank area.
- **Error**: inline message with Retry inside the card that failed; the rest of the screen still
  works.
- **Offline / reconnecting**: the avatar's presence dot turns amber and a thin banner under the
  header says "Reconnecting…".
- **AI off**: AI cards and labels disappear through `data-ai-only`, no gaps (parents own spacing).

---

## 8. Motion (Phase 6)

- Tab change 220ms fade + 4px rise; push 260ms slide; sheet 260ms rise; tiles and buttons 140ms
  press to 0.98.
- Sign-in carousel: 400ms slide with the illustration moving 1.3× the headline for depth.
- Today's task progress fills from 0 on first view (600ms, once per session).
- Theme switch: 260ms cross-fade of colours.
- Everything respects `prefers-reduced-motion`.

---

## 9. Accessibility (every phase)

- 44px touch targets; the 52px primary buttons exceed it.
- Contrast script passes in both themes (§3.3).
- Carousel: pause on focus, buttons for each dot with "Slide 2 of 3" labels, swipe also by arrow
  keys.
- Date strip: `role="listbox"`, arrow keys move, the selected day announced with its full date.
- Slot chips: `role="radiogroup"`.
- Tile grid: real links/buttons with the badge count in the accessible name ("Messages, 2
  unread").
- Every icon-only button has `aria-label`.

---

## 10. Guardrails that do not change

AI drafts and suggestions keep `AiMark` and "needs approval" wording; no model names; patient
never sees clinical notes or risks; precautions callout; 48-hour cancellation tick; self-reported
labels on logs; requests stay requests unless the API books a real slot; Australian English,
"patient", dates `Wed, 2 Dec`, times `4:00 pm`.

---

## 11. Phases

Branch `feat/patient-app-redesign` from the mobile layout work **after it is committed** (Phases
1–4 of `mobile-design.md` are still uncommitted on `feat/mobile-layout`). One commit per phase,
`pnpm check && pnpm build` before each, screenshots in both themes.

| Phase | Commit                                                  | Content                                                                                                                                           |
| ----- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | `feat(patient-app): app themes, type and shared parts`  | §3, §4: theme attribute + script, both token sets, contrast script, switch in frame and Me, Jakarta, logo, illustrations, new parts, tab bar look |
| 1     | `feat(patient-app): sign-in in the new design`          | §6.1                                                                                                                                              |
| 2     | `feat(patient-app): home and exercises tab navigation`  | §5, §6.2                                                                                                                                          |
| 3     | `feat(patient-app): visits, visit and booking screens`  | §6.3                                                                                                                                              |
| 4     | `feat(patient-app): exercises list and exercise screen` | §6.4                                                                                                                                              |
| 5     | `feat(patient-app): care plan, messages and me`         | §6.5–§6.7                                                                                                                                         |
| 6     | `feat(patient-app): motion, states and finish review`   | §7, §8, `impeccable-finish-reviewer` fixes, optional §6.8                                                                                         |
| 7     | `docs(design): record the patient app themes`           | §12                                                                                                                                               |

**Blocking question for the client:** the Medisense logo file (§4.1). Everything else can go
ahead without it.

---

## 12. Text for `CLAUDE.design.md` §11

> **Patient app themes** (approved 30 Nov 2026, plan `docs/patient-app-redesign.md`). Inside the
> patient app (`[data-app-kind="patient"]`) colours follow the app theme, not the website's: Green
> (default) or Medisense (the medisense.com.au brand: magenta, aqua, orange). Chosen from App
> appearance beside the device or Me → Appearance, saved per browser. Light only. Plus Jakarta Sans.
> White text only on `accent-fill`. Every token pair passes `scripts/check-app-themes.mjs`. No
> ratings, fees or stock exercise photos; illustrations are our own flat SVGs.
