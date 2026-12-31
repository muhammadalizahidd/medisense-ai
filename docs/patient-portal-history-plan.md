# Patient portal: care history

Plan written, approved by Ali and built on 30 Dec 2026. Section 10 lists where the build differs.
Sections 2 and 3 describe the portal before this work.

It adds to `docs/patient-portal-plan.md` and `docs/patient-portal-layout-plan.md`, whose rules stay:
four places across the top, no prices, and patients never see clinical notes, risks or recordings.

## 1. Goal

A patient, or the person who manages their care, can open any earlier therapy and see what it was
for, who they saw, the plans, how the goals ended, the visits and the documents. This still works
after care has finished.

## 2. What happens today

| History                    | In the portal now                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Finished therapies         | No page. A finished plan sits among current ones and still asks to be read, logged and checked in on |
| Earlier versions of a plan | Never shown, even if the patient could read them while they were current                             |
| How goals ended            | Start, now and goal only. Not whether each was achieved                                              |
| Past visits                | Listed, without the signed visit summary, which is saved                                             |
| Assessment summaries       | Phone app only                                                                                       |
| Discharge advice           | Phone app only                                                                                       |
| Reports and agreements     | In Documents, not grouped by therapy                                                                 |

## 3. Problems to fix first

These affect what is saved or who sees it, so they come before the new page.

1. **Coming back deletes the last discharge.** Accepting a returning patient sets `discharged` to null
   (`acceptance.ts`, `referral-accept.ts`, `referrals.ts`). The outcomes, advice and handover are lost.
2. **Discharge can show unfinished drafts.** `dischargePatient` marks every plan Completed, drafts
   included. The phone app then lists them, because it shows any completed plan. The website can too,
   if the plan has no sharing choices saved.
3. **The phone app ignores sharing.** `patientProgress` (`clinical.ts`) doesn't check whether the
   therapist shared a plan, or which goals. The website does.
4. **A discharged patient's plan still says Active on the website.** Discharge updates `plans` but not
   `planExt`, which the portal reads.

## 4. Where it goes

A fourth tab in **Care**: Plan, **History**, Documents, Therapy requests. The address is
`/patient/history`, and `/patient/history?therapy=<id>` opens one therapy, so Back and links work.

- **Plan** keeps only what is being followed now. Under each plan, "Earlier versions" opens History at
  that therapy.
- **After discharge**, Plan says care has finished, shows the therapist's advice, and offers "See your
  history" and "Request therapy".
- **Visits, Past** gains the visit summary in its detail panel.

The top menu stays at four places.

## 5. The History page

**The list.** One card per therapy, newest first, under "Current" and "Finished":

> **Occupational Therapy** · Finished
> Mar 2025 to Jun 2025 · With Emma Clarke
> 3 of 4 goals achieved · 12 visits · 2 plans · 3 documents

The same service taken twice makes two cards, each with its own dates. With six or more cards, a
search box and a multi-choice service filter appear.

**One therapy.** A single page, read top to bottom, with a rail for dates, therapists and documents:

1. **Summary:** what it was for, dates, every therapist who saw them, and how it ended.
2. **Goals:** where each started, where it ended, the goal, and Achieved, Partly achieved or Not
   achieved. Results the therapist recorded, never a made-up percentage.
3. **Plans:** newest first, with version, dates and "Replaced on 4 May". Opening one shows its goals
   and home activities as they were, marked "Earlier plan. Don't follow this one."
4. **Visits:** date, therapist, how it happened, and the signed summary. Ten first, then Show more.
5. **Documents:** assessment summaries, reports, visit summaries and agreements from this therapy.
6. **When care finished:** the therapist's advice for home.

Everything is read only: no logging, check-ins or "I've read my plan". "Ask about this" opens a chat
when a current therapist is there to answer, and otherwise shows how to contact the team.

**Therapy before Medisense.** A short section lists previous assessments the patient sent in, marked
"Sent by you", with Send a document. We don't rewrite them as Medisense records.

**Empty.** "Your history starts after your first visit", with a link to Visits.

## 6. What patients see, and what they don't

| Shown                                                    | Never shown                                       |
| -------------------------------------------------------- | ------------------------------------------------- |
| Plans the therapist signed and shared, shared goals only | Drafts, and plans or goals not shared             |
| The plain summary of a signed visit note                 | Clinical notes, assessment answers, recordings    |
| Released assessment summaries and reports                | Unreleased or withdrawn reports                   |
| Discharge reason and advice                              | Outstanding risks and the handover to other staff |
| Service agreements by name and date                      | Prices, invoices and payments                     |

- **Old precautions are left out**, because an outdated safety instruction could be followed by mistake.
- **Family access** follows existing scopes: goals and plans need Care plan, visits need Appointments,
  documents need Documents. A part that isn't shared is left out.
- **Not shared yet:** a therapist can share a Superseded or Discontinued plan as well as a Completed
  one. Signing a discharge lists plans that were never shared and offers to share them.

## 7. How it's built

**Data**

- `ClientDoc.pastDischarges[]`: each finished period is moved here when a patient returns.
- Discharge completes only plans that were signed; drafts become Discontinued. It updates `planExt`.
- One shared function decides which plans and goals a patient sees. The website, phone app, history
  and Ask Medisense all use it, replacing the separate rules today.

**Server**

- `src/server/portal-history.ts` groups plans, visits, assessments, reports and discharges by service
  request (`needId`), as the staff profile does. Older visits with no `needId` go to the therapy with
  the same discipline and dates. If two fit, they go under "Other visits", never to a guess.
- Therapists come from the visits and plans themselves, so a past therapist is still named after
  someone else takes over.
- `GET /api/patient/history` loads only when the page opens, so Home stays quick. It uses the signed-in
  patient and never takes a patient id from the browser.

**Screens**

- `portal-history-web.tsx`, from the portal's `ListPanel`, `GoalProgress`, `DateBlock` and
  `DocumentText`.
- The phone app gets the same history under Care, in its own layout.
- Ask Medisense can answer "What did I do in OT last year?" from this function. The page guide is
  updated too.

## 8. Order of work

1. **Fix section 3**, with tests: returning keeps the discharge, drafts never show, and both apps
   respect sharing.
2. **History data** and its access rules, with tests for each scope and each hidden item.
3. **Website:** the History tab, one therapy, the calmer Plan tab, and summaries in Past visits.
4. **Therapist side:** sharing older plans, and the reminder at discharge.
5. **Phone app, Ask Medisense and page guide.**
6. **Check** on a separate database: a current patient, one discharged, one who came back, two
   therapies at once, a plan with three versions, and family with partial access. Phone, tablet and
   desktop widths, then `pnpm check` and `pnpm build`.

Existing records: discharges already wiped can't be fully rebuilt. The activity log still has the date
and reason, but not the advice or outcomes. Drafts already marked Completed stay hidden, because the
shared function requires a signature. No live records are changed or removed by this work.

## 9. Decisions

Ali agreed to both on 30 Dec 2026.

1. **Plans the therapist never shared** stay hidden. Sharing one is easy (section 6), and signing a
   discharge lists any the patient hasn't seen.
2. **No "Save as PDF"** of the whole history until the page is in use.

## 10. Where the build differs

- The grouping rules are in `src/lib/live/portal-history.ts`, and the rule for what a patient sees is in
  `src/server/shared-plans.ts`. `portalHistory` in `src/server/portal.ts` puts them together.
- "Ask about this" is an Open Messages button with the team's phone number.
- Sharing a plan from the discharge form shares all of its goals. To share only some, the therapist uses
  Sharing on the plan itself.
- OT plans open in their assessment's workspace, which holds only the newest version. Each signed version
  there has a Sharing link to its own page (`/therapist/plans/<id>?tab=sharing`), and so does the
  discharge form.
- Opening an older assessment used to mark its released summary "Not released". The patient keeps it now,
  unless the report is reopened or withheld.
- A goal that ended with no recorded result shows where it ended, with no label.
- A plan's end date is never later than the discharge that finished it.
