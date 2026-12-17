import { describe, expect, it } from "vitest";
import { programChoices, programOf } from "./program";

describe("programOf", () => {
  const today = "2026-12-14";
  it("groups an NDIS child under nine as Early Childhood", () => {
    expect(programOf("NDIS", "2020-01-05", today)).toBe("Early Childhood");
    expect(programOf("NDIS", "2017-12-14", today)).toBe("NDIS");
    expect(programOf("NDIS", "2017-12-15", today)).toBe("Early Childhood");
  });
  it("keeps NDIS when the date of birth is missing", () => {
    expect(programOf("NDIS", null, today)).toBe("NDIS");
    expect(programOf("NDIS", "", today)).toBe("NDIS");
  });
  it("names the other streams", () => {
    expect(programOf("Workers Compensation", null, today)).toBe("Workers Comp");
    expect(programOf("Aged Care", "2020-01-01", today)).toBe("Aged Care");
    expect(programOf("Private", null, today)).toBe("Private");
    expect(programOf("DVA", null, today)).toBe("DVA");
    expect(programOf(undefined, null, today)).toBe("Other");
  });
  it("always offers DVA, and Other only when present", () => {
    expect(programChoices([])).toEqual([
      "Early Childhood",
      "NDIS",
      "Workers Comp",
      "Aged Care",
      "Private",
      "DVA",
    ]);
    expect(programChoices(["Other"])).toContain("Other");
    expect(programChoices(["DVA"])).not.toContain("Other");
  });
});
