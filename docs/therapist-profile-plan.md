# Therapist patient profile: plan

Scope: `/therapist/patients/[id]` only. The office profile (`/care/[clientId]`) does not change.

## Back end

1. `server/therapist-profile.ts`: one read (`GET /api/care/patients/[id]/summary`) with contacts, consents, personal and contact details, clinical context, my open tasks, open change requests and referrals. No funding fields.
2. Writes, each audited and limited to the therapist's own patients:
   - `POST .../clinical-context`: risks, diagnosis, medicines, allergies.
   - `POST .../documents`: upload a file.
   - `POST .../admin-request`: a task for admin (book a review, update details).
3. Change requests are answered with the existing `/api/me/requests`; own tasks use `/api/care/coordination`.

## Screens (`features/live/profile/therapist/`)

Header, Overview, Visits, Documents & reports, Details and History are rebuilt to the frames. Therapies keeps its current layout and gains the Yours / View only labels and review actions.

## Decisions

- Admin books visits: the therapist has no Book visit or Add therapy. "Book review" sends admin a task.
- Discharge moves from the header's More menu to the therapist's own therapy. The clinical record link moves to History.
- Only recorded data is shown. A field with nothing stored says "Not recorded".
