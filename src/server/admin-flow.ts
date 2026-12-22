import "server-only";
import { after } from "next/server";
import { applyAction, FlowError, type Actor, type FlowAction } from "@/lib/admin-flow/actions";
import { rollForward } from "@/lib/admin-flow/roll";
import { seedFlow } from "@/lib/admin-flow/seed";
import { needsYouToday, oversightCounts, referralCounts } from "@/lib/admin-flow/derive";
import { canAct, readsHrReasons } from "@/lib/admin-flow/permissions";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { hrCounts } from "@/lib/admin-flow/people";
import type { FlowState, Therapist } from "@/lib/admin-flow/types";
import { collections, DatabaseUnavailable, getDb } from "./db";
import { can, heldPermissions } from "./permissions";
import { createInvited, syncPeople } from "./people-live";
import { UserFacingError } from "./http";
import type { ReferralDoc, UserDoc } from "./models";
import { flowActionFor } from "./flow-intake";
import { serverLog } from "./log";
import { referralMoves, type ReferralStatus } from "@/lib/live/referral";

/*
 * The admin workflow's shared state: one document, so the admin screens, the therapist portal
 * and the patient app all read and change the same referrals, visits and requests. It is filled with
 * starting data once, on an empty system. After that it only moves forward: each new day every
 * record keeps its calendar date, and nothing anyone did is replaced.
 */

type Doc = { _id: string; state: FlowState; rev: number; updatedAt: Date };
/** Not the older "state" document: earlier versions of the app rebuild that one every day. */
const ID = "live";
const memory = globalThis as typeof globalThis & { __medisenseFlow?: FlowState };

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
    const state = { ...(await withLiveReferrals(seedFlow())), rev: 1 };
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

export async function loadFlow(): Promise<FlowState> {
  const saved = await readSaved();
  const state = rollForward(saved);
  if (state.seededFor === saved.seededFor) return state;
  // The first request of a new day saves the move and picks up website referrals that were missed.
  const moved = await withLiveReferrals(structuredClone(state));
  return (await saveFlow(moved)) ? moved : rollForward(await readSaved());
}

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

function addTo(state: FlowState, doc: ReferralDoc) {
  const liveId = doc._id.toHexString();
  if (state.referrals.some((r) => r.liveId === liveId)) return false;
  applyAction(state, flowActionFor(doc), WEBSITE);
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

/** A referral just sent from the website (or by a referrer) appears in the Referrals inbox. */
export async function addLiveReferral(doc: ReferralDoc) {
  await change((state) => addTo(state, doc));
}

/** The referrer answered or withdrew through their tracking link. */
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
  const name = user.name || "Jo Marsh";
  if (user.role === "therapist") {
    const t = state.therapists.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return { name: t?.name ?? name, role: "therapist", therapistId: t?.id };
  }
  if (user.role === "client") return { name, role: "family" };
  return { name, role: "admin", canVerify: can(user, "staff.verify-credentials") };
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
  if (actor.role === "admin")
    return { actor, state: readsHrReasons(accessOf(user)) ? state : withoutHr(state) };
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
          .map((r) => ({ ...r, planLine: undefined, planType: undefined })),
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
  const visits = state.visits.filter((v) => v.patientId === patient.id);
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
    actor: { ...actor, patientId: patient.id },
    state: {
      ...state,
      therapists: state.therapists
        .filter(
          (t) =>
            t.id === patient.therapistId ||
            cover.includes(t.id) ||
            visits.some((v) => v.therapistId === t.id),
        )
        .map(colleague),
      hoursRequests: [],
      newTherapist: undefined,
      patients: [patient],
      visits,
      changes: state.changes.filter((c) => c.patientId === patient.id),
      referrals: [],
      pastReferrals: [],
      missed: [],
      closeOff: [],
      reminders: [],
      incidents: [],
      clinical: [],
      appRequests: state.appRequests.filter((r) => r.patientId === patient.id),
      texts: [],
      leave: questions,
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
    "/care/hr": hrCounts(state).total,
  };
}

const PEOPLE_ACTIONS = /^(leave|hours|unwell|check|therapist)\./;

export async function actOnFlow(user: UserDoc, action: FlowAction) {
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
    // A family acts only on its own patient, whatever ids the request carries.
    action = { ...action, patientId: patient.id };
    const allowed = ["change.create", "change.pick", "app.create", "notice.read", "leave.answer"];
    if (!allowed.includes(action.type)) throw new UserFacingError("Not allowed");
    const visitId = typeof action.visitId === "string" ? action.visitId : null;
    if (visitId && current.visits.find((v) => v.id === visitId)?.patientId !== patient.id) {
      throw new UserFacingError("Not allowed");
    }
    const changeId =
      typeof action.id === "string" && action.type === "change.pick" ? action.id : null;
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
  try {
    let made: Awaited<ReturnType<typeof createInvited>> | undefined;
    const {
      result: message,
      before,
      state,
    } = await change(async (next) => {
      const text = applyAction(next, action, actor);
      const added = action.type === "therapist.invite" ? next.therapists.at(-1) : undefined;
      if (added) {
        // Saving can take a second try; the login is created once.
        made ??= await createInvited(user, added);
        added.staffId = made.staffId;
      }
      return text;
    });
    const invite = made && { email: made.email, temporaryPassword: made.temporaryPassword };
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
    return { message, invite, ...viewFor(user, state) };
  } catch (error) {
    if (error instanceof FlowError) throw new UserFacingError(error.message);
    throw error;
  }
}
