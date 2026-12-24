import "server-only";
import { buildChecks, disciplinesOf } from "@/lib/admin-flow/intake";
import { dayFromIso } from "@/lib/admin-flow/time";
import type { Channel, Program } from "@/lib/admin-flow/types";
import { ageOn } from "@/lib/live/intake";
import type { ReferralDoc } from "./models";

/*
 * A referral from the website form (or entered by staff through the older intake) turned into the
 * same record Add referral makes, with the same checks, so it lands in the Referrals inbox.
 */

const PROGRAM: Record<string, Program> = {
  NDIS: "NDIS",
  "Workers Compensation": "Workers Comp",
  "Aged Care": "Aged Care",
  Private: "Private",
  DVA: "DVA",
  Other: "Private",
};

// Medisense has no clinic: a clinic request is seen at home until the family says otherwise.
const PLACE: Record<string, string> = {
  Home: "Home",
  Clinic: "Home",
  School: "School",
  Telehealth: "Telehealth",
  Daycare: "Daycare",
  "Day Program": "Day program",
  "Other community location": "Other community place",
};

const BRISBANE = 10 * 3_600_000;
const isoDay = (at: Date) => new Date(at.getTime() + BRISBANE).toISOString().slice(0, 10);
const minuteOf = (at: Date) => {
  const local = new Date(at.getTime() + BRISBANE);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};

/** The `referral.add` action for a referral saved in the database. */
export function flowActionFor(doc: ReferralDoc) {
  const r = doc.data;
  const program = PROGRAM[r.funding.source] ?? "Private";
  const [y, m, d] = r.participant.dateOfBirth.split("-");
  const age = ageOn(r.participant.dateOfBirth, isoDay(new Date()));
  const services = r.supports.map((s) => s.support);
  const disciplines = disciplinesOf(services);
  const yes = (v: string) => v === "Yes";
  const ndis = program === "NDIS";
  const checks = buildChecks({
    program,
    participant:
      !!r.participant.firstName.trim() && !!r.participant.lastName.trim() && age !== null,
    address:
      !!r.participant.address.street.trim() &&
      !!r.participant.address.suburb.trim() &&
      /^4\d{3}$/.test(r.participant.address.postcode),
    duplicate: doc.duplicates.length > 0 && !doc.duplicateDecision,
    funding: ndis
      ? /^\d{9}$/.test(r.funding.ndisNumber.replace(/\s/g, "")) &&
        !!r.funding.planType &&
        (r.funding.planEndDate ?? "") >= isoDay(new Date())
      : !!r.funding.otherDetails.trim(),
    planManager:
      ndis && r.funding.planType === "Plan Managed"
        ? !!r.funding.planManagerCompany.trim() && /@/.test(r.funding.planManagerEmail)
        : null,
    contacts:
      !!r.signatory.name.trim() &&
      /@/.test(r.signatory.email) &&
      !!r.booking.name.trim() &&
      !!r.booking.phone.trim(),
    locationAndSafety:
      (!yes(r.clinical.behaviours) || !!r.clinical.behavioursDetails.trim()) &&
      (!yes(r.clinical.knownRisk) || !!r.clinical.riskDetails.trim()),
    supports: services.length > 0,
    // Someone signed in to their own account agreed there, so nobody needs to chase it.
    consentSigned: !!doc.requestedBy && r.consent.privacy && r.consent.shareWithClinicians,
    fundingConfirmed: false,
    disciplines,
  });
  const channel: Channel = doc.submittedBy === "public" ? "Website form" : "From our team";
  return {
    type: "referral.add",
    liveId: doc._id.toHexString(),
    liveClientId: doc.duplicateDecision?.clientId?.toHexString(),
    request: doc.origin &&
      doc.requestedBy && {
        origin: doc.origin,
        by: doc.requestedBy.name,
        email: doc.requestedBy.email,
        relationship: doc.relationship,
        previousLiveId: doc.previousId?.toHexString(),
      },
    receivedD: dayFromIso(isoDay(doc.createdAt)),
    receivedMin: minuteOf(doc.createdAt),
    form: {
      first: r.participant.firstName.trim(),
      last: r.participant.lastName.trim(),
      age: age ?? 0,
      dob: `${d}/${m}/${y}`,
      street: r.participant.address.street,
      suburb: r.participant.address.suburb,
      postcode: r.participant.address.postcode,
      program,
      channel,
      referrerType: r.submitter.role,
      referrerName: r.submitter.name,
      org: r.submitter.organisation,
      referrerEmail: r.submitter.email,
      referrerPhone: r.submitter.phone,
      owner: doc.owner?.name ?? null,
      checks: checks.map((c) => ({ label: c.label, ok: c.ok })),
      missing: checks.filter((c) => !c.ok).map((c) => c.label),
      diagnosis: r.clinical.diagnosis,
      services: disciplines.map((discipline) => ({
        discipline,
        freq:
          r.supports.find((s) => disciplinesOf([s.support])[0] === discipline)?.frequency ??
          "Fortnightly",
      })),
      places: PLACE[r.location.type] ?? "Home",
      urgency: "Routine",
      signName: r.signatory.name,
      signRole: r.signatory.role,
      bookName: r.booking.name,
      bookBy: r.booking.method,
      bookPhone: r.booking.phone,
      bookBest: r.booking.preferredTime,
      bookEmail: r.booking.email,
      email: r.participant.email,
      phone: r.participant.phone,
      signEmail: r.signatory.email,
      signPhone: r.signatory.phone,
      planNumber: r.funding.ndisNumber,
      planEnd: (r.funding.planEndDate ?? "").split("-").reverse().join("/"),
      planType: r.funding.planType.replace("Managed", "managed"),
      pmCompany: r.funding.planManagerCompany,
      pmEmail: r.funding.planManagerEmail,
      supports: JSON.stringify(Object.fromEntries(r.supports.map((s) => [s.support, s.frequency]))),
      behaviours: yes(r.clinical.behaviours) ? r.clinical.behavioursDetails : "",
      risk: yes(r.clinical.knownRisk) ? r.clinical.riskDetails : "",
      present: r.clinical.personPresent ? r.clinical.personPresentDetails || "Yes" : "",
      goals: r.goals,
      comments: r.comments,
    },
  };
}
