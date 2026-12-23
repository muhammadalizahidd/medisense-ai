# Admin Dashboard: plan

Replaces the leadership dashboard at `/admin/home` with the approved design (22 Dec 2026): charts on the left, what needs action on the right. No pay, billing or AI on the page.

## Rules it follows

1. **One source.** Every figure is worked out from the shared workflow state (`src/lib/admin-flow`), the same records the Calendar, Referrals, Work & approvals, Therapists and People and HR read. Nothing on the page is typed in.
2. **Filters apply everywhere.** Period, Region, Therapy, Program, Setting and Therapist live in the address, so a filtered view can be refreshed or shared. Where a record has no such field (a caseload has no setting), the card says so instead of guessing.
3. **Every chart opens its list.** Queues that already have a screen open that screen. The rest open `/admin/home/list`, which uses the same filter function as the chart, so the count and the list can't differ.
4. **Every admin starts here** (decided 23 Dec 2026, it was the Super Admin only). Everyone sees the same totals. Queues, buttons, search results and record links follow the pages the role opens (`use-opens.ts`), and incident details are sent only to roles that open Clinical oversight.

## Steps

1. **Records** (`dashboard-seed.ts`): today's visits, eight weeks of history, 41 tasks and 30 days of referrals. One call at the end of `seedFlow()`.
2. **Calculations** (`dashboard.ts`): filters, date ranges, and one function per card.
3. **Actions:** assign a task, finish a task, record that a visit started. Each one is audited and follows page permissions.
4. **Screen** (`src/features/admin-flow/dashboard/`): header with search, status line, filter bar, number strip, eight charts and the right column.
5. **Lists:** visits, tasks, free places, patients by therapist, team, checks, documents, referrals, and what needs you now.
6. **Checks:** a test per total, a test that every filter's parts add up to its whole, then screenshots beside the design.

## Shared with the therapist leave work

The roster, registration checks, leave and People and HR belong to `therapist-leave-checks-plan.md`. The Dashboard reads them and doesn't keep a copy.
