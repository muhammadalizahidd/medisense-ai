import { describe, expect, it } from "vitest";
import {
  addPatientSchema,
  ageOn,
  defaultIntakeSettings,
  documentationStateOf,
  emptySection,
  forcedSections,
  intakeRules,
  intakeStatusFrom,
  legacyVisitShape,
  pendingSummary,
  sectionSchemas,
  toggleSections,
  visitStateOf,
  type IntakeDraft,
  type IntakeSettings,
} from "./intake";

const TODAY = "2026-12-05";

/** A fictional adult booking a home OT visit for themselves, every optional section off. */
function draft(over: Partial<IntakeDraft["core"]> = {}): IntakeDraft {
  return {
    core: {
      dateOfBirth: "1980-03-14",
      dobSkipReason: "",
      phone: "0400 000 000",
      email: "sam@example.test",
      caller: "patient",
      discipline: "Occupational Therapy",
      setting: "telehealth",
      ...over,
    },
    sections: {},
    notApplicable: {},
  };
}

const paths = (issues: readonly { path: readonly PropertyKey[] }[]) =>
  issues.map((i) => i.path.map(String).join("."));

describe("ageOn", () => {
  it("counts whole years and waits for the birthday", () => {
    expect(ageOn("2008-12-05", TODAY)).toBe(18);
    expect(ageOn("2008-12-06", TODAY)).toBe(17);
    expect(ageOn("", TODAY)).toBeNull();
  });
});

describe("intakeRules: the quick path", () => {
  it("books with every section off and lists what intake still needs", () => {
    const out = intakeRules(draft(), defaultIntakeSettings, TODAY);
    expect(out.blockers).toEqual([]);
    expect(out.forced).toEqual([]);
    expect(out.pending).toEqual([
      "address",
      "funding",
      "clinical",
      "communication",
      "consents",
      "emergency",
    ]);
    expect(out.items.referral).toEqual({ state: "not-applicable", reason: "Direct booking" });
    expect(out.items.representative.state).toBe("not-applicable");
    expect(out.items.dateOfBirth.state).toBe("complete");
  });

  it("needs both a phone number and an email", () => {
    const noPhone = intakeRules(draft({ phone: " " }), defaultIntakeSettings, TODAY);
    expect(paths(noPhone.blockers)).toEqual(["core.phone"]);
    const noEmail = intakeRules(draft({ email: "" }), defaultIntakeSettings, TODAY);
    expect(paths(noEmail.blockers)).toEqual(["core.email"]);
    expect(
      paths(intakeRules(draft({ phone: "", email: "" }), defaultIntakeSettings, TODAY).blockers),
    ).toEqual(["core.phone", "core.email"]);
  });

  it("lets only the phone-booking shortcut skip the email", () => {
    const out = intakeRules(
      { ...draft({ email: "" }), emailOptional: true },
      defaultIntakeSettings,
      TODAY,
    );
    expect(out.blockers).toEqual([]);
  });

  it("books no visit when discipline and setting are left out", () => {
    const d = draft();
    const core = { ...d.core, discipline: undefined, setting: undefined };
    expect(intakeRules({ ...d, core }, defaultIntakeSettings, TODAY).blockers).toEqual([]);
  });
});

describe("intakeRules: date of birth", () => {
  it("can be skipped with a reason and is then pending", () => {
    const noReason = intakeRules(draft({ dateOfBirth: "" }), defaultIntakeSettings, TODAY);
    expect(paths(noReason.blockers)).toEqual(["core.dobSkipReason"]);
    const withReason = intakeRules(
      draft({ dateOfBirth: "", dobSkipReason: "Caller didn't know" }),
      defaultIntakeSettings,
      TODAY,
    );
    expect(withReason.blockers).toEqual([]);
    expect(withReason.items.dateOfBirth).toEqual({
      state: "pending",
      reason: "Caller didn't know",
    });
    expect(withReason.pending).toContain("dateOfBirth");
  });

  it("can't be skipped when the clinic doesn't allow it", () => {
    const strict: IntakeSettings = { ...defaultIntakeSettings, allowDobSkip: false };
    const out = intakeRules(draft({ dateOfBirth: "", dobSkipReason: "Unknown" }), strict, TODAY);
    expect(paths(out.blockers)).toEqual(["core.dateOfBirth"]);
  });

  it("refuses a future or implausible date", () => {
    expect(
      intakeRules(draft({ dateOfBirth: "2027-01-01" }), defaultIntakeSettings, TODAY).blockers[0]
        ?.message,
    ).toMatch(/future/);
    expect(
      intakeRules(draft({ dateOfBirth: "1890-01-01" }), defaultIntakeSettings, TODAY).blockers[0]
        ?.message,
    ).toMatch(/year/);
  });
});

describe("forced sections", () => {
  it("locks the address on for a home visit", () => {
    const d = draft({ setting: "home" });
    expect(forcedSections(d, defaultIntakeSettings, TODAY)).toEqual([
      { section: "address", reason: "Needed for a home visit" },
    ]);
    expect(paths(intakeRules(d, defaultIntakeSettings, TODAY).blockers)).toEqual([
      "sections.address",
    ]);
    d.sections.address = {
      ...emptySection("address"),
      street: "1 Test St",
      suburb: "Chermside",
      postcode: "4032",
    };
    const out = intakeRules(d, defaultIntakeSettings, TODAY);
    expect(out.blockers).toEqual([]);
    expect(out.items.address.state).toBe("complete");
  });

  it("locks the representative on for a child or for someone calling on their behalf", () => {
    expect(
      forcedSections(draft({ dateOfBirth: "2015-04-02" }), defaultIntakeSettings, TODAY),
    ).toEqual([{ section: "representative", reason: "Needed for a patient under 18" }]);
    expect(
      forcedSections(draft({ caller: "someone-else" }), defaultIntakeSettings, TODAY)[0]?.section,
    ).toBe("representative");
  });

  it("keeps only the first reason when two rules force the same section", () => {
    const forced = forcedSections(
      draft({ dateOfBirth: "2015-04-02", caller: "someone-else" }),
      defaultIntakeSettings,
      TODAY,
    );
    expect(forced).toHaveLength(1);
  });

  it("forces a referral for disciplines that can't be booked directly", () => {
    const settings: IntakeSettings = { ...defaultIntakeSettings, directVisits: ["Physiotherapy"] };
    expect(forcedSections(draft(), settings, TODAY)).toEqual([
      { section: "referral", reason: "Occupational Therapy visits need a referral" },
    ]);
  });

  it("asks for consent once NDIS funding is chosen", () => {
    const d = draft();
    d.sections.funding = {
      ...emptySection("funding"),
      ndisNumber: "430000000",
      planEndDate: "2027-06-30",
      planType: "Self-Managed",
    };
    const out = intakeRules(d, defaultIntakeSettings, TODAY);
    expect(out.forced).toEqual([
      { section: "consents", reason: "Your clinic needs this for NDIS patients" },
    ]);
    expect(paths(out.blockers)).toEqual(["sections.consents"]);
  });
});

describe("section rules", () => {
  it("checks funding and safety answers only while the section is on", () => {
    const d = draft();
    d.sections.funding = emptySection("funding");
    d.sections.clinical = { ...emptySection("clinical"), knownRisk: "Yes" };
    const out = intakeRules(d, defaultIntakeSettings, TODAY);
    expect(paths(out.blockers)).toEqual([
      "sections.consents",
      "sections.funding.ndisNumber",
      "sections.funding.planEndDate",
      "sections.funding.planType",
      "sections.clinical.riskDetails",
    ]);
  });

  it("needs a way to reach the representative", () => {
    const d = draft();
    d.sections.representative = {
      ...emptySection("representative"),
      name: "Pat",
      relationship: "Daughter",
    };
    expect(paths(intakeRules(d, defaultIntakeSettings, TODAY).blockers)).toEqual([
      "sections.representative.phone",
    ]);
  });
});

describe("not applicable", () => {
  it("records the reason instead of leaving the item pending", () => {
    const d = draft();
    d.notApplicable.emergency = "Declined to give one";
    const out = intakeRules(d, defaultIntakeSettings, TODAY);
    expect(out.items.emergency).toEqual({
      state: "not-applicable",
      reason: "Declined to give one",
    });
    expect(out.pending).not.toContain("emergency");
  });

  it("needs a reason, and can't be used on a section that is on or required", () => {
    const d = draft({ setting: "home" });
    d.notApplicable = { emergency: " ", address: "No fixed address" };
    d.sections.communication = emptySection("communication");
    d.notApplicable.communication = "n/a";
    const msgs = Object.fromEntries(
      intakeRules(d, defaultIntakeSettings, TODAY).blockers.map((b) => [
        b.path.join("."),
        b.message,
      ]),
    );
    expect(msgs["notApplicable.emergency"]).toMatch(/why/);
    expect(msgs["notApplicable.address"]).toMatch(/needed/);
    expect(msgs["notApplicable.communication"]).toMatch(/Switch the section off/);
  });
});

describe("intakeStatusFrom and pendingSummary", () => {
  it("stores every item with who and when, and is complete only when nothing is pending", () => {
    const at = new Date("2026-12-05T00:00:00Z");
    const pending = intakeRules(draft(), defaultIntakeSettings, TODAY);
    const status = intakeStatusFrom(pending, "direct", "Reception", at);
    expect(status.state).toBe("pending");
    expect(status.sections.funding).toEqual({
      state: "pending",
      reason: "",
      byName: "Reception",
      at,
    });

    const done = intakeStatusFrom({ items: pending.items, pending: [] }, "direct", "Reception", at);
    expect(done.state).toBe("complete");
  });

  it("reads naturally", () => {
    expect(pendingSummary([])).toBe("");
    expect(pendingSummary(["funding"])).toBe("Funding");
    expect(pendingSummary(["funding", "consents", "emergency"])).toBe(
      "Funding, consent and emergency contact",
    );
  });
});

describe("addPatientSchema", () => {
  const base = {
    mode: "new" as const,
    idempotencyKey: "6f1c2a8e-4b7d-4c1a-9e2f-3a5b7c9d1e2f",
    core: {
      firstName: "Sam",
      lastName: "Example",
      dateOfBirth: "1980-03-14",
      dobSkipReason: "",
      phone: "0400 000 000",
      email: "",
      contactMethod: "Phone" as const,
      caller: "patient" as const,
      discipline: "Occupational Therapy" as const,
      visitPurpose: "first-visit" as const,
      setting: "telehealth" as const,
      therapistId: "a".repeat(24),
      start: "2026-12-08T00:30:00.000Z",
      minutes: 60,
      reason: "Getting dressed has become hard",
    },
    sections: {},
  };

  it("accepts the quick path with no sections", () => {
    const r = addPatientSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data?.notApplicable).toEqual({});
  });

  it("needs a patient for an existing booking and the reason in the patient's words", () => {
    const r = addPatientSchema.safeParse({
      ...base,
      mode: "existing",
      core: { ...base.core, reason: " " },
    });
    expect(r.success).toBe(false);
    expect(paths(r.error?.issues ?? []).sort()).toEqual(["clientId", "core.reason"]);
  });

  it("checks a section's own fields once it is sent", () => {
    const r = addPatientSchema.safeParse({
      ...base,
      sections: { emergency: { name: "", relationship: "", phone: "" } },
    });
    expect(paths(r.error?.issues ?? [])).toEqual([
      "sections.emergency.name",
      "sections.emergency.relationship",
      "sections.emergency.phone",
    ]);
  });

  it("has a blank value for every section that its own schema can read", () => {
    // A blank section may miss required text, but never holds a wrong type or an unlisted choice.
    for (const s of toggleSections) {
      const issues = sectionSchemas[s].safeParse(emptySection(s)).error?.issues ?? [];
      expect(issues.filter((i) => i.code === "invalid_type" || i.code === "invalid_value")).toEqual(
        [],
      );
    }
  });
});

describe("visit and documentation states", () => {
  it("maps stored statuses to the workflow's names", () => {
    expect(visitStateOf({ status: "booked" })).toBe("Scheduled");
    expect(visitStateOf({ status: "tentative" })).toBe("Scheduled");
    expect(visitStateOf({ status: "booked", checkIn: {} })).toBe("In progress");
    expect(visitStateOf({ status: "late-cancelled" })).toBe("Cancelled");
    expect(visitStateOf({ status: "no-show" })).toBe("Did not attend");
    expect(visitStateOf({ status: "rescheduled" })).toBe("Rescheduled");
  });

  it("keeps the note's state apart from attendance", () => {
    expect(documentationStateOf({ status: "booked" })).toBeNull();
    expect(documentationStateOf({ status: "completed" })).toBe("Due");
    expect(
      documentationStateOf({ status: "completed", note: { status: "Pending Signature" } }),
    ).toBe("Draft");
    expect(documentationStateOf({ status: "completed", note: {} })).toBe("Signed");
    expect(documentationStateOf({ status: "completed", note: { status: "Amended" } })).toBe(
      "Amended",
    );
  });

  it("reads purpose and setting from older visits", () => {
    expect(
      legacyVisitShape({
        purpose: "Initial Assessment",
        modality: "In person",
        site: { location: "Home" },
      }),
    ).toEqual({
      visitPurpose: "first-visit",
      setting: "home",
    });
    expect(legacyVisitShape({ purpose: "Telehealth Consultation" })).toEqual({
      visitPurpose: "follow-up",
      setting: "telehealth",
    });
    expect(legacyVisitShape({ purpose: null, site: { location: "School" } })).toEqual({
      visitPurpose: null,
      setting: "community",
    });
  });
});
