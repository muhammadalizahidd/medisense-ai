# Screen 2 – Schedule (reference)

Approved design for the therapist's Schedule, received 15 Dec 2026. The images are the frames; the text below is the spec that came with them, kept as written (except "client" → "patient").

| File                        | Shows                   |
| --------------------------- | ----------------------- |
| `01-week.png`               | Week view               |
| `02-list.png`               | List view               |
| `03-day.png`                | Day view                |
| `04-month.png`              | Month view              |
| `05-telehealth-waiting.png` | Telehealth waiting room |
| `06-telehealth-call.png`    | Telehealth in call      |
| `07-visit-popup.png`        | Visit popup             |

Schedule shows the therapist's booked visits in four views (List, Day, Week, Month) and opens any visit in a side popup. Telehealth visits start from here. Therapists never see finance information.

## Header and filters (all views)

| Part                           | What it does                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| List · Day · Week · Month      | Switches the view; the chosen view is remembered                                      |
| ‹ date range ›                 | Moves back or forward one day, week or month                                          |
| Today                          | Jumps back to today                                                                   |
| + Block time                   | Blocks time for notes, travel, meetings or admin; blocked time cannot be booked       |
| Program chips                  | All · Early Childhood · NDIS · Workers Comp · Aged Care · Private                     |
| Visit type · Therapy · Setting | Dropdown filters; setting = Home, Telehealth, School, Daycare, Day Program, Community |

## Week view

- Monday to Friday, 9 am to 5 pm. Today is highlighted and a red line shows the current time.
- Each day header shows the number of visits and booked hours.
- Each visit block is coloured by visit type (Assessment, Session, Review, Discharge, Meeting) and shows the time, patient, visit number, program badge and setting. Telehealth shows a camera icon.
- Drive time is shown before each home visit.
- Request tags sit on the visit (e.g. "Asks 11:00", "Change req."). A requested new time appears as a dashed box with "you're free" or a clash warning.
- Leave and blocked time are striped and cannot be booked.
- Right panel: month calendar with QLD public holidays, Requests (Review or Accept), this week's hours split into visits, meetings, travel and leave, and the colour key.
- Clicking a visit opens the visit popup.

## List view

- Quick ranges: Today · Next 7 days · Next 30 days · Past 30 days. Visits are grouped by day.
- Each row: time and length, visit type and number, patient, program, a status tag (e.g. Awaiting confirmation, Consent to confirm, Address to check, Change request), address or note line, setting, and one action (Prepare, Review, Open).
- Right panel: Requests, Before this week's visits (consent, address, access notes), My availability, and Past visits to close off.

## Day view

- A strip of the week's days at the top to jump between days.
- Timeline of the day with the current-time line, drive time, and each visit with Start visit.
- Free time is shown as open blocks with AI tips, such as "Good time for notes" or a patient with no visit booked.
- Right panel: the next visit (address, safety, today's goals, AI brief, Map, Call, Open patient), Due today (notes, follow-ups, overdue items) and Requests.

## Month view

- Calendar of the whole month; weekends are closed and QLD public holidays are marked.
- Each day lists its visits with time, patient, visit number, program icon and a camera icon for telehealth.
- Past visits are faded with a tick. Today is highlighted. Leave is shown on the day.
- If a holiday falls on a regular visit day, the moved visit is labelled (e.g. "moved from Mon").
- Right panel: totals for the month by visit type and by program, and the list of closed days.
- Clicking a day opens the Day view; clicking a visit opens the popup.

## Visit popup

- Opens on the right from any view; the schedule stays visible behind it.
- Progress steps: Booked → Confirmed → On the way → Arrived → Done → Note signed.
- Where: address, map, drive time, access notes (with Add if missing).
- Safety and consent: risk and consent chips (e.g. Falls risk, Consent: care, No recording, Not confirmed by patient).
- Goals for today: each goal with the last result and the target.
- AI brief: a short summary from the plan and last signed notes.
- Program details the therapist needs (e.g. sessions approved and left, progress report due). No prices.
- Contact: patient phone and a Message button for the case manager or coordinator.
- Actions: Start visit · Reschedule · Make telehealth · Cancel · Open patient.

## Telehealth – waiting room

- Opens when the therapist starts a telehealth visit.
- Shows the therapist's camera preview with checks for camera, microphone, speaker and connection.
- Waiting room: shows when the patient has joined, from which link and device. Only the therapist can let them in.
- Right side: visit details (session number, time, moved-from time, when the link was sent), Ready to start checks, and the AI brief.
- "Let <patient> in and start" starts the visit timer and checks the visit in.

## Telehealth – in call

- Large patient video with the therapist's own small view.
- Status: live time, connection quality, "Not recorded · you dictate", encrypted.
- Controls: microphone, camera, share screen, share a file, chat, add a person, End visit.
- Right panel tabs: Check-in · Goals · Done · Notes. On Goals the therapist taps today's result for each goal in its own unit, ticks activities, and dictates quick notes; + Follow-up adds a task.
- Telehealth checks: name and date of birth, current location, who is in the room, telehealth consent, emergency plan. All must be done before the session note can be signed.
- Below the video: things to share on screen, what to do if something goes wrong, and what happens if the call drops (rejoin link stays open, then phone).
- End visit goes to the note editor with results and dictation already filled in.

## Rules

- Business hours Mon–Fri 9 am–5 pm, Brisbane time; QLD public holidays are closed.
- A therapist sees only their own visits. Admin books visits; the therapist can block time and accept or review requests.
- A request is only applied after the therapist (or admin) accepts it; the patient is told automatically.
- Telehealth calls are not recorded unless everyone present consents (decided 15 Dec 2026: recording stays, off by default and consent-gated); the therapist's dictation is kept either way.
- No finance information anywhere on the schedule.
