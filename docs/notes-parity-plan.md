# Notes tab: parity plan (screen 4)

Routes: list `/therapist/documentation`, editor `/therapist/documentation/[id]`.
List component `src/features/live/notes-page.tsx`; editor `src/features/live/doc-workspace.tsx`;
data `src/server/docs.ts`, `src/lib/live/docs.ts`, `GET /api/care/documentation`.

## Already there

The editor already runs Capture, Draft, Review & sign with transcript, consent, sources, AI checks
(`blockers`), co-sign, addenda and history. So this is mostly a list redesign plus a data upgrade,
and a polish of the editor header and signed state.

## Gaps

| #   | Area          | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Due rule      | Today "late" means more than 2 calendar days. Spec: 2 business days (Mon to Fri, QLD holidays out). Add `dueAt` and `lateDays` computed with `publicHoliday`.                                                                                                                                                                                                                                                                                                                                                      |
| 2   | Row data      | Add `program`, `sessionNo`, `sessionOf`, `kind` (assessment, session, review, discharge, contact, conference), `dueAt`, `lateDays`, `dueSoon`, `wordsToCheck`. Status wording: Started, Draft, AI draft ready, Report to sign, "n words to check".                                                                                                                                                                                                                                                                 |
| 3   | Note types    | Add Review note, Phone call note and Case conference note (templates and blank sections). Existing types keep working. Contact and case conference notes can be created without a visit.                                                                                                                                                                                                                                                                                                                           |
| 4   | List page     | Four tinted cards (To finish, AI drafts ready, Assessment reports, Signed this week); tabs To finish, Late, AI draft ready, With supervisor, Signed, All with counts; search by patient or MRN; Note type and Program filters; groups Late then Due soon; rows with date tile, avatar, program tag, note type tag with visit number and setting, status tags, lateness and one action. Right rail: AI drafts, Note types with counts, Rules. New note menu (Session or assessment, Contact note, Case conference). |
| 5   | Editor header | Avatar, discipline, kind and setting tags, date and time line, status tag, More menu. Steps bar keeps the outlined active step.                                                                                                                                                                                                                                                                                                                                                                                    |
| 6   | Signed state  | Green "Note signed and locked" banner with Next note, signed panel (who, when, on time or late) with Add addendum, PDF, History.                                                                                                                                                                                                                                                                                                                                                                                   |

## Order (typecheck after each step)

1. `lib/live/docs.ts`: new note types and templates, extend `DocRow`, `dueAt` helper.
2. `server/docs.ts`: fill the new `DocRow` fields; business-day `overdueOf`.
3. New `notes/` components: cards, list rows, right rail; rewrite `notes-page.tsx`.
4. `doc-workspace.tsx`: header chips, signed banner and panel.
5. `pnpm check` for touched files, then commit.

## Rules kept

Tokens only, no raw hex, AI mark is the hollow diamond, "patient" in UI words, AI only drafts and
the therapist signs, patients never see clinical notes, no finance information.
