# Reference UI parity: progress

Plan: [reference-ui-parity-plan.md](reference-ui-parity-plan.md). Branch `feat/clinical-ink-parity`. Screenshots live in `.parity/` (ignored by git); `.parity/shots.py` writes the shot list (`python .parity/shots.py > list.json`, then `node scripts/parity-shot.mjs list.json --out .parity/<folder>`).

## Sections

- [x] 2. Baseline and tools
- [x] 3. Clinical Ink theme
- [x] 4. Shared parts
- [x] 5. Sidebar and shell
- [x] 6. Today
- [x] 7. Schedule and visit drawer
- [x] 8. Assessment steps 1 to 4
- [x] 9. Plan and goals
- [x] 10. Sessions list and session steps
- [x] 11. Notes and the AI note
- [x] 12. Review and progress report
  - Each goal is measured again with a decision; the COPM re-score stays as an optional fold, and no longer blocks a discharge.
  - The review and the report are signed separately. Reviews signed earlier count as report signed.
  - Sharing only names recipients today, so the button reads "Sign report" and says nothing is sent.
  - A signed review keeps a copy of the goals it reviewed, so plan v2 doesn't change the old report.
  - Plan actions can now name a goal (optional). Blocking a goal lists every overdue action.
  - Equipment, home program and open items are folded under the outcome; the session by session table follows the report's signature.
- [x] 13. Patient profile
  - Six tabs; old `?tab=` links land on the matching one. Therapies is the default, and the "Start assessment" card sits above it for any service waiting on the therapist.
  - History counts and lists previous signed versions; the current one is listed first and goes back to Current. Replaced versions open in a read-only drawer.
  - A replaced version counts only the visits made while it was followed.
  - "Plan managed" in the header is a new read-only field (`management`) from the patient's funding record.
  - "Book visit" and "Add therapy" show for office roles only, as therapists cannot book today.
  - Older records have no key results, interpretation, actions or session count, so those parts are left out rather than filled in.
- [-] 14a. Remaining therapist pages (dropped)
- [-] 14b. Everyone else (dropped)
- [ ] 15. Final acceptance (run; row 3 below is still open, so not ticked)

## Final acceptance results (15 Dec)

| #   | Check               | Result                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Commands            | **Partly passed.** Build, lint, type check and tests (76 files, 1737) pass. `pnpm check` still stops at its format step and `pnpm check:design` still reports 62 violations, both from before this work (see Baseline). Nothing new.                                                                                   |
| 2   | Frames              | Passed. All 19 frame screens were recaptured and compared. Differences left are data, controls the app already had, and the items under Decisions.                                                                                                                                                                     |
| 3   | One full run        | **Not done as written.** The whole chain ran on the test patient through the API calls the screens make, not by clicking through the browser. All steps passed, four PDFs downloaded and were read, and the profile was then checked in the browser (v2 current, v1 in History, read-only).                            |
| 4   | Old records         | Passed for assessments, plans, sessions and notes (10 records). No review signed before this work exists in Sarah's list, so that case was not checked in the browser.                                                                                                                                                 |
| 5   | Feature inventory   | Checked by searching the source for each label and call: all are present, renamed or moved. It was not a click test of every line, so the boxes below stay unticked. Renamed: Open clinical record → Clinical record, Open treatment → Open OT care, Sign discharge report → Sign review → discharge then Sign report. |
| 6   | Roles               | Permission tests pass. No separate browser pass for each role.                                                                                                                                                                                                                                                         |
| 7   | AI off              | Passed on seven screens, with the switch stubbed in the browser (the shared organisation setting was not changed). Server refusal rests on the unit tests. The full run was not repeated with AI off.                                                                                                                  |
| 8   | AI failure          | Messages show and typed text is kept (Today brief, note draft, session note draft). **There is no separate Retry button**: pressing the draft button again is the retry.                                                                                                                                               |
| 9   | Themes              | Checked Clinical Ink, Navy rail, High Contrast and Premium Dark. The unreadable Home visit tag in High Contrast was fixed.                                                                                                                                                                                             |
| 10  | Widths              | No sideways scroll at 1480, 1280, 1024, 768 and 390. Fixed on the way: goal titles overlapping and figures squeezed out on phones, and the Sessions table cut off beside the side rail.                                                                                                                                |
| 11  | Accessibility       | Keyboard walk through an assessment item, check-in, goals, the note step and the visit drawer. Fixed: no focus ring on the goal figure boxes, and a second press cleared a required check-in answer. Left: arrow keys don't move between choice pills (Tab does).                                                      |
| 12  | Regression controls | `/mobile/therapist` matches its before image apart from the time of day and unread count. `/mobile/patient`, `/login` and the video room have no before image; they load without errors and their code is unchanged.                                                                                                   |
| 13  | Clean-up            | No TODO or raw colours added. `KpiBand` stays, as pages outside the frames still use it. Seven files that were already unused before this work were left.                                                                                                                                                              |

The screenshot tool now uses a fake camera. Before that, one video room capture showed the real camera in the self view; the two image files were deleted.

## Baseline (before any change)

| Check               | Result                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`         | Failed: ESLint walked into old local worktrees under `.claude/worktrees/` (869k messages). Passes once `.claude/**` and `.parity/**` are ignored.                                                                                 |
| `pnpm typecheck`    | Passes                                                                                                                                                                                                                            |
| `pnpm test`         | 70 files, 1689 tests pass                                                                                                                                                                                                         |
| `pnpm format:check` | Fails on 667 files only because the Windows checkout has CRLF endings. With `--end-of-line auto`, 3 files: `.impeccable/hook.cache.json`, `design-reference/workflow-video/README.md`, `src/components/shell/workspace-menu.tsx`. |
| `pnpm check:design` | 62 violations already (email template, PDF theme, `lib/theme.ts`, `sign-in.css`, `sarah-day.tsx`, `system-stats.tsx`, `theme-menu.tsx`, `icon-badge.tsx`). New code must not add any.                                             |
| `pnpm build`        | Passes (prerender warnings on API routes are existing)                                                                                                                                                                            |

So the formatting check used during this work is `prettier --check --end-of-line auto` on changed files.

## Decisions

- Ignored `.claude/**` and `.parity/**` in ESLint and Prettier so the checks run; the old worktrees were left untouched.
- The `clinical` type set draws at 100% on desktop with a 244px sidebar, because the frames are full scale. Other type sets keep the 90% root size.
- Regression control "/overview" is `/` (there is no `/overview` route; the plan's path 404s).
- Button variants are unchanged: screens whose frames show a white button use `secondary`, instead of restyling `soft`.
- Avatars keep uploaded and stock photos; initials in ink circles show where there is none.
- The therapist's labelled sidebar drops the logo mark and keeps menu search behind an icon, to match the frames. Admin's long menu keeps the visible search box.
- The Follow-ups badge counts the same overdue list the Follow-ups page shows (care coordination rows), not the office work queue.
- Today keeps the old to-do list behind "See all n to-dos" under Other work. The therapy overview donut and the "Pending and upcoming" panel are not in the frames: the figure cards, Other work and the patients strip carry what they showed.
- The Setting filter narrows visits only; notes, follow-ups and messages have no setting.
- "To book" shows the three oldest plan reviews with "Show all", as the shared data has about a dozen overdue.
- AI suggestions only offers drafts that can really be made: a late note with session text behind it, and a pre-visit brief. There is no message-reply drafting service, so the frame's "Reply to Linh" row is not offered.
- A new pre-visit brief is saved on the appointment (`aiBrief`, optional), so it is drafted once.
- The greeting follows the time of day.
- From section 7 on (asked 14 Dec): screens first. Each section gets a type check and one comparison with its frame; tests, lint, build and phone layouts run once at the end. No changes to pages outside the frames; 14a and 14b are dropped.
- Schedule drops the three figure tiles and the "Notes to finish" box, which the frame does not have and which disagreed with the sidebar count. New patient requests show as one line when there are any.
- The visit drawer's Reschedule asks scheduling (the dialog the Schedule already used); Cancel opens the 48-hour cancel and rebook panel. "Check in here" keeps the in-drawer visit record, with offline drafts and ending early.
- The drawer's program block shows only the agreed limits a therapist could already see. Insurer, claim number and report due date are Finance's and are not shown.
- Two new optional saved fields: `onTheWayAt` on the visit, and access notes added from the drawer go to the visit's site details.

- Section 8: the nine functional areas with activities belong to the occupational therapy bank (`ot-home`); other templates use their own items in the same editor. Drafts without areas or results keep the old layout, checks and report.
- Section 8: areas suggested from the referral are ticked when an assessment is started (a keyword rule, marked Rule); older untouched drafts get a "Tick these" line, so opening one never writes to it.
- Section 8: the clinical interpretation keeps Dictate but no longer offers "Write with AI" (plan decision 8).
- Section 8: reports with measured results use the numbered layout (screen and PDF); signed and older reports keep the sample-report layout. The signer's registration is stored with the signature.
- Section 9: starred measured results are offered as goals with the baseline locked from the assessment; a measured goal needs a target before signing.
- Section 9: planned visits fall on weekdays and skip public holidays unless the therapist picks the days. The single weekday choice is kept (the frame shows several days).
- Section 9: an action with a due date becomes one follow-up when the plan is signed. Actions added after signing do not yet make one.
- Section 9: every plan's report (screen and PDF) uses the new layout. Referrer and GP print only when the record has a referral source; attainment levels print only if written.
- Section 9: screenshots of the draft and report used in-browser stand-ins on a signed plan. Signing, sending and the follow-ups still need the test-patient run in section 15.
- Section 10: a measured goal takes today's figure in its own unit (saved as an ordinary activity, method "Goal measure"); other goals keep the five-word rating. The plan's progress updates when the session is signed.
- Section 10: signing from the four steps needs a result or reason for every goal (plans in force only), a note of 50 characters ticked as checked, and an end time. The full record and phone app keep their own rules.
- Section 10: recording consent now starts at "No" (it was on by default).
- Section 10: a note is "Late" 48 hours after the visit, the rule already used elsewhere, not 2 business days.
- Section 10: the reasons for "not measured" are the plan's list, not the frame's.
- Section 10: a near fall or fall raises a Clinical Lead task, as an adverse event does.
- Section 10: step screenshots used in-browser stand-ins; saving and signing need the section 15 run.
- Section 11: the note page is the three steps of the frames; Share and History are under More, and old `?tab=` links still work. The notes list and other note pages are not in a frame, so they keep their layout.
- Section 11: there is no service that suggests follow-ups from a note, so the card lists the follow-ups raised at the visit instead of the frame's AI suggestions.
- Section 11: the checks card shows only what the rules really check (conflicts, unsupported statements, measures, uncertain words, risk wording), marked Rule, not the frame's "no diagnosis added".
- Section 11: travel distance is not on the visit record, so Time & billing shows time, setting and program.
- Section 11: this visit's own observations, transcript and activities are ticked as sources when nothing has been chosen; nothing is sent until a draft is asked for.
- Section 8: screenshots used an in-browser stand-in for the saved data, so nothing was written. Saving and signing an item result still need a run on a test patient (section 15).

## Test data created

All on one new fictional test patient, in the shared database. Nothing else was created, changed or deleted.

- Patient Fergus Thornquist (`tp06`, `fergus.thornquist@example.test`), MRN-15122026-0001, therapist Daniel Okafor.
- Visits APT-1002088 to APT-1002091.
- One OT service need, assessment ASM-00503 (signed).
- Treatment plan TP-00473: v1 (superseded) and v2 (active).
- Sessions SES-000189 and SES-000190 (completed, notes signed).
- Plan review and progress report (signed).
- Note DOC-00114 (drafted by AI, signed).
- Follow-up tasks made by rules, including TASK-000890 to TASK-000896.

## Open items

- The demo accounts have saved appearances (Sarah: Green at the start, Navy rail with the Instrument type on 15 Dec), and a saved choice wins, so they don't show Clinical Ink until someone picks it under Appearance. This work changed no stored preference.
- Actions added after a plan is signed don't create follow-ups. Follow-ups made from a plan appear under Tasks (My tasks), not on the Follow-ups page.
- Arrow keys don't move between choice pills, and pressing a chosen pill clears it on optional fields (as before this work).
- `route-permissions.test.ts` timed out once while the dev server and build were running; it passes on its own (397/397).

## Feature inventory (before)

Extracted from the source. Section 15 checks that each entry still works or says where it moved.

### Today /therapist/home

Files: today-page.tsx

- [ ] Buttons: Join video visit / Continue visit / Start visit · See all
- [ ] Saved actions: none
- [ ] API calls: /api/care/therapist · /api/care/workspace
- [ ] Links: /therapist/schedule

### Schedule /therapist/schedule

Files: my-schedule.tsx, therapist-billing.tsx, visit-sheet.tsx

- [ ] Buttons: Back · Back to today · Cancel · Check in · Confirm · Confirm travel / Confirm delivery · Continue visit / Start visit · End early · End visit as incomplete · End visit early · Keep the saved version · Next week · Not started · Preparing… / AI briefing · Previous week · Request change · Save and check out · Save progress / Save on this device · Send to scheduling · Use this device&apos;s notes
- [ ] Saved actions: confirm · travel
- [ ] API calls: /api/care/billing/lines/:id · /api/care/schedule/mine · /api/me/billing · /api/visits · /api/visits/:id/abort · /api/visits/:id/ai-briefing · /api/visits/:id/briefing · /api/visits/:id/checkin · /api/visits/:id/checkout · /api/visits/:id/session
- [ ] Links: /therapist · /therapist/patients/:id · /therapist/sessions/:id

### Patients /therapist/patients

Files: patient-list.tsx

- [ ] Buttons: Clear search
- [ ] Saved actions: none
- [ ] API calls: /api/care/therapist · /api/care/workspace
- [ ] Links: /messages

### Patient profile /therapist/patients/[id], /care/[clientId]

Files: profile/patient-profile.tsx, profile/treatments.tsx, profile/care-parts.tsx

- [ ] Buttons: Add a service · Book a visit · Continue assessment · Discharge · Funding and agreements · Intake: to complete · Message · Open · Open clinical record · Open next visit · Open treatment · Progress review · Start assessment · Start initial assessment
- [ ] Saved actions: none
- [ ] API calls: /api/care/assessments · /api/care/clients/:id · /api/care/intake/settings · /api/care/patients/:id · /api/care/plans/:id/sessions
- [ ] Links: /care/funding/:id · /care/referrals/:id · /messages · /therapist/assessments/:id · /therapist/patients/:id

### Clinical work /therapist/records

Files: clinical-work.tsx

- [ ] Buttons: + Add follow-up · + Book an assessment / + Book a session · Cancel · Export · Mark done · Next page · Previous page
- [ ] Saved actions: status
- [ ] API calls: /api/care/assessments · /api/care/coordination · /api/care/coordination/:id · /api/care/sessions
- [ ] Links: /care/assessments/:id · /care/sessions/:id

### Care workspace header, tabs, assessment steps

Files: unified/workspace.tsx, unified/assess-header.tsx, unified/steps.tsx, unified/assess-tabs.tsx, unified/assess-step.tsx, unified/before-start.tsx, unified/also-record.tsx, unified/report-tabs.tsx, unified/report-document.tsx, unified/rail.tsx

- [ ] Buttons: · · (complete) · Add · Add comment · Add observation · Add one in the plan · Add score · Add section · Assessment / Sessions · Cancel · Choose the next step · Delete comment · Edit report · Go to the treatment plan · I confirm this report is accurate and reflects my clinical judgement. · I have told the Clinical Lead (creates a task for them) · Leave out / Include · Next: · Next: Plan & goals · Open PDF / Preview PDF · Opening… / Open for editing · Pick the areas · Plan PDF · Remove · Report PDF · Reset · Sign report · Take out of report / Add to report · View report Edit report · Write it in Interpretation
- [ ] Saved actions: observe · ot-comment · ot-observation-remove · ot-report-extra · ot-report-section · ot-review · reopen · score · sign
- [ ] API calls: /api/care/assessments/:id/pdf · /api/care/patients/:id · /api/care/plans/:id · /api/care/plans/:id/pdf
- [ ] Links: /api/care/assessments/:id · /api/care/plans/:id

### Plan & goals

Files: unified/plan-tab.tsx, unified/plan-editor.tsx, unified/plan-goals.tsx, unified/plan-schedule.tsx, unified/plan-actions.tsx, unified/plan-agree.tsx, unified/plan-summary.tsx, unified/plan-rail.tsx, unified/plan-edit-button.tsx, unified/plan-visual.tsx (not found: unified/plan-agree.tsx)

- [ ] Buttons: · · Add · Add goal · Add your own · agrees to this plan, its goals / and / s / the number of sessions · Back to the plan · Back to the plan / View as report · Book session / s · Close / Edit · Done / Edit · Edit treatment plan · Full plan record · Go to the report · I have considered the precautions: · Open PDF / Preview PDF · Remove goal · See sessions ( ) · Send for review · Show fewer · Signing… / Sign plan · Start the plan · View as report
- [ ] Saved actions: book-sessions · goal-gas · goal-remove · intervention · intervention-remove · move · ot-plan · revise
- [ ] API calls: /api/care/plans · /api/care/plans/:id/pdf
- [ ] Links: /api/care/plans/:id · /therapist/plans/:id

### Sessions list and session steps

Files: unified/sessions-list.tsx, unified/sessions-tab.tsx, unified/session-page.tsx, session-workspace.tsx, session-list.tsx

- [ ] Buttons: Add addendum · Add attendee · Back · Book more · Book them from the plan · Cancel session · Check in · Clear · Correct times · Did not attend · Draft note with AI · Edit · End session · Everyone now agrees · Finish · Go back to the goals · Go to the plan · I&apos;ve reviewed the AI draft · Keep this version · My sessions / Sessions · New activity · Next: · Next: Goals · Next: Goals / Skip to goals · Next: Note · Next: Record / Goals · Open all tabs · Open assessment · Open video room · Pause Resume · Prepare again / Prepare brief · Remove · Save · Save changes · Save changes / Record activity · Save draft · Save sections for this visit · Save verification · Sign note · Sign session · Step · Step · done / · Stop and escalate / Update safety · Stop: unsafe to proceed / Check in and start · Use · Write the note with AI
- [ ] Saved actions: addendum · ai-brief · ai-note · assessment-sections · attendee · cancel · check-in · checklist · details · end · intervention · no-show · note · remove-intervention · resolve-conflict · safety · times · verify · verify-ai
- [ ] API calls: /api/care/plans/:id · /api/care/sessions · /api/care/sessions/:id · /api/care/sessions/:id/goal-progress · /api/care/sessions/:id/ot-recording
- [ ] Links: /telehealth/room/:id · /therapist/assessments/:id

### Review & reports

Files: unified/progress-tab.tsx, unified/review-rail.tsx

- [ ] Buttons: Back to the review · Go to the plan · I reviewed the scores and session records with the patient. · Open PDF / Preview PDF · optional · PDF · Signing… / Sign discharge report / Sign review · View
- [ ] Saved actions: ot-review-sign
- [ ] API calls: /api/care/assessments/:id/pdf · /api/care/plans/:id/pdf
- [ ] Links: /api/care/assessments/:id · /api/care/plans/:id

### Notes /therapist/documentation and one note

Files: notes-page.tsx, doc-workspace.tsx

- [ ] Buttons: Add addendum · Approve and co-sign · Clear search · Delete capture · Generate again / Generate draft · Keep this version · Microphone not working? · My documentation / Documentation · New note · Participant consented to AI processing · Pause · Redact · Reject · Request changes · Resolve · Resume · Save · Save correction / Confirm as heard · Save edit / Accept / Reviewed · Save observations · Save selection · Share summary · Sign and send to supervisor / Sign note · Start · Stop and transcribe · Try again
- [ ] Saved actions: addendum · co-sign · consent · dictation · generate · observations · redact · resolve · resolve-sync · review · section · segment · share · sign · sources
- [ ] API calls: /api/care/documentation · /api/care/documentation/:id
- [ ] Links: none

### Follow-ups /therapist/coordination

Files: tasks-page.tsx, coord-task.tsx

- [ ] Buttons: Accept · Acknowledge receipt · Add · Approve · Cancel task · Clear search · Complete task · Dismiss · Draft handover summary with AI · Escalate · Keep this version · New task · Reassign · Record attempt · Reopen · Return for changes · Send handover · Send secure message · Send to Scheduling · Tasks
- [ ] Saved actions: acknowledge · assign · attempt · cancel · checklist · comment · draft-summary · escalate · handover · patient-message · priority · reopen · resolve-conflict · review · send-scheduling · status · suggestion
- [ ] API calls: /api/care/coordination · /api/care/coordination/:id
- [ ] Links: none

### Reports /therapist/progress

Files: therapist-reports-hub.tsx, episode-workspace.tsx

- [ ] Buttons: + · Confirm as clinician · Create report · Progress and reports · Reassessment · Record observation · Refresh · Revise target · Save and continue next visit · Save finding · Save observation · Save revision · Set progress status · Sign discharge · Sign reassessment · Start reassessment · Verify
- [ ] Saved actions: checklist · discharge · goal-status · observation · request-report · review-finalise · review-item · review-pause · revise-goal · start-review · verify-observation
- [ ] API calls: /api/care/progress/:id · /api/care/reports/therapist · /api/care/reports/therapist/:id
- [ ] Links: /care/reports/therapists
