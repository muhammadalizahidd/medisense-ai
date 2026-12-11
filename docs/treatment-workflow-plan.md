# Treatment workflow: booking on sign, saving offline, a simpler patient page

Plan written 11 Dec 2026, for three requests:

1. Signing the treatment plan books its sessions itself. No separate Book button.
2. Every choice in the assessment and its sessions saves at once, offline included, and syncs when
   the connection returns.
3. The patient page holds only the patient's basic details and their treatments. A treatment is
   one assessment workflow: assessment → plan → sessions → review.

The unified assessment workspace keeps its nine tabs, its steps and its rules. Nothing below
removes a feature from it.

## Where things stand

| Area                                                                                | Today                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan sessions                                                                       | The draft holds the number of sessions, how often, the first date, the length and (weekly) days. Time is asked only after signing, in a separate "Book" card.                                                 |
| Booking                                                                             | `book-sessions` plan action → `bookPlanSessions` in `src/server/plan-sessions.ts`. Same weekday and time; nearest free time on a clash; clashes are reported, never double-booked.                            |
| Saving, assessment answers and notes                                                | Already optimistic and queued offline (`useFlowState` in `src/features/live/unified/context.tsx`, kept in `localStorage`, sent again on `online`).                                                            |
| Saving, plan edits (`planAct`), assessment actions (`act`), session window (`post`) | Wait for the server. Offline, they fail with "Couldn't do that" and the choice is lost.                                                                                                                       |
| Patient page                                                                        | `src/features/live/profile/patient-profile.tsx`, up to 11 tabs: Overview, Services, Visits and notes, Assessments, Plan, Progress and reports, Clinical record, Profile, Contacts, Consent, Details, History. |

## 1. Book on sign

**What the therapist sees** (Treatment plan tab → Sessions card, while the plan is a draft):

- Number of sessions · How often (Weekly, Fortnightly, Monthly)
- **Weekly:** a day-of-week picker (Mon to Sun). The chosen day is the session day every week.
- First session date (only dates on the chosen day can be picked when weekly) · **Time** (new,
  moved here from the Book card) · Session length.
- A preview list of the dates, as now.

**Signing:** the "Sign plan" button checks the plan, signs it and books every session in one step.
The toast says "Plan signed · 10 sessions booked". When some dates clash, it says so and lists
them. Only those dates then need a time, and their old Book card stays for them.

**Build:**

- `PlanOtDto` gains `time` ("10:00"). The plan action schema accepts it, as part of the schedule,
  so it's editable only in a draft.
- The `sign` case in `src/server/tplan.ts` calls `bookPlanSessions` straight after the plan
  becomes Active, using `startDate`, `time`, `days`, `interval`, `sessions` and `minutes`. Booking
  errors don't undo the signature: the plan stays signed and unbooked dates are listed.
- The plan tab's checklist adds "Choose a time" (and "Choose the day" when weekly).
- Plans already signed keep the Book card until all their sessions are booked.
- Tests: booking on sign, clashes reported, nothing booked twice when signing is retried.

## 2. Save at once, offline too

**Rule:** a tap shows its result immediately and is kept on the device until the server has it. A
banner says "Offline · 3 changes waiting" and turns into "Saved" when they're sent. Nothing waits
for the network before it shows.

**Build:**

- Generalise the existing queue in `context.tsx` into one outbox per browser, keyed by record (an
  assessment, a plan or a session). Each entry holds the request (URL and body), a local id, its
  order, and the optimistic change to show.
- **Assessment tab:** answers and notes already use the queue. `act` (observations, template,
  areas) joins it.
- **Plan tab:** `planAct` edits (goals, levels, interventions, frequency, day, date, time, length,
  actions, home program) apply to the on-screen plan at once and queue.
- **Session window:** check-in, attendance, the note, goal ratings and safety answers apply at once
  and queue. Each change carries the session's id, so it can't land on a different visit.
- **Order and conflicts:** changes for one record are sent in the order made. If the server
  rejects one (for example the plan was signed elsewhere meanwhile), it's shown on that record with
  "Couldn't save: …" and kept until the therapist dismisses it. Nothing is silently dropped.
- **Steps that stay online-only** (the guardrails need the server):
  - Signing the report, the plan or a session note. Offline the button reads "Waiting for
    connection to sign": it explains why and doesn't queue, so a signature never lands later than
    the person thinks.
  - AI suggestions, and uploading recordings. Recording already keeps audio pieces on the device
    and retries them.
- Tests: the outbox's order, retry, rejection and its survival across a reload; a reducer test per
  optimistic change.

## 3. Patient page: details and treatments

A treatment is one assessment's whole workflow, so the page is organised around treatments, not
around record types.

**Header (kept, tidied):** name, age, suburb, funding, MRN, status; one primary action, "Open
treatment" (the active one), then Message, then the overflow menu (Discharge and the rest).
Precautions stay as the high-contrast callout.

**Tabs (three, down from up to eleven):**

1. **Treatments** (default). One card per assessment, newest first, in the card style of the
   assessment header (journey bars for Assessment · Plan · Booked · Sessions · Review, with
   discipline, therapist, reference, next visit and the current step). The card opens the unified
   workspace on its current tab. "Start an assessment" sits here. Treatments that have ended fold
   into an "Earlier treatments" group.
2. **Details.** Basic details, contacts, consent, funding and documents, each a read-only panel
   with an Edit action for office staff (today these are three or four separate tabs).
3. **Activity** (office staff only). The history and audit list as now.

**Moved or removed** (nothing is lost: each has a home in the workspace or a working list):

- Overview's attendance counters and "Needs doing" → each treatment card shows its own open item
  ("Finish the note for Sat, 12 Dec") and its session counts.
- Visits and notes → each treatment's Sessions tab. A visit outside any plan shows under a small
  "Other visits" list in Treatments.
- Assessments and Plan tabs → merged into Treatments.
- Progress and reports, Clinical record → reached from each treatment's Progress and Report tabs.
  Cross-treatment documents (discharge summaries) stay listed in Details → Documents.
- Services (office only) → Details → Funding and services.

**Build:** a new `src/features/live/profile/treatments.tsx` (cards). `patient-profile.tsx` drops to
three tabs, with old `?tab=` links redirected (`visits`, `assessments` and `plans` →
`treatments`; `profile`, `contacts` and `consent` → `details`), so links from Today, the schedule
and Ask Medisense still land. The same page serves `/therapist/patients/[id]` and `/care/[clientId]`.

## Order of work

1. Book on sign (smallest, self-contained). Check it in the browser as the treating clinician.
2. The outbox, then wire the plan tab, then the session window, then `act`. Test offline with the
   browser's network turned off.
3. The patient page.
4. Run `pnpm check`, the tests and the build after each step, and push to `env/staging` and
   origin `main` after each step.

## Decisions needed

- **D1. Weekly, one day or several?** The request says "pick a day". Today's picker allows several
  (Mon and Thu). Proposed: **one day**, with "Twice a week" added as its own option if needed later.
- **D2. Signing offline:** proposed online-only (above). The alternative queues the signature
  with a clear "will sign when back online" state.
- **D3. Office staff on the patient page:** proposed the same three tabs, with editing in Details
  and an Activity tab. The alternative keeps their current tabs unchanged and simplifies only the
  clinician view.
