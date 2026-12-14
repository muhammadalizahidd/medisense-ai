import type { AssessRow } from "@/lib/live/assess";
import type { PlanRow } from "@/lib/live/tplan";

/**
 * One treatment: an assessment and everything that follows from it (plan, booked sessions, the
 * sessions themselves, the review). Older plans made before assessments moved here stand alone.
 */
export type Treatment = { key: string; a: AssessRow | null; plan: PlanRow | null };

const ENDED_PLAN = ["Completed", "Discontinued", "Superseded"];

const rank = (p: PlanRow) => (p.state === "Superseded" ? 1 : 0);

/**
 * Pairs each service's plan with the assessment it follows: the newest signed one (or the newest,
 * when none is signed yet), as the workspace does. The plan preferred is the newest that hasn't
 * been replaced. Newest first.
 */
export function treatmentsOf(assessments: AssessRow[], plans: PlanRow[]): Treatment[] {
  const real = plans.filter((p): p is PlanRow & { id: string } => Boolean(p.id));
  const latest = (needId: string) =>
    real
      .filter((p) => p.needId === needId)
      .sort((x, y) => rank(x) - rank(y) || y.updatedAt.localeCompare(x.updatedAt))[0] ?? null;
  const byDate = [...assessments].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
  const owner = new Map<string, string>();
  for (const a of byDate) {
    if (!a.needId || a.status === "Cancelled") continue;
    const held = owner.get(a.needId);
    const heldRow = byDate.find((x) => x.id === held);
    if (!held || (!heldRow?.signedAt && a.signedAt)) owner.set(a.needId, a.id);
  }
  const used = new Set<string>();
  const out: Treatment[] = byDate.map((a) => {
    const plan = a.needId && owner.get(a.needId) === a.id ? latest(a.needId) : null;
    if (plan) used.add(plan.id);
    return { key: a.id, a, plan };
  });
  for (const p of real) {
    if (used.has(p.id) || out.some((t) => t.plan?.needId === p.needId)) continue;
    if (latest(p.needId)?.id !== p.id) continue;
    out.push({ key: `plan-${p.id}`, a: null, plan: p });
  }
  const at = (t: Treatment) => t.a?.updatedAt ?? t.plan?.updatedAt ?? "";
  return out.sort((x, y) => at(y).localeCompare(at(x)));
}

/**
 * Still running: an assessment not yet signed (work to finish), or the signed one that holds its
 * service's plan, until the plan closes or the review is signed. The rest are earlier treatments.
 */
export function endedOf(list: Treatment[]) {
  const ended = new Set<string>();
  for (const t of list) {
    const open = t.a && !t.a.signedAt && t.a.status !== "Cancelled";
    const running =
      t.plan && !ENDED_PLAN.includes(t.plan.state) && !t.a?.reviewed && t.a?.status !== "Cancelled";
    if (!open && !running) ended.add(t.key);
  }
  return ended;
}
