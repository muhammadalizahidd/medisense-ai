# Admin screens: tighter pages, clearer Intake, new Roles & permissions

Asked for by Ali on 31 Dec 2026, to be planned and built in one go. It adds to `docs/admin-layout-plan.md`.
Workflows, addresses and rules stay as they are.

## What is wrong

| Screen              | Problem                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Intake and Matching | The two workspaces are two small words in the tab strip, so nobody sees them or how they connect           |
| One person's case   | A plain white page with no colour, no sense of what stage they are at or what to do                        |
| Clinical, Patients  | Title, tall cards, strips and filters stack up, so the table starts near the bottom of the screen          |
| Roles & permissions | Eleven cards, then a dialog with 78 switches. Nothing says where to start, or how to give a role to anyone |
| Every admin page    | Figure cards wrap onto a second row, and headings have no icon                                             |

## Phase 1: shared parts

- **`KpiRow`**: one row, always. Cards share the width, and scroll sideways when a screen is too narrow.
  They never wrap.
- **`StageCard`**: two lines instead of four. An icon in a coloured tile with the label, then the figure
  with its note beside it. About 76px tall, down from 112px.
- **Page headings** carry a coloured icon chosen from the page's address, so a page can't forget it.
- **Space**: 16px between the parts of a page, not 24px.
- **Section tabs** carry icons.

## Phase 2: Intake & matching

- **Two large workspace buttons** replace the small tabs and the title: Intake, "Decide who becomes a
  patient", then Matching, "Find them a therapist". Each has its icon and how many are waiting.
- **One person's page** gets a header with their initials, a four-step track (Received, Checked,
  Approved, Matched) and one line on what happens next. Panels get coloured icons.

## Phase 3: Clinical and Patients

- **Clinical**: open incidents live in the first card, which opens the list; the separate row goes. The
  therapist table comes first, and work in progress second.
- **Patients**: four figures. The people who need a therapist become one line, and search and filters
  share one row above the table.

## Phase 4: Roles & permissions

The page answers three questions in order: which role, what can it do, and who has it.

- **Roles on the left**, always in view, with how many people hold each. No dialog.
- **What this role can do**: ten areas in plain words. Each has one choice, **None, Some or Full**, and
  opens to show its switches. Most changes need one click.
- **Who has this role**: the people, with Add and Remove here, so nobody has to find each account first.
- **Unsaved changes** stay in a bar at the bottom with Review and save. Changing role with unsaved
  changes asks first.
- Patients aren't listed, because they hold no staff role.

The server rules don't change: only the Super Admin gives roles, someone with "Manage roles" switches only
the apps they hold, every change is recorded, and the Super Admin moves only by transfer.

## Phase 5: check

Every admin page at 1440px, and the changed ones at 1024, 768 and 390px. Giving, changing and removing a
role is tried on a throwaway database. Then the full tests, lint and build.
