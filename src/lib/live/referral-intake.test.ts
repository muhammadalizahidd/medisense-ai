import { describe, expect, it } from "vitest";
import {
  defaultIntakeSettings,
  intakeRules,
  sectionSchemas,
  toggleSections,
  type SectionsInput,
} from "./intake";
import {
  acceptChecks,
  clinicalReviewRules,
  contactRules,
  fundingCheckRules,
  intakeContactsSchema,
  referralToIntakeDraft,
  servicesRequestedSchema,
  servicesRules,
} from "./referral-intake";
import { emptyReferral, needsRiskReview, referralRules, type ReferralInput } from "./referral";

const TODAY = "2026-12-07";

/** A parent sending an NDIS referral for a child, with a school visit and a reported risk. */
function referral(over: Partial<ReferralInput> = {}): ReferralInput {
  const base = emptyReferral();
  return {
    ...base,
    submitter: {
      role: "Parent or guardian",
      name: "Pat Example",
      organisation: "",
      email: "pat@example.test",
      phone: "0400 111 222",
      authorityConfirmed: true,
    },
    participant: {
      firstName: "Sam",
      lastName: "Example",
      dateOfBirth: "2019-04-02",
      email: "",
      phone: "",
      address: { street: "1 Test St", suburb: "Aspley", state: "QLD", postcode: "4034" },
    },
    funding: {
      ...base.funding,
      source: "NDIS",
      ndisNumber: "430000001",
      planEndDate: "2027-06-30",
      planType: "Self-Managed",
      fundingPeriods: "No",
    },
    supportCoordinator: { name: "Casey Coordinator", email: "casey@example.test", phone: "" },
    signatory: {
      role: "Parent or guardian",
      name: "Pat Example",
      email: "pat@example.test",
      phone: "",
    },
    booking: {
      role: "Parent or guardian",
      name: "Pat Example",
      email: "pat@example.test",
      phone: "0400 111 222",
      method: "SMS",
      preferredTime: "After 3 pm",
    },
    location: {
      ...base.location,
      type: "School",
      sameAsHome: false,
      address: { street: "9 School Rd", suburb: "Aspley", state: "QLD", postcode: "4034" },
      contactName: "Front office",
      contactPhone: "07 3000 0000",
      contactNotes: "Sign in at reception.",
    },
    clinical: {
      ...base.clinical,
      diagnosis: "Developmental delay",
      behaviours: "No",
      knownRisk: "Yes",
      riskDetails: "Dog on the property",
    },
    supports: [
      {
        support: "Occupational Therapy",
        frequency: "Weekly",
        frequencyOther: "",
        nursingType: "",
        details: "",
      },
      {
        support: "Physiotherapy",
        frequency: "Assessment",
        frequencyOther: "",
        nursingType: "",
        details: "",
      },
    ],
    goals: "Handwriting",
    comments: "Mornings are best",
    consent: { privacy: true, shareWithClinicians: true },
    ...over,
  };
}

describe("referralToIntakeDraft", () => {
  const draft = referralToIntakeDraft(referral());

  it("fills the patient from the participant, and contact details from the booking contact", () => {
    expect(draft.core).toMatchObject({
      firstName: "Sam",
      lastName: "Example",
      dateOfBirth: "2019-04-02",
      phone: "0400 111 222",
      email: "pat@example.test",
      contactMethod: "SMS",
      caller: "someone-else",
    });
  });

  it("keeps the participant's own phone and email when they have them", () => {
    const own = referralToIntakeDraft(
      referral({
        submitter: { ...referral().submitter, role: "Participant" },
        participant: {
          ...referral().participant,
          email: "sam@example.test",
          phone: "0400 999 888",
        },
      }),
    );
    expect(own.core).toMatchObject({
      email: "sam@example.test",
      phone: "0400 999 888",
      caller: "patient",
    });
    expect(own.sections.representative).toBeUndefined();
  });

  it("turns the sections on from what the referral holds", () => {
    expect(draft.sections.address).toMatchObject({ street: "1 Test St", postcode: "4034" });
    expect(draft.sections.funding?.source).toBe("NDIS");
    expect(draft.sections.referral).toMatchObject({
      role: "Parent or guardian",
      name: "Pat Example",
    });
    expect(draft.sections.clinical?.knownRisk).toBe("Yes");
    expect(draft.sections.consents).toMatchObject({
      generalCare: "Given",
      privacyNotice: "Given",
      respondent: "Pat Example",
    });
  });

  it("uses a parent or guardian submitter as the representative", () => {
    expect(draft.sections.representative).toMatchObject({
      name: "Pat Example",
      relationship: "Parent or guardian",
      mayBook: true,
    });
  });

  it("uses the booking contact as representative when a support coordinator sent it", () => {
    const d = referralToIntakeDraft(
      referral({
        submitter: {
          ...referral().submitter,
          role: "Support coordinator",
          name: "Casey Coordinator",
        },
      }),
    );
    expect(d.sections.representative).toMatchObject({
      name: "Pat Example",
      relationship: "Parent or guardian",
    });
  });

  it("maps a school visit to a community visit with the place and the on-site contact", () => {
    expect(draft.setting).toBe("community");
    expect(draft.place).toEqual({ name: "School", address: "9 School Rd, Aspley QLD 4034" });
    expect(draft.onSite).toMatchObject({ name: "Front office", phone: "07 3000 0000" });
  });

  it("maps home and telehealth, and uses the home address when the place is the same", () => {
    const home = referralToIntakeDraft(
      referral({ location: { ...referral().location, type: "Home", sameAsHome: true } }),
    );
    expect(home.setting).toBe("home");
    expect(home.place).toEqual({ name: "", address: "" });
    const tele = referralToIntakeDraft(
      referral({ location: { ...referral().location, type: "Telehealth" } }),
    );
    expect(tele.setting).toBe("telehealth");
    const sameSchool = referralToIntakeDraft(
      referral({ location: { ...referral().location, sameAsHome: true } }),
    );
    expect(sameSchool.place.address).toBe("1 Test St, Aspley QLD 4034");
  });

  it("keeps every requested support, goals and notes, and only the contacts that have a name", () => {
    expect(draft.services.map((s) => s.support)).toEqual(["Occupational Therapy", "Physiotherapy"]);
    expect(draft.goals).toBe("Handwriting");
    expect(draft.comments).toBe("Mornings are best");
    expect(draft.contacts.map((c) => c.kind)).toEqual([
      "Signatory",
      "Booking contact",
      "Support coordinator",
    ]);
    const none = referralToIntakeDraft(
      referral({ supportCoordinator: { name: "", email: "", phone: "" } }),
    );
    expect(none.contacts.map((c) => c.kind)).toEqual(["Signatory", "Booking contact"]);
  });

  it("does not change the referral it was given", () => {
    const r = referral();
    const before = JSON.stringify(r);
    referralToIntakeDraft(r);
    expect(JSON.stringify(r)).toBe(before);
  });

  it("produces sections the intake schemas accept and no blockers from the intake rules", () => {
    for (const s of toggleSections) {
      const values = (draft.sections as SectionsInput)[s];
      if (values) expect(sectionSchemas[s].safeParse(values).success, s).toBe(true);
    }
    expect(servicesRequestedSchema.safeParse(draft.services).success).toBe(true);
    expect(intakeContactsSchema.safeParse(draft.contacts).success).toBe(true);
    const out = intakeRules(
      {
        core: {
          ...draft.core,
          discipline: "Occupational Therapy",
          setting: draft.setting,
          place: draft.place,
        },
        sections: draft.sections,
        notApplicable: {},
      },
      defaultIntakeSettings,
      TODAY,
    );
    expect(out.blockers).toEqual([]);
    expect(referralRules(referral(), { managed: true })).toEqual([]);
  });
});

describe("services requested", () => {
  const ot = {
    support: "Occupational Therapy",
    frequency: "Weekly",
    frequencyOther: "",
    nursingType: "",
    details: "",
  } as const;

  it("refuses the same support twice", () => {
    expect(servicesRequestedSchema.safeParse([ot, ot]).success).toBe(false);
  });

  it("applies the same rules as the referral, under a services path", () => {
    const issues = servicesRules([
      { ...ot, support: "Nursing" },
      { ...ot, support: "Other", details: "" },
      { ...ot, support: "Physiotherapy", frequency: "Other" },
    ]);
    expect(issues.map((i) => i.path.join("."))).toEqual([
      "services.0.nursingType",
      "services.1.details",
      "services.2.frequencyOther",
    ]);
  });
});

describe("contacts", () => {
  it("lets a blank row alone but needs a name and a way to reach a filled one", () => {
    const blank = {
      kind: "Support coordinator",
      role: "Support coordinator",
      name: "",
      email: "",
      phone: "",
    } as const;
    expect(contactRules([blank])).toEqual([]);
    const issues = contactRules([
      { ...blank, email: "a@example.test" },
      { ...blank, name: "Casey" },
    ]);
    expect(issues.map((i) => i.path.join("."))).toEqual(["contacts.0.name", "contacts.1.phone"]);
  });

  it("allows each kind once", () => {
    const c = {
      kind: "Signatory",
      role: "Participant",
      name: "A",
      email: "",
      phone: "0400 000 000",
    } as const;
    expect(intakeContactsSchema.safeParse([c, c]).success).toBe(false);
  });
});

describe("clinical review", () => {
  const review = {
    decision: "Accepted",
    notes: "Suitable",
    riskAction: "",
    precaution: "",
  } as const;

  it("always needs review notes", () => {
    expect(clinicalReviewRules({ ...review, notes: " " }, false).map((i) => i.message)).toEqual([
      "Write the clinical review notes",
    ]);
  });

  it("needs a risk action and a precaution to accept when a risk was reported", () => {
    const issues = clinicalReviewRules(review, true);
    expect(issues.map((i) => i.path.join("."))).toEqual([
      "clinicalReview.riskAction",
      "clinicalReview.precaution",
    ]);
    expect(
      clinicalReviewRules({ ...review, riskAction: "Two staff", precaution: "Dog on site" }, true),
    ).toEqual([]);
  });

  it("does not need them to waitlist or decline, or when no risk was reported", () => {
    expect(clinicalReviewRules({ ...review, decision: "Declined" }, true)).toEqual([]);
    expect(clinicalReviewRules(review, false)).toEqual([]);
  });

  it("reports a risk the same way the referral does", () => {
    expect(needsRiskReview(referral())).toBe(true);
    expect(
      needsRiskReview(referral({ clinical: { ...referral().clinical, knownRisk: "No" } })),
    ).toBe(false);
  });
});

describe("funding check", () => {
  it("needs the reason for an exception", () => {
    const check = {
      verification: "Exception",
      exceptionReason: " ",
      agreement: "Signed",
      consentRecorded: true,
      notes: "",
    } as const;
    expect(fundingCheckRules(check)).toHaveLength(1);
    expect(fundingCheckRules({ ...check, exceptionReason: "Plan pending" })).toEqual([]);
    expect(fundingCheckRules({ ...check, verification: "Verified" })).toEqual([]);
  });
});

describe("what blocks accepting", () => {
  const ready = {
    clinicalReview: { decision: "Accepted" },
    fundingCheck: { agreement: "Signed", consentRecorded: true },
    region: "Brisbane North",
    duplicateUndecided: false,
    services: [],
  } as const;

  it("lets a fully checked referral through", () => {
    expect(acceptChecks(ready)).toEqual([]);
  });

  it("lists every step still open, in the server's words", () => {
    expect(
      acceptChecks({
        clinicalReview: null,
        fundingCheck: null,
        region: null,
        duplicateUndecided: true,
        services: [],
      }),
    ).toEqual([
      "Clinical triage hasn't accepted it.",
      "Record the funding review.",
      "Set the service region for matching.",
      "Decide on the possible duplicate.",
    ]);
  });

  it("needs consent and a signed agreement", () => {
    expect(
      acceptChecks({ ...ready, fundingCheck: { agreement: "Sent", consentRecorded: false } }),
    ).toEqual(["Record the participant's consent.", "The service agreement isn't signed yet."]);
  });

  it("needs one accepted service, and a reason for each one that isn't", () => {
    const declined = { decision: "Declined", reason: "" } as const;
    expect(acceptChecks({ ...ready, services: [declined] })).toEqual([
      "Accept at least one service, or waitlist or decline the referral instead.",
      "Give a reason for each service that isn't accepted.",
    ]);
    expect(
      acceptChecks({
        ...ready,
        services: [undefined, { decision: "Waitlisted", reason: "No capacity" }],
      }),
    ).toEqual([]);
  });
});
