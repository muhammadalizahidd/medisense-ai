import { describe, expect, it } from "vitest";
import { readinessOf } from "./visit-readiness";

const ready = {
  status: "booked",
  changeRequest: null,
  readiness: "Ready",
  consent: "Complete",
  confirmedByPatient: "2026-12-12T00:00:00.000Z",
} as const;

describe("readinessOf", () => {
  it("is ready when nothing is outstanding", () => {
    expect(readinessOf(ready)?.label).toBe("Ready");
  });

  it("puts a patient's request ahead of everything else", () => {
    const visit = { ...ready, consent: "Outstanding" as const, confirmedByPatient: null };
    expect(readinessOf({ ...visit, changeRequest: "Please cancel Monday" })?.label).toBe(
      "Cancel request",
    );
    expect(readinessOf({ ...visit, changeRequest: "Can we do 2 pm?" })?.label).toBe(
      "Change requested",
    );
  });

  it("checks the address, then consent, then confirmation", () => {
    const visit = { ...ready, consent: "Outstanding" as const, confirmedByPatient: null };
    expect(readinessOf({ ...visit, readiness: "Address Unconfirmed" })?.label).toBe(
      "Address to check",
    );
    expect(readinessOf(visit)?.label).toBe("Consent to confirm");
    expect(readinessOf({ ...ready, confirmedByPatient: null })?.label).toBe(
      "Awaiting confirmation",
    );
  });

  it("says nothing about a visit that is over", () => {
    expect(readinessOf({ ...ready, status: "completed" })).toBeNull();
    expect(readinessOf({ ...ready, status: "cancelled" })).toBeNull();
  });
});
