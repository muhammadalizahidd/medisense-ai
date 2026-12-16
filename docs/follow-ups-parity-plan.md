# Therapist Follow-ups screen (Screen 6)

Route `/therapist/coordination`. Reference: the Screen 6 frame and spec dated 15 Dec 2026.

## Data

Follow-ups are the existing care tasks (`careTasks`), so Today, the menu badge and this page agree.
Each row gains display details: type, where it came from, visit type, due note, owner's role and
whether this person may change it. Older tasks derive these from category, source and title.
`ensureFollowUpSeed` adds the frame's sample follow-ups for Sarah once, dated from the day it runs.

## Screen

1. Four tinted cards: Open · mine, Overdue, Waiting on others, Done this week.
2. Six task type cards that filter the list.
3. Filter bar, chips, result count, tabs (kept in the URL).
4. List grouped by urgency; All and Done are flat, 25 per page.
5. Bulk bar and row menu: done, reassign, change date, open patient.
6. Right rail: suggestions, saved views, rules.
7. Filters sheet with every option in the spec.

## Behaviour

- Done, reassign and change date use the task actions API, so history and notifications are kept.
  Categories that need an outcome still ask for one.
- Book opens the booking form for that patient and closes the follow-up once the visit is booked.
- Rule suggestions carry the rule mark. Only the stored AI suggestions carry the AI mark.

## Not in this change

Creating follow-ups when a note is signed: notes have no structured follow-up list yet.
