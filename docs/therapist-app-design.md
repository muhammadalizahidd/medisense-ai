# Therapist app (/mobile/therapist): redesign spec

The build spec for restyling the Therapist app in the visual language of the redesigned Patient app.
There is no mock-up. This document is the design. It maps every item in
[therapist-app-inventory.md](therapist-app-inventory.md) (24 screens, 165 actions). §5 has the full
parity table.

- **Scope:** JSX structure, classNames, `data-*` hooks and layout in `src/features/live/therapist-app.tsx`
  and `src/features/live/app-assessment.tsx`, plus scoped CSS in `src/app/app-therapist.css`. Logic,
  hooks, API calls, permissions, AI-switch guards, copy and toasts stay exactly as they are, unless
  this spec names a change.
- **Themes:** Medisense (magenta `accent`, aqua `app-2`, orange `app-3`) and Green. Both come only from
  the `[data-app-kind]` tokens in `globals.css`. This spec names tokens and utilities, never raw values.
- **Reference parts:** `patient-home.tsx` (`NextVisit`), `patient-portal.tsx` (`PortalTiles`,
  `PortalVisits`, `VisitGroup`, `DayStrip`, `SquarePhoto`, `VisitScreen`, `CheckIn`, `PortalMe`,
  `FundingView`), `patient-welcome.tsx` (`PatientWelcome`), `src/features/mobile/ui/*`.

---

## 1. Design intent and information hierarchy

**Intent.** The Therapist app is a clinician's field instrument: it gets them to the next door
prepared, gets them checked in and out without fuss, and gets the note signed before they drive
away. The Patient app's language transfers well. The calm tinted page, the single filled hero for
"the next thing", three bold tiles, sections with count pills, people as square photos, and
detail screens built as a person block, then facts, then content, then a footer action bar. What
changes is the job. The hero is the **next visit** today (time-critical, one tap to the briefing).
The tiles count the **day's progress and debts** (visits done, notes owed, tasks). Lists group by
**time** (today's visits by hour, the schedule by day, patients by when they are next seen) because
a clinician thinks in appointments. Safety comes first on every visit: precautions sit directly
under the person, above everything else. AI stays a draft, marked as AI with the hollow diamond. It
needs a named human to sign, and it disappears cleanly when the organisation switches AI off.

**Information hierarchy (most to least urgent)**

1. **Now:** the next visit today (hero), and on the Visit screen any precaution, check-in state and
   the one primary footer action.
2. **Owed:** what needs the clinician (notes to write, visits to record, patient updates, new patient
   requests), shown in "Needs you" and counted on the tiles and the bell.
3. **Today's plan:** today's visit list by time, then the week (Schedule).
4. **Caseload:** patients, grouped by when each is next seen, with their file (history, goals,
   assessments, AI).
5. **Practice tools:** Clinical hub web views, tasks, messages.
6. **Me:** caseload health, working week, earnings, sign out.

---

## 2. Shell

### 2.1 Tab bar (unchanged set and order)

| Order | id         | Label    | Icon (`IconName`) | Badge                                    |
| ----- | ---------- | -------- | ----------------- | ---------------------------------------- |
| 1     | `today`    | Today    | `home`            | none                                     |
| 2     | `schedule` | Schedule | `visits`          | none                                     |
| 3     | `patients` | Patients | `patients`        | none                                     |
| 4     | `clinical` | Clinical | `clinical`        | none                                     |
| 5     | `messages` | Messages | `messages`        | `useUnreadMessages` total (`CountBadge`) |

- Hidden tabs `tasks` and `me` keep their entry points: the bell, the "Open tasks" tile and the
  Clinical "My tasks" row for Tasks; the profile button for Me. No tab is highlighted while either is
  open, and an unknown id still falls back to Today.
- **Why the set doesn't change:** the inventory shows the five visible tabs map to the five things a
  clinician does all day. Tasks has three entry points and Me is a profile destination, exactly the
  Patient app's profile-button pattern. Promoting either would push out a working tab.
- Phone: `AppTabBar` (bottom bar). The Medisense look (soft lifted edge, 64×34 pill, bold current
  label) comes from the global `[data-app-tabs]` rules, so no change is needed.
- Tablet: `AppTabBar rail` (left rail, w-24). The rail has no `data-app-tabs`, so
  `app-therapist.css` gives it the same pill size and bold label (§4, rule R1).
- `PhoneFrame` stays `kind="therapist"` with the same `frame` (name, description, five features, side
  panel, Back to Medisense, Phone/Tablet switch, Appearance menu, status bar). None of it changes.

### 2.2 Signed out: `TherapistWelcome` (new local component in therapist-app.tsx)

This adapts `PatientWelcome`. It keeps the brand lockup, the art blob, a strong headline and the
quiet demo link. It **drops the carousel and its slides** because the Therapist app has no slide
copy or art, and inventing some is out of scope. It also **keeps the form inline**, because a
clinician signs in once per shift and the Patient app's extra "Sign in" tap would only slow them down.

`PhoneFrame` for the signed-out state gets **`hideTabs`**, as in the Patient app. This is decision
D1 (§7): the inert tab bar of T-ENTRY-4 does nothing when tapped, so hiding it removes a dead control
and does not take a feature away.

```
┌──────────────────────────────── 390 ┐
│                         ░░░░░░░░░░  │  art blob (fill --color-art-blob), top right
│                          ░░░░░░░░   │
│        [▲▲] Medisense               │  BrandMark h-11 w-12 + text-app-hero extrabold, centred
│                                     │
│ ┌─────────────────────────────────┐ │  wrong-role banner (only when user && role≠therapist)
│ │ You're signed in as staff. Sign │ │  bg-watch-bg text-watch rounded-card px-4 py-3
│ │ in with a therapist account…    │ │
│ └─────────────────────────────────┘ │
│ Therapist sign-in                   │  h2 text-app-page font-extrabold tracking-tight, px-4
│ ┌─────────────────────────────────┐ │
│ │ Email                           │ │  AppCard holding <SignInForm staffOnly …/>
│ │ [✉ name@example.com          ]  │ │  (ChoosePassword renders in the same card)
│ │ Password                        │ │
│ │ [🔒 ••••••••            👁 ]    │ │
│ │ (    Sign in                 )  │ │  52px pill (rule R6)
│ └─────────────────────────────────┘ │
│        Sign in as Sarah Mitchell    │  QuickSignIn in data-quick-link (underlined link)
└─────────────────────────────────────┘
```

Markup, top to bottom:

1. Root: `<div data-t-welcome className="relative -mt-2 min-h-full overflow-hidden pb-8">`.
2. Art blob: the same `<svg viewBox="0 0 410 260">` path as `PatientWelcome`
   (`pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob)`, `aria-hidden`).
3. Lockup: `relative flex items-center justify-center gap-3 pt-4` holding `<BrandMark className="h-11 w-12" />`
   and `<p className="text-app-hero leading-none font-extrabold tracking-tight text-ink-900">Medisense</p>`.
   There is no tagline line (the patient "THERAPY CARE" line isn't therapist copy).
4. Wrong-role banner (T-ENTRY-5), same copy: `relative mx-4 mt-6 rounded-card bg-watch-bg px-4 py-3 text-body text-watch`.
5. Title: `<h2 className="relative mt-6 px-4 text-app-page leading-tight font-extrabold tracking-tight text-ink-900">Therapist sign-in</h2>`.
6. Form card: `<div className="relative mt-4 px-4"><AppCard><SignInForm staffOnly onSignedIn={() => reload()} /></AppCard></div>`.
7. Quick sign-in: `<div data-quick-link className="relative mt-3 flex justify-center"><QuickSignIn …/></div>`.
   The global `[data-quick-link]` rule turns the button into an underlined ink-500 link and hides the
   Zap icon. The busy spinner stays visible (`svg.animate-spin` is excluded). With several accounts it
   still opens the legacy "Quick sign-in" sheet.

States: submit busy ("Signing in…" + spinner), the field errors and alert box, and the ChoosePassword
step all render inside `SignInForm`. None of them changes.

Tablet: the same column, centred, `mx-auto max-w-md` on the root's inner content (wrap items 3–7 in
`mx-auto w-full max-w-md`). The art blob stays pinned top right of the content column.

### 2.3 Loading skeletons

All placeholders use the shared bone (`animate-pulse bg-sunken motion-reduce:animate-none`) at the
real sizes, so nothing jumps.

| Where                                                                 | Skeleton (top to bottom)                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session loading (T-ENTRY-3), tabs still shown                         | New local `TodaySkeleton full`: a header block `px-4 pt-3 pb-5` with the brand row bone (h-7 w-36), the eyebrow bone (h-4 w-40, mt-3) and two greeting bones (h-8 w-3/5, then w-2/5, mt-2). Then `AppPage pt-0` holding `SkeletonHero`, `TileSkeleton` and `SkeletonList rows={3}`. |
| Today, home data loading (T-TODAY-4)                                  | `TodaySkeleton` without the header (the real header renders): `SkeletonHero`, `TileSkeleton`, `SkeletonList rows={3}`. Tablet: the same blocks in the two-column grid (hero + tiles left, list right).                                                                              |
| `TileSkeleton` (new local)                                            | `grid grid-cols-3 gap-3`, three `h-25 rounded-card` bones. This matches the new tiles, which are 100px, where the shared `SkeletonTiles` is h-28.                                                                                                                                   |
| Schedule (T-SCHED-1)                                                  | The real large title ("My schedule", with no aside while loading), then a week-strip bone (`grid grid-cols-7 gap-1.5`, seven `h-17 rounded-control` bones), a heading bone (h-5 w-32), then `SkeletonList rows={5}`.                                                                |
| Patients (T-PAT-4)                                                    | The real title and search field, then `SkeletonList rows={6}`.                                                                                                                                                                                                                      |
| Tasks (T-TASK-3)                                                      | The real title and segmented control, then `SkeletonList rows={6}`.                                                                                                                                                                                                                 |
| Me working week (T-ME-3)                                              | Inside the week card: `Skeleton className="mt-3 h-24"` (unchanged).                                                                                                                                                                                                                 |
| Visit screen briefing (T-VISIT-2)                                     | The person block renders from the visit at once. Below it: a facts bone `h-40 rounded-card` and a card bone `h-24 rounded-card`.                                                                                                                                                    |
| Patient screen views (T-PFILE-6, T-PFILE-10)                          | History: three timeline bones (32px circle + two lines). Assess: one `h-40 rounded-card` bone.                                                                                                                                                                                      |
| Assessment screen (T-ASMT-1)                                          | `Skeleton h-60` (unchanged).                                                                                                                                                                                                                                                        |
| Shared parts (inbox, check-in panel, booking, earnings, chat, AI tab) | Unchanged (shared components).                                                                                                                                                                                                                                                      |

### 2.4 Overlay model (unchanged)

There is still one `sheet` slot (`ctx.open` replaces, `ctx.close` clears, `ctx.done` closes and
reloads). Chat still takes precedence. The Patient screen's `inner` layer and the shared components'
own sheets stay where they are. On a tablet, overlays sit in the content column, so the rail stays
usable.

**Tablet width rule for every `AppScreen` the app opens:** wrap the screen's children in
`<div className="@container mx-auto w-full max-w-5xl">`. The tablet content column is wider than
`max-w-5xl`, and `AppScreen` doesn't cap it. Screens with a right rail then use
`grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:items-start`, with the rail
`@3xl:sticky @3xl:top-4`.

---

## 3. Screen by screen

Shared vocabulary used below. Everything is local to therapist-app.tsx unless a file is named.

- **`SquarePhoto`** (new local; a copy of the `patient-portal.tsx` pattern): `<span className="block flex-none overflow-hidden rounded-card size-{12|14|16|20}">` around `<Avatar name kind="patient" size={48|56|64|80} className="rounded-none ring-0" />`. Use it for **one person** in a list or block. Round `Avatar`s stay for chat and conversation lists (shared, as in the Patient app).
- **`GroupHeading`** (new local; the `VisitGroup` heading): `<div className="flex items-center justify-between gap-2"><h3 className="type-app-section text-ink-900">{title}</h3><span className="text-small font-medium text-ink-500">{aside}</span></div>`.
- **Sections** on a tab: `AppSection` (type-app-title, with an optional `subtitle` and an `action`). The "n items" pill is `CountPill`.
- **Rows:** `AppRow` (tinted `IconBadge` tile via `kindTone`, or `leading` square photo; chevron when tappable).
- **Facts:** `AppFacts`.
- **Footer action bar:** the `AppScreen`/`AppSheet` `footer`. The layout is `flex flex-col gap-1`, then an optional row of **text buttons** (`h-11 px-3 text-app-body font-bold`, `text-accent`, or `text-over` for danger), then **one primary** `Button variant="primary" className="h-13! w-full rounded-full!"`. This copies `VisitScreen` in the Patient app.
- **Form fields** (local `Text`, `Area`, `Choices`), restyled:
  - `Text`: label `text-small font-bold text-ink-700`, input `min-h-13 rounded-field border border-border-strong bg-surface px-4 text-app-body text-ink-900 placeholder:text-ink-400 focus:outline-2 focus:outline-accent`.
  - `Area`: the same, with a textarea `min-h-24 py-3`. NoteAssist stays directly under it.
  - `Choices`: label `text-small font-bold text-ink-700 mb-2`, pills `min-h-11 rounded-full border px-4 text-small font-bold` (selected `border-accent-fill bg-accent-fill text-on-accent`, otherwise `border-border-strong bg-surface text-ink-700`). `role="radiogroup"`/`radio` is unchanged.
- **Precaution callout** (design rule §11): `rounded-card border border-over bg-over-bg p-4`, a header `flex items-center gap-2 text-app-body font-extrabold text-over` with `Glyph alert 20` and "Precaution", and the text `mt-1 text-app-body text-ink-900`.

---

### 3.1 Today (`today`)

**Phone wireframe**

```
┌──────────────────────────────────── 390 ┐
│ [▲▲] Medisense            (🔔2) (◉ph)    │  AppLandingHeader (waves in app-2-tint)
│ Tuesday, 1 December                      │  eyebrow
│ Good morning,                            │  type-app-hero
│ Sarah                                    │  name in text-accent
│ ┌──────────────────────────────────────┐ │
│ │ ⌂ Next visit            ( In 25 min )│ │  AppHeroCard (accent fill, r=22)
│ │ ┌────┐ Harper Nguyen                 │ │  SquarePhoto 64 + type-app-title
│ │ │ ph │ Occupational therapy ·        │ │  text-small opacity-85
│ │ └────┘ visit 3 of 8                  │ │
│ │──────────────────────────────────────│ │
│ │ ⏱ 9:30 am to 10:30 am  (✉) (Briefing)│ │  footer: time · HeroIconButton · HeroPillButton
│ └──────────────────────────────────────┘ │
│ ┌──────────┐┌──────────┐┌──────────┐     │  TodayTiles (data-app-tiles), h-25
│ │   ✓      ││   ✎      ││ ☐     (2)│     │  glyph 32: accent / app-2-ink / app-3-ink (watch if late)
│ │  2/5     ││   3      ││   4      │     │  figure text-app-title font-extrabold
│ │Visits done││Notes to w││Tasks, 2 l│     │  label text-small ink-500
│ └──────────┘└──────────┘└──────────┘     │
│                                          │
│ Needs you                   (6 items ›)  │  AppSection + CountPill
│ ┌──────────────────────────────────────┐ │
│ │[⚠] Patient updates to review   (3) › │ │  IconBadge inbox/red
│ │    2 concerns · 1 check-ins · 0 home │ │
│ │[ph] Harper Nguyen        (Note due) ›│ │  SquarePhoto 48
│ │    Mon 30 Nov                        │ │
│ │[ph] Leo Park       (Did it happen?) ›│ │
│ │[ph] Mia Chen               (Reply)  ›│ │
│ └──────────────────────────────────────┘ │
│ Today                        See all ›   │  AppSection subtitle "5 visits"
│ 5 visits                                 │
│ ┌──────────────────────────────────────┐ │
│ │ 9:30 am  ▌[ph] Harper Nguyen          │ │  VisitList row
│ │ 10:30 am ▌     Occupational therapy   │ │
│ │          ▌     (● Booked)             │ │
│ │ 11:15 am ▌[ph] Leo Park               │ │
│ │ …                                     │ │
│ └──────────────────────────────────────┘ │
│   [📅]        [✎]         [👥]            │  AppQuickActions (56 tiles)
│   Book      New note    Patients          │
└──────────────────────────────────────────┘
```

Blocks, top to bottom:

1. **`AppLandingHeader`** (unchanged props): eyebrow (Brisbane long date or "Today"), title greeting,
   `name` = first name, `onBell` → Tasks, `bellCount` = overdue mine, `aside` = `ProfileButton kind="staff"` → Me.
   The global CSS already tints the waves `app-2-tint`.
2. **`AppPage className="pt-0"`** wrapping a `div.flex.flex-col.gap-3` that holds blocks 3–4.
3. **Hero: `NextVisitHero`** (rebuilt), `AppHeroCard label="Next visit" icon="visit" chip={until or start time} watermark="visit"`
   (the watermark is hidden by the global CSS):
   - Body: `flex items-center gap-4`. On the left, `<span className="rounded-card ring-2 ring-on-accent/30"><SquarePhoto size={64} …/></span>`.
     On the right, `min-w-0`: `<p className="truncate type-app-title">{clientName}</p>` and
     `<p className="text-small opacity-85">{discipline}{series ? " · visit i of n" : ""}</p>`.
   - Footer (unchanged content): the time line `Glyph time 18` + "{start} to {end}" (`text-small font-semibold`, `flex-1 truncate`),
     `HeroIconButton` "Message {name}" (only with a conversation), and `HeroPillButton icon={checkIn ? "next" : "briefing"}` with
     "Continue" or "Briefing". The pill opens the Visit screen.
   - **No next visit (T-TODAY-7):** `AppCard` with `flex items-center gap-3`: `IconBadge icon="done" tone="green" size={48}` and
     `<p className="type-app-row text-ink-900">` with "All of today's visits are done" or "No visits today".
4. **Tiles: `TodayTiles`** (new local; the `PortalTiles` look): `<div data-app-tiles className="grid grid-cols-3 gap-3">`.
   Each tile is `cardSurface relative flex h-25 flex-col items-center justify-center gap-1 px-1 text-center active:scale-[0.98]`.
   A tappable tile is a `<button>`. A tile without an action is a `<div>`; this is the "Notes to write" tile at 0, and it stays inert as it is today.
   - Content: `Glyph size={32} className="text-accent"` (the global CSS recolours tiles 2 and 3 to `app-2-ink` and `app-3-ink` in Medisense),
     the figure `text-app-title font-extrabold text-ink-900 tabular-nums`, and the label `text-small font-medium text-ink-500 leading-tight`.
   - `aria-label`: "{done} of {total} visits done", "{n} notes to write", "{n} open tasks" or "{n} open tasks, {m} late".
   - Tile 1: `confirmed`, "{done}/{total}", "Visits done", goes to Schedule. Tile 2: `note`, "{n}", "Notes to write", opens the Needs you screen when n > 0.
     Tile 3: `task`, "{open}", label "Open tasks" or "Tasks, {m} late", goes to Tasks. **When late,** the tile gets `data-late` (its glyph turns `watch`
     through rule R2) and a top-right badge `absolute top-2.5 right-3 h-5 min-w-5 rounded-full border-2 border-surface bg-over px-1 text-caption font-bold text-on-accent`
     showing {m} (`aria-hidden`, because the label already says it).
5. **"Needs you" `AppSection`** (title "Needs you"; `action` = `CountPill onClick={seeWaiting}` "{n} item(s)", or `Tag healthy` "All done").
   - The list is `AppList` with the first five waiting rows, in the same order (T-TODAY-10). Every row gets a chevron (the default `AppRow` trailing), because each one opens something.
     - (a) Inbox: `AppRow icon="inbox" tone={kindTone.alert} title="Patient updates to review" titleLines={2} subtitle={inbox.summary} status={<Tag tone="over">{total}</Tag>}`.
     - (b) Note due: `leading={<SquarePhoto size={48} …/>}`, title name, subtitle `shortDate`, `status={<Tag tone="over">Note due</Tag>}`.
     - (c) To record: the same with `<Tag tone="watch">Did it happen?</Tag>`, opening the Visit screen.
     - (d) Request: the same with subtitle "{support} · {suburb}" and `<Tag tone="outline">Reply</Tag>`, opening the Request sheet.
   - Empty: `AppCard` with `<p className="text-app-body text-ink-700">Nothing is waiting on you.</p>`.
   - `{inbox.sheet}` stays mounted inside this section (T-TODAY-12).
6. **"Today" `AppSection`** (title "Today", subtitle "{n} visit(s)" when n > 0, `action={<SeeAll onClick={() => onTab("schedule")} />}`).
   Empty: `AppEmpty icon="confirmed" title="No visits today" compact` "Your next visits are on your schedule." Otherwise `VisitList` (§3.1.1).
7. **`AppQuickActions`** (unchanged three actions: Book, New note (disabled with no note due), Patients). Its 56px tiles keep their kind tones.

**Tablet** (container ≥ `@3xl`): below the full-width header, `AppPage` holds
`<div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:items-start">`. The left column is
`flex flex-col gap-6` with the hero, tiles and quick actions. The right column is `flex flex-col gap-8` with Needs you and Today. On the phone, the order is as listed above.

```
┌rail┐┌──────────────────────────────── tablet content (max-w-5xl) ┐
│ ⌂  ││ [▲▲] Medisense                                (🔔) (◉)    │
│Today││ Tuesday, 1 December                                       │
│ 📅 ││ Good morning, Sarah                                        │
│ 👥 ││ ┌─ Hero: Next visit ────────┐  Needs you          (6 items›)│
│ ✚  ││ │ ph Harper Nguyen          │  ┌───────────────────────────┐│
│ ✉  ││ │ ⏱ 9:30 to 10:30 (✉)(Brief)│  │ rows…                     ││
│    ││ └───────────────────────────┘  └───────────────────────────┘│
│    ││ [tile][tile][tile]              Today · 5 visits   See all ›│
│    ││ [Book] [New note] [Patients]    ┌───────────────────────────┐│
│    ││                                 │ visit rows…               ││
└────┘└───────────────────────────────────────────────────────────────┘
```

#### 3.1.1 VisitList (Today and Schedule)

One `AppList`, one `<li>` per visit, with the whole row as a `<button>` (unchanged behaviour). The row is
`flex w-full items-stretch gap-3 px-4 py-3 text-left hover:bg-sunken active:bg-sunken`:

- The time column `w-18 flex-none`: start `text-app-body font-bold text-ink-900`, end `text-small text-ink-500` (no wrap).
- The status bar: `w-1 flex-none rounded-full` coloured by tag tone (`bg-healthy-dot`, `bg-available-dot`, `bg-over-dot` or `bg-watch-dot`, otherwise `bg-accent-fill`).
- `SquarePhoto size={48}` with `self-center`.
- The text column `flex min-w-0 flex-1 flex-col items-start gap-1`: name `type-app-row text-ink-900 truncate`, "Video call" or the discipline `text-body text-ink-500 truncate`, then `<Tag tone>`.
- No chevron, because the time column already signals a timeline row. Rows are separated by the `not-first:border-t border-border` hairline (unchanged).
- Tag rules (T-VLIST-2) are unchanged.

#### 3.1.2 "Needs you" screen

`AppScreen title="Needs you" onClose={ctx.close}`. The children are grouped by kind. Each group has a
`GroupHeading` (its aside is the count) and one `AppList` of the same rows as §3.1, block 5, in this order:

| Group heading (existing copy) | Rows                           |
| ----------------------------- | ------------------------------ |
| "Patient updates"             | the inbox row (when total > 0) |
| "Notes to write"              | note-due rows                  |
| "Did it happen?"              | to-record rows                 |
| "New patients"                | request rows                   |

Groups with no rows are omitted. Tapping a row still **replaces** the screen (T-SHELL-4).
Groups stack with `flex flex-col gap-6`. On a tablet they sit in `grid @3xl:grid-cols-2 gap-6`.

---

### 3.2 Schedule (`schedule`)

```
┌──────────────────────────────────── 390 ┐
│ December 2026                            │  eyebrow (selected day's Month YYYY)
│ My schedule          (‹) (Today) (›)     │  AppLargeTitle + aside controls
│ ┌───┐┌───┐┌───┐┌───┐┌───┐┌───┐┌───┐     │  WeekStrip: grid-cols-7 gap-1.5, h-17 tiles
│ │30 ││ 1 ││ 2 ││ 3 ││ 4 ││ 5 ││ 6 │     │  number text-app-title extrabold
│ │ M ││ T ││ W ││ T ││ F ││ S ││ S │     │  narrow weekday caption
│ │ • ││ • ││   ││ • ││   ││   ││   │     │  dot: accent today, app-2 has visits
│ └───┘└───┘└───┘└───┘└───┘└───┘└───┘     │  selected = accent fill
│                                          │
│ Tue 1 Dec                      5 visits  │  GroupHeading
│ ┌──────────────────────────────────────┐ │
│ │ VisitList rows…                      │ │
│ └──────────────────────────────────────┘ │
└──────────────────────────────────────────┘
```

1. **`AppLargeTitle eyebrow={monthYear} title="My schedule" aside={…}`**. The aside is
   `flex items-center gap-1.5`:
   - "Previous week": a round button `size-11 rounded-full bg-surface shadow-lift text-ink-900` with `Glyph back 20`, `aria-label="Previous week"`.
   - The **"Today"** pill: `h-11 rounded-full bg-accent-tint px-3.5 text-small font-bold text-accent`.
   - "Next week": the same round button with `Glyph next 20`, `aria-label="Next week"`.
2. **`WeekStrip`** (rebuilt in the `DayStrip` look, still a control): `<div role="group" aria-label="Week" className="grid grid-cols-7 gap-1.5">`. There are seven buttons, Mon to Sun:
   - Base: `flex h-17 flex-col items-center justify-center gap-0.5 rounded-control bg-surface shadow-lift active:scale-[0.98]`.
   - Content: the day number `<b className="text-app-title leading-none font-extrabold">`, the narrow weekday `text-caption font-semibold text-ink-500`, then a dot `size-1.5 rounded-full` that is `bg-accent-fill` for today, `bg-app-2` when the day has visits, and absent otherwise (an empty `size-1.5` spacer keeps the height).
   - Days with no visits use a `text-ink-500` day number (not reduced opacity, which would fail contrast on an enabled button).
   - Selected: `bg-accent-fill text-on-accent`. The weekday becomes `text-on-accent opacity-85` and the dot `bg-on-accent`. `aria-pressed` and the aria label ("{Weekday D Month}, {n} visits") are unchanged.
3. **Day group:** `GroupHeading title="{Weekday D Mon}" aside="{n} visit(s)"`, then `VisitList`, or
   `AppEmpty icon="confirmed" title="No visits on this day" compact` (no body).

Content: `AppPage className="gap-4!"` for blocks 2–3. Loading is §2.3.

**Tablet:** the strip stays seven columns, and the tiles grow to the available width (cap the strip at
`max-w-3xl`). The day group sits below at `max-w-3xl`. The single column is kept on purpose: a day
list is read top to bottom.

---

### 3.3 Patients (`patients`)

```
┌──────────────────────────────────── 390 ┐
│ 18 on your caseload                      │
│ Patients                                 │  AppLargeTitle
│ ( 🔍 Search patients                  ✕) │  AppSearchField (52px pill)
│                                          │
│ Today                        2 patients  │  GroupHeading
│ ┌──────────────────────────────────────┐ │
│ │[ph] Harper Nguyen            1 Dec  ›│ │  SquarePhoto 48, meta = short date
│ │     Chermside · Occupational therapy │ │
│ │[ph] Leo Park                 1 Dec  ›│ │
│ └──────────────────────────────────────┘ │
│ This week                    5 patients  │
│ ┌ … ┐                                    │
│ No visit booked              3 patients  │
│ ┌ … ┐                                    │
└──────────────────────────────────────────┘
```

1. `AppLargeTitle eyebrow="{n} on your caseload" title="Patients"` (unchanged).
2. `AppPage className="gap-4!"`: `AppSearchField label="Search patients"` (unchanged matching and Clear button).
3. **Grouped list.** The sort is unchanged (T-PAT-3), and the sorted list is cut into consecutive groups by its next booked visit, in Brisbane days from `useNow()` (the same `brisbaneDay` arithmetic as `PortalVisits`):
   "Today" (0), "Tomorrow" (1), "This week" (2–6), "Later" (≥ 7) and "No visit booked" (none; reusing the T-PFILE-2 copy).
   Each group is a `GroupHeading` (aside "{n} patient(s)") plus one `AppList`. Empty groups are omitted. Because the sort already orders by next visit, grouping never reorders patients.
4. **Row:** `AppRow leading={<SquarePhoto size={48} …/>} title={name} subtitle="{suburb} · {discipline}" meta={short date without weekday}` with a chevron. It opens the Patient screen.
5. States: loading is `SkeletonList rows={6}`. With no match: `AppEmpty icon="patients" title="No patients found" compact` "Try a name, suburb or service."

**Tablet:** groups stack in one column at `max-w-3xl`, and the search field gets the same width.

---

### 3.4 Clinical (`clinical`)

```
┌──────────────────────────────────── 390 ┐
│ Clinical                                 │  AppLargeTitle (no eyebrow)
│ ┌──────────────────────────────────────┐ │
│ │[☐] My tasks                         ›│ │  AppRow task/teal
│ │    4 open · 2 overdue                │ │
│ └──────────────────────────────────────┘ │
│ Clinical work                            │  AppSection
│ ┌──────────────────────────────────────┐ │
│ │[☐] Assessments                      ›│ │  IconBadge (hub tone)
│ │    Initial and reviews, domains, …   │ │  subtitleLines 2
│ │[◎] Treatment plans                  ›│ │
│ │ …  Documentation             (3)    ›│ │  Tag over with the count
│ └──────────────────────────────────────┘ │
│ My practice                              │
│ ┌ New patients (2) · My workspace · … ┐  │
└──────────────────────────────────────────┘
```

- `AppLargeTitle title="Clinical"`, then `AppPage`.
- "My tasks": `AppList` with one `AppRow icon="task" tone={kindTone.task} title="My tasks" subtitle="{n} open[ · {m} overdue]"` going to Tasks (unchanged).
- Two `AppSection`s ("Clinical work", "My practice"), each with one `AppList` of the `hub` rows: `IconBadge` in the hub tone, title, `subtitleLines={2}`, the count `Tag tone="over"` on "New patients" and "Documentation" when above 0, and a chevron. Each opens `AppWebView` with the row title and href.
- `image` paths stay **defined and unrendered** (T-CLIN-6).

**Tablet:** "My tasks" spans the full width, then `grid gap-8 @3xl:grid-cols-2 @3xl:items-start` with the two sections side by side.

---

### 3.5 Messages (`messages`)

- `AppLargeTitle eyebrow="Patients and families" title="Messages"`.
- `AppPage className="gap-3!"` holding `<div className={cn(cardSurface, "overflow-hidden")}>` (in place of
  `AppCard p-0!`, for the same look without the padding override) around the shared `ConversationList`
  (props unchanged, including `emptyText`).
- Round avatars stay, because `ConversationList` is shared with the Patient app, which shows round avatars too.
- Loading, error ("Try again") and empty states come from `ConversationList` (unchanged).
- Tablet: one column at `max-w-3xl`.

### 3.6 Chat overlay (`ChatOverlay`, shared)

This is unchanged markup, identical to the Patient app's (back, round avatar with live dot, status line,
thread, composer). The redesign adds nothing here.

---

### 3.7 Tasks (hidden tab `tasks`)

```
┌──────────────────────────────────── 390 ┐
│ 2 overdue                                │
│ Tasks                                    │  AppLargeTitle
│ ┌──────────────────────────────────────┐ │
│ │( Open (4) )        Completed         │ │  AppSegmented (filled)
│ └──────────────────────────────────────┘ │
│ ┌──────────────────────────────────────┐ │
│ │[⚠] Call Harper's support coordin… (Overdue)›│
│ │    Due 28 Nov · Harper Nguyen         │ │
│ │[☐] Order shower chair   (High)      ›│ │
│ └──────────────────────────────────────┘ │
└──────────────────────────────────────────┘
```

- `AppLargeTitle eyebrow={"{n} overdue" | "Care coordination"} title="Tasks"`.
- `AppPage className="gap-4!"`: `AppSegmented label="Tasks"` with items `{ id: "open", label: open ? "Open ({n})" : "Open" }`
  and `{ id: "completed", label: "Completed" }`. The count moves into the label, as in the Patient
  app's "Requests (1)", and the `count` prop is dropped. The filled selection comes from the global `[data-app-seg]`.
- List: one `AppList` of the existing rows (alert/red when overdue, otherwise task/teal; title 2 lines;
  subtitle; status "Overdue" or the Urgent/High priority tag; chevron), opening the Task sheet. Completed is capped at 12 (unchanged).
- States: loading is `SkeletonList rows={6}`, which stays up forever on a fetch error (decision D2: parity). Empty: `AppEmpty icon="task"` "Nothing open" or "Nothing completed yet".
- Tablet: `max-w-3xl`.

#### 3.7.1 Task sheet (`AppSheet` auto, title = task ref)

1. `<h4 className="type-app-row text-ink-900">{title}</h4>`.
2. Tag row `mt-2 flex flex-wrap gap-2`: priority `Tag` (tinted, the primary status), then status and category as outline `Tag`s.
3. `AppFacts className="mt-4"` rows: Patient ("None"), Due ("{date}[ (overdue)]" or "No due date"), From.
4. In Progress only: `Area label="What was done?" placeholder="Recorded with the task when you complete it."` with NoteAssist, `mt-4`.
5. Footer: none when closed. Otherwise one primary: "Start task", or "Complete task" (`Glyph done`), disabled while the outcome is under 5 characters. Behaviour is unchanged.

---

### 3.8 Me (hidden tab `me`)

```
┌──────────────────────────────────── 390 ┐
│ ┌──────────────────────────────────────┐ │
│ │ (◉ 76)  Sarah Mitchell               │ │  profile card (PortalMe header)
│ │         Occupational therapist ·     │ │
│ │         Brisbane North               │ │
│ └──────────────────────────────────────┘ │
│ ┌──────────────────────────────────────┐ │
│ │ (82%)  Caseload                      │ │  Ring 64 + figures + status tag
│ │        21 of 25      (● Watch)       │ │
│ └──────────────────────────────────────┘ │
│ ┌──────────────────────────────────────┐ │
│ │ My working week                 38 h │ │
│ │ ▁▇▇▇▇▅▁  Mon … Sun                   │ │
│ │ Usually 8:30 am to 5:00 pm           │ │
│ │ ──────────────────────────────────── │ │
│ │ Approved leave                       │ │
│ │ 21 Dec to 2 Jan · Annual leave       │ │
│ └──────────────────────────────────────┘ │
│ ┌──────────────────────────────────────┐ │
│ │[💳] My earnings                     ›│ │  AppRow wallet/money
│ │    This week, this month, the …      │ │
│ │[⏱] Change hours                    ↗ │ │  LinkRow <a> (leaves the app)
│ │[📅] Request leave                   ↗ │ │
│ │[📄] My timesheet                    ↗ │ │
│ └──────────────────────────────────────┘ │
│            ⇥ Sign out                    │  over text button
└──────────────────────────────────────────┘
```

1. **Profile card** (`PortalMe` header pattern): `px-4 pt-3 pb-5`, then `cardSurface flex items-center gap-4 p-4` holding
   `Avatar name kind="staff" size={76} className="ring-4 ring-accent-tint"` (round, because it is the signed-in person, as in the Patient app),
   and `<h2 className="type-app-title text-ink-900">{user.name}</h2>` with `<p className="mt-1 text-body text-ink-500">{discipline · region | "Therapist"}</p>`.
2. `AppPage className="gap-4! pt-0"`:
   - **Caseload card** (only with data): `cardSurface flex items-center gap-4 p-4` holding `Ring percent size={64} label="Caseload {pct}%"` with the figure `text-small font-extrabold`,
     `<p className="text-small font-semibold text-ink-500">Caseload</p>`, `<p className="text-app-figure font-extrabold text-ink-900">{active}<span className="text-body font-normal text-ink-500"> of {capacity}</span></p>`,
     and the status `Tag` (At Risk over, Healthy healthy, otherwise watch). The text-h2 display figure becomes `text-app-figure`, the app's figure type.
   - **"My working week" card**: `cardSurface p-4`. The heading row is `type-app-row` "My working week" with "{h} h" `text-small font-bold text-ink-500` on the right. The bars keep the same 7-column chart, with each bar `rounded-control bg-accent-fill` in a `bg-sunken` well, h-20, and the day labels `text-caption text-ink-500`.
     Then "Usually {start} to {end}" `text-small text-ink-700`, and "Approved leave" (`text-small font-bold text-ink-700` heading, first 3 periods). The **three links move out of this card** into the list below.
   - **List** (`AppList label="Me"`):
     - `AppRow icon="wallet" tone={kindTone.money} title="My earnings" subtitle="This week, this month, the financial year and what's pending" subtitleLines={2}`, opening the large sheet "My earnings" with `MyEarnings compact` (unchanged).
     - Three **`LinkRow`**s (new local: the same markup as `AppRow`, but the row is an `<a href>` so they stay plain links that leave the app):
       "Change hours" (`time`, tone `teal`) → `/profile?tab=availability`; "Request leave" (`visits`, `blue`) → `/profile?tab=leave`; "My timesheet" (`document`, `ink`) → `/profile?tab=timesheet`.
       The trailing icon is `Glyph next 18 text-ink-400`. Add `hover:no-underline`.
   - **"Sign out"**: a full-width text button `min-h-13 rounded-full text-app-body font-bold text-over hover:bg-over-bg` with `Glyph signOut 20`. There is no confirmation (parity, decision D3).
3. Tablet: `grid gap-4 @3xl:grid-cols-2` for the caseload and week cards, with the list and sign out below at full width.

#### 3.8.1 My earnings sheet (shared `MyEarnings compact`)

`AppSheet size="large" title="My earnings"`, unchanged. Its figures use `font-display`, which is Plus
Jakarta Sans under `[data-app-kind]`, so it picks up the app type automatically. Its `Select`s and the
chart are shared and get no restyle.

---

### 3.9 Visit screen (`VisitScreen`)

Built on the Patient app's `VisitScreen`: `AppScreen title={clientName} alwaysTitle header={<span className="block h-1" />}`, then
the person block, then (on the brief step) the safety, facts, actions and content cards, with a footer action bar.

```
 Brief step (booked, not checked in)        Check-in step                    Checked in
┌──────────────────────────────── 390 ┐ ┌──────────────────────────┐ ┌──────────────────────────┐
│ ‹            Harper Nguyen           │ │ ‹      Harper Nguyen     │ │ ‹      Harper Nguyen     │
│ ┌────┐ Harper Nguyen                 │ │ [ph] Harper Nguyen       │ │ [ph] Harper Nguyen       │
│ │ ph │ Occupational therapy          │ │      (● Booked)          │ │      (● In progress)     │
│ │ 80 │ (● Booked) [Video call]       │ │                          │ │ ┌ Checked in at 9:32 am  │
│ └────┘                               │ │ Arrived at               │ │ │ with Harper and mother.│
│ ┌ ⚠ Precaution ───────────────────┐  │ │ (Now) (9:30 am (booked…))│ │ └────────────────────────│
│ │ Falls risk on stairs…            │ │ │ Who is present?          │ │ ⚠ Precaution …           │
│ └──────────────────────────────────┘ │ │ [For example, partic… ]  │ │ When / Time / Where …    │
│ When       Tue 1 Dec                 │ │ ┌──────────────────────┐ │ │ …                        │
│ Time       9:30 am to 10:30 am       │ │ │☑ It's safe to start  │ │ │                          │
│ Where      Home · Chermside          │ │ │ If not, don't check… │ │ │                          │
│ Service    Occupational therapy      │ │ └──────────────────────┘ │ │──────────────────────────│
│ Consent    Recorded                  │ │ Anything to note on arr… │ │ Left at                  │
│ ( 🎥 Start video call             )  │ │ [                     ]  │ │ (Now) (10:30 am (booked…)│
│ ( ☎ Call )        ( ⌖ Directions )   │ │                          │ │ ( ✓ Check out          ) │
│ ┌ Pre-visit check-in (shared) ─────┐ │ │                          │ └──────────────────────────┘
│ └──────────────────────────────────┘ │ │──────────────────────────│
│ Last visit · Mon 23 Nov              │ │ (       Check in       ) │
│ ┌ plan text… ──────────────────────┐ │ └──────────────────────────┘
│ Goals (Active)                       │
│ ┌ goal · Now 3 · target 10 ────────┐ │
│──────────────────────────────────────│
│        They didn't attend            │  text button (over), only after the end
│ ( ⌖ I've arrived: check in        )  │  primary
└──────────────────────────────────────┘
```

Children (wrapped for tablet as in §2.4), top to bottom:

1. **Person block** (`PersonBlock`, new local): `flex items-center gap-4`. `SquarePhoto size={80}`, then `min-w-0`:
   `<p className="type-app-title text-ink-900">{clientName}</p>`, `<p className="text-body text-ink-500">{discipline}</p>`, and
   `<div className="mt-2 flex flex-wrap gap-2">` holding the **visit `Tag`** (T-VLIST-2, the one primary status) plus, for telehealth, an outline `Tag` "Video call" (secondary meta, the same string VisitList uses).
   The old meta "{discipline} · {short date}, {start} to {end}" is split between this block (discipline) and the facts (When, Time). All its parts stay on screen.
2. **Checked-in banner** (booked and checked in): `rounded-card bg-available-bg px-4 py-3 text-app-body text-available`, with the same copy.
3. **Check-in step** (`step === "checkin"` and not checked in) replaces blocks 4–10 with a `flex flex-col gap-4` form:
   `Choices "Arrived at"` (Now, plus "{start} (booked time)" once started), `Text "Who is present?"`, the safety tick card
   (`<label className="flex items-start gap-3 rounded-card bg-surface shadow-lift p-4">`, a checkbox `size-5.5 accent-(--color-accent-fill)`, a bold line and an ink-500 line, the same copy), and `Text "Anything to note on arrival (optional)"`.
   There is still no way back to the brief except closing (parity).
4. **Briefing loading:** a facts bone `h-40 rounded-card` (§2.3).
5. **Precaution callout** (when present): the §3 vocabulary block, first after the person, because safety leads.
6. **Facts:** `AppFacts` rows When (`shortDate(start)`), Time ("{start} to {end}"), Where ("{location} · {suburb}"), Service, Consent ("Recorded" or "Not yet recorded").
7. **Actions:**
   - "Start video call" (telehealth and booked): `Button variant="primary" className="h-13! w-full rounded-full!"` with `Glyph video 18`, opening the web view "Video call · {name}" and **replacing** the screen (unchanged).
     Because the footer already has a primary, this one is the screen's content-level main action only for telehealth visits. It sits above the footer in the scroll, and the footer primary stays the check-in. This is acceptable because they never compete: video is the room and the footer is the record. See D5.
   - "Call" and "Directions": `grid grid-cols-2 gap-2`, each an `<a>` `flex min-h-13 items-center justify-center gap-2 rounded-full border-[1.5px] border-border-strong bg-surface text-app-body font-bold text-ink-900 hover:no-underline` with `data-app-outline` (Medisense outlines it in aqua through the global rule). The behaviour (`tel:` inert without a phone, Maps in a new tab) is unchanged.
8. **Pre-visit check-in** (booked only): the shared `<VisitCheckin clientId appointmentId />`, unchanged. Its `Pick` pills get 44px targets through rule R3.
9. **Last visit card** (when present): `AppCard title="Last visit · {date}"`, with the body `text-app-body text-ink-900` (plan, summary or "No plan recorded.").
10. **Goals** (when the plan has goals): an `AppSection` with the heading built as `<h3 className="flex items-center gap-2 type-app-section text-ink-900"><Glyph goal 20 className="text-accent" /> Goals ({status})</h3>`,
    then an `AppList` of the first 3 goals, each a non-tappable `AppRow icon="goal" tone={kindTone.plan} title={description} titleLines={2} subtitle="Now {current | not measured} · target {target}"`.
11. **"Write the note"** (completed with an unsigned note): `Button variant="secondary" className="h-13! w-full rounded-full!"` with `Glyph note 18`. It **replaces** the screen with the Note screen.

**Footer** (unchanged logic, new layout):

| State                 | Footer                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| status ≠ booked       | none                                                                                                                                                                                       |
| booked, checked in    | `flex flex-col gap-2`: `Choices "Left at"` (Now; "{end} (booked end)"), then primary "Check out" (`Glyph done`). The toast is "Checked out. Your note is next." and the note doesn't open. |
| booked, brief step    | `flex flex-col gap-1`: **when past the end**, a centred text button "They didn't attend" (`text-over`, no confirmation, D3); then primary "I've arrived: check in" (`Glyph location`).     |
| booked, check-in step | primary "Check in", disabled while attendees are under 2 characters or safe is unticked (the disabled look is `bg-sunken text-ink-500` from `Button`).                                     |

Errors: the toast "Couldn't save" with the detail (unchanged). Success: `ctx.done()`.

**Tablet:** the person block spans the full width. The grid has a main column (blocks 2–11) and a
right rail holding the facts (6) and the actions (7), sticky. The footer bar spans the screen as on the
phone.

---

### 3.10 Note screen (`NoteScreen`)

```
┌──────────────────────────────── 390 ┐
│ ‹                                    │
│ Visit note · OT · Tue 1 Dec · 52 min │  eyebrow (AppLargeTitle default header)
│ Harper Nguyen                        │
│ ┌──────────────────────────────────┐ │
│ │             (🎤)                  │ │  dictation card: 64 round accent button
│ │            Dictate               │ │
│ │ Your rough notes                 │ │
│ │ [What happened, what you saw,  ] │ │  textarea (6 rows, 2 once a draft exists)
│ │ [what's next. AI turns it …    ] │ │
│ └──────────────────────────────────┘ │
│ ┌ ◇ AI draft, needs your approval  Redraft ┐ │  surface-draft (dashed)
│ │ Subjective  [ … ]  NoteAssist      │ │
│ │ Objective   [ … ]                  │ │
│ │ Assessment (your clinical judgement)│ │
│ │ [AI doesn't write the assessment…] │ │
│ │ Plan  [ … ]                        │ │
│ │ Summary the patient sees [ … ]     │ │
│ │ ┌ Not in your notes ─────────────┐ │ │  watch box, data-ai-only
│ └────────────────────────────────────┘ │
│──────────────────────────────────────│
│     Add your assessment to sign.     │
│ ( ✎ Sign note as Sarah Mitchell    ) │
└──────────────────────────────────────┘
```

- `AppScreen title={clientName} eyebrow="Visit note · {discipline} · {date}[ · {n} min]"` (the default large-title header, which keeps the eyebrow).
- **Dictation card:** `cardSurface flex flex-col gap-3 p-4`. A centred column holds the 64px round button (`size-16 rounded-full shadow-lift`; `bg-accent-fill text-on-accent`, or `bg-over-bg text-over` while listening; `Glyph mic` or `micOff` 28; aria and `aria-pressed` unchanged) and the label `text-small font-bold text-ink-700` "Dictate" or "Stop".
  Below, the "Your rough notes" label (`text-small font-bold text-ink-700`) and the textarea (`data-no-assist`, `rounded-field border border-border-strong bg-surface px-4 py-3 text-app-body`, rows 6 or 2, the same placeholder).
- **Drafting:** the `surface-draft` block with 3 `ai-shimmer` lines, `role="status"` and `aria-label="Drafting"` (unchanged).
- **Draft block:** `rounded-card p-4 surface-draft flex flex-col gap-4`. The header row holds `AiChip` "AI draft, needs your approval" and the "Redraft" text button (`data-ai-only`, `min-h-11 text-small font-bold text-accent`).
  The five `Area`s follow in order, each with NoteAssist, and the Assessment placeholder is unchanged. Then the "Not in your notes" box (`data-ai-only`, `rounded-card bg-watch-bg p-3 text-small text-watch`, bold title, first 4 items in `text-ink-700`).
- **Footer:**
  - Draft exists: the hint "Add your assessment to sign." (`text-center text-small text-ink-700`, while the assessment is under 5 characters), then primary "Sign note as {therapistName}" (`Glyph note`), disabled under 5 characters.
  - No draft and AI on: primary "Draft the note with AI" with `AiIcon` (hollow diamond), `data-ai-only`, disabled under 15 characters.
  - No draft and AI off: primary "Write the note".
- The AI never writes the Assessment (T-COND-5), and nothing about that changes.
- **Tablet:** main column = the draft block; right rail = the dictation card (sticky), so the clinician can keep dictating while reading the draft.

---

### 3.11 Request sheet (`RequestSheet`, `AppSheet` auto, "New patient request")

1. Person block (compact): `flex items-center gap-4`, `SquarePhoto size={64}`, the name `type-app-title`, the suburb `text-body text-ink-500`.
2. `AppFacts className="mt-4"`: Service, How often, Where.
3. **Decline step** (replacing 2's position below the person): `Choices "Why can't you take them?"` with the five reasons (default the first).
4. Footer:
   - First step: `Button variant="secondary"` "Decline" (moves to the decline step) and primary "Accept". Both are `flex-1` pills (the sheet footer already makes them `rounded-full`, min-h-12; the global data-btn rule makes them 52px).
   - Decline step: one `Button variant="soft-danger"` "Decline request" (full width). This is the confirmation step itself, and it is coloured because it is the deliberate destructive action.
5. Errors: "Couldn't reply". Success: `ctx.done()`.

On a tablet this is a centred dialog (shared `AppSheet` behaviour).

---

### 3.12 Patient screen (`PatientScreen`)

```
┌──────────────────────────────── 390 ┐
│ ‹            Harper Nguyen           │  AppScreen alwaysTitle
│ ┌────┐ Harper Nguyen                 │  PersonBlock (SquarePhoto 80)
│ │ ph │ Occupational therapy ·        │
│ │ 80 │ Chermside · Weekly            │
│ └────┘                               │
│ ( ✓ Next visit             ) (✉) (🗀)│  primary pill + round tint buttons
│ ┌────────┐┌────────┐┌────────┐       │  tiles (not tappable), data-app-tiles
│ │   ✓    ││   ◎    ││   📅   │       │
│ │   6    ││   3    ││ 4 Dec  │       │
│ │Visits d││ Goals  ││Next vis│       │
│ └────────┘└────────┘└────────┘       │
│ ┌──────────────────────────────────┐ │
│ │(History) Goals  Assess   AI      │ │  AppSegmented filled
│ └──────────────────────────────────┘ │
│ │●[◷] VISIT · 23 Nov               │ │  History timeline
│ │     Home visit                   │ │
│ │     Worked on transfers…         │ │
│ │     by Sarah Mitchell            │ │
│ │●[◎] TREATMENT PLAN · 10 Nov      │ │
└──────────────────────────────────────┘
```

Header (`AppScreen title={c.name} alwaysTitle header={<span className="block h-1" />}`), then the children:

1. **Person block:** `SquarePhoto 80`, the name `type-app-title`, the meta "{discipline} · {suburb} · {frequency}" `text-body text-ink-500` (no tag).
2. **Action row** `flex items-center gap-2`: the primary pill `Button variant="primary" className="h-13! flex-1 rounded-full!"` with `Glyph confirmed 18` and "Next visit" or "No visit booked" (disabled with nothing booked; it **replaces** the screen with the Visit screen), then the round buttons
   `size-13 rounded-full bg-accent-tint text-accent` ("Message {name}" with a conversation; "Full patient file" opening the inner web view). The aria labels are unchanged.
3. **Tiles** (not tappable): the `TodayTiles` look as `<div>`s, with `data-app-tiles`: "Visits done" (`done`), "Goals" (`goal`, count or "–"), "Next visit" (`visit`, short date without weekday or "–").
4. **`AppSegmented label="Patient"`** filled: History · Goals · Assess, plus AI when the AI switch is on. The fallback to History when AI is switched off is unchanged.
5. **History view:** loading shows three timeline bones. The timeline is `<ol className="ml-4 flex flex-col gap-4 border-l-2 border-border pl-6">` with up to 25 events. Each `<li className="relative">`:
   - The node: `IconBadge size={32}` in the kind tone and icon (unchanged mapping), positioned `absolute -left-[41px] top-0` so it sits on the line, with `ring-4 ring-page`.
   - The kind label as `label-caps text-ink-500` with " · {date}", the title `text-app-body font-bold text-ink-900`, the detail `text-small text-ink-700 line-clamp-2` (**hidden when restricted**), and "by {who}" `text-caption text-ink-500`.
   - No empty state (parity).
6. **Goals view:**
   - No plan: `AppEmpty icon="goal" title="No treatment plan yet" action={<Button size="sm" variant="primary" className="rounded-full!">Start a treatment plan</Button>}` (unchanged behaviour).
   - With a plan: the `GoalCard`s (§3.13) in `flex flex-col gap-3`, then "Add a goal" `Button variant="secondary" className="h-13! w-full rounded-full!"` with `Glyph goal` (opens the Goal sheet), then the ghost `Button` "Open the full plan: interventions, budget, sharing" (opens the inner web view "Treatment plan"). Zero goals show no empty text (parity).
7. **Assess view:** loading is a bone. Empty is `AppEmpty icon="task" title="No assessments yet"`. Each assessment card is `cardSurface p-4 flex flex-col gap-3`:
   - The header row: `IconBadge icon="task" tone="violet" size={40}`, then "{purpose} assessment" `type-app-row` and "{support} · <span class='font-mono'>{ref}</span>" `text-small text-ink-500`, then the status `Tag` (Signed or Completed healthy, otherwise available).
   - `AppProgress value label="Assessment" showLabel={false}`, then "{p}% complete · updated {date}" `text-caption text-ink-500`.
   - Buttons: "Visits, report and signing" `Button variant="secondary" className="w-full rounded-full!"` (`Glyph task`), opening the inner Assessment screen. Then `grid grid-cols-2 gap-2` with "Record observation" (secondary, inner Observe sheet) and "Open full assessment" (secondary, inner web view).
   - "Start initial assessment" (`Button variant="primary" className="h-13! w-full rounded-full!"`, `Glyph task`) whenever a need exists, below the cards (unchanged behaviour, including opening the Observe sheet).
8. **AI view:** the shared `PatientAiTab` (unchanged markup). Its inner tablist "AI assistants" is restyled as a filled control by rule R4. All AI marks, the `AiBox` labels and the off-state labels stay.

**Inner layer:** sheets, the Assessment screen and web views still open over this screen through `inner`.

**Tablet:** the person block and action row span the full width. The grid has a main column (segmented control and view) and a right rail with the three tiles stacked as `grid-cols-1` (each tile `h-auto flex-row justify-start gap-3 px-4 py-3`, glyph 24, figure, label), sticky.

---

### 3.13 Goal card, Record progress sheet, Add a goal sheet

**GoalCard:** `cardSurface p-4 flex flex-col gap-3`.

1. The top row `flex items-start gap-3`: `Ring size={56}` ("{n}% towards target", figure `text-caption font-extrabold`) when computable, otherwise `IconBadge icon="goal" tone={kindTone.plan} size={56}`. Then the title `type-app-row` and the state `Tag` (Achieved healthy, On Hold watch, otherwise available). The description is `text-small text-ink-700 line-clamp-2`.
2. A cells well `grid grid-cols-3 divide-x divide-border rounded-control bg-sunken`, each cell `px-3 py-2`: the label `text-caption text-ink-500` ("Started", "Now", "Target") and the value `text-app-body font-bold text-ink-900` (value + unit, or "–").
3. "Last recorded {v} {unit} on {date}" `text-caption text-ink-500` (when there are points).
4. "Record progress" `Button variant="soft" size="sm" className="w-full rounded-full!"`, which opens the Measure sheet.

**Record progress sheet** (`AppSheet` auto): the goal title `type-app-row`, then `Text "Today's value[ ({unit})]"` (placeholder "Target {target} {unit}"), `Choices "How was it measured?"` (four options, default Direct observation) and `Area "What it means (optional)"` (NoteAssist), in `flex flex-col gap-4`.
Footer: primary "Save measurement", disabled while the value is empty. Behaviour is unchanged.

**Add a goal sheet** (`AppSheet` auto): for a signed plan, a watch notice first (`rounded-card bg-watch-bg p-4`: the bold "This plan is signed", then the explanation in `text-small text-ink-700`) and `Text "Why revise the plan?"`.
Then `Text "Goal"`, `Area "What success looks like"`, `Choices "Area"` and `grid grid-cols-3 gap-2` of `Text` Unit, Now and Target, then the hint `text-caption text-ink-500`.
Footer: primary "Add goal" (the same disabled rules, the same two-call revise flow and toasts).

### 3.14 Observe sheet (`AppSheet` auto, "{purpose} · {ref}" or "Initial assessment")

Loading: a bone. Body `flex flex-col gap-4`: the lead line "{n} observations so far. …" `text-small text-ink-700`, then `Choices "Area"`, `Choices "Task observed"`, `Choices "How did they do?"` and `Area "What you saw"`.
Footer: primary "Save observation" (disabled with no domain or item). Behaviour is unchanged.

---

### 3.15 Assessment screen (`AssessmentAppScreen`, app-assessment.tsx)

- `AppScreen title="{purpose} assessment" | "Assessment" eyebrow={ref}` (the default large title, which keeps the eyebrow). Loading is `Skeleton h-60`.
- **Summary card:** `cardSurface flex items-center gap-3 p-4`: `IconBadge icon="task" tone="violet" size={40}`, the participant `type-app-row`, "{support} · {template}" `text-small text-ink-500`, and the status `Tag` on the right.
- **`AppSegmented label="Assessment"`**: items "Visits ({n})" (the count moves into the label as in §3.7, `count` dropped; plain "Visits" at 0), "Report" and "Sign".
- **Visits view:** the Patient app's "What happened" timeline (`ol ml-1.5 flex flex-col gap-3.5 border-l-2 border-border pl-4.5`, an `absolute top-1 -left-6.25 size-3 rounded-full border-2 border-page bg-accent-fill` dot). Each entry: "Visit {i} · {location}" `text-app-body font-bold` (map-pin icon), "{date}, {time} · {author}" `text-small text-ink-500`, the summary `text-small text-ink-700`, "Paused: {reason}" `text-small font-bold text-watch`, and "Outstanding: {list}" `text-caption text-ink-500`. Empty: "No visits recorded yet."
  The **"Record this visit" form** card (`canEdit` and unsigned): `cardSurface p-4 flex flex-col gap-4` with the heading `type-app-row` and the clipboard icon, `Pills "Where"`, the textarea "What happened", and the inputs "Pause reason (optional)" and "Still to finish (comma separated)" restyled to `min-h-13 rounded-field px-4 text-app-body`. "Save visit" is `Button variant="primary" className="h-13! w-full rounded-full!"` (disabled under 3 characters).
- **Report view:** unchanged content and gating. The empty card is `rounded-card border border-dashed border-border-strong bg-surface p-5 text-body text-ink-700` with the `AiText` copy. The report itself is `surface-draft rounded-card p-4` with the `AiChip`/"Reviewed by" tag, the sections as `label-caps` headings, and citation chips.
  Actions are `grid grid-cols-2 gap-2`: "Draft with AI" or "Redraft" (`variant="secondary"`, `AiIcon`, `data-ai-only`) and primary "Review and edit" or "Write report", both `rounded-full! h-13!`. When AI is off, the first is hidden and the primary takes the full width (`data-ai-only` hides it, and the grid becomes `grid-cols-1` with `:has()`, or just use `flex gap-2 *:flex-1`. Prefer the flex version: no CSS needed).
  The editor: the area "Your final narrative" (12 rows), then "Cancel" (ghost) and primary "Save review" (disabled under 20 characters).
- **Sign view:**
  - Signed: the **Signature block** (design rule §6): `rounded-card bg-healthy-bg p-4`, `Glyph lock` in healthy, the signer's name in `type-app-title` (sans in the app, not the serif: §11 overrides), "Signed {date}, {time}. The record is locked; changes need an amendment." `text-small text-ink-700`, and the co-signature tag.
  - Unsigned: `Pills "Outcome"`, the area "Why (your clinical reasoning)", and "Save outcome" (`Button variant="secondary" className="w-full rounded-full!"`, when `canEdit`, disabled under 5 characters).
  - **"Before signing" card**: `cardSurface p-4` with the heading `type-app-row` "Before signing", then either the healthy line "Nothing is blocking. Ready to sign." or the blocker list (`text-over`, warning icon each).
  - **Sign actions move into the `AppScreen` footer** (Sign view, `canEdit` and unsigned only): the secondary "Mark ready" (disabled with blockers or when Pending Signature) and primary "Sign" (`Glyph signature`, disabled with blockers). There is no confirmation (parity, D3). The blockers card sits directly above, so the reason a button is disabled stays in view.
- Toasts and errors are unchanged. The form inputs keep NoteAssist through `NoteAssistEverywhere`.

---

### 3.16 Patient updates inbox, Concern review, Check-in review (shared, enhance-therapist.tsx)

All three are legacy large sheets from `ET`, and their markup is unchanged:

- The inbox sheet (groups "AI answers flagged" (AiOnly), "Concerns", "Pre-visit check-ins", "Home coach"; the attachment, reporter badge and act toasts).
- Concern review (category tag + "Rule-based category · not a diagnosis", duplicate note, AI review card, original report, Decision pick, the two areas, history, "Save decision").
- Check-in review (meta, rule flags box, AI briefing, original answers, note area, "Ask to clarify" and "Mark reviewed").

They pick up the app font, tags, buttons (52px), and through rule R3 the 44px `Pick` pills. They open
from the Needs you inbox row (Today) and from the Visit screen check-in panel, as now.

### 3.17 Booking agent sheet (shared `BookingAgent compact`)

`AppSheet size="large" title="Booking agent"`, opened by the Today "Book" quick action (not AI-gated;
only its "AI understood" chip hides). The markup is unchanged. Its "Visit type" radiogroup gets rule R3.

### 3.18 NoteAssist (shared)

This is unchanged. It sits under every local `Area` (where `wantsAssist`) and automatically under the
AA textareas. It doesn't appear on the rough notes (`data-no-assist`) or in chat.

---

## 4. Styling notes for `src/app/app-therapist.css`

The rules for local components go in JSX as Tailwind utilities (above). This file holds only what
can't be expressed in therapist-app.tsx or app-assessment.tsx markup, namely shared components and
cross-cutting overrides. Everything is scoped to `[data-app-kind="therapist"]` and uses tokens only.

**Cascade note:** this file is imported unlayered into `globals.css`, before the `[data-app-kind]` block,
so it beats Tailwind utilities but **loses specificity ties** to the later global app rules. R2 is
written to win on specificity.

```css
/* R1. The tablet rail matches the bottom bar: a wider pill and a bold current label. */
[data-app-kind="therapist"] nav[aria-label="App sections"]:not([data-app-tabs]) {
  border-right-color: transparent;
  box-shadow: 1px 0 12px color-mix(in srgb, var(--color-ink-900) 7%, transparent);
}
[data-app-kind="therapist"]
  nav[aria-label="App sections"]:not([data-app-tabs])
  [data-app-tab-pill] {
  width: 4rem;
  height: 2.125rem;
}
[data-app-kind="therapist"]
  nav[aria-label="App sections"]:not([data-app-tabs])
  [aria-current="page"]
  > span:last-child {
  font-weight: 700;
}

/* R2. A late tasks tile turns its glyph to the watch colour. Doubled :root out-ranks the global
   brand colour for the third tile. */
:root:root [data-app-kind="therapist"] [data-app-tiles] > [data-late]:nth-child(3) svg {
  color: var(--color-watch);
}

/* R3. Choice pills in shared forms (Pick in enhance-ui, the booking agent's radiogroups): 44px
   targets and the app's bolder label, like the local Choices. */
[data-app-kind="therapist"] [data-app] [role="radiogroup"] > button[role="radio"] {
  min-height: 2.75rem;
  padding-inline: 1rem;
  font-size: var(--text-small);
  font-weight: 700;
}

/* R4. The Patient screen's "AI assistants" switch looks like the filled segmented control. */
[data-app-kind="therapist"] [role="tablist"][aria-label="AI assistants"] {
  border-radius: 1.25rem;
  padding: 5px;
}
[data-app-kind="therapist"] [role="tablist"][aria-label="AI assistants"] > button {
  min-height: 3.25rem;
  border-radius: 1rem;
  color: var(--color-accent);
  font-weight: 700;
}
[data-app-kind="therapist"]
  [role="tablist"][aria-label="AI assistants"]
  > button[aria-selected="true"] {
  background: var(--color-accent-fill);
  color: var(--color-on-accent);
  box-shadow: none;
}

/* R5. Text inputs in shared forms (Field in enhance-ui and the check-in panel's "Add a question")
   take the app's 52px field. Search and chat inputs aren't inside a label, so they are untouched. */
[data-app-kind="therapist"]
  [data-app]
  label
  > input:is([type="text"], [type="date"], :not([type])) {
  min-height: 3.25rem;
  border-radius: var(--radius-field);
  font-size: var(--text-app-body);
}

/* R6. On the welcome screen the sign-in submit is a pill, like the Patient app's buttons. */
[data-app-kind="therapist"] [data-t-welcome] form button[type="submit"] {
  border-radius: 9999px;
}
```

**Hooks the implementer adds in therapist-app.tsx:**

| Hook               | Element                                     | Used by                                        |
| ------------------ | ------------------------------------------- | ---------------------------------------------- |
| `data-app-tiles`   | Today tiles grid; Patient screen tiles grid | the global brand colours for tiles 2 and 3; R2 |
| `data-late`        | the Today tasks tile when overdue > 0       | R2                                             |
| `data-t-welcome`   | the `TherapistWelcome` root                 | R6                                             |
| `data-quick-link`  | the wrapper around `QuickSignIn`            | the global quiet-link rule                     |
| `data-app-outline` | the Call and Directions links               | the global aqua outline (Medisense)            |

**Token map used by this spec** (both themes resolve these): `bg-page`, `bg-surface`, `bg-sunken`,
`border-border`, `border-border-strong`, `text-ink-900/700/500/400`, `bg-accent-fill`, `text-on-accent`,
`bg-accent-tint`, `text-accent`, `bg-app-2`, `text-app-2-ink`, `text-app-3-ink`,
`bg-{healthy|watch|over|available}-bg`, `text-{…}`, `bg-{…}-dot`, `rounded-card` (14),
`rounded-control` (14), `rounded-field` (14), `rounded-tag` (8), `rounded-sheet` (26), `shadow-lift`,
`shadow-overlay`, `type-app-hero` (32/800), `type-app-large` (28/800), `type-app-title` (20/800),
`type-app-section` (18/800), `type-app-row` (16/700), `text-app-figure` (28), `text-app-body` (15),
`text-body` (14), `text-small` (13), `text-caption` (12), `label-caps`, `font-mono` for refs.
Avoid all of these: raw colours, gradients, blur, glow, and the sparkle or robot icons. The
PatientAiTab's lucide `BotMessageSquare` tab icon is shared and pre-existing, so it is not this
redesign's to change; see §6.

**Motion:** the press is `active:scale-[0.98]` on every tappable card, tile and pill. The week-strip
selection and the segmented controls use `transition-colors duration-(--duration-base)`. Screens and
sheets keep the shared push and rise animations. Everything respects `prefers-reduced-motion` through
the shared utilities.

---

## 5. Parity table

Every inventory ID and where it lives in the new design. "Unchanged" means the same component,
behaviour and copy, possibly restyled.

### 5.1 Entry

| ID         | New location                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| T-ENTRY-1  | Unchanged: `PhoneLoading` route fallback (page.tsx is not touched).                                                              |
| T-ENTRY-2  | Unchanged: page metadata and `appDemoAccounts("therapist")`.                                                                     |
| T-ENTRY-3  | §2.3 session loading: the tab bar is shown and clickable, with `TodaySkeleton full`.                                             |
| T-ENTRY-4  | §2.2 `TherapistWelcome`: brand line, "Therapist sign-in", the form card, QuickSignIn. The tab bar is hidden (D1).                |
| T-ENTRY-5  | §2.2, item 4: the wrong-role watch banner with the same copy.                                                                    |
| T-ENTRY-6  | §2.2, item 6: `SignInForm staffOnly` (unchanged component). R5 sizes its inputs and R6 rounds the submit.                        |
| T-ENTRY-7  | Unchanged inside `SignInForm` (`onSignedIn` → `reload()`).                                                                       |
| T-ENTRY-8  | Unchanged inside `SignInForm` (the ChoosePassword step in the same card).                                                        |
| T-ENTRY-9  | §2.2, item 7: `QuickSignIn` inside `data-quick-link`. The one-account and several-account (legacy sheet) behaviour is unchanged. |
| T-ENTRY-10 | Unchanged: `ErrorNote` replaces every tab on a home error, padded `p-4`.                                                         |
| T-ENTRY-11 | Kept as is (D2): Tasks stays on its skeleton and the briefing stays on its bone after an error.                                  |

### 5.2 Shell

| ID         | New location                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------- |
| T-SHELL-1  | §2.1 tab bar, the same five tabs, icons and order. Rail styling is R1.                                        |
| T-SHELL-2  | §2.1 Messages badge (`useUnreadMessages`).                                                                    |
| T-SHELL-3  | §2.1 hidden tabs and their entry points (bell, tile, Clinical row, profile button).                           |
| T-SHELL-4  | §2.4 one overlay slot (open replaces, close, done).                                                           |
| T-SHELL-5  | §2.4 chat precedence; §3.6.                                                                                   |
| T-SHELL-6  | §2.4 nested layers unchanged (Patient `inner`, inbox, check-in review, insights review, quick sign-in sheet). |
| T-SHELL-7  | Unchanged live refresh (no logic change).                                                                     |
| T-SHELL-8  | §2.1 `PhoneFrame kind="therapist"` (unchanged shared shell).                                                  |
| T-SHELL-9  | §2.1 the `frame` copy, unchanged.                                                                             |
| T-SHELL-10 | Unchanged status bar (PhoneFrame).                                                                            |

### 5.3 Today and VisitList

| ID         | New location                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| T-TODAY-1  | §3.1, block 1 `AppLandingHeader` (date eyebrow, greeting, accent name, bell, profile).                                              |
| T-TODAY-2  | §3.1, block 1 bell (aria, overdue count, opens Tasks).                                                                              |
| T-TODAY-3  | §3.1, block 1 `ProfileButton kind="staff"` → Me.                                                                                    |
| T-TODAY-4  | §2.3 Today loading (`SkeletonHero`, `TileSkeleton`, `SkeletonList 3`).                                                              |
| T-TODAY-5  | Unchanged derivation of todays / next / done.                                                                                       |
| T-TODAY-6  | §3.1, block 3 `NextVisitHero` (label, chip, square photo, name, discipline and series, time footer, message, Briefing or Continue). |
| T-TODAY-7  | §3.1, block 3 "No next visit" card (green done badge, the two copies).                                                              |
| T-TODAY-8  | §3.1, block 4 `TodayTiles` (three tiles, the same targets, the Notes tile inert at 0, late label + `data-late`).                    |
| T-TODAY-9  | §3.1, block 5 section (CountPill or "All done", first 5, empty card).                                                               |
| T-TODAY-10 | §3.1, block 5 rows (a)–(d) in the same order, tags and targets.                                                                     |
| T-TODAY-11 | §3.1.2 "Needs you" screen (all rows, grouped by kind, replaces on tap).                                                             |
| T-TODAY-12 | §3.1, block 5: `{inbox.sheet}` stays mounted in the section.                                                                        |
| T-TODAY-13 | §3.1, block 6 "Today" section (See all, AppEmpty, VisitList).                                                                       |
| T-TODAY-14 | §3.1, block 7 `AppQuickActions` (Book, New note disabled with none due, Patients).                                                  |
| T-VLIST-1  | §3.1.1 VisitList row (time, status bar, photo, name, Video call or discipline, tag, opens Visit).                                   |
| T-VLIST-2  | §3.1.1 tag rules unchanged.                                                                                                         |

### 5.4 Schedule, Patients, Clinical, Messages

| ID        | New location                                                                             |
| --------- | ---------------------------------------------------------------------------------------- |
| T-SCHED-1 | §2.3 Schedule loading (the title plus the strip and list bones).                         |
| T-SCHED-2 | §3.2, item 1: large title, month eyebrow, "Today" pill.                                  |
| T-SCHED-3 | §3.2, item 2 `WeekStrip` (seven buttons, dots, selected fill, aria-pressed and label).   |
| T-SCHED-4 | §3.2, item 1 aside: "Previous week" and "Next week" round buttons.                       |
| T-SCHED-5 | §3.2, item 3 day group (title, "{n} visit(s)", AppEmpty, VisitList).                     |
| T-SCHED-6 | Unchanged data scope.                                                                    |
| T-PAT-1   | §3.3, item 1 title and eyebrow.                                                          |
| T-PAT-2   | §3.3, item 2 `AppSearchField` (label, matching, Clear search).                           |
| T-PAT-3   | §3.3, item 3: the sort is unchanged, and the groups follow it.                           |
| T-PAT-4   | §3.3, item 5 states.                                                                     |
| T-PAT-5   | §3.3, item 4 row (photo, name, suburb · discipline, short date, chevron, opens Patient). |
| T-CLIN-1  | §3.4 title "Clinical".                                                                   |
| T-CLIN-2  | §3.4 "My tasks" row.                                                                     |
| T-CLIN-3  | §3.4 "Clinical work" section, six web-view rows.                                         |
| T-CLIN-4  | §3.4 "My practice" section, eight web-view rows.                                         |
| T-CLIN-5  | §3.4 over count tags on New patients and Documentation.                                  |
| T-CLIN-6  | §3.4 row look (tinted tile, two-line subtitle, chevron). Images stay unrendered.         |
| T-MSG-1   | §3.5 title and eyebrow.                                                                  |
| T-MSG-2   | §3.5 `ConversationList` in a card surface (loading, error, empty unchanged).             |
| T-MSG-3   | §3.5 shared rows unchanged; they open `ChatOverlay`.                                     |

### 5.5 Tasks and Me

| ID       | New location                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------- |
| T-TASK-1 | §3.7 title and eyebrow.                                                                              |
| T-TASK-2 | §3.7 `AppSegmented` "Open ({n})" / "Completed", with the same filters and cap.                       |
| T-TASK-3 | §3.7 states (skeleton, AppEmpty copies).                                                             |
| T-TASK-4 | §3.7 row (icon by overdue, two-line title, subtitle, Overdue or priority tag, opens the Task sheet). |
| T-TASK-5 | §3.7.1 Task sheet body (ref title, task title, tags, facts, "What was done?").                       |
| T-TASK-6 | §3.7.1 footer (none when closed, Start or Complete, the same call and toasts).                       |
| T-ME-1   | §3.8, item 1 profile card (avatar 76 with tint ring, name, discipline · region or "Therapist").      |
| T-ME-2   | §3.8, item 2 caseload card (ring, figures, status tag).                                              |
| T-ME-3   | §3.8, item 2 "My working week" card (total, bars, usual hours, approved leave).                      |
| T-ME-4   | §3.8, item 2 list: three `LinkRow`s (plain `<a>` with the same hrefs).                               |
| T-ME-5   | §3.8, item 2 list: "My earnings" row → large sheet (§3.8.1).                                         |
| T-ME-6   | §3.8, item 2 "Sign out" over text button (same call, no confirmation, D3).                           |

### 5.6 Visit, Note, Request

| ID         | New location                                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| T-VISIT-1  | §3.9, item 1 person block (photo, name, discipline, visit tag). The date and time move to facts (item 6).               |
| T-VISIT-2  | §3.9, item 4 briefing loading bone (same endpoint).                                                                     |
| T-VISIT-3  | §3.9, item 2 checked-in banner.                                                                                         |
| T-VISIT-4  | §3.9, item 5 precaution callout.                                                                                        |
| T-VISIT-5  | §3.9, item 8 `VisitCheckin`.                                                                                            |
| T-VISIT-6  | §3.9, item 7 "Start video call" (replaces the screen with the web view).                                                |
| T-VISIT-7  | §3.9, item 7 Call and Directions links.                                                                                 |
| T-VISIT-8  | §3.9, item 6 facts Where, Service, Consent.                                                                             |
| T-VISIT-9  | §3.9, item 9 Last visit card.                                                                                           |
| T-VISIT-10 | §3.9, item 10 Goals (heading with status, first 3).                                                                     |
| T-VISIT-11 | §3.9, item 11 "Write the note" (replaces with the Note screen).                                                         |
| T-VISIT-12 | §3.9 footer, brief step ("I've arrived: check in"; "They didn't attend" after the end, no confirmation).                |
| T-VISIT-13 | §3.9, item 3 check-in step body (Arrived at, Who is present?, safety tick, arrival note; no way back).                  |
| T-VISIT-14 | §3.9 footer, check-in step ("Check in", the same disabled rule and call).                                               |
| T-VISIT-15 | §3.9 footer, checked in ("Left at", "Check out", the toast, no note opening).                                           |
| T-VISIT-16 | §3.9 footer, status ≠ booked: none.                                                                                     |
| T-VISIT-17 | §3.9 errors and success unchanged.                                                                                      |
| T-NOTE-1   | §3.10 screen title and eyebrow.                                                                                         |
| T-NOTE-2   | Unchanged initial state (prefill, `aiDrafted`).                                                                         |
| T-NOTE-3   | §3.10 dictation card (64 round button, aria, label, en-AU speech, the info toast).                                      |
| T-NOTE-4   | §3.10 "Your rough notes" textarea (`data-no-assist`, rows 6 or 2, placeholder).                                         |
| T-NOTE-5   | §3.10 footer, "Draft the note with AI" (`AiIcon`, `data-ai-only`, under-15 rule, the assessment kept, the error toast). |
| T-NOTE-6   | §3.10 footer, "Write the note" when AI is off.                                                                          |
| T-NOTE-7   | §3.10 drafting shimmer (`role="status"`, "Drafting").                                                                   |
| T-NOTE-8   | §3.10 draft block (`AiChip`, Redraft, the five areas with NoteAssist, the assessment placeholder).                      |
| T-NOTE-9   | §3.10 "Not in your notes" box.                                                                                          |
| T-NOTE-10  | §3.10 footer, the hint plus "Sign note as {name}" (under-5 rule, the toasts, done).                                     |
| T-REQ-1    | §3.11, items 1–2 sheet (photo, name, suburb, facts).                                                                    |
| T-REQ-2    | §3.11, item 4 first-step footer (Decline → step, Accept).                                                               |
| T-REQ-3    | §3.11, items 3–4 decline step (the reasons, "Decline request").                                                         |
| T-REQ-4    | §3.11, item 5 errors and success.                                                                                       |

### 5.7 Shared review and agent surfaces

| ID          | New location                                                              |
| ----------- | ------------------------------------------------------------------------- |
| T-INBOX-1   | Unchanged data (`useTherapistInbox`); the total feeds the §3.1 inbox row. |
| T-INBOX-2   | §3.16 legacy sheet "Patient updates", unchanged.                          |
| T-INBOX-3   | §3.16 "AI answers flagged" (AiOnly), unchanged.                           |
| T-INBOX-4   | §3.16 "Concerns", unchanged.                                              |
| T-INBOX-5   | §3.16 "Pre-visit check-ins", unchanged.                                   |
| T-INBOX-6   | §3.16 "Home coach", unchanged.                                            |
| T-INBOX-7   | §3.16 attachment, unchanged.                                              |
| T-INBOX-8   | §3.16 reporter badge, unchanged.                                          |
| T-INBOX-9   | §3.16 `act()` errors, unchanged.                                          |
| T-CONCERN-1 | §3.16 Concern review sheet, unchanged.                                    |
| T-CONCERN-2 | §3.16 category tag + rule copy.                                           |
| T-CONCERN-3 | §3.16 duplicate note.                                                     |
| T-CONCERN-4 | §3.16 AI review card (hidden when AI is off).                             |
| T-CONCERN-5 | §3.16 original report card.                                               |
| T-CONCERN-6 | §3.16 Decision `Pick` (R3 sizing).                                        |
| T-CONCERN-7 | §3.16 the two areas.                                                      |
| T-CONCERN-8 | §3.16 action history.                                                     |
| T-CONCERN-9 | §3.16 "Save decision".                                                    |
| T-CKREV-1   | §3.16 Check-in review sheet (from the inbox and from VisitCheckin).       |
| T-CKREV-2   | §3.16 meta line.                                                          |
| T-CKREV-3   | §3.16 rule flags box.                                                     |
| T-CKREV-4   | §3.16 AI briefing box (hidden when AI is off).                            |
| T-CKREV-5   | §3.16 original answers.                                                   |
| T-CKREV-6   | §3.16 note area.                                                          |
| T-CKREV-7   | §3.16 footer ("Ask to clarify", "Mark reviewed").                         |
| T-CHECKIN-1 | §3.9, item 8 `VisitCheckin` data and loading, unchanged.                  |
| T-CHECKIN-2 | §3.9, item 8 not-submitted card.                                          |
| T-CHECKIN-3 | §3.9, item 8 Template `Pick` (R3).                                        |
| T-CHECKIN-4 | §3.9, item 8 question list, Remove, Add (R5 input).                       |
| T-CHECKIN-5 | §3.9, item 8 "Also send by" `Pick` (R3).                                  |
| T-CHECKIN-6 | §3.9, item 8 Send check-in / Send again + secure link.                    |
| T-CHECKIN-7 | §3.9, item 8 automatic send `Pick` + Automation caption.                  |
| T-CHECKIN-8 | §3.9, item 8 submitted row → Check-in review.                             |
| T-BOOK-1    | §3.17 booking agent data and loading, unchanged.                          |
| T-BOOK-2    | §3.17 greeting + task cards.                                              |
| T-BOOK-3    | §3.17 "Coming up" and "Try saying" chips.                                 |
| T-BOOK-4    | §3.17 free-text input and send.                                           |
| T-BOOK-5    | §3.17 echo bubbles and "AI understood" (hidden when AI is off).           |
| T-BOOK-6    | §3.17 pick a patient.                                                     |
| T-BOOK-7    | §3.17 pick a visit.                                                       |
| T-BOOK-8    | §3.17 options, Visit type radiogroup (R3), slots.                         |
| T-BOOK-9    | §3.17 propose.                                                            |
| T-BOOK-10   | §3.17 ProposalCard (Confirm, Cancel, Retry).                              |
| T-BOOK-11   | §3.17 finish bubble + "Do another task".                                  |
| T-BOOK-12   | §3.17 busy line and error toast.                                          |

### 5.8 Patient screen and its layers

| ID         | New location                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| T-PFILE-1  | §3.12, item 1 person block (photo, name, meta).                                                       |
| T-PFILE-2  | §3.12, item 2 action row (Next visit / No visit booked, Message, Full patient file).                  |
| T-PFILE-3  | §3.12, item 3 tiles (not tappable).                                                                   |
| T-PFILE-4  | §3.12, item 4 segmented control (History, Goals, Assess, AI when on; the fallback).                   |
| T-PFILE-5  | Unchanged data and `refresh()`.                                                                       |
| T-PFILE-6  | §3.12, item 5 History timeline (up to 25, kind icons, detail hidden when restricted, no empty state). |
| T-PFILE-7  | §3.12, item 6 no-plan AppEmpty + "Start a treatment plan".                                            |
| T-PFILE-8  | §3.12, item 6 with a plan: GoalCards, "Add a goal", "Open the full plan…".                            |
| T-PFILE-9  | §3.12, item 8 AI view (`PatientAiTab`, AI on only).                                                   |
| T-PFILE-10 | §3.12, item 7 Assess cards (tag, progress, three buttons).                                            |
| T-PFILE-11 | §3.12, item 7 "Start initial assessment".                                                             |
| T-GOAL-1   | §3.13 GoalCard.                                                                                       |
| T-MSHEET-1 | §3.13 Record progress sheet body.                                                                     |
| T-MSHEET-2 | §3.13 Record progress footer.                                                                         |
| T-GSHEET-1 | §3.13 Add a goal, the signed-plan notice and reason.                                                  |
| T-GSHEET-2 | §3.13 Add a goal fields and hint.                                                                     |
| T-GSHEET-3 | §3.13 Add a goal footer (rules, revise flow, toasts).                                                 |
| T-OBS-1    | §3.14 Observe sheet title and loading.                                                                |
| T-OBS-2    | §3.14 body (lead line, three Choices, area).                                                          |
| T-OBS-3    | §3.14 footer.                                                                                         |
| T-ASMT-1   | §3.15 screen title, eyebrow ref, loading.                                                             |
| T-ASMT-2   | §3.15 summary card.                                                                                   |
| T-ASMT-3   | §3.15 segmented "Visits ({n})" · Report · Sign.                                                       |
| T-ASMT-4   | §3.15 Visits timeline and empty line.                                                                 |
| T-ASMT-5   | §3.15 "Record this visit" form.                                                                       |
| T-ASMT-6   | §3.15 Report empty card (`AiText` copy).                                                              |
| T-ASMT-7   | §3.15 report draft surface.                                                                           |
| T-ASMT-8   | §3.15 report actions and editor.                                                                      |
| T-ASMT-9   | §3.15 Signature block (signed).                                                                       |
| T-ASMT-10  | §3.15 Outcome pills, reason, "Save outcome".                                                          |
| T-ASMT-11  | §3.15 "Before signing" card.                                                                          |
| T-ASMT-12  | §3.15 footer "Mark ready" and "Sign" (same rules, no confirmation).                                   |
| T-ASMT-13  | §3.15 errors and reload, unchanged.                                                                   |
| T-AI-1     | §3.12, item 8 inner tablist (R4 filled look), the same four tabs and loading.                         |
| T-AI-2     | §3.12, item 8 Coach unavailable copy (shared, unchanged).                                             |
| T-AI-3     | §3.12, item 8 Caregiver access card (unchanged; PickMany and Field get R3 and R5).                    |
| T-AI-4     | §3.12, item 8 Explanation level `Pick` (R3).                                                          |
| T-AI-5     | §3.12, item 8 activity card (unchanged).                                                              |
| T-AI-6     | §3.12, item 8 activity buttons (unchanged).                                                           |
| T-AI-7     | §3.12, item 8 "How it answers questions" `Pick` (R3).                                                 |
| T-AI-8     | §3.12, item 8 Edit steps panel (R5).                                                                  |
| T-AI-9     | §3.12, item 8 Digest.                                                                                 |
| T-AI-10    | §3.12, item 8 Insights (period Pick R3, chart, AiBox).                                                |
| T-AI-11    | §3.12, item 8 insight buttons.                                                                        |
| T-AI-12    | §3.12, item 8 Clinical review sheet (legacy, unchanged).                                              |
| T-AI-13    | §3.12, item 8 Care team briefing.                                                                     |
| T-AI-14    | §3.12, item 8 suggestion cards.                                                                       |
| T-AI-15    | §3.12, item 8 "Share an update" card.                                                                 |
| T-AI-16    | §3.12, item 8 shares list.                                                                            |
| T-AI-17    | §3.12, item 8 Copilot.                                                                                |
| T-AI-18    | §3.12, item 8 "Delete copilot history" (unchanged, no confirmation).                                  |

### 5.9 Chat, earnings, assist

| ID         | New location                                  |
| ---------- | --------------------------------------------- |
| T-CHAT-1   | §3.6 `ChatOverlay` header, unchanged.         |
| T-CHAT-2   | §3.6 thread loading, error, empty.            |
| T-CHAT-3   | §3.6 messages, states, retry, typing.         |
| T-CHAT-4   | §3.6 composer.                                |
| T-EARN-1   | §3.8.1 `MyEarnings` data, error, loading.     |
| T-EARN-2   | §3.8.1 rate-missing banner.                   |
| T-EARN-3   | §3.8.1 figures grid.                          |
| T-EARN-4   | §3.8.1 "Last 12 weeks" chart.                 |
| T-EARN-5   | §3.8.1 filters.                               |
| T-EARN-6   | §3.8.1 rows, empty, footnote.                 |
| T-ASSIST-1 | §3.18 where NoteAssist appears (unchanged).   |
| T-ASSIST-2 | §3.18 Dictate / Stop.                         |
| T-ASSIST-3 | §3.18 "Write with AI", Undo, AI label, error. |

### 5.10 Conditions

| ID        | New location                                                                                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-COND-1  | Unchanged role check; no permission gating is added.                                                                                                                                          |
| T-COND-2  | Every `data-ai-only` element keeps its attribute in the new markup (Note footer, Redraft, the missing box, `AiChip`/`AiIcon`, the AA report and draft buttons). `surface-draft` is unchanged. |
| T-COND-3  | Unchanged React AI checks (Note footer swap, the AI segment fallback, AiOnly inbox group, AA `AiText` and labels, NoteAssist errors).                                                         |
| T-COND-4  | Unchanged non-gated items (Book and the agent, side-panel copy, rough-notes placeholder, dictation, Clinical subtitle).                                                                       |
| T-COND-5  | §3.10: the AI never writes the Assessment, and signing needs 5 or more characters.                                                                                                            |
| T-COND-6  | Unchanged time reads (`useNow` once; Visit `new Date()` per render). Patients grouping also uses `useNow`.                                                                                    |
| T-COND-7  | §3.9 footer and item 3 (time-dependent controls); §3.1, block 1 greeting thresholds.                                                                                                          |
| T-COND-8  | §2.1 rail, §2.4 tablet width rule, each screen's "Tablet" paragraph. Sheets are centred dialogs (shared).                                                                                     |
| T-COND-9  | Every data-dependent block keeps its condition (hero, message buttons, video, check-in panel, Write the note, Start initial assessment, AA form, caregiver card).                             |
| T-COND-10 | §3.11 decline confirmation kept. The no-confirmation set is unchanged (D3).                                                                                                                   |

### 5.11 Shared components

| ID          | New location                                                                                                                                                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-SHARED-1  | Used as is (PhoneFrame and friends), no edits.                                                                                                                                                                                                                         |
| T-SHARED-2  | Used as is (the `ui` primitives); restyled only through R1–R5 and existing global rules.                                                                                                                                                                               |
| T-SHARED-3  | `AppStatTiles` (only used here) is replaced in therapist-app.tsx by the local tile markup, `AppQuickActions` and `AppSearchField` are used as is, and `AppRecordHeader` is replaced by the local `PersonBlock`. These are files outside scope, so they are not edited. |
| T-SHARED-4  | Legacy wrappers untouched (used by ET, QS, BA).                                                                                                                                                                                                                        |
| T-SHARED-5  | `ChatOverlay`/`ChatThread` untouched (§3.6).                                                                                                                                                                                                                           |
| T-SHARED-6  | `ConversationList` and the hooks untouched (§3.5).                                                                                                                                                                                                                     |
| T-SHARED-7  | `SignInForm` untouched; R5 and R6 restyle it in the welcome screen only.                                                                                                                                                                                               |
| T-SHARED-8  | `QuickSignIn` untouched; the global `data-quick-link` restyles it.                                                                                                                                                                                                     |
| T-SHARED-9  | `BookingAgent`/`ProposalCard` untouched; R3.                                                                                                                                                                                                                           |
| T-SHARED-10 | `MyEarnings` untouched (§3.8.1).                                                                                                                                                                                                                                       |
| T-SHARED-11 | `PatientAiTab`/`VisitCheckin` untouched; R3, R4 and R5.                                                                                                                                                                                                                |
| T-SHARED-12 | EU parts untouched; R3 and R5.                                                                                                                                                                                                                                         |
| T-SHARED-13 | `AssessmentAppScreen`, edited in app-assessment.tsx (§3.15).                                                                                                                                                                                                           |
| T-SHARED-14 | NoteAssist untouched (§3.18).                                                                                                                                                                                                                                          |
| T-SHARED-15 | Web primitives used as is (`Button`, `Tag`, `toast`, `Avatar`, `Ring`, `AiChip`, `AiIcon`, `ErrorNote`, `EmptyNote`, `Skeleton`).                                                                                                                                      |
| T-SHARED-16 | All rebuilt locally in therapist-app.tsx per §3. New locals: `TherapistWelcome`, `TodaySkeleton`, `TileSkeleton`, `TodayTiles`, `SquarePhoto`, `GroupHeading`, `WeekStrip`, `PersonBlock`, `LinkRow`.                                                                  |

### 5.12 Copy

| ID        | New location                                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| T-COPY-1  | §2.2 "Therapist sign-in" + the brand line.                                                                 |
| T-COPY-2  | §3.1, block 1.                                                                                             |
| T-COPY-3  | §3.2, item 1.                                                                                              |
| T-COPY-4  | §3.3, item 1.                                                                                              |
| T-COPY-5  | §3.4.                                                                                                      |
| T-COPY-6  | §3.5.                                                                                                      |
| T-COPY-7  | §3.7.                                                                                                      |
| T-COPY-8  | §3.8, item 1 (the name, now in the profile card, plus the discipline line).                                |
| T-COPY-9  | §3.1.2, §3.9, §3.10, §3.12, §3.15 (screen titles and eyebrows unchanged).                                  |
| T-COPY-10 | §3.7.1, §3.8.1, §3.11, §3.13, §3.14, §3.16, §3.17 and the legacy sheets (sheet titles unchanged).          |
| T-COPY-11 | §3.4, §3.9, item 7, §3.12, items 2, 6 and 7 (web-view titles unchanged).                                   |
| T-COPY-12 | Section headings kept verbatim where they render (§3.1, §3.2, §3.4, §3.8, §3.9, §3.15, shared components). |
| T-COPY-13 | Empty sentences kept verbatim in their states (§3.1, §3.2, §3.3, §3.5, §3.7, §3.12, §3.15, shared).        |
| T-COPY-14 | §3.16 inbox empty lines (shared).                                                                          |
| T-COPY-15 | Status lines kept (§3.9, §3.10, §3.15, shared VisitCheckin, booking, chat, inbox).                         |
| T-COPY-16 | Guardrail copy kept verbatim (§3.10, §3.15, §3.16, §3.17, §3.18, shared).                                  |
| T-COPY-17 | §2.2, §2.1 (entry and frame buttons).                                                                      |
| T-COPY-18 | §3.1 (Briefing/Continue, See all, items, quick actions, tile labels).                                      |
| T-COPY-19 | §3.9 (all visit actions and choice labels).                                                                |
| T-COPY-20 | §3.10.                                                                                                     |
| T-COPY-21 | §3.11.                                                                                                     |
| T-COPY-22 | §3.12, §3.13, §3.14.                                                                                       |
| T-COPY-23 | §3.15. Only "Visits" gains the count in its label (§3.7 rationale).                                        |
| T-COPY-24 | §3.7 ("Open" gains its count in the label), §3.7.1, §3.4 "My tasks".                                       |
| T-COPY-25 | §3.8, §3.8.1.                                                                                              |
| T-COPY-26 | §3.16.                                                                                                     |
| T-COPY-27 | §3.9, item 8 (shared).                                                                                     |
| T-COPY-28 | §3.17 (shared).                                                                                            |
| T-COPY-29 | §3.12, item 8 (shared).                                                                                    |
| T-COPY-30 | §3.18 (shared).                                                                                            |
| T-COPY-31 | All success toasts unchanged (no logic change).                                                            |
| T-COPY-32 | All error and info toasts unchanged.                                                                       |

**Copy added by this design.** These are all labels for groupings or counts, built from existing
strings or data. There is no new feature.

- Group headings: "Today", "Tomorrow", "This week", "Later" (Patients; the Patient app's group names)
  and "No visit booked" (existing T-PFILE-2 copy).
- The Needs you screen group headings reuse "Patient updates", "Notes to write", "Did it happen?" and
  "New patients".
- The counts "{n} visit(s)" and "{n} patient(s)", and "Open ({n})" / "Visits ({n})" in place of the
  count chip.
- Tile `aria-label`s (§3.1, block 4).
- Facts labels "When" and "Time" on the Visit screen, which carry the date and time from the old meta line.

---

## 6. Shared changes needed

**None.** Everything is built in `therapist-app.tsx`, `app-assessment.tsx` and `app-therapist.css`:

- `SquarePhoto`, `GroupHeading`, `WeekStrip` and the tile markup are small local copies of
  patient-portal patterns. They are not imported, because `patient-portal.tsx` doesn't export them,
  and exporting them would mean editing a file outside scope. They are worth extracting into
  `src/features/mobile/ui` once both staff apps are done (a later chore, not part of this work).
- Shared components are restyled only through R1–R6 (§4).
- Pre-existing items noted for later, and **not** part of this redesign: the PatientAiTab's
  `BotMessageSquare` (robot-like) tab icon in `enhance-therapist.tsx` conflicts with the design rule
  against robot icons. It is shared with `/therapist/ai`, so changing it is a separate fix.

---

## 7. Decisions for review

| #   | Decision                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Signed out, the tab bar is hidden (`hideTabs`), as in the Patient app. It was inert (`onTab` no-op), so no reachable feature is lost. During session loading (T-ENTRY-3) the tab bar still shows. If the reviewer wants strict parity, drop `hideTabs`; nothing else in §2.2 depends on it.                      |
| D2  | The silent failures (T-ENTRY-11) are kept as they are. Adding error states would be new behaviour.                                                                                                                                                                                                               |
| D3  | No confirmations are added ("They didn't attend", Sign out, Sign note, Sign assessment, Revoke, Delete copilot history, Withdraw). "They didn't attend" becomes a lower-emphasis text button so it is less likely to be tapped by mistake. Adding confirmations is a separate product decision (design rule §9). |
| D4  | Needs-you rows gain chevrons (they all open something), and people across the app become square photos. These are visual only.                                                                                                                                                                                   |
| D5  | On telehealth visits, "Start video call" is a full primary pill in the content, with the footer's check-in primary below. Both are kept prominent because joining the call and recording arrival are separate jobs that happen back to back.                                                                     |
| D6  | No floating corner action. The only create action, Book, belongs to Today's quick actions per the inventory. Adding a second entry point on Schedule would be a new path, so it was left out.                                                                                                                    |
