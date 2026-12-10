# Therapist and Admin app redesign plan

Goal: redesign the Therapist app (`/mobile/therapist`, `src/features/live/therapist-app.tsx`) and the
Admin app (`/mobile/staff`, `src/features/live/admin-app.tsx`) in the visual language of the
redesigned Patient app. Every existing feature stays and nothing is added. Changes are frontend
only: no API, data, route, permission or business-rule changes.

## 1. What "same as the patient app" means

The patient app now has:

- **Outer shell.** A larger phone, and the Phone/Tablet switch above the app name. The Appearance
  pill offers only Medisense and Green.
- **Tokens.** Theme tokens scoped to `[data-app-kind="patient"]`:
  - Medisense colours: magenta accent, aqua as app-2, orange as app-3. Green as the alternative.
  - Plus Jakarta Sans.
  - Card radii, shadows, 52px buttons, the filled segmented control and the tab bar pill.
- **Layout vocabulary:**
  - Landing header with a greeting, a filled hero card and a three-tile row.
  - Sections with a title and an "n items" pill, lists of rows with tinted icon badges, and square
    photos.
  - Grouped lists (Today, This week, Later, past grouped by month), a floating corner action,
    detail screens with a facts block, a day strip and a footer action bar.
  - Steppers for multi-step forms, a profile card header on Me, and round initials for people.

The Therapist and Admin apps get the same shell, tokens and vocabulary, adapted to their own
content.

## 2. Phases

### Phase 0: shared foundation (me, before any agent starts)

So parallel agents never edit the same shared file:

1. `PhoneFrame` `kind` widens to `"patient" | "therapist" | "admin"`. All three use `AppThemeMenu`
   (Medisense and Green) and the same switch placement and zoom.
2. The theme CSS moves from `[data-app-kind="patient"]` to `[data-app-kind]`, so every themed app
   shares tokens. Rules that only make sense for patients keep the patient selector.
3. Each app gets its own CSS file that only its agents edit, imported from `globals.css`:
   - `src/app/app-therapist.css`
   - `src/app/app-admin.css`
4. Capture a **functional baseline** for both apps:
   - every `api(...)`/`useResource` endpoint and method;
   - every exported symbol;
   - every user-visible action label;
   - the screens, sheets and tabs.

   It is stored as JSON in the scratchpad for the parity check in phase 4.

5. Commit the foundation on a new branch, `feat/staff-apps-redesign`.

### Phase 1: feature inventory (2 agents in parallel, read-only)

There is one agent per app. Each reads the app file and everything it renders: `enhance-therapist`,
`app-assessment`, `booking-agent`, `my-earnings`, `agent-ui`, `quick-book`, `conversations`, and so
on.

Each writes `docs/<app>-app-inventory.md`, listing every tab, screen, sheet, list, filter, empty,
loading and error state, every action and what it calls, plus role and AI-switch conditions. This
inventory is the parity contract for the rest of the work.

### Phase 2: design (2 design-expert agents in parallel)

Inputs:

- the inventory;
- the patient app code as the reference (`client-app.tsx`, `patient-home.tsx`,
  `patient-portal.tsx`, `patient-welcome.tsx`);
- the patient mockup (`design-reference/mockup/patient-app.html`);
- `CLAUDE.design.md` §11.

Each writes `docs/<app>-app-design.md`. The spec covers:

- the screen-by-screen layout, built from the patient vocabulary;
- a mapping of every inventory item to where it now lives (nothing unmapped, nothing new);
- the components to reuse;
- the copy, the empty and loading states, the tablet layout, and both themes.

I review both specs against the inventories before implementation starts. A spec with unmapped or
invented features goes back to its agent.

### Phase 3: implementation (2 agents in parallel)

Each agent implements one spec, editing only its own app's files and its own CSS file.

- If it needs a change to a shared primitive (`ui/*`, `phone-frame.tsx`, `globals.css`), it reports
  the request back to me instead of editing.
- Logic, hooks, API calls, permissions and the AI-switch guards stay untouched: only JSX structure,
  class names, CSS hooks and copy layout change.
- Each agent runs typecheck and lint on its own files before handing back.

### Phase 4: verification (2 independent review agents, then me)

Per app:

1. **Parity diff.** Compare the new functional baseline with the phase 0 baseline. Every endpoint,
   action and screen must still be present, with nothing new.
2. **Click-through.** A headless Chromium run on the local dev server, using the same driver as the
   patient app's 37-step check. It goes through every tab, screen and sheet in both themes and
   both devices, with screenshots.
3. **Design review** against the spec and the patient app, with fixes returned to the
   implementer.

Then I run `pnpm check`, `pnpm test` and `pnpm build` and look at the screenshots myself.

### Phase 5: hand-over

I commit on `feat/staff-apps-redesign` and report what changed, with screenshots. I don't push
until you say so.

## 3. How it runs

The work runs as one multi-agent workflow of 8 agents: 2 inventory, 2 design, 2 implementation and
2 review. Phase 0 and the final checks are mine.

- The two apps run as parallel pipelines, so the Admin app can be implemented while the Therapist
  review is under way.
- Agents never share an editable file, so no worktrees are needed.

## 4. Guardrails

- Frontend only. No changes to `src/server`, `src/lib/live`, API routes, data or tests, except
  where a test asserts on markup that intentionally changed.
- Tokens only, no raw hex in components (`CLAUDE.design.md`). Theme colours live in CSS.
- Australian English, and "patient", never "client", in visible text.
- The AI switch is respected: `data-ai-only`, `AiOnly` and `useAiText` stay where they are.
- Out of scope: the presenter's staff desktop screens and the separate family and legacy staff
  mock apps.
