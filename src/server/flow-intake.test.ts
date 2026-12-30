import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { YES_NO_DETAILS } from "@/lib/admin-flow/intake";
import { applyAction } from "@/lib/admin-flow/actions";
import { needsYouToday } from "@/lib/admin-flow/derive";
import { seedFlow } from "@/lib/admin-flow/seed";
import { complete } from "@/lib/live/referral-fixture";
import { flowActionFor } from "./flow-intake";
import type { ReferralDoc } from "./models";

/* A referral sent on the website reaches Intake with every answer, and any admin can decide it. */

const JO = { name: "Jo Bennett", role: "admin" as const };
const docOf = (
  more: Partial<ReferralDoc> = {},
  change?: (r: ReturnType<typeof complete>) => void,
) => {
  const data = complete();
  change?.(data);
  return {
    _id: new ObjectId(),
    data,
    duplicates: [],
    owner: null,
    submittedBy: "public",
    createdAt: new Date(),
    ...more,
  } as unknown as ReferralDoc;
};
const arrive = (doc: ReferralDoc) => {
  const s = seedFlow();
  s.referrals = [];
  applyAction(s, flowActionFor(doc), JO);
  const r = s.referrals[0];
  if (!r) throw new Error("no referral");
  return { s, r };
};

describe("a website referral at Intake", () => {
  it("sends a Yes without details to the clinical lead", () => {
    const { s, r } = arrive(docOf({}, (d) => (d.clinical.knownRisk = "Yes")));
    expect(r.risk).toBe(YES_NO_DETAILS);
    expect(r.behaviours).toBeNull();
    expect(() =>
      applyAction(
        s,
        {
          type: "referral.decide",
          id: r.id,
          send: false,
          decisions: r.services.map((x) => ({ discipline: x.discipline, decision: "accept" })),
        },
        JO,
      ),
    ).toThrow(/clinical/i);
  });

  it("asks for a missing email, but never for a family member somebody else manages", () => {
    const noEmail = (d: ReturnType<typeof complete>) => (d.participant.email = "");
    const email = (doc: ReferralDoc) =>
      arrive(doc).r.checks.find((c) => c.label === "Patient email")?.ok;
    expect(email(docOf())).toBe(true);
    expect(email(docOf({}, noEmail))).toBe("pending");
    const by = { userId: new ObjectId(), name: "Pat Sample", email: "pat@example.test" };
    expect(email(docOf({ origin: "family", requestedBy: by }, noEmail))).toBeUndefined();
  });

  it("can be approved by any admin without being given to anyone", () => {
    const { s, r } = arrive(docOf());
    expect(r.owner).toBeNull();
    expect(needsYouToday(s).filter((i) => i.kind === "Referral")).toMatchObject([
      { patient: expect.stringContaining("Sam Example"), action: "Review" },
    ]);
    const decisions = r.services.map((x) => ({ discipline: x.discipline, decision: "accept" }));
    applyAction(s, { type: "referral.decide", id: r.id, send: false, decisions }, JO);
    expect(r.stage).toBe("ready");
  });
});
