import { describe, expect, it } from "vitest";
import { AREAS, areaOf, compareFindings, numbersAllowed } from "./daily";

const f = (key: string, severity: "high" | "medium" | "low", check = "unsigned-notes") => ({
  key,
  check,
  severity,
});

describe("daily operations report", () => {
  it("labels each finding by how it changed since the last report", () => {
    const { open, fixed } = compareFindings(
      [f("a", "high"), f("b", "medium"), f("c", "low"), f("d", "medium")],
      [f("a", "medium"), f("b", "medium"), f("c", "medium"), f("e", "high")],
      new Set(["unsigned-notes"]),
    );
    const change = Object.fromEntries(open.map((x) => [x.key, x.change]));
    expect(change).toEqual({ a: "worse", b: "still-open", c: "better", d: "new" });
    expect(fixed.map((x) => x.key)).toEqual(["e"]);
  });

  it("never counts a finding as fixed when its rule didn't run today", () => {
    const { open, fixed } = compareFindings([], [f("x", "high", "safety")], new Set(["caseload"]));
    expect(fixed).toEqual([]);
    expect(open).toMatchObject([{ key: "x", change: "unverified", before: "high" }]);
  });

  it("puts every rule in exactly one area", () => {
    const all = AREAS.flatMap((a) => a.checks);
    expect(new Set(all).size).toBe(all.length);
    expect(areaOf("invoices-overdue")).toBe("billing");
    expect(areaOf("something-new")).toBe("comms");
  });

  it("accepts a summary only when its numbers come from the figures", () => {
    const facts = { visits: { completed: 12, planned: 15 } };
    expect(numbersAllowed("12 of 15 visits were done.", facts)).toBe(true);
    expect(numbersAllowed("13 visits were done.", facts)).toBe(false);
  });
});
