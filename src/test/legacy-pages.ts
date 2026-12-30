/**
 * The menu as it was before pages followed permissions: which admin responsibilities opened each
 * staff page. Frozen here as the oracle the permission-based page map is tested against.
 */

const INTAKE = "Intake Officer";
const SCHED = "Scheduler";
const FIN = "Finance";
const FINM = "Finance Manager";
const OPS = "Operations Manager";
const LEAD = "Clinical Lead";
const TCO = "Therapist Coordinator";
const MSG = "Messaging";
const RVW = "Reports Viewer";
const PCO = "Patient Coordinator";
// Since 30 Nov 2026 the Scheduler holds scheduling only; the narrow roles took the rest.
const CARE = [INTAKE, LEAD, OPS];

export const legacyPageAccess: Record<string, string[]> = {
  "/care/intake": [INTAKE, LEAD],
  "/care/referrals": [INTAKE, LEAD],
  "/care": [INTAKE, LEAD, PCO],
  "/care/patient-requests": [INTAKE, LEAD, PCO],
  "/care/records": CARE,
  "/care/assessments": CARE,
  "/care/plans": CARE,
  "/care/progress": CARE,
  "/care/therapists": [LEAD, OPS, TCO],
  // Added with the admin workflow (Dec 2026): same people as the pages they sit beside.
  // The Scheduler too (Dec 2026 fixes): approving leave moves visits, which is scheduling work.
  "/care/therapists/leave": [LEAD, OPS, TCO, SCHED],
  "/care/oversight": CARE,
  "/care/sessions": CARE,
  "/care/documentation": CARE,
  "/care/coordination": [INTAKE, LEAD, OPS],
  // The old menu showed this to two roles the server then refused.
  "/telehealth/recordings": [LEAD],
  "/care/schedule": [SCHED, OPS],
  "/care/schedule/resources": [SCHED, OPS],
  "/care/schedule/reminders": [SCHED, OPS],
  "/care/schedule/exceptions": [SCHED, OPS],
  "/care/funding": [INTAKE, FIN, FINM],
  "/care/billing": [FIN, FINM],
  "/care/operations": [INTAKE, SCHED, FINM, LEAD, OPS],
  "/care/reports": [INTAKE, FINM, LEAD, OPS, RVW],
  "/care/reports/sample": [INTAKE, FINM, LEAD, OPS, RVW],
  // System report pages follow the row-level detail their reports need.
  "/care/reports/system/types": [LEAD, OPS, RVW],
  "/care/reports/system/therapy": [LEAD, OPS, RVW],
  "/care/reports/system/patients": [INTAKE, LEAD, OPS, RVW],
  "/care/reports/system/therapists": [LEAD, OPS, RVW],
  "/care/reports/system/visits": [LEAD, OPS, RVW],
  "/care/ai-agent": [INTAKE, SCHED, OPS],
  "/care/ai-oversight": CARE,
  "/care/policies": CARE,
  "/care/audits": [OPS],
  "/care/system-stats": [OPS],
  "/care/system-audit": [OPS],
  "/care/daily-audit": [OPS],
  "/care/daily-audit/areas": [OPS],
  "/care/daily-audit/actions": [OPS],
  "/care/daily-audit/history": [OPS],
  "/care/daily-audit/settings": [OPS],
  "/care/referrals/automation": [SCHED, OPS],
  // Since 22 Dec 2026 leave is worked in People and HR, by the people who worked Leave requests, and
  // Finance opens Pay rates as a page of its own.
  "/care/hr": [LEAD, OPS, TCO, SCHED],
  "/care/hr/leave": [LEAD, OPS, TCO, SCHED],
  "/care/hr/timesheets": [LEAD, OPS],
  "/care/hr/pay": [LEAD, OPS, FIN, FINM],
  "/care/messages": [INTAKE, FIN, FINM, OPS, LEAD, MSG],
  "/care/users": [],
};

/** Whether someone with these responsibilities opened the page in the old menu. */
export function legacyCanOpen(href: string, staffRoles: readonly string[] | null | undefined) {
  if (!staffRoles?.length || staffRoles.includes("Super Admin")) return true;
  const need = legacyPageAccess[href];
  return !need || need.some((r) => staffRoles.includes(r));
}
