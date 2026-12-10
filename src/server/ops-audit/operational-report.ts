import "server-only";
import { ObjectId } from "mongodb";
import { PLACES, placeOf, type Place } from "@/lib/ops-audit/daily";
import {
  purposeLabel,
  rangeLabel,
  type OperationalReport,
  type OpsAttention,
  type OpsNewPatient,
  type OpsPlace,
  type OpsPurpose,
  type OpsQueryLeader,
  type OpsStaffChange,
  type OpsTherapist,
  type OpsTherapy,
  type OpsTotals,
  type OpsVisit,
  type OpsWaiting,
} from "@/lib/ops-audit/operational";
import { atBrisbane, brisbaneDay } from "@/lib/live/time";
import { canReadAudits } from "../ask/audit-job";
import { collections } from "../db";
import { systemModules } from "./system-modules";
import { UserFacingError } from "../http";
import type { AppointmentDoc, UserDoc } from "../models";

const DAY = 86_400_000;
const hex = (id: ObjectId) => id.toHexString();
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const dayKey = (iso: string) => new Date(`${iso}T00:00:00Z`);
const MAX_DAYS = 92;

type Visit = Pick<
  AppointmentDoc,
  | "_id"
  | "clientId"
  | "therapistId"
  | "discipline"
  | "start"
  | "status"
  | "modality"
  | "needId"
  | "site"
  | "ref"
  | "note"
  | "cancellation"
  | "noShow"
  | "checkIn"
  | "purpose"
>;

const statusOf = (s: string): OpsVisit["status"] =>
  s === "completed"
    ? "done"
    : s === "cancelled" || s === "late-cancelled"
      ? "cancelled"
      : s === "no-show"
        ? "did-not-attend"
        : "booked";

/** Checks the range: real dates, in order, and no longer than about three months. */
/** Checks one range: real dates, in order, never after today, and no longer than three months. */
function span(from: string, to: string, today: string) {
  const ok = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(dayKey(v).getTime());
  let f = ok(from) ? from : today;
  let t = ok(to) ? to : f;
  if (t < f) [f, t] = [t, f];
  // An audit looks back at what happened, so nothing after today can be chosen.
  if (t > today) t = today;
  if (f > today) f = today;
  const days = Math.round((dayKey(t).getTime() - dayKey(f).getTime()) / DAY) + 1;
  if (days > MAX_DAYS) throw new UserFacingError("Pick a period of three months or less.");
  return {
    f,
    t,
    days,
    start: atBrisbane(dayKey(f), 0),
    end: atBrisbane(new Date(dayKey(t).getTime() + DAY), 0),
  };
}

/**
 * The period to show and the period to compare it with. Without a chosen comparison it is the
 * same number of days just before.
 */
function window(from: string, to: string, cfrom: string, cto: string) {
  const today = isoDay(brisbaneDay(new Date()));
  const now = span(from, to, today);
  const custom = Boolean(cfrom);
  const then = custom
    ? span(cfrom, cto || cfrom, today)
    : span(
        isoDay(new Date(dayKey(now.f).getTime() - now.days * DAY)),
        isoDay(new Date(dayKey(now.f).getTime() - DAY)),
        today,
      );
  return {
    f: now.f,
    t: now.t,
    days: now.days,
    start: now.start,
    end: now.end,
    beforeStart: then.start,
    beforeEnd: then.end,
    bf: then.f,
    bt: then.t,
    beforeDays: then.days,
    custom,
    today,
  };
}

/**
 * The patient whose side (the patient or their family) sent the most messages in each period.
 * Only care conversations count; staff messages and admin chats are left out.
 */
async function queryLeaders(
  c: Awaited<ReturnType<typeof collections>>,
  w: { start: Date; end: Date; beforeStart: Date; beforeEnd: Date },
): Promise<{ now: OpsQueryLeader | null; then: OpsQueryLeader | null }> {
  const sent = await c.messages
    .find(
      {
        $or: [
          { createdAt: { $gte: w.start, $lt: w.end } },
          { createdAt: { $gte: w.beforeStart, $lt: w.beforeEnd } },
        ],
      },
      { projection: { conversationId: 1, senderId: 1, createdAt: 1 } },
    )
    .toArray();
  if (!sent.length) return { now: null, then: null };
  const [askers, threads] = await Promise.all([
    c.users
      .find(
        {
          _id: {
            $in: [...new Set(sent.map((m) => hex(m.senderId)))].map((id) => new ObjectId(id)),
          },
          clientId: { $ne: null },
        },
        { projection: { _id: 1 } },
      )
      .toArray(),
    c.conversations
      .find(
        {
          _id: {
            $in: [...new Set(sent.map((m) => hex(m.conversationId)))].map((id) => new ObjectId(id)),
          },
        },
        { projection: { clientId: 1 } },
      )
      .toArray(),
  ]);
  const asker = new Set(askers.map((u) => hex(u._id)));
  const patientOf = new Map(threads.map((t) => [hex(t._id), hex(t.clientId)]));
  const tally = (from: Date, to: Date) => {
    const count = new Map<string, number>();
    for (const m of sent) {
      const who = patientOf.get(hex(m.conversationId));
      if (!who || !asker.has(hex(m.senderId)) || m.createdAt < from || m.createdAt >= to) continue;
      count.set(who, (count.get(who) ?? 0) + 1);
    }
    return count;
  };
  const nowCount = tally(w.start, w.end);
  const thenCount = tally(w.beforeStart, w.beforeEnd);
  const ids = [...new Set([...nowCount.keys(), ...thenCount.keys()])];
  const names = new Map(
    (
      await c.clients
        .find({ _id: { $in: ids.map((id) => new ObjectId(id)) } }, { projection: { name: 1 } })
        .toArray()
    ).map((p) => [hex(p._id), p.name]),
  );
  const lead = (count: Map<string, number>): OpsQueryLeader | null => {
    const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) return null;
    let total = 0;
    for (const n of count.values()) total += n;
    return { id: top[0], name: names.get(top[0]) ?? "Patient", count: top[1], total };
  };
  return { now: lead(nowCount), then: lead(thenCount) };
}

/**
 * The operational report for a date range (Brisbane days, both ends included), compared with the
 * same number of days just before. Read only: it counts what is in the records.
 */
export async function operationalReport(
  u: UserDoc,
  from: string,
  to: string,
  cfrom = "",
  cto = "",
): Promise<OperationalReport> {
  if (!canReadAudits(u))
    throw new UserFacingError("You don't have access to the operational report.", 400);
  const w = window(from, to, cfrom, cto);
  const c = await collections();
  // Runs alongside the visit queries below.
  const queriesP = queryLeaders(c, w).catch(() => ({ now: null, then: null }));
  const projection = {
    clientId: 1,
    therapistId: 1,
    discipline: 1,
    start: 1,
    status: 1,
    modality: 1,
    needId: 1,
    site: 1,
    ref: 1,
    "note.signedAt": 1,
    "note.text": 1,
    cancellation: 1,
    noShow: 1,
    checkIn: 1,
    purpose: 1,
  };
  const now = new Date();
  const [visits, earlier, joined, joinedBefore, waitingPeople, upcoming] = await Promise.all([
    c.appointments
      .find(
        { start: { $gte: w.start, $lt: w.end }, status: { $ne: "rescheduled" } },
        { projection },
      )
      .sort({ start: 1 })
      .toArray() as Promise<Visit[]>,
    c.appointments
      .find(
        { start: { $gte: w.beforeStart, $lt: w.beforeEnd }, status: { $ne: "rescheduled" } },
        { projection },
      )
      .toArray() as Promise<Visit[]>,
    c.clients
      .find(
        { createdAt: { $gte: w.start, $lt: w.end } },
        { projection: { name: 1, createdAt: 1, needs: 1 } },
      )
      .sort({ createdAt: -1 })
      .toArray(),
    c.clients.countDocuments({ createdAt: { $gte: w.beforeStart, $lt: w.beforeEnd } }),
    c.clients
      .find(
        {
          "needs.status": { $in: ["needs-therapist", "waiting"] },
          discharged: { $in: [null] },
        } as never,
        { projection: { name: 1, createdAt: 1, needs: 1 } },
      )
      .toArray(),
    c.appointments
      .find(
        { start: { $gte: now }, status: { $in: ["booked", "tentative"] } },
        { projection: { clientId: 1 } },
      )
      .toArray(),
  ]);

  const people = [...new Set([...visits, ...earlier].map((v) => hex(v.clientId)))];
  const staffIds = [...new Set([...visits, ...earlier].map((v) => hex(v.therapistId)))];
  const [patients, staff] = await Promise.all([
    c.clients
      .find(
        { _id: { $in: people.map((id) => new ObjectId(id)) } },
        { projection: { name: 1, needs: 1, discharged: 1 } },
      )
      .toArray(),
    c.therapists
      .find(
        { _id: { $in: staffIds.map((id) => new ObjectId(id)) } },
        { projection: { name: 1, discipline: 1 } },
      )
      .toArray(),
  ]);
  const patientName = new Map(patients.map((p) => [hex(p._id), p.name]));
  const usual = new Map<string, string>();
  for (const p of [...patients, ...waitingPeople])
    for (const n of p.needs ?? []) if (n.location) usual.set(`${hex(p._id)}:${n.id}`, n.location);
  const where = (v: Visit): Place =>
    placeOf(
      v.modality,
      v.site?.location,
      v.needId ? usual.get(`${hex(v.clientId)}:${v.needId}`) : null,
    );

  const totals = (list: Visit[], newPatients: number): OpsTotals => {
    const places = list.map(where);
    const count = (s: OpsVisit["status"]) => list.filter((v) => statusOf(v.status) === s).length;
    return {
      visits: list.length,
      done: count("done"),
      cancelled: count("cancelled"),
      didNotAttend: count("did-not-attend"),
      booked: count("booked"),
      home: places.filter((p) => p === "Home").length,
      school: places.filter((p) => p === "School").length,
      telehealth: places.filter((p) => p === "Telehealth").length,
      otherPlaces: places.filter((p) => !["Home", "School", "Telehealth"].includes(p)).length,
      newPatients,
      patientsSeen: new Set(
        list.filter((v) => v.status === "completed").map((v) => hex(v.clientId)),
      ).size,
      therapistsWorking: new Set(list.map((v) => hex(v.therapistId))).size,
      notesSigned: list.filter((v) => v.note?.signedAt).length,
    };
  };

  // Where visits happened, with the therapies at each place.
  const placeMap = new Map<Place, OpsPlace>();
  const therapyMap = new Map<
    string,
    OpsTherapy & { patientSet: Set<string>; staffSet: Set<string> }
  >();
  const staffMap = new Map<string, OpsTherapist & { patientSet: Set<string> }>();
  const staffInfo = new Map(staff.map((t) => [hex(t._id), t]));
  for (const v of visits) {
    const place = where(v);
    const st = statusOf(v.status);
    const p = placeMap.get(place) ?? { place, visits: 0, done: 0, before: 0, therapies: [] };
    p.visits += 1;
    if (st === "done") p.done += 1;
    const pt = p.therapies.find((x) => x.therapy === v.discipline);
    if (pt) pt.count += 1;
    else p.therapies.push({ therapy: v.discipline, count: 1 });
    placeMap.set(place, p);

    const t = therapyMap.get(v.discipline) ?? {
      therapy: v.discipline,
      visits: 0,
      done: 0,
      cancelled: 0,
      didNotAttend: 0,
      patients: 0,
      therapists: 0,
      places: {},
      before: 0,
      patientSet: new Set<string>(),
      staffSet: new Set<string>(),
    };
    t.visits += 1;
    if (st === "done") t.done += 1;
    if (st === "cancelled") t.cancelled += 1;
    if (st === "did-not-attend") t.didNotAttend += 1;
    t.places[place] = (t.places[place] ?? 0) + 1;
    t.patientSet.add(hex(v.clientId));
    t.staffSet.add(hex(v.therapistId));
    therapyMap.set(v.discipline, t);

    const id = hex(v.therapistId);
    const info = staffInfo.get(id);
    const s = staffMap.get(id) ?? {
      id,
      name: info?.name ?? "Therapist",
      therapy: info?.discipline ?? v.discipline,
      visits: 0,
      done: 0,
      patients: 0,
      places: {},
      patientSet: new Set<string>(),
    };
    s.visits += 1;
    if (st === "done") s.done += 1;
    s.places[place] = (s.places[place] ?? 0) + 1;
    s.patientSet.add(hex(v.clientId));
    staffMap.set(id, s);
  }
  // What each visit was for, now and before.
  const purposeMap = new Map<string, OpsPurpose>();
  const purposeRow = (key: string) => {
    const row = purposeMap.get(key) ?? { purpose: key, visits: 0, done: 0, before: 0 };
    purposeMap.set(key, row);
    return row;
  };
  for (const v of visits) {
    const row = purposeRow(purposeLabel(v.purpose));
    row.visits += 1;
    if (v.status === "completed") row.done += 1;
  }
  for (const v of earlier) {
    const t = therapyMap.get(v.discipline);
    if (t) t.before += 1;
    purposeRow(purposeLabel(v.purpose)).before += 1;
    const place = where(v);
    const p = placeMap.get(place) ?? { place, visits: 0, done: 0, before: 0, therapies: [] };
    p.before += 1;
    placeMap.set(place, p);
  }

  // Each therapist's sessions in both periods, so the comparison can name who did the most and
  // whose work dropped the most, including someone who worked only in the earlier period.
  const shift = new Map<string, OpsStaffChange>();
  const shiftRow = (v: Visit) => {
    const id = hex(v.therapistId);
    const info = staffInfo.get(id);
    const row = shift.get(id) ?? {
      id,
      name: info?.name ?? "Therapist",
      therapy: info?.discipline ?? v.discipline,
      visits: 0,
      done: 0,
      beforeVisits: 0,
      beforeDone: 0,
    };
    shift.set(id, row);
    return row;
  };
  for (const v of visits) {
    const row = shiftRow(v);
    row.visits += 1;
    if (statusOf(v.status) === "done") row.done += 1;
  }
  for (const v of earlier) {
    const row = shiftRow(v);
    row.beforeVisits += 1;
    if (statusOf(v.status) === "done") row.beforeDone += 1;
  }

  const newPatients: OpsNewPatient[] = joined.map((p) => {
    const needs = p.needs ?? [];
    return {
      id: hex(p._id),
      name: p.name,
      joined: p.createdAt.toISOString(),
      therapies: [...new Set(needs.map((n) => n.discipline))],
      state: !needs.length
        ? "no-service"
        : needs.some((n) => n.status === "needs-therapist" || n.status === "waiting")
          ? "needs-therapist"
          : "has-therapist",
    };
  });

  const waiting: OpsWaiting[] = waitingPeople
    .flatMap((p) =>
      (p.needs ?? [])
        .filter((n) => n.status === "needs-therapist" || n.status === "waiting")
        .map((n) => ({
          id: hex(p._id),
          name: p.name,
          therapy: n.discipline,
          place: placeOf(n.location === "Telehealth" ? "Telehealth" : "In person", n.location),
          days: Math.max(0, Math.floor((now.getTime() - p.createdAt.getTime()) / DAY)),
        })),
    )
    .sort((a, b) => b.days - a.days)
    // Two requests for the same therapy are one wait for that patient.
    .filter((w, i, all) => all.findIndex((x) => x.id === w.id && x.therapy === w.therapy) === i);

  // Patients who need someone to look at them: missed or late-cancelled visits, a safety concern
  // at a visit, a cancelled visit not rebooked, or seen in the period with nothing booked next.
  const attention: OpsAttention[] = [];
  const booked = new Set(upcoming.map((v) => hex(v.clientId)));
  const seen = new Set<string>();
  for (const v of visits) {
    const id = hex(v.clientId);
    const name = patientName.get(id) ?? "Patient";
    if (v.status === "no-show")
      attention.push({
        id,
        name,
        kind: "did-not-attend",
        reason: `Did not attend ${v.discipline} visit`,
        at: v.start.toISOString(),
      });
    if (v.status === "late-cancelled")
      attention.push({
        id,
        name,
        kind: "late-cancel",
        reason: `Cancelled ${v.discipline} visit at late notice`,
        at: v.start.toISOString(),
      });
    if (v.status === "cancelled" && !booked.has(id))
      attention.push({
        id,
        name,
        kind: "cancelled-not-rebooked",
        reason: `${v.discipline} visit cancelled, nothing booked since`,
        at: v.start.toISOString(),
      });
    if (v.noShow?.concern || v.checkIn?.safe === false)
      attention.push({
        id,
        name,
        kind: "safety",
        reason: `Safety concern raised at a ${v.discipline} visit`,
        at: v.start.toISOString(),
      });
    if (v.status === "completed" && !booked.has(id) && !seen.has(id)) {
      const p = patients.find((x) => hex(x._id) === id);
      if (p && !p.discharged)
        attention.push({
          id,
          name,
          kind: "no-next-visit",
          reason: `Seen for ${v.discipline}, nothing booked next`,
          at: v.start.toISOString(),
        });
    }
    if (v.status === "completed") seen.add(id);
  }

  const visitRows: OpsVisit[] = visits.map((v) => ({
    id: hex(v._id),
    ref: v.ref ?? "",
    start: v.start.toISOString(),
    patient: patientName.get(hex(v.clientId)) ?? "Patient",
    patientId: hex(v.clientId),
    therapist: staffInfo.get(hex(v.therapistId))?.name ?? "Therapist",
    therapy: v.discipline,
    place: where(v),
    purpose: purposeLabel(v.purpose),
    status: statusOf(v.status),
    note:
      v.status !== "completed"
        ? null
        : v.note?.signedAt
          ? "signed"
          : v.note?.text
            ? "not-signed"
            : "none",
  }));

  const queries = await queriesP;
  const now_ = totals(visits, joined.length);
  const then_ = totals(earlier, joinedBefore);
  const system = await systemModules(
    {
      now: { start: w.start, end: w.end },
      then: { start: w.beforeStart, end: w.beforeEnd },
      from: w.f,
      to: w.t,
      bf: w.bf,
      bt: w.bt,
    },
    { now: now_, then: then_ },
  );

  return {
    from: w.f,
    to: w.t,
    days: w.days,
    label: rangeLabel(w.f, w.t),
    before: {
      from: w.bf,
      to: w.bt,
      label: rangeLabel(w.bf, w.bt),
      days: w.beforeDays,
      custom: w.custom,
    },
    today: w.today,
    now: now_,
    then: then_,
    places: [...placeMap.values()]
      .map((p) => ({ ...p, therapies: p.therapies.sort((a, b) => b.count - a.count) }))
      .sort((a, b) => b.visits - a.visits || PLACES.indexOf(a.place) - PLACES.indexOf(b.place)),
    purposes: [...purposeMap.values()].sort(
      (a, b) =>
        Number(a.purpose === "Not given") - Number(b.purpose === "Not given") ||
        b.visits - a.visits ||
        b.before - a.before,
    ),
    therapies: [...therapyMap.values()]
      .map(({ patientSet, staffSet, ...t }) => ({
        ...t,
        patients: patientSet.size,
        therapists: staffSet.size,
      }))
      .sort((a, b) => b.visits - a.visits),
    therapists: [...staffMap.values()]
      .map(({ patientSet, ...t }) => ({ ...t, patients: patientSet.size }))
      .sort((a, b) => b.done - a.done || b.visits - a.visits),
    queries,
    staffChange: [...shift.values()].sort((a, b) => b.done - a.done || b.visits - a.visits),
    newPatients,
    waiting,
    attention,
    visits: visitRows,
    system,
    generatedAt: new Date().toISOString(),
  };
}
