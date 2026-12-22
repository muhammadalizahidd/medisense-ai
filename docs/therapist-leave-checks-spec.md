# Therapists, leave and checks: full workflow

Agreed 22 December 2026. The images in `design-reference/new therapist leave flow/` are the approved screens; this page is the brief behind them. The figures in the images are the example data the screens open with.

## How it connects

1. Admin adds a new therapist. They're invited and upload their registration and checks.
2. The clinical lead verifies them. Until then they can't be booked.
3. The therapist manages hours, leave and checks in their own profile. Every change goes to HR.
4. HR plans every visit affected, then approves. Only then are families told.
5. Booking and the calendar always respect working hours, held and approved leave, public holidays, closures, region, settings and expired checks.
6. When a therapist leaves, every patient is handed over before the last day.

Not shown anywhere: pay rates, earnings or timesheets. The reason for personal leave is seen by HR only. Therapist names, therapies, regions and working days match the live portal.

## Screens

| #   | Screen                                                                     | Who           | Where                           | Image                              |
| --- | -------------------------------------------------------------------------- | ------------- | ------------------------------- | ---------------------------------- |
| 1   | My availability: request a change of hours                                 | Therapist     | `/profile?tab=availability`     | `328603bf`                         |
| 2   | Request leave                                                              | Therapist     | `/profile?tab=leave`            | `9a3214b3`                         |
| 3   | Registration and checks                                                    | Therapist     | `/profile?tab=checks`           | `22dfde1e`                         |
| 4   | I'm unwell today                                                           | Therapist     | Today and the profile menu      | `eb4929f5`                         |
| 5   | Therapists list                                                            | Admin         | `/care/therapists`              | `3f903b34`                         |
| 6   | Staff record                                                               | Admin         | `/care/therapists/[id]`         | `265a0d44`                         |
| 7   | Add a therapist                                                            | Admin         | `/care/therapists/new`          | `f8ac4f37`                         |
| 8   | Therapist leaving                                                          | Admin         | `/care/therapists/[id]/leaving` | `53879719`                         |
| 9   | People and HR: leave requests (and changes of hours, who's away, balances) | HR            | `/care/hr`                      | `ee2bb82e`                         |
| 10  | People and HR: registration and checks                                     | Clinical lead | `/care/hr?tab=checks`           | `0791f6f0`                         |
| 11  | Opening hours and closures                                                 | Admin         | `/care/schedule?view=closures`  | `efbc31cd`                         |
| 12  | Connected: Book a visit, Calendar week, Work and approvals                 | Admin         | existing screens                | `f1e3876e`, `a799496a`, `a2103994` |

### 1 My availability

Tick days on or off, set start and finish times, Ongoing or For a set period, a start date and a reason (HR only). A time bar per day, removed hours striped. The weekly total updates live (38 h to 36 h). Visits in the removed hours are listed; admin offers those families new times after approval. Send for approval: current hours stay until approved, and the decision arrives as a notification. Side panel: region, starting suburb, longest drive, most visits a day, settings; public holidays already blocked; past requests with status and decline reason.

### 2 Request leave

Balances in days and hours, training days used, next public holiday. Type (Annual, Personal or carer's, Training, Unpaid, Other), first and last day, whole day, morning, afternoon or hours, an optional note for HR. Working days and hours are counted at once; public holidays never count. Checks before sending, the same ones HR sees: balance, notice (14 days for annual), nobody else in the same therapy and region away, booked visits ("Admin plans"), reports due. Away message. Sending holds the days at once.

### 3 Registration and checks

"Registration and checks" replaces "Credentials" everywhere. AHPRA registration, indemnity insurance, first aid and CPR (all visits); Blue Card (anyone under 18); NDIS worker screening (NDIS participants); driver licence and car insurance (home and community visits). Banner says whether they can take new patients. Add or renew, awaiting review, verified. Full years on every expiry. Renewing opens on the row, and the current copy stays valid until its own expiry.

### 4 I'm unwell today

Just today, today and tomorrow, or not sure yet, each with its number of visits. Tell admin records personal leave, sends an urgent item to Work and approvals and puts the visits into Change requests. More than 2 days in a row asks for a medical certificate.

### 5 to 8 Therapists

- **List:** all 26, those needing action first; five cards; tabs All, Needs attention, Pending verification, On leave this week; filters; "Needs attention" says exactly what to do; Export CSV, This week's capacity, Add therapist.
- **Staff record:** the waiting change of hours with Decline and Approve, working pattern, who they can see, registration and checks, caseload, leave. No patient rating and no pay.
- **Add a therapist:** the checks needed are worked out from therapy, programs and settings. Invited, sends documents, pending verification, active.
- **Leaving:** last day and reason (HR only); each patient gets a new therapist, suggested by therapy, region, service and room; Confirm is off until every patient has one.

### 9 and 10 People and HR

- **Leave requests:** ready, not ready, and "not decided in time". Check, plan each visit (cover, move, telehealth, cancel; "Ask family" when they must agree), decide. Approve is off until every visit is ready. Decline needs a reason the therapist sees.
- **Registration and checks:** only the clinical lead verifies or rejects. Admin can view and ask for a document. Shows which booked visits stay and which are blocked.

### 11 Opening hours and closures

A closure has a name, date, whole day, from a time or several days, and who it applies to. The number of visits affected shows before saving; they go to Change requests. Queensland public holidays are always blocked.

### 12 Connected screens

- **Book a visit** checks working hours, leave, held days, holidays, closures, setting, checks and region. "Not offered for this visit" lists who isn't and why; another region shows with a warning.
- **Calendar week** shows closures and holidays as blocks and leave per therapist.
- **Work and approvals** has a People and HR card with the same count as the menu.

## Rules

- Leave sent: the days are held. Approving is off until every visit is planned.
- Not decided before the start date: listed as "not decided in time" and HR is alerted.
- A change of hours needs HR approval; the old hours stay until then.
- Public holidays and closures are never counted as working days. Balances are in days and hours.
- Pending verification can't be booked. An expired check can't be booked for what it covers, and those visits go to Change requests. Reminders at 90, 60 and 30 days.
- Therapists are only offered in their own region unless admin overrides with a warning.
- Leaving: Confirm is off until every patient is handed over.
- Unwell: personal leave plus visits to Change requests.
- No pay or earnings shown to therapists.

## Live site issues this fixes

1. Christmas Day wasn't blocked.
2. Pending leave didn't hold days, and its check said "No booked visits".
3. Requests stayed pending after their dates.
4. A South therapist had visits in North suburbs.
5. Therapists pending verification could be booked.
6. Expiry dates showed no year.
7. Blue Card wasn't tracked.
8. The header showed the wrong signed-in name.
9. Therapists changed working days without approval.
10. A public holiday was counted as a leave day (8 instead of 7).
