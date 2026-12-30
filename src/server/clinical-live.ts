import "server-only";
import { ObjectId } from "mongodb";
import { dayFromIso, dayShort } from "@/lib/admin-flow/time";
import { closeOffRows } from "@/lib/admin-flow/derive";
import { loadScore, withPeople, type LivePerson } from "@/lib/admin-flow/caseloads";
import type { ClinicalLoad, FlowState, Incident } from "@/lib/admin-flow/types";
import { finalReport } from "@/lib/live/clinical-records";
import { programOf } from "@/lib/live/program";
import { assessQueue } from "./assess";
import { taskAction, taskCol } from "./coord";
import { collections } from "./db";
import { serverLog } from "./log";
import type { ClientDoc, TherapistDoc, UserDoc } from "./models";
import { loadPermissions, staffWithPermission } from "./permissions";
import { reportList } from "./progress";
import { sessionExts } from "./sessions";
import { planList } from "./tplan";
import { UserFacingError } from "./http";

/*
 * Clinical oversight reads the real assessments, plans, reports, tasks and incidents. They change
 * outside the admin workflow, so they are read here and laid over its state each time it loads.
 */

type Item = ClinicalLoad["items"][number];
type LiveIncident = Omit<Incident, "discipline">;
type Live = { loads: ClinicalLoad[]; incidents: LiveIncident[]; people: LivePerson[] };
type Kept = { at: number; value: Live | null; busy: Promise<void> | null };
const memory = globalThis as typeof globalThis & { __medisenseClinical?: Kept };

const FRESH_FOR = 60_000;
/** How far ahead a plan review counts as due. */
const REVIEW_DAYS = 14;
const INCIDENT_DAYS = 90;
const CLOSED_TASK = ["Completed", "Cancelled"];

const dayKey = (at: Date | string) =>
  new Date(new Date(at).getTime() + 10 * 3_600_000).toISOString().slice(0, 10);
const flowDayOf = (at: Date | string) => dayFromIso(dayKey(at));
const ago = (d: number) => (d < 0 ? `${-d} day${d === -1 ? "" : "s"} late` : `Due ${dayShort(d)}`);

/** Someone who may read clinical work: the lists below decide what a person sees by their role. */
async function reader() {
  const { users } = await collections();
  const [lead] = await staffWithPermission("plans.oversight");
  const user = lead ? await users.findOne({ _id: lead }) : null;
  return user ? loadPermissions(user) : null;
}

async function readLoads(as: UserDoc): Promise<ClinicalLoad[]> {
  const { therapists, clients } = await collections();
  const [staff, assessments, plans, reports, tasks] = await Promise.all([
    therapists.find({}, { projection: { slug: 1, name: 1, userId: 1 } }).toArray(),
    assessQueue(as),
    planList(as),
    reportList(as),
    (await taskCol())
      .find(
        { status: { $nin: CLOSED_TASK as never[] }, dueAt: { $lt: new Date() } },
        { projection: { title: 1, dueAt: 1, assigneeId: 1, clientId: 1 } },
      )
      .toArray(),
  ]);
  const people = new Map(
    (
      await clients
        .find(
          { _id: { $in: tasks.flatMap((t) => (t.clientId ? [t.clientId] : [])) } },
          { projection: { name: 1 } },
        )
        .toArray()
    ).map((c) => [c._id.toHexString(), c.name]),
  );
  const items = new Map<string, Item[]>();
  const add = (slug: string | undefined, item: Item) => {
    if (slug) items.set(slug, [...(items.get(slug) ?? []), item]);
  };
  const slugOf = (name: string) => staff.find((t) => t.name === name)?.slug;
  for (const a of assessments) {
    if (["Finalised", "Amended", "Cancelled"].includes(a.status)) continue;
    const late = a.due ? flowDayOf(a.due) : 0;
    if (late >= 0 && a.status !== "Pending Signature") continue;
    add(slugOf(a.clinician), {
      kind: "report",
      title: `Assessment · ${a.participant}`,
      sub: `${a.ref} · ${a.status.toLowerCase()}`,
      tag: late < 0 ? ago(late) : "To sign",
    });
  }
  for (const r of reports) {
    if (!r.overdue || finalReport(r.status)) continue;
    add(slugOf(r.author), {
      kind: "report",
      title: `${r.type} · ${r.participant}`,
      sub: `${r.ref} · ${r.status.toLowerCase()}`,
      tag: ago(flowDayOf(r.dueAt)),
    });
  }
  for (const p of plans) {
    if (!p.reviewDate || !["Active", "Under Review"].includes(p.state)) continue;
    const d = dayFromIso(p.reviewDate.slice(0, 10));
    if (d > REVIEW_DAYS) continue;
    add(slugOf(p.clinician), {
      kind: "plan",
      title: `Plan review · ${p.participant}`,
      sub: `${p.ref} · version ${p.version}`,
      tag: ago(d),
    });
  }
  for (const t of tasks) {
    const who = staff.find((s) => s.userId?.equals(t.assigneeId))?.slug;
    add(who, {
      kind: "task",
      title: t.title,
      sub: (t.clientId && people.get(t.clientId.toHexString())) || "No patient",
      tag: t.dueAt ? ago(flowDayOf(t.dueAt)) : "Overdue",
    });
  }
  return [...items].map(([therapistId, list]) => ({
    therapistId,
    reports: list.filter((x) => x.kind === "report").length,
    plans: list.filter((x) => x.kind === "plan").length,
    tasks: list.filter((x) => x.kind === "task").length,
    items: list,
  }));
}

/** Incidents a therapist recorded during a visit. */
async function readIncidents(): Promise<LiveIncident[]> {
  const { appointments, clients, therapists } = await collections();
  const since = new Date(Date.now() - INCIDENT_DAYS * 86_400_000);
  const [safety, noted] = await Promise.all([
    (await sessionExts())
      .find(
        { "incident.at": { $gte: since }, seeded: { $ne: true } },
        { projection: { incident: 1 } },
      )
      .toArray(),
    appointments
      .find(
        { "session.incidents": { $type: "string", $ne: "" }, start: { $gte: since } },
        { projection: { _id: 1 } },
      )
      .toArray(),
  ]);
  const found = new Map(safety.map((x) => [x._id.toHexString(), x.incident]));
  for (const x of noted) if (!found.has(x._id.toHexString())) found.set(x._id.toHexString(), null);
  if (!found.size) return [];
  const visits = await appointments
    .find({ _id: { $in: [...found.keys()].map((id) => new ObjectId(id)) } })
    .toArray();
  const [people, staff] = await Promise.all([
    clients
      .find(
        { _id: { $in: visits.map((v) => v.clientId) } },
        { projection: { name: 1, funding: 1, dateOfBirth: 1 } },
      )
      .toArray(),
    therapists.find({}, { projection: { slug: 1 } }).toArray(),
  ]);
  return visits.flatMap((v) => {
    const c = people.find((x) => x._id.equals(v.clientId));
    const slug = staff.find((t) => t._id.equals(v.therapistId))?.slug;
    if (!c || !slug) return [];
    const i = found.get(v._id.toHexString());
    const at = i?.at ?? v.start;
    const text = i?.detail || v.session?.incidents || "Recorded during a visit";
    const known = programOf(c.funding, c.dateOfBirth);
    const program = known === "Other" ? "Private" : known;
    const ndis = program === "NDIS" || program === "Early Childhood";
    return [
      {
        id: i?.ref ?? `INC-${v._id.toHexString().slice(-6).toUpperCase()}`,
        patient: c.name,
        program,
        therapistId: slug,
        title: text.length > 90 ? `${text.slice(0, 87).trimEnd()}…` : text,
        sub: `Visit on ${dayShort(flowDayOf(v.start))}`,
        reportable: ndis ? ("unsure" as const) : ("no" as const),
        reportableNote: ndis ? "Needs a decision" : "Not an NDIS patient",
        holder: "Clinical lead to review",
        openDays: Math.max(0, -flowDayOf(at)),
        status: "open" as const,
      },
    ];
  });
}

/** Open patients and who sees them. Assigned services only, as on the therapists' own pages. */
type Load = Pick<TherapistDoc, "_id" | "capacity" | "activeClients" | "caseloadScore">;

/**
 * The number of patients and the load score saved on each therapist, which matching and the staff
 * pages read. The score is how full their list is: 60 (Watch) at three quarters, 80 (At Risk) when
 * every place is taken.
 */
async function keepCaseloads(open: Pick<ClientDoc, "needs">[], staff: Load[]) {
  const { therapists } = await collections();
  const changes = staff.flatMap((t) => {
    const n = open.filter((c) =>
      c.needs.some((need) => need.status === "assigned" && need.therapistId?.equals(t._id)),
    ).length;
    const score = loadScore(n, t.capacity);
    return n === t.activeClients && score === t.caseloadScore
      ? []
      : [
          {
            updateOne: {
              filter: { _id: t._id },
              update: { $set: { activeClients: n, caseloadScore: score } },
            },
          },
        ];
  });
  if (changes.length) await therapists.bulkWrite(changes);
}

async function readPeople(): Promise<LivePerson[]> {
  const { clients, therapists } = await collections();
  const [open, staff] = await Promise.all([
    clients
      .find(
        { discharged: null, "needs.therapistId": { $ne: null } },
        { projection: { needs: 1, funding: 1, dateOfBirth: 1 } },
      )
      .toArray(),
    therapists
      .find({}, { projection: { slug: 1, capacity: 1, activeClients: 1, caseloadScore: 1 } })
      .toArray(),
  ]);
  await keepCaseloads(open, staff);
  const slugs = new Map(staff.map((t) => [t._id.toHexString(), t.slug]));
  return open.flatMap((c) => {
    const therapistIds = [
      ...new Set(
        c.needs
          .filter((n) => n.status === "assigned")
          .flatMap((n) => slugs.get(n.therapistId?.toHexString() ?? "") ?? []),
      ),
    ];
    const known = programOf(c.funding, c.dateOfBirth);
    return therapistIds.length
      ? [
          {
            program: known === "Other" ? ("Private" as const) : known,
            therapistIds,
          },
        ]
      : [];
  });
}

async function read(): Promise<Live | null> {
  const as = await reader();
  if (!as) return null;
  const [loads, incidents, people] = await Promise.all([
    readLoads(as),
    readIncidents(),
    readPeople(),
  ]);
  return { loads, incidents, people };
}

/** The latest reading. An older one is used while a new one is fetched, so no screen waits. */
export async function clinicalLive(): Promise<Live | null> {
  const kept = (memory.__medisenseClinical ??= { at: 0, value: null, busy: null });
  if (Date.now() - kept.at > FRESH_FOR && !kept.busy) {
    kept.busy = read()
      .then((value) => {
        kept.value = value ?? kept.value;
        kept.at = Date.now();
      })
      .catch((error: unknown) => {
        // Tried again after the same pause, not on every request.
        kept.at = Date.now();
        serverLog(`[clinical-live] could not read clinical work: ${String(error)}`);
      })
      .finally(() => {
        kept.busy = null;
      });
  }
  if (!kept.value) await kept.busy;
  return kept.value;
}

/** After an admin moves clinical work, the next load reads it again. */
export function clinicalChanged() {
  if (memory.__medisenseClinical) memory.__medisenseClinical.at = 0;
}

/** Lays the real clinical work over the workflow, keeping what admin and the lead decided. */
export function withClinical(state: FlowState, live: Live | null): FlowState {
  if (!live) return state;
  const reminded = new Map(state.clinical.map((l) => [l.therapistId, l.reminded]));
  const known = new Set(state.incidents.map((i) => i.id));
  // Late close-offs are counted here too, so a therapist with nothing else overdue still has a row.
  const others = closeOffRows(state)
    .filter((r) => r.late > 0 && !live.loads.some((l) => l.therapistId === r.therapist.id))
    .map((r) => ({ therapistId: r.therapist.id, reports: 0, plans: 0, tasks: 0, items: [] }));
  return {
    ...withPeople(state, live.people),
    clinical: [...live.loads, ...others]
      .filter((l) => state.therapists.some((t) => t.id === l.therapistId))
      .map((l) => ({ ...l, reminded: reminded.get(l.therapistId) })),
    incidents: [
      ...live.incidents.flatMap((i) => {
        const t = state.therapists.find((x) => x.id === i.therapistId);
        return t && !known.has(i.id) ? [{ ...i, discipline: t.discipline }] : [];
      }),
      ...state.incidents,
    ],
  };
}

/** Moves a therapist's overdue tasks to a colleague, each under its own access rule. */
export async function moveOverdueTasks(user: UserDoc, from: string, to: string) {
  const { therapists } = await collections();
  const [a, b] = await Promise.all([
    therapists.findOne({ slug: from }, { projection: { userId: 1 } }),
    therapists.findOne({ slug: to }, { projection: { userId: 1, name: 1 } }),
  ]);
  if (!a?.userId || !b?.userId)
    throw new UserFacingError("One of these therapists has no staff account yet.");
  const list = await (
    await taskCol()
  )
    .find({
      assigneeId: a.userId,
      status: { $nin: CLOSED_TASK as never[] },
      dueAt: { $lt: new Date() },
    })
    .toArray();
  if (!list.length) throw new UserFacingError("There are no overdue tasks to move.");
  let moved = 0;
  for (const t of list) {
    try {
      await taskAction(user, t._id, {
        type: "assign",
        assigneeId: b.userId.toHexString(),
        reason: "Overdue task moved from Clinical oversight",
      });
      moved += 1;
    } catch (error) {
      if (!(error instanceof UserFacingError)) throw error;
    }
  }
  clinicalChanged();
  if (!moved)
    throw new UserFacingError(
      `${b.name} isn't on these patients' care teams, so the tasks can't move to them.`,
      409,
    );
  return moved === list.length
    ? `${moved} task${moved === 1 ? "" : "s"} moved to ${b.name}`
    : `${moved} of ${list.length} tasks moved to ${b.name}. The rest are for patients ${b.name} doesn't see.`;
}
