import { emptyReferral, type ReferralInput } from "./referral";

/** A complete, fictional NDIS referral for one occupational therapy service. */
export function complete(): ReferralInput {
  const r = emptyReferral();
  return {
    ...r,
    submitter: { ...r.submitter, name: "Pat Example", authorityConfirmed: true },
    participant: {
      firstName: "Sam",
      lastName: "Example",
      dateOfBirth: "2015-04-02",
      email: "sam.example@example.test",
      phone: "",
      address: { street: "1 Test Street", suburb: "Carindale", state: "QLD", postcode: "4152" },
    },
    funding: {
      ...r.funding,
      ndisNumber: "430000000",
      planEndDate: "2027-06-30",
      planType: "Self-Managed",
      fundingPeriods: "No",
    },
    signatory: {
      role: "Parent or guardian",
      name: "Pat Example",
      email: "",
      phone: "0400 000 000",
    },
    booking: {
      role: "Parent or guardian",
      name: "Pat Example",
      email: "",
      phone: "0400 000 000",
      method: "Phone",
      preferredTime: "",
    },
    clinical: {
      ...r.clinical,
      diagnosis: "Developmental delay",
      behaviours: "No",
      knownRisk: "No",
    },
    supports: [
      {
        support: "Occupational Therapy",
        frequency: "Weekly",
        frequencyOther: "",
        nursingType: "",
        details: "",
      },
    ],
    goals: "Dress independently",
    consent: { privacy: true, shareWithClinicians: true },
  };
}
