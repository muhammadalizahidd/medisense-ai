import { describe, expect, it } from "vitest";
import { planChanges, type PlanVersionContent } from "./plan-changes";

const goal = {
  id: "g1",
  title: "Stand at the bench",
  target: "20",
  unit: "min",
  targetDate: "2027-02-05",
  state: "In Progress",
} as const;

const v1: PlanVersionContent = {
  goals: [goal, { ...goal, id: "g2", title: "Shower safely" }],
  interventions: [{ name: "Task practice" }],
  ot: { sessions: 8, minutes: 60, interval: "Weekly" },
};

describe("planChanges", () => {
  it("is empty when nothing changed", () => {
    expect(planChanges(v1, v1)).toEqual([]);
  });

  it("lists new targets, stopped and added goals and session changes", () => {
    const v2: PlanVersionContent = {
      goals: [
        { ...goal, target: "30" },
        { ...goal, id: "g2", title: "Shower safely", state: "Discontinued" },
        { ...goal, id: "g3", title: "Walk to the letterbox" },
      ],
      interventions: [{ name: "Task practice" }],
      ot: { sessions: 6, minutes: 60, interval: "Fortnightly" },
    };
    expect(planChanges(v1, v2).map((c) => [c.kind, c.goalId])).toEqual([
      ["target", "g1"],
      ["stopped", "g2"],
      ["added", "g3"],
      ["sessions", null],
    ]);
  });
});
