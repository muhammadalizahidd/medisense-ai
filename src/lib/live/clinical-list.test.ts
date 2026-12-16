import { describe, expect, it } from "vitest";
import type { AssessRow } from "./assess";
import {
  addBusinessDays,
  buildClinical,
  defaultFilters,
  matchItems,
  needLine,
  pool,
  workTypes,
  type TeamVisit,
} from "./clinical-list";
import type { MyPatientRow } from "./my-patients";
import type { ReportRow } from "./progress";
import type { SessionRow } from "./sessions";
import type { PlanRow } from "./tplan";

// Thursday 10 Dec 2026, midday in Brisbane.
const NOW = Date.parse("2026-12-10T02:00:00Z");
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

const patient = (mrn: string, name: string): MyPatientRow =>
  ({
    id: `c-${mrn}`,
    name,
    mrn,
    suburb: "Stafford",
    program: "NDIS",
    therapy: "Occupational Therapy",
  }) as MyPatientRow;

const session = (p: Partial<SessionRow>): SessionRow =>
  ({
    id: "s1",
    participant: "Ava Lindqvist",
    participantId: "M1",
    therapist: "Sarah",
    discipline: "Occupational Therapy",
    purpose: "Treatment",
    mode: "Home",
    start: iso(NOW - 6 * DAY),
    end: iso(NOW - 6 * DAY + 3_600_000),
    attendance: "Completed",
    record: "Not Started",
    place: "Stafford",
    program: "NDIS",
    group: "NDIS",
    series: { index: 1, total: 6 },
    goals: { done: 1, total: 2 },
    canEdit: true,
    ...p,
  }) as SessionRow;

const build = (over: Partial<Parameters<typeof buildClinical>[0]> = {}) =>
  buildClinical({
    sessions: [],
    assessments: [],
    plans: [],
    reports: [],
    patients: [patient("M1", "Ava Lindqvist")],
    team: [],
    now: NOW,
    ...over,
  });

describe("clinical list", () => {
  it("skips weekends when counting business days", () => {
    // Friday 11 Dec + 2 business days is Tuesday 15 Dec.
    const fri = Date.parse("2026-12-11T02:00:00Z");
    expect(new Date(addBusinessDays(fri, 2) + 10 * 3_600_000).getUTCDay()).toBe(2);
  });

  it("marks a note late after two business days and asks for the note", () => {
    const [item] = build({ sessions: [session({})] }).mine;
    expect(item?.statuses).toEqual(["note", "late"]);
    expect(item?.action?.label).toBe("Write note");
    expect(item?.dueNote).toMatch(/late/);
  });

  it("blocks signing while goal results are missing and names the gap", () => {
    const [item] = build({
      sessions: [session({ record: "Draft", goals: { done: 0, total: 2 } })],
    }).mine;
    expect(item?.statuses).toContain("blocked");
    expect(item?.blocker?.text).toBe("Goal results not recorded");
  });

  it("keeps signed work out of the default list but shows it under Signed", () => {
    const list = build({
      sessions: [session({ record: "Signed", end: iso(NOW - DAY) })],
    });
    const f = defaultFilters("Occupational Therapy");
    expect(matchItems(pool(list, f), f, NOW)).toHaveLength(0);
    const signed = { ...f, statuses: ["signed" as const] };
    expect(matchItems(pool(list, signed), signed, NOW)).toHaveLength(1);
  });

  it("puts a waiting plan last with no button", () => {
    const assessment = {
      id: "a1",
      participant: "Ava Lindqvist",
      participantId: "M1",
      status: "Pending Signature",
      needId: "n1",
      discipline: "Occupational Therapy",
      purpose: "Initial",
      mode: "Home",
      risk: "Reviewed",
      due: iso(NOW + 2 * DAY),
      progress: 100,
    } as AssessRow;
    const plan = {
      id: "p1",
      participant: "Ava Lindqvist",
      participantId: "M1",
      needId: "n1",
      discipline: "Occupational Therapy",
      state: "Not Started",
      goals: 0,
      achieved: 0,
    } as PlanRow;
    const { mine } = build({ assessments: [assessment], plans: [plan] });
    const waiting = mine.find((i) => i.type === "plan");
    expect(waiting?.waiting).toBe(true);
    expect(waiting?.action).toBeNull();
    expect(needLine(mine.filter((i) => i.type === "plan"))).toBe("all waiting on sign-off");
  });

  it("counts every tab from the same rows", () => {
    const reports = [
      {
        id: "r1",
        type: "Discharge summary",
        status: "Draft",
        gaps: 2,
        dueAt: iso(NOW + DAY),
        participant: "Ava",
        participantId: "M1",
        discipline: "Occupational Therapy",
        author: "Sarah",
      },
    ] as ReportRow[];
    const list = build({ sessions: [session({})], reports });
    const f = defaultFilters("Occupational Therapy");
    const all = matchItems(pool(list, f), f, NOW);
    const byTab = workTypes.map(
      (t) => matchItems(pool(list, { ...f, tab: t }), { ...f, tab: t }, NOW).length,
    );
    expect(byTab.reduce((a, b) => a + b, 0)).toBe(all.length);
    expect(all.find((i) => i.type === "discharge")?.blocker?.text).toMatch(/section/);
  });

  it("keeps team work view only and out of My work", () => {
    const visit: TeamVisit = {
      id: "t1",
      clientId: "c-M1",
      participant: "Ava Lindqvist",
      mrn: "M1",
      suburb: "Stafford",
      funding: "NDIS",
      dateOfBirth: null,
      therapist: "Jo Martin",
      discipline: "Physiotherapy",
      purpose: "Treatment",
      mode: "Home",
      start: iso(NOW + DAY),
      stage: "booked",
    };
    const list = build({ team: [visit] });
    const f = defaultFilters("Occupational Therapy");
    expect(matchItems(pool(list, f), f, NOW)).toHaveLength(0);
    const shared = { ...f, owner: "shared" as const };
    const [item] = matchItems(pool(list, shared), shared, NOW);
    expect(item?.mine).toBe(false);
    expect(item?.action?.label).toBe("Open");
  });
});
