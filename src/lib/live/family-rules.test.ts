import { describe, expect, it } from "vitest";
import { familyProblem, planLogin, planRequested, type EmailOwner } from "./family-rules";

const owner: EmailOwner = {
  id: "a",
  name: "Pat Parent",
  role: "client",
  isPatient: true,
  disabled: false,
};
const base = {
  email: "pat@example.test",
  owner: null as EmailOwner | null,
  choice: null as "family" | "connect" | null,
  chosenEmail: "",
  age: 9 as number | null,
  adultConsent: false,
};
const fine = {
  managerIsMember: false,
  personManagesFamily: false,
  personHasOtherManager: false,
  samePerson: false,
};

describe("family levels", () => {
  it("allows one level and no more", () => {
    expect(familyProblem(fine)).toBeNull();
    for (const key of Object.keys(fine))
      expect(familyProblem({ ...fine, [key]: true })).toBeTruthy();
  });
});

describe("the sign-in for a new patient", () => {
  it("needs a complete email", () => {
    expect(planLogin({ ...base, email: "" }).kind).toBe("stop");
    expect(planLogin({ ...base, email: "pat@" }).kind).toBe("stop");
    expect(planLogin(base)).toEqual({ kind: "own", email: "pat@example.test" });
  });

  it("asks when the email is already someone's, and never guesses", () => {
    expect(planLogin({ ...base, owner })).toMatchObject({
      kind: "ask",
      ask: { name: "Pat Parent", choices: ["family"], adult: false },
    });
    expect(planLogin({ ...base, owner: { ...owner, isPatient: false } })).toMatchObject({
      ask: { choices: ["connect", "family"] },
    });
  });

  it("asks again when the choice was about another email", () => {
    const x = { ...base, owner, choice: "family" as const, chosenEmail: "other@example.test" };
    expect(planLogin(x).kind).toBe("ask");
    expect(planLogin({ ...x, chosenEmail: base.email }).kind).toBe("family");
  });

  it("never connects a new person to an existing patient's own account", () => {
    const x = { ...base, owner, choice: "connect" as const, chosenEmail: base.email };
    expect(planLogin(x).kind).toBe("ask");
  });

  it("needs an adult's consent, and treats an unknown age as an adult", () => {
    const x = { ...base, owner, choice: "family" as const, chosenEmail: base.email };
    expect(planLogin({ ...x, age: 40 }).kind).toBe("stop");
    expect(planLogin({ ...x, age: null }).kind).toBe("stop");
    expect(planLogin({ ...x, age: 40, adultConsent: true }).kind).toBe("family");
  });

  it("never uses a staff or closed account", () => {
    expect(planLogin({ ...base, owner: { ...owner, role: "therapist" } }).kind).toBe("stop");
    expect(planLogin({ ...base, owner: { ...owner, disabled: true } }).kind).toBe("stop");
  });
});

describe("the sign-in for someone requested from an account", () => {
  const ask = {
    origin: "family" as "self" | "family",
    requester: { email: "pat@example.test", disabled: false, isMember: false },
    email: "",
    taken: false,
    age: 9 as number | null,
    adultConsent: false,
  };

  it("gives a person who asked for themselves the account they asked from", () => {
    expect(planRequested({ ...ask, origin: "self", age: 40 })).toEqual({ kind: "connect" });
  });

  it("needs no email for family, and never reuses the account's own", () => {
    expect(planRequested(ask)).toEqual({ kind: "member", email: "" });
    expect(planRequested({ ...ask, email: "pat@example.test", taken: true })).toEqual({
      kind: "member",
      email: "",
    });
    expect(planRequested({ ...ask, email: "kid@example.test" })).toMatchObject({
      email: "kid@example.test",
    });
  });

  it("stops for a taken email, a member's request, a closed account or no adult consent", () => {
    const stops = [
      { email: "x@example.test", taken: true },
      { email: "x@" },
      { requester: { ...ask.requester, isMember: true } },
      { requester: { ...ask.requester, disabled: true } },
      { age: 40 },
      { age: null },
    ];
    for (const more of stops) expect(planRequested({ ...ask, ...more }).kind).toBe("stop");
    expect(planRequested({ ...ask, age: 40, adultConsent: true }).kind).toBe("member");
  });
});
