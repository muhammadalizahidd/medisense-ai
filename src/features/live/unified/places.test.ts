import { describe, expect, it } from "vitest";
import { blankFlow, reportBlockers, reportOptional } from "@/lib/live/ot-flow";
import { mainTab, places, stepIds, stepTab } from "./places";

describe("workspace addresses", () => {
  it("gives every tab named by the signing checks a place", () => {
    const f = blankFlow();
    f.answers = { c5: "Yes", c5a: ["Risk of self-harm"] };
    const named = [...reportBlockers(f, { recording: true }), ...reportOptional(f, 0)];
    expect(named.length).toBeGreaterThan(5);
    for (const x of named) expect(Object.keys(places)).toContain(x.tab);
  });

  it("keeps the addresses the patient's treatment cards link to", () => {
    expect(places.assess).toEqual({ main: "assessment", step: "assess" });
    expect(places.plan.main).toBe("plan");
    expect(places.sessions.main).toBe("sessions");
    expect(places.progress.main).toBe("review");
  });

  it("opens each step and tab at an address that leads back to it", () => {
    for (const s of stepIds) expect(places[stepTab[s]].step).toBe(s);
    for (const [main, tab] of Object.entries(mainTab)) expect(places[tab].main).toBe(main);
  });
});
