import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  clinicalReviewOpen,
  defaultIntakeSettings,
  emptySection,
  intakeRules,
  type AddPatientInput,
} from "@/lib/live/intake";
import {
  extraContactsFrom,
  extraNeeds,
  extrasIssues,
  notesFrom,
  draftForExisting,
  existingPatientUpdate,
  forbiddenSections,
  holdsForReferral,
  withClinicalReview,
  newPatientRecord,
  onRecordOf,
  referralFromBooking,
  siteFor,
  visitRecord,
} from "./intake";
import type { ClientDoc } from "./models";

const TODAY = "2026-12-05";
const at = new Date("2026-12-05T01:00:00Z");
const therapist = { _id: new ObjectId(), region: "Brisbane North" as const };

/** A fictional adult booking a home OT visit by phone, every optional section off. */
function input(over: Partial<AddPatientInput> = {}): AddPatientInput {
  return {
    mode: "new",
    idempotencyKey: "6f1c2a8e-4b7d-4c1a-9e2f-3a5b7c9d1e2f",
    core: {
      urgency: "routine",
      urgencyNote: "",
      firstName: "Sam",
      lastName: "Example",
      dateOfBirth: "1980-03-14",
      dobSkipReason: "",
      phone: "0400 000 000",
      email: "sam@example.test",
      contactMethod: "Phone",
      caller: "patient",
      discipline: "Occupational Therapy",
      visitPurpose: "first-visit",
      setting: "telehealth",
      therapistId: therapist._id.toHexString(),
      start: "2026-12-08T00:30:00.000Z",
      minutes: 45,
      reason: "Getting dressed has become hard",
      place: { name: "", address: "" },
    },
    sections: {},
    notApplicable: {},
    duplicateNote: "",
    ...over,
  };
}

function record(i: AddPatientInput) {
  return newPatientRecord(i, {
    clientId: new ObjectId(),
    userId: new ObjectId(),
    createdBy: new ObjectId(),
    mrn: "MRN-05122026-0001",
    byName: "Reception",
    at,
    therapist,
    needId: "need1",
    outcome: intakeRules(i, defaultIntakeSettings, TODAY),
  });
}

describe("newPatientRecord: the quick path", () => {
  it("opens a record with the basics and lists the rest as pending", () => {
    const c = record(input());
    expect(c.name).toBe("Sam Example");
    expect(c.funding).toBe("Private");
    expect(c.suburb).toBe("To confirm");
    expect(c.region).toBe("Brisbane North");
    expect(c.contacts).toEqual([]);
    expect(c.consents?.every((x) => x.state === "Not asked")).toBe(true);
    expect(c.needs).toEqual([
      expect.objectContaining({
        id: "need1",
        support: "Occupational Therapy",
        status: "assigned",
        source: "direct",
        concern: "Getting dressed has become hard",
        location: "Telehealth",
      }),
    ]);
    expect(c.intake?.state).toBe("pending");
    expect(c.intake?.sections.funding).toEqual({
      state: "pending",
      reason: "",
      byName: "Reception",
      at,
    });
    expect(c.intake?.sections.referral?.state).toBe("not-applicable");
  });
});

describe("newPatientRecord: sections switched on", () => {
  it("saves each section where the record already keeps it", () => {
    const i = input({
      core: { ...input().core, setting: "home", dateOfBirth: "2015-04-02" },
      sections: {
        address: {
          ...emptySection("address"),
          street: "1 Test St",
          suburb: "Chermside",
          postcode: "4032",
          accessNotes: "Side gate",
        },
        representative: {
          ...emptySection("representative"),
          name: "Pat Example",
          relationship: "Mother",
          phone: "0400 111 222",
          mayReceiveReports: true,
        },
        funding: {
          ...emptySection("funding"),
          ndisNumber: "430000000",
          planEndDate: "2027-06-30",
          planType: "Self-Managed",
        },
        consents: { generalCare: "Given", privacyNotice: "Given", respondent: "Pat Example" },
      },
    });
    const c = record(i);
    expect(c.suburb).toBe("Chermside");
    expect(c.profile?.address).toEqual({
      street: "1 Test St",
      suburb: "Chermside",
      state: "QLD",
      postcode: "4032",
    });
    expect(c.funding).toBe("NDIS");
    expect(c.fundingDetails?.ndisNumber).toBe("430000000");
    expect(c.contacts).toEqual([
      expect.objectContaining({
        role: "Parent",
        name: "Pat Example",
        state: "Unverified",
        authorityType: "Parent/Guardian",
        authorityScope: [
          "View",
          "Communicate",
          "Schedule",
          "Receive documents",
          "Approved reports",
        ],
        primaryFor: ["Booking"],
      }),
    ]);
    const general = c.consents?.find((x) => x.key === "general-care");
    expect(general).toEqual(
      expect.objectContaining({
        state: "Given",
        respondent: "Pat Example",
        recordedBy: "Reception",
      }),
    );
    expect(c.consents?.find((x) => x.key === "recording")?.state).toBe("Not asked");
    expect(c.intake?.sections.address?.state).toBe("complete");
    expect(c.intake?.sections.representative?.state).toBe("complete");
    expect(c.intake?.sections.emergency?.state).toBe("pending");
  });

  it("turns safety answers into precautions for visiting clinicians", () => {
    const c = record(
      input({
        sections: {
          clinical: {
            ...emptySection("clinical"),
            knownRisk: "Yes",
            riskDetails: "Large dog at the address",
            precautions: "Call before arriving",
            allergies: "Latex",
          },
        },
      }),
    );
    expect(c.precautions).toBe(
      "Call before arriving. Known risk: Large dog at the address. Allergies or medicines: Latex",
    );
  });
});

describe("visitRecord and siteFor", () => {
  const ctx = {
    appointmentId: new ObjectId(),
    clientId: new ObjectId(),
    therapistId: therapist._id,
    needId: "need1",
    ref: "APT-000123",
    at,
  };

  it("books the chosen length, purpose, setting and reason", () => {
    const v = visitRecord(input(), ctx);
    expect(v.end.getTime() - v.start.getTime()).toBe(45 * 60_000);
    expect(v.modality).toBe("Telehealth");
    expect(v.site?.location).toBe("Telehealth");
    expect(v.purpose).toBe("Initial Assessment");
    expect(v.visitPurpose).toBe("first-visit");
    expect(v.setting).toBe("telehealth");
    expect(v.reason).toBe("Getting dressed has become hard");
    expect(v.idempotencyKey).toBe("6f1c2a8e-4b7d-4c1a-9e2f-3a5b7c9d1e2f");
    expect(v.holdsSlot).toBe(true);
    expect(v.status).toBe("booked");
  });

  it("uses the home address or the named place for in-person visits", () => {
    const home = input({
      core: { ...input().core, setting: "home" },
      sections: {
        address: {
          ...emptySection("address"),
          street: "1 Test St",
          suburb: "Chermside",
          postcode: "4032",
          parking: "Driveway",
        },
      },
    });
    expect(siteFor(home)).toEqual(
      expect.objectContaining({
        location: "Home",
        address: "1 Test St, Chermside, QLD 4032",
        parking: "Driveway",
      }),
    );
    const school = input({
      core: {
        ...input().core,
        setting: "community",
        place: { name: "Example State School", address: "2 School Rd, Aspley" },
      },
    });
    expect(siteFor(school)).toEqual(
      expect.objectContaining({
        location: "Other community location",
        siteName: "Example State School",
        address: "2 School Rd, Aspley",
      }),
    );
  });
});

/** An existing patient as an earlier referral left them. */
function existingClient(over: Partial<ClientDoc> = {}): ClientDoc {
  return {
    _id: new ObjectId(),
    name: "Ruth Example",
    dateOfBirth: null,
    email: "",
    phone: "0400 222 333",
    suburb: "Aspley",
    region: "Brisbane North",
    funding: "Aged Care",
    needs: [],
    notes: "",
    userId: new ObjectId(),
    createdBy: new ObjectId(),
    createdAt: at,
    contacts: [],
    consents: [],
    profile: record(input()).profile,
    ...over,
  };
}

describe("existing patients", () => {
  it("changes only the sections switched on and updates tracked intake", () => {
    const c = existingClient({ intake: record(input()).intake });
    const set = existingPatientUpdate(
      c,
      input({
        mode: "existing",
        sections: {
          emergency: { name: "Lee Example", relationship: "Son", phone: "0400 333 444" },
        },
      }),
      "Reception",
      at,
    );
    expect(Object.keys(set).sort()).toEqual(["contacts", "emergencyContact", "intake"]);
    expect(set.intake?.sections.emergency?.state).toBe("complete");
    expect(set.intake?.state).toBe("pending");
  });

  it("leaves intake untracked for records that never had it", () => {
    const set = existingPatientUpdate(
      existingClient(),
      input({ mode: "existing", sections: { funding: emptySection("funding") } }),
      "Reception",
      at,
    );
    expect(set.intake).toBeUndefined();
    expect(set.funding).toBe("NDIS");
  });

  it("counts what the record holds, letting tracked intake win", () => {
    const c = existingClient({
      emergencyContact: { name: "Lee", relationship: "Son", phone: "0400 333 444" },
    });
    expect(onRecordOf(c)).toEqual(["funding", "emergency"]);
    // Funding is held on every record, but a quick booking left it pending, so it still counts as missing.
    const tracked = existingClient({ intake: record(input()).intake });
    expect(onRecordOf(tracked)).toEqual(["representative", "referral"]);
  });

  it("checks the patient as recorded, so a missing date of birth doesn't block", () => {
    const d = draftForExisting(input({ mode: "existing" }), existingClient());
    expect(d.core.dateOfBirth).toBe("");
    expect(intakeRules(d, defaultIntakeSettings, TODAY).blockers).toEqual([]);
    expect(intakeRules(d, defaultIntakeSettings, TODAY).items.dateOfBirth.state).toBe("pending");
  });
});

describe("forbiddenSections", () => {
  it("keeps clinical details to intake staff", () => {
    const i = input({ sections: { clinical: emptySection("clinical") } });
    expect(forbiddenSections(i, false)).toEqual(["clinical"]);
    expect(forbiddenSections(i, true)).toEqual([]);
  });
});

describe("region from the address", () => {
  it("uses the postcode's region over the therapist's", () => {
    const c = record(
      input({
        core: { ...input().core, setting: "home" },
        sections: {
          address: {
            ...emptySection("address"),
            street: "3 Test St",
            suburb: "Sunnybank",
            postcode: "4109",
          },
        },
      }),
    );
    expect(c.region).toBe("Brisbane South");
  });

  it("falls back to the therapist's region when the postcode is outside both", () => {
    const c = record(
      input({
        sections: {
          address: { ...emptySection("address"), street: "4 Test St", postcode: "4870" },
        },
      }),
    );
    expect(c.region).toBe("Brisbane North");
  });
});

describe("referralFromBooking", () => {
  const ctx = {
    referralId: new ObjectId(),
    clientId: new ObjectId(),
    mrn: "MRN-05122026-0001",
    reference: "MSR-TEST-0001",
    trackingHash: "hash",
    apt: "APT-1000001",
    admin: { _id: new ObjectId(), name: "Reception" },
    at,
    region: "Brisbane North" as const,
  };
  const withReferral = (over: Partial<AddPatientInput["sections"]> = {}) =>
    input({
      sections: {
        referral: {
          ...emptySection("referral"),
          role: "Support coordinator",
          name: "Alex Example",
          organisation: "Example Coordination",
        },
        ...over,
      },
    });

  it("opens the referral in admin review, named to the patient but not yet linked", () => {
    const r = referralFromBooking(withReferral(), ctx);
    expect(r.status).toBe("Under Admin Review");
    expect(r.clientId).toBeNull();
    expect(r.duplicateDecision?.clientId).toEqual(ctx.clientId);
    expect(r.data.submitter.name).toBe("Alex Example");
    expect(r.data.participant.firstName).toBe("Sam");
    expect(r.data.supports[0]?.details).toBe("Getting dressed has become hard");
    expect(r.data.comments).toContain("APT-1000001");
  });

  it("carries privacy consent only when it was given at booking", () => {
    expect(referralFromBooking(withReferral(), ctx).data.consent.privacy).toBe(false);
    const given = referralFromBooking(
      withReferral({
        consents: { generalCare: "Given", privacyNotice: "Given", respondent: "Sam Example" },
      }),
      ctx,
    );
    expect(given.data.consent.privacy).toBe(true);
  });

  it("lists what's still missing as gaps", () => {
    const r = referralFromBooking(
      withReferral({
        referral: {
          ...emptySection("referral"),
          role: "Support coordinator",
          name: "Alex Example",
          outstanding: "Referral letter to follow",
        },
      }),
      ctx,
    );
    expect(r.gaps.map((g) => g.label)).toContain("Referral letter to follow");
  });

  it("refuses without a referral section", () => {
    expect(() => referralFromBooking(input(), ctx)).toThrow();
  });
});

describe("holdsForReferral", () => {
  const visit = () =>
    visitRecord(input(), {
      appointmentId: new ObjectId(),
      clientId: new ObjectId(),
      therapistId: therapist._id,
      needId: "need1",
      ref: "APT-1000001",
      at,
    });

  it("holds the slot as tentative while the referral is missing something", () => {
    const v = visit();
    expect(holdsForReferral(v, { gaps: [{ field: "letter", label: "Referral letter" }] })).toBe(
      true,
    );
    expect(v.status).toBe("tentative");
    expect(v.holdsSlot).toBe(true);
  });

  it("books straight away when the referral is complete or there is none", () => {
    const a = visit();
    expect(holdsForReferral(a, { gaps: [] })).toBe(false);
    expect(a.status).toBe("booked");
    const b = visit();
    expect(holdsForReferral(b, null)).toBe(false);
    expect(b.status).toBe("booked");
  });
});

describe("services, contacts, goals and notes added with a patient", () => {
  const speech = {
    support: "Speech Therapy" as const,
    frequency: "Weekly" as const,
    frequencyOther: "",
    nursingType: "" as const,
    details: "",
  };

  it("adds one waiting service request for each support, skipping the one the visit covers", () => {
    const list = [{ ...speech }, { ...speech, support: "Occupational Therapy" as const }];
    const needs = extraNeeds(list, at, "Occupational Therapy");
    expect(needs).toHaveLength(1);
    expect(needs[0]).toMatchObject({
      support: "Speech Therapy",
      discipline: "Speech Pathology",
      status: "needs-therapist",
      therapistId: null,
    });
    expect(extraNeeds(list, at)).toHaveLength(2);
  });

  it("puts a service request and the notes on the new patient record", () => {
    const withExtras = input({
      services: [speech],
      goals: "Walk to the shops",
      comments: "Dog at home",
    });
    const c = newPatientRecord(withExtras, {
      clientId: new ObjectId(),
      userId: new ObjectId(),
      createdBy: new ObjectId(),
      mrn: "MSR-000001",
      byName: "Admin",
      at,
      therapist,
      needId: "need-1",
      outcome: intakeRules(withExtras, defaultIntakeSettings, TODAY),
    });
    expect(c.needs.map((n) => n.support)).toEqual(["Occupational Therapy", "Speech Therapy"]);
    expect(c.notes).toContain("Goals: Walk to the shops");
    expect(c.notes).toContain("Comments: Dog at home");
  });

  it("lists contacts as unverified with their duties, and ignores empty rows", () => {
    const list = extraContactsFrom(
      [
        {
          kind: "Booking contact",
          role: "Parent or guardian",
          name: "Pat Example",
          email: "Pat@Example.Test",
          phone: "",
        },
        { kind: "Signatory", role: "Other", name: " ", email: "", phone: "" },
      ],
      "Admin",
      at,
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      role: "Parent",
      email: "pat@example.test",
      state: "Unverified",
      responsibilities: ["Booking", "General Communication"],
    });
  });

  it("refuses a support with no set therapy type and a contact with no way to reach them", () => {
    const other = { ...speech, support: "Other" as const, details: "Something" };
    expect(extrasIssues({ services: [other] }).join(" ")).toMatch(/set therapy type/);
    expect(
      extrasIssues({
        contacts: [{ kind: "Signatory", role: "Other", name: "Pat", email: "", phone: "" }],
      }),
    ).toEqual(["Give a phone number or an email"]);
  });

  it("keeps the reason first in the notes", () => {
    expect(notesFrom("Hard to dress", { goals: " Dress alone " })).toBe(
      "Hard to dress\nGoals: Dress alone",
    );
  });
});

describe("clinical review of a risk reported on a direct add", () => {
  const status = { state: "complete" as const, sections: {}, source: "direct" as const };
  const risky = { ...emptySection("clinical"), knownRisk: "Yes" as const, riskDetails: "Dog" };

  it("opens a pending review when a risk is reported, and blocks until it is done", () => {
    const s = withClinicalReview(status, { clinical: risky }, at);
    expect(s.clinicalReview).toMatchObject({ state: "pending" });
    expect(clinicalReviewOpen({ intake: s })).toBe(true);
    expect(
      clinicalReviewOpen({
        intake: { clinicalReview: { state: "complete", requestedAt: at } },
      }),
    ).toBe(false);
  });

  it("opens nothing when no risk is reported or the clinical section is off", () => {
    expect(withClinicalReview(status, { clinical: emptySection("clinical") }, at)).toBe(status);
    expect(withClinicalReview(status, {}, at)).toBe(status);
    expect(clinicalReviewOpen(undefined)).toBe(false);
  });
});
