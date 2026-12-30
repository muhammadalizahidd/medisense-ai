import { describe, expect, it } from "vitest";
import {
  auditKind,
  clinicalCsv,
  clinicalRows,
  markUnusual,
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
