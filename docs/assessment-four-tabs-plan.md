# Assessment workspace: nine tabs to four

Status: build steps 1 to 4 (section 8) are done: frame, rating block, all four assessment steps. Plan & goals is done too (12 Dec 2026): a four-part draft editor, then the signed goals view with Edit treatment plan and View as report. Sessions and Review & reports follow their mock-ups too. The discharge reason, why goals fell short and who the report is for are headed lines inside the review comments (`src/lib/live/review-paper.ts`), because the record has no fields for them. Step 6 is not done.

## 1. Goal and limits

Lay the assessment workspace (`src/features/live/unified/`) out like the four approved mock-ups: four tabs, four steps inside the first tab, one "Next" card on the right.

**Layout and design only.** These files do not change:

- `src/server/**`, `src/app/api/**`
- `src/lib/live/ot-flow.ts`, `templates.ts`, `assess.ts` (questions, options, rules, signing checks, report text)
- the PDF and `report-paper.ts`

Every control keeps sending the action it sends today. Question wording, answer options and saved values stay the same.

## 2. Where everything goes

| Today          | New place                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Scenario       | **Assessment**, step 1 Choose areas                                                                                                        |
| Assess         | **Assessment**, step 2 Assess                                                                                                              |
| Clinical notes | Removed (decided 12 Dec 2026): the interpretation is the one place for notes. Notes already saved show read-only in **Assessment**, step 3 |
| Findings       | Split between steps 2 and 3 (table below)                                                                                                  |
| Report         | **Assessment**, step 4 Report & sign                                                                                                       |
| Remarks        | **Assessment**, step 4, under the report: Final remarks, Comments                                                                          |
| Treatment plan | **Plan & goals**                                                                                                                           |
| Sessions       | **Sessions**                                                                                                                               |
| Progress       | **Review & reports**: summary, goal charts, re-score, sign review, then Report PDF, Plan PDF                                               |

Findings, piece by piece:

| Piece                                                            | New place                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Observed activities (activity, help, where, how, supports, note) | Step 2, left list, under "Also record"                             |
| Standardised assessments (instrument, score, note)               | Step 2, left list, under "Also record"                             |
| COPM priorities table                                            | Step 3, and "Rated so far" in the right rail during step 2         |
| Flags, suggested recommendations (Agree)                         | Step 3, "Suggested from your answers", as tick rows                |
| Strengths, limitations                                           | Step 3, Strengths card                                             |
| Interpretation and its quick phrases                             | Step 3, Clinical interpretation card                               |
| Agreed next step, who, by when                                   | Step 3, same card. All six next steps stay, not the mock-up's four |

Right rail, piece by piece:

| Today                                     | New place                                                  |
| ----------------------------------------- | ---------------------------------------------------------- |
| Next step                                 | Accent-coloured "Next" card, same logic, on every tab      |
| Progress per section                      | Counts in the step 2 left list and on the step cards       |
| "Optional, not done yet"                  | Step 4, under Before signing                               |
| Treatment plan (ref, counts, review date) | Rail card on Plan & goals, Sessions and Review & reports   |
| Report PDF, Plan PDF, signed line         | Step 4 and Review & reports. Plan PDF also on Plan & goals |
| Offline / unsaved message                 | Stays directly above the tabs                              |

## 3. Frame (every tab)

1. **Breadcrumb:** Back, Clinical work, patient and discipline.
2. **Patient header:** initials, name, status tag, plan status tag, consent tag, Live badge. Meta line: MRN, age and date of birth, suburb, funding, therapist, purpose, visit type, next visit, assessment reference. Chips: precautions and escalation flag in red, reason for referral in grey.
   - Funding is not on the assessment record. Read it from the existing `GET /api/care/patients/[id]`, and leave it out if that fails.
   - "Lives alone" in the mock-up has no field behind it. Show only recorded precautions.
3. **Journey bar:** Assessment, Treatment plan, Sessions, Review, Discharge. "Booked" loses its own bar; its count moves under Sessions ("4 of 6 booked, 1 done"). Discharge is complete when a signed review's outcome is Discharge.
4. **Four tabs:** Assessment, Plan & goals, Sessions, Review & reports.

## 4. Assessment tab

Four step cards run across the top. Each shows a number or tick, a title and a live count. All can be opened at any time, as today.

### Step 1. Choose areas

- The bank's own areas as tick cards, three across. Occupational therapy home visits show their six scenarios; other templates show theirs. The mock-up's nine names are the Functional Capacity template's, so they appear only there.
- **Before you start:** Consent given, then who is present (`presentOptions`).
- **History and precautions:** `precautionOptions`, plus "+ Add".
- Rail: Next card, then "From the referral" (reason and referral details).

Before you start and History use fields the flow already stores and the server already accepts (`consentAssess`, `present`, `precautions`), but which no screen shows today. This also ends the permanent "Consent not recorded" tag. The report's fixed sentence will read "Consent to assessment recorded at intake"; changing it is outside this plan.

### Step 2. Assess

- **Left list, "Your areas":** Core questions, then each chosen area with "3 of 4". Below, "Also record": Observed activities, Standardised assessments. One area shows at a time.
- **Right:** one row per question. Closed rows show the question, the saved answer and any flag, or "To do". One row is open at a time, starting at the first unanswered one.
- Observed activities uses the mock-up's Help needed / How you know / Note layout, because it has those fields. The mock-up's "Measure" boxes exist nowhere in the data, so they are **not** added.
- Rail: Next card naming the next unanswered question, "Rated so far" (COPM performance and scores), "Flags so far" with the Rule mark.

#### Two levels, never three

1. **Level 1:** tap a question, its answers open.
2. **Level 2:** pick an answer, its follow-ups open in **one** panel beneath, headed "Because you chose: Two or more".

Anything deeper joins that same panel instead of indenting again. Only one chain in the bank goes a third level deep: falls, could they get up alone, how long on the floor. Its third question appears directly below the second, at the same indent.

#### The 1 to 10 ratings

Today each chosen activity shows its ratings **twice**: as follow-ups reading "How important is it?" with no activity named, and again in the COPM card below. Both save to the same fields, so only one is needed.

Keep one block per activity, headed and always labelled:

> **Showering** · Self-care · rated by the patient
>
> | Heading          | Question shown                             | 1 means       | 10 means            |
> | ---------------- | ------------------------------------------ | ------------- | ------------------- |
> | **Importance**   | How important is it?                       | Not important | Extremely important |
> | **Performance**  | How well do you do it now?                 | Not able to   | Very well           |
> | **Satisfaction** | How satisfied are you with how it is done? | Not satisfied | Very satisfied      |

- The scale is 1 to 10, as in the COPM card. An old answer of 0 still shows, as an extra 0 button, so nothing saved disappears.
- The block's heading explains its purpose: "Canadian Occupational Performance Measure (COPM). These ratings become the starting point for the goals."
- The two pain questions stay 0 to 10, headed **Pain level**, with ends "No pain" and "Worst pain".
- The re-score in Review & reports uses the same block, with the baseline beside it.

### Step 3. Interpretation

- **Suggested from your answers** (Rule): flags as tags, then recommendations as tick rows with the answer each came from. Ticking does what Agree does today.
- **COPM priorities** table, when there are ratings.
- **Strengths** and **Limits of this assessment**.
- **Clinical interpretation** (Required): text box, quick phrases, then Agreed next step, who and by when.
- The mock-up's separate Recommendations pills ("OT sessions", "Carer training") are a new list. The ticked suggestions already fill that role, so they are **not** added.

### Step 4. Report & sign

- Report preview in a framed panel, with Edit wording and Open PDF. The document keeps its current layout so it still matches the PDF; only the frame changes. Section editing, reset, leave out and add a section all stay.
- Final remarks and Comments below it. Comments can still be added after signing.
- **Rail, Before signing:** a tick list (consent, areas assessed, ratings, interpretation, next step). Only today's real blockers stop signing; the rest read "Optional". The confirmation tick, the "told the Clinical Lead" tick and Sign assessment sit here.
- If no next step is chosen, say so next to the button: "No next step chosen. This signs as report only." This is wording; the rule is unchanged.
- **Rail, After signing:** what happens, taken from the chosen next step. Once signed: signature, Edit report (reopen), link to Plan & goals.

## 5. The other three tabs

Contents and behaviour stay exactly as they are; they take the new cards, pills, headings and rail.

- **Plan & goals:** start, goals, sessions, agreement, sign, book, revise, actions, home program, notes, report view.
- **Sessions:** table and the four-step session window. It is done (12 Dec 2026) as a full page, not a pop-up: Check in, Record, Goals, Note & sign, then back to all sessions. Goals now come before the note, and signing sits with the note.
- **Review & reports:** summary, goal charts, re-score, comments, outcome, next review, sign, then the documents.

## 6. Look

- Tokens only, no new hex in components.
- **Colours follow the Appearance setting** (decided 12 Dec 2026). The mock-ups' green stands for the accent: the Next card, step cards, buttons, links and ticks use the accent tokens, so they change with the theme, accent and light or dark.
- Plan & goals is pinned to green today (`data-plan-green` in `plan-tab.tsx`, rule in `globals.css`). Remove the pin so all four tabs match, after checking nothing else uses it.
- **All buttons use the theme's primary colour** (decided 12 Dec 2026; green in Navy rail). Main actions and chosen pills are filled; other buttons are a light tint of it with primary text. Chosen areas: accent edge and tint. Next card: solid accent, button in the surface colour. The solid card goes past `CLAUDE.design.md` section 4, so record it there as an approved exception.
- The app's own typeface stays. Icons replace the emoji. "Patient", never "client".
- Under 1280px the rail moves below the content. On phones the step cards become a 2 by 2 grid, the area list a scrolling row, and each rating row wraps to two lines of five.

## 7. Links that must keep working

Old addresses (`?tab=assess`, `findings`, `report`, `plan`, `sessions`, `progress`, `remarks`) come from the patient profile's treatment cards and from the signing checks in `ot-flow.ts`. Keep all nine names as addresses and map each to a tab and step in one table in the workspace. No caller changes. Anchors such as `fi-interp`, `rp-sign`, `pl-book` and `pr-review` stay on the same cards, and opening one also opens the right step, area or row.

The "COPM ratings" reminder points to an anchor that doesn't exist and shows for disciplines without COPM. Fix both where the list is displayed.

## 8. Build order

| Step | What                                                                  | Files                                                                            |
| ---- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1    | Frame: header, journey, four tabs, address map, step cards, Next card | `workspace.tsx`, `context.tsx`, new `steps.tsx`, `rail.tsx`, `globals.css`       |
| 2    | Shared look: pills, rating block, question row                        | `bits.tsx`, new `rating.tsx`                                                     |
| 3    | Steps 1 and 2, with the two-level questions                           | `assess-tabs.tsx`, new `question-row.tsx`, `flat-questions.ts`                   |
| 4    | Steps 3 and 4                                                         | `report-tabs.tsx`                                                                |
| 5    | Plan, Sessions and Review restyled                                    | `plan-tab.tsx`, `plan-visual.tsx`, `sessions-tab.tsx`, `progress-tab.tsx`        |
| 6    | Guides that name the old tabs; design exception noted                 | `lib/page-guides.ts`, `lib/knowledge/*` where they name tabs, `CLAUDE.design.md` |

Each step leaves the workspace working.

## 9. How we prove nothing was lost

- **Questions:** a test goes through all 18 templates and checks that the new two-level list shows exactly the questions `walk()` returns, in the same order, for every answer that opens follow-ups.
- **Addresses:** a test checks that all nine old tab names, and every tab named by the signing checks, reach a place.
- **Saved actions:** list every action type the workspace sends before and after. None may go missing.
- **No backend change:** `git diff --stat` shows nothing under `src/server`, `src/app/api` or the files in section 1.
- **By hand:** one OT and one physiotherapy assessment, from choosing areas to signed review. Also: signed and locked, reopened, offline, escalation flag, office read-only view. Widths 1440, 1024 and 390; Blue, Green and dark.
- `pnpm check`, `pnpm build` and the test suite pass.

## 10. Not included

- Phone assessment screen (`app-assessment.tsx`) and the office status-only view.
- The rule that signing without a next step can close the service. The screen will warn; changing the rule is a backend change.
- Treatment cards on the patient profile, which keep their "Booked" bar.
