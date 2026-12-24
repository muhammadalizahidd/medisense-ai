import { describe, expect, it } from "vitest";
import {
  careRequestErrors,
  isOpenRequest,
  referralFromCareRequest,
  requestStatus,
  withAccount,
  type CareRequest,
} from "./care-request";
import { blankIntakeForm } from "./intake-form";
import { blankRegister, registerErrors } from "./register";
import { referralSchema } from "./referral";

const today = "2026-12-24";
const now = new Date("2026-12-24T00:00:00Z");
const account = { name: "Pat Sample", email: "pat@example.test", phone: "0412 345 678" };

const ask = (more: Partial<CareRequest> = {}, form = {}): CareRequest => ({
  for: "family",
  previousId: null,
  relationship: "Parent or guardian",
  risk: "",
  ...more,
  request: {
    referrer: { role: "Participant", name: "", phone: "", email: "", organisation: "" },
    ndis: { number: "", planType: "", planEndDate: "" },
    form: {
      ...blankIntakeForm(),
      firstName: "Tess",
      lastName: "Sample",
      dateOfBirth: "2018-03-02",
      mobile: "0412 345 678",
      funding: "Private",
      emergencyName: "Pat Sample",
      emergencyMobile: "0412 345 678",
      discipline: "Occupational Therapy",
      setting: "home",
      urgency: "routine",
      reasonCode: "initial-assessment",
      street: "1 Test Street",
      suburb: "Chermside",
      postcode: "4032",
      consentCare: true,
      consentShare: true,
      ...form,
    },
  },
});

describe("a request from an account", () => {
  it("is complete without an email for the family member", () => {
    expect(careRequestErrors(ask(), account, today, now)).toEqual({});
    const saved = referralSchema.parse(referralFromCareRequest(ask(), account, today));
    expect(saved.participant.email).toBe("");
    expect(saved.booking).toMatchObject({ name: "Pat Sample", email: "pat@example.test" });
  });

  it("drops the account's own email from the family member, in any letter case", () => {
    const shared = ask({}, { email: "PAT@example.test" });
    expect(withAccount(shared, account).form.email).toBe("");
  });

  it("uses the account's email for a person asking for themselves", () => {
    const self = ask({ for: "self" }, { email: "typed@example.test", dateOfBirth: "1980-01-01" });
    expect(withAccount(self, account)).toMatchObject({
      form: { email: "pat@example.test" },
      referrer: { role: "Participant", email: "pat@example.test" },
    });
  });

  it("files a typed risk as a known risk, so the clinical lead checks it", () => {
    const saved = referralFromCareRequest(ask({ risk: "Large dog" }), account, today);
    expect(saved.clinical).toMatchObject({ knownRisk: "Yes", riskDetails: "Large dog" });
  });

  it("says where it is in plain words", () => {
    expect(requestStatus("Under Admin Review", false)).toBe("Sent");
    expect(requestStatus("Under Admin Review", true)).toBe("Being reviewed");
    expect(requestStatus("Funding Review", false)).toBe("Being reviewed");
    expect(requestStatus("Closed", false)).toBe("Accepted");
    expect(isOpenRequest("Waitlisted")).toBe(true);
    expect(isOpenRequest("Declined")).toBe(false);
  });
});

describe("creating an account", () => {
  const person = {
    ...blankRegister(),
    firstName: "Sam",
    lastName: "Sample",
    email: "sam@example.test",
    mobile: "0412 345 678",
    dateOfBirth: "1990-05-04",
    password: "a long enough password",
    consent: true,
  };

  it("accepts a complete form and names every gap in an empty one", () => {
    expect(registerErrors(person, today)).toEqual({});
    expect(Object.keys(registerErrors(blankRegister(), today))).toHaveLength(7);
  });

  it("asks a parent to do it for anyone under 18, up to the birthday itself", () => {
    expect(registerErrors({ ...person, dateOfBirth: "2008-12-25" }, today).dateOfBirth).toMatch(
      /parent or guardian/,
    );
    expect(registerErrors({ ...person, dateOfBirth: "2008-12-24" }, today)).toEqual({});
    expect(registerErrors({ ...person, dateOfBirth: "2027-01-01" }, today).dateOfBirth).toBe(
      "Enter your date of birth",
    );
  });
});
