# Users, patients and families: from first contact to therapist

Plan written 24 Dec 2026. All five phases are built; section 10 has the differences. The agreed flow, with diagrams, is in
[Patient and referral flow](https://claude.ai/artifact/Hyx32rhNyX4D7hS9b8skB3).

## 1. Goal

One live path for everyone who comes to Medisense, saved in MongoDB and shown in both portals:

1. **Four ways in:** a referral, a family member added by a user or patient, a patient added by an
   admin, and a person who signs up on the site and requests therapy.
2. **An admin accepts or declines.** Accepting creates the patient record. Declining needs a reason,
   the person is told, and they can request again.
3. **An admin matches a therapist**, in the same form or later. The therapist approves or rejects. A
   rejection returns to the admin, who can choose anyone, including the same therapist.
4. **The approved patient enters the existing therapist flow**, which doesn't change.

"Admin" means any office account in the admin portal whose role holds the permission: Super Admin,
Clinical Lead, Intake Officer and so on. There is no separate portal for the Super Admin.

## 2. What exists today, and what is missing

Much of this is already live. The work is mostly joining it up.

| Area                               | Today                                                           | Gap                                                                                                                   |
| ---------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Website referral                   | Saved in `referrals`, copied to the Referrals inbox             | An email is needed for the participant **or** the booking contact, not always the participant                         |
| Accepting in the Referrals inbox   | `referral.decide` marks it accepted and adds a workflow patient | **No patient record or login is made.** That waits until a visit syncs, in `makeClient` (`src/server/visits-live.ts`) |
| Accepting in the older intake form | `acceptFromIntake` makes the record, services and family link   | The inbox doesn't use it, so a family member accepted in the inbox is never linked                                    |
| Site sign-up                       | None                                                            | No way to register; portal code assumes every account has a patient record                                            |
| Requesting therapy                 | A patient can ask for a visit, which becomes a scheduling task  | A user who isn't a patient can't ask                                                                                  |
| Family                             | `patientAccess` links, patient switcher, scopes, admin approval | No main patient or family member levels, so a family member could link further people                                 |
| Patient login                      | The MRN alone signs a patient in; email codes need SMTP         | No email and password from the admin                                                                                  |
| Declines                           | Reason required in the inbox and saved                          | The person isn't shown the reason and can't request again                                                             |
| Therapist rejection                | Returns to admin with the reason                                | A new offer replaces the old one, so earlier rejections drop out of view                                              |

### Fix first, whatever else is decided

1. **Wrong patient shown.** `familyPatient()` in `src/server/admin-flow.ts` matches a portal account
   to a workflow patient by name, and **falls back to Harper Nguyen** when nothing matches. A real
   new patient would see Harper's visits, and could act on them. It must match by record id and show
   nothing when there is no match.
2. **Guessable sign-in.** `/api/auth/activate` accepts an MRN on its own, and MRNs are the date plus
   a running number (`MRN-24122026-0001`). Anyone could try numbers until a record opens.
3. **Safety check only on screen.** When a referral reports a risk or behaviours of concern, the
   screen waits for the Clinical Lead's check, but the server accepts `referral.decide` without it.

## 3. How it will work

### 3.1 One request, one queue

Referrals, family members and therapy requests are all saved as a `referrals` record, so they share
one form, one inbox, one acceptance and one history. The admin sees a tag for where each came from.

| `origin`   | Sent by                                            | Email                      |
| ---------- | -------------------------------------------------- | -------------------------- |
| `referral` | Anyone, on the website, or staff by phone or email | Required before acceptance |
| `family`   | A signed-in user or main patient                   | Optional                   |
| `self`     | A signed-in user requesting therapy for themselves | Taken from their account   |

An admin using **Add patient** skips the queue: saving the form is the acceptance.

### 3.2 Data changes

All additions. No collection is replaced.

| Record                           | Change                                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                          | `clientId` may be empty for a site sign-up (role stays `client`). New `login`: `own` or `managed`. `managed` accounts can never sign in  |
| `users`                          | New `credentials`: when the password was issued, by whom, how and when it was passed on. Never the password itself                       |
| `clients`                        | New `familyOf`: the account that manages this person. Empty for a main patient                                                           |
| `patientAccess`                  | New `method: "Family"`, written when an admin accepts a family member                                                                    |
| `referrals`                      | New `origin`, `requestedBy`, `previousId` (the declined request this one follows) and `notifiedBy` (who told someone without an account) |
| `adminFlow` patient and referral | Always carry `liveClientId`; offers keep a history of who was asked and what they answered                                               |

Indexes: `clients.familyOf`, `referrals.requestedBy + createdAt`, and one open `self` request per
account.

### 3.3 Accepting: one server step

New file `src/server/acceptance.ts`, used by the inbox, Add patient and the older intake form. It
reuses the record-building code in `referral-accept.ts` and `intake.ts`.

1. Check the permission, the duplicate decision, the email rule and the safety check.
2. In one MongoDB transaction: create the patient and services, create or connect the login, add the
   family link, and set the request to Accepted.
3. Update the workflow record with the real `liveClientId`.
4. If a therapist was chosen in the same form, send the offer.
5. Return the temporary login to the admin's screen, once.

The step is safe to repeat: the request id is its key, so a double click or retry returns the patient
already made. If step 3 fails the admin sees an error and can retry. Today that kind of failure is
only written to the server log.

**When the email already has an account:**

| The account belongs to                                             | What the admin is offered                          |
| ------------------------------------------------------------------ | -------------------------------------------------- |
| A user who isn't a patient yet                                     | Connect it, after confirming it is the same person |
| Someone else, such as the parent whose email was typed for a child | Add this person as their family member             |
| An existing patient                                                | The current duplicate check                        |

### 3.4 Family rules

Checked on the server for every request, not only hidden on screen:

- A main patient, or a user who isn't a patient, can add family and view every member they manage.
- An account whose own patient has `familyOf` set can't add family, ask to link anyone or switch
  patient.
- A person has one main account, and there is one level only: someone who manages family can't become
  a family member until that is sorted out by an admin.
- With an email, the member gets their own login. Without one, the main account does everything.
- A member can be given a login later. An admin adds the email and issues a password.
- Clinical notes, risks and recordings stay hidden from everyone in the patient portal, as now.

### 3.5 Logins without SMTP

- Accepting or adding someone creates a temporary password, shown to the admin once with **Copy login
  details** and **Mark as passed on** (phone, text or in person).
- At first sign-in the person must choose their own password. The website's sign-in page already does
  this for staff; the patient app needs the same step.
- **Issue a new password** on the patient record replaces the MRN reset and signs out old sessions.
- Only a hash is stored. The password never goes in the audit trail, a notification or a log.
- When SMTP is connected, the same step sends a "set your password" link instead.

### 3.6 Who gets told

New helper `notifyPatient(clientId, …)`: the person's own login if they have one, plus the account
that manages them. About 18 server files notify `client.userId` directly today, so a family member
without a login would have nobody told. They all move to the helper.

| Event              | Patient portal                              | Admin portal                                            | Therapist                |
| ------------------ | ------------------------------------------- | ------------------------------------------------------- | ------------------------ |
| Request sent       | "Being reviewed"                            | Inbox, badge and bell                                   |                          |
| Accepted           | Becomes a patient; "Finding your therapist" | Ready to match                                          |                          |
| Declined           | Reason and **Request again**                | Declined tab; a "Tell them" task if there is no account |                          |
| Offer sent         | Still "Finding your therapist"              | Waiting for an answer                                   | New patient offer        |
| Therapist approves | Therapist and first visit                   | Booked                                                  | My patients and schedule |
| Therapist rejects  | Nothing changes for the patient             | Bell and "Match again", with the reason                 | Offer closes             |

Updates use the existing live events (`/api/events`), so open screens change without a refresh.

## 4. Patient portal

It applies to the website (`/patient/…`, `patient-web.tsx`) and the patient app (`/mobile/patient`,
`client-app.tsx`). Both call the same APIs.

1. **Create an account** (`/register`, linked from sign-in): name, email, mobile, date of birth,
   password and consent. Limits on repeated attempts, and an existing email never reveals whose it is.
   Without SMTP the email can't be verified, so a new account sees nothing except what it enters.
2. **Home for a user who isn't a patient:** Request therapy, Add a family member, and My requests.
   Appointments, Care, Documents and Payments appear once they, or someone they manage, is a patient.
3. **Request therapy:** the referral form with their own details filled in. Status then shows as Sent,
   Being reviewed, Accepted or Declined.
4. **My family:** add a member with the same form, see pending and declined requests, and switch to a
   member to manage visits, forms, documents, messages and payments. Family members don't see it.
5. **Declined request:** the reason, and Request again with the earlier answers filled in.
6. **Finding your therapist:** the stage between acceptance and the first booked visit. It never names
   a therapist who hasn't approved yet, or says that one rejected.
7. **Real data only:** screens read `clients`, `appointments`, `plans`, `documents`, `conversations`
   and `invoices`. The booked-visits panel stops reading workflow sample data.

## 5. Admin portal

1. **Referrals inbox:** an origin tag and filter (Referral, Family, Site request), who sent it, and a
   link to an earlier declined request.
2. **One screen to accept or add:** Add patient and Accept share the same form. Accepting opens it
   filled in; adding opens it empty. The last section, **Match a therapist**, is optional.
3. **After saving:** a panel with the login details to copy and pass on, or "Managed by (name), no
   login needed".
4. **Decline:** a required reason, worded for the person reading it, with a preview.
5. **Match again:** rejected offers appear at the top with who, when and why. Someone who rejected can
   still be chosen, with a note that they did.
6. **Patient record:** a Family section (main patient, members, who has a login) and a Portal access
   section (issued, passed on, last sign-in, issue a new password).
7. **Tell them:** a short list of declined people with no account, with their phone and email, marked
   off once contacted.

Permissions use the existing catalogue, so the Super Admin can still change them in Roles.

| Action                                             | Permission                                                      |
| -------------------------------------------------- | --------------------------------------------------------------- |
| Accept, decline, add from a request, issue a login | `referrals.process`                                             |
| Match a therapist                                  | `schedule.assign`, or `referrals.process` as in the inbox today |
| Clinical safety check on a reported risk           | `referrals.triage` (Clinical Lead, Super Admin)                 |
| Change family links                                | `patient-requests.process`                                      |

## 6. Build order

Each phase works on its own and is checked in the running app before the next one starts.

| Phase                 | What is built                                                                                                                 | Done when                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **0. Safety**         | The three fixes in section 2, with tests                                                                                      | A new account sees no one else's data; an MRN alone opens nothing; the server refuses a risk referral without its check |
| **1. Foundation**     | Data fields, migration, `acceptance.ts`, `notifyPatient`, family rules                                                        | Accepting in the inbox makes a real patient, login and family link                                                      |
| **2. Admin portal**   | Shared accept and add form, login panel, decline, match again, Family and Portal access                                       | An admin can take a website referral to a therapist's approval, and the patient can sign in                             |
| **3. Patient portal** | Register, user home, request therapy, My family, declined and request again                                                   | A person can sign up, be accepted and see their therapist without staff touching the database                           |
| **4. Patient app**    | The same on the phone, including first-time password                                                                          | The phone and website show the same thing for the same account                                                          |
| **5. Clean-up**       | Remove replaced sign-in and acceptance paths, extend Ask Medisense and the page guides, update CLAUDE.md and the design rules | One acceptance path in the code; full checks pass                                                                       |

Phase 0 comes first because the next phases bring real people into the portal. Admin comes before
patient because a request needs somewhere to be accepted.

## 7. Moving existing data

- A script reports first and changes nothing: patients without a login, patients who sign in by MRN,
  accepted requests without a patient record, and family links to convert.
- After you have seen the report, a migration in `src/server/migrate.ts` adds the new fields. It can
  run twice safely, and it deletes nothing.
- Existing family links keep working. `familyOf` is set only where the link is clearly family;
  unclear ones are listed for an admin.
- Patients who use an MRN need a password from an admin before MRN sign-in is switched off.

## 8. Tests

- **Rules:** family levels, email rules, repeat acceptance, declining without a reason, rejection and
  matching the same therapist again.
- **Access:** every new route by role; one account asking for another's patient, request or document.
- **End to end in the running app:** each of the four ways in, a family member with and without an
  email, a decline and re-request, and a therapist rejection then approval.
- `pnpm check` and `pnpm build` before each phase is called done. Test records are removed afterwards.

## 9. Decisions made

All five recommendations were approved on 24 Dec 2026.

1. **Risk referrals.** Should the Clinical Lead still check a referral that reports a risk before an
   admin accepts it? _Recommended: yes._ Everything else needs only an admin.
2. **Sample data.** The live database also holds made-up people, such as Harper Nguyen, and the admin
   workflow is filled with starting records. _Recommended: keep them labelled as sample while testing,
   and remove them just before real patients use the system._ Nothing is deleted without your say.
3. **MRN sign-in.** _Recommended: switch it off once existing patients have passwords._ The MRN stays
   as a reference number.
4. **Declined people without an account.** _Recommended: an admin contacts them by hand and ticks it
   off_, until email is connected.
5. **Adult family members.** A main patient will see an adult member's visits, documents and payments.
   _Recommended: record that adult's consent when accepting them._

## 10. Progress

- **Phase 0:** built 24 Dec 2026.
- **Phase 1:** built 24 Dec 2026, with these differences from the plan:
  - No migration was needed. The new fields are optional, so nothing in the live data was rewritten.
    Indexes wait until a phase needs them, because adding one re-runs setup on the live database.
  - `notifyPatient` became a lookup inside `notify` and `publish` (`src/server/live.ts`), so
    everything sent to a family member also reaches the account that manages them.
  - The login details panel and the "whose email is this" question came forward from Phase 2, because
    a password nobody sees is no use.
  - Accepting a sample referral still makes no real patient.
  - The older intake form (`acceptFromIntake`) still works separately.
- **Phase 2:** built 24 Dec 2026, with these differences from the plan:
  - Every referral has a permanent `uid`, because a REF number can be reused after a failed save and
    the patient's record was keyed on it.
  - Add patient and Accept and match are `/care/referrals/new` with `?patient=1` or `?accept=REF-…`,
    saved by one action (`referral.admit`). A reported risk or a possible duplicate is saved as a
    referral instead of being accepted.
  - Declined people with no account wait in "Tell them it was declined" in the Referrals inbox until an
    admin ticks them off.
  - The MRN reset on the patient record is gone. Patient portal issues a password instead, and that
    ends MRN sign-in for that patient.
  - Left for Phase 3: the "where it came from" label and filter, because family and in-portal requests
    don't exist yet. Not planned yet: linking two existing patients as family.
  - Book visit for someone new, and the staff phone app, still use the older intake form.
- **Phase 3:** built 24 Dec 2026, with these differences from the plan:
  - `/register` makes an account for anyone 18 or over. Someone younger is told to ask a parent or
    guardian. Emails aren't verified, because no email service is connected, so the admin is warned
    before connecting a record to an account that signed up by itself.
  - A request is a referral with `origin`, `requestedBy`, `relationship` and `previousId`, so it uses the
    same inbox, checks and acceptance. One open request for yourself, and up to five for family.
  - A therapist is named to the family only once they approve; until then it says "Finding your
    therapist".
- **Phase 4:** built 24 Dec 2026. The app has the same steps as the web portal, from the same requests.
- **Phase 5:** built 24 Dec 2026:
  - Decisions on a referral the inbox holds are refused everywhere else. Its old page opens the inbox
    page, and "Files and history" (`?record=1`) shows what was sent.
  - MRN sign-in stays for patients with no password, and ends for each one when a password is issued.
  - Not removed: sample people, and the older intake form behind Book visit for someone new, the staff
    phone app and the assistant panel.
- **Report on live data, 24 Dec 2026:** every patient has an account, 7 of 160 have a password, and
  one accepted referral (`REF-MRN-12112026-0002`) has no patient record. None of the 14 approved family
  links is clearly family, and some chain through several people, so `familyOf` is set on none of them.
