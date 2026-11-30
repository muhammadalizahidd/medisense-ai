# Mobile apps: layout and UX redesign

Handoff for the implementing agent (Claude Sonnet 5.5). Read the whole file before you edit
anything. It replaces [`mobile-redesign-plan.md`](mobile-redesign-plan.md) (28 Nov). That plan
gave the apps their look: the accent hero, soft icon tiles, bold sans and the header hills. This
plan keeps that look and fixes the **layout**: structure, spacing, hierarchy, navigation and
icons.

**Colour does not change.** Every theme, scheme and accent must look as it does today. You add no
colour tokens and change no colour values. If a step seems to need a new colour, it's wrong. Use
an existing token.

**Behaviour does not change.** Data, API calls, DTOs, routes, tab ids, store state, audit entries,
AI guardrails and the meaning of copy all stay the same. The only interaction changes allowed are
the ones listed in §6.4 (some long sheets become pushed screens, Me sub-views become a menu, and
the staff app's tab bar drops from 6 to 5). In each case the same content and the same actions
are reached in a different container.

---

## 0. Read first

1. `CLAUDE.md` and `CLAUDE.design.md`, especially §11, "Mobile apps". Every rule still applies
   except where §2 of this file says otherwise.
2. `src/features/mobile/phone-frame.tsx` (the shell and shared components),
   `src/app/globals.css` (tokens, the `type-app-*` utilities, `icon-soft`, and the `[data-app]`
   block near the end), and `src/components/ui/tag.tsx`.
3. Open `design-reference/mobile-home-reference.webp`. The patient Home still follows it. Every
   other screen follows this file.
4. Entry points: `/mobile/patient` → `ClientApp`, `/mobile/therapist` → `TherapistApp`,
   `/mobile/staff` → `AdminApp`, `/mobile/family` → `FamilyApp`. The file list is in §13.

> **Local preview note.** `src/app/fonts.ts` loads Google Fonts through `next/font/google`. If the
> machine can't reach `fonts.gstatic.com`, every page returns HTTP 500 in `pnpm dev`. Use a
> network that can reach it. Don't change the font loading as part of this work.

---

## 1. Why it looks off now (diagnosis)

These are the problems this plan fixes, found by reading the code. Each fix is in the section
named in brackets.

1. **The landing tabs try to show everything.** Therapist Today stacks ten blocks: hero, AI inbox,
   three stat tiles, a "visits done" line, a booking-agent card, new patients, today's schedule,
   notes to write, "did these happen?" and "coming up". Staff Home stacks a 6-cell briefing, a
   book row, 3 shortcut cards, a ring with 4 stats, a week chart, a footer strip and tasks.
   Nothing leads, and every block has the same weight. [§7.1, §9]
2. **Spacing is decided in three places at once.** Components carry their own outer margin
   (`AppCard`, `AppListCard`, `AppStatTiles`, `AppFeatureCard`, `AppHeroCard` and `AppEmpty` all
   have `mb-3`), parents add `gap-2` or `gap-2.5`, and `AppSection` adds `mt-5`. The rhythm comes
   out uneven: 8, 12, 20 and 32px gaps sit next to each other. [§4.2]
3. **Text is too small on screen.** The phone is laid out at 430×932 and then zoomed to fit the
   window (`zoom: 0.5`–`1` in `globals.css`). In the 1440×900 demo window the zoom is about 0.8,
   so `text-body` (14px) shows at about 11px and `text-caption` at about 9.6px. Rows also use
   `text-small`/`text-caption` for titles, and there are `text-[10px]` and `text-[11px]` values.
   [§4.1, §4.3]
4. **Hidden content in horizontal pill scrollers.** Patient Me has five segments ("Profile",
   "Funding and team", "Documents", "Payments", "Referrals") in a row that scrolls sideways, so
   the last ones are off screen. Visits has four. [§6.4, §9.1]
5. **Sheets do the work of screens.** There are 77 `AppSheet` uses. Long records (therapist
   `VisitSheet`, `NoteSheet`, patient `VisitSheet`) open in an 88%-high sheet with their own
   scrolling, footer and nested sheets. [§6.3]
6. **Several parallel versions of the same part.** `patient-portal.tsx` has its own `Tag`,
   `Segments`, `Pills`, `Row` and `Facts`. `therapist-app.tsx` has another `Facts`. Staff Home
   builds its task list and "practice" card by hand instead of using `AppListCard`. [§5]
7. **CSS overrides that patch the symptoms.** `[data-app] .type-display` turns the serif into bold
   sans, `[data-app] .uppercase` cancels uppercase, and `:where(.rounded-card.bg-surface.border)`
   adds shadows. Components look one way in their source and render another. [§10]
8. **Icon strokes don't match.** Lucide is used at stroke 1.5, 1.75, 2, 2.25 and 2.5. Lucide has
   no filled glyphs, so the active tab fakes one with `fill-accent/15`. [§3]
9. **The tab bars don't match.** Staff has 6 tabs (too many at 390px), and "Chat" in one app is
   "Messages" in the others. [§6.1]

---

## 2. Principles

1. **One thing leads each screen.** A landing tab has one hero, one row of actions, one list of
   what needs you, then at most two quiet sections. Everything else is a tap away.
2. **The parent owns spacing.** Components have no outer margin. Pages and sections set the gaps.
3. **Lists, not card piles.** Related items sit in one grouped list (an iOS inset-grouped list).
   A card is used only for a self-contained object (the hero, a chart, an AI draft).
4. **Push for depth, sheet for a decision.** Reading or working on a record pushes a full screen.
   A short decision (choose, confirm, rate, quick form) opens a sheet.
5. **One icon language.** One pack, one weight, filled only for "selected".
6. **Readable at demo size.** Text the user reads is at least 15px at layout size, with no text
   under 12px anywhere in the phone.
7. **Same component, same meaning.** A kind of thing (visit, document, money, task, alert, AI)
   always has the same icon and tile tone in every app (`kindTone`).

### Allowed exceptions (in addition to the existing §11 mobile exceptions)

- New app-only **type size tokens** (§4.3). No colour, radius or shadow tokens.
- `@phosphor-icons/react` inside the phone (§3). Desktop keeps lucide.

Everything else in `CLAUDE.design.md` stays: no gradients, blur, glow, sparkle, wand or robot
icons, no purple AI colours, no raw hex or Tailwind palette colours, radii ≤ 14px except pills
(`rounded-full`), the sheet top (`rounded-t-sheet`) and the device bezel, AI labelled as AI, and
AA contrast in every theme × accent.

---

## 3. Icon system: Phosphor

### 3.1 Choice

Use **Phosphor Icons** (`@phosphor-icons/react`, MIT) for everything inside the phone.

Why Phosphor and not lucide:

- It has matched **weights** (`regular`, `fill`, `bold`, and more) drawn on the same grid. A
  selected tab gets a real filled glyph instead of a tinted stroke.
- Its rounded, friendly geometry suits a consumer health app and the soft tiles.
- The set is large and covers clinical, calendar, finance and communication glyphs, so nothing
  has to be drawn by hand.

Desktop screens keep lucide. Only code rendered inside `[data-app]` moves.

### 3.2 Setup

```bash
pnpm add @phosphor-icons/react
```

- Add `"@phosphor-icons/react"` to `experimental.optimizePackageImports` in `next.config.ts` if
  it isn't already in Next's default list, so only the icons you use end up in the bundle.
- Every phone file is a client component, so import from `"@phosphor-icons/react"`.
- In `PhoneFrame`, wrap the device in
  `<IconContext.Provider value={{ weight: "regular", size: 20, mirrored: false }}>`. Then the
  default weight and size come from one place.

### 3.3 One registry

Create `src/features/mobile/icons.ts`. It's the **only** file inside the phone that imports
icons, and every other mobile file imports names from it.

```ts
import type { IconProps } from "@phosphor-icons/react";
import { House, CalendarDots /* … */ } from "@phosphor-icons/react";
import { AiGlyph } from "./ai-glyph"; // adapter around the project's AiIcon, see below

export type AppIcon = React.ComponentType<IconProps>;

export const icons = {
  // navigation
  home: House,
  visits: CalendarDots,
  care: Heartbeat,
  messages: ChatCircle,
  me: User,
  patients: Users,
  clinical: Stethoscope,
  work: SquaresFour,
  progress: Target,
  more: DotsThreeCircle,
  ask: AiGlyph,
  // kinds (pair with kindTone)
  visit: CalendarDots,
  document: FileText,
  referral: FileArrowUp,
  plan: BookOpenText,
  money: Coins,
  invoice: Receipt,
  task: ListChecks,
  alert: Warning,
  note: NotePencil,
  newPatient: UserPlus,
  rate: Star,
  // chrome and actions
  bell: Bell,
  back: CaretLeft,
  next: CaretRight,
  down: CaretDown,
  close: X,
  search: MagnifyingGlass,
  filter: FunnelSimple,
  add: Plus,
  edit: PencilSimple,
  delete: Trash,
  send: PaperPlaneRight,
  attach: Paperclip,
  mic: Microphone,
  video: VideoCamera,
  phone: Phone,
  location: MapPin,
  time: Clock,
  discipline: Stethoscope,
  change: ArrowsClockwise,
  book: CalendarPlus,
  confirmed: CalendarCheck,
  done: CheckCircle,
  check: Check,
  info: Info,
  lock: LockSimple,
  upload: UploadSimple,
  download: DownloadSimple,
  signOut: SignOut,
  settings: GearSix,
  briefing: SunHorizon,
  quick: Lightning,
  spinner: CircleNotch,
  overflow: DotsThree,
  goal: Target,
  trend: TrendUp,
  wallet: Wallet,
  shield: ShieldCheck,
  family: UsersThree,
  home_activity: House,
  // device chrome
  signal: CellSignalFull,
  wifi: WifiHigh,
  battery: BatteryFull,
  devicePhone: DeviceMobile,
  deviceTablet: DeviceTablet,
} satisfies Record<string, AppIcon>;

export type IconName = keyof typeof icons;
```

- Check every name against the installed package. TypeScript fails on a name that doesn't exist;
  pick the closest glyph on phosphoricons.com and keep the registry key.
- **`AiGlyph`** (new, `src/features/mobile/ai-glyph.tsx`) wraps the existing hollow-diamond
  `AiIcon` from `src/components/ai/provenance.tsx` so it takes `IconProps` (`size`, `weight`,
  `className`). With `weight="fill"`, fill the diamond with `currentColor`. It's the **only**
  icon that means AI.
- **Banned glyphs:** `Sparkle`, `Sparkles*`, `MagicWand`, `Robot`, `Brain`, `Lightning` used to
  mean AI (it means "quick sign-in" only), and any `*Duotone` weight.

### 3.4 Weight and size rules

| Where                                  | Size                                             | Weight                                                  | Colour                           |
| -------------------------------------- | ------------------------------------------------ | ------------------------------------------------------- | -------------------------------- |
| Tab bar, inactive                      | 26                                               | `regular`                                               | `text-ink-500`                   |
| Tab bar, active                        | 26                                               | `fill`                                                  | `text-accent`                    |
| Nav bar buttons (back, bell, overflow) | 24                                               | `regular`                                               | `text-ink-900`                   |
| Icon inside a soft tile                | 50% of the tile (tile 40 → 20, 48 → 24, 56 → 28) | `regular`                                               | tile colour (`icon-soft`)        |
| Inline with text (meta lines, chips)   | 16                                               | `regular`                                               | inherits                         |
| Inside buttons                         | 20 (`md`), 18 (`sm`)                             | `bold` only on the white hero pill; otherwise `regular` | inherits                         |
| Row chevron                            | 18                                               | `bold`                                                  | `text-ink-400`                   |
| Hero watermark                         | 112                                              | `regular`                                               | `text-on-accent` at `opacity-10` |

Never set `strokeWidth`. Phosphor uses weights. Decorative icons get `aria-hidden`, and an icon
button gets an `aria-label`.

### 3.5 Migration table (lucide → registry key)

`House→home`, `CalendarDays→visits/visit`, `HeartPulse→care`, `MessageCircle→messages`,
`UserRound/CircleUserRound→me`, `Users→patients`, `Stethoscope→clinical/discipline`,
`LayoutGrid→work`, `MessageCircleQuestion→ask`, `Target→progress/goal`, `Bell→bell`,
`ChevronRight→next`, `ChevronLeft/ArrowLeft→back`, `ChevronDown→down`, `X→close`, `Clock→time`,
`RefreshCw→change`, `FileText→document`, `FileSignature→note`, `BookOpen→plan`, `Coins→money`,
`ClipboardList→task`, `ListChecks→task`, `AlertTriangle/TriangleAlert→alert`,
`CheckCircle2→done`, `Check→check`, `UserPlus/UserRoundPlus→newPatient`, `CalendarPlus→book`,
`CalendarCheck→confirmed`, `CalendarClock→visits`, `Mic→mic`, `Star→rate`, `Search→search`,
`Send→send`, `Paperclip→attach`, `LogOut→signOut`, `Sunrise→briefing`, `Zap→quick`,
`Loader2→spinner` (add `animate-spin motion-reduce:animate-none`), `Signal/Wifi/BatteryFull` →
device chrome, `Smartphone/Tablet` → `devicePhone/deviceTablet`, `AiIcon` → `ask`. Anything
missing from the table goes into the registry under a plain-English key.

---

## 4. Foundations

### 4.1 The device

- Lay the phone out at **390×844** (the size `CLAUDE.design.md` §11 already names), not 430×932.
  `PhoneFrame` phone container: `md:w-[412px] md:h-[866px]` (390×844 plus the 11px bezel).
  Smaller layout pixels mean less zoom, so text is larger on screen.
- Recalculate the `zoom` steps in `globals.css`: for a window height `h`,
  `zoom = min(1, (h − 80) / 866)`, in 0.05 steps, each step starting at the height where it first
  fits. Show the formula in the comment. The step list stays as plain media queries.
- The tablet stays as it is (the landscape device with the side rail).
- Desktop pages are drawn at a 90% root size from 1024px up. That is lifted while an app is on
  screen (`:root:has([data-app])`), so app type isn't shrunk twice. The person's `data-text` size
  still applies.

### 4.2 Grid and spacing (one scale)

| Token (Tailwind)       | Value | Use                                                              |
| ---------------------- | ----- | ---------------------------------------------------------------- |
| `px-4`                 | 16    | Page gutter. Every screen, every app.                            |
| `gap-3`                | 12    | Between siblings inside a section (cards, tiles, list + footer). |
| `gap-2`                | 8     | Between a section heading and its content.                       |
| `gap-8`                | 32    | Between sections on a page.                                      |
| `p-4`                  | 16    | Card padding. The hero card is `p-5`.                            |
| `px-4 py-3`            | 16/12 | List row padding (min height 56, `min-h-14`).                    |
| `pb-6` + tab bar space | —     | Bottom of a tab page. The shell adds the tab bar's height.       |

Rules:

- **No outer margins on shared components.** Remove every `mb-3`/`mt-5` from the components in
  §5. Spacing comes from `AppPage` and `AppSection` only.
- **No ad-hoc gaps.** Inside the phone, only `gap-1`, `gap-2`, `gap-3`, `gap-4` and `gap-8` (and
  the matching `space-y`/`p`) are used. Remove `gap-2.5`, `p-2.5`, `p-3.5`, `mt-1.5` and similar
  in the files you touch.
- The content column on the phone is 358px wide (390 − 32).

### 4.3 Type (app scale)

Add these size tokens once to the base `@theme` in `globals.css`, with the same
`data-text="large|larger"` scaling the existing sizes get. They're the only new tokens.

| Token / utility                                                          | Size/line | Weight  | Use                                                                   |
| ------------------------------------------------------------------------ | --------- | ------- | --------------------------------------------------------------------- |
| `type-app-hero` (existing)                                               | 32/36     | 700     | Landing greeting only                                                 |
| `type-app-large` (new, uses `--text-app-page`, change it to 1.75rem/1.2) | 28/34     | 700     | Large title of a tab or pushed screen                                 |
| `text-app-figure` (existing)                                             | 28/31     | 700     | Hero time, big figures                                                |
| `type-app-title` (existing)                                              | 20/26     | 700     | Section headings, sheet titles, card titles that lead                 |
| `type-app-nav` (new `--text-app-nav: 1.0625rem`, line 1.3)               | 17/22     | 600     | Compact nav-bar title (after scrolling)                               |
| `type-app-row` (new `--text-app-row: 1rem`, line 1.375)                  | 16/22     | 600     | List row titles, card titles (replaces `type-app-card`)               |
| `text-app-body` (new `--text-app-body: 0.9375rem`, line 1.47)            | 15/22     | 400     | Paragraphs, form values, chat text                                    |
| `text-body` (existing)                                                   | 14/20     | 400     | Row subtitles, secondary lines (`text-ink-500`)                       |
| `text-small` (existing)                                                  | 13/18     | 500     | Meta, chips, segmented labels                                         |
| `text-caption` (existing)                                                | 12/16     | 500–600 | Tab labels, timestamps, count badges. **Smallest size in the phone.** |

- Remove `type-app-card`. It becomes `type-app-row`, with a one-line alias kept until every use
  has moved, then deleted.
- **Banned inside the phone:** `text-label` (11px), `text-[10px]`, `text-[11px]`, any `text-[…]`,
  `type-display`, `label-caps` and `uppercase`. Eyebrows are sentence case `text-small
text-ink-500`.
- Numbers use `tabular-nums` (already global). Amounts are right-aligned.

### 4.4 Surfaces, radius and elevation (unchanged values, fixed usage)

| Thing              | Classes                                                                            |
| ------------------ | ---------------------------------------------------------------------------------- |
| Page               | `bg-page`                                                                          |
| Card / list group  | `rounded-card bg-surface border border-border/60 shadow-lift`                      |
| Hero               | `rounded-card bg-accent-fill text-on-accent shadow-lift` (no border)               |
| Inner well         | `rounded-control bg-sunken` (inside a card) or `bg-on-accent/10` (inside the hero) |
| Sheet              | `rounded-t-sheet bg-raised shadow-overlay`                                         |
| Pushed screen      | `bg-page`, full height, no radius                                                  |
| Nav bar (scrolled) | `bg-page border-b border-border` (solid, **no blur**)                              |
| Tab bar            | `bg-surface border-t border-border` (solid)                                        |
| Pills / chips      | `rounded-full`                                                                     |
| Tiles              | `rounded-control`                                                                  |

The card style is set **in the component**, not by the `[data-app]` CSS overrides (§10).

### 4.5 Motion

| Interaction                  | Animation                                                                           | Duration / ease    |
| ---------------------------- | ----------------------------------------------------------------------------------- | ------------------ |
| Press (buttons, rows, tiles) | `active:scale-[0.98]` (rows: `active:bg-sunken`, no scale)                          | 140ms `--ease-out` |
| Tab change                   | Content fades in, opacity 0→1 plus translateY 4px→0                                 | 220ms              |
| Push screen                  | Slides in from the right (translateX 100%→0); the screen below shifts −20% and dims | 260ms              |
| Pop screen                   | The reverse                                                                         | 220ms              |
| Sheet                        | Slides up from the bottom, scrim fades in                                           | 260ms              |
| Large title → nav title      | Nav title fades in, hairline appears                                                | 140ms              |
| Loading                      | Skeleton pulse; AI drafting uses the existing calm shimmer                          | —                  |

Under `prefers-reduced-motion`, every transform becomes a 1-frame swap or a plain fade. Put the
keyframes in `globals.css` next to the existing `dialog-in`.

### 4.6 Touch

- Minimum target 44×44. Primary buttons are 48 high (`h-12`), list rows at least 56, tab buttons
  at least 56 high.
- Keep 8px between neighbouring targets.
- The keyboard never covers the focused field. In chat, the composer sits above the tab bar.

---

## 5. Component library (rebuild of the shell)

Split `phone-frame.tsx` (1,033 lines) into `src/features/mobile/ui/`, one component (or a small
family) per file, with `index.ts` re-exporting them. Keep `phone-frame.tsx` as the frame only
(`PhoneFrame`, `DeviceSwitch`, `StatusBar`, device context) and re-export the UI from it for one
phase so imports keep working. Then update imports and delete the re-export.

Every icon prop below is `IconName` (a registry key), not a component, so screens can't bring in
icons from elsewhere.

| Component                                      | File                | Purpose and spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppPage`                                      | `page.tsx`          | Tab-page body: `flex flex-col gap-8 px-4 pt-2 pb-6`. Children are `AppSection`s or a single leading block (hero). It's the only owner of page spacing.                                                                                                                                                                                                                                                                                                                                                                                 |
| `AppSection`                                   | `section.tsx`       | Now a **wrapper**: `<section className="flex flex-col gap-2">` + header row (`type-app-title`, optional `subtitle` `text-body text-ink-500`, optional `action` on the right: `SeeAll` link or `CountPill`) + `<div className="flex flex-col gap-3">{children}</div>`. `title` can be omitted for a group without a heading.                                                                                                                                                                                                            |
| `SeeAll`                                       | `section.tsx`       | `text-small font-semibold text-accent` button, "See all" + `next` icon 16. 44px hit area.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `CountPill`                                    | `section.tsx`       | Existing component. `h-8 rounded-full bg-accent-tint text-accent text-small font-semibold px-3`.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `AppLandingHeader`                             | `header.tsx`        | The current `AppHeader variant="landing"` (brand row, bell, avatar, date, two-line greeting, hills). Padding `px-4 pt-3 pb-5`. Status bar space comes from the shell, not `pt-14`.                                                                                                                                                                                                                                                                                                                                                     |
| `AppLargeTitle`                                | `header.tsx`        | The current `AppHeader variant="plain"`: optional eyebrow (`text-small text-ink-500`), title `type-app-large`, `aside` on the right (one 44px icon button or the avatar). `px-4 pt-3 pb-4`. Puts a sentinel at its bottom for `AppNavBar`.                                                                                                                                                                                                                                                                                             |
| `AppNavBar`                                    | `nav-bar.tsx`       | 52px bar at the top of the scroll area, sticky. Left: back button (44, `back` icon) on pushed screens. Centre: `type-app-nav` title, **hidden until the large title scrolls away** (IntersectionObserver on the sentinel). Right: up to 2 icon buttons. Solid `bg-page`; the hairline shows only once scrolled.                                                                                                                                                                                                                        |
| `AppScreen`                                    | `screen.tsx`        | A pushed full screen opened through the existing `ctx.open()` overlay: `absolute inset-0 z-30 flex flex-col bg-page` + push animation. Contains `AppNavBar` (always shows its back button) + scroll area with `AppLargeTitle` + `AppPage`. Optional sticky `footer` (`border-t bg-surface px-4 py-3`, buttons `h-12` full width). Escape and back call `onClose`. Focus moves to the title when it opens and returns to the trigger when it closes.                                                                                    |
| `AppSheet`                                     | `sheet.tsx`         | Keep it, but for **short** content only (§6.3). Add `size: "auto" \| "large"`: `auto` grows to fit up to 60%, `large` is 92%. The grab handle stays. The title is `type-app-title`, and the footer buttons are `h-12 rounded-full` with the primary last (on the right). Focus trap and Escape as today.                                                                                                                                                                                                                               |
| `AppHeroCard`                                  | `hero.tsx`          | Keep the API and layout. Padding `p-5`, label row `type-app-row`, chip `h-8 text-small`, watermark 112 at `opacity-10` bottom-right, footer separated by `border-on-accent/25`. Exports `HeroIconButton` (48 round, `bg-on-accent/15`) and `HeroPillButton` (`h-12 rounded-full bg-surface text-accent px-5 font-semibold`) as components, not class strings.                                                                                                                                                                          |
| `AppQuickActions`                              | `quick-actions.tsx` | **New.** A row of 3–4 equal actions: each is a 56 soft tile (tone from `kindTone`) over a `text-small font-semibold text-ink-900` label, centred, no card behind. `grid grid-cols-4 gap-3` (3 actions → `grid-cols-3`). It replaces the staff shortcut cards, the therapist booking-agent card and the patient Home's secondary links.                                                                                                                                                                                                 |
| `AppStatTiles`                                 | `stat-tiles.tsx`    | Keep 3-up, but **stacked layout only**: tile 40 at the top, value `text-app-figure` below it, label `text-small text-ink-700`. Card `p-4`. No container-query row/column switch. Values never wrap (`whitespace-nowrap`). A long value (`$608.79`) steps down to `type-app-title` when it has 7 or more characters. A tile with `onClick` is a button; one without is a `div`.                                                                                                                                                         |
| `AppList` + `AppRow`                           | `list.tsx`          | Rename `AppListCard` → `AppList` (keep an alias for one phase). Row: `min-h-14 px-4 py-3 gap-3`, leading = `IconBadge` 40 **or** avatar 40 **or** small `DateTile`, title `type-app-row text-ink-900` (one line, truncate, or `lines={2}`), subtitle `text-body text-ink-500` (one line, truncate), `meta` right `text-small text-ink-700`, then `status` (one `Tag`), then chevron. The divider is inset to start under the title (`before:` hairline at `left-[68px]`). The whole row is the button; nested buttons are not allowed. |
| `AppCard`                                      | `card.tsx`          | For a self-contained object only. `p-4`, optional header (`type-app-row` title + `text-body` subtitle + `action`), no outer margin.                                                                                                                                                                                                                                                                                                                                                                                                    |
| `AppFeatureCard`                               | `feature-card.tsx`  | Keep it, for the patient "Ask Medisense" card and the therapist AI inbox only. The leading tile is 48, the title `type-app-row`, the subtitle `text-body`, and the split footer rows are 48 high.                                                                                                                                                                                                                                                                                                                                      |
| `AppSegmented`                                 | `segmented.tsx`     | **New**, replaces `Segments` in `patient-portal.tsx` and the staff and therapist filters. At most **4** options, equal widths, never scrolls: `grid auto-cols-fr grid-flow-col h-10 rounded-full bg-sunken p-1`, selected thumb `bg-surface shadow-lift rounded-full text-ink-900`, others `text-ink-700`, label `text-small font-semibold`, optional count after the label. `role="tablist"`, arrow keys move. More than 4 options means it should be a menu (§6.4).                                                                  |
| `AppChips`                                     | `chips.tsx`         | **New**, replaces `Pills` (one answer in a form, ≤ 7, wraps, `role="radiogroup"`). Chip `h-10 px-4 rounded-full border border-border-strong text-small`; selected `bg-accent-tint text-accent border-transparent font-semibold`.                                                                                                                                                                                                                                                                                                       |
| `AppSearchField`                               | `search.tsx`        | **New**: `h-12 rounded-full bg-surface border border-border/60 shadow-lift px-4`, leading `search` icon 20 `text-ink-500`, input `text-app-body`, clear button when it has a value.                                                                                                                                                                                                                                                                                                                                                    |
| `AppFacts`                                     | `facts.tsx`         | **New**, replaces both `Facts`: a `dl` inside an `AppList`-styled group, each row `min-h-12 px-4`, label `text-body text-ink-500` on the left, value `text-body font-medium text-ink-900` right-aligned.                                                                                                                                                                                                                                                                                                                               |
| `AppProgress`                                  | `progress.tsx`      | **New**: `h-2 rounded-full bg-accent-tint` track, `bg-accent-fill` fill, optional label row above (`text-small`: name left, `n%` right). `role="progressbar"` with its values.                                                                                                                                                                                                                                                                                                                                                         |
| `AppButton`                                    | `button.tsx`        | A thin wrapper over `Button` with `shape="pill"`: `primary` (`h-12`), `secondary`, `ghost`, `danger`, `size="md" \| "sm"` (48/36). Full width by default inside sheets and screen footers.                                                                                                                                                                                                                                                                                                                                             |
| `AppEmpty`                                     | `empty.tsx`         | Keep it. Tile 48 (`compact` 40), title `type-app-row`, body `text-body text-ink-700`, one action. No outer margin.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `AppSkeleton`                                  | `skeleton.tsx`      | **New** helpers: `SkeletonHero`, `SkeletonList rows={n}`, `SkeletonTiles`, matching the real sizes so nothing jumps when data arrives.                                                                                                                                                                                                                                                                                                                                                                                                 |
| `DateTile`                                     | `date-tile.tsx`     | Keep it. Sizes: `lg` (76, hero), `sm` (48, rows). The `sm` tile drops the weekday and shows the day number plus the month.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `IconBadge`                                    | `icon-badge.tsx`    | Keep the soft tile, `kindTone` and `badgeTones`. Takes `icon: IconName`, sizes 40/48/56 only.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ChatBubble`, `ChatComposer`, `ChatDayDivider` | `chat.tsx`          | **New**, shared by `chat-overlay.tsx` and the staff Ask chat. Incoming: `bg-surface border border-border/60 rounded-card rounded-bl-tag`. Outgoing: `bg-accent-fill text-on-accent rounded-card rounded-br-tag`. Max width 80%, text `text-app-body`, time `text-caption` under the group, not each bubble. Composer: `rounded-full bg-surface border h-12` field + 48 round send button (`bg-accent-fill text-on-accent`, `send` icon `fill`).                                                                                        |
| `AppTabBar`                                    | `tab-bar.tsx`       | Move `SectionButton` here, per §6.1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `AppWebView`                                   | `web-view.tsx`      | Keep it, and use `AppNavBar` (back + title) as its header.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `MessageBanner`                                | `banner.tsx`        | Moved from `client-app.tsx`. In-app notification: `rounded-card bg-surface shadow-overlay`, avatar 40, two lines, slides down from under the status bar. Tap opens the chat; it closes on its own after 5s (paused while focused).                                                                                                                                                                                                                                                                                                     |

Use `Tag` from `src/components/ui/tag.tsx` everywhere for the one primary status per row. Delete
the local `Tag`, `Segments`, `Pills`, `Row` and `Facts` in `patient-portal.tsx` and the `Facts`
in `therapist-app.tsx` once their uses have moved.

---

## 6. Navigation model

### 6.1 Tab bar

- At most **5 tabs** in every app. Labels: one word where possible, `text-caption`.
- Bar: `bg-surface border-t border-border`, buttons `min-h-14`, flex 1 each. The home indicator
  sits below on the drawn phone, and the safe-area inset below on a real phone.
- Active: icon `fill` `text-accent` inside a `h-8 w-14 rounded-full bg-accent-tint` pill, label
  `font-semibold text-accent`. Inactive: icon `regular` `text-ink-500`, label `font-medium
text-ink-500`. No `fill-accent/15` trick.
- Badges: the existing `CountBadge`, set at the top-right of the icon. Minimum `text-caption`, so
  the badge grows to `h-5 min-w-5`.
- The tablet rail uses the same button (vertical), as today.

| App       | Tabs (ids unchanged)                              | Reached from the landing header                         |
| --------- | ------------------------------------------------- | ------------------------------------------------------- |
| Patient   | Home · Visits · My care · Messages · Me           | Bell → Messages                                         |
| Therapist | Today · Schedule · Patients · Clinical · Messages | Bell → Tasks, avatar → Me (as today)                    |
| Staff     | Home · Schedule · Ask · Messages · Work           | Avatar → Me (**moved out of the bar**), bell → Messages |
| Family    | Home · Visits · Progress · Messages · More        | Bell → Messages                                         |

Staff: the tab id `messages` keeps its id, and only the label "Chat" becomes "Messages". With the
AI switch off, the "Ask" tab keeps today's behaviour (it becomes "Booking"). Me keeps the id `me`
and still renders when `tab === "me"`; it's just not in the bar, the same as the therapist app's
Tasks and Me.

### 6.2 Headers

- **Landing tab** (patient Home, therapist Today, staff Home, family Home): `AppLandingHeader`.
- **Every other tab:** `AppLargeTitle` + a sticky `AppNavBar` that shows the compact title after
  scrolling.
- **Pushed screen:** `AppNavBar` with back, then `AppLargeTitle` (or, for a person or record, the
  record header from §8.3).

### 6.3 Push or sheet?

| Opens as a **pushed screen** (`AppScreen`)                                                                                                 | Opens as a **sheet** (`AppSheet`)                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reading or working on a record or document; content taller than 60%; contains its own lists or sheets                                      | One decision or a short form (≤ 5 fields): confirm, cancel or change a visit, rate, quick sign-in, report a concern, upload, save, request details, measure/goal/observe entry, task update, reply to a request, booking agent, follow-ups |
| Therapist: `VisitSheet` → **Visit screen**, `NoteSheet` → **Note screen**, `PatientScreen` (already full-screen, move it onto `AppScreen`) | Patient: `BookingSheet`, cancel/change, `ActivitySheet`, `ClarifySheet`, `CoachSheet`, `ChatSheet` (Ask Medisense stays a large sheet), `ConcernSheet`, `FollowUps`, all Me edit sheets                                                    |
| Patient: `VisitSheet` → **Visit screen**; Me sub-views → screens (§6.4)                                                                    | Staff: `VisitSheet` (short), quick book                                                                                                                                                                                                    |
| Staff: the Ask chats stay in their tab; `AppWebView` stays as it is (already a pushed screen)                                              | Family: `ChangePanel`                                                                                                                                                                                                                      |

A sheet never opens another sheet. If a sheet needs a second step, the step replaces the sheet's
content (with a back button in the sheet header), or the first container becomes a screen.

Only the container changes. Keep the component's body, state, API calls and audit writes, and
rename it `…Screen` when it moves.

### 6.4 Interaction changes allowed by this plan

1. Patient **Me**: the 5-pill scroller becomes a menu. Me shows a profile header and one `AppList`
   with rows Profile, Funding and team, Documents, Payments and Referrals (each with its kind
   tile and its count as `meta` or a badge), then a second `AppList` with Settings-type rows
   (if any) and Sign out. Each row pushes an `AppScreen` that renders the existing `ProfileView`
   / `FundingView` / … unchanged. `initialView` (deep link into Me) pushes that screen on mount.
2. Patient **Visits**: the 4 pills become `AppSegmented` with 3 options (Upcoming · Past ·
   Requests). "Cancelled" stays in Past, with its `Tag`, sorted newest first. If merging lists is
   too risky, keep 4 options in `AppSegmented` (it allows 4).
3. Long sheets → screens, as listed in §6.3.
4. Staff tab bar 6 → 5 (§6.1).

Nothing else changes in behaviour.

---

## 7. Layout recipes

Every screen is built from one of these five recipes. When you meet something new, pick the
closest recipe; don't invent a new one.

### 7.1 Landing (Home / Today)

```
┌ status bar ───────────────────────────┐
│ [mark] Medisense           (bell) (ME)│  brand row
│ Monday, 30 November                   │  text-body ink-500
│ Good morning,                         │  type-app-hero
│ Sarah                     ~~hills~~   │  text-accent
├───────────────────────────────────────┤
│ ███ HERO: the next thing ███████████  │  AppHeroCard
│                                       │  gap-8
│ (tile) (tile) (tile) (tile)           │  AppQuickActions or AppStatTiles (one, not both)
│                                       │  gap-8
│ Needs you              3 items ›      │  AppSection + CountPill
│ ┌───────────────────────────────────┐ │
│ │ ▢ row                       Tag › │ │  AppList, max 4 rows
│ │ ▢ row                           › │ │
│ └───────────────────────────────────┘ │
│                                       │  gap-8
│ Second section (optional)  See all ›  │  at most two more sections
└───────────────────────────────────────┘
```

Rules: one hero, then **either** quick actions **or** stat tiles (the patient Home is the one
exception, because the reference has both), then "Needs you", then at most two sections of no
more than 4 rows each, each with "See all" leading to its tab. A landing tab is no longer than
about 2.5 screen heights.

### 7.2 List tab (Visits, Schedule, Patients, Messages, Tasks)

```
│ Eyebrow (count or date)               │
│ Large title                     (+)   │  AppLargeTitle, one action
│ [ Segmented ][ control ][ here ]      │  optional, ≤ 4
│ ( search field )                      │  optional
│ Section label (e.g. Today)            │
│ ┌ AppList ──────────────────────────┐ │
│ │ row … Tag ›                       │ │
│ └───────────────────────────────────┘ │
```

Group by time ("Today", "Tomorrow", "This week", "Later") or by state, never one flat list of 30.

### 7.3 Record screen (pushed)

```
│ ‹ Back        Oliver Grant      (⋯)   │  AppNavBar (title shows on scroll)
│ (AVATAR 64) Oliver Grant              │  record header
│ OT · Visit 3 of 6 · Kedron  [Tag]     │  meta line + one status Tag
│ [ Primary action ] [ ○ ] [ ○ ]        │  one primary pill + up to 2 round secondary
│ Section …                             │
│ ┌ AppFacts / AppList / AiDraft ─────┐ │
│ └───────────────────────────────────┘ │
├───────────────────────────────────────┤
│ [        Sticky primary action      ] │  optional footer (when the action is the point)
```

### 7.4 Sheet (decision)

```
│              ───                      │  grab handle
│ Title                           ( × ) │  type-app-title
│ One sentence of context.              │  text-body ink-700
│ Fields / chips / choice list          │
├───────────────────────────────────────┤
│ [ Secondary ]        [ Primary     ]  │  h-12 pills, primary on the right
```

### 7.5 Chat

```
│ ‹  (AV) Sarah Thompson · OT     (📞)   │  AppNavBar with avatar + name + role
│            Today                      │  ChatDayDivider
│ ┌──────────────┐                      │
│ │ incoming     │                      │
│ └──────────────┘ 9:41 am              │
│                ┌────────────────────┐ │
│                │ outgoing           │ │
│                └────────────────────┘ │
│ (+) ( Message…                ) (➤)   │  ChatComposer
```

---

## 8. Shared screen parts

### 8.1 Landing header

- Order: brand row (`BrandMark` + "Medisense" `text-app-brand font-bold`, bell 44, avatar
  `ProfileButton` 48 with a presence dot), then the date line, then the greeting (two lines,
  name in `text-accent`), and an optional single line under it (staff roles).
- The hills (`AppHeaderArt`) stay exactly as they are, behind the greeting only.
- Total height above the hero: no more than 190px at layout size (it's about 230 today).

### 8.2 Hero card content per app

| App       | Label (icon)                  | Body                                                                                                                                                                         | Footer                                                                                                        |
| --------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Patient   | Your next visit (`visit`)     | `DateTile lg` │ time `text-app-figure` with `time` icon, discipline with `discipline` icon, "Visit 2 of 6"                                                                   | Clinician avatar 44 + name + "Your clinician", `HeroIconButton` message, `HeroPillButton` "Change" (`change`) |
| Therapist | Next visit (`visit`)          | Patient avatar 56 + name `type-app-title` + discipline · series; the time row ("9:30 – 10:30 am", `time` icon)                                                               | `HeroIconButton` message (if there's a conversation), `HeroPillButton` "Open briefing" / "Continue visit"     |
| Staff     | Today's briefing (`briefing`) | Headline `type-app-title`; then a 2×2 grid of the **top 4** briefing figures (`bg-on-accent/10 rounded-control p-3`, figure `text-app-figure`, label `text-small`, tone dot) | "See all 6" `HeroPillButton` when there are more than 4 → opens the full briefing list in a sheet             |
| Family    | Next visit (`visit`)          | Same as the patient's                                                                                                                                                        | Same as the patient's, "Change" opens `ChangePanel`                                                           |

The empty state, when there's no next visit, is an `AppCard` with the `done` tile 40 and one
line. It sits in the hero's place, with no blank gap.

### 8.3 Record header (pushed screens about a person)

Avatar 64, name `type-app-large`, meta line `text-body text-ink-500` (age · suburb · funding ·
`font-mono` MRN), one status `Tag`, then an action row: one `AppButton primary sm` + up to two
48 round secondary buttons (message, call). It's a flat block on `bg-page`, not a card.

---

## 9. Screen by screen

The order inside each screen is the spec. "→" means "becomes". Keep every existing data binding;
only the container and order change.

### 9.1 Patient app (`client-app.tsx`, `patient-home.tsx`, `patient-portal.tsx`, `enhance-patient.tsx`, `patient-progress.tsx`, `patient-panels.tsx`, `client-visits.tsx`)

**Sign-in / welcome**

```
│ [mark] Medisense                      │
│ ┌ photo (WelcomeHero) ──────────────┐ │  rounded-card, 4:3, no floating pill on it
│ └───────────────────────────────────┘ │
│ Your care, in one place               │  type-app-large
│ ▢ Your visits  ▢ Messages  ▢ Progress │  3 soft tiles 40 + label, one row
│ ( email )                             │
│ ( password )                          │  SignInForm, inputs h-12 rounded-control
│ [          Sign in           ]        │  AppButton primary
│        ⚡ Quick sign-in ▾              │  QuickSignInButton (existing)
│ ┌ New to Medisense? ─────────── › ┐   │  AppList row, referral tile, opens referral
```

**Home** follows the reference one to one:

1. `AppLandingHeader` (bell → Messages with the unread count, avatar → Me).
2. Hero: next visit (§8.2). If discharged → `AppCard` "Your care has finished". If nothing is
   booked → `AppEmpty compact`.
3. `PatientAiHome` → `AppFeatureCard` (`ask` tile, "Ask Medisense", actions "Report a concern"
   (alert) · "My follow-ups" (task, count)). With AI off → the same card as "Book or change a
   visit" with the `book` tile. Caregiver banners go **above** the hero, as an `AppList` with one
   row.
4. `PortalHomeCards` → `AppStatTiles`: Visits (visit/blue), New files (document/blue), To pay
   (money/violet).
5. `AppSection` "For you today", subtitle "Needs your attention", action `CountPill` "{n} items"
   → `AppList` of the needs (referral info, plan to acknowledge, visit to confirm, visits to rate
   with the amber `rate` tile, all in **one** list, ordered by urgency). Max 4 rows; the pill
   opens the full list in a large sheet. Done state: `Tag tone="healthy"` "All done" in the action
   slot and no list.
6. `AppSection` "Your care team" → `AppList` rows: avatar 40, name, "Your occupational
   therapist", trailing round `messages` icon in `text-accent` (or the unread badge).
7. One-row `AppList`: `visit` tile, "{n} more visits booked", meta "after Wed, 2 Dec", chevron →
   Visits tab.
8. `Journey` (a service waiting for its first visit) → `AppSection` "Getting started" + an
   `AppCard` holding the vertical timeline. Steps: 24px dot (done = `bg-accent-fill` with a
   `check` icon, current = accent ring, next = `border-border-strong`), title `type-app-row`,
   date `text-small`.

**Visits**

```
│ 5 upcoming                            │
│ Visits                          (+)   │  (+) = book, opens BookingSheet
│ [ Upcoming | Past | Requests ]        │  AppSegmented
│ ███ next visit hero (Upcoming only) ███│
│ This week                             │
│ ┌ [2 DEC] 4:00 pm · OT          Tag › ┐│  AppRow with DateTile sm, subtitle = clinician
│ └─────────────────────────────────────┘│
│ Later                                 │
```

The row opens the **Visit screen** (pushed): record header pattern with the `DateTile lg`, the
time, the place or video, the clinician, `AppFacts` (series, funding, address), actions
"Change" (sheet), "Cancel" (danger ghost, sheet with confirmation), check-in (`CheckinButton`),
and a "Message clinician" secondary.

**My care**

```
│ My care                               │
│ [ My plan ² | Check-in | Progress ]   │  AppSegmented, counts as today
```

- My plan: one `AppCard` per plan, with the `plan` tile 48, title, version and date, and a short
  summary (3 lines with "Read more" → plan screen). Primary `AppButton` "Read and acknowledge"
  when it isn't acknowledged; otherwise a `Tag tone="healthy"` "Acknowledged". Goals inside:
  `AppProgress` per goal. Home activities → `AppList` with check rows (`rounded-full` 24 tick,
  `bg-accent-fill` with `check` when done).
- Check-in: `CheckIn` questionnaire as an `AppCard`, with one question per step and `AppChips`
  answers. Primary at the bottom.
- Progress: `patient-progress.tsx` charts in `AppCard`s (chart colours unchanged, title
  `type-app-row`, one sentence of interpretation under it in `text-body text-ink-700`);
  `PatientCareAi` and `CoachSheet` keep `AiDraft`/`AiMark` exactly.

**Messages**

- `AppLargeTitle` "Messages", eyebrow "Your care team".
- Team strip → **removed as a carousel.** The care team goes into the conversation list. A team
  member without a conversation shows as a row with subtitle "Start a conversation", which opens
  the same chat (as today's Message button does).
- `ConversationList` → `AppList`: avatar 48, name `type-app-row`, last message `text-body
text-ink-500` one line, time as `meta`, unread → `CountBadge` in the trailing slot and the
  name and time in `font-bold`.
- Chat (`chat-overlay.tsx`) → recipe §7.5 with `ChatBubble`/`ChatComposer`.

**Me**

```
│ (AVATAR 72)  Harper Lee               │  record header without actions
│ MSR-04092026-0001 · [Active]          │  font-mono outline tag + status Tag
│ ┌ AppList ──────────────────────────┐ │
│ │ ▢ Profile                    1  › │ │  user / ink
│ │ ▢ Funding and team              › │ │  wallet / violet
│ │ ▢ Documents                  2  › │ │  document / blue
│ │ ▢ Payments              $608.79 › │ │  money / violet (meta = amount due)
│ │ ▢ Referrals                     › │ │  referral / orange
│ └───────────────────────────────────┘ │
│ ┌ AppList ──────────────────────────┐ │
│ │ ↪ Sign out                        │ │  text-over, no chevron
│ └───────────────────────────────────┘ │
```

Each row pushes an `AppScreen` titled as the row, containing today's view component. Inside
those views: lists → `AppList`/`AppRow`; amounts right-aligned in `meta`; edit actions open the
existing sheets; `ProfileView` field groups → `AppFacts` with an edit button (`edit` icon 44) in
the section action.

**Overlays**: `MessageBanner` → §5 `MessageBanner`. Referral overlay
(`app-referral.tsx`), pending referral and sent card: each step is an `AppScreen` with a step
counter eyebrow ("Step 2 of 4"), `AppProgress` under the nav bar, fields at `h-12`, and a sticky
footer with Back / Continue. In-app assessment (`app-assessment.tsx`): the same pattern.

### 9.2 Therapist app (`therapist-app.tsx`, `enhance-therapist.tsx`)

**Today** (ten blocks become six)

1. `AppLandingHeader` (bell → Tasks with the overdue count, avatar → Me).
2. Hero: next visit (§8.2). When none: `AppCard` "All of today's visits are done" (`done` tile,
   healthy).
3. `AppStatTiles`: **Visits** "{done}/{total}" (`visit`; this replaces the separate "visits done
   today" line), **Notes to write** (`note`/orange; tap → scrolls to "Needs you"), **Tasks**
   ("{n}", label "3 late" in amber when late; tap → Tasks).
4. `AppSection` "Needs you" + `CountPill`. One `AppList` merging, in this order:
   `TherapistAiInbox` items as **one** row ("AI prepared {n} drafts", `ask` tile, subtitle "AI
   draft · needs your approval", opens the existing `InboxSheet`), notes to write (avatar, "Note
   due" `Tag tone="over"`, opens the **Note screen**), "Did this visit happen?" rows (`Tag
tone="watch"`, open the Visit screen), new patient requests (`newPatient` tile, "Reply"
   `Tag`-styled outline chip, opens `RequestSheet`). Max 5 rows, then "See all" → a pushed
   "Needs you" screen with the full grouped list.
5. `AppSection` "Today" + `SeeAll` → Schedule: the compact timeline (§ below), today's visits
   only.
6. `AppQuickActions` (3): Book (`book`, opens the booking-agent sheet), New note (`note`, opens
   the note screen for the first note due, or is disabled with a reason), Patients (`patients` →
   tab).

"Coming up" moves off Today (it's on Schedule). Without AI, the inbox row and AI labels hide
through `data-ai-only` as today.

**Timeline row** (Today + Schedule): no separate card per visit. One `AppList` per day; each row
= time column (`text-body font-semibold`, 64 wide, end time `text-small text-ink-500` below) ·
4px left status bar in the tag tone's `-dot` colour · avatar 40 · name + "OT · until 10:30 am" ·
`Tag`. It replaces the dot-and-line `Timeline`.

**Schedule**

```
│ November 2026                         │  eyebrow
│ My schedule                    (today)│  aside: "Today" chip button
│ ‹ M30 T1 W2 T3 F4 S5 S6 ›             │  week strip: 7 equal day cells, 44×56,
│                                       │  selected = bg-accent-fill text-on-accent rounded-control,
│                                       │  today = accent dot under the number, days with visits = small ink dot
│ Monday 30 Nov · 5 visits              │  section label
│ ┌ timeline rows ────────────────────┐ │
```

Swiping the strip isn't needed; ‹ › change the week. Keep the existing date state.

**Patients**

- Eyebrow "{n} on your caseload", title "Patients", `AppSearchField`, `AppSegmented` filter if one
  exists today. List grouped A–Z only when there are more than 12; otherwise ordered by the next
  visit. Row: avatar 40, name, "NDIS · Kedron", `Tag` (primary status), chevron.
- **Patient screen** (`PatientScreen` → `AppScreen`): record header (§8.3) with actions "Start
  visit" / "Message" / "Call". Then `AppSegmented` (Overview · Goals · Notes · AI, at most 4;
  keep the existing sections and map them to these four). Goals: `GoalCard` → `AppCard` with
  `AppProgress`, last measure, and a "Record" secondary that opens `MeasureSheet`.
  `GoalSheet`/`ObserveSheet` stay sheets.

**Clinical** → `AppLargeTitle` "Clinical", then `AppSection`s grouping the portal links
(e.g. "Records", "Plans and reports", "Team"), each an `AppList` with kind tiles that opens
`AppWebView`. No grid of cards.

**Tasks** → title "Tasks", `AppSegmented` (Mine · Team · Done, or the existing filter values up to
4), rows: `task` tile (`alert` tile when overdue), title, "due Tue 1 Dec · Oliver Grant", `Tag
tone="over"` "Overdue" when late. `TaskSheet` stays a sheet.

**Messages** → the same as the patient's.

**Me** → record header (no actions), an `AppList` menu (My details, My pay and hours if present,
Availability, Notifications, Appearance → `ThemeMenu` if already reachable), then the Sign out
list.

**Visit screen** (was `VisitSheet`): record header (patient) with the time and place in the meta
line; `VisitCheckin` block; "Briefing" `AppSection` with `AiDraft` content unchanged; `AppFacts`
(address, funding, series, modality); sticky footer: the primary ("Start visit" / "Check in" /
"Write note", per the current logic).

**Note screen** (was `NoteSheet`): `AppNavBar` "Note · Oliver Grant"; the dictation control (mic
button 64 round, `bg-accent-fill`), the SOAP fields as stacked `AppCard`s, the AI draft in
`surface-draft` + `AiMark` + Accept / Edit / Regenerate exactly as today, Assessment never
AI-drafted; sticky footer "Sign note" (primary) with the blocked-reason line above it when
disabled.

### 9.3 Staff app (`admin-app.tsx`, `admin-agent.tsx`, `agent-ui.tsx`, `booking-agent.tsx`, `staff-inbox.tsx`)

**Home** (seven blocks become five)

1. `AppLandingHeader` + roles line (bell → Messages, avatar → Me).
2. Hero: Today's briefing (§8.2), top 4 figures. Tapping a figure opens `AppWebView` as today.
3. `AppQuickActions` (4): Book new (`newPatient`, `quickBook`), Booking agent (`book`), Ask
   (`ask`), Work agent (`ask`, label "Work agent"). With AI off: only the first two, as
   `grid-cols-2`.
4. `AppSection` "My tasks" + `CountPill` "{n}" → `AppList` (max 4): leading `task` tile (alert tile
   when late), title, "{participant} · due Tue 1 Dec", `Tag tone="over"` "Overdue" when late.
   `SeeAll` → `AppWebView` "/care/operations" as today. **Replaces the hand-built list.**
5. `AppSection` "The practice today" → one `AppCard`:
   - Top row: capacity `Ring` 72 (figure `type-app-title`, label `text-caption`, no
     `type-display`, no `text-[10px]`) + a 2×2 `dl` (Visits today, Active, To assign, Waiting:
     label `text-small text-ink-500`, value `type-app-title`).
   - Divider, then "Visits booked this week": the 5 bars as today, label `text-small`, today in
     `bg-accent`.
   - Footer line `text-small text-ink-700` "20 clinicians · 293 of 351 places" + `Tag` "3 At
     Risk".

**Schedule** → the therapist Schedule pattern (week strip + timeline rows, with the clinician as
the subtitle). `VisitSheet` stays a sheet (it's short).

**Ask** (`AskTab`, `AskIntro`, `AskChat`, `OpsChat`, `Composer`, `Thinking`)

- `AppLargeTitle` "Ask Medisense" with an `AppSegmented` mode switch (Ask · Booking · Work) when
  AI is on.
- Intro: one sentence `text-body text-ink-700`, then the suggestions as an `AppList` (each row:
  `ask` tile, the question as the title, `next` chevron). No chip cloud.
- Conversation: `ChatBubble`s; agent answers keep `AgentAnswer`, `SourcePanel` and
  `ProposalCard` content, and their outer wrapper becomes `AppCard` with `AiMark` at the top.
  `ProposalCard` actions are `AppButton`s ("Approve" primary, "Edit" secondary, "Dismiss" ghost),
  and approval stays an explicit named action.
- `Thinking` → the existing calm shimmer inside an incoming bubble skeleton (`role="status"`).
- `Composer` → `ChatComposer`, sitting above the tab bar.

**Messages** (`MessagesTab`, `staff-inbox.tsx`): title "Messages", `AppSegmented` (All · Staff ·
Clinicians · Patients), conversation `AppList` as in the patient app.

**Work** → like therapist Clinical (`AppSection`s + `AppList` → `AppWebView`).

**Me** → like therapist Me.

### 9.4 Family app (`family-app.tsx`, sample data, keep every figure)

**Home**: landing header "Hi," / first name; hero = next visit (§8.2, "Change" → `ChangePanel`);
`AppStatTiles` (Home activities "{x}/{y}" with the `done` tile, Goals "{n}" with `goal`/green,
Next visit "in 4 days" with `visit`); `AppSection` "Practice at home" → `AppList` of check rows;
`AppSection` "{child}'s goals" → `AppList` with an `AppProgress` under each title.

**Visits**: list tab recipe, `DateTile sm` rows. **Progress**: `AppCard` per goal with
`AppProgress` and the latest note excerpt (`text-body`). **Messages**: as the patient's.
**More**: record header + `AppList` menu.

---

## 10. CSS cleanup (`globals.css`)

When every phone component styles itself (end of Phase 5), delete these overrides from the
`[data-app]` block:

- `[data-app] .type-display { … }`
- `[data-app] .uppercase { … }`
- `[data-app] :where(.rounded-card.bg-surface.border) { box-shadow … }`
- `[data-app] :where(.rounded-card.bg-surface.border-border) { border-color … }`

Keep `[data-app] [data-btn="md"]` only if `Button` is still used directly somewhere in the phone;
otherwise delete it too. Replace the zoom media queries with the recalculated set (§4.1). Add the
new type tokens and utilities (§4.3) and the push/sheet keyframes (§4.5).

Then grep the phone files for leftovers. Each of these should return nothing:

```bash
rg -n "type-display|label-caps|uppercase|text-\[|text-label|lucide-react|strokeWidth|mb-3|gap-2\.5|p-3\.5|backdrop-blur" \
  src/features/mobile src/features/live/{client-app,patient-home,patient-portal,patient-panels,patient-progress,client-visits,therapist-app,admin-app,staff-inbox,chat-overlay,conversations,app-referral,app-assessment,cancel-visit,sign-in-form}.tsx
```

Files shared with desktop screens (`enhance-patient.tsx`, `enhance-therapist.tsx`,
`agent-ui.tsx`, `admin-agent.tsx`, `booking-agent.tsx`): before you change one, run
`rg -l "<ExportName>" src` to see who imports it. Change only the parts that render only in the
phone (or that take an `inApp` prop); leave desktop rendering, and its lucide icons, as they are.

---

## 11. Tablet (landscape device)

- The rail stays. The content area is `@container`.
- At `@3xl` and up, a landing tab uses `grid grid-cols-12 gap-8`: the hero + quick actions + "Needs
  you" in `col-span-7`, and the other sections in `col-span-5`.
- List tabs: list in `col-span-5`, and the selected record shown in `col-span-7` (master–detail)
  **only where the screen is already a pushed screen** (Visit, Patient, Note). Tapping a row
  renders the screen in the right column instead of pushing it. Use `useFrameDevice()`.
- Sheets centre as dialogs (already the case).

---

## 12. States, accessibility and copy

- **Loading:** every tab renders its `AppSkeleton` set at the real sizes (hero, tiles, list rows).
  Never a single `h-64` block.
- **Empty:** `AppEmpty` with one sentence and one action, in place of the block it replaces.
- **Error:** `ErrorNote` with Retry, inside `AppPage`.
- **Live:** the presence dot on the avatar; the staff briefing chip "Live" with a dot. Reserve
  space so updates never shift the layout.
- **Focus:** a visible 2px ring everywhere (the existing token). On push, focus goes to the
  screen title; on pop, back to the row that opened it. Sheets trap focus, and Escape closes the
  top layer.
- **Screen readers:** the tab bar is `nav` with `aria-current`; segmented controls are tablists;
  a row's accessible name is title + subtitle + status; count badges include "unread".
- **AI switch:** with `data-ai="off"`, every AI row, tile and card disappears through
  `data-ai-only`/`<AiOnly>` and leaves no gap (the parent `gap` handles it, which is another
  reason components carry no margins). Labels use `useAiText`.
- **Copy:** Australian English, "patient", "Did not attend", dates `Tue, 1 Dec`, times
  `4:00 pm`, sentence case everywhere.

---

## 13. Work plan

Branch `feat/mobile-layout` from the current branch. One commit per phase, Conventional Commits,
lower case, **no attribution trailers** (`CLAUDE.md`). Run `pnpm check && pnpm build` before each
commit.

| Phase | Commit                                                    | Scope                                                                                                                                                                                                                    |
| ----- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | `feat(mobile): phosphor icon registry and app type scale` | Install Phosphor, `icons.ts`, `AiGlyph`, `IconContext` in `PhoneFrame`, type tokens/utilities, device size 390×844 + zoom steps, motion keyframes.                                                                       |
| 2     | `refactor(mobile): split shell into ui components`        | `src/features/mobile/ui/*` per §5, new components, no outer margins, `AppTabBar` per §6.1, `AppScreen`/`AppNavBar`. Temporary aliases (`AppListCard`, `AppHeader`, `type-app-card`). Screens still compile.              |
| 3     | `feat(mobile): patient app layout`                        | §9.1, including Me menu → screens, Visits segmented, Visit screen, chat parts.                                                                                                                                           |
| 4     | `feat(mobile): therapist app layout`                      | §9.2, including Visit and Note screens, Patient screen on `AppScreen`, timeline rows, week strip.                                                                                                                        |
| 5     | `feat(mobile): staff and family app layout`               | §9.3 and §9.4, staff tab bar 6 → 5.                                                                                                                                                                                      |
| 6     | `chore(mobile): remove app css overrides and aliases`     | §10, delete aliases and local duplicates, final grep.                                                                                                                                                                    |
| 7     | `docs(design): record mobile layout rules`                | Update `CLAUDE.design.md` §11 "Mobile apps" with: Phosphor inside the phone, the app type scale, parent-owned spacing, push vs sheet, ≤ 5 tabs, ≤ 4 segments. Mark `mobile-redesign-plan.md` as superseded by this file. |

Files touched (inside the phone):

```
src/features/mobile/phone-frame.tsx      frame only after Phase 2
src/features/mobile/ui/*                 new shared components
src/features/mobile/icons.ts             new
src/features/mobile/ai-glyph.tsx         new
src/features/mobile/quick-sign-in.tsx
src/features/mobile/family-app.tsx
src/features/live/client-app.tsx
src/features/live/patient-home.tsx
src/features/live/patient-portal.tsx
src/features/live/patient-panels.tsx
src/features/live/patient-progress.tsx
src/features/live/client-visits.tsx
src/features/live/enhance-patient.tsx    phone parts only
src/features/live/app-referral.tsx
src/features/live/app-assessment.tsx
src/features/live/cancel-visit.tsx
src/features/live/sign-in-form.tsx       phone usage only
src/features/live/therapist-app.tsx
src/features/live/enhance-therapist.tsx  phone parts only (inApp)
src/features/live/admin-app.tsx
src/features/live/admin-agent.tsx        phone parts only
src/features/live/agent-ui.tsx           phone parts only
src/features/live/booking-agent.tsx      phone parts only (compact)
src/features/live/staff-inbox.tsx
src/features/live/chat-overlay.tsx
src/features/live/conversations.tsx
src/app/globals.css
next.config.ts                           optimizePackageImports
package.json / pnpm-lock.yaml            @phosphor-icons/react
```

Phase 2 note: screens that haven't been rebuilt import the old names from `phone-frame`, which
re-exports `ui/legacy.tsx` (the new parts plus the old bottom margin). Rebuilt screens import from
`@/features/mobile/ui`. Until Phase 6, icon props accept a registry name or a lucide component
(`IconRef`).

Out of scope: `src/features/mobile/staff-app.tsx` (unused), `src/app/design-preview`, the pages
shown inside `AppWebView`, `/portal`, and the desktop description column beside the phone (except
replacing its lucide icons is **not** required).

---

## 14. Verification (each phase)

Use the built-in browser: `preview_start` with `dev` from `.claude/launch.json`. Sign in with the
quick sign-in accounts (the seeded demo accounts), never real credentials.

1. Open `/mobile/patient`, `/mobile/therapist`, `/mobile/staff` and `/mobile/family` with the
   window at 1440×900. Take a screenshot of every tab. Compare the patient Home with
   `design-reference/mobile-home-reference.webp`: the order, the hero, tiles, list and tab bar
   should match.
2. **Readability:** with `javascript_tool`, check the computed `font-size` × the device's `zoom`
   for a row title and a tab label. They should be at least 13px and 11px on screen at 1440×900.
3. **Spacing:** no component inside the phone has a `margin-bottom` (check it with
   `getComputedStyle` on `AppList`, `AppCard` and the hero).
4. **Themes:** switch the appearance menu through each palette and scheme in the menu (light,
   dark, high contrast if present) and at least two accents. Nothing changes colour compared with
   `main` except where a component used a hack before. Text and icons stay readable.
5. **AI off** (presenter panel): AI rows and tiles disappear with no gaps or orphan headings;
   staff Ask becomes Booking; no "AI" label is left.
6. **Text size `larger`:** stat tiles don't overflow, `$608.79` stays on one line, and rows wrap
   their subtitles to at most 2 lines.
7. **Navigation:** push → back returns to the same scroll position and focus; Escape closes the
   top sheet or screen; a sheet never stacks on a sheet; the nav-bar title appears after
   scrolling.
8. **Tablet:** the device switch → tablet. The rail works, the landing tab has two columns, and
   master–detail works on Patients.
9. **Reduced motion** (emulate it): no slides, only fades or swaps.
10. Console: no errors or React key warnings. `pnpm check && pnpm build` pass.

---

## 15. Don't

- Don't change colours, add colour tokens or write any hex, `rgb()`, `oklch()` or palette class.
- Don't change data, API calls, DTOs, routes, tab ids, flows or audit entries (beyond §6.4).
- Don't use gradients, blur, glow, glassmorphism, sparkle, wand, robot or brain icons, purple
  for AI, or duotone icons.
- Don't drop AI provenance: `AiMark`, `AiDraft`, "AI draft · needs your approval", Accept / Edit /
  Regenerate, named approvals. AI never drafts the Assessment field.
- Don't put model or provider names in the UI.
- Don't import lucide inside the phone after Phase 1, or icons from anywhere but `icons.ts`.
- Don't nest sheets, scroll a horizontal pill row, use more than 5 tabs or more than 4 segments,
  or put a component's own outer margin back.
- Don't use `type-display`, `label-caps`, `uppercase` or text below 12px inside the phone.

## 16. Definition of done

- [ ] Every screen in §9 matches its recipe and order.
- [ ] One icon pack (Phosphor via `icons.ts`), with filled glyphs only for the active tab and the
      send button.
- [ ] Shared components have no outer margins; pages use `AppPage`/`AppSection` gaps only.
- [ ] No local duplicates of `Tag`, `Segments`, `Pills`, `Row` or `Facts`.
- [ ] The `[data-app]` CSS overrides are removed; the zoom steps are recalculated for 390×844.
- [ ] Verification §14 passes, with screenshots of every tab of every app in the PR.
- [ ] `CLAUDE.design.md` §11 is updated, and `mobile-redesign-plan.md` is marked superseded.
