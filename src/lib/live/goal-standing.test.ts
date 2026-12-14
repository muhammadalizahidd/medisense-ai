import { describe, expect, it } from "vitest";
import { goalShare, goalStanding } from "./goal-standing";

const goal = { baseline: 8, target: 20, attended: 4, planned: 8 };

describe("goalStanding", () => {
  it("waits for a result", () => {
    expect(goalStanding({ ...goal, latest: null })).toBe("Not measured yet");
  });

  it("compares progress with the sessions held", () => {
    expect(goalStanding({ ...goal, latest: 14 })).toBe("On track");
    expect(goalStanding({ ...goal, latest: 12 })).toBe("Slow");
    expect(goalStanding({ ...goal, latest: 20 })).toBe("Achieved");
  });

  it("handles goals that run downwards", () => {
    const down = { baseline: 12, target: 4, attended: 4, planned: 8 };
    expect(goalStanding({ ...down, latest: 7 })).toBe("On track");
    expect(goalStanding({ ...down, latest: 11 })).toBe("Slow");
    expect(goalStanding({ ...down, latest: 3 })).toBe("Achieved");
    expect(goalShare(12, 4, 14)).toBe(0);
  });
});
