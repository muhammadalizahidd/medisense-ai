import { describe, expect, it } from "vitest";
import { goalOutcome, readNotes, writeNotes } from "./review-paper";

describe("review notes in one comments field", () => {
  it("reads back exactly what was written", () => {
    const full = {
      reason: "Goals met",
      partly: "Rails fitted late.",
      tell: ["Patient", "GP"],
      advice: "Re-refer after a fall.\n\nReview in 6 months.",
    };
    expect(readNotes(writeNotes(full))).toEqual(full);
    const adviceOnly = { reason: "", partly: "", tell: [], advice: "Doing well." };
    expect(writeNotes(adviceOnly)).toBe("Doing well.");
    expect(readNotes("Doing well.")).toEqual(adviceOnly);
  });

  it("leaves earlier comments alone, even when they mention a heading further down", () => {
    const old = "Seen at home.\nReason for discharge: not yet decided";
    expect(readNotes(old)).toEqual({ reason: "", partly: "", tell: [], advice: old });
    expect(writeNotes(readNotes(old))).toBe(old);
  });

  it("keeps a reason with line breaks on one line", () => {
    const n = { reason: "", partly: "Late rails.\nNeeds a prompt.", tell: [], advice: "Next" };
    expect(readNotes(writeNotes(n)).partly).toBe("Late rails. Needs a prompt.");
    expect(readNotes(writeNotes(n)).advice).toBe("Next");
  });
});

describe("a goal's outcome", () => {
  const g = { unit: "/10", baseline: "3", target: "6" };
  it("compares the final score with the baseline and target", () => {
    expect(goalOutcome(g, undefined)).toBe("Not scored");
    expect(goalOutcome(g, 7)).toBe("Met");
    expect(goalOutcome(g, 6)).toBe("Met");
    expect(goalOutcome(g, 5)).toBe("Partly met");
    expect(goalOutcome(g, 3)).toBe("Not met");
  });
  it("doesn't compare a score out of 10 with another unit", () => {
    expect(goalOutcome({ ...g, unit: "min" }, 7)).toBe("Scored");
  });
});
