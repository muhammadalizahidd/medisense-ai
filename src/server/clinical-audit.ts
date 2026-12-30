import "server-only";
import { ObjectId } from "mongodb";
import { dayFromIso, flowDay, isoOfDay } from "@/lib/admin-flow/time";
import { auditKind, markUnusual, type AuditRow } from "@/lib/live/clinical-records";
import { loadFlow } from "./admin-flow";
import { collections } from "./db";

const MOST = 3000;

/** Everything done to a patient's record in the last days, from the live log and the workflow's. */
export async function clinicalAudit(days: number): Promise<AuditRow[]> {
  const { audit, clients, users } = await collections();
  const from = isoOfDay(dayFromIso(flowDay()) - days);
  const since = new Date(`${from}T00:00:00+10:00`);
  const [docs, flow] = await Promise.all([
    audit
      .find({ clientId: { $ne: null }, at: { $gte: since } })
      .sort({ at: -1 })
      .limit(MOST)
      .toArray(),
    loadFlow(),
  ]);
  const unique = (ids: (ObjectId | null)[]) =>
    [...new Set(ids.flatMap((x) => (x ? [x.toHexString()] : [])))].map((x) => new ObjectId(x));
  const [people, staff] = await Promise.all([
    clients
      .find({ _id: { $in: unique(docs.map((d) => d.clientId)) } }, { projection: { name: 1 } })
      .toArray(),
    users
      .find(
        { _id: { $in: unique(docs.map((d) => d.actorId)) } },
        { projection: { role: 1, staffRoles: 1 } },
      )
      .toArray(),
  ]);
  const names = new Map(people.map((c) => [c._id.toHexString(), c.name]));
  const roles = new Map(
    staff.map((u) => [
      u._id.toHexString(),
      u.role === "admin"
        ? (u.staffRoles?.[0] ?? "Admin")
        : u.role === "therapist"
          ? "Therapist"
          : "Patient or family",
    ]),
  );
  const live = docs.map((d): AuditRow => {
    const id = d.clientId?.toHexString() ?? "";
    return {
      id: d._id.toHexString(),
      at: d.at.toISOString(),
      who: d.actorName,
      role: roles.get(d.actorId.toHexString()) ?? "Automation",
      action: auditKind(d.action),
      what: d.action,
      patient: names.get(id) ?? "Patient no longer on record",
      patientHref: names.has(id) ? `/care/records/${id}` : null,
      unusual: null,
    };
  });
  const minutes = (min: number) =>
    `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const workflow = flow.audit
    .filter((e) => e.d >= -days)
    .map((e): AuditRow => {
      const to = flow.patients.find((p) => p.name === e.patient)?.liveClientId;
      return {
        id: e.id,
        at: new Date(`${isoOfDay(e.d)}T${minutes(e.min)}:00+10:00`).toISOString(),
        who: e.who || "Automation",
        role: e.role,
        action: auditKind(e.action),
        what: [e.action, e.record, e.details].filter((x) => x && x !== "—").join(" · "),
        patient: e.patient,
        patientHref: to ? `/care/records/${to}` : null,
        unusual: null,
      };
    });
  return markUnusual([...live, ...workflow].sort((a, b) => b.at.localeCompare(a.at)));
}
