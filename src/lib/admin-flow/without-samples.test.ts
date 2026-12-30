import { describe, expect, it } from "vitest";
import { headlineNumbers, needs, NO_FILTERS, weeklyVisits } from "./dashboard";
import { closeOffTotals, referralCounts } from "./derive";
import { seedFlow } from "./seed";
import { withoutSamples } from "./without-samples";

describe("a workflow without its starting records", () => {
  const seeded = seedFlow();
  const empty = withoutSamples(seedFlow());

  it("holds no made-up person or work, and keeps the staff and hours", () => {
    for (const key of ["patients", "visits", "referrals", "changes", "missed", "closeOff"] as const)
      expect(empty[key], key).toEqual([]);
    for (const key of ["incidents", "tasks", "leave", "texts", "audit", "notices"] as const)
      expect(empty[key], key).toEqual([]);
    expect(empty.therapists).toHaveLength(seeded.therapists.length);
    expect(empty.openHours).toEqual(seeded.openHours);
    expect(empty.month).toEqual({ dna: 0, cancelled: 0, shortNotice: 0, rebookedWeek: 0 });
  });

  it("still gives every screen a figure to show", () => {
    expect(headlineNumbers(empty, NO_FILTERS)).toBeDefined();
    // Only the staff's own checks are left to chase.
    const left = needs(empty, NO_FILTERS).flatMap((n) => n.items.map((i) => i.href));
    expect(left.filter((href) => !href.startsWith("/care/therapists/"))).toEqual([]);
    expect(weeklyVisits(empty, NO_FILTERS)).toBeDefined();
    expect(closeOffTotals(empty)).toBeDefined();
    expect(referralCounts(empty)).toBeDefined();
  });

  it("keeps what is tied to a real record or was added since", () => {
    const state = seedFlow();
    const [linked, sample] = state.patients;
    const visit = state.visits.find((v) => v.example);
    if (!linked || !sample || !visit) throw new Error("The starting data has changed");
    linked.liveClientId = "a1b2c3d4e5f6a1b2c3d4e5f6";
    visit.liveId = "b1b2c3d4e5f6a1b2c3d4e5f6";
    const added = { ...sample, id: "someone-new", name: "Someone New" };
    const left = withoutSamples({ ...state, patients: [...state.patients, added] });
    expect(left.patients.map((p) => p.id)).toEqual([linked.id, "someone-new"]);
    expect(left.visits.map((v) => v.id)).toEqual([visit.id]);
  });
});
