# Admin app (`/mobile/staff`) redesign spec

This spec rebuilds the Admin app in the visual language of the redesigned Patient app. It is the build sheet for the implementer and the reference for the parity review. The parity contract is [admin-app-inventory.md](admin-app-inventory.md). Every inventory ID is mapped in §5. Nothing is added or dropped, and each deliberate change is a numbered decision (**D-n**) tied to the IDs it touches.

Implementation limits:

- Only `src/features/live/admin-app.tsx` and `src/app/app-admin.css` change.
- Logic, hooks, endpoints, permissions and AI-switch guards stay exactly as they are.
- Only JSX structure, class names, `data-*` hooks, the layout and the two local style maps (`sectionTone`, `sectionIcon`, D-3) change.

---

## 1. Design intent and information hierarchy

**Intent.** The Admin app is the practice manager's pocket console. Open it between calls or in a corridor, and within a second it says whether anything needs you today. Then it lets you act: book a caller in, check who is where, message someone, or open the right portal page. It borrows the Patient app's calm, rounded, tinted look: a greeting with your name in the accent, one filled hero card, tinted tiles, soft lifted cards, filled segmented switches and a corner action. The content, though, belongs to someone who runs the operation. The hero is **today's briefing**, the tiles are **the ways to get work done**, and lists group by **time and team**, not by one patient's journey. AI parts keep their marks, their draft surfaces and their AI-off behaviour. Rules and records stay visibly separate from AI answers.

**Information hierarchy (most to least important):**

1. **Does anything need me?** The briefing hero on Home: the headline count, and six figures that each open the page where you act.
2. **Do the urgent thing fast.** Book someone new (Home, Schedule, Work). The booking agent, Ask Medisense and the work agent (Home tiles, then the Ask tab).
3. **What is happening.** The practice today (capacity, figures, the week's bookings) and the whole team's schedule by day and clinician.
4. **My own queue.** My tasks.
5. **Talk to people.** Chat, with its unread badge.
6. **Everything else.** Work (every portal section your role opens) and Me (who you are, what you can open, profile, sign out).

---

## 2. Shell

### 2.1 Frame (unchanged)

`PhoneFrame kind="admin"` with the same `frame` object (name, description, the six features), the device switch, the Appearance menu (Medisense and Green), the status bar, Back to Medisense, and the phone and tablet devices. Nothing in the frame changes. Theme tokens come from `[data-app-kind]` in `globals.css`.

### 2.2 Tab bar

The six tabs keep their order and ids. The order is right for this job: Home first, Schedule second as the most-used view, the AI and booking entry in the thumb-centre, then Chat, Work and Me. Rule: no tab is merged or moved.

| #   | id         | Label                                                                    | Icon (registry name)            | Badge                                             |
| --- | ---------- | ------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------- |
| 1   | `home`     | Home                                                                     | `home`                          | none                                              |
| 2   | `schedule` | Schedule                                                                 | `visits`                        | none                                              |
| 3   | `ask`      | **Ask AI**, or **Booking** when AI is off (signed-in and loading frames) | `ask`, or `book` when AI is off | none                                              |
| 4   | `messages` | Chat                                                                     | `messages`                      | `CountBadge` = total unread (`useUnreadMessages`) |
| 5   | `work`     | Work                                                                     | `work`                          | none                                              |
| 6   | `me`       | Me                                                                       | `me`                            | none                                              |

- **Phone.** `AppTabBar` along the bottom. Six tabs are one more than the Patient app has. In Medisense theme the shared `[data-app-kind]` rule makes the pill 4rem wide, and six of those overflow a 390px phone, so `app-admin.css` narrows the admin pill to 3.25rem (§4, rule 1). Active tab: filled glyph, `bg-accent-tint` pill and a bold accent label, from the shared CSS.
- **Tablet.** `AppTabBar rail` (w-24, left), from PhoneFrame. Nothing to add.

### 2.3 Signed-out / welcome screen (A-ENTRY-2, A-ENTRY-4, A-SIGNIN, A-QSI)

This adapts the `PatientWelcome` pattern into a local `AdminWelcome` component in `admin-app.tsx`. `PatientWelcome` itself carries patient copy (slides, MRN, referral), so it is not reused directly. The admin screen has no slides, no MRN path and no referral path: it has exactly two ways in, the form and quick sign-in.

**D-1. The tab bar is hidden on this screen** (`hideTabs` on PhoneFrame, as the Patient welcome does). Today it is visible but inert: tapping does nothing, so it carries no function. The frame still receives the raw `tabs` array and `active="home"`, so nothing downstream changes. The content padding becomes `pb-6`, from PhoneFrame.

Layout, top to bottom (phone):

```
┌──────────────────────────────────────┐
│                       ░░░▒▒ blob art │  decorative svg (patient welcome blob path),
│                                      │  fill var(--color-art-blob), top-right
│            [◆◆]  Medisense           │  BrandMark h-11 w-12 + "Medisense"
│                                      │  (text-app-hero, font-extrabold) = the eyebrow
│          Admin sign-in               │  h2, type-app-large, centred
│                                      │
│ ┌──────────────────────────────────┐ │  only when signed in with the wrong role:
│ │ You're signed in as a therapist. │ │  rounded-card bg-watch-bg text-watch text-body
│ │ Sign in with an admin account…   │ │  px-4 py-3 (A-ENTRY-4, verbatim)
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │  AppCard (ui, p-5) holding
│ │ ✉ Email                          │ │  <SignInForm staffOnly onSignedIn={reload}/>
│ │ 🔒 Password                  👁  │ │  (unchanged, plain variant)
│ │ ( Sign in )                      │ │
│ └──────────────────────────────────┘ │
│        Quick sign-in  (link)         │  <div data-quick-link> wrapping QuickSignIn:
│                                      │  the shared [data-quick-link] rule makes it a
└──────────────────────────────────────┘  quiet underlined link, as on the Patient welcome
```

- Root: `relative -mt-2 min-h-full overflow-hidden px-4 pb-8`. The blob svg uses the same path and classes as `PatientWelcome` (`pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob)`).
- Brand block: `relative flex items-center justify-center gap-3 pt-6`. Then the title `mt-6 text-center type-app-large text-ink-900`, "Admin sign-in". The eyebrow "Medisense" (A-ENTRY-2) is the brand word beside the mark. There is no "THERAPY CARE" tagline (that would be new copy).
- Form card: `mt-6`, ui `AppCard` with `className="p-5"`. Its 52px primary button comes from the shared `[data-btn="md"]` rule. `SignInForm` keeps every behaviour: Caps Lock hint, show/hide, validation, ChoosePassword for temporary passwords, and no "Forgot" or MRN link (A-SIGNIN-1..9).
- Quick sign-in: `relative mt-3 flex justify-center` with `data-quick-link`. One account shows "Sign in as {name}". More show "Quick sign-in", which opens its own sheet (A-QSI-3, unchanged). Errors render under the link (A-QSI-4). With no accounts nothing renders (A-QSI-1), and the screen ends at the card.
- After the form signs in: `reload()`. After quick sign-in: `setTab("home")`.
- **Tablet:** the same column centred, `@3xl:mx-auto @3xl:max-w-md @3xl:pt-16`. The tab rail is hidden by `hideTabs`.

### 2.4 Loading skeletons

All skeletons use the shared `SkeletonHero`, `SkeletonTiles` and `SkeletonList` from `@/features/mobile/ui`, or bones of the same class (`animate-pulse bg-sunken motion-reduce:animate-none`), sized to the real content so nothing jumps.

| Where                                                                           | Skeleton (new)                                                                                                                                                                                       | Was                 |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Session loading (A-ENTRY-1). Tabs show with AI-aware labels and stay clickable. | `AppPage className="gap-3! pt-24"` (`pt-24` leaves room for where the greeting header sits), then `SkeletonHero`, `SkeletonTiles` and `SkeletonList rows={3}`                                        | one `Skeleton h-40` |
| Home hero, agent loading (A-HOME-8)                                             | Inside the hero: headline "Reading today's records…", then a grid of six bones `h-16 rounded-control bg-on-accent/12 animate-pulse` (2 columns, 3 at `@3xl`). Same height as the pulsing h-36 block. | `h-36` block        |
| Home, practice today (A-HOME-12)                                                | One bone `h-56 rounded-card`                                                                                                                                                                         | `Skeleton h-56`     |
| Home, my tasks (A-HOME-18)                                                      | `SkeletonList rows={2}`                                                                                                                                                                              | `Skeleton h-28`     |
| Schedule (A-SCHED-6)                                                            | `SkeletonTiles`, then `SkeletonList rows={2}` (the stats row and two visit cards)                                                                                                                    | h-16, h-24, h-24    |
| Day strip count while loading (A-SCHED-3)                                       | `·` in the count slot (unchanged)                                                                                                                                                                    | same                |
| Chat list (A-MSG-6)                                                             | ConversationList's own 3 × h-14 skeletons (shared, unchanged)                                                                                                                                        | same                |
| New message (A-NEWMSG-4)                                                        | PeoplePicker's own 4 × h-14 (shared, unchanged)                                                                                                                                                      | same                |
| Booking agent (A-BOOKAG-1)                                                      | Its own `h-48` block (shared, unchanged)                                                                                                                                                             | same                |
| Book a visit (A-QB-5/8)                                                         | Its own h-32 and h-40 blocks (shared, unchanged)                                                                                                                                                     | same                |
| Web view (A-WEB-2)                                                              | Its own three placeholders (shared, unchanged)                                                                                                                                                       | same                |

---

## 3. Screen by screen

Shared vocabulary used below. Everything is imported from `@/features/mobile/ui` unless marked _legacy_.

- **Layout and headers:** `AppLandingHeader`, `AppLargeTitle`, `AppPage`, `AppSection`.
- **Lists and tiles:** `AppList`, `AppRow`, `CountPill`, `AppStatTiles`, `AppFacts`, `AppEmpty`, `IconBadge`, `kindTone`.
- **Hero and controls:** `AppHeroCard`, `AppSegmented`, `AppSheet` (always pass `size="large"`, A-SHEET-1), `AppCard`, `Glyph`.
- **Other:** `ProfileButton`, `AppWebView`, `BrandMark`, plus the skeletons.

The legacy `AppHeader`, `AppListCard` and `AppSection` wrappers from `phone-frame` are no longer used, because `AppPage` owns all spacing.

Two new local components in `admin-app.tsx`:

- `SquarePhoto({ name, kind, size })` is the Patient app's square photo: `block flex-none overflow-hidden rounded-card` around `Avatar` with `rounded-none ring-0`. Sizes are 48, 56 and 80. Use it for **one person in a list or detail**. Round avatars stay for chips and groups of people.
- `CornerAction({ label, icon, onClick })` is the floating corner pill:
  - Wrapper: `pointer-events-none absolute right-5 bottom-27 z-20` with `data-admin-fab`.
  - Button: `pointer-events-auto flex h-12.5 items-center gap-2 rounded-full bg-accent-fill px-5.5 text-small font-bold text-on-accent shadow-overlay active:scale-[0.98]`, with `aria-label={label}`, a 20px bold glyph and the visible text `{label}`.
  - It renders inside the tab fragment, so it unmounts with the tab. It sits under sheets (z-30) and web views (z-40).

### 3.1 Home tab

```
┌──────────────────────────────────────┐
│ [◆◆] Medisense            🔔   (◉)•  │ AppLandingHeader: brand, bell → Chat,
│ Tuesday 1 December             ░▒▓   │ ProfileButton (staff) → Me; aqua waves
│ Good morning,                        │ type-app-hero
│ Jo                                   │ name in text-accent
│ Admin · Intake, scheduling, finance  │ subline, text-body text-ink-500
│ ┌──────────────────────────────────┐ │
│ │ ☼ Today's briefing      (• Live) │ │ AppHeroCard (accent-fill)
│ │ 3 things need you today          │ │ type-app-title
│ │ Counted from live records. Tap…  │ │ text-caption opacity-85
│ │ ┌──────────────┐┌──────────────┐ │ │ 6 figure cells, 2 cols
│ │ │ 2          ● ││ 4          ● │ │ │ value text-app-figure, dot top-right
│ │ │ Safety esc…  ││ Patients wa… │ │ │ label text-caption semibold
│ │ └──────────────┘└──────────────┘ │ │
│ │ … (3 rows)                       │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │ Quick actions (aria-label kept)
│ │ [+] Book someone new           › │ │ AppList > AppRow tone accent
│ │     A name and phone are enough  │ │
│ └──────────────────────────────────┘ │
│ ┌─────────┐┌─────────┐┌─────────┐    │ shortcut tiles, 3 across
│ │  [▦]    ││  [◇]    ││  [◇]    │    │ IconBadge 44
│ │ Booking ││  Ask    ││  Work   │    │
│ │ agent   ││Medisense││ agent   │    │
│ │Assign…  ││Plain En…││Proposals│    │
│ └─────────┘└─────────┘└─────────┘    │
│ The practice today                   │ AppSection title
│ ┌──────────────────────────────────┐ │ AppCard p-4
│ │ (84%)   Visits today   Active    │ │ Ring + 2×2 figures
│ │ capacity   12            186     │ │
│ │         To assign      Waiting   │ │
│ │            3              5      │ │
│ │ ──────────────────────────────── │ │
│ │ Visits booked this week          │ │ 5 bars
│ │  9   14   12   8   6             │ │
│ │  ▇   █▌   █    ▆   ▅             │ │ today = accent, others = app-2/55
│ │ Mon  Tue  Wed Thu Fri            │ │
│ │ ┌──────────────────────────────┐ │ │
│ │ │ ⚕ 20 clinicians · 241 of… [2 At Risk] │ footer strip, bg-sunken
│ │ └──────────────────────────────┘ │ │
│ └──────────────────────────────────┘ │
│ My tasks · 5             (All tasks›)│ AppSection + CountPill (onClick)
│ ┌──────────────────────────────────┐ │ AppList, first 4 open tasks
│ │ [✓] Call back Ruth's daughter    │ │ leading IconBadge "task", tone by state
│ │     Ruth Hallam · due Tue 1 Dec  │ │
│ │                        [Overdue] │ │ Tag over, or chevron
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

**Blocks, top to bottom.** The body is `AppPage className="gap-6! pt-0"` after the header.

1. **Header** (A-HOME-1..4): `AppLandingHeader`.
   - `eyebrow` is the Brisbane long date, or "Today" (unchanged expression). `title` is `greet`, `name` is `first`.
   - `onBell={() => ctx.onTab("messages")}` with **no `bellCount`**, so the aria stays "Notifications" (A-HOME-2).
   - `aside={<ProfileButton name kind="staff" onClick={() => ctx.onTab("me")}/>}`.
   - Children: `<p className="mt-2 text-body text-ink-500">` with roles joined by " · ", or "Administration".
2. **Briefing hero** (A-HOME-5..9): ui `AppHeroCard`.
   - `label="Today's briefing"`, `icon="briefing"` (the SunHorizon glyph replaces lucide Sunrise). Leave `watermark` unset: the shared CSS hides hero watermarks.
   - `chip`: `<span className="size-1.5 animate-pulse rounded-full bg-on-accent motion-reduce:animate-none"/> Live`.
   - Body: `<p className="type-app-title">{headline}</p>`, then the caption `mt-1 text-caption opacity-85`, verbatim.
   - Figures grid: `mt-4 grid grid-cols-2 gap-2 @3xl:grid-cols-3`. Each cell is a `<button>`, `relative flex min-h-16 flex-col items-start justify-between gap-1 rounded-control bg-on-accent/12 p-3 text-left transition-colors duration-140 hover:bg-on-accent/20 active:scale-[0.98]`. Inside:
     - the value: `text-app-figure leading-none font-extrabold tabular-nums`;
     - the label: `text-caption leading-tight font-semibold`, clamped to 2 lines;
     - the tone dot `absolute top-3 right-3 size-2.5 rounded-full ring-2 ring-surface {briefDot[tone]}`.
   - Tap: `ctx.web(b.label, b.href)`, unchanged.
   - Loading: the six bones from §2.4.
3. **Quick actions** (A-HOME-10, A-HOME-11): `<section aria-label="Quick actions" className="flex flex-col gap-3">`.
   - `AppList` with one `AppRow`: `icon={UserRoundPlus}` (or registry `newPatient`), `tone="accent"`, title "Book someone new", subtitle "A name and phone are enough", `onClick={() => quickBook(ctx)}`.
   - The tiles `<ul data-admin-tiles className="grid grid-cols-3 gap-3">`, one `<li>` per shortcut. Each button: `flex h-full w-full flex-col items-center gap-2 px-2 py-4 text-center rounded-card border border-border/60 bg-surface shadow-lift active:scale-[0.98]`, holding:
     - `IconBadge icon tone size={44}` with the same icons and tones as today (CalendarPlus/`kindTone.visit`, AiIcon/`kindTone.ai` twice);
     - the label `text-small leading-tight font-bold text-ink-900`;
     - the detail `-mt-1 text-caption leading-tight text-ink-500`.
   - **AI off:** only "Booking agent" remains (the filter is unchanged). When `shortcuts.length === 1`, the list is `grid-cols-1`. The single tile lays out as a row: `flex-row items-center gap-3 px-4 py-3 text-left`, with the label and detail stacked and a chevron `Glyph icon="next"` at the end. No AI tile or AI mark shows.
4. **The practice today** (A-HOME-12..16): `AppSection title="The practice today"`.
   - Loading: a bone. Loaded: ui `AppCard`.
   - Top row `flex items-center gap-4`:
     - `Ring percent size={96} stroke={9} label="Team capacity {n}%"`. The centre shows `{capacity}%` as `text-app-title font-extrabold text-ink-900`, then `capacity` as `text-caption text-ink-500`. The `text-[10px]` arbitrary size is replaced by the caption token.
     - The 2×2 figures `grid flex-1 grid-cols-2 gap-x-3 gap-y-3`. Each label is `flex items-center gap-1 text-caption text-ink-500` with its lucide icon at `size-3.5`. Each value is `text-app-title font-extrabold leading-tight text-ink-900 tabular-nums`. Labels stay verbatim: Visits today, Active, To assign, Waiting.
   - Week chart (`mt-4 border-t border-border pt-4`):
     - Title `text-small font-bold text-ink-900`, "Visits booked this week". The `aria-label` stays on the grid.
     - Five columns, unchanged logic. The bar track is `h-18 rounded-control bg-sunken`. Today's bar is `bg-accent-fill` with a bold accent label and count. Other bars are `bg-app-2/55`: aqua in Medisense, sage in Green.
   - Footer strip: `mt-4 flex items-center justify-between gap-2 rounded-control bg-sunken px-3 py-2.5 text-caption text-ink-700`. It holds the Stethoscope icon and "{n} clinicians · {a} of {c} places", then `Tag tone="over"` "{n} At Risk" when atRisk > 0.
5. **My tasks** (A-HOME-17..19): `AppSection`.
   - `title={open.length ? "My tasks · {n}" : "My tasks"}` (verbatim).
   - `action={<CountPill onClick={() => ctx.web("Work and approvals", "/care/operations")}>All tasks</CountPill>}`: the pill with a chevron, same target.
   - Loading: `SkeletonList rows={2}`.
   - Empty: `AppEmpty icon={ListChecks} title="No tasks waiting" compact` with "New tasks from rules and colleagues appear here."
   - List: an `AppList` of the first 4 open tasks. Each is an `AppRow`:
     - **D-7.** The leading 10px dot becomes `IconBadge icon="task" size={40}`, coloured by the same rule as the dot: overdue = `red`, Urgent/High = `amber`, otherwise `teal` (= `kindTone.task`, replacing `series-1`).
     - `title={t.title}`, `subtitle="{participant ?? category} · due {Tue 1 Dec}"`.
     - `trailing` is `<Tag tone="over">Overdue</Tag>` when late. Otherwise leave it unset, and AppRow draws the chevron.
     - `onClick={() => ctx.web(t.ref, "/care/operations/tasks/{id}")}`.

**States.** Hero and tasks are covered above. Error: these three resources have no error UI today. None is added (parity); the loading bones stay.

**Tablet (D-5).** The body becomes `AppPage className="gap-6! pt-0 @3xl:grid @3xl:grid-cols-[1.1fr_1fr] @3xl:items-start @3xl:gap-6"`, in two columns:

- **Left column** (`flex flex-col gap-6`): the hero (figures 3 across) and Quick actions (tiles stay 3 across, not 6).
- **Right column:** The practice today and My tasks.

The header spans both columns above the grid.

```
┌rail┬──────────────────────────────────────────────────────────────┐
│Home│ [◆◆] Medisense                                    🔔  (◉)    │
│Sch │ Tuesday 1 December                                           │
│Ask │ Good morning, Jo                                             │
│Chat├──────────────────────────────┬───────────────────────────────┤
│Work│ ☼ Today's briefing   • Live  │ The practice today            │
│Me  │ 3 things need you today      │ (84%) 12  186  3  5           │
│    │ [2 ●][4 ●][1 ●]              │ ▇ █ █ ▆ ▅                      │
│    │ [3 ●][6 ●][9 ●]              │ 20 clinicians · …  [2 At Risk]│
│    │ [+] Book someone new       › │ My tasks · 5      (All tasks›)│
│    │ [Booking][Ask][Work]         │ [✓] Call back…        Overdue │
└────┴──────────────────────────────┴───────────────────────────────┘
```

### 3.2 Schedule tab

```
┌──────────────────────────────────────┐
│ The whole team                       │ AppLargeTitle eyebrow (text-small ink-500)
│ Schedule                             │ type-app-large
│ ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐ │ day strip, 7 tiles, scrolls sideways
│ │ 1  ││ 2  ││ 3  ││ 4  ││ 5  ││ 6  │ │ number text-app-title extrabold
│ │Tue ││Wed ││Thu ││Fri ││Sat ││Sun │ │ weekday text-caption
│ │(12)││ 9  ││ 14 ││ 8  ││ 0  ││ 0  │ │ count pill (tinted if >0)
│ └────┘└────┘└────┘└────┘└────┘└────┘ │ selected: accent-fill, aria-pressed
│ (Everyone)(◉ Emma Clarke)(◉ Sarah…)  │ clinician chips, scroll sideways
│ ┌─────────┐┌─────────┐┌─────────┐    │ AppStatTiles
│ │ [▦]     ││ [▶]     ││ [⛨]     │    │ blue / violet / amber|green
│ │ 12      ││ 3       ││ 1       │    │
│ │ Visits  ││ By video││ Flagged │    │
│ └─────────┘└─────────┘└─────────┘    │
│  9:00 ●─┬────────────────────────┐   │ timeline: time column, rule, status dot
│   am    │[▣] Ruth Hallam          │   │ card button: SquarePhoto 48 (patient)
│         │ Emma Clarke · OT review │   │ subline
│         │ [● Confirmed] ⌂ Home visit│ │ primary Tag + secondary meta (D-6)
│         │ ⚠ Precaution: falls risk│   │ first flag, text-over
│         └─────────────────────────┘   │
│ 10:30 ●─┬────────────────────────┐    │
│   am    │ …                       │   │
│                 ( + Book someone new )│ CornerAction (D-2), above the tab bar
└──────────────────────────────────────┘
```

1. **Header** (A-SCHED-1, A-SCHED-3): `AppLargeTitle eyebrow="The whole team" title="Schedule"`, with no `aside` (D-2). Its children are the **day strip**:
   - The group is `role="group" aria-label="Choose a day"` with `no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1`.
   - Each tile is a `button aria-pressed`. Shape from the Patient `DayStrip`: `flex h-19 w-13.5 flex-none cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control shadow-lift transition-colors duration-140 active:scale-[0.98]`.
   - Selected: `bg-accent-fill text-on-accent`. Otherwise: `bg-surface text-ink-900`.
   - Content, in order:
     - the day number: `text-app-title leading-none font-extrabold`;
     - the short weekday: `text-caption font-semibold`, `opacity-85` when selected, else `text-ink-500`;
     - the count pill: `mt-0.5 min-w-5 rounded-full px-1.5 text-caption leading-4 font-bold`. Selected: `bg-on-accent/20`. With visits: `bg-accent-tint text-accent`. Zero: `text-ink-400`. While loading it shows `·`.
   - Tablet: `@3xl:grid @3xl:grid-cols-7 @3xl:overflow-visible`, with tiles `@3xl:w-auto`.
2. **Clinician filter** (A-SCHED-5): `role="group" aria-label="Clinician"`, `no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4`.
   - Each chip is a `button aria-pressed`: `flex h-11 flex-none items-center gap-2 rounded-full border pr-4 text-small font-semibold transition-colors duration-140`. "Everyone" gets `pl-4`; a person gets `pl-1.5` and a round `Avatar kind="staff" size={30}`.
   - Selected: `border-transparent bg-accent-fill text-on-accent`. Otherwise: `border-border-strong bg-surface text-ink-700`.
   - The touch target grows from 28px to 44px.
3. **Body** `AppPage className="gap-4! pt-0"`:
   - Loading: §2.4.
   - **Empty day** (A-SCHED-7): `AppEmpty icon={CalendarClock} title="No visits this day"` with "Pick another day, or book a caller in." The action is the ui `AppButton size="sm"` "Book someone new" → `quickBook(ctx)`.
   - **Stats** (A-SCHED-8): `AppStatTiles` with three non-clickable tiles: "Visits" (CalendarDays, `blue`), "By video" (Video, `violet`), "Flagged" (ShieldCheck, `amber` if > 0 else `green`). Values are unchanged.
   - **Timeline** (A-SCHED-9): an `ol` with `relative flex flex-col gap-3`. The rule is `before:absolute before:top-4 before:bottom-4 before:left-16 before:w-0.5 before:rounded-full before:bg-border` (a token width, not an arbitrary px).
     - Each `li` is `relative flex items-stretch gap-3`.
     - Time column `w-12 flex-none flex-col items-end pt-3.5`: `h:mm` in `text-small font-bold text-ink-900`, then am/pm in `text-caption text-ink-500 uppercase`.
     - Status dot: `relative z-10 mt-5 size-3 flex-none rounded-full ring-4 ring-page {statusDot}`, with the same mapping as today.
     - Card button (`onClick` opens `VisitSheet`): `flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-card border border-border/60 bg-surface p-3 text-left shadow-lift active:scale-[0.98]`. It holds:
       - `SquarePhoto name={patient} kind="patient" size={48}`;
       - the patient name `type-app-row text-ink-900 truncate`;
       - the subline "{therapist} · {support}" in `text-body text-ink-500 truncate`;
       - a meta row `mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5`.
     - **D-6.** The meta row holds the primary status `Tag tone={statusTone}` first. Then the modality as **secondary meta**, not a tinted pill: `inline-flex items-center gap-1 text-caption font-semibold text-ink-500` with the Video or House icon at `size-3.5` and "Video visit" or "Home visit". This follows CLAUDE.design §5: one tinted primary status per row, meta in ink-500.
     - First flag (when any): `mt-1.5 flex items-center gap-1 text-caption font-semibold text-over truncate` with `Glyph icon="alert" size={14}` and the label.
4. **Corner action (D-2):** `CornerAction label="Book someone new" icon={UserRoundPlus}` → `quickBook(ctx)`. It replaces the round header button, with the same aria-label and action. Add `<div className="h-16"/>` at the end of the page so the last card can scroll clear of it.

**Tablet.** The header and strip span the full width. Below, `@3xl:grid @3xl:grid-cols-[16rem_1fr] @3xl:items-start @3xl:gap-6`:

- **Left column:** sticky `@3xl:sticky @3xl:top-4`. It holds the stat tiles (`@3xl:grid-cols-1`; as a direct className on the `AppStatTiles` list this needs a wrapper `[&_ul]:@3xl:grid-cols-1`) and the clinician chips (`@3xl:flex-wrap @3xl:overflow-visible`).
- **Right column:** the timeline.

The corner action sits at `bottom-6 right-6` (CSS rule 2).

#### 3.2a Visit sheet (A-VISIT-1..6)

**D-10. It stays an `AppSheet`, not an `AppScreen`**, so the X button, scrim and Escape paths (A-VISIT-1) survive. On a phone the large sheet already reads as a detail screen. Its body uses the Patient `VisitScreen` order.

```
┌──────────────────────────────────────┐
│               ───                    │ handle
│ Ruth Hallam                      (✕) │ AppSheet title, size="large"
│ ┌────┐ Ruth Hallam                   │ person block: SquarePhoto 80 (patient)
│ │ ▣  │ 9:00 am · Home visit          │ type-app-title / text-body ink-500
│ └────┘ [● Confirmed]                 │ status Tag
│ [29][30][ 1 ][ 2 ][ 3 ][ 4 ]         │ day strip (decorative, aria-hidden)
│ ┌──────────────────────────────────┐ │ AppFacts
│ │ When      Tue 1 Dec, 9:00 am to… │ │
│ │ Clinician    Emma Clarke · OT    │ │
│ │ Service          OT review       │ │
│ │ Where          12 Ann St, Kedron │ │
│ │ Confirmation  Confirmed by part… │ │
│ │ Reference         MSR-0412 (mono)│ │
│ └──────────────────────────────────┘ │
│ ┃⚠ Precaution: falls risk          │ │ flags, bg-over-bg border-over
│ ┌──────────────────────────────────┐ │
│ │ [▤] Open patient record        › │ │ AppList > AppRow
│ └──────────────────────────────────┘ │
├──────────────────────────────────────┤
│ (      Open in scheduling        )   │ footer: primary, full width
└──────────────────────────────────────┘
```

- `AppSheet size="large" title={e.patient} onClose={ctx.close}`. The footer is `AppButton variant="primary" full` "Open in scheduling" → `ctx.web("Scheduling", "/care/schedule")` (A-VISIT-6).
- The body is a `flex flex-col gap-4` column:
  1. **Person block** (A-VISIT-2): `flex items-center gap-4` with `SquarePhoto size={80} kind="patient"`, the name in `type-app-title`, the line "{time} · Video visit|Home visit" in `text-body text-ink-500`, and `mt-2` with the status `Tag`.
  2. **Day strip (D-9, decorative):** the Patient `DayStrip` look, as local non-interactive markup, `aria-hidden="true"`. It shows six tiles from 2 days before to 3 days after the visit. The visit's day is accent-filled. Days with another visit by **the same patient** in the loaded week get an `bg-app-2` dot. Other days are `opacity-45`. `marks` is passed from `ScheduleTab` (`events.filter(x => x.clientId === e.clientId).map(x => x.start)`). This is a picture of data already on screen: it has no copy and no action.
  3. **Facts** (A-VISIT-3): `AppFacts rows` with labels verbatim and in order: When, Clinician, Service, Where, Confirmation, Reference. Reference is `<span className="font-mono">`. Every value is always present in `ScheduleEventDto`, so AppFacts' "Not recorded" fallback never shows.
  4. **Flags** (A-VISIT-4): each label in `flex items-start gap-2 rounded-card border border-over bg-over-bg px-4 py-3 text-body text-over`, with `Glyph icon="alert"`. This is the §11 precaution callout. No "Precaution" word is added, because the label text is the server's.
  5. **Open patient record** (A-VISIT-5): `AppList` > `AppRow icon="patients" tone="blue" title="Open patient record"` → `ctx.web(e.patient, "/care/{clientId}")`, which replaces the sheet.
- **Tablet:** a centred dialog (`max-w-xl`, from AppSheet). No other change.

### 3.3 Ask tab (`ask`)

Shared header for all modes: `AppLargeTitle`, with `eyebrow` "Medisense AI" and `title` "Ask AI" when AI is on, or "Medisense" and "Booking" when it is off (A-ASK-1).

**Mode switch** (A-ASK-2, A-ASK-3). This stays local markup, because each tab has an icon and an aria-label that differs from its visible label, which `AppSegmented` can't express.

- The wrapper keeps `data-ai-only role="tablist" aria-label="Assistant"`, gains **`data-app-seg`** and gets `mt-4 grid h-12 grid-cols-3 rounded-full bg-sunken p-1`.
- The shared `[data-app-seg]` CSS then gives the filled look: accent text, and the selected tab filled with `accent-fill`.
- Each button keeps `role="tab" aria-label={name} aria-selected`, with `flex items-center justify-center gap-1.5 rounded-full px-1 text-small font-semibold whitespace-nowrap`, a 16px icon and the label (Ask, Operations, Booking).
- With AI off it is hidden by `data-ai-only`, and the mode is forced to `booking`.

The body is a `div data-admin-ask className="flex flex-col gap-4 px-4 pb-6"` (not AppPage, so the chat column keeps its own rhythm), containing one of the following.

```
Ask mode, before the first turn              Ask mode, in conversation
┌──────────────────────────────────────┐    ┌──────────────────────────────────────┐
│ Medisense AI                         │    │ Medisense AI / Ask AI                │
│ Ask AI                               │    │ ((Ask))( Operations )( Booking )     │
│ ((◌ Ask))( ◇ Operations )( ▦ Booking)│    │            ┌───────────────────────┐ │
│ ┌──────────────────────────────────┐ │    │            │ Which referrals need… │ │ my bubble
│ │ [?] Ask in your own words        │ │    │            └───────────────────────┘ │
│ │     Answers come from your Medi… │ │    │ ┃ MEDISENSE AI                       │ answer card
│ └──────────────────────────────────┘ │    │ ┃ 3 referrals need attention         │
│ Try asking                           │    │ ┃ ① Ruth Hallam — waiting 6 days  →  │
│ ┌──────────────────────────────────┐ │    │ ┃ ② …                                │
│ │ [?] Which referrals need atten… →│ │    │ ┃ AI answer. Check before acting; …  │
│ │ [?] Who is at risk of being ove… →│ │    │                                      │
│ │ [?] Which visits are not confir… →│ │    ├──────────────────────────────────────┤
│ └──────────────────────────────────┘ │    │ ( Ask about patients, the team… (➤) )│ composer
├──────────────────────────────────────┤    │ AI can make mistakes. Check before…  │
│ ( Ask about patients, the team… (➤) )│    └──────────────────────────────────────┘
│ AI can make mistakes. Check before…  │
└──────────────────────────────────────┘
```

- **AskIntro** (A-COMP-3, A-ASKC-1, A-OPS-1):
  - An intro card (ui `AppCard`) holding `flex items-start gap-3`: an `IconBadge size={44}` with the same icon and tone (Ask: MessageCircleQuestion `violet`; Ops: AiIcon `orange`), the title `type-app-row text-ink-900` and the text `mt-1 text-body text-ink-700`.
  - Then `AppSection title="Try asking"` with an `AppList` of `AppRow`s: `icon="question" tone="accent" title={q} titleLines={2}`, with `trailing={<ArrowRight className="size-4 text-ink-400"/>}` to keep the arrow, and `onClick={() => onPick(q)}`.
- **My message bubble** (A-COMP-6): `ml-10 self-end rounded-card rounded-br-sm bg-accent-fill px-4 py-2.5 text-body font-semibold text-on-accent`.
- **Thinking** (A-COMP-4, A-ASKC-4, A-OPS-4): unchanged structure. `role="status"`, dashed `border-draft-rule bg-draft` draft surface, `rounded-card p-4`, two bones and the caption (`text-caption text-ink-500`). This is the calm shimmer; reduced motion stops the pulse.
- **Ask answer card** (A-ASKC-5, A-ASKC-6): `article data-admin-answer`, `rounded-card border-l-4 border-l-accent-fill bg-surface p-4 shadow-lift`.
  - Eyebrow `text-caption font-bold text-accent` "Medisense AI". `label-caps` is fine too: the app CSS undoes uppercase.
  - Then the title `mt-1 type-app-row`, and the intro `mt-1 text-body text-ink-700`.
  - Numbered items, up to 6. Each is a `button` row: `flex w-full items-start gap-3 rounded-control px-1.5 py-2 text-left enabled:hover:bg-sunken`, with a number disc `size-6 rounded-full bg-accent-tint text-caption font-bold text-accent`, the label `text-body font-semibold` and the detail `text-small text-ink-500`.
  - Items with `href` show `ArrowRight text-accent` and open `ctx.web`. Items without are disabled.
  - Footer `mt-3 border-t border-border pt-3 text-caption text-ink-500`, verbatim.
- **Ops reply** (A-OPS-5, A-AGANS-*): `AgentAnswer` (shared, unchanged). Its dashed draft surface, AiChip provenance, outcome Tag, facts, record links, Approved sources and ProposalCards (Confirm, Cancel, Retry, Blocked until) all keep their markup. Tokens restyle it: radius 14 and the app's Tag style.
- **Ops failure** (A-OPS-4): `rounded-card bg-over-bg px-4 py-3 text-body text-over`, verbatim. The "The assistant couldn't finish" toast is unchanged (A-OPS-3).
- **Composer** (A-COMP-1, A-COMP-2, A-ASKC-7, A-OPS-6): local. The wrapper `data-admin-composer` is `absolute inset-x-0 bottom-18 z-20 bg-page px-4 pt-3 pb-2 md:bottom-21` with a soft top shadow, not a hairline. The shadow is `shadow-[0_-1px_12px_var(--color-scrim)]`, which is an arbitrary value, so instead put it in CSS rule 3.
  - The form: `flex items-center gap-2 rounded-full bg-surface p-1.5 pl-5 shadow-lift focus-within:outline-2 focus-within:outline-accent`.
  - The input `h-10 text-app-body`, with aria "Message" and the placeholder per mode.
  - The send button `size-10 rounded-full bg-accent-fill text-on-accent disabled:opacity-40`, aria "Send", with `Glyph icon="send" size={18}`.
  - The disclaimer `mt-1.5 text-center text-caption text-ink-500`, verbatim.
  - The unused suggestion chip row stays in code (it is always passed `[]`).
- **End spacer** (A-COMP-5): `h-40`, unchanged.
- **Booking mode** (A-ASK-4, A-BOOKAG-*): `<div data-admin-booking><BookingAgent compact dock/></div>`. The shared component is unchanged. `app-admin.css` softens its bubbles and docks its composer on tablet (§4).

**AI off.** The tab is "Booking" with the `book` icon. The header reads Medisense / Booking. The switch is hidden. The body is only the booking agent. "AI understood" is hidden by `data-ai-only`. Rules keep working.

**Tablet.** The conversation column is centred with `@3xl:mx-auto @3xl:max-w-2xl` on the header switch and the body. **D-4:** both docked composers sit at `bottom: 0` with their form centred at `max-width: 42rem`, because there is no bottom tab bar under them on tablet (CSS rule 4).

### 3.4 Book a visit sheet (A-QB-1..15)

`quickBook(ctx)` opens `AppSheet size="large" title="Book a visit"` around `<div data-admin-book><BookVisitPanel initial="new"/></div>`.

The form is shared (website quick-add, assistant, boards), so its markup and behaviour can't change. In particular, splitting its progressive three steps into pages would change A-QB-6/A-QB-10, which reveal step 2 and step 3 in place. Its numbered step labels are already this app's stepper. `app-admin.css` restyles it into the app vocabulary (rule 5):

- **"Who the visit is for" switch** (`role="tablist"`): the filled segmented look, the same as `[data-app-seg]`. A sunken full-round track, h-12 with 5px padding, accent text, and the selected tab filled `accent-fill` with on-accent text and no ring.
- **Step labels:** the number disc becomes `accent-fill` with on-accent text at 24px, and the label `text-small font-bold text-ink-900`, so "1 Who is it for / 2 Clinician and time / 3 Reason (optional)" read as a stepper.
- **Inputs:** min-height 3rem, `--radius-field`, a `border-border-strong` border, and a surface background.
- **Radio rows and slot chips** (`[role="radio"]`): min-height 2.75rem and `--radius-control`. Checked clinician rows keep the accent-tint fill. Checked slots keep the accent-fill.
- **Primary "Book visit":** 52px from the shared rule. The not-ready reason underneath is unchanged.
- **Done state:** unchanged markup on the card surface.

The sheet stays open after booking, and only the X, scrim or Escape close it (A-QB-15).

```
┌──────────────────────────────────────┐
│ Book a visit                     (✕) │
│ ( Existing patient )((New to Medis…))│ filled segmented
│ ① Who is it for                      │ accent disc
│ ( 👤 Full name                     ) │ 48px fields
│ ( ☎ 04xx xxx xxx                   ) │
│ Not in Medisense yet? A name and…    │
│ ② Clinician and time                 │
│ (All)(OT)(Physio)(Speech)…           │ discipline pills (shared)
│ ( Find a clinician                 ) │
│ ┌ ◉ Emma Clarke   OT · Brisbane N  Next Thu ┐
│ │ ( Home visit )( Video visit )      │ │ slot picker
│ │ [Thu 3 Dec 9:00][Thu 3 Dec 11:00]  │ │
│ └────────────────────────────────────┘ │
│ ③ Reason (optional)                  │
│ ( e.g. Called about a fall at home… )│
│ (            Book visit            ) │ 52px primary
│ Add a name, phone, clinician and…    │
└──────────────────────────────────────┘
```

### 3.5 Chat tab (`messages`)

```
┌──────────────────────────────────────┐
│ Messages                             │ AppLargeTitle eyebrow
│ Your team and patients               │ title (type-app-large)
│ 14 conversations · 3 unread          │ subline, unread in over
│ ((All))( Staff )(Clinicians)(Patients)│ AppSegmented label "Who" (D-8)
│ ┌──────────────────────────────────┐ │ AppCard p-0, data-admin-chats
│ │ [▣] Emma Clarke          10:24   │ │ square photo 48 (CSS)
│ │     Thanks, I'll call her… (2)   │ │ unread pill accent-fill
│ │ [▣] Sam Rivera           Mon     │ │
│ │     Booked for Thursday          │ │
│ └──────────────────────────────────┘ │
│                    ( ✎ New message ) │ CornerAction (D-2)
└──────────────────────────────────────┘
```

- **Header** (A-MSG-1, A-MSG-3): `AppLargeTitle eyebrow="Messages" title="Your team and patients"` with no aside (D-2). Children: `<p className="mt-2 text-body text-ink-500">` with "{n} conversation(s)" or "Loading…", then `<span className="font-semibold text-over"> · {n} unread</span>`.
- **Body** `AppPage className="gap-4! pt-0"`:
  - **D-8.** The filter becomes `AppSegmented label="Who"` with items All, Staff (id "Office staff"), Clinicians, Patients. It has the same state and filtering, and uses the filled segmented look. There are no counts, because the labels stay verbatim. The semantics move from `group`/`aria-pressed` to `tablist`/`aria-selected`, with arrow keys.
  - The list: ui `AppCard className="overflow-hidden p-0!"` wrapping `<div data-admin-chats>` with `ConversationList`, unchanged. Its props are the same, including the two `emptyText` strings. Its internal error, loading and empty states are unchanged (A-MSG-6). Rule 6 makes its photos rounded squares (one person per row) and keeps the unread pill.
  - Spacer `h-16` for the corner action.
- **Corner action (D-2):** `CornerAction label="New message" icon={MessageSquarePlus}` (or registry `edit`). It opens the New message sheet with the same function as today. The aria-label "New message" is unchanged.
- **Tablet:** the list column is `@3xl:mx-auto @3xl:w-full @3xl:max-w-2xl`. The corner action is at bottom-6 right-6.

#### 3.5a New message sheet (A-NEWMSG-1..6)

`AppSheet size="large" title="New message"` around `<div data-admin-people><PeoplePicker onOpen=…/></div>`. The shared component is unchanged. Rule 7 restyles it:

- the search label as a 48px full-round field on `surface` with `shadow-lift`;
- the "Who" Segmented (`role="group"`) as the filled pill switch, wrapping onto two lines because of the "(n)" counts;
- the group `ul`s as app cards (transparent border plus `shadow-lift`);
- the rows with min-height 3.5rem.

Group headings, row labels ("Open chat" / "Message" / "Opening…") and all states are unchanged.

#### 3.5b Chat overlay (A-CHAT-1..6)

`ChatOverlay` is shared and unchanged. It already uses tokens, so the theme restyles it. Nothing is added in `app-admin.css`: this keeps the chat identical across the three apps.

### 3.6 Work tab (`work`)

```
┌──────────────────────────────────────┐
│ Everything in the portal             │ eyebrow
│ Work                                 │ type-app-large
│ ⛨ 23 sections open to Admin          │ meta, text-small ink-500, accent shield
│ ( 🔍 Find a section, like billing  ) │ 48px pill field (local)
│ ┌──────────────────────────────────┐ │
│ │ [+] Book someone new           › │ │ only when the search is empty
│ │     A name and phone are enough  │ │
│ └──────────────────────────────────┘ │
│ Home                           (3)   │ AppSection + CountPill (count only)
│ ┌──────────────────────────────────┐ │
│ │ [▦] Dashboard                  › │ │ IconBadge 40, tone per group (D-3)
│ │ [▦] Messages                   › │ │
│ │ [▦] Work and approvals         › │ │
│ └──────────────────────────────────┘ │
│ Care                           (5)   │
│ …                                    │
└──────────────────────────────────────┘
```

- **Header** (A-WORK-1, A-WORK-2): `AppLargeTitle eyebrow="Everything in the portal" title="Work"`. Children:
  - The meta line `mt-2 flex items-center gap-1.5 text-small text-ink-500`, with ShieldCheck `text-accent` and the same wording and count.
  - The search, kept local so aria "Find a section" and the longer placeholder stay distinct: `label className="mt-4 flex h-12 items-center gap-2 rounded-full border border-border/60 bg-surface pl-4 pr-2 shadow-lift focus-within:outline-2 focus-within:outline-accent"`, holding `Glyph icon="search" size={20} className="text-ink-500"` and the input `text-app-body`. No clear button is added.
- **Body** `AppPage className="gap-6! pt-0"`:
  - Book row (A-WORK-3): `AppList` > `AppRow icon={UserRoundPlus} tone="accent"`, same copy and action, shown only when `!q`.
  - No match (A-WORK-4): `AppEmpty icon={Search} title="No section matches" compact`, "Try another word, or clear the search."
  - Sections (A-WORK-5): for each group, `AppSection title={g.group} action={<CountPill>{g.items.length}</CountPill>}` (the pill shows the bare count, so the copy is unchanged). Then `AppList` > `AppRow leading={<IconBadge icon={it.icon} tone={sectionTone[g.group] ?? "blue"} size={40}/>} title={it.label} onClick={() => ctx.web(it.label, it.href)}`.
- **D-3, group colours.** A-WORK-7 asks for an explicit decision. Today most live groups fall back to blue because the map keys are stale. Add the live names to `sectionTone` and `sectionIcon`, and keep the old keys. This is one colour per kind, consistent with `kindTone`, and makes a long list scannable.

  | Group              | Tone                 | Icon (for Me, A-ME-4)      |
  | ------------------ | -------------------- | -------------------------- |
  | Home               | `accent`             | `House` (lucide)           |
  | Care               | `blue`               | `Users`                    |
  | Sessions and notes | `teal`               | `NotebookPen`              |
  | Scheduling         | `violet` (unchanged) | `CalendarDays` (unchanged) |
  | Finance and HR     | `green`              | `Wallet`                   |
  | Reports            | `orange`             | `BarChart3`                |
  | Settings           | `indigo`             | `ShieldCheck`              |
  | Apps               | `ink` (unchanged)    | `LayoutGrid` (unchanged)   |

  Fallbacks stay `blue` and `LayoutGrid`.

- **Tablet:** sections in two columns, `@3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-6`. The book row and the empty state span both (`@3xl:col-span-2`).

### 3.7 Me tab (`me`)

```
┌──────────────────────────────────────┐
│ ┌──────────────────────────────────┐ │ profile card (cardSurface p-4)
│ │ (◉)  Jo Marsh                    │ │ Avatar 76 ring-accent-tint
│ │      jo@medisense.com.au         │ │
│ │ [Admin][Intake, scheduling, …]   │ │ role chips accent-tint (⛨ for Super Admin)
│ │ ──────────────────────────────── │ │
│ │  7                 23            │ │ figures text-app-title extrabold
│ │  Sections you can  Pages in your │ │
│ │  open              menu          │ │
│ └──────────────────────────────────┘ │
│ What you can open                    │ AppSection
│ ┌──────────────────────────────────┐ │ AppList, rows not tappable
│ │ [⌂] Home                     (3) │ │ IconBadge 40 + count meta
│ │ [👥] Care                     (5) │ │
│ │ …                                │ │
│ └──────────────────────────────────┘ │
│ Menus follow your responsibilities.  │ footnote, text-small ink-500
│ A Super Admin changes them in User…  │
│ ┌──────────────────────────────────┐ │
│ │ [◉] My profile and appearance  › │ │
│ │ [⛨] User control               › │ │ Super Admin only
│ └──────────────────────────────────┘ │
│        ⇥  Sign out                   │ full-width danger text pill
└──────────────────────────────────────┘
```

- **Profile card** (A-ME-1..3): `div className="px-4 pt-3 pb-5"` holding `section` with `rounded-card border border-border/60 bg-surface p-4 shadow-lift` (the Patient `PortalMe` header):
  - Row `flex items-center gap-4`: `Avatar size={76} kind="staff" className="ring-4 ring-accent-tint"`, the name `type-app-title truncate`, the email `text-body text-ink-500 truncate`.
  - Role chips `mt-4 flex flex-wrap gap-2`: `inline-flex h-7 items-center gap-1 rounded-full bg-accent-tint px-3 text-small font-semibold text-accent`. "Super Admin" gets ShieldCheck at `size-3.5`.
  - Figures: `mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4`, each value in `text-app-title font-extrabold`, then the label in `mt-0.5 text-small text-ink-500`.
- **Body** `AppPage className="gap-5! pt-0"`:
  - `AppSection title="What you can open"` > `AppList` of non-interactive `AppRow`s (no `onClick`, so there is no chevron). Each has `leading={<IconBadge icon={sectionIcon[g.group] ?? LayoutGrid} tone={sectionTone[g.group] ?? "blue"} size={40}/>}`, `title={g.group}`, and `meta={<span className="rounded-full bg-sunken px-2.5 py-0.5 text-caption font-bold text-ink-700">{n}</span>}`. The groups are the same (Account excluded, Apps included). Then the footnote `<p className="text-small text-ink-500">`, verbatim, inside the section (A-ME-4, A-ME-5).
  - Links (A-ME-6): `AppList`. `AppRow icon={CircleUserRound} tone="blue" title="My profile and appearance"` → `ctx.web(label, "/profile")`. When Super Admin: `AppRow icon={ShieldCheck} tone="indigo" title="User control"` → `ctx.web(label, "/care/users")`.
  - **Sign out** (A-ME-7, D-11): the Patient style.
    - A full-width `button`: `flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-semibold text-over hover:bg-over-bg active:scale-[0.98]`, holding `Glyph icon="signOut"` and "Sign out".
    - It does the same `signOut()` then `onSignedOut()`, with no confirmation, as today.
    - It is still full-width, still the danger colour, and still has its icon. Only the outline-button chrome is dropped, as in the Patient app.
- **Tablet:** `@3xl:grid @3xl:grid-cols-[20rem_1fr] @3xl:items-start @3xl:gap-6`. The left column holds the profile card (sticky), the links and Sign out. The right column holds What you can open.

### 3.8 Web view, sheets and overlays

- `AppWebView` (A-WEB-1..4): shared and unchanged. Nav bar with the title always shown, Back, the iframe with `embed=1`, three placeholders. Every caller listed in A-WEB-3 still calls `ctx.web` with the same title and href.
- Overlay slot (A-SHELL-12): unchanged. The chat wins over the sheet, and opening a chat clears the sheet.
- `AppSheet` (A-SHEET-1..4): always `size="large"`. A bottom sheet on phone, a centred dialog on tablet, a focus trap, Escape and focus return. These come from the shared component.
- Corner actions sit at z-20 under sheets and web views, so overlays always cover them.

---

## 4. Styling notes for `src/app/app-admin.css`

Every rule is scoped to `[data-app-kind="admin"]` and uses tokens only (`var(--color-…)`, `var(--radius-…)`, `var(--shadow-…)`), with no hex, rgb or oklch. `[data-app="phone"]` is the phone, and `[data-app]:not([data-app="phone"])` is the tablet. Hooks added in `admin-app.tsx` are `data-admin-fab`, `data-admin-composer`, `data-admin-ask`, `data-admin-booking`, `data-admin-book`, `data-admin-chats`, `data-admin-people`, `data-admin-tiles` and `data-admin-answer`, plus `data-app-seg` on the Ask mode switch.

```css
/* 1. Six tabs: a narrower pill so the bar fits a 390px phone. */
[data-app-kind="admin"] [data-app-tabs] [data-app-tab-pill] {
  width: 3.25rem;
}

/* 2. Corner actions: no tab bar under them on a tablet. */
[data-app-kind="admin"] [data-app]:not([data-app="phone"]) [data-admin-fab] {
  right: 1.5rem;
  bottom: 1.5rem;
}

/* 3. Docked composers: a soft lifted edge instead of a hairline. */
[data-app-kind="admin"] [data-admin-composer],
[data-app-kind="admin"] [data-admin-booking] form:has(input[aria-label="Tell the booking agent"]) {
  border-top-color: transparent;
  box-shadow: var(--shadow-lift);
}

/* 4. On a tablet the composers sit on the bottom edge, centred under the conversation (D-4). */
[data-app-kind="admin"] [data-app]:not([data-app="phone"]) [data-admin-composer],
[data-app-kind="admin"]
  [data-app]:not([data-app="phone"])
  [data-admin-booking]
  form:has(input[aria-label="Tell the booking agent"]) {
  bottom: 0;
}
[data-app-kind="admin"] [data-app]:not([data-app="phone"]) [data-admin-composer] > :is(form, p) {
  max-width: 42rem;
  margin-inline: auto;
}
[data-app-kind="admin"]
  [data-app]:not([data-app="phone"])
  [data-admin-booking]
  form:has(input[aria-label="Tell the booking agent"])
  > div {
  max-width: 42rem;
  margin-inline: auto;
}

/* 5. Book a visit: the shared form in the app's vocabulary. */
[data-app-kind="admin"] [data-admin-book] [role="tablist"] {
  height: 3rem;
  padding: 5px;
  border: 0;
  border-radius: 9999px;
  background: var(--color-sunken);
}
[data-app-kind="admin"] [data-admin-book] [role="tablist"] > button {
  border-radius: 9999px;
  color: var(--color-accent);
}
[data-app-kind="admin"] [data-admin-book] [role="tablist"] > button[aria-selected="true"] {
  background: var(--color-accent-fill);
  color: var(--color-on-accent);
  box-shadow: none;
}
/* The step number disc (the only size-5 round accent-tint chip in the form). */
[data-app-kind="admin"] [data-admin-book] p > span.rounded-full.bg-accent-tint:first-child {
  width: 1.5rem;
  height: 1.5rem;
  background: var(--color-accent-fill);
  color: var(--color-on-accent);
}
[data-app-kind="admin"] [data-admin-book] p:has(> span.rounded-full.bg-accent-tint:first-child) {
  color: var(--color-ink-900);
  font-weight: 700;
}
[data-app-kind="admin"] [data-admin-book] input:not([type="checkbox"], [type="radio"]) {
  min-height: 3rem;
  border-radius: var(--radius-field);
  border-color: var(--color-border-strong);
  background: var(--color-surface);
}
[data-app-kind="admin"] [data-admin-book] [role="radio"] {
  min-height: 2.75rem;
  border-radius: var(--radius-control);
}

/* 6. Conversation list: one person per row, so a rounded-square photo. */
[data-app-kind="admin"] [data-admin-chats] [data-avatar] {
  border-radius: var(--radius-card);
}

/* 7. People picker: a pill search field, the filled switch and app cards. */
[data-app-kind="admin"] [data-admin-people] label:has(> input[aria-label="Search people"]) {
  height: 3rem;
  border-color: transparent;
  border-radius: 9999px;
  background: var(--color-surface);
  box-shadow: var(--shadow-lift);
}
[data-app-kind="admin"] [data-admin-people] [role="group"] {
  border: 0;
  border-radius: 1.5rem;
  background: var(--color-sunken);
  box-shadow: none;
}
[data-app-kind="admin"] [data-admin-people] [role="group"] > button {
  height: 2.25rem;
  border-radius: 9999px;
  color: var(--color-accent);
}
[data-app-kind="admin"] [data-admin-people] [role="group"] > button[aria-pressed="true"] {
  color: var(--color-on-accent);
  box-shadow: none;
}
[data-app-kind="admin"] [data-admin-people] ul.rounded-card {
  border-color: transparent;
  box-shadow: var(--shadow-lift);
}
[data-app-kind="admin"] [data-admin-people] ul.rounded-card button {
  min-height: 3.5rem;
}

/* 8. Booking agent: agent bubbles rest like app cards. */
[data-app-kind="admin"] [data-admin-booking] .rounded-tl-sm {
  border-color: transparent;
  box-shadow: var(--shadow-lift);
}
```

Notes:

- **Two class-name selectors.** Rule 5's step disc and rule 8 match Tailwind class names in shared markup. That is acceptable only because they are scoped to an admin wrapper. If either breaks after a shared-file edit, the fallback is a `data-*` attribute on the shared element (see §6). Rule 8's `.rounded-tl-sm` is unique to the agent bubble in `booking-agent.tsx`.
- **Draft surfaces.** No admin rule touches `border-dashed`, `bg-draft` or `AiChip`. AI draft surfaces keep their dashed edge in both themes.
- **Green theme.** Every value above is a token, so Green needs no extra rules. Theme-specific looks come from the shared `[data-app-kind]` rules:
  - the aqua header waves;
  - the aqua outline;
  - the `app-2` bars, which are sage in Green.
- **Reduced motion.** The pulsing Live dot, the bones and the shimmer already use `motion-reduce:animate-none` or the shared skeleton class. The corner action and tiles use `active:scale-[0.98]`, which is not motion that needs guarding.
- **Arbitrary values.** Avoid them in classNames: no `text-[10px]`, no `left-[64px]`. The spec replaces both with tokens (`text-caption`, `before:left-16`).

---

## 5. Parity table

Every inventory ID and where it lives in the new design. "Unchanged" means the behaviour and copy are untouched and only the surrounding styling follows §3. D-n marks a deliberate, mapped change.

| ID             | New location / treatment                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-ROUTE-1      | Unchanged (page metadata).                                                                                                                                                                                    |
| A-ROUTE-2      | Unchanged (`PhoneLoading` fallback in page.tsx).                                                                                                                                                              |
| A-ROUTE-3      | Unchanged; accounts feed QuickSignIn on the welcome screen (§2.3).                                                                                                                                            |
| A-ROUTE-4      | Unchanged (proxy).                                                                                                                                                                                            |
| A-SHELL-1      | Unchanged: PhoneFrame `kind="admin"`, same name and description (§2.1).                                                                                                                                       |
| A-SHELL-2      | Unchanged feature list (§2.1).                                                                                                                                                                                |
| A-SHELL-3      | Unchanged side panel (§2.1).                                                                                                                                                                                  |
| A-SHELL-4      | Unchanged Back to Medisense (§2.1).                                                                                                                                                                           |
| A-SHELL-5      | Unchanged device switch (§2.1).                                                                                                                                                                               |
| A-SHELL-6      | Unchanged Appearance menu, Medisense and Green (§2.1).                                                                                                                                                        |
| A-SHELL-7      | Unchanged status bar (§2.1).                                                                                                                                                                                  |
| A-SHELL-8      | Unchanged phone device and `pb-28` (§2.1).                                                                                                                                                                    |
| A-SHELL-9      | Unchanged tablet device and rail (§2.1, §2.2).                                                                                                                                                                |
| A-SHELL-10     | Tab bar §2.2: same six tabs, order, icons, active style; admin pill narrowed (CSS rule 1).                                                                                                                    |
| A-SHELL-11     | Chat badge §2.2, unchanged source.                                                                                                                                                                            |
| A-SHELL-12     | Overlay slot §3.8, unchanged.                                                                                                                                                                                 |
| A-SHELL-13     | Unchanged: local tab state, unmount on switch, `askMode` kept.                                                                                                                                                |
| A-ENTRY-1      | §2.4: AI-aware tabs, clickable, new landing-shaped skeleton.                                                                                                                                                  |
| A-ENTRY-2      | §2.3 `AdminWelcome`: "Medisense" brand eyebrow, "Admin sign-in", SignInForm card, QuickSignIn. **D-1**: tab bar hidden (it was inert); the raw `tabs` are still passed.                                       |
| A-ENTRY-3      | Unchanged condition.                                                                                                                                                                                          |
| A-ENTRY-4      | §2.3 watch banner, verbatim copy, above the form card.                                                                                                                                                        |
| A-ENTRY-5      | §2.3, `onSignedIn={() => reload()}` unchanged.                                                                                                                                                                |
| A-ENTRY-6      | §2.3, QuickSignIn `onSignedIn={() => setTab("home")}` unchanged.                                                                                                                                              |
| A-SIGNIN-1..9  | §2.3, `SignInForm staffOnly` unchanged inside the card (all nine items intact, including no Forgot/MRN).                                                                                                      |
| A-QSI-1        | §2.3, renders nothing with no accounts.                                                                                                                                                                       |
| A-QSI-2        | §2.3, same labels and behaviour; shown as the quiet link through `data-quick-link` (the Zap icon and chevron are hidden by the shared rule).                                                                  |
| A-QSI-3        | §2.3, its own sheet, unchanged.                                                                                                                                                                               |
| A-QSI-4        | §2.3, action and error text unchanged.                                                                                                                                                                        |
| A-HOME-1       | §3.1 block 1, `AppLandingHeader`, same eyebrow, greeting and name.                                                                                                                                            |
| A-HOME-2       | §3.1 block 1, bell → Chat, no count.                                                                                                                                                                          |
| A-HOME-3       | §3.1 block 1, ProfileButton → Me.                                                                                                                                                                             |
| A-HOME-4       | §3.1 block 1, roles subline.                                                                                                                                                                                  |
| A-HOME-5       | §3.1 block 2, hero "Today's briefing", `briefing` glyph (replaces Sunrise), Live chip. The watermark is hidden by shared CSS.                                                                                 |
| A-HOME-6       | §3.1 block 2, same headline logic and copy.                                                                                                                                                                   |
| A-HOME-7       | §3.1 block 2, caption verbatim.                                                                                                                                                                               |
| A-HOME-8       | §3.1 block 2 and §2.4, six on-accent bones (same footprint).                                                                                                                                                  |
| A-HOME-9       | §3.1 block 2, up to 6 figure cells, 2 columns (3 at `@3xl`), tone dot, `ctx.web(label, href)`.                                                                                                                |
| A-HOME-10      | §3.1 block 3, AppRow "Book someone new" → `quickBook`.                                                                                                                                                        |
| A-HOME-11      | §3.1 block 3, `data-admin-tiles`, same three shortcuts, IconBadge 44, AI-off filter. **D-5**: 3 across on tablet (was 6). A single tile becomes a row.                                                        |
| A-HOME-12      | §3.1 block 4, "The practice today", bone while loading.                                                                                                                                                       |
| A-HOME-13      | §3.1 block 4, Ring 96/9, same aria and caption.                                                                                                                                                               |
| A-HOME-14      | §3.1 block 4, same four figures and icons.                                                                                                                                                                    |
| A-HOME-15      | §3.1 block 4, same chart logic and aria; today accent, others `app-2/55`.                                                                                                                                     |
| A-HOME-16      | §3.1 block 4, footer strip and At Risk tag.                                                                                                                                                                   |
| A-HOME-17      | §3.1 block 5, same title, "All tasks" as a CountPill with the same target.                                                                                                                                    |
| A-HOME-18      | §3.1 block 5, SkeletonList, same AppEmpty copy.                                                                                                                                                               |
| A-HOME-19      | §3.1 block 5, first 4 open tasks, same subline, Overdue tag or chevron, same web target. **D-7**: the dot becomes a tinted `task` tile with the same colour rule.                                             |
| A-SCHED-1      | §3.2 header, eyebrow and title.                                                                                                                                                                               |
| A-SCHED-2      | §3.2 item 4. **D-2**: the header round button becomes a CornerAction with the same aria-label "Book someone new" and the same `quickBook`.                                                                    |
| A-SCHED-3      | §3.2 header, day strip: 7 tiles, group aria, count pill, `·` while loading, selected filled, `aria-pressed`.                                                                                                  |
| A-SCHED-4      | Unchanged auto-jump logic.                                                                                                                                                                                    |
| A-SCHED-5      | §3.2 item 2, clinician chips: Everyone first, avatars, `aria-pressed`, 44px tall.                                                                                                                             |
| A-SCHED-6      | §2.4 / §3.2, tiles and list skeleton.                                                                                                                                                                         |
| A-SCHED-7      | §3.2 item 3, AppEmpty, same copy, "Book someone new" button.                                                                                                                                                  |
| A-SCHED-8      | §3.2 item 3, `AppStatTiles`, same three tiles and tones.                                                                                                                                                      |
| A-SCHED-9      | §3.2 item 3, timeline: time column, status dot, card with SquarePhoto, subline, status Tag, flag line, tap → VisitSheet. **D-6**: the modality is secondary meta (icon + text), not a tinted pill. Same copy. |
| A-VISIT-1      | §3.2a, **D-10**: remains AppSheet (title, X, scrim, Escape, handle).                                                                                                                                          |
| A-VISIT-2      | §3.2a item 1, person block (SquarePhoto 80, name, time · modality, status).                                                                                                                                   |
| A-VISIT-3      | §3.2a item 3, `AppFacts`, same six labels, Reference in mono.                                                                                                                                                 |
| A-VISIT-4      | §3.2a item 4, over-tinted precaution callouts.                                                                                                                                                                |
| A-VISIT-5      | §3.2a item 5, AppRow "Open patient record" → web view.                                                                                                                                                        |
| A-VISIT-6      | §3.2a footer, primary "Open in scheduling".                                                                                                                                                                   |
| (D-9)          | §3.2a item 2: a decorative, `aria-hidden` day strip. No copy, no action, no new data.                                                                                                                         |
| A-ASK-1        | §3.3 header, same AI-on and AI-off copy.                                                                                                                                                                      |
| A-ASK-2        | §3.3 mode switch, same tabs, icons, aria-labels, `data-ai-only`; gains `data-app-seg` for the filled look.                                                                                                    |
| A-ASK-3        | Unchanged forcing.                                                                                                                                                                                            |
| A-ASK-4        | §3.3 body per mode, unchanged.                                                                                                                                                                                |
| A-COMP-1       | §3.3 Composer: same behaviour, aria, disabled rule and empty chips. Restyled. **D-4**: bottom 0 on tablet.                                                                                                    |
| A-COMP-2       | §3.3 Composer disclaimer, verbatim.                                                                                                                                                                           |
| A-COMP-3       | §3.3 AskIntro: intro card, "Try asking" AppSection, rows with ArrowRight.                                                                                                                                     |
| A-COMP-4       | §3.3 Thinking, unchanged structure.                                                                                                                                                                           |
| A-COMP-5       | §3.3 end spacer h-40.                                                                                                                                                                                         |
| A-COMP-6       | §3.3 my bubble.                                                                                                                                                                                               |
| A-ASKC-1       | §3.3 AskIntro (violet, same copy).                                                                                                                                                                            |
| A-ASKC-2       | Unchanged suggestions.                                                                                                                                                                                        |
| A-ASKC-3       | Unchanged `resolveQuestion`.                                                                                                                                                                                  |
| A-ASKC-4       | §3.3 Thinking caption.                                                                                                                                                                                        |
| A-ASKC-5       | §3.3 answer card `data-admin-answer`: eyebrow, title, intro, up to 6 numbered items, href → web view, disabled otherwise.                                                                                     |
| A-ASKC-6       | §3.3 answer footer, verbatim.                                                                                                                                                                                 |
| A-ASKC-7       | §3.3 Composer placeholder.                                                                                                                                                                                    |
| A-ASKC-8       | Unchanged, no error state.                                                                                                                                                                                    |
| A-OPS-1        | §3.3 AskIntro (orange, same copy).                                                                                                                                                                            |
| A-OPS-2        | Unchanged suggestions.                                                                                                                                                                                        |
| A-OPS-3        | Unchanged call and toast.                                                                                                                                                                                     |
| A-OPS-4        | §3.3 Thinking caption, failure block.                                                                                                                                                                         |
| A-OPS-5        | §3.3 `AgentAnswer`, unchanged.                                                                                                                                                                                |
| A-OPS-6        | §3.3 Composer placeholder.                                                                                                                                                                                    |
| A-AGANS-1..10  | §3.3 Ops reply and §3.3 booking: `AgentAnswer` / `ProposalCard` / `SourcePanel` unchanged (shared). Tokens restyle radii and tags only.                                                                       |
| A-BOOKAG-1..15 | §3.3 Booking mode: `BookingAgent compact dock` unchanged inside `data-admin-booking`; bubbles softened (CSS rule 8).                                                                                          |
| A-BOOKAG-16    | §3.3. The docked composer is unchanged on phone. **D-4**: bottom 0 and centred on tablet (CSS rules 3–4).                                                                                                     |
| A-QB-1         | §3.4, switch restyled as filled segmented (CSS rule 5); opens on New.                                                                                                                                         |
| A-QB-2..14     | §3.4, `BookVisitPanel` unchanged; step discs, fields and radios restyled through `data-admin-book`.                                                                                                           |
| A-QB-15        | §3.4, sheet stays open; X, scrim or Escape close it.                                                                                                                                                          |
| A-MSG-1        | §3.5 header.                                                                                                                                                                                                  |
| A-MSG-2        | §3.5. **D-2**: CornerAction, aria "New message", opens the same sheet.                                                                                                                                        |
| A-MSG-3        | §3.5 subline, same copy and unread styling.                                                                                                                                                                   |
| A-MSG-4        | §3.5. **D-8**: `AppSegmented label="Who"`, same four options and filter.                                                                                                                                      |
| A-MSG-5        | §3.5 ConversationList in AppCard p-0; square photos (CSS rule 6); tap → ChatOverlay.                                                                                                                          |
| A-MSG-6        | §3.5, ConversationList's states unchanged, same emptyText strings.                                                                                                                                            |
| A-NEWMSG-1..6  | §3.5a, `PeoplePicker` unchanged inside `data-admin-people`; restyled by CSS rule 7.                                                                                                                           |
| A-CHAT-1..6    | §3.5b, `ChatOverlay` / `ChatThread` unchanged.                                                                                                                                                                |
| A-WORK-1       | §3.6 header and meta line.                                                                                                                                                                                    |
| A-WORK-2       | §3.6 local pill search, same aria, placeholder and matching.                                                                                                                                                  |
| A-WORK-3       | §3.6 Book row when the search is empty.                                                                                                                                                                       |
| A-WORK-4       | §3.6 AppEmpty, same copy.                                                                                                                                                                                     |
| A-WORK-5       | §3.6 AppSection + count pill + AppList rows → web view.                                                                                                                                                       |
| A-WORK-6       | Unchanged (from `navigationFor`).                                                                                                                                                                             |
| A-WORK-7       | §3.6. **D-3**: `sectionTone` gains the live group names (explicit decision the inventory allows).                                                                                                             |
| A-ME-1         | §3.7 profile card.                                                                                                                                                                                            |
| A-ME-2         | §3.7 role chips.                                                                                                                                                                                              |
| A-ME-3         | §3.7 two figures, same labels and counts.                                                                                                                                                                     |
| A-ME-4         | §3.7 "What you can open" AppSection + AppList; **D-3** icons and tones.                                                                                                                                       |
| A-ME-5         | §3.7 footnote, verbatim.                                                                                                                                                                                      |
| A-ME-6         | §3.7 links AppList; User control for Super Admin only.                                                                                                                                                        |
| A-ME-7         | §3.7. **D-11**: Patient-style full-width danger pill, same action, no confirmation.                                                                                                                           |
| A-WEB-1..4     | §3.8, `AppWebView` unchanged; every opener calls `ctx.web` as before; agent links stay full-page.                                                                                                             |
| A-SHEET-1      | §3, always `size="large"`.                                                                                                                                                                                    |
| A-SHEET-2..4   | §3.8, shared `AppSheet` behaviour.                                                                                                                                                                            |
| A-COND-1       | Unchanged (§2.3 wrong-role banner).                                                                                                                                                                           |
| A-COND-2       | Unchanged menus (§3.6, §3.7).                                                                                                                                                                                 |
| A-COND-3       | Unchanged (§3.7 User control and footnote).                                                                                                                                                                   |
| A-COND-4       | §2.2, §3.1 block 3, §3.3: tab label and icon, header copy, hidden switch, single Booking tile, `data-ai-only` hiding, scrub. All unchanged.                                                                   |
| A-COND-5       | Unchanged.                                                                                                                                                                                                    |
| A-COND-6       | Unchanged (none of the client AI helpers are introduced).                                                                                                                                                     |
| A-COND-7       | Tablet layouts per screen in §3. **D-4** fixes the composer gap; **D-5** two-column Home.                                                                                                                     |
| A-COND-8       | Unchanged time logic.                                                                                                                                                                                         |
| A-COND-9       | Unchanged live reloads.                                                                                                                                                                                       |
| A-SHARED-1     | PhoneFrame unchanged.                                                                                                                                                                                         |
| A-SHARED-2     | Used as is from `@/features/mobile/ui` (the legacy wrappers are no longer imported); no edits.                                                                                                                |
| A-SHARED-3     | SignInForm unchanged (§2.3).                                                                                                                                                                                  |
| A-SHARED-4     | QuickSignIn unchanged (§2.3).                                                                                                                                                                                 |
| A-SHARED-5     | BookingAgent unchanged; scoped CSS only (§4 rules 3, 4, 8).                                                                                                                                                   |
| A-SHARED-6     | BookVisitPanel unchanged; scoped CSS only (§4 rule 5).                                                                                                                                                        |
| A-SHARED-7     | AgentAnswer and family unchanged.                                                                                                                                                                             |
| A-SHARED-8     | PeoplePicker unchanged; scoped CSS only (§4 rule 7).                                                                                                                                                          |
| A-SHARED-9     | ChatOverlay unchanged.                                                                                                                                                                                        |
| A-SHARED-10    | ChatThread unchanged.                                                                                                                                                                                         |
| A-SHARED-11    | ConversationList and hooks unchanged; scoped CSS only (§4 rule 6).                                                                                                                                            |
| A-SHARED-12    | resolveQuestion unchanged.                                                                                                                                                                                    |
| A-SHARED-13    | Site-wide parts used as is. The Chat filter moves from `Segmented` to `AppSegmented` (D-8). `Button` gives way to `AppButton` / plain buttons where §3 says so.                                               |
| A-SHARED-14    | All local parts restyled in place; new local `SquarePhoto`, `CornerAction`, `AdminWelcome` and the visit-sheet day strip (presentational only).                                                               |

Decisions index:

| #    | Decision                                               | IDs                             |
| ---- | ------------------------------------------------------ | ------------------------------- |
| D-1  | Tab bar hidden on the signed-out screen                | A-ENTRY-2                       |
| D-2  | Header round buttons become corner actions             | A-SCHED-2, A-MSG-2              |
| D-3  | Live group names in `sectionTone` / `sectionIcon`      | A-WORK-7, A-ME-4                |
| D-4  | Composers at bottom 0 on tablet                        | A-COMP-1, A-BOOKAG-16, A-COND-7 |
| D-5  | Home in two columns on tablet; shortcuts stay 3 across | A-HOME-11, A-COND-7             |
| D-6  | Visit modality as secondary meta                       | A-SCHED-9                       |
| D-7  | Task dot becomes a tinted task tile                    | A-HOME-19                       |
| D-8  | Chat filter on `AppSegmented`                          | A-MSG-4                         |
| D-9  | Decorative day strip in the visit sheet                | A-VISIT (presentational)        |
| D-10 | Visit detail stays a sheet                             | A-VISIT-1                       |
| D-11 | Sign out as the Patient danger pill                    | A-ME-7                          |

No new actions, endpoints, copy strings, tabs or screens are introduced. The only new markup is presentational: the welcome blob, the corner-action wrapper and the decorative day strip.

---

## 6. Shared changes needed

**None.** Everything is built in `admin-app.tsx` with existing exports from `@/features/mobile/ui`, `@/components/ui/*` and `@/components/ai/provenance`, plus scoped rules in `app-admin.css`.

Fallback only, if review rejects the class-name selectors in §4 rules 5 and 8: add `data-step` to the step-number span in `quick-book.tsx` `Label`, and `data-agent-bubble` to the bubble div in `booking-agent.tsx` `Agent`. Both are attribute-only and change nothing for other screens. Do not do this pre-emptively.

---

## Round 2: sign-in, home and work screens

This round answers three complaints:

- The sign-in screen has no visuals like the Patient app's.
- The Home briefing hero is crammed, with colour dots nobody explains.
- The AI diamond repeats on three different things.

Round-2 decisions are numbered **R2-n**. They extend D-1..D-11 and don't replace them. Every inventory ID touched is mapped in §R2.6.

Limits are as before:

- Only `admin-app.tsx` and `app-admin.css` change.
- Logic, hooks, endpoints, data shapes, permissions and AI-switch guards stay exactly as they are.
- Icons inside the phone come from the registry in `src/features/mobile/icons.ts`, via `Glyph` / `IconBadge`. Round 2 swaps every lucide import it touches for a registry name (R2-9) and removes the `AiIcon` import from `admin-app.tsx`.

Registry names used below (all exist today): `home`, `visit`, `patients`, `clinical`, `newPatient`, `book`, `time`, `video`, `alert`, `referral`, `document`, `task`, `invoice`, `briefing`, `question`, `flow`, `ask` (the AI mark: `AiGlyph`, which carries `data-ai-only`), `shield`, `wallet`, `chart`, `note`, `work`, `me`, `search`, `next`, `add`. **No new registry entries are needed.**

### R2.1 Sign-in screen (`AdminWelcome`)

**R2-1. The welcome follows `PatientWelcome`:**

- a brand lock-up with a tagline;
- a three-slide carousel (two-line headline, one line, illustration) and slide dots;
- then the sign-in card and the quiet quick sign-in link.

The form stays **inline in a card**, as `docs/staff-apps-fix-plan.md` asks ("the card holding the form"); it does not move into a sheet. There is no second button: staff have no MRN or referral path (A-SIGNIN-9). The tab bar stays hidden (D-1).

**Structure, top to bottom (phone):**

```
┌──────────────────────────────────────┐
│                       ░░░▒▒ blob     │ top-right blob svg, unchanged (fill art-blob)
│        [◆◆] Medisense                │ BrandMark h-11 w-12 + "Medisense" text-app-hero
│             PRACTICE ADMIN           │ tagline, as Patient's "THERAPY CARE"
│ ┌ wrong-role banner (A-ENTRY-4) ───┐ │ only when signed in as patient/therapist
│ Run the whole day                    │ slide headline, 2 lines, text-app-page
│ from one place                       │ font-extrabold tracking-tight text-ink-900
│ Today's briefing, every clinician's  │ text-app-body text-ink-700, mt-2.5
│ visits and your tasks, live.         │
│        [ illustration h-36 ]         │ inline svg, mt-1.5
│               ● ━━ ●                 │ slide dots, mt-1.5 mb-5
│ ┌──────────────────────────────────┐ │ AppCard p-5
│ │ Admin sign-in                    │ │ h2 type-app-title text-ink-900, mb-4
│ │ Email / Password / ( Sign in )   │ │ <SignInForm staffOnly onSignedIn={reload}/>
│ └──────────────────────────────────┘ │
│         Sign in as Neil Hensley      │ <div data-quick-link> QuickSignIn (unchanged)
└──────────────────────────────────────┘
```

- **Root:** `relative -mt-2 min-h-full overflow-hidden pb-8`. The blob svg is unchanged.
- **Brand block** (`relative flex items-center justify-center gap-3 pt-4`):
  - `BrandMark className="h-11 w-12"`.
  - A `<div>` holding "Medisense" (`text-app-hero leading-none font-extrabold tracking-tight text-ink-900`) and the tagline **"PRACTICE ADMIN"**. The tagline uses exactly the Patient tagline's classes: `mt-1 text-caption font-bold tracking-[0.32em] text-ink-500`.
- **Wrong-role banner** (A-ENTRY-4): copy and classes unchanged, placed `relative mx-4 mt-4`.
- **Carousel:** `relative mt-5 overflow-hidden`, with `aria-roledescription="carousel" aria-label="About the app"`. The mechanics are identical to `PatientWelcome` lines 240-332:
  - It auto-advances every 6 s and pauses for good on pointer, focus or dot tap. Under `prefers-reduced-motion` it never auto-advances.
  - A swipe longer than 40 px changes the slide.
  - Each slide is `role="group" aria-roledescription="slide" aria-label="{i} of 3"`, and is `aria-hidden` when it isn't current.
  - Track: `transition-transform duration-(--duration-sheet) ease-out motion-reduce:transition-none`. Slides: `w-full flex-none px-7.5`.
  - Each slide is an `h2` headline (`text-app-page leading-tight font-extrabold tracking-tight text-ink-900`, with a `<br/>` between its two lines), then the line (`mt-2.5 text-app-body text-ink-700`), then the art (`mt-1.5`).
- **Dots:** `relative mt-1.5 mb-5 flex justify-center gap-2`, as in Patient. Each is a `<button aria-label="Slide {n} of 3" aria-current>`. All are `h-2 rounded-full`: the current one `w-6 bg-accent-fill`, the others `w-2 bg-border-strong`.
- **Card:** `relative mx-4 p-5` (ui `AppCard`).
  - First, `<h2 className="mb-4 type-app-title text-ink-900">Admin sign-in</h2>`. This keeps the A-ENTRY-2 title verbatim; it now titles the form.
  - Then `SignInForm staffOnly onSignedIn={onSignedIn}`, unchanged (A-SIGNIN-1..9). ChoosePassword replaces the form inside the same card.
- **Quick sign-in:** `<div data-quick-link className="relative mt-3 flex justify-center">{quick}</div>`, unchanged (A-QSI-1..4). With no accounts, the screen ends at the card.
- **Fit:** brand about 64 px, slide about 270 px (art `h-36`), dots about 30 px, card about 290 px and link 44 px. That fits the 866 px device without scrolling. The wrong-role banner or ChoosePassword make the screen scroll, which is fine.
- **Shared component (optional, preferred).** Both staff apps need the carousel mechanics.
  - If the orchestrator extracts `WelcomeSlides({ slides })` into `src/features/mobile/ui`, use it. The Patient app may keep its own markup.
  - Otherwise, implement the same mechanics locally in `admin-app.tsx`. Behaviour must match Patient exactly.

**Slides.** This is new copy, and the only marketing copy in this round. It has no "AI" wording, so nothing changes when AI is off.

| #   | Headline (two lines)                   | Line                                                                | Art            |
| --- | -------------------------------------- | ------------------------------------------------------------------- | -------------- |
| 1   | "Run the whole day" / "from one place" | "Today's briefing, every clinician's visits and your tasks, live."  | `ArtDay`       |
| 2   | "Book a caller" / "in seconds"         | "A name and phone are enough. Real free times for every clinician." | `ArtBooking`   |
| 3   | "Approvals stay" / "in your hands"     | "Proposals wait for you. Nothing changes until a person confirms."  | `ArtApprovals` |

**Illustrations.**

Rules for all three:

- Each is a local component returning `<svg viewBox="0 0 340 250" aria-hidden="true" className="h-36 w-full @3xl:h-56">`.
- Colours are `var(--color-…)` only. Transparency uses the `opacity` attribute, never alpha colours. No gradients or filters.

Shared pieces, copied from `patient-welcome.tsx`:

- **Blob A:** `ArtCare`'s first path, `fill art-blob`.
- **Blob B:** `ArtVisits`' first path, `fill art-blob`.
- **Ground:** `M40 214c38-20 96-18 140-10s100 8 132-6v14H40Z`, `fill art-blob-2`.
- **Leaves L:** `ArtCare`'s three left leaf paths (`art-leaf`, `art-leaf-2`, `art-leaf-2`).
- **Leaves R:** `ArtCare`'s two right leaf paths.

`ArtDay`: a live dashboard board with a capacity ring, bars and a sunrise badge. Draw in this order:

1. Blob A, then Ground.
2. Board:
   - `rect x80 y52 w180 h150 rx18 fill surface`.
   - Header band `rect x80 y52 w180 h34 rx18 fill accent-fill`, plus `rect x80 y70 w180 h16 fill accent-fill` to square its lower corners.
   - Three `circle r4 cy69` at cx 100, 114 and 128, `fill surface opacity .6`.
3. Ring:
   - Track: `circle cx128 cy136 r28 fill none stroke sunken stroke-width10`.
   - Arc: the same circle with `stroke accent-fill`, `stroke-dasharray "132 176"`, `stroke-linecap round` and `transform rotate(-90 128 136)` (75% full).
   - Centre dot: `circle r6 fill app-3`.
4. Bars, each `w14 rx5`, on baseline y176:
   - `x180 y146 h30 fill app-2-tint`;
   - `x200 y126 h50 fill app-2`;
   - `x220 y112 h64 fill accent-fill`.
5. List line: `rect x100 y184 w140 h8 rx4 fill sunken`.
6. Sunrise badge:
   - `circle cx262 cy60 r26 fill surface`, then `r20 fill app-3-tint`.
   - Half sun: `path M250 66a12 12 0 0 1 24 0Z fill app-3`.
   - Horizon `path M246 70h32` and rays `M262 42v6`, `M247 49l4 4`, `M277 49l-4 4`, all `stroke app-3-ink stroke-width3 stroke-linecap round`.
7. Leaves L, then Leaves R.

`ArtBooking`: a phone call becoming a booked slot.

1. Blob B, then Ground.
2. Calendar:
   - `rect x132 y64 w138 h138 rx18 fill surface`.
   - Header `rect x132 y64 w138 h36 rx18 fill accent-fill`, plus `rect x132 y84 w138 h16 fill accent-fill`.
   - Binder rings: `rect w10 h24 rx5 fill ink-700` at (156,52) and (236,52).
3. Slots, each `w28 h22 rx6 fill sunken`:
   - at x 150, 188 and 226 on rows y112 and y144;
   - at x 150 and 188 on row y176, with `h18`.
4. Highlights:
   - Slot (226,112): `fill app-2`.
   - Slot (188,144): `fill accent-fill`, with a plus `path M202 149v12 M196 155h12 stroke surface stroke-width3.5 stroke-linecap round`.
5. Call bubble:
   - `rect x40 y72 w84 h64 rx20 fill app-2-tint`, with tail `path M64 132l-6 20 22-16Z fill app-2-tint`.
   - Handset inside: `path M70 90c0 16 12 30 28 32l7-9-9-7-6 4c-7-3-11-8-13-14l5-6-7-9Z fill app-2-ink`.
6. Caller card:
   - `rect x36 y156 w92 h42 rx12 fill surface`.
   - Head `circle cx57 cy177 r10 fill art-skin`, hair `path M47 175c0-8 5-12 10-12s10 4 10 12c-4-4-16-4-20 0Z fill art-hair`.
   - Name line `rect x74 y168 w42 h7 rx3.5 fill ink-700 opacity .7`; phone line `rect x74 y181 w30 h7 rx3.5 fill sunken`.
7. Dashed link from bubble to slot: `path M124 104c30 0 40 20 64 40 stroke app-3 stroke-width3 stroke-dasharray "2 7" stroke-linecap round fill none`.
8. Leaves R.

`ArtApprovals`: a checklist with ticks, a pending box, a signature and a seal.

1. Blob A, then Ground.
2. Back sheet: `rect x112 y58 w132 h150 rx16 fill app-2-tint transform rotate(-6 178 133)`.
3. Document: `rect x104 y52 w132 h154 rx16 fill surface`.
4. Title bar: `rect x122 y70 w70 h10 rx5 fill ink-700`.
5. Three rows, at y 96, 124 and 152:
   - Box: `rect x122 w20 h20 rx6`.
   - Rows 1 and 2: box `fill accent-fill`, with a tick `path M126 {y+10}l5 5 8-9 stroke surface stroke-width3 fill none stroke-linecap round stroke-linejoin round`.
   - Row 3 (pending): box `fill app-3-tint stroke app-3 stroke-width2`.
   - Beside each box: `rect x150 y{y+6} w66 h8 rx4 fill sunken`.
6. Signature:
   - `path M124 186c8-10 14-10 16 0s10 6 16-4 10-6 14 2 8 4 16-4 stroke ink-700 stroke-width3 fill none stroke-linecap round`.
   - Rule: `rect x122 y194 w96 h2 rx1 fill sunken`.
7. Seal:
   - `circle cx238 cy64 r30 fill none stroke app-2-tint stroke-width5`, then `circle r24 fill app-2`.
   - Tick: `path M228 64l7 7 13-14 stroke surface stroke-width4 fill none stroke-linecap round stroke-linejoin round`.
8. Leaves L, then Leaves R.

**Both themes.** Nothing in the code is per-theme; the tokens switch.

| Token            | Medisense                                  | Green                    |
| ---------------- | ------------------------------------------ | ------------------------ |
| `accent-fill`    | magenta (header bands, ticks, today's bar) | green                    |
| `app-2`          | aqua (bars, seal, call bubble)             | sage                     |
| `app-3`          | orange (sun, pending box, dashed link)     | amber                    |
| blobs and leaves | aqua-pale                                  | mint blobs, green leaves |

`surface`, `sunken` and `ink-700` follow each theme's greys. Check both themes in a screenshot: the white board must still read against Green's lighter `art-blob`.

**Tablet (`@3xl`).** The root gains `@3xl:mx-auto @3xl:grid @3xl:max-w-4xl @3xl:grid-cols-2 @3xl:items-center @3xl:gap-x-10 @3xl:pt-16`.

- The brand block, and the banner when shown, span both columns (`@3xl:col-span-2`).
- The left column holds the carousel (art at `h-56`) and the dots.
- The right column holds the card (`@3xl:mx-0`) and the quick link.

**Loading frame (A-ENTRY-1).** Swap `SkeletonTiles` for `SkeletonList rows={4}`, so the bones match the new Home: `SkeletonHero`, `SkeletonList rows={4}`, `SkeletonList rows={3}`.

### R2.2 Home dashboard (`HomeTab`)

**R2-2. One headline and one next thing.** The six figure cells leave the accent card. The hero now carries the headline count and the **most urgent figure** with one action. The six figures become a readable list directly below it.

**R2-3. State in words.** Each figure states its state in words (**"Urgent"**, **"Needs attention"**, **"Nothing urgent"**) as well as in its tile colour. The unexplained dots and `briefDot` go.

**R2-4. Two groups of shortcuts, each action with its own icon:**

- **Booking**, with no AI: "Book someone new" and "Booking agent" in one list.
- **Medisense AI**: "Ask Medisense" and "Work agent" in one list. The AI mark appears once, on the group heading.

```
┌──────────────────────────────────────┐
│ [◆◆] Medisense            🔔   (◉)•  │ AppLandingHeader, unchanged (A-HOME-1..4)
│ Tuesday 1 December                   │
│ Good afternoon,                      │
│ Neil                                 │
│ Super Admin · Clinical Lead          │
│ ┌──────────────────────────────────┐ │ AppHeroCard (accent-fill)
│ │ ☼ Today's briefing      (• Live) │ │ label + icon "briefing" + Live chip
│ │ 4 things need you today          │ │ text-app-page font-extrabold
│ │ ──────────────────────────────── │ │ footer (border-on-accent/25)
│ │ [289] Overdue tasks     ( Open ›)│ │ focus figure + HeroPillButton
│ │       Urgent                     │ │
│ └──────────────────────────────────┘ │
│ Today's figures                      │ AppSection title + subtitle
│ Counted from live records. Tap a…    │ (caption moved from the hero, verbatim)
│ ┌──────────────────────────────────┐ │ AppList, 6 rows, server order
│ │ [⚠] Safety escalations open    0 │ │ tile tone by state, value right
│ │     Nothing urgent             › │ │
│ │ [+] Patients waiting for a…    4 │ │
│ │     Needs attention            › │ │
│ │ … Open referrals, Unsigned agre… │ │
│ │ [☑] Overdue tasks            289 │ │
│ │     Urgent                     › │ │
│ │ [≡] Services ready to invoice  5 │ │
│ │     Nothing urgent             › │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │ Quick actions (aria-label kept, no heading)
│ │ [+] Book someone new           › │ │ newPatient, accent
│ │     A name and phone are enough  │ │
│ │ [▦] Booking agent              › │ │ book, blue (kindTone.visit)
│ │     Assign and book              │ │
│ └──────────────────────────────────┘ │
│ ◇ MEDISENSE AI                       │ the one AI mark on Home
│ ┌──────────────────────────────────┐ │
│ │ [💬] Ask Medisense             › │ │ question, accent
│ │      Plain English               │ │
│ │ [⇢] Work agent                 › │ │ flow, orange
│ │      Proposals                   │ │
│ └──────────────────────────────────┘ │
│ The practice today                   │ unchanged content (A-HOME-12..16)
│ My tasks · 5             (All tasks›)│ unchanged (A-HOME-17..19)
└──────────────────────────────────────┘
```

**Blocks and the data behind them.** Variables are named as in `HomeTab` today.

1. **Header** (A-HOME-1..4): unchanged. It uses `greet`, `first`, `now` / `brisbane()` and `ctx.user.staffRoles`.

2. **Hero** (A-HOME-5..8): `AppHeroCard label="Today's briefing" icon="briefing"`.
   - **Chip:** the pulsing dot and "Live", unchanged.
   - **Body:** `<p className="text-app-page leading-tight font-extrabold">{headline}</p>`. `headline` keeps its current expression ("Reading today's records…" / "All clear this morning" / "{n} thing(s) need you today"), from `agent.data` and `needs`.
   - **Focus figure:** a new derived constant. It uses no new data:

     ```
     const focus = briefing.find(b => b.tone === "over" && b.value > 0)
                ?? briefing.find(b => b.tone === "watch" && b.value > 0);
     ```

   - **Footer** (the `footer` prop), shown only when `focus` exists:
     - Value tile: `flex h-14 min-w-14 flex-none items-center justify-center rounded-control bg-surface px-2 text-app-title font-extrabold text-accent tabular-nums`, showing `{focus.value}`.
     - Label column (`min-w-0 flex-1`): `focus.label` (`type-app-row line-clamp-2`), then its state word (`text-caption opacity-85`), "Urgent" or "Needs attention".
     - `HeroPillButton icon="next" onClick={() => ctx.web(focus.label, focus.href)}`, with the text `Open<span className="sr-only"> {focus.label}</span>`. It goes to the same target as that figure's row (A-HOME-9), so it is a second way in, not a new action.
   - **Loading** (`!agent.data`): the headline reads "Reading today's records…", and the footer is one bone row: `h-14 rounded-control bg-on-accent/12 animate-pulse motion-reduce:animate-none`.
   - **All clear** (`needs === 0`): no footer. The hero is the label, the chip and "All clear this morning".
   - The hero no longer holds the caption or the grid.

3. **Today's figures** (A-HOME-7, A-HOME-9).
   - `AppSection title="Today's figures" subtitle="Counted from live records. Tap a figure to act."`. The subtitle is the old hero caption, verbatim.
   - The body is an `AppList` of `briefing`, still `agent.data?.briefing.slice(0, 6)` in server order. Each figure is an `AppRow`:

     | Prop       | Value                                                                                                                                                                           |
     | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
     | `icon`     | `briefIcon[b.label] ?? "briefing"`                                                                                                                                              |
     | `tone`     | `"red"` if over and `value > 0`; `"amber"` if watch and `value > 0`; otherwise `"ink"`                                                                                          |
     | `title`    | `b.label`, with `titleLines={2}`                                                                                                                                                |
     | `subtitle` | `stateWord(b)`                                                                                                                                                                  |
     | `meta`     | `<span className={cn("text-app-title font-extrabold tabular-nums", toneText)}>{b.value}</span>`, where `toneText` is `text-over` (over), `text-watch` (watch) or `text-ink-900` |
     | `onClick`  | `() => ctx.web(b.label, b.href)`; AppRow draws the chevron                                                                                                                      |

   - `stateWord(b)` returns **"Urgent"** for tone `over` with `value > 0`, **"Needs attention"** for `watch` with `value > 0`, and **"Nothing urgent"** otherwise. The server already sets the tone to neutral at 0; the value guard is a safety net. The words carry the meaning, and the colour only repeats it.
   - `briefIcon` is a local map keyed by the server labels in `src/server/agent.ts`. An unknown label falls back to `briefing`.

     | Server label                     | Icon         |
     | -------------------------------- | ------------ |
     | Safety escalations open          | `alert`      |
     | Patients waiting for a therapist | `newPatient` |
     | Open referrals                   | `referral`   |
     | Unsigned agreements              | `document`   |
     | Overdue tasks                    | `task`       |
     | Services ready to invoice        | `invoice`    |

   - Loading: `SkeletonList rows={6}`.
   - Delete `briefDot`.

4. **Quick actions**, the booking half (A-HOME-10, A-HOME-11): `<section aria-label="Quick actions">` with one `AppList` and no visible heading. Both rows always show, whether AI is on or off.
   - `icon="newPatient" tone="accent"`, "Book someone new" / "A name and phone are enough" → `quickBook(ctx)`.
   - `icon="book" tone={kindTone.visit}`, "Booking agent" / "Assign and book" → `ctx.setAskMode("booking")`.

5. **Medisense AI**, the AI half (A-HOME-11): render it only when `ai` is true, the same gate the current `everyShortcut` filter applies. The wrapper also carries `data-ai-only` as a belt-and-braces guard.
   - `<section aria-label="Medisense AI" className="flex flex-col gap-2">`.
   - Heading row: `<h3 className="flex items-center gap-1.5 label-caps text-ink-500">`, holding `<Glyph icon="ask" size={16} className="text-accent"/>` and "Medisense AI". **This is the only AI mark in the Home body.**
   - Then an `AppList`:
     - `icon="question" tone="accent"`, "Ask Medisense" / "Plain English" → `ctx.setAskMode("ask")`;
     - `icon="flow" tone="orange"`, "Work agent" / "Proposals" → `ctx.setAskMode("ops")`.
   - The `Shortcut` type, the `data-admin-tiles` grid and the `single` layout are deleted; these lists replace them.

6. **The practice today** (A-HOME-12..16): content, maths and copy unchanged (`o`, `capacity`, `week`, `peak`, `todayKey`). Polish only:
   - The four figure icons become registry glyphs at 14 px in `text-ink-500`: Visits today `visit`, Active `patients`, To assign `newPatient`, Waiting `time`.
   - The footer's Stethoscope becomes `Glyph icon="clinical" size={14}`.

7. **My tasks** (A-HOME-17..19): unchanged (`open`, `tasks.data`, `now`). The empty-state icon becomes `"task"`.

**States.** Loading bones are given above, and the empty and all-clear states are covered. There is still no error UI for the three resources (parity with round 1).

**Tablet (`@3xl`).** This replaces the D-5 column split. Use `AppPage className="gap-6! pt-0! @3xl:grid @3xl:grid-cols-[1.1fr_1fr] @3xl:items-start"`.

- The header spans both columns above.
- The left column holds the hero, Today's figures and My tasks.
- The right column holds Quick actions, Medisense AI and The practice today.

The lists stay one column.

### R2.3 AI mark rule, applied

The rule is one AI mark per AI area: never one per row, and never on things that aren't AI. The mark is the `ask` glyph (`AiGlyph`, the hollow diamond), which hides itself through `data-ai-only` when AI is off.

| Element                                       | Icon                                                                                     | Why                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Tab "Ask AI"                                  | `ask` (AI mark); AI off: `book`, label "Booking"                                         | The tab is the AI entry; unchanged (A-SHELL-10, A-COND-4)  |
| Home "Medisense AI" group heading             | `ask`, **once**                                                                          | The group is the AI area                                   |
| Home "Ask Medisense" row                      | `question` (chat dots)                                                                   | Asking a question                                          |
| Home "Work agent" row                         | `flow` (flow arrow)                                                                      | Operations proposals; matches the "Operations and AI" menu |
| Home "Booking agent" row                      | `book` (calendar plus)                                                                   | Rules-based booking that stays when AI is off              |
| Home "Book someone new" row                   | `newPatient`                                                                             | Not AI                                                     |
| Hero, figures, practice today, tasks          | no AI mark                                                                               | Counts and rules, not AI                                   |
| Ask tab header eyebrow "Medisense AI"         | `ask` before the eyebrow text (AI on only), **once** for the tab                         | The tab is the AI area                                     |
| Ask mode switch: Ask / Operations / Booking   | `question` / `flow` / `book` (were lucide MessageCircleQuestion / AiIcon / CalendarPlus) | The same icons as the Home rows they mirror                |
| AskIntro (Ask)                                | `IconBadge icon="question" tone="accent"` (was violet)                                   | Consistent with Home                                       |
| AskIntro (Operations)                         | `IconBadge icon="flow" tone="orange"` (was AiIcon)                                       | Consistent with Home                                       |
| Each Ask answer card                          | `Glyph icon="ask" size={14}` before its "Medisense AI" eyebrow, once per answer          | Each answer is its own AI output (guardrail)               |
| Each work-agent reply (`AgentAnswer`, shared) | its own `AiChip` provenance, unchanged                                                   | Shared, and already one per reply                          |
| Booking agent "AI understood" chip (shared)   | unchanged                                                                                | Shared, and `data-ai-only`                                 |
| Thinking states, composer disclaimer          | no mark                                                                                  | The text already says AI                                   |

### R2.4 Work-screen polish

These are layout and hierarchy changes only. No features are added.

- **Schedule** (A-SCHED):
  - The stat tiles use registry icons: Visits `visit` (blue) and By video `video` (violet).
  - Flagged becomes `alert`, amber when > 0, otherwise green. The old ShieldCheck read as "safe", which is the opposite of a flag.
  - The empty state uses `visit`.
  - The visit card's modality meta uses `Glyph video` / `home` at 14 px.
  - The corner action uses `newPatient`.
  - The day strip, filter, timeline and auto-jump are unchanged.
- **Visit sheet** (A-VISIT): unchanged apart from `Glyph` icons. The flags block is already the precaution callout.
- **Ask** (A-ASK, A-COMP, A-ASKC, A-OPS):
  - Icons follow §R2.3.
  - Arrows become `Glyph icon="next" size={16}`: `text-ink-400` on suggestion rows, `text-accent` on answer items.
  - Nothing else changes.
- **Chat** (A-MSG): the corner action's icon becomes `add` (was lucide MessageSquarePlus). Its label "New message" stays. The list card and the segmented control are unchanged.
- **Work** (A-WORK):
  - Header meta: `Glyph icon="shield" size={16} className="text-accent"`.
  - "Book someone new" row: `icon="newPatient"`.
  - No-match state: `search`.
  - Group headings keep the count `CountPill`, non-interactive.
  - Item tiles keep `it.icon` from navigation (shared data, not touched).
- **Me** (A-ME):
  - `sectionIcon` values become registry names: Home `home`, Care `patients`, Sessions and notes `note`, Finance and HR `wallet`, Reports `chart`, Settings `shield`, Patients `patients`, Therapists `clinical`, Scheduling `visit`, Finance `wallet`, Operations and AI `flow`, Administration `shield`, Apps `work`, Account `me`. `sectionTone` is unchanged (D-3).
  - The links use registry icons: "My profile and appearance" `me`, "User control" `shield`.
  - The Super Admin chip's icon becomes `shield`.
  - Sign out is unchanged (D-11).
- **Task screens, Work and approvals, patient records, scheduling:** these are `AppWebView` pages, so they are out of scope here. Phase 1 themes them.

**R2-9.** After this round, `admin-app.tsx` imports no lucide icons and no `AiIcon`. Every icon is a registry name. Work rows still render `it.icon` from navigation data, passed through as before.

### R2.5 New copy (complete list)

| String                                          | Where                                  |
| ----------------------------------------------- | -------------------------------------- |
| "PRACTICE ADMIN"                                | Sign-in tagline                        |
| The 3 slide headlines and 3 lines (§R2.1)       | Sign-in carousel                       |
| "About the app", "{n} of 3", "Slide {n} of 3"   | Carousel accessible names (as Patient) |
| "Today's figures"                               | Home section title                     |
| "Urgent" / "Needs attention" / "Nothing urgent" | Figure state words                     |
| "Open" (+ sr-only figure label)                 | Hero action                            |
| "Medisense AI" (Home group heading)             | Reused app string                      |

Nothing else is added. All other copy stays verbatim from the inventory.

### R2.6 Parity table (IDs touched this round)

| ID                    | Where it lives now                                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-ENTRY-1             | Loading frame: SkeletonHero + SkeletonList 4 + SkeletonList 3. Tabs are AI-aware and clickable (unchanged)                                                                                      |
| A-ENTRY-2             | Welcome: brand + tagline, carousel, then a card titled "Admin sign-in" holding SignInForm, then the quick link. Tabs hidden (D-1); raw `tabs` still passed                                      |
| A-ENTRY-3             | Unchanged (`user.role === "admin"`)                                                                                                                                                             |
| A-ENTRY-4             | Watch banner under the brand block, verbatim                                                                                                                                                    |
| A-ENTRY-5 / A-ENTRY-6 | Unchanged (`reload()` / `setTab("home")`)                                                                                                                                                       |
| A-SIGNIN-1..9         | Inside the welcome card; the component is unchanged                                                                                                                                             |
| A-QSI-1..4            | `data-quick-link` under the card, unchanged                                                                                                                                                     |
| A-SHELL-10            | Unchanged. The `ask` icon is now the only AI glyph in the bar, and no tile duplicates it                                                                                                        |
| A-HOME-1..4           | Landing header, unchanged                                                                                                                                                                       |
| A-HOME-5              | Hero label, icon `briefing`, Live chip                                                                                                                                                          |
| A-HOME-6              | Hero headline: same expression, larger type                                                                                                                                                     |
| A-HOME-7              | Subtitle of the Today's figures section (moved from the hero, verbatim)                                                                                                                         |
| A-HOME-8              | Hero footer bone, plus `SkeletonList rows={6}` for the figures                                                                                                                                  |
| A-HOME-9              | Today's figures: 6 rows in server order; a tap opens `ctx.web(label, href)`. Tone shows as tile colour plus a state word. The focus figure repeats in the hero footer with the same target      |
| A-HOME-10             | Quick actions, row 1 (`newPatient`) → `quickBook`                                                                                                                                               |
| A-HOME-11             | Booking agent → Quick actions row 2 (`book`). Ask Medisense and Work agent → the Medisense AI group (`question`, `flow`), shown only when AI is on. With AI off, only the Booking agent remains |
| A-HOME-12..16         | The practice today, unchanged except registry icons                                                                                                                                             |
| A-HOME-17..19         | My tasks, unchanged                                                                                                                                                                             |
| A-SCHED-2             | Corner action (D-2), icon `newPatient`                                                                                                                                                          |
| A-SCHED-6..9          | Layout unchanged; registry icons; Flagged icon is `alert`                                                                                                                                       |
| A-VISIT-1..6          | Unchanged; registry icons                                                                                                                                                                       |
| A-ASK-1               | Header, with the AI mark before "Medisense AI" when AI is on                                                                                                                                    |
| A-ASK-2               | Mode switch icons `question` / `flow` / `book`. Labels, aria and `data-ai-only` unchanged                                                                                                       |
| A-ASK-3 / A-ASK-4     | Unchanged                                                                                                                                                                                       |
| A-COMP-3              | AskIntro icons per §R2.3; arrows become `Glyph next`                                                                                                                                            |
| A-ASKC-1              | Intro icon `question`, accent                                                                                                                                                                   |
| A-ASKC-5 / A-ASKC-6   | Answer card, with one AI mark on its eyebrow                                                                                                                                                    |
| A-OPS-1               | Intro icon `flow`, orange                                                                                                                                                                       |
| A-MSG-2               | Corner action (D-2), icon `add`                                                                                                                                                                 |
| A-WORK-1, 3, 4        | Registry icons (`shield`, `newPatient`, `search`)                                                                                                                                               |
| A-ME-1..7             | Registry icons for `sectionIcon` and the links; behaviour unchanged                                                                                                                             |
| A-COND-4              | AI off: the Medisense AI group isn't rendered (and is `data-ai-only`), the Booking row stays, and the AI glyphs hide themselves                                                                 |
| A-COND-7              | Home tablet split per §R2.2; welcome in two columns at `@3xl`                                                                                                                                   |

Unmapped IDs: none. New features, endpoints, tabs or data: none.
