# Therapist telehealth (six screens)

Reference: the telehealth frames and guide dated 17 Dec 2026.

## Routes

- `/therapist/schedule/telehealth`: list, and `?tab=recordings`. Opened from Schedule and Today.
- `/telehealth/room/[visitId]`: waiting room, call, clip recording, wrap-up (route unchanged).
- Clip viewer: a popup over the list or the call.

## Data

- Calls stay in the `telehealth` collection. It gains checks, goal results, activities, quick
  notes, follow-ups, shared files, chat, drops and short clips.
- `ensureTelehealthSeed` adds the frames' calls for Sarah once, using the existing patients, and
  keeps Ava's waiting-room visit on today.
- The video stays simulated. A clip keeps its length, title, goal, markers and views; no media
  is stored.

## Rules enforced on the server

- Only the therapist admits from the waiting room.
- A clip needs recording consent, lasts 10 to 60 seconds and names a goal or "Other".
- Every clip view and deletion is logged. No download.
- Withdrawn consent hides the clips and tells admin.
- A telehealth note can't be signed until the telehealth checks are done.
- Ending the visit leaves a draft note filled from goals, activities and dictation. The
  Assessment field is left for the therapist.

## Change from the earlier decision

The 15 Dec decision kept full-call recording. This guide replaces it for telehealth: the call
screen offers short clips only. In-person session recording and the admin Recordings page are
unchanged.
