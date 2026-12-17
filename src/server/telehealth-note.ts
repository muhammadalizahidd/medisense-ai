import "server-only";
import type { ObjectId } from "mongodb";
import { checkKeys } from "@/lib/live/telehealth-hub";
import { collections } from "./db";
import { UserFacingError } from "./http";
import type { UserDoc } from "./models";

/** The telehealth checks must be done before the visit's note is signed. */
export async function assertChecksDone(visitId: ObjectId) {
  const { telehealth } = await collections();
  const doc = await telehealth.findOne({ appointmentId: visitId });
  // Calls held before the checks existed have nothing to tick.
  if (!doc?.hub || doc.state !== "Ended") return;
  const left = checkKeys.filter((k) => !doc.hub?.checks[k]).length;
  if (left)
    throw new UserFacingError(
      `Finish the telehealth checks before signing: ${left} of ${checkKeys.length} still open.`,
      409,
    );
}

/**
 * A draft note from what was recorded in the call, so ending the visit opens it filled in. It is
 * copied by rule, not written by AI, and Assessment is left for the therapist.
 */
export async function draftNoteFromCall(user: UserDoc, visitId: ObjectId) {
  const { telehealth, appointments, plans } = await collections();
  const [doc, visit] = await Promise.all([
    telehealth.findOne({ appointmentId: visitId }),
    appointments.findOne({ _id: visitId }),
  ]);
  const hub = doc?.hub;
  if (!hub || !visit || visit.note) return;
  const plan = await plans.findOne(
    { clientId: visit.clientId, status: { $in: ["Active", "Under Review"] } },
    { sort: { createdAt: -1 } },
  );
  const results = hub.goals.map((g) => {
    const goal = plan?.goals.find((x) => x.id === g.id);
    return `${goal?.description ?? "Goal"}: ${g.value}${goal ? ` (target ${goal.target})` : ""}.`;
  });
  const objective = [
    ...results,
    hub.activities.length ? `Activities: ${hub.activities.join(", ")}.` : "",
    ...hub.clips.filter((c) => c.inNote && !c.deleted).map((c) => `Clip: ${c.title}.`),
  ]
    .filter(Boolean)
    .join(" ");
  const subjective = hub.quickNotes.map((n) => n.text).join(" ");
  const planText = hub.followUps.map((f) => f.title).join(". ");
  if (!objective && !subjective && !planText) return;
  const text = [
    subjective && `S: ${subjective}`,
    objective && `O: ${objective}`,
    planText && `P: ${planText}`,
  ]
    .filter(Boolean)
    .join("\n");
  await appointments.updateOne(
    { _id: visitId },
    {
      $set: {
        note: {
          subjective,
          objective,
          assessment: "",
          plan: planText,
          text,
          forPatient: "",
          status: "Draft",
          aiDrafted: false,
          signedAt: null,
          amendments: [],
          byName: user.name,
          at: new Date(),
        },
      },
    },
  );
}
