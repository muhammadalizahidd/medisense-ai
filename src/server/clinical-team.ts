import "server-only";
import type { ClinicalTeamDto, TeamVisit } from "@/lib/live/clinical-list";
import { collections } from "./db";
import { UserFacingError } from "./http";
import type { UserDoc } from "./models";

const DAY = 86_400_000;
const GONE = ["cancelled", "late-cancelled", "rescheduled", "tentative", "no-show"] as const;

/**
 * Other therapists' visits with this therapist's patients, so the Clinical page can show the
 * team's work beside their own. It carries who, what and when only: never note text, results or
 * finance details, and the page offers no action on it beyond opening the patient.
 */
export async function clinicalTeam(user: UserDoc): Promise<ClinicalTeamDto> {
  const db = await collections();
  const me = user.therapistId;
  if (!me) throw new UserFacingError("No therapist profile is linked to this account.", 404);
  const now = Date.now();
  const clients = await db.clients
    .find(
      { needs: { $elemMatch: { therapistId: me, status: "assigned" } }, discharged: null },
      { projection: { name: 1, mrn: 1, suburb: 1, funding: 1, dateOfBirth: 1 } },
    )
    .toArray();
  if (!clients.length) return { rows: [] };
  const [visits, therapists] = await Promise.all([
    db.appointments
      .find({
        clientId: { $in: clients.map((c) => c._id) },
        therapistId: { $ne: me },
        status: { $nin: [...GONE] },
        start: { $gte: new Date(now - 14 * DAY), $lte: new Date(now + 14 * DAY) },
      })
      .project({
        clientId: 1,
        therapistId: 1,
        discipline: 1,
        start: 1,
        status: 1,
        purpose: 1,
        modality: 1,
        site: 1,
        "note.status": 1,
      })
      .sort({ start: 1 })
      .limit(300)
      .toArray(),
    db.therapists.find({}, { projection: { name: 1 } }).toArray(),
  ]);
  const byClient = new Map(clients.map((c) => [c._id.toHexString(), c]));
  const names = new Map(therapists.map((t) => [t._id.toHexString(), t.name]));
  const rows: TeamVisit[] = [];
  for (const v of visits) {
    const c = byClient.get(v.clientId.toHexString());
    if (!c) continue;
    const signed = v.note?.status === "Final" || v.note?.status === "Amended";
    const done = v.status === "completed" || v.status === "aborted";
    rows.push({
      id: v._id.toHexString(),
      clientId: c._id.toHexString(),
      participant: c.name,
      mrn: c.mrn ?? "",
      suburb: c.suburb ?? "",
      funding: c.funding ?? "",
      dateOfBirth: c.dateOfBirth ? String(c.dateOfBirth).slice(0, 10) : null,
      therapist: names.get(v.therapistId.toHexString()) ?? "Team",
      discipline: v.discipline,
      purpose: v.purpose ?? "Treatment",
      mode: v.modality === "Telehealth" ? "Telehealth" : (v.site?.location ?? "Home"),
      start: v.start.toISOString(),
      stage: signed ? "signed" : done ? "note" : "booked",
    });
  }
  return { rows };
}
