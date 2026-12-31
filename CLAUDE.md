# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Medisense is a clickable **sales demo**, not a production system. It is built for one prospect, Neil Hensley (Director of Clinical Services at the fictional Medisense). Product name: **Medisense Clinical Operations & Supervision Intelligence Platform**. It tells one 10-minute, six-step story (requirements agreed after the second meeting):

> Leadership dashboard → Sarah is At Risk, and why → AI drafts her case note, clinician approves → attention queue surfaces service gaps → supervision brief is ready → Team Capacity suggests reviewing rebalancing to Emma, protecting continuity of care.

The message is "systems supporting therapists", never "AI replacing therapists".

Optimise for, in order:

1. **Polish and narrative flow** over backend depth.
2. **Believable, consistent synthetic data.** Every figure must agree across screens.
3. **Full, data-rich pages.** The user wants every screen dense with premium charts and filters that actually change what is shown. Sparse pages are a regression.
4. **Visible guardrails.** Draft labels, Accept/Edit/Regenerate, "requires review" wording, an audit trail, and recommendations that never auto-act. This is what sets it apart from a generic AI dashboard.

## Current state (branch `build/initial-demo`)

- All screens are built. See the route table in [README.md](README.md) and the connected story below.
- Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript strict, Tailwind v4, Zustand, Recharts 3, lucide-react, `@anthropic-ai/sdk`. No database or auth. Roles (Leadership, Admin, Supervisor, Clinician) are switched from the presenter panel, not the product UI, and the menu list is in [src/lib/navigation.ts](src/lib/navigation.ts). The menu side follows the role until the person picks one in Appearance (decided 21 Dec 2026): admins (and the Super Admin) get the sidebar, therapists the top bar (`src/components/shell/top-nav.tsx`). `roleNav` and `effectiveNav` in `src/app/theme-script.tsx` decide it; a pick saves `appearance.nav` with `navChosen`, `data-nav` on `<html>`. Both read `navigationFor`, so never keep a second list.
- **Case note summariser is live AI** via `POST /api/case-notes/summarise` ([src/lib/ai/summarise-note.ts](src/lib/ai/summarise-note.ts)), model `claude-opus-5-5` with structured JSON output and `fallbacks: "default"`. The key is checked at server start ([src/instrumentation.ts](src/instrumentation.ts)) and by `GET /api/ai/status`; all logs are prefixed `[medisense-ai]` ([src/lib/ai/log.ts](src/lib/ai/log.ts), the only place `console` is allowed). Without a key the unchanged sample note gets the prepared draft. Supervision brief, capacity recommendation and progress report are still pre-written.
- Charts are Recharts wrappers in [src/components/charts](src/components/charts) (`TrendChart`, `BarList`, `StackedColumns`, `DonutChart`, `Sparkline`), coloured through tokens. Multi-series charts use `--color-series-1..4`, validated for colour-vision separation.
- Org metrics are computed by `summarise(scope)` in [src/data/organisation.ts](src/data/organisation.ts) from the clinician records, so filters keep every number consistent. 12-week histories come from `ramp()` in [src/data/weeks.ts](src/data/weeks.ts); the last week always equals the current figure.
- Demo state and the audit trail live in [src/state/demo-store.ts](src/state/demo-store.ts). It is persisted to `sessionStorage`, survives a refresh in the same tab, and can be cleared with "Reset demo" in the audit drawer.
- Pages are static; the two API routes are server functions. The Vercel project `ai-medicine-dashbaord` is linked (`.vercel/`) and needs one AI provider key set there (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` or `GROQ_API_KEY`; optional `AI_PROVIDER`, `AI_MODEL`). All AI calls go through `src/lib/ai/engine.ts` (`generateJson`, `generateWithTools`); add new AI features there, never call a provider directly. Ask Medisense uses the knowledge tools in `src/lib/knowledge/` (live via `/api/assistant`, offline via `local.ts`); when you add data, add or extend a tool so the assistant can answer about it.
- Remote: `github.com/usmanjaffar0025/Medisense-clinical-dashboard`.

## Connected story (built 2026-11-06)

The main demo now runs one connected story across roles, in shared state (`story` in `src/state/demo-store.ts`, helpers in `src/state/story.ts` and `story-selectors.ts`):

Overview, Sarah's workload, My Day (`/my-day`), session note (`/sessions/oliver-grant`), What AI prepared (`/sessions/oliver-grant/prepared`), admin work queue (`/admin-queue`), time skip, Since yesterday (`/since-yesterday`), AI supervision brief, Overview again, Before and after (`/before-after`).

- **Three layers, never mixed up.** AI writes drafts through `POST /api/story` (`src/lib/ai/story.ts`). Rules handle scores, reminders, escalations and due dates, and are labelled rules or Automation, never AI. People approve notes, reports, forms, tasks and briefs.
- **Anything labelled AI must really call AI.** A failed call falls back to prepared output in `src/data/story.ts`, shown on the presenter panel. Text the presenter typed or dictated never falls back, because the draft wouldn't match it.
- **Presenter panel:** Ctrl + Shift + . holds the role switcher, Advance 1 day, AI status and Reset demo. Model names and demo controls appear only there.
- **Names:** the product stays Medisense, not CareFlow. The status scale shows "Watch" (id `monitor`). Sarah's figure is "Notes to write".
- **Tokens:** `globals.css` now holds the accessible greys, status text colours and focus ring from `docs/design-spec-v2.md`.
- `src/app/design-preview` holds the old static mock-ups for reference only. Its URLs redirect to the real screens (see `next.config.ts`). Don't link to them.

Live AI currently runs on Groq by the user's choice. New AI steps go through `src/lib/ai/engine.ts`.

## Dates follow today

All records are written for **Tuesday 20 October 2026** (the anchor) and every displayed date is moved to today in Brisbane by `src/lib/clock.ts`. Wrap any date you write in data or UI: `dt("Fri 23 Oct")` for dates (any style: "6 Oct", "20 October 2026", "2026-10-20", "Oct 2026"), `wd("Thursday")` for a weekday named on its own, `mo("Oct")` for chart month labels, `dayLabel(n)` for "n days from today". Keep relative numbers (`daysOverdue`, `dueInDays`, `daysLeft`) as they are; they stay true. There is no demo date: today is always the real day in Brisbane and can't be pinned (decided 23 Dec 2026). The admin workflow's state is saved once and moved forward each day (`src/lib/admin-flow/roll.ts`), never rebuilt, so what people do is kept. Pages render per request (`connection()` in the root layout) so dates are never frozen at build time.

## Demo scope (senior's 18-module list)

The pitch demo covers the senior's 18 modules in phases. Phase 0 (Brisbane, Medisense, home visits, travel time) and Phase 1 (Referrals & Intake `/intake`, Smart Forms `/forms`, Tasks `/tasks`, case-note upgrade with voice/SOAP/missing-info/versions/follow-ups, Ask Medisense assistant in the top bar) are built. Phase 2 is built too: Clients `/clients` and profiles `/clients/[clientId]` (Emily Carter, Ruth Hallam, Mia Robinson, James Thompson), Schedule `/schedule`, Reports `/reports` (replaces the Progress Reports sidebar entry, which still highlights for `/progress-reports`), Admin Operations `/admin-operations`, Automations `/automations`. Everything stays frontend: static data in `src/data` plus the Zustand store; no new API routes. Phase 3 is built: Analytics `/analytics`, Family Portal preview `/portal` (Emily Carter's parent; messages and change requests create tasks), Security & Integrations `/settings` (permission matrix, AI guardrails with locked safety rows, generic integrations, staff access), My Day upgrade (My week, My tasks, family message alert, profile links) and the Supervision "Since the brief was prepared" panel. Integrations stay generic ("your practice management system"); no vendor names, because the client cannot be asked.

## Getting referrals in, and one schedule (built 23 Dec 2026)

Plan: `docs/referral-intake-and-schedule-plan.md`.

- **One schedule.** The admin Calendar and the therapist's live schedule are kept in step by `src/server/visits-live.ts` (rules in `src/lib/admin-flow/live-visits.ts`). Real visits sync both ways. Starting-data visits (`example`) show in the therapist's schedule with a `practice-` id and get a real record only when opened or started.
- **Email and fax:** `POST /api/inbound/email` (bearer `INBOUND_EMAIL_SECRET`, only referrals@medisense.com.au) or "Paste an email or fax". Rules read it on arrival, then AI drafts the fields; a person saves it at `/care/referrals/email`. Reading is text only, so scans are typed in by a person.
- **Phone:** `phone-call.tsx`. **Duplicates:** `/care/referrals/[id]/duplicate`, matching in `referral-duplicates.ts`; patient record matches are always looked up on the server.
- **Messages:** `/care/referrals/messages`, templates in `referrer-messages.ts`. Texts never carry health details (`healthWordIn`). No text service is connected, so texts say "Not sent". Starting-data referrals (no `entered`) are never emailed.

## Who becomes a patient, and how (built 24 Dec 2026)

Plan and differences: `docs/patient-access-plan.md`.

- **One acceptance.** An admin accepts in `/care/referrals` (`src/server/acceptance.ts`), whichever way the person came: a referral, Add patient, a family member added from an account, or a person who signed up at `/register` and asked for therapy. `mustDecideInInbox` refuses the older routes. A reported risk needs a Clinical Lead's check first, and declining needs a reason.
- **Requests from an account** are referrals with `origin` and `requestedBy` (`src/server/care-requests.ts`). An account sees only its own.
- **Family is one level** (`src/lib/live/family-rules.ts`). The main account manages its members; a member never adds family or sees others. No email means the main account does everything.
- **An account with no record** carries its own user id in `homeClientId`. Use `ownRecordId(user)` for the real record or null.
- **Passwords** are temporary, shown to the admin once and passed on by hand. MRN sign-in ends for a patient once a password is issued.

## The patient portal (built 29 Dec 2026)

Plan, decisions and differences: `docs/patient-portal-plan.md`.

- **Referring isn't family.** Whoever only refers a person sees nothing afterwards: no progress, no questions, no care. The team phones them and records the answer. Only "Add a family member", or a link staff approve, gives access.
- **No prices, invoices or payments** in the portal or patient app, including API responses.
- **Visits:** asking for one and asking to change one are requests an admin answers in Change requests. Cancelling is straight away, with the 48-hour notice shown first.
- **One set of forms** for the website and phone app: `src/features/live/portal-forms.tsx`. Actions go through `POST /api/patient/portal`; a new one needs its scope in `ACTION_SCOPE` (`src/server/family.ts`).
- **Website pages** (`portal-*-web.tsx`) use the admin screens' cards and layout in the portal's own colours.
- **Layout** (30 Dec 2026, `docs/patient-portal-layout-plan.md`): four places across the top, Home, Visits, Care (plan, documents, therapy requests) and Messages, from `SECTIONS` in `portal-shell.tsx`, and along the bottom on phones. My family and Account are in the profile menu only. Old addresses redirect in `src/app/patient/[view]/page.tsx`. A panel with nothing in it is left out or offers the next step.

- **History** (30 Dec 2026, `docs/patient-portal-history-plan.md`): a tab of Care, `/patient/history`, on the website and phone. `src/server/shared-plans.ts` alone decides which plans, goals and assessments a patient sees; never read `plans` for a patient any other way. The Plan tab holds only what is being followed now. Taking a patient back must use `keepDischarge`, or their last discharge is lost.

## The admin side (rebuilt 30 Dec 2026)

Plan, what moved and what retired: `docs/admin-layout-plan.md`.

- **Eleven menu items at most.** Each opens a hub with tabs, from `hubs` and `hubTabs` in `src/lib/navigation.ts`. A new admin page joins a hub as a tab; don't add a menu item. **Reports is the exception** (31 Dec 2026): its pages are links under Reports in the side menu (`subLinks`), one per data report, with the checks and the blank template sharing one link that has tabs (`within`). The narrow rail, top bar and phones show the same links as a strip.
- **Intake & matching** is one menu item with two workspaces (`src/features/admin-flow/intake/`): `/care/intake` decides who becomes a patient, `/care/intake/matching` finds a therapist for whoever was approved. Each opens on count cards and a plain list (`board.tsx`); `?who=<id>` or `new` opens one case. A duplicate, a risk or a missing answer shows only inside its own case, never on the landing page, and matching never goes back into the form. Old referral addresses redirect. Never add another intake form or modal.
- **The Intake form has four steps** (`form.tsx`, `form-steps.tsx`): Patient, Funding and contacts, Care needs, Review. Keep them about the same length. A step's number never changes; a tick or "Incomplete" sits beside it. Plan: `docs/intake-steps-plan.md`.
- **The client's own referral form is the question set** (Jotform "Participant Referral Form"; fields in `docs/MEDISENSE_WORKFLOW_PLAN.md` §2.2). What it leaves optional is optional everywhere: Intake, `/refer` and requests from an account, which all share `src/lib/live/referral.ts`. The one difference is the patient's email, which is compulsory unless another account manages them. A Yes to behaviours or risk needs no details, and still goes to the Clinical Lead.
- **Referrals aren't assigned.** Any admin approves anyone directly. `owner` on a referral only records who last worked on it; tasks can still be given to a person.
- **Every figure is counted from records.** Caseloads and patient totals come from `withPeople` (`src/lib/admin-flow/caseloads.ts`), oversight and clinical records from `src/server/clinical-live.ts`. The 293 patients and per-therapist figures elsewhere in this file are for the sample screens only.
- **No made-up records.** The sample loaders run only with `SAMPLE_DATA=on` (`src/server/sample-data.ts`); a new database starts with staff and settings alone. `withoutSamples` (`src/lib/admin-flow/without-samples.ts`) takes the starting records out of a saved workflow.
- **Nothing pretends to send.** No email or text service is connected (decided 30 Dec 2026), so those messages say "Not sent". People are told in the app.
- **Filters take several choices** (30 Dec 2026, `docs/admin-dashboard-clinical-plan.md`): `MultiSelect` with `fits`, and `useSort` with `SortTh` on tables; an empty choice means everything. Date ranges and page tabs stay one choice. Daily-operations lists use `queue-filters.tsx`.
- **Dashboard and Calendar** share `FigureStrip` and the same filters (`src/lib/admin-flow/dashboard.ts`), so their figures always agree. Calendar week shows the whole team until one therapist is chosen.
- **Open incidents** on Clinical is one quiet row with Review, never a red block (Ali, 30 Dec 2026).
- **Compact screens** (31 Dec 2026, `docs/admin-compact-and-roles-plan.md`): figures always stay on **one row** (`kpi-row` with `StageCard`; at most six, the rest as links), so the table starts early. Every page heading is `PageTitle`, which adds the coloured icon from `src/lib/page-look.ts`; a new page needs an entry there.
- **Intake switcher:** Intake and Matching are two large buttons (`intake/workspaces.tsx`), and a person's case shows where they are up to (`journeyOf` in `src/lib/admin-flow/journey.ts`).
- **Roles & permissions** is one page: choose a role on the left, then None, Some or Full for each area on the right, with a review before saving. People are given a role on the same page. Therapist and patient access is fixed by sign-in type and shown read-only.
- **Bank lines** come from the bank's CSV (`src/lib/live/bank-csv.ts`). Uploading a plan only files it.

## Next steps (agreed backlog)

1. User adds one provider key to `.env.local`; confirm the `[medisense-ai] … is VALID` log line, then try an edited note.
2. Deploy a preview link (Vercel) with the key in the project environment.
3. Optional: "Ask Medisense" (plain-English questions over the dataset), overload forecast, voice-to-note, live generation for the supervision brief.

## Commands

Node 22 and pnpm 10 (`corepack enable`).

```bash
pnpm dev            # http://localhost:3000, designed for a 1440×900 window
pnpm check          # lint + typecheck + prettier check (CI runs this, plus build)
pnpm build          # production build
pnpm format         # prettier --write
```

Run `pnpm check && pnpm build` before calling work done.

## Source of truth

Read these before changing data, UI or copy:

- [docs/demo-dataset.md](docs/demo-dataset.md): every name and number. Code in `src/data` must match it exactly.
- [docs/design-system.md](docs/design-system.md): tokens, type, components, banned styles.
- [docs/screen-specs.md](docs/screen-specs.md): layout and copy per screen.
- [CONTRIBUTING.md](CONTRIBUTING.md): engineering standards. Summarised below.

## Rules that matter most

**Data**

- Demo data lives only in `src/data`. Components never hard-code names or figures.
- KPI figures: **20 clinicians across the 9 disciplines on medisense.com.au, 293 clients (186 NDIS, 107 aged care), 3 near capacity, 17 notes due, 11 follow-ups overdue, 4 supervision due, 14 clients requiring review.** Decided 10 Nov 2026: the website's disciplines replace the earlier OT and Speech Pathology only scope, and 293 (the live database total) replaces 184. Client and clinician totals are summed from `src/data/clinicians.ts`, which also seeds the database; `src/data/organisation.test.ts` pins them.
- One status scale everywhere: **Healthy (<60) / Monitor (60–79) / At Risk (≥80)**, plus an "Available" tag. "Over Capacity" and "Overloaded" are retired. Attention priorities are **High / Medium / Review** (not Low).
- Caseload Health score = six weighted factors (dataset §3). Sarah = 83 and is At Risk.
- Emma Clarke is an **OT in Brisbane North** (same discipline and service region as Sarah) so the rebalancing suggestion makes clinical sense. Continuity of care is part of every capacity recommendation.
- Emma has 6 free slots but is described as "about four additional clients" on purpose. Capacity is complexity-weighted (Low 1.0 / Medium 1.5 / High 2.5 units).
- The §8 admin breakdown is **org-wide**. Sarah's own ~24% admin is a separate figure.
- The overview impact band is a **projection**, never presented as pilot results (Neil has not run a pilot).
- The proposal's client names (James Thompson, Daniel Lee) are kept as written, a deliberate choice recorded in the dataset doc. Don't rename them unless asked.
- Say **patient**, never "client", in anything a person reads (decided 10 Nov 2026). Routes are `/patients`, `/patients-requiring-attention` and `/mobile/patient`; old `/clients…` links redirect. Code names, API paths and stored values such as the `client` role keep their names.
- Australian English (organisation, utilisation, summarise). Dates as `Thu 22 Oct`. Demo "today" is **Tue 20 Oct 2026**.

**AI guardrails**

- Every AI output on the connected story carries "AI draft, needs your approval" (`AiMark` in [src/components/ai/marks.tsx](src/components/ai/marks.tsx)) and needs an explicit, named human approval. Older screens still use `DraftLabel`.
- Every generate, edit, approve and assign action writes an audit entry through the demo store.
- Operational flags say "Requires review based on configured operational indicators". They are never clinical risk or diagnosis.
- Recommendations are never applied automatically, and the UI says so.
- **Organisation AI switch** (Super Admin: AI oversight, `/care/ai-oversight`; offline demo: presenter panel). Every new AI feature must respect it. Server: call models only through `src/lib/ai/engine.ts` (it throws `AiDisabled`); a catch block that rewords errors calls `rethrowDisabled` first, and nothing falls back to prepared output while off. Client: hide AI-only parts with `data-ai-only` or `<AiOnly>`, guard auto-run calls with `aiEnabledNow()`, keep a manual path, and give "AI …" labels a plain form with `useAiText`. AI-only routes are listed in `src/lib/ai/routes.ts`. `src/lib/ai/wording.ts` and `scrub.ts` are the safety net for leftover wording, not a substitute for hiding.

**Code**

- TypeScript strict. No `any`, no `!` to silence the compiler, no `@ts-ignore`.
- Server components by default. Put `"use client"` only on the leaf component that needs it, never on a whole page.
- `src/app` holds routes, `src/features/<screen>` holds screen-specific components, and `src/components` holds shared UI, charts, shell and AI provenance components.
- Comment the _why_ only. No narration, banners, emoji or `TODO`s (ESLint rejects `todo`/`fixme`).
- The default theme is **Clinical Ink** with the `clinical` type set (decided 14 Dec 2026); its rules are in `CLAUDE.design.md` §13, and a person's saved appearance still wins. Older notes on palettes follow.
- There are four palettes, **Blue** (the default), **Green**, **Navy rail** and **Mint** (the last two from the Medisense colour specification PDF: dark navy rail, and white rail on mint), chosen from the top bar and saved per browser (`src/lib/theme.ts`). Each non-default palette overrides the same tokens under `html[data-palette="…"]` in `globals.css`, so any new colour must be a token with a value in every palette, never a hex in a component. Both use Fraunces for headings and Manrope for text. New screens use the shared `page-hero`, `stat-band` and `ai-surface` classes and `components/ui/premium.tsx`, and each needs a sidebar entry or a link from its parent screen. It also has its own Overview layout (`src/features/overview/clear-blue/`), with the standard dashboard kept below as Team detail; use the `blue:` variant for theme-only styling. It only overrides tokens under `html[data-theme="clear-blue"]` in `globals.css`, so any new colour must be a token with a value in both themes, and Pearl & Champagne stays the default.
- Colours, type, radii and shadows come from tokens in `src/app/globals.css`. No raw hex and no arbitrary Tailwind values for those. Banned: gradients, glassmorphism, glow, purple "AI" colours, sparkle or robot icons, radii above 14px, shadows on resting cards.

**Git**

- Branch names `build/…`, `feat/…`, `fix/…`, `chore/…`, `docs/…`. `main` is always deployable and work lands through PRs.
- Conventional Commits, lower-case subject, ≤72 chars, e.g. `feat(case-notes): call claude api with scripted fallback`.
- **No attribution trailers** (`Co-Authored-By`, "Generated with…", `noreply@`) in commits or PRs. There are no commit hooks; run `pnpm check` before committing.
- Don't commit `.env.local`.

## Design rules

@CLAUDE.design.md
