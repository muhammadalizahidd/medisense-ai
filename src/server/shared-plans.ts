import "server-only";
import type { ObjectId } from "mongodb";
import type { GoalResult } from "@/lib/live/portal";
import { collections } from "./db";
import type { AssessmentDoc, ClientDoc, GoalDoc, PlanDoc } from "./models";

/*
 * What a patient may see of their plans and assessments. The website, the phone app, the history
 * and Ask Medisense all read it from here, so one can never show what another hides.
 */

/** The parts of a plan's extension record that a patient can be shown. */
export interface SharedPlanExt {
  _id: ObjectId;
  state?: string;
  startDate?: string;
  timeline?: { at: Date; action: string }[];
  sharing?: { shared: boolean; goalIds: string[] };
  goals?: Record<
    string,
    {
      title?: string;
      unit?: string;
      type?: string;
      state?: string;
      points?: { value: string; date: Date }[];
    }
  >;
  interventions?: {
    id: string;
    name: string;
    home: { instructions: string; frequency: string } | null;
    sessionsPerWeek: number;
    minutes: number;
  }[];
}

export type SharedPlan = {
  p: PlanDoc;
  x: SharedPlanExt | null;
  /** Only the goals the clinician chose to share. */
  goals: GoalDoc[];
  state: string;
  /** Being followed now, rather than part of the patient's history. */
  current: boolean;
  endedAt: Date | null;
};

const UNSIGNED = ["Not Started", "Draft", "Pending Review", "Ready for Approval"];
const ENDED = ["Completed", "Discontinued", "Superseded", "Closed"];

export const courseOver = (c: Pick<ClientDoc, "needs" | "discharged">, needId: string) =>
  Boolean(c.discharged) || c.needs.find((n) => n.id === needId)?.status === "completed";

/** When the plan stopped being followed. Its last change isn't that: sharing it later is a change. */
function endOf(p: PlanDoc, x: SharedPlanExt | null, plans: PlanDoc[]) {
  const next = plans.find(
    (o) => o.needId === p.needId && o.version === p.version + 1 && o.approved,
  );
  const closed = x?.timeline
    ?.filter((t) =>
      /(→ |^)(Completed|Discontinued)\b|^Reviewed: (Comp|Disc)|^Supersed/.test(t.action),
    )
    .at(-1);
  return next?.approved?.at ?? closed?.at ?? p.updatedAt;
}

export function pickShared(
  c: Pick<ClientDoc, "needs" | "discharged">,
  plans: PlanDoc[],
  exts: SharedPlanExt[],
): SharedPlan[] {
  return plans.flatMap((p) => {
    const x = exts.find((e) => e._id.equals(p._id)) ?? null;
    const state = x?.state ?? String(p.status);
    if (x) {
      if (!x.sharing?.shared || UNSIGNED.includes(state)) return [];
    } else if (!p.approved || !["Active", "Under Review", "Completed"].includes(state)) {
      // Made outside the plan builder, so nobody chose what to share: signed plans show in full.
      return [];
    }
    const over = courseOver(c, p.needId);
    const current = !over && !ENDED.includes(state);
    const chosen = x?.sharing?.goalIds;
    return [
      {
        p,
        x,
        goals: chosen ? p.goals.filter((g) => chosen.includes(g.id)) : p.goals,
        // Older discharges closed the plan but not its extension, which still reads as active.
        state: over && !ENDED.includes(state) ? "Completed" : state,
        current,
        endedAt: current ? null : endOf(p, x, plans),
      },
    ];
  });
}

export async function sharedPlans(c: ClientDoc): Promise<SharedPlan[]> {
  const db = await collections();
  const plans = await db.plans
    .find({ clientId: c._id })
    .sort({ version: -1, createdAt: -1 })
    .toArray();
  const exts = await db.db
    .collection<SharedPlanExt>("planExt")
    .find({ _id: { $in: plans.map((p) => p._id) } })
    .toArray();
  return pickShared(c, plans, exts);
}

/** How a goal ended, from what the clinician recorded; empty when no result was. */
export function goalResult(g: GoalDoc, x: SharedPlanExt | null): GoalResult {
  const state = x?.goals?.[g.id]?.state;
  if (state === "Achieved" || g.status === "Achieved") return "Achieved";
  if (state === "Partially Achieved") return "Partly achieved";
  if (state === "Not Achieved") return "Not achieved";
  if (state === "Revised" || g.status === "Modified") return "Changed";
  if (state === "Discontinued" || g.status === "Discontinued") return "Stopped";
  return "";
}

type AssessRelease = {
  _id: ObjectId;
  release?: { state: string; recipients: string[]; by?: string | null };
  reopenedFrom?: string;
};

/** A summary shows only while the assessment is signed and still released to the patient. */
export function releasedToPatient(
  c: Pick<ClientDoc, "familyOf">,
  a: Pick<AssessmentDoc, "released" | "signed">,
  ext: AssessRelease | undefined,
) {
  if (!a.released?.summary.trim() || !a.signed) return false;
  if (!ext?.release) return true;
  // Opening an older assessment fills in a blank "Not released" that nobody chose, so its summary
  // stays. A reopened report is blank too, but waits to be released again.
  if (ext.release.state === "Not released" && !ext.release.by && ext.reopenedFrom === undefined)
    return true;
  return (
    ext.release.state === "Shared" &&
    // Someone with no sign-in of their own is reached through the family member it was sent to.
    (ext.release.recipients.includes("Participant") || Boolean(c.familyOf))
  );
}

export async function releasedAssessments(c: ClientDoc): Promise<AssessmentDoc[]> {
  const db = await collections();
  const list = await db.assessments
    .find({ clientId: c._id, released: { $ne: null } })
    .sort({ createdAt: -1 })
    .toArray();
  const exts = await db.db
    .collection<AssessRelease>("assessExt")
    .find({ _id: { $in: list.map((a) => a._id) } }, { projection: { release: 1, reopenedFrom: 1 } })
    .toArray();
  return list.filter((a) =>
    releasedToPatient(
      c,
      a,
      exts.find((e) => e._id.equals(a._id)),
    ),
  );
}
