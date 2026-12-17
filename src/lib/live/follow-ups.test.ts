import { describe, expect, it } from "vitest";
import type { TaskRow } from "./coord";
import {
  activeCount,
  blankFilters,
  followUps,
  kindOf,
  listFor,
  urgency,
  withTab,
} from "./follow-ups";

const NOW = Date.parse("2026-12-16T00:00:00Z");
const DAY = 86_400_000;
const row = (id: string, over: Partial<TaskRow> & { days?: number } = {}): TaskRow => ({
  id,
  ref: `TASK-${id}`,
  title: "Call GP",
  category: "Clinical Follow-up",
  source: "Manual",
  participant: "Harper Nguyen",
  participantId: "MRN-1",
  discipline: "Occupational Therapy",
  assignee: "Sarah Thompson",
  priority: "Normal",
  status: "Open",
  dueAt: new Date(NOW + (over.days ?? 2) * DAY).toISOString(),
  overdue: (over.days ?? 2) < 0,
  visibility: "Care Team",
  restricted: false,
  suggestion: null,
  mine: true,
  sync: "Synced",
  sourceLink: null,
  clientId: "c1",
  setting: "Home",
  place: "Chermside",
  program: "NDIS",
  createdAt: new Date(NOW - 9 * DAY).toISOString(),
  completedAt: null,
  ...over,
});

const all = followUps(
  [
    row("late", { days: -2 }),
    row("soon", { days: 3 }),
    row("later", { days: 20 }),
    row("admin", { mine: false, followUp: { canEdit: false, dob: null, ownerRole: "admin" } }),
    row("done", { status: "Completed" }),
    row("visit", { title: "Plan the reassessment" }),
    row("idea", { suggestion: "pending" }),
  ],
  NOW,
);

describe("follow-ups", () => {
  it("leaves out suggestions and reassessments", () => {
    expect(all.map((i) => i.id)).toEqual(["late", "soon", "later", "admin", "done"]);
  });

  it("lists my open work by urgency, with others' work beside it", () => {
    const f = withTab(blankFilters, "mine");
    const { main, others } = listFor(all, f, "mine", NOW);
    const groups = urgency(main, NOW);
    expect(groups.overdue.map((i) => i.id)).toEqual(["late"]);
    expect(groups.week.map((i) => i.id)).toEqual(["soon"]);
    expect(groups.later.map((i) => i.id)).toEqual(["later"]);
    expect(others.map((i) => i.id)).toEqual(["admin"]);
    expect(activeCount(f)).toBe(2);
  });

  it("narrows by tab", () => {
    expect(listFor(all, withTab(blankFilters, "overdue"), "overdue", NOW).main).toHaveLength(1);
    expect(listFor(all, withTab(blankFilters, "done"), "done", NOW).main[0]?.id).toBe("done");
  });

  it("reads the task type from the title", () => {
    expect(kindOf("Get a quote for bathroom changes", "Administrative Handoff")).toBe(
      "Equipment request",
    );
    expect(kindOf("Trial a shower stool", "Clinical Follow-up")).toBe("Equipment request");
    expect(kindOf("Request the next visit", "Appointment Request")).toBe("Booking");
  });
});
