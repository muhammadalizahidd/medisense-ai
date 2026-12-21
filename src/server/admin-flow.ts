import "server-only";
import { after } from "next/server";
import { applyAction, FlowError, type Actor, type FlowAction } from "@/lib/admin-flow/actions";
import { FLOW_VERSION, seedFlow } from "@/lib/admin-flow/seed";
import { needsYouToday, oversightCounts, referralCounts } from "@/lib/admin-flow/derive";
import type { FlowState } from "@/lib/admin-flow/types";
import { getDb } from "./db";
import { UserFacingError } from "./http";
import type { UserDoc } from "./models";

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
export async function loadFlow(): Promise<FlowState> {
  const cached =
    memory.__medisenseFlow?.version === FLOW_VERSION ? memory.__medisenseFlow : undefined;
  try {
    const col = await collection();
    const head = await col.findOne({ _id: ID }, { projection: { rev: 1, "state.version": 1 } });
    if (cached && head && (head.rev ?? 0) <= (cached.rev ?? 0)) return cached;
    if (head?.state?.version === FLOW_VERSION) {
      const doc = await col.findOne({ _id: ID });
      if (doc) return remember({ ...doc.state, rev: doc.rev ?? doc.state.rev ?? 0 });
    }
    const state = remember(seedFlow());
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
export function menuCounts(state: FlowState) {
  return {
    "/care/operations": needsYouToday(state).length,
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
    return { message, ...viewFor(user, state) };
  } catch (error) {
    if (error instanceof FlowError) throw new UserFacingError(error.message);
    throw error;
  }
}
