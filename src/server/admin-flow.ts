import "server-only";
import { loadsSamples } from "./sample-data";
import type { ObjectId } from "mongodb";
import { after } from "next/server";
import { applyAction, FlowError, type Actor, type FlowAction } from "@/lib/admin-flow/actions";
import { rollForward } from "@/lib/admin-flow/roll";
import { seedFlow } from "@/lib/admin-flow/seed";
import { withoutSamples } from "@/lib/admin-flow/without-samples";
import { needsYouToday, oversightCounts, referralCounts } from "@/lib/admin-flow/derive";
import { canAct, readsHrReasons } from "@/lib/admin-flow/permissions";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { hrCounts } from "@/lib/admin-flow/people";
import { flagDuplicates, matchesFor } from "@/lib/admin-flow/referral-duplicates";
import { clock, dayShort } from "@/lib/admin-flow/time";
import { templateOf } from "@/lib/admin-flow/referrer-messages";
import type { FlowState, LiveMatch, Referral, Therapist } from "@/lib/admin-flow/types";
import { collections, DatabaseUnavailable, getDb } from "./db";
import { mustScope, scopeAllows } from "./family";
import { notify, publish } from "./live";
import { savePatientDetails } from "./patient-details";
import { can, heldPermissions, staffWithPermission } from "./permissions";
import { createInvited, syncPeople } from "./people-live";
import { UserFacingError } from "./http";
import type { ReferralDoc, UserDoc } from "./models";
import { flowActionFor } from "./flow-intake";
import {
  intakeFile,
  liveMatchesFor,
  messageOpened,
  readWithAi,
  receiveEmail,
  sendWaiting,
  tryAiRead,
  carryIntakeFiles,
  keepFiles,
  type EmailInput,
} from "./referral-inbox";
import { clinicalChanged, clinicalLive, moveOverdueTasks, withClinical } from "./clinical-live";
import { acceptPatient, isRealReferral, LoginQuestion, type Accepted } from "./acceptance";
import { openPracticeVisit, syncVisits } from "./visits-live";
import { serverLog } from "./log";
import type { ReferralStatus } from "@/lib/live/referral";

/*
 * The admin workflow's shared state: one document, so the admin screens, the therapist portal
 * and the patient app all read and change the same referrals, visits and requests. It is filled with
 * starting data once, on an empty system. After that it only moves forward: each new day every
 * record keeps its calendar date, and nothing anyone did is replaced.
 */

type Doc = { _id: string; state: FlowState; rev: number; updatedAt: Date };
/** Not the older "state" document: earlier versions of the app rebuild that one every day. */
const ID = "live";
const memory = globalThis as typeof globalThis & {
  __medisenseFlow?: FlowState;
  __medisenseTeam?: { at: number; team: FlowState["team"] };
};

/** Without a database configured at all, the workflow runs in this server's memory. */
const hasDatabase = () => !!(process.env.CONNECTION_STRING ?? process.env.MONGODB_URI);

async function collection() {
  const db = await getDb();
  return db.collection<Doc>("adminFlow");
}

function remember(state: FlowState) {
  memory.__medisenseFlow = state;
  return state;
}

const accessOf = (user: UserDoc) =>
  pageAccessFor({ permissions: [...heldPermissions(user)], staffRoles: user.staffRoles ?? [] });

/*
 * The whole state is several hundred kilobytes, too slow to download on every request over a
 * slow link. This server keeps it in memory and asks the database only for the version number;
 * the full document is read again only when another server has saved a newer one.
 */
async function readSaved(): Promise<FlowState> {
  const cached = memory.__medisenseFlow;
  if (!hasDatabase()) return cached ?? remember(seedFlow());
  const col = await collection();
  const head = await col.findOne({ _id: ID }, { projection: { rev: 1 } });
  if (cached && head && head.rev === cached.rev) return cached;
  if (!head) {
    const start = loadsSamples() ? seedFlow() : withoutSamples(seedFlow());
    const state = { ...(await withLiveReferrals(start)), rev: 1 };
    await col.updateOne(
      { _id: ID },
      { $setOnInsert: { state, rev: 1, updatedAt: new Date() } },
      { upsert: true },
    );
  }
  const doc = await col.findOne({ _id: ID });
  if (!doc) throw new DatabaseUnavailable("The workflow record couldn't be read back.");
  return remember({ ...doc.state, rev: doc.rev });
}

/** The office's own staff, so owners and the clinical lead are always real accounts. */
async function officeTeam(): Promise<FlowState["team"]> {
  if (!hasDatabase()) return undefined;
  const kept = memory.__medisenseTeam;
  if (kept && Date.now() - kept.at < 60_000) return kept.team;
  try {
    const { users } = await collections();
    const leads = new Set((await staffWithPermission("referrals.triage")).map(String));
    const staff = await users
      .find({ role: "admin", disabled: { $ne: true } }, { projection: { name: 1, staffRoles: 1 } })
      .sort({ createdAt: 1 })
      .toArray();
    const lead =
      staff.find(
        (u) => u.staffRoles?.some((r) => /clinical.?lead/i.test(r)) && leads.has(String(u._id)),
      ) ?? staff.find((u) => leads.has(String(u._id)));
    const team = { admins: staff.map((u) => u.name).filter(Boolean), lead: lead?.name ?? "" };
    memory.__medisenseTeam = { at: Date.now(), team };
    return team;
  } catch {
    return kept?.team;
  }
}

export async function loadFlow(): Promise<FlowState> {
  const saved = await readSaved();
  saved.team = (await officeTeam()) ?? saved.team;
  const clinical = hasDatabase() ? await clinicalLive() : null;
  const state = withClinical(rollForward(saved), clinical);
  const newDay = state.seededFor !== saved.seededFor;
  if (!newDay && state.notices.length === saved.notices.length) return state;
  // The first request of a new day saves the move and picks up website referrals that were missed.
  // An offer that ran out is saved as soon as it is noticed, so the people it's for hear once.
  const moved = newDay ? await withLiveReferrals(structuredClone(state)) : structuredClone(state);
  if (!(await saveFlow(moved))) return withClinical(rollForward(await readSaved()), clinical);
  after(() => tellNotices("system.roll", saved, moved).catch(logTelling("the daily update")));
  return moved;
}

const logTelling = (what: string) => (error: unknown) =>
  serverLog(`[admin-flow] could not tell people about ${what}: ${String(error)}`);

/*
 * Website referrals live in their own collection. A new one is added as it arrives; once a day the
 * open ones from the last 60 days are checked, so one that arrived during an outage isn't lost.
 */
const OPEN: ReferralStatus[] = [
  "Submitted",
  "Needs Information",
  "Under Admin Review",
  "Clinical Triage",
  "Funding Review",
];
const WEBSITE: Actor = { name: "Website form", role: "admin" };

async function withLiveReferrals(state: FlowState) {
  try {
    const { referrals } = await collections();
    const since = new Date(Date.now() - 60 * 86_400_000);
    const docs = await referrals
      .find({ status: { $in: OPEN }, demo: { $ne: true }, createdAt: { $gte: since } })
      .sort({ createdAt: 1 })
      .limit(50)
      .toArray();
    for (const doc of docs) addTo(state, doc);
  } catch {
    // The seeded inbox still works without them.
  }
  return state;
}

function addTo(state: FlowState, doc: ReferralDoc, liveMatches?: LiveMatch[]) {
  const liveId = doc._id.toHexString();
  if (state.referrals.some((r) => r.liveId === liveId)) return false;
  applyAction(state, { ...flowActionFor(doc), liveMatches }, WEBSITE);
  const added = state.referrals.find((r) => r.liveId === liveId);
  if (added && doc.status === "Needs Information") added.stage = "needs-info";
  return true;
}

/**
 * Changes the latest state and saves it. When someone else saved first, the change is made again on
 * top of theirs, so two people working at once never undo each other.
 */
async function change<T>(run: (state: FlowState, before: FlowState) => Promise<T> | T) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const before = await loadFlow();
    // A copy, so an action that fails halfway leaves the shared state untouched.
    const state = structuredClone(before);
    const result = await run(state, before);
    if (await saveFlow(state)) return { result, before, state };
  }
  throw new UserFacingError(
    "Others are saving at the same moment. Nothing was saved. Try again.",
    409,
  );
}

/** The same, for the patient portal's own server code. */
export const changeFlow = change;

/** A referral just sent from the website (or by a referrer) appears in the Referrals inbox. */
export async function addLiveReferral(doc: ReferralDoc) {
  const matches = await liveMatchesFor(personIn(flowActionFor(doc))).catch(() => []);
  await change((state) => addTo(state, doc, matches));
  after(sendMessages);
}

/** The inbox's reference for a website referral, or null when the inbox doesn't hold it. */
export async function inboxRefFor(liveId: string) {
  return (await loadFlow()).referrals.find((r) => r.liveId === liveId)?.id ?? null;
}

/**
 * Decisions on a referral the inbox holds are made there, so it is never accepted in one place and
 * still waiting in the other.
 */
export async function mustDecideInInbox(liveId: string) {
  const ref = await inboxRefFor(liveId);
  if (ref)
    throw new UserFacingError(`Decide this in Referrals. Open ${ref} in the Referrals inbox.`, 409);
}

/** The referrer answered or withdrew from their own account, or admin recorded it. */
export async function liveReferralEvent(
  liveId: string,
  event: "answered" | "withdrawn",
  text = "",
) {
  if (!(await loadFlow()).referrals.some((r) => r.liveId === liveId)) return;
  await change((state) =>
    applyAction(state, { type: "system.liveReferral", liveId, event, text }, WEBSITE),
  );
}

/** A decision made in the Referrals inbox is copied to the website referral, so the two agree. */
async function copyToLive(state: FlowState, action: FlowAction, byName: string, user: UserDoc) {
  const id = typeof action.id === "string" ? action.id : null;
  const ref = id ? state.referrals.find((r) => r.id === id) : undefined;
  if (!ref?.liveId) return;
  const { ObjectId } = await import("mongodb");
  const { referrals } = await collections();
  let doc = await referrals.findOne({ _id: new ObjectId(ref.liveId) });
  if (!doc) return;
  const live = await import("./referrals");
  const move = async (to: ReferralStatus, note: string, extra: Partial<ReferralDoc> = {}) => {
    if (!doc) return;
    const steps = live.referralPath(doc.status, to);
    for (const [i, step] of steps.entries()) {
      doc = (await live.setStatus(
        doc,
        step,
        byName,
        i === steps.length - 1 ? note : "Decided in Referrals",
        i === steps.length - 1 ? extra : {},
      )) as ReferralDoc;
    }
  };
  if (action.type === "referral.reviewed") {
    // The person who asked for care sees "Being reviewed" once an admin has worked on it.
    if (doc.owner) return;
    await referrals.updateOne(
      { _id: doc._id },
      { $set: { owner: { id: user._id, name: user.name } } },
    );
    if (doc.requestedBy) await publish([doc.requestedBy.userId], "care", {});
  } else if (action.type === "referral.decline") {
    const reason = ref.declineMessage ?? ref.declineReason ?? "";
    await move("Declined", reason, { outcome: { reason, byName, at: new Date() } });
  } else if (action.type === "referral.told") {
    await referrals.updateOne(
      { _id: doc._id },
      { $set: { notifiedBy: { byName, how: ref.told?.how ?? "", at: new Date() } } },
    );
  } else if (action.type === "referral.askInfo") {
    const message = typeof action.text === "string" ? action.text : "";
    const request = {
      id: crypto.randomUUID(),
      items: [],
      message,
      requestedBy: byName,
      at: new Date(),
      answer: null,
      answeredAt: null,
    };
    await move("Needs Information", message, { infoRequests: [...doc.infoRequests, request] });
    // Someone who asked from their own account answers there. Anyone else is phoned by admin.
    if (doc.requestedBy) await live.tellInfoNeeded(doc, message);
  } else if (action.type === "referral.answer") {
    const answer = typeof action.text === "string" ? action.text.trim() : "";
    await move("Under Admin Review", `Answered by phone, recorded by ${byName}`, {
      infoRequests: doc.infoRequests.map((q) =>
        q.answeredAt ? q : { ...q, answer, answeredAt: new Date() },
      ),
    });
  } else if (action.type === "referral.decide") {
    const accepted = ref.services.filter((x) => x.decision === "accept").map((x) => x.discipline);
    if (accepted.length) {
      await move("Accepted", `Accepted: ${accepted.join(", ")}`);
      if (templateOf(state, "accepted").on) await live.emailAccepted(doc, accepted);
    } else if (ref.services.some((x) => x.decision === "waitlist")) {
      await move("Waitlisted", "Waitlisted in Referrals");
    } else {
      const reason = ref.declineReason ?? "Declined in Referrals";
      await move("Declined", reason, { outcome: { reason, byName, at: new Date() } });
    }
  }
}

/** Saves on top of the version it was read from; false when a newer one has been saved since. */
async function saveFlow(state: FlowState) {
  const from = state.rev ?? 0;
  state.rev = from + 1;
  if (hasDatabase()) {
    const col = await collection();
    const saved = await col.updateOne(
      { _id: ID, rev: from },
      { $set: { state, rev: state.rev, updatedAt: new Date() } },
    );
    if (saved.matchedCount === 0) return false;
  }
  remember(state);
  return true;
}

/** Who the signed-in person is in the workflow: an admin, a therapist, or a family. */
export function actorFor(user: UserDoc, state: FlowState): Actor {
  const name = user.name || user.email;
  if (user.role === "therapist") {
    const t = state.therapists.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return { name: t?.name ?? name, role: "therapist", therapistId: t?.id };
  }
  if (user.role === "client") return { name, role: "family" };
  return {
    name,
    role: "admin",
    canVerify: can(user, "staff.verify-credentials"),
    canTriage: can(user, "referrals.triage"),
  };
}

/**
 * The workflow patient a portal account is looking at, matched by record id only. Names are never
 * enough: two people can share one. Null when the workflow doesn't hold this patient.
 */
export function familyPatient(user: UserDoc, state: FlowState) {
  const id = user.clientId?.toHexString();
  return (id && state.patients.find((p) => p.liveClientId === id)) || null;
}

/** What anyone outside HR sees of a therapist: no documents, balances or reasons. */
const colleague = (t: Therapist): Therapist => ({
  ...t,
  phone: "",
  checks: t.checks.map((c) => ({ kind: c.kind, detail: "", expiryD: c.expiryD, state: c.state })),
  leave: { annual: { left: 0, of: 0 }, personal: { left: 0, of: 0 }, training: 0 },
  history: [],
  leaving:
    t.leaving?.status === "confirmed" ? { ...t.leaving, reason: "", handover: [] } : undefined,
});

/** Emails, messages and joined referrals are for the people who work referrals. */
const noIntake = {
  intakeEmails: undefined,
  sentMessages: undefined,
  messageSettings: undefined,
  merged: undefined,
};

/** The reason for leave or a change of hours is for HR only. */
const withoutHr = (state: FlowState): FlowState => ({
  ...state,
  leave: state.leave.map((l) => ({ ...l, note: undefined })),
  hoursRequests: state.hoursRequests.map((h) => ({ ...h, reason: "" })),
  therapists: state.therapists.map((t) =>
    t.leaving ? { ...t, leaving: { ...t.leaving, reason: "" } } : t,
  ),
});

/** What each role may see: admin everything; a therapist their own; a family their patient. */
export function viewFor(user: UserDoc, state: FlowState) {
  const actor = actorFor(user, state);
  if (actor.role === "admin") {
    const access = accessOf(user);
    const seen = readsHrReasons(access) ? state : withoutHr(state);
    // Every admin's home reads this state, so incident details go only to those who review them.
    return {
      actor,
      state: canOpenPage("/care/oversight", access) ? seen : { ...seen, incidents: [] },
    };
  }
  if (actor.role === "therapist") {
    const id = actor.therapistId ?? "";
    return {
      actor,
      state: {
        ...state,
        therapists: state.therapists.map((t) => (t.id === id ? t : colleague(t))),
        // Colleagues' leave is dates only: no kind, reason or plan.
        leave: state.leave
          .filter((l) => l.therapistId === id || (l.status !== "draft" && l.status !== "declined"))
          .map((l) =>
            l.therapistId === id
              ? l
              : {
                  ...l,
                  type: "Other" as const,
                  note: undefined,
                  away: undefined,
                  plans: {},
                  certificateNeeded: undefined,
                },
          ),
        hoursRequests: state.hoursRequests.filter((h) => h.therapistId === id),
        newTherapist: undefined,
        visits: state.visits.filter((v) => v.therapistId === id),
        referrals: state.referrals
          .filter((r) => r.offer?.therapistId === id)
          // Therapists never see funding or price on an offer.
          .map((r) => ({
            ...r,
            planLine: undefined,
            planType: undefined,
            medicare: undefined,
            liveMatches: undefined,
            notSame: undefined,
            // The full form holds plan numbers, and who else was asked is between them and the office.
            form: undefined,
            pastOffers: undefined,
          })),
        ...noIntake,
        notices: state.notices.filter((n) => n.to === id),
        audit: [],
        pastReferrals: [],
        texts: [],
        appRequests: [],
        incidents: [],
      },
    };
  }
  const patient = familyPatient(user, state);
  // A linked patient's visits show only when that part of their record is shared.
  const visits =
    patient && scopeAllows(user, "Appointments")
      ? // A time a therapist hasn't agreed to yet would name someone who may say no.
        state.visits.filter((v) => v.patientId === patient.id && v.status !== "offer")
      : [];
  // A question about another therapist: the visit and who could come, never whose leave or why.
  const questions = state.leave.flatMap((l) =>
    l.status !== "pending"
      ? []
      : visits.flatMap((v) => {
          const plan = l.plans[v.id];
          return plan?.family === "asked" && v.therapistId === l.therapistId
            ? [
                {
                  ...l,
                  type: "Other" as const,
                  fromD: v.d,
                  toD: v.d,
                  note: undefined,
                  away: undefined,
                  via: "",
                  certificateNeeded: undefined,
                  plans: { [v.id]: plan },
                },
              ]
            : [];
        }),
  );
  const cover = questions.flatMap((l) => Object.values(l.plans).map((x) => x.therapistId));
  return {
    actor: { ...actor, patientId: patient?.id },
    state: {
      ...state,
      therapists: state.therapists
        .filter(
          (t) =>
            (patient && t.id === patient.therapistId) ||
            cover.includes(t.id) ||
            visits.some((v) => v.therapistId === t.id),
        )
        .map(colleague),
      hoursRequests: [],
      newTherapist: undefined,
      patients: patient ? [patient] : [],
      visits,
      changes:
        patient && scopeAllows(user, "Appointments")
          ? state.changes.filter((c) => c.patientId === patient.id)
          : [],
      referrals: [],
      ...noIntake,
      pastReferrals: [],
      missed: [],
      closeOff: [],
      reminders: [],
      incidents: [],
      clinical: [],
      appRequests: patient ? state.appRequests.filter((r) => r.patientId === patient.id) : [],
      texts: [],
      leave: questions,
      audit: [],
      notices: patient ? state.notices.filter((n) => n.to === patient.id) : [],
      tasks: [],
    },
  };
}

/** The menu badges: three numbers, not the whole workflow, so every admin page stays light. */
export function menuCounts(state: FlowState, user?: UserDoc) {
  const access = user ? accessOf(user) : null;
  return {
    "/care/operations": needsYouToday(state).filter((i) => canOpenPage(i.href, access)).length,
    "/care/intake": referralCounts(state).open + referralCounts(state).toCheck,
    "/care/oversight": oversightCounts(state).incidents,
    "/care/hr": hrCounts(state).total,
  };
}

const PEOPLE_ACTIONS = /^(leave|hours|unwell|check|therapist)\./;
/** Actions that can book, move or end a visit, so the live schedule follows straight away. */
const VISIT_ACTIONS =
  /^(visit\.(book|move|changeTherapist|cancel|closeOff)|offer\.accept|change\.(book|pick)|closeoff\.done|leave\.|unwell\.|check\.toChanges|therapist\.leaving|closure\.)/;

async function stepVisits(force: boolean) {
  if (!hasDatabase()) return;
  try {
    await syncVisits(loadFlow, change, force);
  } catch (error) {
    serverLog(`[visits] the Calendar and live schedules could not be compared: ${String(error)}`);
  }
}

/** Compares the Calendar and the live schedules now, for a request that needs the result. */
export const stepVisitsNow = () => stepVisits(true);

/** The same, once the response has gone: a live visit was just cancelled or booked. */
export const visitsChanged = () => after(() => stepVisits(true));

/* Getting referrals in: emails, who they might be and the messages back. */

function worksReferrals(user: UserDoc) {
  if (user.role !== "admin" || !canOpenPage("/care/referrals", accessOf(user)))
    throw new UserFacingError("Your role can't open referrals.");
}

async function sendMessages() {
  try {
    await sendWaiting(loadFlow, change, applyAction);
  } catch (error) {
    serverLog(`[messages] waiting referral emails couldn't be sent: ${String(error)}`);
  }
}

/** An email the mail provider delivered to the referrals address. */
export async function arriveByEmail(input: EmailInput) {
  const saved = await receiveEmail(change, applyAction, input);
  if (saved.waiting) after(() => tryAiRead(loadFlow, change, applyAction, saved.id));
  return saved;
}

/** An email or fax an admin adds by hand. */
export async function addEmail(user: UserDoc, input: EmailInput) {
  worksReferrals(user);
  const saved = await receiveEmail(change, applyAction, input, actorFor(user, await loadFlow()));
  if (saved.waiting) after(() => tryAiRead(loadFlow, change, applyAction, saved.id));
  return saved;
}

export async function readEmailAgain(user: UserDoc, id: string) {
  worksReferrals(user);
  if (!(await readWithAi(loadFlow, change, applyAction, id)))
    throw new UserFacingError("This email has already been dealt with.", 409);
  return { ok: true };
}

export async function referralFile(user: UserDoc, id: string) {
  worksReferrals(user);
  return intakeFile(id);
}

export async function knownPatients(user: UserDoc, person: Parameters<typeof liveMatchesFor>[0]) {
  worksReferrals(user);
  return liveMatchesFor(person);
}

export const emailOpened = (id: string) =>
  messageOpened(loadFlow, change, applyAction, id).catch(() => undefined);

const NEW_REFERRAL = /^(referral\.(add|admit|phone)|email\.save)$/;

/** The person in a new referral, from whichever form it came through. */
function personIn(action: FlowAction) {
  const from = (action.form ?? action.answers ?? {}) as Record<string, unknown>;
  const read = (...keys: string[]) => {
    for (const k of keys) if (typeof from[k] === "string") return from[k];
    return "";
  };
  return {
    first: read("first"),
    last: read("last"),
    dob: read("dob"),
    phone: read("bookPhone", "contactPhone"),
    email: read("bookEmail", "contactEmail"),
  };
}

/** Brings the Calendar and the live schedules into step after the response has gone. */
export const keepVisitsInStep = () => after(() => stepVisits(false));

/** Makes a starting-data visit real when its therapist (or an admin) opens it. */
export async function openFromSchedule(user: UserDoc, visitId: string) {
  const actor = actorFor(user, await loadFlow());
  const opened = await openPracticeVisit(
    loadFlow,
    change,
    visitId,
    (v) => actor.role === "admin" || v.therapistId === actor.therapistId,
  );
  if (opened === "missing") throw new UserFacingError("Visit not found.", 404);
  if (opened === "finished") throw new UserFacingError("This visit has already finished.", 409);
  if (opened === "clash")
    throw new UserFacingError("Another visit already holds this time. Ask admin to move one.", 409);
  if (opened === "busy")
    throw new UserFacingError("The schedule is being updated. Try again in a moment.", 409);
  return opened;
}

/** Actions that can accept or decline a referral. */
const DECIDES = /^referral\.(decide|admit|decline)$/;

function decidedBy(state: FlowState, action: FlowAction) {
  return state.referrals.find((x) =>
    action.type !== "referral.admit"
      ? x.id === action.id
      : action.editId
        ? x.id === action.editId
        : typeof action.requestId === "string" && x.uid === action.requestId,
  );
}

/**
 * Portal accounts of the person a referral is about, or who asked for them from their own account.
 * Someone who only referred another person hears nothing more after sending it.
 */
async function portalAccountsFor(r: Referral): Promise<ObjectId[]> {
  const { ObjectId: Id } = await import("mongodb");
  const { users, referrals } = await collections();
  const doc = r.liveId ? await referrals.findOne({ _id: new Id(r.liveId) }) : null;
  const emails = [
    r.bookingContact.email,
    r.form?.email,
    doc?.data.participant.email,
    doc?.data.booking.email,
  ].flatMap((e) => (e?.trim() ? [e.trim().toLowerCase()] : []));
  const found = await users
    .find(
      {
        role: "client",
        disabled: { $ne: true },
        passwordHash: { $type: "string" },
        $or: [
          { email: { $in: emails } },
          ...(doc?.requestedBy ? [{ _id: doc.requestedBy.userId }] : []),
        ],
      },
      { projection: { _id: 1 } },
    )
    .toArray();
  return found.map((u) => u._id);
}

/** The bell for the people a decision or an answer is about. */
async function tellPeople(type: string, state: FlowState, r: Referral, hearing: ObjectId[]) {
  if (!hasDatabase()) return;
  const who = `${r.first} ${r.last}`;
  if (r.stage === "declined" && hearing.length)
    await notify(hearing, {
      title: `We can't accept the referral for ${who}`,
      body: `${r.declineMessage ?? r.declineReason ?? ""} You can send a new request at any time.`.trim(),
      href: "/patient/requests",
    });
  if (type !== "offer.accept" && type !== "offer.decline") return;
  const therapist =
    state.therapists.find((t) => t.id === r.offer?.therapistId)?.name ?? "The therapist";
  const accepted = type === "offer.accept";
  await notify(await staffWithPermission("referrals.process"), {
    title: `${therapist} ${accepted ? "accepted" : "can't take"} ${who}`,
    body: accepted
      ? "The first visit is booked."
      : `${r.offer?.reply ?? "No reason given"}. Match them again.`,
    href: `/care/intake?who=${r.id}`,
  });
  const patient = state.patients.find((p) => p.id === r.patientId);
  if (!accepted || !patient?.liveClientId) return;
  const { ObjectId: Id } = await import("mongodb");
  const { clients } = await collections();
  const client = await clients.findOne(
    { _id: new Id(patient.liveClientId) },
    { projection: { userId: 1 } },
  );
  const visit = state.visits.find((v) => v.id === r.offer?.visitId);
  if (client)
    await notify([client.userId], {
      title: `${therapist} is your therapist`,
      body: visit
        ? `Your first visit is ${dayShort(visit.d)} at ${clock(visit.start)}.`
        : "We'll be in touch about your first visit.",
      href: "/mobile/patient",
    });
}

/** What admin decides about a patient's visits and details also reaches their own bell. */
const TELLS_PATIENT = /^(visit|change|booking|app|leave|unwell|closure|check)\./;

/** Where a notice opens, for the person it's for. */
function noticeHref(to: "therapist" | "lead" | "admin", type: string) {
  const people = /^(leave|hours|unwell|check|therapist)\./.test(type);
  if (to === "admin")
    return people
      ? "/care/hr"
      : /^(change|booking)\./.test(type)
        ? "/care/operations/changes"
        : "/care/intake?stage=ready";
  if (to === "lead") return people ? "/care/hr" : "/care/oversight";
  if (/^offer\./.test(type)) return "/therapist/patients";
  if (/^clinical\.reassign/.test(type)) return "/therapist/coordination";
  if (/^(clinical|record)\./.test(type)) return "/therapist/records";
  return type === "closeoff.remind" || type === "system.roll"
    ? "/therapist/sessions"
    : "/therapist/schedule";
}

/** Every notice the workflow writes also reaches the bell of the person it is for. */
async function tellNotices(type: string, before: FlowState, state: FlowState, by?: ObjectId) {
  if (!hasDatabase()) return;
  const old = new Set(before.notices.map((n) => n.id));
  const fresh = state.notices.filter((x) => !old.has(x.id));
  if (!fresh.length) return;
  const { ObjectId: Id } = await import("mongodb");
  const { clients, therapists } = await collections();
  const others = (ids: ObjectId[]) => ids.filter((id) => !by || !id.equals(by));
  for (const n of fresh) {
    const note = { title: n.title, body: n.body };
    if (n.to === "admin") {
      // An answer to an offer has its own message, with the reason and who to match again.
      if (/^offer\.(accept|decline)$/.test(type)) continue;
      const works = /^(leave|hours|unwell|check|therapist)\./.test(type)
        ? "hr.manage"
        : /^(change|booking)\./.test(type)
          ? "schedule.manage"
          : "referrals.process";
      await notify(
        others(await staffWithPermission(works)),
        { ...note, href: noticeHref("admin", type) },
        by,
      );
      continue;
    }
    if (n.to === "lead") {
      await notify(
        others(await staffWithPermission("referrals.triage")),
        { ...note, href: noticeHref("lead", type) },
        by,
      );
      continue;
    }
    if (state.therapists.some((t) => t.id === n.to)) {
      const t = await therapists.findOne({ slug: n.to }, { projection: { userId: 1 } });
      if (t?.userId)
        await notify(others([t.userId]), { ...note, href: noticeHref("therapist", type) }, by);
      continue;
    }
    const liveId = state.patients.find((p) => p.id === n.to)?.liveClientId;
    if (!liveId || !TELLS_PATIENT.test(type)) continue;
    const client = await clients.findOne({ _id: new Id(liveId) }, { projection: { userId: 1 } });
    if (!client) continue;
    await notify(
      [client.userId],
      { ...note, href: type.startsWith("app.") ? "/patient/account" : "/patient/visits" },
      by,
    );
  }
}

/**
 * A referral from before patient records were compared on arrival is compared now, so accepting it
 * can't make a second record for someone already here.
 */
async function checkKnown(state: FlowState, action: FlowAction) {
  const id = action.type === "referral.admit" ? action.editId : action.id;
  const r = state.referrals.find((x) => x.id === id);
  if (!r || !hasDatabase() || !isRealReferral(r) || r.liveClientId || r.liveMatches) return;
  const liveMatches = await liveMatchesFor({
    first: r.first,
    last: r.last,
    dob: r.dob,
    phone: r.bookingContact.phone,
    email: r.bookingContact.email ?? "",
  });
  const { result } = await change((next) => {
    const row = next.referrals.find((x) => x.id === r.id);
    if (!row) return false;
    row.liveMatches = liveMatches;
    const strong = matchesFor(next, row).some((m) => m.strong);
    if (strong) flagDuplicates(next, row);
    return strong;
  });
  if (result)
    throw new UserFacingError(
      "This person may already be a patient. Check the possible duplicate before accepting.",
      409,
    );
}

/** What a patient or family may do here, and only through the portal, which checks each one. */
const FAMILY_ACTIONS = [
  "change.create",
  "change.pick",
  "change.none",
  "booking.create",
  "booking.withdraw",
  "app.create",
  "app.reply",
  "leave.answer",
];

/** The patient an admin picked for a new service: only one who is really on record. */
async function chosenPatient(id: unknown) {
  if (typeof id !== "string" || !id) return undefined;
  const { ObjectId: Id } = await import("mongodb");
  const { clients } = await collections();
  const found = Id.isValid(id)
    ? await clients.findOne({ _id: new Id(id) }, { projection: { _id: 1 } })
    : null;
  if (!found) throw new UserFacingError("That patient record isn't there any more.", 404);
  return found._id.toHexString();
}

/** Keeps files added in the intake form; they follow the patient once there is a record. */
export async function keepIntakeFiles(user: UserDoc, key: string, files: EmailInput["files"]) {
  if (!canAct("referral.add", accessOf(user)))
    throw new UserFacingError("Your role can't add files here.");
  return (await keepFiles(`form:${key}`, files)).map(({ id, name, size }) => ({ id, name, size }));
}

export async function actOnFlow(user: UserDoc, action: FlowAction, fromPortal = false) {
  // System events come only from the server itself, never from a request.
  if (action.type.startsWith("system.")) throw new UserFacingError("Not allowed");
  if (user.role === "admin") {
    if (!canAct(action.type, accessOf(user))) {
      throw new UserFacingError("Your role can't do this. Ask someone who works this queue.");
    }
  }
  const current = await loadFlow();
  const actor = actorFor(user, current);
  if (user.role === "client") {
    const patient = familyPatient(user, current);
    if (!patient) throw new UserFacingError("No patient is linked to this account.", 404);
    if (/^(change|leave|booking)\./.test(action.type)) mustScope(user, "Appointments");
    // A family acts only on its own patient, whatever ids the request carries.
    action = { ...action, patientId: patient.id };
    if (!fromPortal || !FAMILY_ACTIONS.includes(action.type))
      throw new UserFacingError("Not allowed");
    const visitId = typeof action.visitId === "string" ? action.visitId : null;
    if (visitId && current.visits.find((v) => v.id === visitId)?.patientId !== patient.id) {
      throw new UserFacingError("Not allowed");
    }
    const changeId =
      typeof action.id === "string" && action.type.startsWith("change.") ? action.id : null;
    if (changeId && current.changes.find((c) => c.id === changeId)?.patientId !== patient.id) {
      throw new UserFacingError("Not allowed");
    }
  }
  if (user.role === "therapist") {
    const allowed = [
      "offer.accept",
      "offer.decline",
      "offer.reply",
      "change.create",
      "leave.create",
      "leave.withdraw",
      "leave.certificate",
      "hours.request",
      "hours.withdraw",
      "check.send",
      "unwell.tell",
      "health.read",
      "closeoff.done",
      "visit.closeOff",
      "notice.read",
    ];
    if (!allowed.includes(action.type)) throw new UserFacingError("Not allowed");
  }
  if (NEW_REFERRAL.test(action.type)) {
    // Looked up here, never taken from the request.
    const liveMatches = hasDatabase()
      ? await liveMatchesFor(personIn(action)).catch(() => [])
      : undefined;
    // Whose account it came from is the website's to say, never the request's.
    action = {
      ...action,
      liveMatches,
      liveClientId: hasDatabase() ? await chosenPatient(action.existingClientId) : undefined,
      request: undefined,
    };
  }
  try {
    // The tasks are real records, so they move first; the workflow only tells the two therapists.
    const movedTasks =
      action.type === "clinical.reassign" && hasDatabase()
        ? await moveOverdueTasks(user, String(action.therapistId), String(action.to))
        : null;
    if (action.type === "referral.decide" || (action.type === "referral.admit" && action.editId))
      await checkKnown(current, action);
    let made: Awaited<ReturnType<typeof createInvited>> | undefined;
    let accepted: Accepted | undefined;
    let hearing: ObjectId[] | undefined;
    let touched: string | undefined;
    const {
      result: message,
      before,
      state,
    } = await change(async (next, was) => {
      const text = applyAction(next, action, actor);
      const added = action.type === "therapist.invite" ? next.therapists.at(-1) : undefined;
      if (added) {
        // Saving can take a second try; the login is created once.
        made ??= await createInvited(user, added);
        added.staffId = made.staffId;
      }
      // The live record first: when that fails the request stays open and can be approved again.
      if (action.type === "app.decide" && action.decision === "approve" && hasDatabase())
        await savePatientDetails(next, String(action.id));
      const r = DECIDES.test(action.type) ? decidedBy(next, action) : undefined;
      touched = r?.id;
      if (r && hasDatabase() && isRealReferral(r)) {
        const patient = next.patients.find((p) => p.id === r.patientId);
        if (patient && (r.stage === "ready" || r.stage === "matched")) {
          // The real patient first: when that fails, the referral stays undecided and can be retried.
          accepted ??= await acceptPatient(user, next, r, action);
          patient.liveClientId = accepted.clientId;
          r.liveClientId = accepted.clientId;
        } else if (
          r.stage === "declined" &&
          was.referrals.find((x) => x.id === r.id)?.stage !== "declined"
        ) {
          hearing ??= await portalAccountsFor(r);
          r.told = { state: hearing.length ? "portal" : "waiting" };
        }
      }
      return text;
    });
    const invite = made && { email: made.email, temporaryPassword: made.temporaryPassword };
    if (state.sentMessages !== before.sentMessages) after(sendMessages);
    if (VISIT_ACTIONS.test(action.type)) after(() => stepVisits(true));
    after(() => tellNotices(action.type, before, state, user._id).catch(logTelling(action.type)));
    if (/^(offer\.accept|missed\.outcome)$/.test(action.type) || PEOPLE_ACTIONS.test(action.type))
      after(clinicalChanged);
    if (PEOPLE_ACTIONS.test(action.type)) {
      after(async () => {
        try {
          await syncPeople(before, state, actor.name);
        } catch (error) {
          serverLog(
            `[admin-flow] could not copy ${action.type} to the live record: ${String(error)}`,
          );
        }
      });
    }
    // Accepting from the form is a decision; one only saved there has nothing to tell the website.
    const decided = state.referrals.find((x) => x.id === touched);
    const live: FlowAction =
      action.type === "referral.admit" && accepted && decided
        ? { type: "referral.decide", id: decided.id }
        : action.type === "referral.add" && action.editId
          ? { type: "referral.reviewed", id: action.editId }
          : action.type === "referral.clinicalCheck"
            ? { type: "referral.reviewed", id: action.id }
            : action;
    if (
      live.type === "referral.decide" ||
      action.type === "referral.decline" ||
      action.type === "referral.told" ||
      live.type === "referral.reviewed" ||
      action.type === "referral.askInfo" ||
      action.type === "referral.answer"
    ) {
      after(async () => {
        try {
          await copyToLive(state, live, actor.name, user);
        } catch (error) {
          serverLog(
            `[admin-flow] could not copy ${action.type} to the website referral: ${String(error)}`,
          );
        }
      });
    }
    // Files added to someone already accepted go straight to their record.
    if (action.type === "referral.add" && typeof action.editId === "string") {
      const edited = state.referrals.find((x) => x.id === action.editId);
      if (edited?.liveClientId && edited.stage !== "declined" && edited.patientId) {
        const { ObjectId: Id } = await import("mongodb");
        const to = new Id(edited.liveClientId);
        for (const key of edited.fileKeys ?? [])
          after(() => carryIntakeFiles(key, to, "Intake form"));
      }
    }
    const login = accepted && { ...accepted.login, clientId: accepted.clientId };
    const told = state.referrals.find((x) => x.id === (touched ?? action.id));
    if (told)
      after(() =>
        tellPeople(action.type, state, told, hearing ?? []).catch((error: unknown) =>
          serverLog(`[admin-flow] could not tell people about ${told.id}: ${String(error)}`),
        ),
      );
    return {
      message: movedTasks ?? message,
      invite,
      login,
      referralId: touched,
      ...viewFor(user, state),
    };
  } catch (error) {
    if (error instanceof LoginQuestion) {
      // Nothing was saved: the admin says whose email it is, then accepts again.
      return { message: "", ask: error.ask, ...viewFor(user, await loadFlow()) };
    }
    if (error instanceof FlowError) throw new UserFacingError(error.message);
    throw error;
  }
}
