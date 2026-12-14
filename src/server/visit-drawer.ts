import "server-only";
import { z } from "zod";
import type { ObjectId } from "mongodb";
import { programOf } from "@/lib/live/program";
import type { SiteInput } from "@/lib/live/scheduling";
import type { VisitDrawerDto } from "@/lib/live/visit-drawer";
import { collections } from "./db";
import { appointmentDto, nameMap, needOfVisit, seriesLookup } from "./dto";
import { UserFacingError } from "./http";
import { adminIds, audit, publish } from "./live";
import type { UserDoc } from "./models";
import { partiesOf, visitFor } from "./visits";

export async function visitDrawer(user: UserDoc, id: ObjectId): Promise<VisitDrawerDto> {
  const db = await collections();
  const { visit, actsFor } = await visitFor(user, id);
  if (actsFor === "client") throw new UserFacingError("Visit not found.", 404);
  const { client, therapist } = await partiesOf(visit);
  const need = needOfVisit(client, visit);
  const [series, tele, plan] = await Promise.all([
    visit.seriesId ? db.appointments.find({ seriesId: visit.seriesId }).toArray() : [],
    db.telehealth.findOne({ appointmentId: visit._id }),
    need
      ? db.plans.findOne(
          { clientId: client._id, needId: need.id, status: { $in: ["Active", "Under Review"] } },
          { sort: { createdAt: -1 } },
        )
      : null,
  ]);
  return {
    visit: appointmentDto(visit, nameMap([client]), nameMap([therapist]), seriesLookup(series)),
    purpose: visit.purpose ?? "Treatment Session",
    setting: visit.site?.location ?? need?.location ?? "Home",
    program: programOf(client.funding, client.dateOfBirth),
    series: seriesLookup(series).get(visit._id.toHexString()) ?? null,
    address: visit.site?.address || client.suburb,
    suburb: client.suburb,
    accessNotes: visit.site?.accessNotes ?? "",
    travelMinutes: visit.travelPlan?.bookedMinutes || null,
    onTheWayAt: visit.onTheWayAt?.toISOString() ?? null,
    changeRequest:
      (visit.changeRequests ?? []).find((c) => !c.resolved && !c.note.startsWith("Clinician:"))
        ?.note ?? null,
    recordingConsent: tele?.consents.recording?.given ?? null,
    aiNotesConsent: tele?.consents.transcription?.given ?? null,
    contact: client.emergencyContact ?? null,
    planRef: plan ? `v${plan.version}` : null,
  };
}

export const visitStateSchema = z.union([
  z.object({ onTheWay: z.literal(true) }),
  z.object({ accessNotes: z.string().trim().min(3).max(300) }),
]);

const blankSite = (location: SiteInput["location"]): SiteInput => ({
  location,
  locationChangeReason: "",
  address: "",
  accessNotes: "",
  parking: "",
  pets: "",
  supportPerson: "",
  siteName: "",
  siteContact: "",
  sitePhone: "",
  room: "",
  permission: false,
  deviceCheck: false,
  consentPlan: false,
  attendees: "",
});

/** The two things a therapist records from the drawer. Neither sends anything to the patient. */
export async function updateVisitState(
  user: UserDoc,
  id: ObjectId,
  input: z.infer<typeof visitStateSchema>,
) {
  const { appointments } = await collections();
  const { visit, actsFor } = await visitFor(user, id);
  if (actsFor === "client") throw new UserFacingError("Visit not found.", 404);
  if (visit.status !== "booked" && visit.status !== "tentative")
    throw new UserFacingError("Only an upcoming visit can be changed.", 409);
  const { client, therapist } = await partiesOf(visit);
  if ("onTheWay" in input) {
    if (actsFor !== "therapist")
      throw new UserFacingError("Only the therapist can say they are on the way.", 409);
    if (visit.checkIn) throw new UserFacingError("You've already checked in.", 409);
    await appointments.updateOne({ _id: id }, { $set: { onTheWayAt: new Date() } });
    await audit(user, "Set off for a visit", client._id);
  } else {
    const site = visit.site ?? blankSite(needOfVisit(client, visit)?.location ?? "Home");
    await appointments.updateOne(
      { _id: id },
      { $set: { site: { ...site, accessNotes: input.accessNotes } } },
    );
    await audit(user, "Added access notes to a visit", client._id);
  }
  await publish([...(await adminIds()), therapist.userId], "care", {
    clientId: client._id.toHexString(),
  });
}
