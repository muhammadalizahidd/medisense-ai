import { describe, expect, it } from "vitest";
import { hubs } from "./navigation";
import { pageLook } from "./page-look";

describe("pageLook", () => {
  it("gives every page of every admin section an icon, and one colour per section", () => {
    for (const tabs of Object.values(hubs)) {
      const looks = tabs.map((t) => pageLook(t.href));
      expect(looks.every(Boolean)).toBe(true);
      expect(new Set(looks.map((l) => l?.tone)).size).toBe(1);
    }
  });

  it("uses the closest page above a record", () => {
    expect(pageLook("/care/intake/matching")).not.toEqual(pageLook("/care/intake"));
    expect(pageLook("/care/hr/timesheets/abc")).toEqual(pageLook("/care/hr/timesheets"));
  });

  it("leaves sign-in and the patient's own pages alone", () => {
    expect(pageLook("/login")).toBeNull();
    expect(pageLook("/patient/home")).toBeNull();
    expect(pageLook("/mobile/staff")).toBeNull();
  });
});
