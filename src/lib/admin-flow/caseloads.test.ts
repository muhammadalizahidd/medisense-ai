import { describe, expect, it } from "vitest";
import { loadScore, withPeople } from "./caseloads";
import { programCounts, NO_FILTERS } from "./dashboard";
import { changeCounts } from "./derive";
import { seedFlow } from "./seed";
import { mondayOf } from "./time";

const state = { ...seedFlow(), patients: [] };
const [first, second] = state.therapists.map((t) => t.id) as [string, string];

describe("caseloads from the patient records", () => {
  const next = withPeople(state, [
    { program: "NDIS", therapistIds: [first] },
    { program: "NDIS", therapistIds: [first, second] },
    { program: "Aged Care", therapistIds: [] },
  ]);
  const of = (id: string) => next.therapists.find((t) => t.id === id);

  it("counts only the people a therapist sees", () => {
    expect(of(first)?.caseload).toBe(2);
    expect(of(second)?.caseload).toBe(1);
    expect(of(first)?.room).toBe(Math.max(0, (of(first)?.limit ?? 0) - 2));
  });

  it("counts a person with two therapists once, and nobody still waiting for one", () => {
    const total = programCounts(next, NO_FILTERS, []).reduce((sum, row) => sum + row.patients, 0);
    expect(total).toBe(2);
  });

  it("leaves the stored state alone", () => {
    expect(state).not.toHaveProperty("people");
  });
});

describe("the load score", () => {
  it("is Watch at three quarters full and At Risk when full", () => {
    expect(loadScore(0, 20)).toBe(0);
    expect(loadScore(14, 20)).toBeLessThan(60);
    expect(loadScore(15, 20)).toBe(60);
    expect(loadScore(20, 20)).toBe(80);
    expect(loadScore(40, 20)).toBe(100);
    expect(loadScore(3, 0)).toBe(100);
  });
});

describe("changes answered this week", () => {
  it("counts from Monday, and nothing older or undated", () => {
    const template = state.changes[0];
    if (!template) throw new Error("The starting data has no change request");
    const answered = (doneD?: number) => ({ ...template, status: "done" as const, doneD });
    const changes = [answered(0), answered(mondayOf(0) - 1), answered()];
    expect(changeCounts({ ...state, changes }).doneWeek).toBe(1);
  });
});
