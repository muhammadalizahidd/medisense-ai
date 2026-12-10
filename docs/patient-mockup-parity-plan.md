# Patient app mock-up: parity plan

**Goal.** Make `design-reference/mockup/patient-app.html` work exactly like the real patient app (`/mobile/patient`, `src/features/live/client-app.tsx`). Every feature it has, nothing it doesn't, in the new visual design. Where the real app and the redesign differ in _how_ something looks, the redesign wins. Where they differ in _what it does_, the real app wins.

**Source of truth.**

- Code inventory, 30 Nov 2026: three read-throughs covering the shell and sign-in, Home and AI, and the portal (Visits, My care, Me).
- Data: Harper's real API responses (`/api/patient/portal`, `/api/care/me`, `/api/enhance`, `/api/me/agreements`, `/api/conversations`), captured from the running app the same day. Every name, number, status and piece of copy in the mock-up comes from these responses or from the app's own strings. Nothing is written by me.

---

## 1. Verdict on the current mock-up

The current mock-up is about 60% faithful. The structure is close, but I invented several screens and controls, and many real features are missing.

### 1.1 Remove (not in the real app)

| In the mock-up now                                                                                      | Why it goes                                                                               |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Exercises tab**                                                                                       | The real tabs are Home · Visits · **My care** · Messages · Me                             |
| Guided session with a 20-minute timer and steps                                                         | No such screen. The real "Home coach" is a sheet, and Harper has none (coach is `null`)   |
| Home "Today's task" card                                                                                | Not in the app                                                                            |
| Home 3×2 shortcut grid (Visits, Exercises, Care plan, Progress, Documents, Payments)                    | The real app has **three stat tiles**: Visits · New files · To pay                        |
| "Confirm" button on the Home next-visit card                                                            | The real card has **Message** and **Change** (Change opens cancel and rebook)             |
| Notifications screen                                                                                    | The bell just opens Messages and shows the unread count                                   |
| Search buttons (Visits, Messages, Documents)                                                            | No search anywhere in the patient app                                                     |
| Visits "Cancelled" segment                                                                              | The real segments are **Upcoming · Past · Requests**                                      |
| Rate button on past visits                                                                              | Rating only starts from "For you today"                                                   |
| Day strip and Morning/Afternoon/Evening slot picker in "Book a visit"                                   | The real "Request a visit" is a form: service, where, "When suits you?", address, purpose |
| Schedule day strip on Visit details                                                                     | Not in the app                                                                            |
| Pre-visit check-in with two questions                                                                   | The real form is much longer (see 2.3)                                                    |
| Care team member screen (Book / Message)                                                                | Care team rows in Me are read-only                                                        |
| Chat: paperclip, attach sheet, video-call button                                                        | Patients can only send text. No calls from chat                                           |
| "Scheduling" conversation in Messages                                                                   | Doesn't exist. Harper has one conversation (Sarah)                                        |
| Me → Appearance row and screen                                                                          | No in-app appearance setting (see decision A)                                             |
| Me → "Sign-in details" screen with Face ID and Stay signed in                                           | Not in the app. The real one is a card on Me (see 2.5)                                    |
| Sign-out confirmation sheet                                                                             | The real sign-out happens immediately                                                     |
| "Forgot your password?" link                                                                            | Not in the patient app                                                                    |
| "Demo accounts" list sheet                                                                              | The real control is one button: **"Sign in as Harper Nguyen"**                            |
| Document preview text, invoice line items, NDIS number, precaution, check-in questions 2–4, coach steps | I invented these. Replace them with real data                                             |
| "People who can act for me" in the Me header, "Ask to add"                                              | It lives in Funding and team, is read-only, and has no "add"                              |

### 1.2 Missing (in the real app, not in the mock-up)

**Sign-in**

- Email + password mode, with show/hide password and a Caps Lock hint.
- MRN mode, with the real error messages.
- First sign-in "Choose a password" step.
- **Referral flow**: a 5-step form (who · funding · contacts and visits · what's needed · goals and send), with draft restore, "Fill sample data", review and edit, and consents. Then the "Referral sent" card with MRN and Copy, "Follow my referral", and the **pending referral tracker** (5 stages, waitlisted/declined/withdrawn states, "Check for updates", "Use a different MRN").
- Staff-signed-in warning.

**Home**

- Getting-started journey card. It shows only for services not yet assigned. Harper's one service is assigned, so the real app shows none for her, and the mock-up doesn't either.
- "Your care team" rows with unread badges.
- "N more visits booked".
- "For you today": 4 rows, an "N items" pill that opens a sheet, and an "All done" state.
- Live **message banner** that slides in from the top.

**Ask Medisense**

- _Ask questions | Booking agent_ switch.
- AI settings: consent and language.
- Delete history.
- Starter chips, source chips, the expandable source panel, feedback chips, action buttons, proposal cards (Confirm/Cancel), and dictate.

**Booking agent**

- Book / Reschedule / Cancel tasks, "Coming up", "Try saying", free-text parsing, real free-time chips, In person / Telehealth, and proposal confirmation.

**Report a concern**

- The full form: who is answering, how you are, new difficulty, kinds, description with "Write with AI", pain, falls, when, call back, and attach a file.
- Safety result, plus the offline "Saved on this phone".

**My follow-ups**

- Status tags, "Withdraw this report", and the therapist's reply.

**Change (from Home)**

- Cancel with a reason and a live 48-hour notice that is green or amber.
- Then "Book a new time with Sarah" using real free-time chips, then Done.

**Visits**

- "+" Request a visit, the Requests list, and the next-visit hero with "View visit".
- Visit screen: facts, the pending-change banner, checklists by location, the "What happened" timeline, **Join** and **Test my camera and microphone** for telehealth, "I'll be there", and Change and Cancel _request_ sheets.
- The full pre-visit check-in sheet.

**My care** (a new tab)

- _My plan_:
  - Plan card with a precaution and goals (Started / Now / Aim plus a sparkline).
  - Home activities with **Log** and recent logs.
  - "I've read my plan" and "Ask a question".
- _Check-in_:
  - Four text questions, each with "Not applicable".
  - Save draft and Submit.
- _Progress_:
  - Goals and reports.
  - **Service agreements** with a Review/View web view.
  - A read-only invoice list.

**Me**

- _Header and footer_:
  - Header: MRN pill and status.
  - "My record" list: Profile · Funding and team · Documents · Payments · Referrals.
  - Footer cards: **Your details** (phone and emergency contact, save), **Sign-in details** (email, password, MRN), and "Request another service".
- _Profile_:
  - Edit details sheet.
  - Correct legal name or date of birth (identity request).
  - Change contact, with a 6-digit code (demo `246810`).
  - Communication preferences sheet.
  - Health record correction.
  - Withdraw a pending request.
- _Funding and team_:
  - "Show your NDIS number?" sheet (10 minutes, audited).
  - Representatives and their statuses.
  - 8 consents with help text and "Withdraw consent".
- _Documents_:
  - Detail sheet with facts only.
  - Upload sheet: file, kind, consent tick.
- _Payments_:
  - Invoice sheet: services, totals and receipt.
  - "Something looks wrong" query.
  - Pay sheet: Card / Bank transfer.
- _Referrals_:
  - Friendly statuses.
  - "Send information" sheet (answer and file).
  - "Withdraw this referral" sheet.

**Chat**

- Sending → Sent → Seen with a "Seen" label.
- "Not sent. Tap to retry".
- Typing indicator, and "connected live" / "Reconnecting…".
- Received attachments shown as voice note and PDF.
- Empty chat state.

### 1.3 Behaviour changes (same feature, different rules)

- **Two cancel paths, copied as they are.**
  - Home → Change cancels directly, then offers rebooking.
  - Visits → Cancel only sends a request ("stays booked until Scheduling replies").
- **The weekly check-in** is four free-text questions with "Not applicable", not a chip stepper.
- **Logging an activity**:
  - The real choices are Completed / Partially Completed / Skipped / Unable.
  - "Unable" needs a reason.
  - It's logged from the plan card, not an exercise screen.
- **Paying** shows "Payment processing" on the invoice afterwards. It isn't marked "Paid" straight away.
- **Uploads** show "In review". Opening a shared document marks it read and toasts "Marked as read".
- **Several actions run immediately with no confirmation** in the real app: "I'll be there", Withdraw (request), Withdraw this report, and Sign out. Copy that, but give each one a toast.

---

## 2. Screen-by-screen spec (what will be in the mock-up)

The same structure as the real app, and the same order as on screen. Copy is the app's own.

### 2.1 Signed out

- **Layout**: the reference design (logo, headline, illustration, dots). It carries the real controls:
  - Segmented control **Sign in / I have an MRN**.
  - The fields for the chosen mode.
  - **Continue** or **Sign in**.
  - **Sign in as Harper Nguyen** (quick sign-in).
  - "New to Medisense? Make a referral. No account needed." See decision B for whether the form sits inline or in a sheet.
- **States**: errors (as in the app), Choose password, Sent card, and Pending referral tracker. The presenter panel can show each one.
- **Referral overlay**: all 5 steps with their real fields, conditional fields, validation messages, review and consents.

### 2.2 Home

Header (logo, bell → Messages with unread badge, avatar with live dot → Me) · date · greeting · next-visit hero (countdown chip, date tile, time, discipline, Sarah, **Message**, **Change**) · Ask Medisense card (Report a concern, My follow-ups) · 3 stat tiles · For you today · Your care team · "4 more visits booked" · Getting you started journey.

**AI off**:

- The card becomes **Book or change a visit**.
- Ask mode and "Write with AI" are hidden.
- The booking agent stays.

### 2.3 Visits

- **Header**: "5 upcoming", "Visits" and "+".
- **Segments**: Upcoming (hero, This week, Later) · Past (36 appointments, newest first) · Requests (1).
- **Visit screen**:
  - Facts.
  - Pre-visit check-in, as the full form.
  - Before your visit, with checklists by location.
  - What happened.
  - Footer: Join / I'll be there, Change, Cancel.
  - Telehealth visits add "Test my camera and microphone" and **Join**, which opens a video-room web view placeholder: "Video visit · Occupational Therapy".
- **Request a visit sheet**: the real fields, with the right extras for each "Where".

### 2.4 My care

- **Segments**: My plan (1) · Check-in (1) · Progress.
- **Sheets**: Log activity, Ask about your plan.
- **Progress**: no coach or insights sections, because Harper has none (state toggle in the presenter panel), then Goals and reports, Service agreements (SA-01801, Signed → View) and Invoices.

### 2.5 Me

- **Header**, then **My record** (5 rows with badges), Your details card, Sign-in details card, Request another service, Sign out.
- Each row opens its pushed screen and sheets as listed in 1.2.

### 2.6 Messages and chat

- **Messages**: "Your care team", conversation rows (Sarah, unread, last message).
- **Chat**: text-only composer, typing, receipts, retry, attachment display.
- A message banner can be triggered from the presenter panel ("Simulate a message from Sarah").

### 2.7 Shared sheets

- **Ask Medisense / booking agent**: canned answers that use the server's real reply rules and wording.
- **Concern** and **Follow-ups**.
- **Rate visit**: stars, comment, thank-you.
- **Cancel or change**: cancel, then rebook, then done.

---

## 3. How the design handles what's new

The visual language stays (two themes, filled hero, tinted icon tiles, pill buttons, sheets from the bottom).

- **My care tab.**
  - Segmented control at the top, as on Visits.
  - Plan card: goals as Started / Now / Aim mini tiles with a sparkline.
  - Home activities as rows with a soft **Log** pill.
  - The sticky footer holds "I've read my plan" and "Ask a question".
- **Long forms.** The concern form, pre-visit check-in, referral steps and Request a visit all use the same patterns:
  - Large sheet, choice pills for single answers, tick cards for consents.
  - The primary button sits in a sticky footer.
  - The reason a button is disabled is shown under it.
- **Referral form.**
  - Full-screen overlay with "Step N of 5", a 5-segment progress bar, Back and Continue.
  - The review step has Edit links.
- **Booking agent.**
  - Chat layout with task cards.
  - Free-time chips grouped by day, using the day strip. This is the right home for the reference's calendar pattern, because these are real free times.
  - The proposal card shows Before and After plus a checklist.
- **Rebook after cancel.** Same chip pattern: up to 6 times, at most 2 a day.
- **AI surfaces.** Dashed draft edge, the hollow-diamond AI mark, source chips. No sparkles.
- **States.** Every list has the app's exact empty copy. The presenter panel can show loading, offline, AI off, the staff warning, caregiver view, and safety results.

---

## 4. Presenter panel (outside the phone)

- Theme switch.
- Jump to any screen.
- Reset.
- Toggles: organisation AI · loading · offline · caregiver signed in.
- "Simulate a message".
- Sign-in states: error · choose password · referral sent · pending referral.

None of this appears inside the phone.

---

## 5. Order of work

1. **Data layer.** Load Harper's captured JSON into the mock-up's seed and remove every invented value.
2. **Shell.** Tabs (Home, Visits, My care, Messages, Me), banner and presenter toggles.
3. **Signed out.** Sign-in modes, quick sign-in, Choose password, referral overlay (5 steps), Sent card, pending tracker.
4. **Home** and its sheets: Ask/agent, concern, follow-ups, rate, cancel and rebook.
5. **Visits**: tabs, visit screen, request sheets, pre-visit check-in, Join web view.
6. **My care**: plan, log, clarify, check-in, progress, agreements.
7. **Me**: record list, every sub-screen and sheet, both footer cards.
8. **Messages and chat.**
9. **Parity check.** Tick every line of the inventory against the mock-up. Add an automated click-through for each flow in both themes and with AI off. Take screenshots.

Each step lands as its own working state of the file, and nothing is committed until you say so.

---

## 6. Decisions (30 Nov 2026)

**A. Themes.** Appearance stays outside the app, as in the real app.

- It stays in the presenter panel. That panel stands in for the floating "Appearance" menu next to the device.
- For the mobile app, that menu will list only the two app themes, Green and Medisense.
- Nothing about appearance appears inside the phone. The Me → Appearance row and screen are removed.

**B. Sign-in layout.** Keep the current reference layout: illustration, slide dots, and buttons that open the real form in a sheet.

**Overriding rule from the client:** the mock-up must have exactly the features and functions of the real app. Nothing extra, nothing missing.
