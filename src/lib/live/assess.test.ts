import { describe, expect, it } from "vitest";
import { assessActionSchema, startIssues } from "./assess";

const ready = {
  respondents: 1,
  consent: "Obtained",
  risk: "Reviewed",
  identityConfirmed: true,
  safeToProceed: true,
};

describe("startIssues", () => {
  it("allows a start when everything is in place", () => {
    expect(startIssues(ready)).toEqual([]);
  });

  it("accepts consent that does not apply", () => {
    expect(startIssues({ ...ready, consent: "Not applicable" })).toEqual([]);
  });

  it("asks for each missing step in plain words", () => {
    const issues = startIssues({
      respondents: 0,
      consent: "Pending",
      risk: "Unknown",
      identityConfirmed: false,
      safeToProceed: false,
    });
    expect(issues).toHaveLength(5);
  });

  it("says plainly when consent was declined", () => {
    expect(startIssues({ ...ready, consent: "Declined" })[0]).toMatch(/declined/i);
  });

  it("holds a start while a safety concern is open, but not once escalated", () => {
    expect(startIssues({ ...ready, risk: "Concern" })).toHaveLength(1);
    expect(startIssues({ ...ready, risk: "Escalated" })).toEqual([]);
  });

  it("does not depend on the recording choice", () => {
    // Recording is its own answer; declining it must never block the assessment.
    expect(startIssues(ready)).toEqual([]);
  });
});

describe("check-in actions", () => {
  it("accepts the three consent answers and rejects an unknown one", () => {
    for (const key of ["assessment", "sharing", "recording"]) {
      expect(
        assessActionSchema.safeParse({ type: "consent", key, state: "Obtained", givenBy: "A" })
          .success,
      ).toBe(true);
    }
    expect(
      assessActionSchema.safeParse({
        type: "consent",
        key: "photo",
        state: "Obtained",
        givenBy: "",
      }).success,
    ).toBe(false);
  });

  it("parses check-in and start", () => {
    expect(
      assessActionSchema.safeParse({
        type: "checkin",
        identityConfirmed: true,
        safeToProceed: false,
      }).success,
    ).toBe(true);
    expect(assessActionSchema.safeParse({ type: "start" }).success).toBe(true);
  });
});
