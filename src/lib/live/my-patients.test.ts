import { describe, expect, it } from "vitest";
import {
  inTab,
  rowOf,
  shortMrn,
  sortRows,
  summarise,
  weekEnd,
  type PatientFacts,
} from "./my-patients";

// Tue 15 Dec 2026, 9:00 am in Brisbane.
const NOW = Date.parse("2026-12-14T23:00:00Z");
const at = (iso: string) => new Date(iso).toISOString();

const next = (over: Partial<NonNullable<PatientFacts["next"]>> = {}) => ({
  visitId: "v1",
  at: at("2026-12-16T06:00:00Z"),
  purpose: "Treatment Session",
  setting: "Home",
  index: 3,
  total: 8,
  accessNotes: false,
  consentToConfirm: false,
  addressToCheck: false,
  changeRequest: false,
  safetyRead: false,
  ...over,
});

const base = (over: Partial<PatientFacts> = {}): PatientFacts => ({
  id: "p1",
  name: "Test Patient",
  mrn: "MRN-01012000-0003",
  age: "46",
  suburb: "Kelvin Grove",
  program: "NDIS",
  therapy: "Occupational Therapy",
  precaution: null,
  fallsRisk: false,
  assessment: { id: "a1", status: "Signed", visited: true },
  plan: { status: "Active", reviewDate: "2027-02-01", goals: [{ id: "g1", status: "Active" }] },
  review: null,
  sessions: { done: 2, total: 8 },
  gas: {},
  next: next(),
  location: "Home",
  notesLate: { count: 0, visitId: null },
  followUps: 0,
  conversationId: null,
  ...over,
});

describe("my patients rows", () => {
  it("shortens the MRN to its last four digits", () => {
    expect(shortMrn("MRN-01012000-0003")).toBe("MRN-…0003");
  });

  it("ends the week on Monday 00:00 Brisbane", () => {
    expect(new Date(weekEnd(NOW)).toISOString()).toBe("2026-12-20T14:00:00.000Z");
  });

  it("a session this week: Sessions n of m, Prepare, seeing this week", () => {
    const r = rowOf(base({ gas: { g1: [0, 1] } }), NOW);
    expect(r.stage).toMatchObject({ kind: "Sessions", detail: "2 of 8" });
    expect(r.next?.label).toBe("Session 3 of 8");
    expect(r.goals.label).toBe("1 on track");
    expect(r.action.kind).toBe("Prepare");
    expect(r.group).toBe("week");
    expect(r.needs.map((n) => n.kind)).toEqual(["ready"]);
  });

  it("active plan, nothing booked: Book next in the highlighted group", () => {
    const r = rowOf(base({ next: null, notesLate: { count: 1, visitId: "old" } }), NOW);
    expect(r.noVisitBooked).toBe(true);
    expect(r.group).toBe("no-visit");
    expect(r.action).toMatchObject({ kind: "Book next", href: null });
    expect(r.needsSomething).toBe(true);
  });

  it("review overdue with no visit: Start review, Plan review need", () => {
    const r = rowOf(
      base({
        next: null,
        plan: {
          status: "Active",
          reviewDate: "2026-12-09",
          goals: [{ id: "g1", status: "Active" }],
        },
      }),
      NOW,
    );
    expect(r.stage.kind).toBe("Review due");
    expect(r.stage.detail).toMatch(/^Overdue 9 Dec/);
    expect(r.action.kind).toBe("Start review");
    expect(r.needs.map((n) => n.kind)).toContain("plan-review");
  });

  it("assessment written but unsigned: Finish, never counted as goals", () => {
    const r = rowOf(
      base({
        plan: null,
        next: null,
        assessment: { id: "a9", status: "In Progress", visited: true },
      }),
      NOW,
    );
    expect(r.stage).toMatchObject({ kind: "Assessment", detail: "Report to sign", tone: "watch" });
    expect(r.goals.label).toBe("—");
    expect(r.action).toMatchObject({ kind: "Finish", href: "/therapist/assessments/a9" });
    expect(r.noVisitBooked).toBe(false);
  });

  it("first visit booked: After assessment, Prepare", () => {
    const r = rowOf(
      base({ plan: null, assessment: null, next: next({ purpose: "Initial Assessment" }) }),
      NOW,
    );
    expect(r.stage.detail).toBe("First visit");
    expect(r.goals.label).toBe("After assessment");
    expect(r.next?.label).toBe("Initial assessment");
    expect(r.action.kind).toBe("Prepare");
  });

  it("discharge review signed, report not sent: Finish, no more visits", () => {
    const r = rowOf(
      base({
        next: null,
        plan: { status: "Active", reviewDate: null, goals: [{ id: "g1", status: "Achieved" }] },
        review: { outcome: "Discharge", signed: true, reportSigned: false },
      }),
      NOW,
    );
    expect(r.stage).toMatchObject({ kind: "Discharge", detail: "Report to send" });
    expect(r.goals.label).toBe("1 met");
    expect(r.noMoreVisits).toBe(true);
    expect(r.noVisitBooked).toBe(false);
    expect(r.action.kind).toBe("Finish");
  });

  it("slow goals and safety needs", () => {
    const r = rowOf(
      base({
        gas: { g1: [0, -1] },
        fallsRisk: true,
        precaution: "Falls risk",
        next: next({ accessNotes: true, changeRequest: true }),
      }),
      NOW,
    );
    expect(r.goals).toMatchObject({ label: "1 slow", tone: "watch" });
    expect(r.needs.map((n) => n.label)).toEqual(["Access notes", "Falls risk", "Change request"]);
    expect(inTab(r, "precautions")).toBe(true);
  });

  it("sorts by group then next visit, and counts the cards", () => {
    const rows = sortRows([
      rowOf(base({ id: "c", next: null }), NOW),
      rowOf(base({ id: "b", next: next({ at: at("2026-12-17T00:00:00Z") }) }), NOW),
      rowOf(base({ id: "a", next: next({ at: at("2026-12-15T00:00:00Z") }) }), NOW),
      rowOf(base({ id: "d", next: next({ at: at("2027-01-10T00:00:00Z") }) }), NOW),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
    const s = summarise(rows);
    expect(s).toMatchObject({ all: 4, week: 2, noVisit: 1, weekSessions: 2 });
  });

  it("carries no finance field", () => {
    const keys = JSON.stringify(rowOf(base(), NOW));
    expect(keys).not.toMatch(/funding|price|invoice|\$/i);
  });
});
