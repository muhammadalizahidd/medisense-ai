import { describe, expect, it } from "vitest";
import { acceptanceKind } from "./acceptance";

const mine = "t1";
const base = { bySelf: false, therapistId: mine, visitPurpose: "follow-up" };

describe("acceptanceKind", () => {
  it("needs a yes for a new patient or a service with no clinician", () => {
    expect(acceptanceKind({ ...base, need: null })).toBe("case");
    expect(acceptanceKind({ ...base, need: { therapistId: null, frequency: "Weekly" } })).toBe(
      "case",
    );
  });

  it("lets a clinician book their own patient without asking themselves", () => {
    expect(
      acceptanceKind({
        ...base,
        bySelf: true,
        need: { therapistId: mine, frequency: "Assessment" },
      }),
    ).toBeNull();
  });

  it("confirms a follow-up inside a routine the clinician already has", () => {
    for (const frequency of ["Weekly", "Fortnightly", "Monthly"] as const) {
      expect(acceptanceKind({ ...base, need: { therapistId: mine, frequency } })).toBeNull();
    }
  });

  it("asks for an extra visit that is not part of a routine", () => {
    expect(acceptanceKind({ ...base, need: { therapistId: mine, frequency: "Assessment" } })).toBe(
      "visit",
    );
    expect(
      acceptanceKind({
        ...base,
        visitPurpose: "assessment",
        need: { therapistId: mine, frequency: "Weekly" },
      }),
    ).toBe("visit");
  });

  it("asks a clinician who is not the service's own", () => {
    expect(acceptanceKind({ ...base, need: { therapistId: "other", frequency: "Weekly" } })).toBe(
      "visit",
    );
  });
});
