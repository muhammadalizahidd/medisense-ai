# Intake in steps, and four admin screens

Asked for on 30 December 2026, from a call and four screenshots. Built the same day.

## The questions

The client's own referral form (Jotform, "Participant Referral Form") decides what is asked and what is compulsory, wherever we collect a referral or a patient: Intake, the public form at `/refer`, and requests from an account at `/refer/app`.

| Compulsory                                                                                                       | Optional                                                                |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Name, date of birth, address                                                                                     | Phone                                                                   |
| **Patient's email** (ours; the client's form leaves it optional)                                                 | Support coordinator, who signs, who books visits                        |
| NDIS number, plan end date, plan type, funding periods yes or no; plan manager company and email if plan managed | Funding period dates, codes for other programs, confirmation in writing |
| Preferred location                                                                                               | Details of the location                                                 |
| Behaviours of concern yes or no, known risk yes or no                                                            | Details of either, diagnosis, who must be present                       |
| At least one service we deliver, but only when an admin approves                                                 | How often, goals, comments, files                                       |

- A family member managed from somebody else's account needs no email.
- Someone who already has a record isn't asked for their email or plan again.
- A Yes to behaviours or risk is enough on its own. It is saved as "Yes, no details given" and still goes to the Clinical Lead.
- An unanswered yes or no stays unanswered. It never comes back as a No.

## Intake & matching

Revised the same day after the owner saw the first version: it opened on one person's warnings, used seven uneven steps whose numbers changed, had no count cards, and mixed matching into the form.

- **Two workspaces, one menu item.** Intake (`/care/intake`) decides who becomes a patient. Matching (`/care/intake/matching`) finds a therapist for whoever was approved.
- **Each opens on count cards and a plain list.** Intake: To review, Needs info, Emails to check, Waitlist, Records to finish, Declined. Matching: Needs a therapist, Waiting for an answer, Answer overdue, Matched. A card narrows the list; pressing it again shows everyone waiting.
- **Warnings belong to a case.** A possible duplicate, a clinical check or a missing answer appears only after opening that person.
- **Four steps of similar length:** Patient (with how they came to us), Funding and contacts, Care needs (services, visits, health and safety), Review. Numbers are fixed; a finished step gets a tick and an unfinished one says Incomplete.
- Next never traps anyone. Someone new starts at the first step; someone waiting opens on Review, which lists every answer with Edit beside it.
- Approve waits for the compulsory answers. Save for later needs only a name. Decline, Ask for info and Waitlist are under Other decisions.
- Approving shows the sign-in once, then offers "Match a therapist", which opens the person in Matching.
- A small field in a case's header goes to another person without going back to the list.

## No assigning

Any admin approves anyone directly. "Assign to me", the owner field, the "No owner" flags and the owner filter are gone from referrals. Tasks can still be given to a person.

## Other screens

- **Work and approvals:** the queue cards are at the top, then what needs you today.
- **Patients:** All patients is no longer highlighted when nothing is filtered.
- **Clinical oversight:** one line per therapist with a colour only on the worst figure in each column, status filters and search, cards that narrow the table, and a detail panel with Reports, Plans, Close-offs and Tasks, most late first.

## What a request from an account no longer asks

Emergency contact, how soon, a reason code and the safety alert chips. They aren't on the client's form.
