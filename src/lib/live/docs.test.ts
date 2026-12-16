import { describe, expect, it } from "vitest";
import { dueAtOf, noteKindOf } from "./docs";

describe("note due time", () => {
  it("is the end of the second business day, skipping the weekend", () => {
    // Thu 10 Dec 2026, 9:00 Brisbane -> Mon 14 Dec
    expect(dueAtOf("2026-12-09T23:00:00Z").toISOString()).toBe("2026-12-14T13:59:00.000Z");
  });
  it("skips Queensland public holidays", () => {
    // Wed 23 Dec 2026 -> Thu 24, then Tue 29 (25, 26, 28 are holidays, 27 a Sunday)
    expect(dueAtOf("2026-12-22T23:00:00Z").toISOString()).toBe("2026-12-29T13:59:00.000Z");
  });
});

describe("note kind", () => {
  it("groups the stored types", () => {
    expect(noteKindOf("Phone call note")).toBe("contact");
    expect(noteKindOf("Initial assessment summary")).toBe("assessment");
    expect(noteKindOf("SOAP")).toBe("session");
  });
});
