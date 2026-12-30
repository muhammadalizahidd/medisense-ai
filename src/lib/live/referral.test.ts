import { describe, expect, it } from "vitest";
import {
  canMove,
  completenessGaps,
  emptyReferral,
  familyReferralSchema,
  frequencyFor,
  isFinal,
  needsRiskReview,
  referralRules,
  referralSchema,
  resolveContacts,
  sampleReferral,
  type ReferralInput,
} from "./referral";
import { complete } from "./referral-fixture";

describe("referral status machine", () => {
  it("follows the lifecycle from intake to acceptance", () => {
    expect(canMove("Under Admin Review", "Clinical Triage")).toBe(true);
    expect(canMove("Clinical Triage", "Funding Review")).toBe(true);
    expect(canMove("Funding Review", "Accepted")).toBe(true);
  });

  it("refuses skipping clinical triage or funding", () => {
    expect(canMove("Under Admin Review", "Accepted")).toBe(false);
    expect(canMove("Clinical Triage", "Accepted")).toBe(false);
  });

  it("returns an answered request to the stage that asked", () => {
    expect(canMove("Needs Information", "Clinical Triage")).toBe(true);
    expect(canMove("Needs Information", "Funding Review")).toBe(true);
  });

  it("treats declined and withdrawn as final", () => {
    expect(isFinal("Declined")).toBe(true);
    expect(isFinal("Withdrawn")).toBe(true);
    expect(isFinal("Accepted")).toBe(false);
  });
});

const pickSafety = ({ clinical }: ReferralInput) => ({
  behaviours: clinical.behaviours,
  knownRisk: clinical.knownRisk,
});

describe("referral form rules", () => {
  it("accepts a complete referral", () => {
    expect(referralSchema.safeParse(complete()).success).toBe(true);
  });

  it("needs the NDIS number, plan end date and plan type for NDIS", () => {
    const r = complete();
    r.funding.ndisNumber = "";
    r.funding.planType = "";
    const result = referralSchema.safeParse(r);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join("."));
    expect(paths).toContain("funding.ndisNumber");
    expect(paths).toContain("funding.planType");
  });

  it("takes a Yes about risk without details, and still sends it to clinical review", () => {
    const r = complete();
    r.clinical.knownRisk = "Yes";
    expect(referralSchema.safeParse(r).success).toBe(true);
    expect(needsRiskReview(r)).toBe(true);
  });

  it("needs both safety questions answered", () => {
    const r = complete();
    r.clinical = { ...r.clinical, ...pickSafety(emptyReferral()) };
    const result = referralSchema.safeParse(r);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["clinical.behaviours", "clinical.knownRisk"]));
  });

  it("leaves the nursing type optional, as on the referral form", () => {
    const r = complete();
    r.supports = [
      { support: "Nursing", frequency: "Weekly", frequencyOther: "", nursingType: "", details: "" },
    ];
    expect(referralSchema.safeParse(r).success).toBe(true);
  });

  it("needs the patient email, unless another account manages them", () => {
    const r = complete();
    r.participant.email = "";
    r.booking.email = "pat@example.test";
    expect(referralSchema.safeParse(r).success).toBe(false);
    expect(familyReferralSchema.safeParse(r).success).toBe(true);
  });

  it("needs the plan manager company and email only when plan managed", () => {
    const r = complete();
    r.funding.planType = "Plan Managed";
    const paths = referralRules(r).map((i) => i.path.join("."));
    expect(paths).toEqual(["funding.planManagerCompany", "funding.planManagerEmail"]);
  });

  it("takes everything the referral form leaves optional as blank", () => {
    const r = complete();
    const blank = { name: "", email: "", phone: "" };
    r.signatory = { ...r.signatory, ...blank };
    r.booking = { ...r.booking, ...blank };
    r.clinical.diagnosis = "";
    r.goals = "";
    r.supports = [];
    r.funding.fundingPeriods = "Yes";
    expect(referralRules(r)).toEqual([]);
    expect(referralSchema.safeParse(r).success).toBe(true);
  });
});

describe("rules checked step by step", () => {
  /** Mid-form: consent and later steps are still blank, so the schema alone skips these rules. */
  function midForm(): ReferralInput {
    return { ...complete(), consent: emptyReferral().consent, supports: [] };
  }
  const paths = (r: ReferralInput) => referralRules(r).map((i) => i.path.join("."));

  it("finds the NDIS answers before consent is given", () => {
    const r = midForm();
    r.funding.ndisNumber = "  ";
    r.funding.planEndDate = "";
    r.funding.planType = "";
    expect(paths(r)).toEqual(
      expect.arrayContaining(["funding.ndisNumber", "funding.planEndDate", "funding.planType"]),
    );
  });

  it("finds the funding period dates before consent is given", () => {
    const r = midForm();
    r.funding.fundingPeriods = "Yes";
    r.funding.periods = [{ start: "2027-01-01", end: "2026-12-01" }];
    expect(paths(r)).toContain("funding.periods.0.end");
  });

  it("finds the missing email before consent is given", () => {
    const r = midForm();
    r.participant.email = "";
    expect(paths(r)).toContain("participant.email");
  });

  it("has nothing to say about a complete referral", () => {
    expect(referralRules(complete())).toEqual([]);
  });
});

describe("linked contacts", () => {
  it("takes the participant's details when they sign", () => {
    const r = complete();
    r.signatory = { role: "Participant", name: "", email: "", phone: "" };
    const out = resolveContacts(r, false);
    expect(out.signatory).toMatchObject({ name: "Sam Example", email: "sam.example@example.test" });
  });

  it("copies the signatory to booking when they're the same person", () => {
    const r = complete();
    r.booking = { ...r.booking, role: "Other", name: "", email: "", phone: "" };
    const out = resolveContacts(r, true);
    expect(out.booking).toMatchObject({
      role: "Parent or guardian",
      name: "Pat Example",
      phone: "0400 000 000",
      method: "Phone",
    });
  });

  it("takes a named support coordinator's details", () => {
    const r = complete();
    r.supportCoordinator = { name: "Lee Coord", email: "lee@example.test", phone: "0400 111 222" };
    r.signatory = { role: "Support coordinator", name: "", email: "", phone: "" };
    expect(resolveContacts(r, false).signatory.name).toBe("Lee Coord");
  });

  it("asks for the participant's email when they book and have none", () => {
    const r = complete();
    r.participant.email = "";
    r.signatory = { role: "Participant", name: "", email: "", phone: "" };
    const paths = referralRules(resolveContacts(r, true)).map((i) => i.path.join("."));
    expect(paths).toContain("participant.email");
  });
});

describe("completeness check", () => {
  it("flags the missing NDIS plan document", () => {
    const gaps = completenessGaps(complete(), []);
    expect(gaps.map((g) => g.field)).toEqual(["document:NDIS plan"]);
  });

  it("is satisfied once the plan is attached", () => {
    expect(completenessGaps(complete(), [{ kind: "NDIS plan" }])).toEqual([]);
  });

  it("asks for the plan manager when plan managed", () => {
    const r = complete();
    r.funding.planType = "Plan Managed";
    const fields = completenessGaps(r, [{ kind: "NDIS plan" }]).map((g) => g.field);
    expect(fields).toContain("funding.planManagerCompany");
    expect(fields).toContain("funding.planManagerEmail");
  });
});

describe("risk and frequency", () => {
  it("sends Unknown risk to clinical review: no answer is not proof of no risk", () => {
    const r = complete();
    r.clinical.knownRisk = "Unknown";
    expect(needsRiskReview(r)).toBe(true);
    expect(needsRiskReview(complete())).toBe(false);
  });

  it("books assessment-only supports as one assessment", () => {
    expect(
      frequencyFor({
        support: "Functional Capacity Assessment",
        frequency: "Weekly",
        frequencyOther: "",
        nursingType: "",
        details: "",
      }),
    ).toBe("Assessment");
  });
});

describe("sample referral", () => {
  it("is always a complete, valid referral", () => {
    for (let i = 0; i < 20; i++)
      expect(referralSchema.safeParse(sampleReferral()).success).toBe(true);
  });
});
