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
  "referral.answer": "/care/referrals",
  "referral.decline": "/care/referrals",
  "referral.decide": "/care/referrals",
  "referral.add": "/care/referrals",
  "referral.admit": "/care/referrals",
  "referral.told": "/care/referrals",
  "referral.offer": "/care/referrals",
  "referral.merge": "/care/referrals",
  "referral.separate": "/care/referrals",
  "referral.notSame": "/care/referrals",
  "referral.clinicalCheck": "/care/referrals",
  "referral.phone": "/care/referrals",
  "referral.sendForm": "/care/referrals",
  "email.add": "/care/referrals",
  "email.save": "/care/referrals",
  "email.notReferral": "/care/referrals",
  "email.restore": "/care/referrals",
  "email.callTask": "/care/referrals",
  "message.edit": "/care/referrals",
  "message.approve": "/care/referrals",
  "message.stop": "/care/referrals",
  "visit.book": "/care/schedule",
  "visit.move": "/care/schedule",
  "visit.changeTherapist": "/care/schedule",
  "visit.cancel": "/care/schedule",
  "visit.resend": "/care/schedule",
  "visit.message": "/care/schedule",
  "visit.started": "/care/schedule",
  "visit.askStart": "/care/schedule",
  "change.offer": "/care/operations/changes",
  "change.book": "/care/operations/changes",
  "change.decline": "/care/operations/changes",
  "booking.decline": "/care/operations/changes",
  "missed.todo": "/care/operations/missed",
  "missed.outcome": "/care/operations/missed",
  "closeoff.remind": "/care/operations/close-off",
  "closeoff.catchup": "/care/operations/close-off",
  "text.fix": "/care/operations/failed-texts",
  "text.done": "/care/operations/failed-texts",
  "app.decide": "/care/patient-requests",
  "incident.escalate": "/care/oversight",
  "incident.remind": "/care/oversight",
  "incident.decide": "/care/oversight",
  "incident.notified": "/care/oversight",
  "clinical.remind": "/care/oversight",
  "clinical.escalate": "/care/oversight",
  "clinical.reassign": "/care/oversight",
  "record.action": "/care/records",
  "leave.create": "/care/hr",
  "leave.withdraw": "/care/hr",
  "leave.plan": "/care/hr",
  "leave.ask": "/care/hr",
  "leave.answer": "/care/hr",
  "leave.approve": "/care/hr",
  "leave.record": "/care/hr",
  "leave.decline": "/care/hr",
  "leave.certificate": "/care/hr",
  "hours.request": "/care/hr",
  "hours.withdraw": "/care/hr",
  "hours.approve": "/care/hr",
  "hours.decline": "/care/hr",
  "check.send": "/care/hr",
  "check.verify": "/care/hr",
  "check.reject": "/care/hr",
  "check.ask": "/care/hr",
  "check.toChanges": "/care/hr",
  "unwell.tell": "/care/hr",
  "therapist.leaving": "/care/therapists",
  "therapist.draft": "/care/therapists",
  "therapist.invite": "/care/therapists",
  "therapist.onboard": "/care/therapists",
  "therapist.status": "/care/therapists",
  "therapist.edit": "/care/therapists",
  "closure.save": "/care/schedule",
  "closure.remove": "/care/schedule",
  "openHours.save": "/care/schedule",
};

/** Actions with a permission of their own, on top of opening the page: these change who can sign in. */
const ACTION_PERMISSION: Record<string, string> = {
  "therapist.invite": "therapists.add",
  "therapist.status": "therapists.deactivate",
  "therapist.leaving": "therapists.deactivate",
};

/** The page whose permission an admin action needs, or null when any admin may run it. */
export const actionPage = (type: string) => ACTION_PAGE[type] ?? null;

/**
 * True for people who may read the private reasons behind leave, hours and leaving. Schedulers and
 * coordinators open People and HR to move visits, but those reasons stay with HR.
 */
export const readsHrReasons = (access: PageAccess) =>
  access.superAdmin || access.permissions.includes("hr.manage");

/** True when this admin may run the action. */
export function canAct(type: string, access: PageAccess | null | undefined) {
  const page = actionPage(type);
  const extra = ACTION_PERMISSION[type];
  if (extra && !access?.superAdmin && !access?.permissions.includes(extra)) return false;
  return page === null || canOpenPage(page, access);
}
