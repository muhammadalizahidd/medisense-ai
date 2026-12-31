import "server-only";
import { randomUUID } from "node:crypto";
import { Binary, ObjectId } from "mongodb";
import {
  docCategories,
  MAX_UPLOAD,
  uploadTypes,
  type HistoryDto,
  type PortalAction,
  type PortalAppointment,
  type PortalDto,
  type PortalPlan,
} from "@/lib/live/portal";
import { consentItems } from "@/lib/live/participant";
import { shortDate } from "@/lib/live/time";
import { blankFields, nextTaskRef, taskCol } from "./coord";
import { practiceId } from "@/lib/admin-flow/live-visits";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit, notify, publish } from "./live";
import type { AppointmentDoc, ClientDoc, Discharge, UserDoc } from "./models";
import { insertTask } from "./operations";
import { buildHistory } from "@/lib/live/portal-history";
import { noteStatusOf } from "./dto";
import { courseOver, goalResult, releasedAssessments, sharedPlans } from "./shared-plans";
import { isFlowAction, portalFlow, portalFlowAction } from "./portal-visits";
import { VISIT_KEY } from "./visits-live";

/* ------------------------------------------------------------------ storage */

/** The patient's own preferences, requests and logs, kept beside the canonical record. */
export interface PortalExtDoc {
  _id: ObjectId;
  preferredName: string;
  pronouns: string;
  postal: string;
  postalSameAsHome: boolean;
  preferredLocation: string;
  prefs: PortalDto["prefs"];
  requests: {
    id: string;
    field: string;
    from: string;
    to: string;
    kind: string;
    status: string;
    reason: string;
    at: Date;
    decidedBy: string;
  }[];
  acknowledgements: { planId: string; version: number; at: Date }[];
  logs: {
    planId: string;
    activityId: string;
    status: string;
    reason: string;
    at: Date;
    review: string;
  }[];
  questionnaires: {
    id: string;
    planId: string;
    title: string;
    status: string;
    items: { q: string; answer: string; na: boolean; required: boolean }[];
    at: Date | null;
  }[];
  uploads: { name: string; category: string; status: string; at: Date }[];
  consentRequests?: { key: string; reason: string; at: Date }[];
  read: string[];
  ndisRevealedAt: Date | null;
  activity: { at: Date; text: string }[];
}

async function extCol() {
  const { db } = await collections();
  return db.collection<PortalExtDoc>("portalExt");
}

const DAY = 86_400_000;

async function extFor(c: ClientDoc): Promise<PortalExtDoc> {
  const col = await extCol();
  const found = await col.findOne({ _id: c._id });
  if (found) return found;
  const fresh: PortalExtDoc = {
    _id: c._id,
    preferredName: c.profile?.preferredName ?? "",
    pronouns: c.profile?.pronouns ?? "",
    postal: "",
    postalSameAsHome: true,
    preferredLocation: "Home",
    prefs: {
      channel: "SMS",
      time: "Morning",
      language: c.profile?.language || "English",
      interpreter: "No",
      accessibility: [],
      reminders: true,
    },
    requests: [],
    acknowledgements: [],
    logs: [],
    questionnaires: [],
    uploads: [],
    read: [],
    ndisRevealedAt: null,
    activity: [],
  };
  await col.insertOne(fresh).catch(() => undefined);
  return (await col.findOne({ _id: c._id })) ?? fresh;
}

async function clientOf(u: UserDoc) {
  if (u.role !== "client" || !u.clientId)
    throw new UserFacingError("Sign in as a patient to use this.", 409);
  const { clients } = await collections();
  const c = await clients.findOne({ _id: u.clientId });
  if (!c) throw new UserFacingError("Your record wasn't found.", 404);
  return c;
}

/* ------------------------------------------------------------------ view */

const mask = (n: string) =>
  n.length > 3 ? `${"•".repeat(Math.max(0, n.length - 3))}${n.slice(-3)}` : "•••";
const addr = (
  a: { street: string; suburb: string; state: string; postcode: string } | undefined,
) => (a ? [a.street, a.suburb, a.state, a.postcode].filter(Boolean).join(", ") : "");

function prepFor(mode: string): string[] {
  if (mode === "Telehealth")
    return [
      "Test your camera and microphone",
      "Find a quiet, private space",
      "Have a phone nearby in case the call drops",
      "Join from the link up to 15 minutes before",
    ];
  if (mode === "School" || mode === "Daycare" || mode === "Day Program")
    return [
      "Check the site knows we're coming",
      "Bring any forms the school asked for",
      "A guardian or teacher may need to be present",
    ];
  return [
    "Clear a space for the activity",
    "Keep pets secured",
    "Have your equipment or aids ready",
    "Tell us if anyone is unwell",
  ];
}

/** The id a visit had while it was only in the admin Calendar. */
const calendarIdOf = (a: Pick<AppointmentDoc, "idempotencyKey">) =>
  a.idempotencyKey?.startsWith(VISIT_KEY)
    ? practiceId(a.idempotencyKey.slice(VISIT_KEY.length))
    : null;

export async function portalView(u: UserDoc): Promise<PortalDto> {
  return (await portalRecord(await clientOf(u))).view;
}

/** The portal and every plan shared so far, so the history reads the same record the portal does. */
async function portalRecord(c: ClientDoc): Promise<{ view: PortalDto; plans: PortalPlan[] }> {
  const e = await extFor(c);
  const db = await collections();
  const now = Date.now();
  const ther = await db.therapists.find({}, { projection: { name: 1 } }).toArray();
  const tName = (id: ObjectId | null | undefined) =>
    ther.find((t) => id && t._id.equals(id))?.name ?? "To be assigned";

  /* Appointments (Module 20). */
  const flow = await portalFlow(c);
  const appts = await db.appointments
    // A rescheduled visit was replaced by another one, which is in this list itself.
    .find({ clientId: c._id, status: { $nin: ["tentative", "rescheduled"] } })
    .sort({ start: 1 })
    .toArray();
  const appointments: PortalAppointment[] = appts.map((a: AppointmentDoc) => {
    const mode = a.modality === "Telehealth" ? "Telehealth" : (a.site?.location ?? "Home");
    const status: PortalAppointment["status"] =
      a.status === "no-show"
        ? "Missed"
        : ["cancelled", "late-cancelled"].includes(a.status)
          ? "Cancelled"
          : a.status === "completed" || a.status === "aborted" || a.end.getTime() < now
            ? "Completed"
            : "Upcoming";
    const calendarId = calendarIdOf(a);
    const ch =
      flow.changes.get(a._id.toHexString()) ??
      (calendarId ? flow.changes.get(calendarId) : null) ??
      null;
    const events: PortalAppointment["events"] = [
      { at: a.createdAt.toISOString(), actor: "Scheduling", action: "Booked", reason: "" },
    ];
    if (a.confirmedByPatient)
      events.push({
        at: a.confirmedByPatient.toISOString(),
        actor: "You",
        action: "Confirmed attendance",
        reason: "",
      });
    if (a.moved)
      events.push({
        at: a.moved.at.toISOString(),
        actor: a.moved.byName,
        action: "Moved",
        reason: a.moved.reason,
      });
    if (a.cancellation)
      events.push({
        at: a.cancellation.at.toISOString(),
        actor: a.cancellation.actorName,
        action: a.status === "no-show" ? "Recorded as missed" : "Cancelled",
        reason: a.cancellation.reason,
      });
    if (ch)
      events.push({
        at: ch.at,
        actor: "You",
        action: `Asked for a change: ${ch.type.toLowerCase()}`,
        reason: ch.reason,
      });
    return {
      id: a._id.toHexString(),
      ref: a.ref ?? "",
      start: a.start.toISOString(),
      end: a.end.toISOString(),
      service: a.discipline,
      clinician: tName(a.therapistId),
      mode,
      status,
      detail:
        mode === "Telehealth"
          ? "Secure video link"
          : a.site?.siteName ||
            a.site?.address ||
            (c.profile?.address
              ? `${c.profile.address.suburb} ${c.profile.address.state}`
              : "Your home"),
      // Booked visits count as confirmed: the patient only acts to change or cancel one.
      confirmed: true,
      telehealthJoinOpen:
        mode === "Telehealth" &&
        status === "Upcoming" &&
        Math.abs(a.start.getTime() - now) < 15 * 60_000,
      prep: prepFor(mode),
      needId: a.needId ?? null,
      // Only a signed note reaches the patient.
      summary: a.note && ["Final", "Amended"].includes(noteStatusOf(a)) ? a.note.forPatient : "",
      changeRequest: status === "Upcoming" ? ch : null,
      events: events.sort((x, y) => x.at.localeCompare(y.at)),
    };
  });

  // The workflow learns of a visit's live record a moment after it is made; until then it has both.
  const madeLive = new Set(appts.map(calendarIdOf));
  for (const v of flow.calendarOnly.filter((x) => !madeLive.has(x.id)))
    appointments.push({
      ...v,
      detail:
        v.mode === "Telehealth" ? "Secure video link" : c.profile?.address?.suburb || c.suburb,
      confirmed: true,
      telehealthJoinOpen: false,
      prep: prepFor(v.mode),
      needId: null,
      summary: "",
      changeRequest: v.status === "Upcoming" ? (flow.changes.get(v.id) ?? null) : null,
      events: [],
    });
  appointments.sort((x, y) => x.start.localeCompare(y.start));

  /* Shared treatment plans (Module 21): only what the clinician shared. */
  const shared: PortalPlan[] = [];
  for (const { p, x, goals, state, current, endedAt } of await sharedPlans(c)) {
    const need = c.needs.find((n) => n.id === p.needId);
    const ack = e.acknowledgements.filter((a) => a.planId === p._id.toHexString()).at(-1);
    shared.push({
      id: p._id.toHexString(),
      needId: p.needId,
      current,
      start: x?.startDate || (p.approved?.at ?? p.createdAt).toISOString(),
      ended: endedAt?.toISOString() ?? null,
      service: need?.support ?? p.support ?? "Therapy",
      // Who signed it: the service may have another therapist by now.
      clinician: current ? tName(p.therapistId) : p.therapistName || tName(p.therapistId),
      version: p.version,
      reviewDate: p.reviewDate ? String(p.reviewDate) : "",
      state,
      acknowledged: ack && ack.version === p.version ? ack.at.toISOString() : null,
      // An old safety instruction could be followed by mistake, so only a current plan carries one.
      precautions: current ? p.precautions || c.precautions || "" : "",
      goals: goals.map((g) => {
        const gx = x?.goals?.[g.id];
        const numeric = ["Numeric", "Time", "Frequency"].includes(gx?.type ?? "");
        return {
          id: g.id,
          title: gx?.title ?? g.description,
          description: g.description,
          type: gx?.type ?? "",
          unit: gx?.unit ?? "",
          baseline: g.baseline,
          current: g.current,
          target: g.target,
          result: goalResult(g, x),
          points: numeric
            ? (gx?.points ?? [])
                .filter((pt) => !Number.isNaN(Number(pt.value)))
                .map((pt) => ({ date: pt.date.toISOString(), value: Number(pt.value) }))
            : [],
        };
      }),
      activities: (x?.interventions ?? [])
        .filter((i) => i.home)
        .map((i) => ({
          id: i.id,
          name: i.name,
          instructions: i.home?.instructions ?? "",
          frequency: i.home?.frequency || `${i.sessionsPerWeek} times a week`,
          dose: `${i.minutes} minutes`,
          logs: e.logs
            .filter((l) => l.activityId === i.id)
            .map((l) => ({
              status: l.status,
              reason: l.reason,
              at: l.at.toISOString(),
              review: l.review,
            }))
            .reverse(),
        })),
    });
  }
  const following = shared.filter((p) => p.current);
  // A weekly check-in questionnaire for each plan being followed, kept as the patient's own draft.
  const questionnaires = following.map((p) => {
    const q = e.questionnaires.find((x) => x.planId === p.id);
    return {
      id: q?.id ?? `q-${p.id}`,
      title: `Weekly check-in · ${p.service}`,
      status: q?.status ?? "Not started",
      items: q?.items ?? [
        {
          q: "How many days did you do your home activities this week?",
          answer: "",
          na: false,
          required: true,
        },
        {
          q: "How tired did you feel after them (0 to 10)?",
          answer: "",
          na: false,
          required: true,
        },
        { q: "Did anything make the activities harder?", answer: "", na: false, required: false },
        {
          q: "Any pain or new concerns you want your therapist to know about?",
          answer: "",
          na: false,
          required: true,
        },
      ],
      at: q?.at?.toISOString() ?? null,
    };
  });

  /* Documents (Module 22): released reports, shared note summaries, signed agreements. */
  const reps = await db.db
    .collection<{
      _id: ObjectId;
      clientId: ObjectId;
      needId?: string;
      type: string;
      version: number;
      sections: { title: string; text: string }[];
      releases: { recipient: string; at: Date; version: number }[];
    }>("clinicalReports")
    .find({ clientId: c._id, "releases.recipient": "Participant" })
    .toArray();
  const docShares = await db.db
    .collection<{
      _id: ObjectId;
      clientId: ObjectId;
      needId?: string;
      noteType: string;
      shares: { recipient: string; summary: string; at: Date }[];
    }>("clinicalDocs")
    .find({ clientId: c._id, "shares.recipient": "Participant" })
    .toArray();
  const assessed = await releasedAssessments(c);
  const agreements = await db.agreements.find({ clientId: c._id }).toArray();
  const documents: PortalDto["documents"] = [
    ...reps.map((r) => {
      const rel = r.releases.filter((x) => x.recipient === "Participant").at(-1);
      return {
        id: `rep:${r._id.toHexString()}`,
        needId: r.needId ?? null,
        title: r.type,
        kind: "Report",
        date: rel?.at.toISOString() ?? "",
        version: `v${rel?.version ?? r.version}`,
        unread: !e.read.includes(`rep:${r._id.toHexString()}`),
        // A signed report never changes, so this is the version that was released.
        parts: r.sections
          .filter((s) => s.text.trim())
          .map((s) => ({ title: s.title, text: s.text })),
      };
    }),
    ...docShares.flatMap((d) =>
      d.shares
        .filter((s) => s.recipient === "Participant")
        .map((s, i) => ({
          id: `doc:${d._id.toHexString()}:${i}`,
          needId: d.needId ?? null,
          title: `Visit summary: ${s.summary.slice(0, 60)}${s.summary.length > 60 ? "…" : ""}`,
          kind: "Summary",
          date: s.at.toISOString(),
          version: "",
          unread: !e.read.includes(`doc:${d._id.toHexString()}:${i}`),
          parts: [{ title: "", text: s.summary }],
        })),
    ),
    ...assessed.flatMap((a) => {
      if (!a.released) return [];
      const id = `ass:${a._id.toHexString()}`;
      return [
        {
          id,
          needId: a.needId,
          title: `${a.support} assessment`,
          kind: "Assessment",
          date: a.released.at.toISOString(),
          version: "",
          // Released before this list showed assessments: old ones shouldn't all arrive as new.
          unread: !e.read.includes(id) && now - a.released.at.getTime() < 30 * DAY,
          parts: [{ title: "", text: a.released.summary }],
        },
      ];
    }),
    ...agreements.map((a) => ({
      id: `agr:${a._id.toHexString()}`,
      needId: null,
      title: `Service agreement ${String((a as { ref?: string }).ref ?? "")}`.trim(),
      kind: "Agreement",
      date: ((a as { updatedAt?: Date }).updatedAt ?? new Date()).toISOString(),
      version: String((a as { status?: string }).status ?? ""),
      unread: false,
      parts: [],
    })),
  ].sort((x, y) => y.date.localeCompare(x.date));

  const plan = await db.fundingPlans.findOne(
    { clientId: c._id, status: { $in: ["Active", "Expired"] } },
    { sort: { end: -1 } },
  );
  const revealed = Boolean(e.ndisRevealedAt && now - e.ndisRevealedAt.getTime() < 10 * 60_000);
  const care = c.needs.map((n) => ({
    service: n.support ?? n.discipline,
    // Nobody is named until they say yes.
    clinician: n.therapistId && n.status !== "waiting" ? tName(n.therapistId) : "To be assigned",
    status:
      n.status === "completed"
        ? "Completed"
        : n.therapistId && n.status !== "waiting"
          ? "Active"
          : "Finding your therapist",
  }));

  /* What needs the patient's attention. */
  const actions: PortalDto["actions"] = [
    ...flow.offers.map((o) => ({
      kind: "Times",
      title: "Pick a new time",
      detail: `${o.service} with ${o.clinician}`,
      tab: "visits",
    })),
    ...flow.questions.map((q) => ({
      kind: "Question",
      title: "Is another therapist OK?",
      detail: `${q.cover} can come on ${shortDate(q.start)}`,
      tab: "visits",
    })),
    ...flow.updates
      .filter((x) => x.status === "Question for you")
      .map((x) => ({
        kind: "Update",
        title: "We have a question about your update",
        detail: x.question,
        tab: "me",
      })),
  ];
  for (const p of following)
    if (!p.acknowledged)
      actions.push({
        kind: "Plan",
        title: `Read and acknowledge your ${p.service} plan`,
        detail: `Version ${p.version}`,
        tab: "care",
      });
  for (const q of questionnaires.filter((x) => x.status !== "Submitted").slice(0, 1))
    actions.push({
      kind: "Check-in",
      title: q.title,
      detail: q.status === "Draft" ? "Saved draft" : "Takes two minutes",
      tab: "care",
    });

  /*
   * People given access through the portal (a parent or authorised representative whose request
   * staff approved), so the patient can see everyone who looks at their record.
   */
  const links = await db.patientAccess
    .find(
      { clientId: c._id, status: "Approved" },
      { projection: { userId: 1, relationship: 1, scope: 1 } },
    )
    .toArray();
  const linkUsers = links.length
    ? await db.users
        .find({ _id: { $in: links.map((l) => l.userId) } }, { projection: { name: 1 } })
        .toArray()
    : [];
  const familyAccess = links.map((l) => ({
    name: linkUsers.find((x) => x._id.equals(l.userId))?.name ?? "A family member",
    role: "Portal access",
    relationship: l.relationship,
    status: "Approved",
    expires: "",
    scope: l.scope ?? [],
  }));

  const view: PortalDto = {
    discharge: c.discharged ? dischargeDto(c.discharged) : null,
    profile: {
      mrn: c.mrn ?? "",
      legalName: c.name,
      preferredName: e.preferredName,
      pronouns: e.pronouns,
      dob: c.dateOfBirth ?? "",
      email: c.email,
      phone: c.phone ?? "",
      address: addr(c.profile?.address),
      postal: e.postalSameAsHome ? addr(c.profile?.address) : e.postal,
      postalSameAsHome: e.postalSameAsHome,
      preferredLocation: e.preferredLocation,
      emergency: c.emergencyContact ?? null,
      status: c.discharged
        ? "Discharged"
        : c.needs.some((n) => n.therapistId && n.status !== "completed")
          ? "Active"
          : "Referral only",
    },
    prefs: e.prefs,
    funding: plan
      ? {
          program: "NDIS",
          number: revealed ? plan.ndisNumber : mask(plan.ndisNumber),
          revealed,
          type: plan.management,
          start: plan.start,
          end: plan.end,
          status:
            plan.end && plan.end < new Date().toISOString().slice(0, 10) ? "Expired" : "Active",
          verified: plan.status === "Active",
          manager:
            plan.management === "Plan Managed"
              ? String((plan as { planManagerCompany?: string }).planManagerCompany ?? "")
              : "",
        }
      : null,
    careTeam: care,
    representatives: [
      ...familyAccess,
      // Only people given a part of the record. An emergency contact or a referrer sees nothing.
      ...(c.contacts ?? [])
        .filter((x) => x.relationship !== "Self" && x.authorityScope.length > 0)
        .map((x) => ({
          name: x.name,
          role: x.role,
          relationship: x.relationship,
          status: x.revoked
            ? "Revoked"
            : x.authorityExpires && x.authorityExpires < new Date().toISOString().slice(0, 10)
              ? "Expired"
              : x.state,
          expires: x.authorityExpires,
          scope: x.authorityScope,
        })),
    ],
    requests: e.requests
      .map((r) => ({
        id: r.id,
        field: r.field,
        to: r.to,
        kind: r.kind,
        status: r.status,
        reason: r.reason,
        at: r.at.toISOString(),
      }))
      .reverse(),
    appointments,
    bookingRequests: flow.bookingRequests,
    bookable: flow.bookable,
    offers: flow.offers,
    questions: flow.questions,
    updates: flow.updates,
    plans: following,
    questionnaires,
    documents,
    uploads: e.uploads.map((x) => ({ ...x, at: x.at.toISOString() })).reverse(),
    consents: consentItems.map((ci) => {
      const got = (c.consents ?? []).find((x) => x.key === ci.key);
      const w = (e.consentRequests ?? []).filter((x) => x.key === ci.key).at(-1);
      return {
        key: ci.key,
        label: ci.label,
        help: ci.help,
        state: got?.state ?? "Not asked",
        at: got?.at ? got.at.toISOString() : null,
        version: got?.version ?? "",
        withdrawal: w ? shortDate(w.at) : null,
      };
    }),
    actions,
    activity: e.activity
      .map((x) => ({ at: x.at.toISOString(), text: x.text }))
      .reverse()
      .slice(0, 30),
  };
  return { view, plans: shared };
}

/** What the patient is told: never the outstanding risks or the handover to other staff. */
const dischargeDto = (d: Discharge) => ({
  at: d.at.toISOString(),
  reason: d.reason,
  advice: d.advice ?? "",
});

/** Every course of care the patient has had, grouped from the same record the portal shows. */
export async function portalHistory(u: UserDoc): Promise<HistoryDto> {
  const c = await clientOf(u);
  const { audit: log } = await collections();
  const [{ view, plans }, logged] = await Promise.all([
    portalRecord(c),
    log.find({ clientId: c._id, action: /^Discharged: / }).toArray(),
  ]);
  const kept = [...(c.pastDischarges ?? []), ...(c.discharged ? [c.discharged] : [])];
  // Coming back used to erase the discharge; the activity log still has its date and reason.
  const lost = logged.filter(
    (l) => !kept.some((d) => Math.abs(d.at.getTime() - l.at.getTime()) < 10 * 60_000),
  );
  return buildHistory({
    needs: c.needs.map((n) => ({
      id: n.id,
      service: n.support ?? n.discipline,
      discipline: n.discipline,
      about: n.concern ?? "",
      openedAt: n.openedAt?.toISOString() ?? null,
      over: courseOver(c, n.id),
    })),
    plans,
    visits: view.appointments.filter((a) => a.status !== "Upcoming"),
    documents: view.documents,
    discharges: [
      ...kept.map(dischargeDto),
      ...lost.map((l) => ({
        at: l.at.toISOString(),
        reason: l.action.replace(/^Discharged: /, ""),
        advice: "",
      })),
    ],
    sent: view.uploads,
  });
}

/* ------------------------------------------------------------------ actions */

export async function portalAction(u: UserDoc, a: PortalAction) {
  const c = await clientOf(u);
  if (isFlowAction(a)) {
    const message = await portalFlowAction(u, c, a);
    await audit(u, `Patient portal: ${a.type.replace("-", " ")}`, c._id);
    return { ok: true, message };
  }
  const e = await extFor(c);
  const col = await extCol();
  const db = await collections();
  const now = new Date();
  const set: Partial<PortalExtDoc> = {};
  let text = "";
  switch (a.type) {
    case "profile":
      set.preferredName = a.preferredName;
      set.pronouns = a.pronouns;
      set.postalSameAsHome = a.postalSameAsHome;
      set.postal = a.postalSameAsHome ? "" : a.postal;
      set.preferredLocation = a.preferredLocation;
      text = "Updated your profile preferences";
      break;
    case "identity": {
      if (!a.to) throw new UserFacingError(`${a.field} can't be empty.`);
      if (
        a.field === "Date of birth" &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(a.to) || a.to > now.toISOString().slice(0, 10))
      )
        throw new UserFacingError("Enter a date of birth in the past.");
      const req = {
        id: randomUUID(),
        field: a.field,
        from: a.field === "Date of birth" ? (c.dateOfBirth ?? "") : c.name,
        to: a.to,
        kind: "Identity",
        status: "Pending",
        reason: a.reason,
        at: now,
        decidedBy: "",
      };
      set.requests = [...e.requests, req];
      await requestTask(u, c, `Review identity change: ${a.field}`, req.id);
      text = `Asked to change ${a.field.toLowerCase()}; our team reviews identity changes`;
      break;
    }
    case "withdraw": {
      const r = e.requests.find((x) => x.id === a.id);
      if (!r || r.status !== "Pending")
        throw new UserFacingError("Only a pending request can be withdrawn.", 409);
      set.requests = e.requests.map((x) => (x.id === a.id ? { ...x, status: "Withdrawn" } : x));
      text = `Withdrew your ${r.field.toLowerCase()} request; nothing changed`;
      break;
    }
    case "prefs":
      set.prefs = {
        channel: a.channel,
        time: a.time,
        language: a.language,
        interpreter: a.interpreter,
        accessibility: a.accessibility,
        reminders: a.reminders,
      };
      if (a.interpreter === "Yes" && e.prefs.interpreter !== "Yes")
        await requestTask(
          u,
          c,
          `Book an interpreter (${a.language || "language to confirm"})`,
          "",
          "Scheduling",
        );
      text = "Updated your communication preferences";
      break;
    case "reveal":
      set.ndisRevealedAt = now;
      text = "Viewed your NDIS number";
      break;
    case "confirm": {
      const ap = await db.appointments.findOne({
        _id: new ObjectId(a.appointmentId),
        clientId: c._id,
      });
      if (!ap || ap.status !== "booked")
        throw new UserFacingError("That visit can't be confirmed.", 409);
      await db.appointments.updateOne({ _id: ap._id }, { $set: { confirmedByPatient: now } });
      text = `Confirmed your ${ap.discipline} visit`;
      break;
    }
    case "acknowledge":
      if (ObjectId.isValid(a.planId))
        await db.db
          .collection("planExt")
          .updateOne({ _id: new ObjectId(a.planId) }, { $set: { "sharing.acknowledged": now } });
      set.acknowledgements = [
        ...e.acknowledgements,
        { planId: a.planId, version: a.version, at: now },
      ];
      text = `Acknowledged plan version ${a.version}`;
      break;
    case "activity":
      if (a.status === "Unable" && a.reason.length < 3)
        throw new UserFacingError("Tell your therapist why you couldn't do it.");
      set.logs = [
        ...e.logs,
        {
          planId: a.planId,
          activityId: a.activityId,
          status: a.status,
          reason: a.reason,
          at: now,
          review: "Awaiting clinician review",
        },
      ];
      text = `Logged a home activity: ${a.status}`;
      break;
    case "questionnaire": {
      const view = await portalView(u);
      const q = view.questionnaires.find((x) => x.id === a.id);
      if (!q) throw new UserFacingError("Questionnaire not found.", 404);
      const items = q.items.map((it, i) => ({
        ...it,
        answer: a.answers[i]?.answer ?? it.answer,
        na: a.answers[i]?.na ?? it.na,
      }));
      if (a.submit) {
        const missing = items.filter((it) => it.required && !it.na && !it.answer.trim());
        if (missing.length)
          throw new UserFacingError(
            `Answer the required questions first (${missing.length} left).`,
          );
      }
      const planId = a.id.startsWith("q-")
        ? a.id.slice(2)
        : (e.questionnaires.find((x) => x.id === a.id)?.planId ?? "");
      const rec = {
        id: a.id,
        planId,
        title: q.title,
        status: a.submit ? "Submitted" : "Draft",
        items,
        at: now,
      };
      set.questionnaires = [...e.questionnaires.filter((x) => x.id !== a.id), rec];
      if (a.submit) {
        const fatigue = Number(items[1]?.answer);
        const concern =
          /harm|fall|chest|can't breathe|worse|severe/i.test(items[3]?.answer ?? "") ||
          fatigue >= 8;
        await careTask(
          c,
          planId,
          concern ? "Safety Review" : "Clinical Follow-up",
          concern
            ? "Check-in raised a concern: review with the participant"
            : "Review the participant's weekly check-in",
          concern ? "High" : "Normal",
        );
        text = concern
          ? "Submitted your check-in; your therapist will contact you"
          : "Submitted your check-in";
      } else text = "Saved your check-in as a draft";
      break;
    }
    case "clarify":
      await careTask(
        c,
        a.planId,
        "Clinical Follow-up",
        `Question from the participant about their plan: ${a.text.slice(0, 80)}`,
        "Normal",
      );
      text = "Sent your question to your therapist; your plan doesn't change until they reply";
      break;
    case "consent-withdraw": {
      const item = consentItems.find((x) => x.key === a.key);
      if (!item) throw new UserFacingError("Consent not found.", 404);
      set.consentRequests = [
        ...(e.consentRequests ?? []),
        { key: a.key, reason: a.reason, at: now },
      ];
      await requestTask(u, c, `Consent withdrawal: ${item.label}`, a.key);
      text = `Asked to withdraw consent for ${item.label.toLowerCase()}; our team confirms the change`;
      break;
    }
    case "read":
      set.read = [...new Set([...e.read, a.id])];
      text = "Opened a document";
      break;
  }
  set.activity = [...e.activity, { at: now, text }].slice(-60);
  await col.updateOne({ _id: c._id }, { $set: set });
  await audit(u, `Patient app: ${text}`, c._id);
  const { users } = await collections();
  await publish(
    [
      ...(await users.find({ role: "admin" }, { projection: { _id: 1 } }).toArray()).map(
        (x) => x._id,
      ),
      u._id,
    ],
    "care",
    { clientId: c._id.toHexString() },
  );
  return { ok: true, message: text };
}

/** The nearest kind the patient's document list knows. */
const UPLOAD_KIND = {
  Referral: "Referral letter",
  "NDIS Plan": "NDIS plan",
  "Previous Assessment": "Report",
  Consent: "Other",
  Other: "Other",
} as const;

/** Keeps a file the patient sent with their documents, and gives admin a task to check it. */
export async function portalUpload(u: UserDoc, form: FormData) {
  const c = await clientOf(u);
  const file = form.get("file");
  const category = docCategories.find((x) => x === form.get("category"));
  if (!(file instanceof File) || !file.size) throw new UserFacingError("Choose a file to send.");
  if (!category) throw new UserFacingError("Choose what kind of document it is.");
  if (!(uploadTypes as readonly string[]).includes(file.type))
    throw new UserFacingError("Upload a PDF, JPG, PNG or Word document.");
  if (file.size > MAX_UPLOAD) throw new UserFacingError("Files must be 4 MB or smaller.");
  if (form.get("consent") !== "yes")
    throw new UserFacingError("Confirm you're happy for us to keep this document with the record.");
  const e = await extFor(c);
  const now = new Date();
  const name = file.name.slice(0, 160) || "Document";
  const { documents } = await collections();
  await documents.insertOne({
    _id: new ObjectId(),
    referralId: null,
    clientId: c._id,
    kind: UPLOAD_KIND[category],
    name,
    mime: file.type,
    size: file.size,
    data: new Binary(Buffer.from(await file.arrayBuffer())),
    uploadedBy: u.name,
    at: now,
  });
  await (
    await extCol()
  ).updateOne(
    { _id: c._id },
    {
      $set: {
        uploads: [
          ...e.uploads,
          { name, category, status: "Received, waiting for review", at: now },
        ],
        activity: [...e.activity, { at: now, text: `Uploaded ${name}` }].slice(-60),
      },
    },
  );
  await requestTask(u, c, "Check a document the patient sent", now.toISOString());
  await audit(u, "Patient portal: uploaded a document", c._id);
  await publish([u._id], "care", { clientId: c._id.toHexString() });
  return { ok: true, message: "Document sent. Our team will check it." };
}

async function requestTask(
  u: UserDoc,
  c: ClientDoc,
  title: string,
  requestId: string,
  team: "Intake" | "Clinical" | "Scheduling" = "Intake",
) {
  await insertTask(u.name, {
    title: `${title}: ${c.name}`,
    category:
      team === "Scheduling" ? "Scheduling" : team === "Clinical" ? "Clinical Review" : "Referral",
    status: "New",
    priority: "Normal",
    urgentReason: "",
    team,
    assigneeId: null,
    assigneeName: null,
    related: {
      kind: "Participant",
      ref: c.mrn ?? c.name,
      label: c.name,
      href: `/care/${c._id.toHexString()}`,
    },
    clientId: c._id,
    referralId: null,
    appointmentId: null,
    participant: c.name,
    service: "",
    discipline: "",
    locationType: "",
    dueAt: new Date(Date.now() + 2 * DAY),
    sla: "Standard",
    visibility: "Internal",
    source: "Rule",
    ruleCode: "PAT-19",
    ruleVersion: 1,
    idemKey: `patient:${c._id.toHexString()}:${title}:${requestId || Date.now()}`,
    restrictedNote: null,
    recordingHref: null,
    suggestion: false,
    scenario: null,
    checklist: [],
    historyNote: "Raised from the patient app",
  });
}

/** Patient questions and check-ins land in the treating therapist's Module 17 task list. */
export async function careTask(
  c: ClientDoc,
  planId: string,
  category: "Clinical Follow-up" | "Safety Review",
  title: string,
  priority: string,
) {
  const db = await collections();
  const plan = ObjectId.isValid(planId)
    ? await db.plans.findOne({ _id: new ObjectId(planId) })
    : null;
  const need = c.needs.find((n) => n.id === plan?.needId) ?? c.needs.find((n) => n.therapistId);
  const assignee = need?.therapistId
    ? await db.users.findOne({ therapistId: need.therapistId }, { projection: { name: 1 } })
    : null;
  if (!assignee) return;
  const now = new Date();
  await (
    await taskCol()
  ).insertOne({
    _id: new ObjectId(),
    ref: await nextTaskRef(),
    title,
    category,
    source: "Automation",
    sourceLink: null,
    clientId: c._id,
    needId: need?.id ?? null,
    discipline: need?.discipline ?? "",
    assigneeId: assignee._id,
    assigneeName: assignee.name,
    creatorId: null,
    collaborators: [],
    priority,
    status: "Open",
    dueAt: new Date(now.getTime() + (priority === "High" ? 1 : 3) * DAY),
    reminder: "24h Before",
    visibility: "Care Team",
    instructions:
      "Raised from the patient app. Reply through secure messages; the plan doesn't change unless you revise it.",
    checklist: [],
    fields: blankFields(),
    outcome: "",
    escalation: null,
    cancelReason: "",
    waitReason: "",
    completed: null,
    comments: [],
    history: [{ at: now, by: "Patient app", action: "Created from the patient app", reason: "" }],
    suggestion: null,
    aiDraft: null,
    sync: "Synced",
    conflict: null,
    opsTaskId: null,
    createdAt: now,
  });
  await notify([assignee._id], { title, body: c.name, href: "/therapist/coordination" });
}

/* ------------------------------------------------------------------ admin review of patient requests */

export async function patientRequests(u: UserDoc) {
  if (u.role !== "admin") return [];
  const db = await collections();
  const exts = await (await extCol()).find({ "requests.0": { $exists: true } }).toArray();
  const clients = await db.clients
    .find({ _id: { $in: exts.map((x) => x._id) } }, { projection: { name: 1, mrn: 1 } })
    .toArray();
  return exts
    .flatMap((x) =>
      x.requests.map((r) => ({
        ...r,
        at: r.at.toISOString(),
        clientId: x._id.toHexString(),
        participant: clients.find((c) => c._id.equals(x._id))?.name ?? "",
        mrn: clients.find((c) => c._id.equals(x._id))?.mrn ?? "",
      })),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function decideRequest(
  u: UserDoc,
  id: string,
  decision: "Approve" | "Reject",
  reason: string,
) {
  if (u.role !== "admin") throw new UserFacingError("Only staff review patient requests.", 409);
  const col = await extCol();
  const x = await col.findOne({ "requests.id": id });
  const r = x?.requests.find((y) => y.id === id);
  if (!x || !r) throw new UserFacingError("Request not found.", 404);
  if (r.status !== "Pending") throw new UserFacingError("This request was already decided.", 409);
  if (decision === "Reject" && reason.length < 3)
    throw new UserFacingError("Give the reason the patient will see.");
  const db = await collections();
  if (decision === "Approve" && r.kind === "Identity") {
    const c = await db.clients.findOne({ _id: x._id });
    if (c) {
      if (r.field === "Date of birth")
        await db.clients.updateOne({ _id: c._id }, { $set: { dateOfBirth: r.to } });
      else {
        const [first, ...rest] = c.name.split(" ");
        const name =
          r.field === "Legal first name" ? [r.to, ...rest].join(" ") : `${first} ${r.to}`;
        await db.clients.updateOne({ _id: c._id }, { $set: { name } });
      }
    }
  }
  await col.updateOne(
    { _id: x._id, "requests.id": id },
    {
      $set: {
        "requests.$.status": decision === "Approve" ? "Approved" : "Rejected",
        "requests.$.reason": reason,
        "requests.$.decidedBy": u.name,
      },
      $push: {
        activity: {
          at: new Date(),
          text: `${r.field} request ${decision === "Approve" ? "approved" : "not approved"}${reason ? `: ${reason}` : ""}`,
        },
      },
    },
  );
  await audit(
    u,
    `${decision === "Approve" ? "Approved" : "Rejected"} a patient ${r.field.toLowerCase()} request`,
    x._id,
  );
  return { ok: true };
}
