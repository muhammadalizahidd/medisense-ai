# Patient portal: finish the existing one

Approved and built 29 Dec 2026; section 7 lists what differs. Sections 2 and 3 describe the portal
before this work. It follows `docs/patient-access-plan.md`, which covers how someone becomes a patient.

## 1. What the owner asked for

- Work on the existing portal. Keep it simple.
- A patient sees their appointments, requests a booking, cancels a visit and requests therapy.
- Someone who adds a family member sees and manages that person's care as well.
- Someone who only **refers** a person can't see or manage that person's care.

## 2. What exists

Read from the code, not yet clicked through in the running app.

| Need                                     | Website `/patient`                                            | Phone app `/mobile/patient`                             |
| ---------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------- |
| Sign up, request therapy, follow request | Works                                                         | Works                                                   |
| See and confirm visits                   | Works                                                         | Works                                                   |
| Request a booking                        | **No form**, though the page says "ask for a new one"         | Form exists, but the request never moves past Requested |
| Cancel a visit                           | Only asks                                                     | Home cancels straight away; Visits only asks            |
| Change a visit                           | Two separate panels on one page                               | Asks                                                    |
| Add family, switch person                | Works                                                         | Works                                                   |
| Referral kept apart from family          | **No.** Accepting a referral links the person to the referrer | Same                                                    |

## 3. What is wrong

1. **A referral becomes family.** `linkReferredPatient` (`src/server/family.ts`) gives the referrer
   every access scope once the referral is accepted. Called from `acceptance.ts`, `referrals.ts` and
   `referral-accept.ts`.
2. **Booking requests go nowhere.** `portalAction` "booking" saves the request and an `opsTasks` task.
   No current website admin screen was found that lists those tasks (`OperationsHub` is not used by any
   page), and nothing ever updates the request's status.
3. **Two change systems.** The Appointments table saves to the portal record and an `opsTasks` task,
   and stays Pending for ever. The "Booked visits" panel above it uses `change.create`, which does
   reach admin Change requests.
4. **Cancelling is inconsistent.** `POST /api/visits/[id]/cancel` already cancels, frees the time,
   applies the 48-hour rule and tells everyone, but the website doesn't use it.
5. **Access checks are missing** on `/api/visits` and its cancel, rebook, confirm and feedback routes.
   Someone given limited access to a patient could still use them for that patient.
6. **The Referrals page mixes** therapy requests, referrals about you and people you referred.

## 4. Decisions

Made by the owner on 29 Dec 2026, after comparing the
[23 Dec artifact](https://claude.ai/artifact/9Q2zs892cvUsAfWcwiTMND) with the current build:

1. **Messages:** patients and families chat with their therapist, as built.
2. **Prices:** never shown. No prices, invoices, balances or payments anywhere in the portal.
3. **Referrers:** no progress is shown. Once sent, a referral gives them nothing to follow, and never
   any access to the person's care. There is no exception for questions: when the team needs more
   information, they phone the referrer. People asking for themselves or their family still see and
   answer questions about their own requests.

Also decided, 29 Dec 2026:

4. Password sign-in stays; codes come once email or SMS is connected.
5. Anyone can sign up and request therapy. Others get a login when they are accepted.
6. Add a family member stays separate from referring someone.
7. The main account manages its family, one level only. Invited helpers come later.
8. A declined request shows the reason and Request again.
9. Cancelling is straight away, after a warning. Late means under 48 hours, as built.
10. The phone app stays and follows the same rules as the website.
11. From the artifact, add now: a guest home page, "Ask us to call you", Add to my calendar, and admin
    checking phone and email changes. Later: court orders, turning 18, automatic sign-out.
12. People already linked through a referral are reviewed one by one. None is removed without the
    owner's say.

## 5. Plan

### Phase 1: who can see what

- Stop linking on referral, at all three call sites. Family comes only from Add a family member, or a
  link that staff approve.
- Remove referrals made for other people from the portal and phone app. Close the referral tracking
  link, and stop messages from sending people to it. "Ask for info" on a referral tells the admin to
  phone the referrer and record the answer.
- Remove prices: the payments page, invoice cards, invoice actions and notices, and the portal
  assistant's answers. Funding keeps the program and plan dates. The server stops sending the amounts,
  so they aren't only hidden on screen. Admin billing doesn't change.
- Add the missing access checks to the visit routes, with tests.
- Replace the fixed contact-change code with an admin check.

### Phase 2: appointments

- One Appointments page: upcoming, past and requests. Remove the second list, keeping its offered
  times and "Is another therapist OK?" questions.
- **Request a booking** on the website and phone: service, where, days and times that suit, a note.
- Requests appear in admin Work and approvals. Admin books or declines with a reason, and the request
  shows Requested, Booked or Declined.
- **Change** always goes to admin Change requests.
- **Cancel** behaves the same everywhere, with the notice rule shown before confirming.
- Add to my calendar.

### Phase 3: family

- Everyone view: upcoming visits for all the people on the account, tagged by person.
- Every action works for the person being viewed and always names them.
- A family member with their own login sees only themselves.

### Phase 4: requests and guests

- The Referrals page becomes Requests: therapy for me, and family requests.
- A guest home page: refer someone, join telehealth, ask us to call.

### Phase 5: check

- In the running app, on a throwaway database: a new user, a patient, a parent with a child, a family
  member with their own login, and a referrer who must see nothing after sending.
- `pnpm check` and `pnpm build`.

## 6. Design (asked for by the owner, 29 Dec 2026)

The website portal takes its **cards and layout from the recent admin screens** and keeps the
**patient portal's current colours**.

- **Copy from admin:** `src/features/admin-flow/ui.tsx` (`FlowHeader`, `StageCard`, `Panel`, `Chip`,
  `Empty`), the arrangement of Work and approvals (`work-home.tsx`), and `design-reference/Admin/`.
  Bold sans titles, flat bordered cards with no shadow at rest, count cards that open a page, a main
  column with a right rail, and admin's table and row spacing.
- **Keep from the portal:** its palette (`data-app-kind="patient"`), including the menu colours, and
  the choice of theme in Appearance.
- **Replace:** the large page banners, the coloured welcome panel and the raised cards.
- **Home:** Needs you, then coming up; a rail with the next visit, care team and quick actions.
- **Words** stay plain and patient-friendly. Admin terms and queues never appear.
- Each page is redesigned in the phase that changes it. Messages, documents, care plan and account
  follow in Phase 4, so nothing is left in the old look.
- The phone app keeps its own approved layout. Only its behaviour changes to match the website.

## 7. As built

- **Rules:** `src/lib/admin-flow/portal-actions.ts` (workflow), `src/server/portal-visits.ts` (the
  portal's side) and `src/server/patient-details.ts` (writes an approved change to the record).
- **Forms:** `src/features/live/portal-forms.tsx`, one set for the website and the phone app.
- **Admin:** visits asked for are in Change requests, "New visits asked for". Contact, address and
  health changes are in Patient app requests.
- **Guest page:** `/guest`. A call request is an admin task with no owner.
- **Uploads** store the file itself, up to 4 MB. Before this only its name was kept.
- **Chat** opens when a therapist accepts the patient (`src/server/care-chat.ts`). Before this a newly
  matched patient had nobody to message.
- **Emergency contact** saves straight away and starts from the one typed in the request. The
  patient's own mobile always waits for the admin check, in the phone app too.
- **First visits** can't be offered or accepted over another visit, and the match screen suggests only
  free times. Before this the visit was booked twice and the patient still read "Finding your therapist".
- **MRN sign-in** says nothing about a waiting referral.
- **Prices still show in one place:** the service agreement a patient signs at `/agreement/[token]`,
  because it is the legal contract.
- **Not done:** codes by email or text (no service is connected), court orders, turning 18 and
  automatic sign-out. Links an earlier referral made are untouched until the owner decides.
