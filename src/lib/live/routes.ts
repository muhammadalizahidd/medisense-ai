import type { Role } from "./types";

/**
 * Where each kind of account lands after signing in. A Super Admin starts on the organisation
 * dashboard; other admins start on their patients.
 */
export function homeFor(role: Role, staffRoles?: readonly string[] | null) {
  if (role === "admin") return staffRoles?.includes("Super Admin") ? "/admin/home" : "/care";
  if (role === "therapist") return "/therapist/home";
  // Patients on the website get their web portal; the phone app stays at /mobile/patient.
  return "/patient/home";
}

/** Only same-site paths are accepted as a place to return to after signing in. */
export function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : null;
}
