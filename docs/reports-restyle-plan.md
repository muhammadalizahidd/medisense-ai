# Reports restyle: implementation plan

Goal: give every report screen the look of the two reference mock-ups ("System Reports" and
"Reporting Overview"): labelled filter panel, icon tabs, KPI cards with a tinted icon tile and a
change pill, tables with a tinted header, row icons, rate pills, a total row and pagination, and
clean line and donut charts. Layouts may stay as they are; the theme, tables and charts change.

Branch: `feat/reports-restyle` (from the same base as `feat/therapist-pay`).

## 1. What the mock-ups do, and how it maps to us

| Mock-up element                                                                                                                                                                       | Today                                                               | Change                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Header: green icon tile, bold title, one-line subtitle                                                                                                                                | `PageHeader` compact: title only                                    | Optional `icon` on `PageHeader`; subtitle shown as the meta line                                                  |
| Filter panel: a card with a label above each field, **Apply** (primary) and **Reset**                                                                                                 | `FilterBar` in `reports-bits.tsx`: unlabelled selects               | New `FilterPanel`: labelled fields in a grid, Apply + Reset, same filter state and validation                     |
| Section tabs with icons, active tab tinted with an underline                                                                                                                          | `Tabs` underline, no icons                                          | `Tabs` gains an optional `icon` per tab and an `accent-tint` active background                                    |
| KPI card: 40px tinted icon tile, label, big number, change pill (↑ +12.4% green, ↓ red), "vs previous period (277)"                                                                   | `Kpi`: small icon, change as coloured text                          | New `KpiCard` and `DeltaPill`; the info toggle, drill-down and module link stay                                   |
| Card: icon tile, title, subtitle, actions (Download PDF, Export Excel) on the right                                                                                                   | `Card` in `reports-bits.tsx`                                        | Same API, restyled: 36px tile, outlined action buttons                                                            |
| Table: search box, tinted header with sort arrows, row icons, right-aligned numbers, rate pills, bold tinted Total row, "Showing 1 to 6 of 6 entries", rows-per-page and page buttons | `ReportTableBody`: `bg-sunken` caps header, row limit, no total row | New shared `DataTable` (toolbar, header, total row, pagination) used by `ReportTable` and the other report tables |
| Line chart: two series, dots on points, light grid, legend top-right, soft fill                                                                                                       | `TrendChart`: no dots, legend above                                 | `TrendChart` options: `dots`, legend in the card header, slightly stronger flat fill                              |
| Donut: thick ring, big figure in the centre, legend with % right-aligned                                                                                                              | `DonutChart`                                                        | Centre label and a two-column legend (name, %)                                                                    |
| Operational alerts: icon circle, sentence, priority pill, time                                                                                                                        | Takeaways and Activity on Overview                                  | `AlertList` row style for Overview's alerts                                                                       |
| Scheduled reports table: icon, schedule, recipients, last/next run, Active pill, ⋯ menu                                                                                               | `ScheduleCard` cards in `reports-admin.tsx`                         | Same data as a `DataTable` with a row menu                                                                        |

## 2. Where the mock-ups conflict with our design rules

`CLAUDE.design.md` says to follow the rules and flag conflicts. These need a decision (my
recommendation first):

- **D1. Green.** The mock-ups are green. Colour comes from the accent tokens and there is already a
  `green` accent, so everything below follows whichever accent is chosen.
  - Recommended: keep it accent-driven. Choose Green in Appearance for the demo.
  - Alternative: make Green the default accent for everyone.
- **D2. Tinted table header and Total row.** The rules say headers are `bg-sunken` with `label-caps`.
  - Recommended: adopt the mock-up and record it in `CLAUDE.design.md`. Two new tokens, both derived
    from the accent with `color-mix`, so they work in every theme, accent and dark mode:
    `--color-accent-wash` (header) and `--color-accent-wash-strong` (Total row). Headers become
    12px semibold sentence case.
- **D3. Card shadows.** The mock-ups put a soft shadow on resting cards; the rules forbid it.
  - Recommended: keep hairline borders, no shadow (the look stays very close).
- **D4. Gradient under the line chart.** Gradients are banned and `pnpm check:design` fails on them.
  - Recommended: a flat fill at about 12% opacity, which reads almost the same.
- **D5. Donut in shades of one green.** Six shades of one hue are hard to tell apart, especially
  for colour-blind viewers.
  - Recommended: keep the validated `--color-series-*` colours with the centre figure and legend
    from the mock-up.
  - Alternative: an accent ramp for up to four slices, with everything else grouped as "Other".
- **D6. Icon in the page header.** The rules allow only the title, status and meta line.
  - Recommended: allow the icon tile on report pages only.

Kept from the rules whatever the decision: tokens only, no hex, status never by colour alone,
WCAG AA, display face only at 24px and above.

## 3. New and changed building blocks

All in `src/components/reports/` (new) unless noted. Each one is used everywhere below, so the
look is defined once.

1. **Tokens** (`src/app/globals.css`): `accent-wash`, `accent-wash-strong`, and `delta-up-bg` /
   `delta-down-bg` aliases of `healthy-bg` / `over-bg`, defined once with `color-mix` so every
   accent and dark mode follow.
2. **`DeltaPill`**: arrow, signed change, tinted by whether the change is good (a metric's
   `goodDirection` decides, so more cancellations show red). Neutral grey when unchanged or not
   comparable.
3. **`KpiCard`**: icon tile (accent, or `over`/`watch` when flagged), label, figure, `DeltaPill`,
   "vs previous period (n)" line, optional footer. Replaces `Kpi` in `reports-bits.tsx` and
   `MetricBand` on report pages; the Earnings figures use it too.
4. **`ReportCard`**: replaces `Card` and `FCard` on report pages; header with a 36px icon tile,
   title, subtitle and right-hand actions.
5. **`FilterPanel`**: labelled fields (Date range, Service, Therapist, Status…), Apply and Reset,
   wraps to two rows under 1280px, and becomes a sheet on phones.
6. **`DataTable`**:
   - Toolbar: search, export buttons.
   - Header: tinted (D2), sortable with arrows, numbers right-aligned.
   - Optional leading icon per row.
   - `RatePill` cells for percentages, tinted healthy / watch / over by thresholds the column
     names.
   - A Total row computed from the visible rows.
   - Pagination: "Showing x to y of n entries", rows per page (10, 25, 50), first, previous,
     page numbers, next, last.
   - Keeps column priorities (P3 hidden under 1024px) and stacks rows into cards under 768px.
7. **`IconTabs`**: `Tabs` with icons and the tinted active state, still the one tab component
   (arrow keys, URL).
8. **Charts** (`src/components/charts`):
   - `TrendChart`: `dots`, `legend="header"`, and the fill from D4.
   - `DonutChart`: `centre` label and a `legend="table"` layout.
   - `BarList` and `StackedColumns`: the new grid and axis styling.

## 4. Screens, in order

1. **Reports and analytics** `/care/reports` (`reports-hub.tsx`, `reports-areas.tsx`,
   `reports-analytics.tsx`, `reports-bits.tsx`): header, filter panel, icon tabs, KPI cards,
   cards, every catalogue table on `DataTable`, charts.
2. **Overview tab**: KPI row like the "Reporting Overview" mock-up, trend chart with two series,
   utilisation donut, operational alerts list, scheduled reports table.
3. **Therapist reports** `/care/reports/therapists/[id]` and the therapist's own `/therapist/progress`
   (`therapist-reports-hub.tsx`, `therapist-areas.tsx`, `patient-view.tsx`), including the new
   Earnings tab.
4. **Billing → Reports** (`finance-hub.tsx`, `finance-earnings.tsx`): the payer and ageing tables
   and the Therapist earnings report on `DataTable`.
5. **Report admin** (`reports-admin.tsx`, `reports-builder.tsx`): schedules as a table, builder
   preview using `DataTable`.

Nothing changes in figures, filters, permissions or exports; this is presentation only.

## 5. Checks

- Unit tests for `DeltaPill` direction, `DataTable` totals and pagination maths, and `RatePill`
  thresholds.
- Existing report tests keep passing (`reports.test.ts`, `reports-scenarios.test.ts`,
  `therapist-reports.test.ts`, permission tests).
- `pnpm check`, `pnpm check:design` and `pnpm build`.
- Browser pass at 1440, 1024 and 375 px, light and dark, Green and the default accent, as Super
  Admin, Finance Manager and a therapist. Compare side by side with the mock-ups.

## 6. Order of work

1. Tokens and `DeltaPill`, `KpiCard`, `ReportCard` (half a day).
2. `DataTable` with toolbar, total row and pagination (one day).
3. `FilterPanel`, `IconTabs`, header icon (half a day).
4. Chart options (half a day).
5. Reports and analytics, including Overview (one day).
6. Therapist reports and Earnings, Billing → Reports, report admin (one day).
7. Checks, browser pass, and the `CLAUDE.design.md` update for the decisions taken (half a day).
