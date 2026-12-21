# Therapist Today page: parity plan

Frame: "Good morning, Sarah" home screen (Saturday 12 December, no visits today). Route `/therapist/home`, component `src/features/live/today-page.tsx`.

## What already matches

The page structure and data are already there: greeting, Program chips, Therapy and Setting selects, the six figure cards, Up next with the AI brief, visit-type chips, the This week list, the My patients strip, and the right rail (Notes to write, Other work, AI suggestions). All of it is live data from `/api/care/workspace`, `/api/care/therapist`, `/api/care/coordination`, `/api/conversations` and `/api/me/billing`.

So this is a design change, not a rebuild. No new endpoints, no data changes.

## What changes (the design gap)

| #   | Area                 | Now                                                                  | Frame                                                                                                                                                                                                       |
| --- | -------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Figure cards         | White card, coloured top rule, small icon tile, one grey line        | Fully tinted card (lilac, green, blue, teal, red, amber) with a solid icon tile, a coloured title beside it, a very large figure, a caption, a "Next: ..." line and a coloured action link                  |
| 2   | Figure set and order | Visits this week, Telehealth, Notes, Close off, Follow-ups, Messages | Assessments, Sessions, Telehealth, Messages, Notes, Follow-ups                                                                                                                                              |
| 3   | Radius and rhythm    | 14px cards                                                           | Larger, softer corners on the six cards, same tokens elsewhere                                                                                                                                              |
| 4   | Up next              | Left bar, chips                                                      | Eyebrow "UP NEXT · MON 14 DEC · 12:00 PM", name in display weight, program, session, setting and discipline chips, dashed AI BRIEF box, four readiness chips (Consent, Confirmed, Access notes, Falls risk) |
| 5   | This week rows       | `VisitRow`                                                           | A coloured left edge by visit kind, time and length, kind icon and label, name with program and status chips, setting pill, one green action (Prepare, Review, Book)                                        |
| 6   | Visit-type chips     | Present                                                              | Dark selected chip with counts, kind icons (already close)                                                                                                                                                  |
| 7   | Right rail           | Present                                                              | Same three cards, larger titles, circled count on the right of each note type                                                                                                                               |

## Plan, in order (typecheck after each, one visual comparison at the end)

1. **Tinted figure cards.** New `TintCard` in `src/components/ui/kpi-card.tsx` (or a sibling file). Tones map to existing tokens: Assessments uses `visit-assessment`, Sessions `visit-session`, Telehealth `available`, Messages `program-aged`, Notes `over`, Follow-ups `watch`. Tint backgrounds are token backgrounds, so no raw hex. Data for the "Next: ..." lines comes from the visits already loaded (next assessment, next session, next telehealth, latest unread message, oldest note, first due follow-up).
2. **Swap the row to the six cards** in `today-page.tsx`, keeping the existing links and filters. "Visits to close off" and billing stay reachable from the Sessions card ("N to close off") and the schedule link.
3. **Up next polish** in `today/up-next.tsx`: eyebrow, display name, chip row, readiness chips. Keep the AI brief behaviour and the organisation AI switch (`data-ai-only`).
4. **This week rows**: kind-coloured left edge and the setting pill, via `components/care/visit-row.tsx` props only, so other screens that use `VisitRow` do not change unless they opt in.
5. **Right rail** typography and count badges in `today/right-rail.tsx`.
6. **Check**: `npx tsc --noEmit`, eslint on touched files, one screenshot of `/therapist/home` as Sarah beside the frame, fix visible gaps, commit.

## Rules kept

- Tokens only, no raw hex, no gradients or glow, no sparkle icons (the AI mark stays the hollow diamond).
- "patient", Australian English, dates via `src/lib/clock.ts`.
- AI items keep "you decide" wording and the organisation AI switch.
- Nothing outside the Today page is restyled.

## Not in scope

- New data, new endpoints, or changes to who sees what.
- Other roles' home screens.

## Risk

The shared database dropped connections during my last screenshot attempt (sign-in returned 503), so the visual check may need a retry. A dev server (PID 10900) is already running on port 3000 and was not started by this session, so I left it alone.
