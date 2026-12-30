import { describe, expect, it } from "vitest";
import {
  isOpenRequest,
  parseCareRequest,
  referralFromCareRequest,
  requestStatus,
  type CareRequest,
} from "./care-request";
import { blankRegister, registerErrors } from "./register";
import { complete } from "./referral-fixture";

const today = "2026-12-24";
const account = { name: "Pat Sample", email: "pat@example.test", phone: "0412 345 678" };

const ask = (more: Partial<CareRequest> = {}, email = ""): CareRequest => {
  const r = complete();
  return {
    for: "family",
    previousId: null,
    relationship: "Parent or guardian",
    referral: { ...r, participant: { ...r.participant, email } },
    ...more,
  };
};

describe("a request from an account", () => {
  it("is complete without an email for the family member", () => {
    const saved = parseCareRequest(ask(), account);
    expect(saved.success && saved.data).toMatchObject({
      participant: { email: "" },
      submitter: { role: "Parent or guardian", name: "Pat Sample", email: "pat@example.test" },
    });
  });

  it("needs every answer the referral form insists on", () => {
    const { referral } = ask();
    referral.participant.address.street = "";
    referral.funding.ndisNumber = "";
    const result = parseCareRequest(ask({ referral }), account);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(
      expect.arrayContaining(["participant.address.street", "funding.ndisNumber"]),
    );
  });

  it("drops the account email from the family member, in any letter case", () => {
    const shared = referralFromCareRequest(ask({}, "PAT@example.test"), account);
    expect(shared.participant.email).toBe("");
  });

  it("uses the account email for a person asking for themselves", () => {
    const self = referralFromCareRequest(ask({ for: "self" }, "typed@example.test"), account);
    expect(self).toMatchObject({
      participant: { email: "pat@example.test" },
      submitter: { role: "Participant", name: "Sam Example", email: "pat@example.test" },
    });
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
