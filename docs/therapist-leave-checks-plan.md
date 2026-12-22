# Plan: therapists, leave and checks

Spec: `therapist-leave-checks-spec.md`. Everything lives in the shared workflow state (`src/lib/admin-flow`), which the admin screens, the therapist portal and the family app already read, so a decision made on one side shows on the others.

1. **Foundation.** `types.ts` gains staff details, working week, checks, leave plans, changes of hours, closures and leaving plans. The roster in `seed.ts` is realigned to the 26 live therapists. `people-seed.ts` holds the people data, written for Tue 22 Dec 2026 and moved with today like the rest.
2. **Rules** in `people.ts`: when someone can be booked (hours, leave, held days, holidays, closures, checks, region, setting), leave counting, balances, expiry, visits affected, HR counts. `derive.ts` uses them for booking checks, matching and free times.
3. **Actions** in `people-actions.ts`, with the permission for each in `permissions.ts` and the therapist allow-list in `src/server/admin-flow.ts`. HR-only text is removed before anything reaches a therapist or family. Approvals are copied to the live therapist record.
4. **Therapist screens:** availability, leave, registration and checks, unwell.
5. **Admin screens:** list, staff record, add, leaving.
6. **People and HR** and **Opening hours and closures**.
7. **Connected screens:** Book a visit, Calendar, Work and approvals, menu, guides, Ask Medisense.
8. **Checks:** rule tests, lint, types, format, build, and a screenshot of each screen against its image.
