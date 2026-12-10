import "server-only";
import { emptyClinical, emptyFunding } from "@/lib/live/form-schemas";
import {
  patientReferralRules,
  patientReferralSchema,
  type PatientReferralInput,
} from "@/lib/live/intake";
import type { ReferralInput } from "@/lib/live/referral";
import { brisbaneDay } from "@/lib/live/time";
import type { UserDoc } from "./models";
import { UserFacingError } from "./http";
import { supportForDiscipline } from "./intake";
import { submitReferral } from "./referrals";

/** The add-patient answers laid out as the referral record that admin review works from. */
export function referralInputFromPatient(d: PatientReferralInput): ReferralInput {
  const { core, sections, referrer } = d;
  const name = `${core.firstName} ${core.lastName}`.trim();
  const rep = sections.representative;
  const contact = rep
    ? {
        role: (/parent|mother|father|guardian|mum|dad/i.test(rep.relationship)
          ? "Parent or guardian"
          : "Other") as ReferralInput["signatory"]["role"],
        name: rep.name,
        email: rep.email,
        phone: rep.phone,
      }
    : { role: "Participant" as const, name, email: core.email, phone: core.phone };
  const address = sections.address ?? {
    street: "",
    suburb: "",
    state: "QLD" as const,
    postcode: "",
  };
  const privacy = sections.consents ? sections.consents.privacyNotice === "Given" : true;
  return {
    submitter: {
      role: referrer.role,
      name: referrer.name,
      organisation: referrer.organisation,
      email: referrer.email,
      phone: referrer.phone,
      authorityConfirmed: true,
    },
    participant: {
      firstName: core.firstName,
      lastName: core.lastName,
      dateOfBirth: core.dateOfBirth,
      email: core.email,
      phone: core.phone,
      address: {
        street: address.street,
        suburb: address.suburb,
        state: address.state,
        postcode: address.postcode,
      },
    },
    funding: sections.funding ?? { ...emptyFunding(), source: "Private" },
    supportCoordinator: { name: "", email: "", phone: "" },
    signatory: contact,
    booking: {
      ...contact,
      email: contact.email || core.email || referrer.email,
      method: core.contactMethod,
      preferredTime: sections.communication?.contactTime ?? "",
    },
    location: {
      type: "Home",
      sameAsHome: true,
      address: { street: "", suburb: "", state: "QLD", postcode: "" },
      contactName: "",
      contactEmail: "",
      contactPhone: "",
      contactNotes: "",
    },
    clinical: sections.clinical
      ? {
          diagnosis: sections.clinical.diagnosis,
          behaviours: sections.clinical.behaviours,
          behavioursDetails: sections.clinical.behavioursDetails,
          knownRisk: sections.clinical.knownRisk,
          riskDetails: sections.clinical.riskDetails,
          personPresent: sections.clinical.personPresent,
          personPresentDetails: sections.clinical.personPresentDetails,
        }
      : emptyClinical(),
    supports: [
      {
        support: supportForDiscipline(core.discipline),
        frequency: "Assessment",
        frequencyOther: "",
        nursingType: "",
        details: core.reason,
      },
    ],
    goals: "",
    comments: referrer.outstanding.trim() ? `Still to come: ${referrer.outstanding.trim()}` : "",
    consent: { privacy: privacy as true, shareWithClinicians: true },
  };
}

/** A referral from the patient app: linked to the person making it, then reviewed by admin. */
export async function submitPatientReferral(raw: unknown, referrer: UserDoc | null) {
  const input = patientReferralSchema.parse(raw);
  const issues = patientReferralRules(input, brisbaneDay(new Date()).toISOString().slice(0, 10));
  if (issues.length) throw new UserFacingError(issues[0]?.message ?? "Check the answers.");
  return submitReferral(referralInputFromPatient(input), [], null, null, referrer);
}
