# Therapist and Admin app fixes: plan

Follow-up to `docs/staff-apps-redesign-plan.md`. Four problems were reported after the first
redesign. All changes stay frontend only: no API, data, route, permission or business-rule
changes.

## What is wrong, and why

| #   | Problem                                                                 | Cause (found in the code)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The sign-in screens are plain next to the Patient app's                 | `TherapistWelcome` and `AdminWelcome` have only the brand, one wave and the form. The Patient app's `patient-welcome.tsx` has the illustrated hero, the art shapes and the layered card.                                                                                                                                                                                                                                                                                                        |
| 2   | Quick sign-in opens but shows no users                                  | The sheet is drawn inside the link's wrapper (`[data-quick-link]`). Therapist: the wrapper is `relative` inside an `overflow-hidden` screen, so the `absolute inset-0` sheet is squeezed into the link's 44px box. Both apps: the shared rule `[data-app-kind] [data-quick-link] button` turns **every** button under it, the account rows included, into an underlined link and hides their icons. The Patient app never shows this because it has one account and signs in directly.          |
| 3   | The home screens don't look good, and Admin shows two AI icons repeated | A design problem, not a bug. The Admin home repeats the AI mark on the briefing hero and on each item, and the hero card is too dense.                                                                                                                                                                                                                                                                                                                                                          |
| 4   | The work screens ignore the Medisense and Green appearance              | Work and approvals, tasks, Scheduling, patient records, User control, My profile, and the therapist's patient, plan and assessment pages all open the **staff website inside the phone** (`AppWebView`, an iframe with `?embed=1`). That page never gets `data-app-kind` or `data-app-theme`, so it keeps the website's own theme. The same happens to the website's `Sheet`, `Dialog` and `Select` popups, which portal to `document.body` (used by `agent-ui`, `new-chat` and `my-earnings`). |

## Phases

### Phase 1: bugs (me, directly; small and shared files)

1. **Quick sign-in.**
   - Draw the account sheet as a **phone overlay** (the frame's `overlay` slot, the same one the
     other sheets use), not inside the link's wrapper.
   - Narrow the link style to the trigger button only, using a `data-quick-trigger` attribute.
   - Delete the admin `revert-layer` workaround.
   - Check it with 1 account (Patient) and with several (Therapist, Admin).
2. **Appearance in embedded pages.**
   - `AppWebView` passes the app's kind and theme in the URL: `?embed=1&app=therapist&appTheme=green`.
   - In embed mode the website's root layout sets `data-app-kind` and `data-app-theme` on its
     `<html>`, so the same `[data-app-kind]` tokens and Plus Jakarta Sans apply inside the iframe.
   - A theme change in the phone reaches the open page through a `postMessage`. Both are the same
     origin, so `storage` events work too.
   - Website pages outside the phone keep their own palettes, untouched.
3. **Popups that leave the phone.** `Sheet`, `Dialog`, `ConfirmDialog` and `Select` portal into
   the nearest `[data-app-kind]` element when there is one, and into `document.body` otherwise.
   The staff website is unchanged; inside the phone, popups inherit the theme.
4. Check every embedded page and popup in both themes, with screenshots.

### Phase 2: design (2 design agents in parallel, read-only on code)

Inputs: the Patient app (`patient-welcome.tsx`, `patient-home.tsx`, `client-app.tsx`), the
existing inventories and design specs, `CLAUDE.design.md` §11, and screenshots of the current
screens.

Each agent writes an addendum to `docs/<app>-app-design.md` covering:

- **Sign-in screen**, built on the Patient welcome's structure (art shapes, hero, the card holding
  the form, quick sign-in under it), with the role's own wording. The form, its validation and the
  quick sign-in stay as they are.
- **Home / Today dashboard**: a cleaner hero (one next thing, one action), the three-tile row, and
  sections with "n items" pills.
  - Admin: **one** AI mark per AI area, never per row. This follows the guardrail rule: the mark
    labels a draft area, it doesn't decorate it.
  - Therapist: the same discipline.
  - Every inventory item keeps a mapped place: nothing lost, nothing added.
- **Work screens** that live in the app itself (VisitScreen, NoteScreen, PatientScreen, Admin
  tasks, Schedule, People): any parts still looking like the website. Embedded website pages are
  themed by Phase 1, but their layout is out of scope, because they are the website's screens.

I check each addendum against the inventory before implementation.

### Phase 3: implementation (2 agents in parallel)

One agent per app, editing only its own app file(s) and its own CSS file (`app-therapist.css`,
`app-admin.css`). Shared parts go through me. Logic, hooks, API calls and AI-switch guards stay
untouched. Each agent runs typecheck and lint on its files.

### Phase 4: verification

Per app, by an independent reviewer and then by me:

1. Parity diff against the baseline (endpoints, actions, screens), with nothing lost or added.
2. A headless click-through of every tab, sheet and embedded page in **both themes** and on
   **phone and tablet**:
   - Quick sign-in signs in with each account.
   - The embedded pages switch theme live.
3. Screenshots reviewed against the Patient app.
4. Targeted eslint, `tsc`, prettier, vitest and a production build.

### Phase 5: hand-over

I commit on `feat/staff-apps-redesign` and report with screenshots. I push only when you say so.

## Size

The workflow has 6 agents: 2 design, 2 implementation and 2 review. Phase 1 and the final checks
are mine.
