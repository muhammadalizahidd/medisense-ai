# One schedule, and getting referrals in (section 2a)

Two pieces of work, in this order. No reference picture covers the 2a screens, so they use the same
parts as the admin and leave pictures (`design-reference/Admin`, `design-reference/new therapist
leave flow`): bold title header, stage cards with a coloured top edge, bordered panels, a right rail
of checks and actions, and a green outline on the chosen row.

## Part 1: one schedule

**Problem.** Visits booked in the admin Calendar are kept in the workflow record; the therapist's
home, schedule and notes read the `appointments` collection. Neither saw the other.

**Fix.** `src/lib/admin-flow/live-visits.ts` (rules, no database) and `src/server/visits-live.ts`.

| What happens                                                      | Result                                                                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Admin books, moves, reassigns or cancels a visit                  | The therapist's appointment is made or changed. A new patient gets a patient record first.        |
| A therapist accepts an offer                                      | The patient record, service and first visit are made, so they are in My patients and My schedule. |
| A visit is booked or changed anywhere else                        | It appears in, or changes in, the admin Calendar.                                                 |
| The therapist starts, finishes, cancels or records did not attend | The Calendar, close-off list and Cancelled and did not attend follow.                             |
| A starting-data visit (made-up name)                              | Shown in the therapist's schedule. A patient record is made only when someone opens or starts it. |
| A real visit lands on a starting-data one                         | The starting-data one gives way.                                                                  |

Each appointment stores the last agreed version (`flowKey`), so each side can tell which one
changed. If both changed, the therapist's record wins.

## Part 2: section 2a

New first stage **To check**. Email and phone referrals arrive filled in; a person always checks
them before they move to Needs review or Needs info. Nothing after that changes.

1. **Referral from email** `/care/referrals/email`. Emails arrive through `POST /api/inbound/email`
   (a mail provider posts to it with `INBOUND_EMAIL_SECRET`), or admin adds one with _Add an email_.
   Left: the email as it arrived with the used words highlighted, attachments, and the emails
   waiting. Right: the filled-in referral with a source per field, _Check_ in amber and _Missing_ in
   red. AI fills it in when AI is on; the same rules fill in what they can when it is off.
   Buttons: Not a referral, Save to Needs info and ask the referrer, Send to Needs review.
2. **Log a phone call**, a panel over the inbox: call timer, who is calling, the patient, what they
   need, notes with dictation, consent tick, Ask the caller checklist, Worked out for you, Text our
   referral form instead, Save referral.
3. **Duplicate check** `/care/referrals/[id]/duplicate`. Every new referral is compared by name, date
   of birth, mobile and Medicare number with patients and open referrals. Side by side rows: Same,
   Fills a gap, Adds a service, Different. Add to the existing one, Keep separate (with a reason) or
   Not the same person (remembered).
4. **Messages to the people who refer** `/care/referrals/messages`. Six messages, each on or off,
   editable with tags, previewed on a real referral, with Recently sent. Not accepted is checked by
   admin before it goes. Texts never include health details.

**Not in this release:** referral from the patient portal.

**Needs an outside account:** receiving mail at referrals@medisense.com.au (a mail provider pointed
at the endpoint) and sending texts (an SMS provider). Until then the emails page has _Add an email_,
and a text is recorded as _Not sent: no text service connected_, never as delivered.

## Checks

Rules tests for syncing, duplicates, extraction and messages; type check, lint, build; then each
screen opened in the running app as Jo and Sarah.
