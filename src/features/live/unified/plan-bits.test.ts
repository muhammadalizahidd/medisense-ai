import { describe, expect, it } from "vitest";
import { blankGas, type GoalDto, type PlanSessionRow } from "@/lib/live/tplan";
import { dueDate, goalStanding } from "./plan-bits";

const goal = (x: Partial<GoalDto> = {}): GoalDto => ({
  id: "g1",
  title: "Showering",
  description: "",
  category: "Self-care",
  ownership: "Shared decision",
  priority: "High",
  horizon: "Short-term",
  horizonReason: "",
  type: "Numeric",
  direction: "Increase",
  baseline: "3",
  target: "6",
  current: "3",
  unit: "/10",
  instrument: "COPM",
  context: "",
  reviewFrequency: "Every 4 sessions",
  targetDate: "",
  state: "In Progress",
  holdReason: "",
  barriers: [],
  closure: null,
  achievedBy: null,
  interpretation: "",
  points: [],
  share: null,
  shared: false,
  gas: blankGas(),
  timeframe: "6 weeks",
  sourceItem: "",
  ...x,
});
const session = (gas: Record<string, number>, attendance = "Completed"): PlanSessionRow => ({
  id: "s",
  ref: "S-1",
  start: "2026-12-16T01:00:00Z",
  end: "2026-12-16T02:00:00Z",
  modality: "In person",
  attendance,
  record: "Signed",
  gas,
  results: {},
  late: false,
  home: "",
  note: "",
  recording: "Off",
});

describe("a goal's due date", () => {
  it("counts the timeframe from the first session, unless the goal has its own date", () => {
    expect(dueDate("6 weeks", "2026-12-16")).toBe("2027-01-27");
    expect(dueDate("6 weeks", "2026-12-16", "2027-02-05")).toBe("2027-02-05");
    expect(dueDate("6 weeks", "")).toBe("");
  });
});

describe("where a goal stands", () => {
  it("uses the latest rating from a session that went ahead", () => {
    expect(goalStanding(goal(), []).label).toBe("Not measured yet");
    expect(goalStanding(goal(), [session({ g1: -1 })]).label).toBe("Slow");
    expect(goalStanding(goal(), [session({ g1: -2 })]).label).toBe("Worse");
    const held = [session({ g1: -1 }), session({ g1: 1 })];
    // Two thirds of the way after two of three visits keeps pace; with every visit held it doesn't.
    const better = goalStanding(goal(), [...held, session({}, "Scheduled")]);
    expect(better).toMatchObject({ label: "On track", latest: "Better" });
    expect(goalStanding(goal(), held).label).toBe("Slow");
    expect(goalStanding(goal(), [session({ g1: 1 }, "No Show")]).label).toBe("Not measured yet");
  });

  it("prefers a measured value, and reads a goal that should go down the right way", () => {
    const point = { value: "4", date: "", source: "", context: "", by: "" };
    const up = goalStanding(goal({ current: "4", points: [point] }), []);
    expect(up.latest).toBe("4");
    expect(up.share).toBeCloseTo(1 / 3);
    const down = goal({ direction: "Decrease", baseline: "8", target: "2", current: "5" });
    expect(goalStanding({ ...down, points: [point] }, []).label).toBe("On track");
  });
});
