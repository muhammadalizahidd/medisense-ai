# Close off visit: did not attend and cancelled

Spec and two mock-ups supplied 16 Dec 2026.

## What exists

- `VisitDrawer` (Today and Schedule) has a one-click "Did not attend" and a shared cancel panel.
- `recordOutcome` and `cancelVisit` in `src/server/visits.ts` set the status and bill the visit.
- The patient's Visits tab has its own two-tap "Did not attend".

## Build

1. **Rules** (`src/lib/live/close-off.ts`, tested): reasons, short notice (under 2 business days),
   next business day, drafted note.
2. **Server** (`src/server/close-off.ts`, `GET`/`POST /api/visits/[id]/close-off`):
   - Read: visit header, session count, check-in time, contacts, logged calls and SMS.
   - Log a call or SMS against the visit.
   - Did not attend: status `no-show`, record kept on the visit, rebook task, admin told, safety
     concern raised to admin, billing as before, History audit entry.
   - Cancelled: status `cancelled` or `late-cancelled` from the "Told on" time, admin asked to
     rebook, therapist cancellation never chargeable.
   - Two missed visits in a row alerts admin.
3. **Panel** (`src/features/live/close-off-sheet.tsx`): the mock-ups, with Attended handing over to
   check-in and the session, which already record attendance.
4. **Entry points**: visit drawer footer and the patient's Visits tab both open the panel.

## Choices

- Short notice follows the spec (2 business days) on this path. The patient app keeps its 48-hour
  rule.
- The note is drafted by a template, not AI, so it carries no AI mark.
- The app has no incident module, so "Safety concern" raises an urgent admin alert and marks the
  visit, which the existing safety audit picks up.
