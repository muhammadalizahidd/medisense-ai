import "server-only";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { needsRiskReview } from "@/lib/live/referral";
import { slotLabel } from "@/lib/live/time";
import { matchesFor, requestTherapist } from "../care-admin";
import { collections } from "../db";
import { UserFacingError } from "../http";
import { audit } from "../live";
import type { UserDoc } from "../models";
import { can } from "../permissions";
import { orgSettings } from "../settings";

/**
 * Configured referral automation (spec §7): matching waiting services to a therapist by rule.
 * A preview shows what each rule would do and, for every service it leaves alone, why. Applying
 * re-checks each service, asks the therapist (nothing is booked until they accept) and saves the
 * run. Exceptions stay with people, who record that they reviewed them.
 */

export const automationConfigSchema = z.object({
  /** Only services whose referral reported no risk and that have no precaution. */
  lowRiskOnly: z.literal(true).default(true),
  /** How soon the first visit must be: a later slot is an exception. */
  withinDays: z.number().int().min(1).max(28).default(7),
  /** The lowest match score the rule accepts. */
  minScore: z.number().int().min(0).max(100).default(50),
  /** Never ask a clinician who is At Risk on caseload health. */
  skipAtRisk: z.boolean().default(true),
});
export type AutomationConfig = z.infer<typeof automationConfigSchema>;

export type PreviewItem = {
  clientId: string;
  needId: string;
  patient: string;
  mrn: string;
  service: string;
  waitingDays: number;
  outcome: "assign" | "exception";
  therapist: { id: string; name: string; score: number; start: string; startLabel: string } | null;
  /** Why the rule assigns, or why it doesn't. */
  reasons: string[];
  /** How the top candidates were ruled out, for "why unassigned". */
  candidates: { name: string; eligible: boolean; score: number; note: string }[];
};

type RunDoc = {
  _id: ObjectId;
  at: Date;
  byName: string;
  byId: ObjectId;
  config: AutomationConfig;
  mode: "applied" | "preview";
  items: (PreviewItem & { result: string; ok: boolean | null })[];
};

type ReviewDoc = {
  _id: ObjectId;
  key: string;
  byName: string;
  at: Date;
  note: string;
};

async function cols() {
  const { db } = await collections();
  return {
    runs: db.collection<RunDoc>("referralAutomationRuns"),
    reviews: db.collection<ReviewDoc>("referralAutomationReviews"),
    settings: db.collection<{ _id: string; config: AutomationConfig; byName: string; at: Date }>(
      "referralAutomationConfig",
    ),
  };
}

export const canAutomate = (u: UserDoc) => u.role === "admin" && can(u, "schedule.assign");
function must(u: UserDoc) {
  if (!canAutomate(u))
    throw new UserFacingError("You don't have access to referral automation.", 400);
}

export async function automationConfig(): Promise<AutomationConfig> {
  const { settings } = await cols();
  const d = await settings.findOne({ _id: "config" });
  return automationConfigSchema.parse(d?.config ?? {});
}

/** What the rules would do right now, for every service waiting for a therapist. */
export async function previewAutomation(u: UserDoc, config?: AutomationConfig) {
  must(u);
  const cfg = config ?? (await automationConfig());
  const { clients, referrals } = await collections();
  const waiting = await clients
    .find({ "needs.status": "needs-therapist", discharged: { $in: [null] } } as never)
    .toArray();
  const refIds = waiting.flatMap((c) =>
    c.needs.map((n) => n.referralId).filter(Boolean),
  ) as ObjectId[];
  const refs = new Map(
    (await referrals.find({ _id: { $in: refIds } }).toArray()).map((r) => [r._id.toHexString(), r]),
  );
  const now = Date.now();
  const items: PreviewItem[] = [];
  // One slot goes to one service: a later service in the same run gets the clinician's next time.
  const claimed = new Set<string>();
  const freeSlot = (m: { therapistId: string; slots: string[] }) =>
    m.slots.find((s) => !claimed.has(`${m.therapistId}|${s}`));
  // Matching reads each service's candidates; run them together, then decide in order.
  const matchSets = new Map(
    await Promise.all(
      waiting.flatMap((c) =>
        c.needs
          .filter((x) => x.status === "needs-therapist")
          .map(async (n) => {
            const m = await matchesFor(c._id, n.id).catch(() => null);
            return [`${c._id.toHexString()}:${n.id}`, m] as const;
          }),
      ),
    ),
  );
  for (const c of waiting) {
    for (const n of c.needs.filter((x) => x.status === "needs-therapist")) {
      const base = {
        clientId: c._id.toHexString(),
        needId: n.id,
        patient: c.name,
        mrn: c.mrn ?? "",
        service: n.support,
        waitingDays: Math.floor((now - c.createdAt.getTime()) / 86_400_000),
      };
      const reasons: string[] = [];
      const ref = n.referralId ? refs.get(n.referralId.toHexString()) : null;
      if (c.precautions) reasons.push("Has a clinical precaution: a person chooses the therapist.");
      if (ref && needsRiskReview(ref.data))
        reasons.push("The referral reported a risk (Yes or Unknown): a person chooses.");
      if (c.provisional) reasons.push("Intake isn't finished (provisional record).");
      const found = matchSets.get(`${base.clientId}:${n.id}`);
      if (!found) reasons.push("Matching couldn't run for this service.");
      const matches = found ?? [];
      const candidates = matches.slice(0, 4).map((m) => ({
        name: m.name,
        eligible: m.eligible,
        score: m.score,
        note: !m.eligible
          ? (m.reasons.find((r) => r.tone === "warn")?.label ?? "Not eligible")
          : cfg.skipAtRisk && m.status === "At Risk"
            ? "At Risk on caseload health"
            : m.slots.length === 0
              ? "No free time"
              : m.score < cfg.minScore
                ? `Score ${m.score} is below ${cfg.minScore}`
                : `First free ${slotLabel(m.slots[0]!)}`,
      }));
      const horizon = now + cfg.withinDays * 86_400_000;
      const best = matches.find((m) => {
        const slot = freeSlot(m);
        return (
          m.eligible &&
          m.score >= cfg.minScore &&
          !(cfg.skipAtRisk && m.status === "At Risk") &&
          slot !== undefined &&
          new Date(slot).getTime() <= horizon
        );
      });
      const bestSlot = best ? freeSlot(best) : undefined;
      if (best && bestSlot && !reasons.length) claimed.add(`${best.therapistId}|${bestSlot}`);
      if (!reasons.length && !best) {
        if (!matches.length) reasons.push(`No active ${n.discipline} clinician.`);
        else if (!matches.some((m) => m.eligible))
          reasons.push(
            "No clinician is eligible (registration and checks, approved services or coverage).",
          );
        else
          reasons.push(
            `No eligible clinician scoring ${cfg.minScore}+ has a time within ${cfg.withinDays} days.`,
          );
      }
      items.push(
        reasons.length || !best || !bestSlot
          ? { ...base, outcome: "exception", therapist: null, reasons, candidates }
          : {
              ...base,
              outcome: "assign",
              therapist: {
                id: best.therapistId,
                name: best.name,
                score: best.score,
                start: bestSlot!,
                startLabel: slotLabel(bestSlot!),
              },
              reasons: best.reasons
                .filter((r) => r.tone === "good")
                .map((r) => r.label)
                .slice(0, 4),
              candidates,
            },
      );
    }
  }
  items.sort((a, b) =>
    a.outcome === b.outcome ? b.waitingDays - a.waitingDays : a.outcome === "assign" ? -1 : 1,
  );
  const { reviews } = await cols();
  const reviewed = await reviews
    .find({ key: { $in: items.map((i) => `${i.clientId}:${i.needId}`) } })
    .toArray();
  const { assignmentMode } = await orgSettings();
  return {
    config: cfg,
    assignmentMode,
    canApply: assignmentMode === "Rules-Based Auto",
    items,
    reviews: Object.fromEntries(
      reviewed.map((r) => [r.key, { byName: r.byName, at: r.at.toISOString(), note: r.note }]),
    ),
  };
}

/** Applies the assign outcomes the person chose from a fresh preview, and saves the run. */
export async function applyAutomation(u: UserDoc, keys: string[]) {
  must(u);
  const { assignmentMode } = await orgSettings();
  if (assignmentMode !== "Rules-Based Auto")
    throw new UserFacingError(
      `Automatic assignment is off: the assignment mode is ${assignmentMode}. Switch to Rules-Based Auto in Scheduling first.`,
      409,
    );
  const preview = await previewAutomation(u);
  const wanted = new Set(keys);
  const items: RunDoc["items"] = [];
  for (const i of preview.items) {
    const key = `${i.clientId}:${i.needId}`;
    if (i.outcome !== "assign" || !i.therapist || !wanted.has(key)) {
      items.push({
        ...i,
        result: i.outcome === "assign" ? "Not selected" : "Exception: left for a person",
        ok: null,
      });
      continue;
    }
    try {
      await requestTherapist(u, new ObjectId(i.clientId), {
        needId: i.needId,
        therapistId: i.therapist.id,
        start: i.therapist.start,
      });
      items.push({
        ...i,
        result: `Asked ${i.therapist.name} for ${i.therapist.startLabel}`,
        ok: true,
      });
    } catch (e) {
      items.push({ ...i, result: e instanceof Error ? e.message : "Failed", ok: false });
    }
  }
  const { runs } = await cols();
  const doc: RunDoc = {
    _id: new ObjectId(),
    at: new Date(),
    byName: u.name,
    byId: u._id,
    config: preview.config,
    mode: "applied",
    items,
  };
  await runs.insertOne(doc);
  const done = items.filter((i) => i.ok).length;
  await audit(
    u,
    `Referral automation: ${done} therapist request${done === 1 ? "" : "s"} sent by rule`,
    null,
  );
  return runDto(doc);
}

export async function saveAutomationConfig(u: UserDoc, raw: unknown) {
  must(u);
  const config = automationConfigSchema.parse(raw);
  const { settings } = await cols();
  await settings.updateOne(
    { _id: "config" },
    { $set: { config, byName: u.name, at: new Date() } },
    { upsert: true },
  );
  await audit(
    u,
    `Referral automation rules changed (within ${config.withinDays} days, score ${config.minScore}+)`,
    null,
  );
  return { config };
}

export async function reviewException(u: UserDoc, key: string, note: string) {
  must(u);
  if (!/^[a-f0-9]{24}:[\w-]{1,60}$/.test(key)) throw new UserFacingError("Not found.", 404);
  const { reviews } = await cols();
  await reviews.updateOne(
    { key },
    {
      $set: { byName: u.name, at: new Date(), note: note.slice(0, 300) },
      $setOnInsert: { _id: new ObjectId() },
    },
    { upsert: true },
  );
  await audit(
    u,
    `Referral automation: exception reviewed (${note.slice(0, 80) || "no note"})`,
    new ObjectId(key.split(":")[0]),
  );
  return { ok: true };
}

const runDto = (d: RunDoc) => ({
  id: d._id.toHexString(),
  at: d.at.toISOString(),
  byName: d.byName,
  config: d.config,
  items: d.items,
  counts: {
    assigned: d.items.filter((i) => i.ok === true).length,
    failed: d.items.filter((i) => i.ok === false).length,
    exceptions: d.items.filter((i) => i.outcome === "exception").length,
  },
});
export type AutomationRunDto = ReturnType<typeof runDto>;

export async function automationRuns(u: UserDoc, limit = 20) {
  must(u);
  const { runs } = await cols();
  return (await runs.find({}).sort({ at: -1 }).limit(limit).toArray()).map(runDto);
}

export async function getAutomationRun(u: UserDoc, id?: string) {
  must(u);
  const { runs } = await cols();
  const d =
    id && /^[a-f0-9]{24}$/.test(id)
      ? await runs.findOne({ _id: new ObjectId(id) })
      : await runs.find({}).sort({ at: -1 }).limit(1).next();
  if (!d) throw new UserFacingError("No automation run yet.", 404);
  return runDto(d);
}
