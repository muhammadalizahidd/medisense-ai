/*
 * Who may manage whom, and which sign-in a new patient gets (docs/patient-access-plan.md, 3.3 to
 * 3.5). One level only: a main account manages its members, and a member manages nobody.
 */

export const familyRelationships = [
  "Parent or guardian",
  "Authorised representative",
  "Family member",
] as const;
export type FamilyRelationship = (typeof familyRelationships)[number];

export const isFamilyRelationship = (v: unknown): v is FamilyRelationship =>
  familyRelationships.some((x) => x === v);

/** Why this account can't manage this person, or null when it can. */
export function familyProblem(x: {
  /** The managing account's own record is itself somebody's family member. */
  managerIsMember: boolean;
  /** The person already manages family of their own. */
  personManagesFamily: boolean;
  /** The person already has a different main account. */
  personHasOtherManager: boolean;
  samePerson: boolean;
}) {
  if (x.samePerson) return "This is the account's own record.";
  if (x.managerIsMember)
    return "This account is a family member on someone else's account, so it can't add family.";
  if (x.personHasOtherManager) return "This person is already managed by another account.";
  if (x.personManagesFamily)
    return "This person manages family members of their own, so they can't become one.";
  return null;
}

/** An account that already uses the email typed for a new patient. */
export type EmailOwner = {
  id: string;
  name: string;
  role: "client" | "admin" | "therapist";
  /** False for someone who signed up and isn't a patient yet. */
  isPatient: boolean;
  disabled: boolean;
};

export type LoginChoice = "family" | "connect";
export type LoginAsk = { name: string; email: string; choices: LoginChoice[]; adult: boolean };

export type LoginPlan =
  | { kind: "own"; email: string }
  | { kind: "family"; ownerId: string }
  | { kind: "connect"; ownerId: string }
  | { kind: "ask"; ask: LoginAsk }
  | { kind: "stop"; why: string };

/** Which sign-in a newly accepted patient gets. An email already in use is a person's decision. */
export function planLogin(x: {
  email: string;
  owner: EmailOwner | null;
  choice: LoginChoice | null;
  /** The account the choice was made about, so a changed email is asked about again. */
  chosenEmail: string;
  /** Under 18 needs no consent of their own; an unknown age counts as an adult. */
  age: number | null;
  adultConsent: boolean;
}): LoginPlan {
  if (!x.email)
    return { kind: "stop", why: "Add an email for the patient portal before accepting." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email))
    return { kind: "stop", why: "Check the email for the patient portal: it isn't complete." };
  const { owner } = x;
  if (!owner) return { kind: "own", email: x.email };
  if (owner.role !== "client")
    return {
      kind: "stop",
      why: "That email belongs to a staff account. Use the family's own email.",
    };
  if (owner.disabled)
    return { kind: "stop", why: "That email belongs to a closed account. Use another email." };
  const adult = x.age === null || x.age >= 18;
  const choices: LoginChoice[] = owner.isPatient ? ["family"] : ["connect", "family"];
  if (!x.choice || !choices.includes(x.choice) || x.chosenEmail !== x.email)
    return { kind: "ask", ask: { name: owner.name, email: x.email, choices, adult } };
  if (x.choice === "connect") return { kind: "connect", ownerId: owner.id };
  if (adult && !x.adultConsent)
    return {
      kind: "stop",
      why: "This person is an adult. Record that they agree to this account managing their care.",
    };
  return { kind: "family", ownerId: owner.id };
}

/** What an account asked for: therapy for the person holding it, or care for a family member. */
export type RequestedPlan =
  { kind: "connect" } | { kind: "member"; email: string } | { kind: "stop"; why: string };

/**
 * The sign-in for someone requested from an account. Who they are to that account was said in the
 * request, so the admin isn't asked; an adult still has to agree to being managed.
 */
export function planRequested(x: {
  origin: "self" | "family";
  requester: { email: string; disabled: boolean; isMember: boolean };
  /** The family member's own email. Blank is fine: the account manages everything. */
  email: string;
  /** Somebody already uses that email. */
  taken: boolean;
  age: number | null;
  adultConsent: boolean;
}): RequestedPlan {
  if (x.requester.disabled)
    return { kind: "stop", why: "The account that sent this request is closed." };
  if (x.origin === "self") return { kind: "connect" };
  if (x.requester.isMember)
    return {
      kind: "stop",
      why: "This account is a family member on someone else's account, so it can't add family.",
    };
  const own = x.email === x.requester.email.toLowerCase() ? "" : x.email;
  if (own && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(own))
    return { kind: "stop", why: "Check the family member's email: it isn't complete." };
  if (own && x.taken)
    return {
      kind: "stop",
      why: "That email already has an account. Use another, or leave it blank.",
    };
  if ((x.age === null || x.age >= 18) && !x.adultConsent)
    return {
      kind: "stop",
      why: "This person is an adult. Record that they agree to this account managing their care.",
    };
  return { kind: "member", email: own };
}

/** The details the admin passes on. The password appears here once and is never stored or logged. */
export type AcceptedLogin =
  | { kind: "own"; name: string; email: string; temporaryPassword: string; by?: string }
  | { kind: "connected"; name: string; email: string }
  | { kind: "managed"; name: string; by: string }
  | { kind: "existing"; name: string };
export type LoginResult = AcceptedLogin & { clientId: string };
