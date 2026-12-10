import { describe, expect, it } from "vitest";
import {
  addPatientOnlySchema,
  addPatientSchema,
  defaultIntakeSettings,
  intakeRules,
  type BookingClinicianDto,
} from "./intake";
import {
  blankIntakeForm,
  intakeFormErrors,
  isMobile,
  purposeFor,
  rankClinicians,
  regionForPostcode,
  toAddRequest,
  toBookRequest,
  visitLate,
  type FormContext,
  type IntakeForm,
} from "./intake-form";

const now = new Date("2026-12-10T00:00:00Z");
const ctx = (over: Partial<FormContext> = {}): FormContext => ({
  intent: "patient",
  mode: "new",
  book: false,
  today: "2026-12-10",
  now,
  onRecord: [],
  clinicSite: false,
  ...over,
});

const filled = (over: Partial<IntakeForm> = {}): IntakeForm => ({
  ...blankIntakeForm(),
  firstName: "Leah",
  lastName: "Park",
  dateOfBirth: "1958-03-14",
  mobile: "0412 345 678",
  funding: "Aged Care",
  discipline: "Occupational Therapy",
  setting: "telehealth",
  urgency: "routine",
  reasonCode: "initial-assessment",
  consentCare: true,
  consentShare: true,
  ...over,
});

const extra = {
  idempotencyKey: "6f1c2a8e-4b7d-4c1a-9e2f-3a5b7c9d1e2f",
  duplicateNote: "",
  minutes: 60,
};
const booked = { therapistId: "a".repeat(24), start: "2026-12-11T00:30:00.000Z" };

describe("intake form rules", () => {
  it("a filled new patient with no visit has nothing to fix", () => {
    expect(intakeFormErrors(filled(), ctx())).toEqual({});
  });

  it("asks for every required answer on a blank form", () => {
    const e = intakeFormErrors(blankIntakeForm(), ctx({ book: true }));
    expect(Object.keys(e).sort()).toEqual(
      [
        "consentCare",
        "consentShare",
        "dateOfBirth",
        "discipline",
        "firstName",
        "funding",
        "lastName",
        "mobile",
        "reasonCode",
        "setting",
        "therapistId",
        "urgency",
      ].sort(),
    );
  });

  it("checks Australian mobiles", () => {
    expect(isMobile("0412 345 678")).toBe(true);
    expect(isMobile("+61 412 345 678")).toBe(true);
    expect(isMobile("07 3123 4567")).toBe(false);
    expect(intakeFormErrors(filled({ mobile: "3123 4567" }), ctx()).mobile).toBeDefined();
  });

  it("needs a referrer only when adding a referral", () => {
    expect(intakeFormErrors(filled(), ctx({ intent: "referral" })).referrerName).toBeDefined();
    expect(intakeFormErrors(filled(), ctx()).referrerName).toBeUndefined();
  });

  it("needs the emergency contact as a pair", () => {
    expect(intakeFormErrors(filled({ emergencyName: "Mia" }), ctx()).emergencyMobile).toBeDefined();
    expect(
      intakeFormErrors(filled({ emergencyMobile: "0400 111 222" }), ctx()).emergencyName,
    ).toBeDefined();
  });

  it("needs an address for a home visit, and a complete one if any is given", () => {
    expect(intakeFormErrors(filled({ setting: "home" }), ctx()).street).toBeDefined();
    expect(intakeFormErrors(filled({ suburb: "Toowong" }), ctx()).postcode).toBeDefined();
    const home = filled({ setting: "home", street: "12 Example St", suburb: "Toowong" });
    expect(intakeFormErrors({ ...home, postcode: "4066" }, ctx())).toEqual({});
  });

  it("doesn't ask an existing patient for an address or consent already on record", () => {
    const e = intakeFormErrors(
      { ...blankIntakeForm(), ...filled({ setting: "home", consentCare: false }) },
      ctx({ mode: "existing", onRecord: ["address", "consents"] }),
    );
    expect(e).toEqual({});
  });

  it("refuses clinic visits until a clinic site is set", () => {
    expect(intakeFormErrors(filled({ setting: "clinic" }), ctx()).setting).toBeDefined();
    expect(
      intakeFormErrors(filled({ setting: "clinic" }), ctx({ clinicSite: true })).setting,
    ).toBeUndefined();
  });

  it("asks what the allergy is", () => {
    expect(intakeFormErrors(filled({ alerts: ["allergies"] }), ctx()).allergyNote).toBeDefined();
  });

  it("asks why an urgent visit is later than two days", () => {
    const late = filled({
      urgency: "urgent",
      therapistId: booked.therapistId,
      start: "2026-12-20T00:00:00Z",
    });
    expect(visitLate(late.start, "urgent", now)).toBe(true);
    expect(intakeFormErrors(late, ctx({ book: true })).urgencyNote).toBeDefined();
    expect(
      intakeFormErrors(
        { ...late, urgencyNote: "Only time the family can do" },
        ctx({ book: true }),
      ),
    ).toEqual({});
    expect(visitLate(late.start, "routine", now)).toBe(false);
  });
});

describe("reason to visit purpose", () => {
  it("maps each reason", () => {
    expect(purposeFor("initial-assessment", "new")).toBe("assessment");
    expect(purposeFor("follow-up", "new")).toBe("follow-up");
    expect(purposeFor("home-modifications", "new")).toBe("assessment");
    expect(purposeFor("falls", "existing")).toBe("assessment");
    expect(purposeFor("equipment-review", "new")).toBe("assessment");
    expect(purposeFor("equipment-review", "existing")).toBe("follow-up");
  });
});

describe("requests the server accepts", () => {
  it("a booking for a new patient passes the booking schema and the intake rules", () => {
    const f = filled({
      ...booked,
      funding: "NDIS",
      referrerName: "Dr Ana Lee",
      referrerPractice: "Toowong GP",
      emergencyName: "Mia Park",
      emergencyMobile: "0400 111 222",
      alerts: ["falls-risk", "allergies"],
      allergyNote: "Penicillin",
    });
    const req = toBookRequest(f, ctx({ book: true }), extra);
    const parsed = addPatientSchema.safeParse(req);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.core.reason).toBe("Initial assessment");
    expect(parsed.data.sections.referral?.organisation).toBe("Toowong GP");
    const out = intakeRules(parsed.data, defaultIntakeSettings, "2026-12-10");
    expect(out.blockers).toEqual([]);
    // NDIS with only the stream known leaves the plan details pending.
    expect(out.items.funding).toEqual({ state: "pending", reason: "Plan details to confirm" });
    expect(out.items.emergency.state).toBe("complete");
    expect(out.items.address.state).toBe("pending");
  });

  it("an add with no visit passes its schema and carries the need", () => {
    const req = toAddRequest(filled({ urgency: "urgent", reasonCode: "falls" }), ctx(), "");
    const parsed = addPatientOnlySchema.safeParse(req);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.need).toMatchObject({ urgency: "urgent", reason: "Falls" });
  });

  it("a patient under 18 is added with the representative pending, not blocked", () => {
    const req = toAddRequest(filled({ dateOfBirth: "2015-05-01" }), ctx(), "");
    const parsed = addPatientOnlySchema.parse(req);
    const out = intakeRules(parsed, defaultIntakeSettings, "2026-12-10");
    expect(out.blockers).toEqual([]);
    expect(out.items.representative.state).toBe("pending");
  });

  it("an existing patient's booking sends no identity or funding", () => {
    const req = toBookRequest(filled(booked), ctx({ mode: "existing", book: true }), {
      ...extra,
      clientId: "b".repeat(24),
      patient: { firstName: "Leah", lastName: "Park" },
    });
    expect(req.core.phone).toBe("");
    expect(req.sections).not.toHaveProperty("funding");
    expect(addPatientSchema.safeParse(req).success).toBe(true);
  });
});

describe("Auto-match", () => {
  const c = (over: Partial<BookingClinicianDto>): BookingClinicianDto => ({
    id: "x",
    name: "X",
    discipline: "Occupational Therapy",
    region: "Brisbane North",
    sessionMinutes: 60,
    caseloadScore: 50,
    slots: ["2026-12-11T00:00:00Z"],
    ...over,
  });

  it("ranks continuity, region and room, and only lists the chosen therapy", () => {
    const list = [
      c({ id: "far", name: "Far", region: "Brisbane South" }),
      c({ id: "near", name: "Near" }),
      c({ id: "seen", name: "Seen", region: "Brisbane South" }),
      c({ id: "full", name: "Full", caseloadScore: 85 }),
      c({ id: "physio", name: "Physio", discipline: "Physiotherapy" }),
    ];
    const ranked = rankClinicians(list, {
      discipline: "Occupational Therapy",
      region: regionForPostcode("4066"),
      urgency: "urgent",
      now,
      seenBy: ["seen"],
    });
    expect(ranked.map((r) => r.clinician.id)).toEqual(["seen", "near", "far", "full"]);
    expect(ranked[0]?.reasons.map((r) => r.label)).toContain("Already sees them");
  });

  it("puts therapists with no free time last", () => {
    const ranked = rankClinicians([c({ id: "none", slots: [] }), c({ id: "ok" })], {
      discipline: "Occupational Therapy",
      region: null,
      urgency: "routine",
      now,
      seenBy: [],
    });
    expect(ranked.map((r) => r.clinician.id)).toEqual(["ok", "none"]);
  });
});
