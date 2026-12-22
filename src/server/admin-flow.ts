import "server-only";
import { after } from "next/server";
import { applyAction, FlowError, type Actor, type FlowAction } from "@/lib/admin-flow/actions";
import { FLOW_VERSION, seedFlow } from "@/lib/admin-flow/seed";
import { FLOW_DAY } from "@/lib/admin-flow/time";
import { needsYouToday, oversightCounts, referralCounts } from "@/lib/admin-flow/derive";
import { canAct } from "@/lib/admin-flow/permissions";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import type { FlowState } from "@/lib/admin-flow/types";
import { collections, getDb } from "./db";
import { heldPermissions } from "./permissions";
import { UserFacingError } from "./http";
import type { ReferralDoc, UserDoc } from "./models";
import { flowActionFor } from "./flow-intake";
import { serverLog } from "./log";
import { referralMoves, type ReferralStatus } from "@/lib/live/referral";

/*
 * The admin workflow's shared state: one document, so the admin screens, the therapist portal
 * and the patient app all read and change the same referrals, visits and requests. If the
 * database can't be reached the state is kept in memory for this server process.
 */

type Doc = { _id: string; state: FlowState; rev?: number; updatedAt: Date };
const ID = "state";
const memory = globalThis as typeof globalThis & { __medisenseFlow?: FlowState };

async function collection() {
  const db = await getDb();
  return db.collection<Doc>("adminFlow");
}

function remember(state: FlowState) {
  memory.__medisenseFlow = state;
  return state;
}

/*
 * The whole state is several hundred kilobytes, too slow to download on every request over a
 * slow link. This server keeps it in memory and asks the database only for the version number;
 * the full document is read again only when another server has saved a newer one.
 */
const accessOf = (user: UserDoc) =>
  pageAccessFor({ permissions: [...heldPermissions(user)], staffRoles: user.staffRoles ?? [] });

export async function loadFlow(): Promise<FlowState> {
  const current = (x: { version?: number; seededFor?: string } | undefined) =>
    x?.version === FLOW_VERSION && x.seededFor === FLOW_DAY;
  const cached = current(memory.__medisenseFlow) ? memory.__medisenseFlow : undefined;
  try {
    const col = await collection();
    const head = await col.findOne(
      { _id: ID },
      { projection: { rev: 1, "state.version": 1, "state.seededFor": 1 } },
    );
    if (cached && head && (head.rev ?? 0) <= (cached.rev ?? 0)) return cached;
    if (current(head?.state)) {
      const doc = await col.findOne({ _id: ID });
      if (doc) return remember({ ...doc.state, rev: doc.rev ?? doc.state.rev ?? 0 });
    }
    const state = remember(await withLiveReferrals(seedFlow()));
    await col.updateOne(
      { _id: ID },
      { $set: { state, rev: 0, updatedAt: new Date() } },
      { upsert: true },
    );
    return state;
  } catch {
    return cached ?? remember(seedFlow());
  }
}

/*
 * Website referrals live in their own collection. The inbox is reseeded each day, so the open
 * ones from the last 60 days are brought in again; a new one is added as it arrives.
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

function addTo(state: FlowState, doc: ReferralDoc) {
  const liveId = doc._id.toHexString();
  if (state.referrals.some((r) => r.liveId === liveId)) return false;
  applyAction(state, flowActionFor(doc), WEBSITE);
  const added = state.referrals.find((r) => r.liveId === liveId);
  if (added && doc.status === "Needs Information") added.stage = "needs-info";
  return true;
}

/** A referral just sent from the website (or by a referrer) appears in the Referrals inbox. */
export async function addLiveReferral(doc: ReferralDoc) {
  const state = structuredClone(await loadFlow());
  if (addTo(state, doc)) await saveFlow(state);
}

/** The referrer answered or withdrew through their tracking link. */
export async function liveReferralEvent(
  liveId: string,
  event: "answered" | "withdrawn",
  text = "",
) {
  const state = structuredClone(await loadFlow());
  if (!state.referrals.some((r) => r.liveId === liveId)) return;
  applyAction(state, { type: "system.liveReferral", liveId, event, text }, WEBSITE);
  await saveFlow(state);
}

/** The shortest run of allowed status moves, since a referral can't jump straight to a decision. */
function pathTo(from: ReferralStatus, to: ReferralStatus): ReferralStatus[] {
  const prev = new Map<ReferralStatus, ReferralStatus>();
  const queue: ReferralStatus[] = [from];
  while (queue.length) {
    const at = queue.shift();
    if (at === undefined) break;
    if (at === to) break;
    for (const next of referralMoves[at]) {
      if (next === from || prev.has(next) || next === "Withdrawn") continue;
      prev.set(next, at);
      queue.push(next);
    }
  }
  if (!prev.has(to)) return [];
  const path: ReferralStatus[] = [];
  for (let at: ReferralStatus | undefined = to; at && at !== from; at = prev.get(at))
    path.unshift(at);
  return path;
}

/** A decision made in the Referrals inbox is copied to the website referral, so its tracking page agrees. */
async function copyToLive(state: FlowState, action: FlowAction, byName: string) {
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
    const steps = pathTo(doc.status, to);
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
  if (action.type === "referral.decline") {
    const reason = typeof action.reason === "string" ? action.reason : "";
    await move("Declined", reason, { outcome: { reason, byName, at: new Date() } });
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
    await live.tellInfoNeeded(doc, [], message);
  } else if (action.type === "referral.decide") {
    const accepted = ref.services.filter((x) => x.decision === "accept").map((x) => x.discipline);
    if (accepted.length) {
      await move("Accepted", `Accepted: ${accepted.join(", ")}`);
      await live.emailAccepted(doc, accepted);
    } else if (ref.services.some((x) => x.decision === "waitlist")) {
      await move("Waitlisted", "Waitlisted in Referrals");
    } else {
      await move("Declined", "Declined in Referrals", {
        outcome: { reason: "Declined in Referrals", byName, at: new Date() },
      });
    }
  }
}

async function saveFlow(state: FlowState) {
  state.rev = (state.rev ?? 0) + 1;
  remember(state);
  // The answer goes back straight away; the database write finishes after it.
  after(async () => {
    try {
      const col = await collection();
      await col.updateOne(
        { _id: ID },
        { $set: { state, rev: state.rev, updatedAt: new Date() } },
        { upsert: true },
      );
    } catch {
      // Kept in memory above.
    }
  });
}

/** Who the signed-in person is in the workflow: an admin, a therapist, or a family. */
export function actorFor(user: UserDoc, state: FlowState): Actor {
  const name = user.name || "Jo Marsh";
  if (user.role === "therapist") {
    const t = state.therapists.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return { name: t?.name ?? name, role: "therapist", therapistId: t?.id ?? "sarah-thompson" };
  }
  if (user.role === "client") return { name, role: "family" };
  return { name, role: "admin" };
}

function noPatient(): never {
  throw new UserFacingError("No patient is linked to this account");
}

/** The patient a family account looks after in the workflow. */
export function familyPatient(user: UserDoc, state: FlowState) {
  const name = user.name.toLowerCase();
  return (
    state.patients.find(
      (p) => p.name.toLowerCase() === name || p.contact.name.toLowerCase() === name,
    ) ??
    state.patients.find((p) => p.id === "harper-nguyen") ??
    noPatient()
  );
}

/** What each role may see: admin everything; a therapist their own; a family their patient. */
export function viewFor(user: UserDoc, state: FlowState) {
  const actor = actorFor(user, state);
  if (actor.role === "admin") return { actor, state };
  if (actor.role === "therapist") {
    const id = actor.therapistId ?? "";
    return {
      actor,
      state: {
        ...state,
        visits: state.visits.filter((v) => v.therapistId === id),
        referrals: state.referrals
          .filter((r) => r.offer?.therapistId === id)
          // Therapists never see funding or price on an offer.
          .map((r) => ({ ...r, planLine: undefined, planType: undefined })),
        notices: state.notices.filter((n) => n.to === id),
        audit: [],
        texts: [],
        appRequests: [],
        incidents: [],
      },
    };
  }
  const patient = familyPatient(user, state);
  return {
    actor: { ...actor, patientId: patient.id },
    state: {
      ...state,
      therapists: state.therapists.filter((t) => t.id === patient.therapistId),
      patients: [patient],
      visits: state.visits.filter((v) => v.patientId === patient.id),
      changes: state.changes.filter((c) => c.patientId === patient.id),
      referrals: [],
      missed: [],
      closeOff: [],
      reminders: [],
      incidents: [],
      clinical: [],
      appRequests: state.appRequests.filter((r) => r.patientId === patient.id),
      texts: [],
      leave: [],
      audit: [],
      notices: state.notices.filter((n) => n.to === patient.id),
      tasks: [],
    },
  };
}

/** The menu badges: three numbers, not the whole workflow, so every admin page stays light. */
export function menuCounts(state: FlowState, user?: UserDoc) {
  const access = user ? accessOf(user) : null;
  return {
    "/care/operations": needsYouToday(state).filter((i) => canOpenPage(i.href, access)).length,
    "/care/referrals": referralCounts(state).open,
    "/care/oversight": oversightCounts(state).incidents,
  };
}

export async function actOnFlow(user: UserDoc, action: FlowAction) {
  // A copy, so an action that fails halfway leaves the shared state untouched.
  const state = structuredClone(await loadFlow());
  if (action.type === "reset") {
    if (user.role !== "admin") throw new UserFacingError("Only an admin can reset the workflow");
    const fresh = { ...seedFlow(), rev: state.rev ?? 0 };
    await saveFlow(fresh);
    return { message: "Workflow reset to the start of the day", ...viewFor(user, fresh) };
  }
  // System events come only from the server itself, never from a request.
  if (action.type.startsWith("system.")) throw new UserFacingError("Not allowed");
  if (user.role === "admin") {
    if (!canAct(action.type, accessOf(user))) {
      throw new UserFacingError("Your role can't do this. Ask someone who works this queue.");
    }
  }
  const actor = actorFor(user, state);
  if (user.role === "client") {
    const patient = familyPatient(user, state);
    // A family acts only on its own patient, whatever ids the request carries.
    action = { ...action, patientId: patient.id };
    const allowed = ["change.create", "change.pick", "app.create", "notice.read"];
    if (!allowed.includes(action.type)) throw new UserFacingError("Not allowed");
    const visitId = typeof action.visitId === "string" ? action.visitId : null;
    if (visitId && state.visits.find((v) => v.id === visitId)?.patientId !== patient.id) {
      throw new UserFacingError("Not allowed");
    }
    const changeId =
      typeof action.id === "string" && action.type === "change.pick" ? action.id : null;
    if (changeId && state.changes.find((c) => c.id === changeId)?.patientId !== patient.id) {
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
      "health.read",
      "closeoff.done",
      "visit.closeOff",
      "notice.read",
    ];
    if (!allowed.includes(action.type)) throw new UserFacingError("Not allowed");
  }
  try {
    const message = applyAction(state, action, actor);
    await saveFlow(state);
    if (
      action.type === "referral.decide" ||
      action.type === "referral.decline" ||
      action.type === "referral.askInfo"
    ) {
      after(async () => {
        try {
          await copyToLive(state, action, actor.name);
        } catch (error) {
          serverLog(
            `[admin-flow] could not copy ${action.type} to the website referral: ${String(error)}`,
          );
        }
      });
    }
    return { message, ...viewFor(user, state) };
  } catch (error) {
    if (error instanceof FlowError) throw new UserFacingError(error.message);
    throw error;
  }
}
