import { canOpenPage, type PageAccess } from "@/lib/permissions/pages";

/*
 * Who may run an admin workflow action: whoever may open the page its button is on. One map, read
 * by the server before it applies an action and by the screens before they show a queue, so a
 * hidden page can't be worked around through the API.
 */
const ACTION_PAGE: Record<string, string> = {
  "referral.assign": "/care/referrals",
  "referral.chase": "/care/referrals",
  "referral.duplicate": "/care/referrals",
  "referral.askInfo": "/care/referrals",
  "referral.decline": "/care/referrals",
  "referral.decide": "/care/referrals",
  "referral.add": "/care/referrals",
  "referral.offer": "/care/referrals",
  "visit.book": "/care/schedule",
  "visit.move": "/care/schedule",
  "visit.changeTherapist": "/care/schedule",
  "visit.cancel": "/care/schedule",
  "visit.resend": "/care/schedule",
  "visit.message": "/care/schedule",
  "change.offer": "/care/operations/changes",
  "change.book": "/care/operations/changes",
  "change.decline": "/care/operations/changes",
  "missed.todo": "/care/operations/missed",
  "missed.outcome": "/care/operations/missed",
  "closeoff.remind": "/care/operations/close-off",
  "closeoff.catchup": "/care/operations/close-off",
  "text.fix": "/care/operations/failed-texts",
  "text.done": "/care/operations/failed-texts",
  "app.decide": "/care/patient-requests",
  "incident.escalate": "/care/oversight",
  "incident.remind": "/care/oversight",
  "clinical.remind": "/care/oversight",
  "clinical.escalate": "/care/oversight",
  "clinical.reassign": "/care/oversight",
  "record.action": "/care/records",
  "leave.plan": "/care/therapists/leave",
  "leave.approve": "/care/therapists/leave",
  "leave.decline": "/care/therapists/leave",
};

/** The page whose permission an admin action needs, or null when any admin may run it. */
export const actionPage = (type: string) => ACTION_PAGE[type] ?? null;

/** True when this admin may run the action. */
export function canAct(type: string, access: PageAccess | null | undefined) {
  const page = actionPage(type);
  return page === null || canOpenPage(page, access);
}
