# Therapist Tasks screen (Screen 6, 16 Dec 2026)

Route `/therapist/coordination` (unchanged). Replaces the 15 Dec "Follow-ups" version
(`follow-ups-parity-plan.md`); tasks are still the `careTasks` records, so Today, the menu badge,
Messages and this page agree.

1. Types: Call, Check-in call, Equipment request, Booking, Home program, Referral,
   Letter or report, Other. Stored "Equipment", "Quote" and "Report" map onto them.
2. Cards: Open (overdue, this week, later), Overdue, Waiting on others, Done this week, Task types.
3. Filter bar, chips, tabs, urgency groups, bulk actions, suggestions, saved views, rules.
4. Panels: New task, Open task (details, quick actions, comments, history), Mark done
   (outcome, note, attachment, next task).
5. "Couldn't reach" keeps the task open with a new due date. "Not needed" cancels it.

Rule suggestions carry the rule mark; only stored AI suggestions carry the AI mark.

Not in this change: creating tasks when a note is signed, and "+ Task" inside telehealth or
phone check-out.

## Therapist portal, latest changes (16 Dec)

| Change                                                          | Found                                       | Done                                                                  |
| --------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------- |
| Follow-ups renamed to Tasks; Check-in call; Equipment request   | Partly built                                | Remaining labels renamed                                              |
| Today tiles, Notes to write by type, Other work, AI suggestions | Built, but note counts disagreed with Notes | Today, the menu badge and Notes now count the same clinical documents |
| Notes list and summary cards                                    | Built                                       | "Signed this month", note type and program filters, AI draft count    |
| Record clip in a call, consent-gated                            | Already built                               | Chip wording only; checked in code, not on screen                     |
| Counts: Notes 6, Messages 3, Tasks 4 due                        | Sample data had drifted                     | `scripts/align-demo-counts.mjs` (originals kept in `demoBackup`)      |
