import { describe, expect, it } from "vitest";
import { presetReferral, referralPresets } from "./referral-presets";
import { referralSchema, sampleReferral } from "./referral";

const problems = (r: unknown) => {
  const x = referralSchema.safeParse(r);
  return x.success ? [] : x.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("sample answers for the referral form", () => {
  it("can be sent as they are, for every ready-made person", () => {
    for (const p of referralPresets) expect(problems(presetReferral(p)), p.id).toEqual([]);
    for (let i = 0; i < 40; i += 1) expect(problems(sampleReferral())).toEqual([]);
  });
});
