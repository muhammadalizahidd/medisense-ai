import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { keepDischarge } from "./discharge";
import type { AssessmentDoc, ClientDoc, PlanDoc } from "./models";
import { pickShared, releasedToPatient, type SharedPlanExt } from "./shared-plans";

const signedAt = new Date("2025-02-01T00:00:00Z");
const client = (over: Partial<ClientDoc> = {}) =>
  ({ needs: [{ id: "n", status: "assigned" }], discharged: null, ...over }) as ClientDoc;
const plan = (over: Partial<PlanDoc> = {}) =>
  ({
    _id: new ObjectId(),
    needId: "n",
    version: 1,
    status: "Active",
    approved: { byName: "Sam", at: signedAt },
    goals: [{ id: "g1" }, { id: "g2" }],
    updatedAt: signedAt,
    ...over,
  }) as PlanDoc;
const ext = (p: PlanDoc, state: string, shared: boolean, goalIds = ["g1"]): SharedPlanExt => ({
  _id: p._id,
  state,
  sharing: { shared, goalIds },
});
const done = {
  at: new Date("2025-06-01T00:00:00Z"),
  reason: "Goals met",
  byName: "Sam",
  advice: "Keep walking",
};

describe("what a patient sees of their plans", () => {
  it("hides a plan the therapist didn't share, and goals they left out", () => {
    const [a, b] = [plan(), plan()];
    const seen = pickShared(client(), [a, b], [ext(a, "Active", false), ext(b, "Active", true)]);
    expect(seen.map((s) => s.p)).toEqual([b]);
    expect(seen[0]?.goals.map((g) => g.id)).toEqual(["g1"]);
  });

  it("never shows a draft, even one that a discharge marked completed", () => {
    const draft = plan({ status: "Completed", approved: null });
    const c = client({ discharged: done });
    expect(pickShared(c, [draft], [])).toEqual([]);
    for (const state of ["Draft", "Pending Review", "Ready for Approval"])
      expect(pickShared(c, [draft], [ext(draft, state, true)])).toEqual([]);
  });

  it("reads a plan as finished after discharge, even if its record still says active", () => {
    const p = plan();
    const c = client({ discharged: done });
    expect(pickShared(c, [p], [ext(p, "Active", true)])[0]).toMatchObject({
      state: "Completed",
      current: false,
    });
  });

  it("keeps a replaced plan for the history, dated from the version that replaced it", () => {
    const old = plan({ updatedAt: new Date("2026-01-01T00:00:00Z") });
    const at = new Date("2025-05-04T00:00:00Z");
    const next = plan({ version: 2, approved: { byName: "Sam", at } });
    const seen = pickShared(
      client(),
      [next, old],
      [ext(next, "Active", false), ext(old, "Superseded", true)],
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ current: false, endedAt: at });
  });
});

describe("released assessments", () => {
  const a = {
    released: { summary: "Doing well", byName: "Sam", at: signedAt },
    signed: { byName: "Sam", at: signedAt },
  } as AssessmentDoc;
  const release = (state: string, recipients: string[]) => ({
    _id: new ObjectId(),
    release: { state, recipients },
  });
  it("shows only while signed and released to the patient", () => {
    const own = { familyOf: null };
    expect(releasedToPatient(own, a, release("Shared", ["Participant"]))).toBe(true);
    expect(releasedToPatient(own, a, release("Shared", ["Dr Lee (GP)"]))).toBe(false);
    expect(releasedToPatient(own, a, release("Withheld", []))).toBe(false);
    expect(releasedToPatient(own, { ...a, signed: null }, undefined)).toBe(false);
  });

  it("keeps an older summary once staff open it, but not after the report is reopened", () => {
    const own = { familyOf: null };
    const blank = release("Not released", []);
    expect(releasedToPatient(own, a, blank)).toBe(true);
    expect(releasedToPatient(own, a, { ...blank, reopenedFrom: "" })).toBe(false);
  });
});

describe("coming back after a discharge", () => {
  it("moves the discharge to the history", () => {
    expect(keepDischarge(client({ discharged: done }))).toEqual({
      pastDischarges: { $each: [done] },
    });
    expect(keepDischarge(client())).toEqual({});
  });
});
