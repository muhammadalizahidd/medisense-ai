# Therapist Messages (Screen 7)

Rebuild `/messages` for the therapist as three columns: conversations, chat, patient panel. The admin's `/care/messages` and the patient apps keep their screens.

## What is reused

- Live chat: `conversations`, `directChats`, `messages`, the events stream, read receipts and typing.
- Visit change requests: `appointments.changeRequests`, answered through `POST /api/me/requests` (moves the visit and tells the patient).
- Modality change: `POST /api/visits/[id]/modality`. Booking: `BookVisitPanel`. Follow-ups: `POST /api/care/coordination`.

## What is new

| Part        | Where                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Who's who   | A direct chat can name a contact (family, coordinator) who has no account, and the patient it's about |
| Inbox       | `server/therapist-messages.ts`: groups, filters, links, needs-reply                                   |
| Files       | `messageFiles` collection, served only to members of the conversation (PDF and images, 5 MB)          |
| AI          | Suggested reply and chat summary through `lib/ai/engine.ts`, audited, hidden when AI is off           |
| Sample data | `server/messages-seed.ts`, added once for the demo therapist                                          |
| Screen      | `features/live/therapist-messages/`                                                                   |

## Rules held

- AI never sends. "Use" fills the box; "Use + change visit" is the therapist's own press.
- A visit changes only on the therapist's press, and the patient is notified.
- A therapist sees only their own conversations; new ones are limited to their patients, those patients' contacts and care team, and office staff.
- No invoices, prices or budgets are read into messages or the panel.
- A contact without an account is labelled "Not on the app": the message is saved to the record and nothing is sent outside Medisense.

## Differences from the frame

- The AI mark replaces the sparkle icon, and Start telehealth uses the primary colour (design rules §4 and §6).
