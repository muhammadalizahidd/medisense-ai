import { describe, expect, it } from "vitest";
import type { AssessRow } from "./assess";
import {
  auditKind,
  clinicalCsv,
  clinicalRows,
  markUnusual,
  workInProgress,
  type AuditRow,
} from "./clinical-records";
import type { SessionRow } from "./sessions";
import type { PlanRow } from "./tplan";

const now = Date.parse("2026-12-30T00:00:00Z");
const session = (over: Partial<SessionRow>) =>
  ({
    id: "s1",
    clientId: "c1",
    participant: "Test Person",
    participantId: "MRN-1",
    purpose: "Home visit",
    mode: "Home",
    therapist: "A Therapist",
    discipline: "Physiotherapy",
    start: "2026-12-29T00:00:00Z",
    end: "2026-12-29T01:00:00Z",
    record: "Not started",
    attendance: "Attended",
    ...over,
  }) as unknown as SessionRow;
const lists = { assessments: [], plans: [], sessions: [], episodes: [], reports: [] };
const row = (over: Partial<AuditRow>): AuditRow => ({
  id: "a",
  at: "2026-12-30T01:00:00Z",
  who: "Someone",
  role: "",
  action: "Viewed",
  what: "",
  patient: "P",
  patientHref: null,
  unusual: null,
  ...over,
});

describe("the clinical records list", () => {
  it("puts a past visit with no signed note first and says so", () => {
    const { sessions } = clinicalRows(
      {
        ...lists,
        sessions: [
          session({ id: "done", record: "Signed" }),
          session({ id: "late" }),
          session({ id: "gone", attendance: "No Show" }),
        ],
      },
      now,
    );
    expect(sessions.map((s) => s.id)).toEqual(["late", "done", "gone"]);
    expect(sessions.map((s) => s.status)).toEqual([
      "Note not signed",
      "Note signed",
      "Did not attend",
    ]);
  });

  it("lists a service with no plan without a link to nothing", () => {
    const plan = {
      id: null,
      clientId: "c1",
      needId: "n1",
      participant: "Test Person",
      discipline: "Podiatry",
      support: "Foot care",
      state: "",
      reviewDate: "",
    } as unknown as PlanRow;
    const [p] = clinicalRows({ ...lists, plans: [plan] }, now).plans;
    expect(p).toMatchObject({ href: null, group: "none" });
  });

  it("counts plans and assessments in progress the way the tabs do", () => {
    const plan = (over: object) =>
      ({
        id: "p",
        clientId: "c",
        participant: "P",
        ref: "R",
        goals: 4,
        achieved: 1,
        planned: 10,
        state: "Active",
        reviewDate: "2027-06-01",
        reviewOverdue: false,
        ...over,
      }) as unknown as PlanRow;
    const assess = (over: object) =>
      ({
        id: "a",
        participant: "P",
        updatedAt: "2026-12-01",
        due: null,
        ...over,
      }) as unknown as AssessRow;
    const rows = clinicalRows(
      {
        ...lists,
        plans: [
          plan({}),
          plan({ reviewDate: "2027-01-05" }),
          plan({ reviewDate: "2026-12-01", reviewOverdue: true }),
          plan({ state: "Completed" }),
          plan({ state: "Draft" }),
        ],
        assessments: [
          assess({ status: "In Progress" }),
          assess({ status: "Pending Signature" }),
          assess({ status: "In Progress", due: "2026-12-20T00:00:00Z" }),
          assess({ status: "Finalised" }),
        ],
      },
      now,
    );
    const w = workInProgress(rows);
    expect(w.plans).toHaveLength(3);
    expect(w).toMatchObject({ reviewOverdue: 1, reviewSoon: 1, planDrafts: 1 });
    expect(w.assessments).toHaveLength(3);
    expect(w).toMatchObject({ overdue: 1, awaiting: 1, draft: 1 });
    expect(w.next[0]?.tone).toBe("over");
    expect(rows.plans[0]?.facts[0]).toMatchObject({ text: "1 of 4", bar: 25 });
  });

  it("exports one line per row and defuses formulas", () => {
    const rows = clinicalRows(
      { ...lists, sessions: [session({ participant: "=cmd" })] },
      now,
    ).sessions;
    const lines = clinicalCsv(rows).split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^'=cmd/);
  });

  it("names what each audit entry did", () => {
    expect(auditKind("Assessment signed")).toBe("Signed");
    expect(auditKind("Record opened")).toBe("Viewed");
    expect(auditKind("Phone number corrected")).toBe("Changed");
  });

  it("marks someone who opens an unusual number of records in a day", () => {
    const many = Array.from({ length: 41 }, (_, i) => row({ id: `${i}`, patient: `P${i}` }));
    expect(markUnusual(many)[0]?.unusual).toMatch(/41/);
    expect(markUnusual(many.slice(0, 40))[0]?.unusual).toBeNull();
  });
});
