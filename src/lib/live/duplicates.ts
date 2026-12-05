/*
 * Possible-duplicate matching for patients, shared by referrals, the add-patient form and patient
 * search. It only suggests: a person always decides whether two records are the same patient.
 */

/** The identity details someone has typed in. */
export type IdentityProbe = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  email: string;
  phone: string;
};

/** A stored patient, as much of it as matching needs. */
export type IdentityCandidate = {
  name: string;
  email: string;
  phone: string | null;
  dateOfBirth: string | null;
};

const norm = (v: string) => v.trim().toLowerCase();
const digits = (v: string) => v.replace(/\D/g, "");

/** Why a stored patient might be the person typed in; empty when nothing matches. */
export function identityMatchReasons(probe: IdentityProbe, c: IdentityCandidate): string[] {
  const name = norm(`${probe.firstName} ${probe.lastName}`);
  const email = norm(probe.email);
  const phone = digits(probe.phone);
  const dob = probe.dateOfBirth;
  const why: string[] = [];
  if (email && norm(c.email) === email) why.push("same email");
  if (phone.length >= 8 && c.phone && digits(c.phone) === phone) why.push("same phone");
  // A missing date of birth on either side never counts as a match.
  if (dob && c.dateOfBirth === dob && norm(c.name) === name) {
    why.push("same name and date of birth");
  } else if (
    dob &&
    c.dateOfBirth === dob &&
    norm(c.name).split(" ").at(-1) === norm(probe.lastName)
  ) {
    why.push("same surname and date of birth");
  }
  return why;
}
