import { describe, expect, it } from "vitest";
import { journeyOf } from "./journey";
import { seedFlow } from "./seed";
import type { Referral } from "./types";

const s = seedFlow();
const base = s.referrals[0] as Referral;
const person = (patch: Partial<Referral>): Referral => ({
  ...base,
  pills: [],
  behaviours: null,
  risk: null,
  clinicalCheck: undefined,
  offer: undefined,
  ...patch,
});
const at = (patch: Partial<Referral>) => journeyOf(s, person(patch)).at;

describe("journeyOf", () => {
  it("waits at Checked while anything has to be answered first", () => {
    expect(at({ stage: "needs-info" })).toBe(1);
    expect(at({ stage: "needs-review", risk: "Dog at the property" })).toBe(1);
    expect(
      at({ stage: "needs-review", pills: [{ label: "Possible duplicate", tone: "watch" }] }),
    ).toBe(1);
  });

  it("moves through approval to a match", () => {
    expect(at({ stage: "needs-review" })).toBe(1);
    expect(at({ stage: "waitlisted" })).toBe(2);
    expect(at({ stage: "ready" })).toBe(3);
    expect(at({ stage: "matched" })).toBe(4);
  });

  it("stops at approval when somebody is declined", () => {
    expect(journeyOf(s, person({ stage: "declined" }))).toMatchObject({ at: 2, stopped: true });
  });
});
