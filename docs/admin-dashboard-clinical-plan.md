# Admin: dashboard, clinical, calendar and filters

Status: **built** (asked for 30 Dec 2026). Looked at on a throwaway database with sample records, as the Super Admin.

## What was asked for

1. Dashboard: "Therapy services" and "Programs" need a better design. The client didn't like them.
2. Dashboard: Referrals moves up. Less important sections, such as "Where", move down.
3. Dashboard and Clinical: active treatment plans and active assessments shown well.
4. Clinical: more information about treatment plans and assessments, with sorting.
5. Clinical: the red "Open incidents" block at the top is ugly. Keep it findable, make it calm.
6. Every admin filter takes more than one choice, and every admin list that needs filters has them, working the same way.
7. Calendar: the Dashboard's figures for the day, week and month on show (visits, assessments and so on).
8. No dummy data. Every admin figure comes from the live database.

## What the code showed

| Finding                                                                         | Where                                        |
| ------------------------------------------------------------------------------- | -------------------------------------------- |
| Every filter is a single choice                                                 | `components/ui/select.tsx`, about 20 screens |
| No admin list can be sorted, apart from system reports                          | all tables                                   |
| Plans and assessments reach the Dashboard only as "overdue" counts              | `clinical-live.ts`                           |
| Lists of plans and assessments stop at the newest 400, so counts can be short   | `server/tplan.ts`, `server/assess.ts`        |
| "Approved" and "Declined" on Detail changes add a made-up 11 and 1              | `app-requests.tsx`                           |
| Calendar week opens on one fixed therapist, and shows only one person at a time | `calendar.tsx`                               |
| Calendar travel guesses 15 minutes and 9 km when a visit has no travel recorded | `calendar.tsx`                               |
| Count cards show on the calendar's day view only                                | `calendar.tsx`                               |

## The work

### A. Shared parts

- [x] `MultiSelect`: a dropdown with tick boxes. Nothing ticked means everything. Works from the keyboard.
- [x] `useSort` and `SortTh`: click a heading for A to Z, again for Z to A, again for the usual order.
- [x] `fits(chosen, value)`: the one rule every filter uses.

### B. Dashboard

- [x] New order: figures, then Referrals beside Assessments and treatment plans, then Visits per week, Therapy services, Programs, Visit types, and Where last. Room for new patients sits in the right column, under Tasks.
- [x] Therapy services: one bar split by service, with a plain list of name, visits and share beneath.
- [x] Programs: a small table of patients and visits side by side, in place of the coloured tiles.
- [x] New card, Assessments and treatment plans: active plans, reviews due, assessments open and waiting to sign, and what is due next. Counted by the same rules as Clinical, Records.
- [x] Region, therapy, program, setting and therapist all take several choices, kept in the address.

### C. Clinical

- [x] Open incidents becomes one quiet line in the page's own colours with a small tag. "Review" opens the list. The 24-hour rule stays in words.
- [x] New section, Assessments and treatment plans in progress: goals, sessions, progress, risk, next date and status, sortable and filterable.
- [x] Records: more columns for plans and assessments, sorting on every column, several choices in every filter.

### D. Calendar

- [x] The same figures for day, week and month: visits, assessments, sessions, telehealth, plan reviews, cancelled.
- [x] The Dashboard's filters.
- [x] Week opens on the whole team, day by day. Choosing one therapist opens their timeline as before.
- [x] Month cells show the kinds of visit planned.

### E. Every other admin list

- [x] Several choices and sorting on: Patients, Therapists, Leave balances, Pay rates, Sessions, Clinical notes, Recordings, Tasks, Change requests, Cancelled and missed, Close off, Detail changes, Failed texts, Intake and Matching, Plans and agreements, Billing, Rooms and leave, Reminders, Users, Daily audit to-do.

### F. No dummy data

- [x] Remove the made-up 11 and 1, the fixed therapist, and the guessed travel.
- [x] Search every admin screen for fixed names and figures.
- [x] Read all plans and assessments, not the newest 400.
- Sample patients already saved in the live database are listed in `docs/sample-records-to-remove.md`. They are removed only after the owner says yes to that list.

## Not changed

Date ranges, scopes and pages of a list stay one choice, because two can't be true together. Safety rules, permissions and what each role may open stay as they are.

## Checks at the end

`pnpm lint`, `pnpm typecheck`, `pnpm test`, production build, and each changed screen looked at in the browser.

Not everything was tried by eye. Reminders and the Daily audit to-do were not opened, and only the Dashboard, Clinical and Calendar were looked at on a phone. Plans and assessments were seen with one record of each, so long lists were not tried by eye.

Found and fixed while looking: cut-off notes under the figures, a week title missing its first month, a cut-off status column on Clinical and Close off, a button spilling out of Detail changes, sideways scrolling on the phone calendar, a false "resent automatically" line on Failed texts, fixed patient names in the booking agent's suggestions, and a Dashboard line that said nothing needs you while Act today still held something.
