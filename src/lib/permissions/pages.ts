import { isSuperAdmin } from "./can";
import { appOpen, appsFor, type AppAccess } from "./apps";

/**
 * Which permissions open each staff page. Holding any one of them opens it; an empty list means
 * only the Super Admin; a page not listed here is open to every admin. A longer path inherits
 * from the closest page above it (/care/billing/123 follows /care/billing).
 *
 * The lists give each built-in role exactly the pages it has always had. This file has no UI
 * imports, so the menu, the pages and the screens can all read it.
 */

/**
 * The care office: everyone who works with patients day to day sees the clinical summaries. The
 * scheduling view of a record is for the scheduling board only, so it opens none of these pages.
 */
const CARE_OFFICE = ["records.view.clinical", "records.view.intake"];

export const pagePermissions: Record<string, readonly string[]> = {
  "/care/referrals": ["referrals.process", "referrals.triage"],
  "/care": ["patient-requests.process", "referrals.process", "referrals.triage"],
  "/care/patient-requests": ["patient-requests.process"],
  "/care/records": CARE_OFFICE,
  "/care/oversight": CARE_OFFICE,
  // Leave is decided by whoever moves the clashing visits (schedulers) as well as HR and coordinators.
  "/care/therapists/leave": ["therapists.view", "schedule.manage", "hr.manage"],
  "/care/operations/app-requests": ["patient-requests.process"],
  "/care/assessments": CARE_OFFICE,
  "/care/plans": CARE_OFFICE,
  "/care/progress": CARE_OFFICE,
  "/care/therapists": ["therapists.view"],
  "/care/sessions": CARE_OFFICE,
  "/care/documentation": CARE_OFFICE,
  "/care/coordination": CARE_OFFICE,
  "/telehealth/recordings": ["recordings.manage", "therapists.view"],
  "/care/schedule": ["schedule.manage"],
  "/care/funding": ["funding.edit", "funding.verify"],
  "/care/billing": ["finance.work"],
  "/care/operations": [
    "operations.retry-runs",
    "operations.manage",
    "operations.clinical",
    "operations.matching",
  ],
  "/care/reports/therapists": ["reports.therapist"],
  // Each group of system reports opens for the detail permission its reports need.
  "/care/reports/system/types": ["reports.detail.scheduling"],
  "/care/reports/system/therapy": ["reports.detail.scheduling"],
  "/care/reports/system/patients": ["reports.detail.participants"],
  "/care/reports/system/therapists": ["reports.detail.staff", "reports.detail.scheduling"],
  "/care/reports/system/visits": ["reports.detail.scheduling"],
  "/care/reports/results": ["reports.detail.scheduling"],
  // A blank template: open to anyone who can open the reports.
  "/care/reports/sample": [
    "reports.read.referrals",
    "reports.read.participants",
    "reports.read.staff",
    "reports.read.scheduling",
    "reports.read.clinical-operations",
    "reports.read.telehealth",
    "reports.read.automation",
    "reports.read.audit",
    "reports.schedule",
  ],
  "/care/reports": [
    "reports.read.referrals",
    "reports.read.participants",
    "reports.read.staff",
    "reports.read.scheduling",
    "reports.read.clinical-operations",
    "reports.read.telehealth",
    "reports.read.automation",
    "reports.read.audit",
    "reports.schedule",
  ],
  "/care/ai-agent": [
    "operations.team.intake",
    "operations.team.scheduling",
    "operations.team.operations",
  ],
  "/care/ai-oversight": CARE_OFFICE,
  "/care/policies": CARE_OFFICE,
  "/care/audits": ["operations.team.operations", "reports.read.audit"],
  "/care/system-stats": ["operations.team.operations", "reports.read.audit"],
  "/care/system-audit": ["operations.team.operations", "reports.read.audit"],
  "/care/daily-audit": ["operations.team.operations", "reports.read.audit"],
  "/care/referrals/automation": ["schedule.assign"],
  // No permission opens the dashboard: it belongs to the Super Admin. Role managers open User
  // control for the roles tab; the account actions there stay with the Super Admin.
  "/": [],
  "/admin/home": [],
  "/care/users": ["roles.manage"],
  // Leave and hours move visits, so scheduling works them too; private reasons are left out for
  // anyone without hr.manage. Pay rates and Timesheets are pages of their own.
  "/care/hr": ["hr.manage", "therapists.view", "schedule.manage"],
  "/care/hr/leave": ["hr.manage", "therapists.view", "schedule.manage"],
  "/care/hr/timesheets": ["hr.manage"],
  "/care/hr/pay": ["pay.view", "pay.manage"],
  "/care/messages": ["messages.use"],
};

/** What a signed-in admin brings to a page check. */
export type PageAccess = {
  permissions: readonly string[];
  superAdmin: boolean;
  /** The apps the person has. A page of an app that is off is closed, whatever its permissions. */
  apps: AppAccess;
};

export const pageAccessFor = (user: {
  permissions: readonly string[];
  staffRoles: readonly string[];
}): PageAccess => ({
  permissions: user.permissions,
  superAdmin: isSuperAdmin(user.staffRoles),
  apps: appsFor(user.permissions, user.staffRoles),
});

/** The permissions a page asks for, or undefined when any admin may open it. */
export function pageRequirement(path: string): readonly string[] | undefined {
  const clean = path.split("?")[0]!.split("#")[0]!;
  // The dashboard is exactly "/": every other path starts with it, so it must not match them.
  if (clean === "/") return pagePermissions["/"];
  let best: string | undefined;
  for (const key of Object.keys(pagePermissions)) {
    if (key === "/") continue;
    if ((clean === key || clean.startsWith(`${key}/`)) && (!best || key.length > best.length)) {
      best = key;
    }
  }
  return best ? pagePermissions[best] : undefined;
}

/**
 * Whether the person may open the page. Without access details (nobody signed in, or the details
 * are still loading) every page shows, as before.
 */
export function canOpenPage(path: string, access: PageAccess | null | undefined): boolean {
  if (!access) return true;
  if (!appOpen(path, access.apps)) return false;
  if (access.superAdmin) return true;
  const need = pageRequirement(path);
  if (!need) return true;
  return need.some((id) => access.permissions.includes(id));
}
