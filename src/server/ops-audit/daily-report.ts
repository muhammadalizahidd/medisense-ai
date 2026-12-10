import "server-only";
import { ObjectId } from "mongodb";
import { generateJson } from "@/lib/ai/engine";
import { AiDisabled, rethrowDisabled } from "@/lib/ai/types";
import { atBrisbane, brisbaneDay } from "@/lib/live/time";
import {
  AREAS,
  DEFAULT_SETTINGS,
  areaOf,
  compareFindings,
  numbersAllowed,
  placeLabel,
  placeOf,
  severityLabel,
  type Activity,
  type AreaId,
  type AreaResult,
  type Coverage,
  type DailyReport,
  type DailyReportSummary,
  type DailySettings,
  type FindingActionDto,
  type Narrative,
  type Place,
  type PlaceRow,
  type ReportFinding,
  type VisitLine,
  type Severity,
  type TherapyRow,
} from "@/lib/ops-audit/daily";
import { canManageAuditRules } from "../ask/audit-rules";
import { canReadAudits, effectiveRules, getAuditRun, runOperationsAudit } from "../ask/audit-job";
import { collections } from "../db";
import { UserFacingError } from "../http";
import { audit, notify } from "../live";
import type { UserDoc } from "../models";
import { insertTask, opsChanged } from "../operations";
import { teams, type Team } from "@/lib/live/operations";

const FINANCE: Team = teams[3];

/*
 * The Daily operations report (PRD "Daily Operations Audit"). Each morning it reviews yesterday,
 * Brisbane time: what happened (activity), what is still open (the rule checks of the operations
 * audit, as at the run), and what changed since the last report. One report per day; running it
 * again makes a labelled revision instead of overwriting. AI writes only the short summary, from
 * checked totals, and anything it says that the figures don't support is replaced by plain text.
 */

const DAY = 86_400_000;
const hex = (id: ObjectId) => id.toHexString();
const dayLabelFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const labelOf = (day: string) => dayLabelFmt.format(new Date(`${day}T00:00:00Z`));

type StoredFinding = Omit<ReportFinding, "action">;

type DailyReportDoc = {
  _id: ObjectId;
  day: string;
  revision: number;
  status: DailyReport["status"];
  trigger: DailyReport["trigger"];
  byName: string;
  generatedAt: Date;
  window: { from: Date; to: Date };
  comparisonId: ObjectId | null;
  comparisonDay: string | null;
  runId: ObjectId;
  activity: Activity;
  areas: AreaResult[];
  findings: StoredFinding[];
  fixed: StoredFinding[];
  narrative: Narrative;
};

type ActionDoc = {
  _id: string;
  state: FindingActionDto["state"];
  owner: string | null;
  due: Date | null;
  overrideReason: string | null;
  taskId: ObjectId | null;
  taskRef: string | null;
  notes: { text: string; by: string; at: Date }[];
  history: { action: string; by: string; at: Date }[];
  updatedAt: Date;
};

type SettingsDoc = Omit<DailySettings, "updatedAt"> & { _id: string; updatedAt: Date | null };

async function cols() {
  const { db } = await collections();
  return {
    reports: db.collection<DailyReportDoc>("dailyAuditReports"),
    actions: db.collection<ActionDoc>("auditFindingActions"),
    settings: db.collection<SettingsDoc>("dailyAuditSettings"),
  };
}

function guard(u: UserDoc) {
  if (!canReadAudits(u))
    throw new UserFacingError("You don't have access to the daily operations report.", 400);
}

/* ------------------------------------------------------------------ settings */

export async function dailySettings(): Promise<DailySettings> {
  const doc = await (await cols()).settings.findOne({ _id: "default" });
  if (!doc) return DEFAULT_SETTINGS;
  return {
    runTime: doc.runTime,
    recipients: doc.recipients,
    areas: { ...DEFAULT_SETTINGS.areas, ...doc.areas },
    dueDays: { ...DEFAULT_SETTINGS.dueDays, ...doc.dueDays },
    version: doc.version,
    updatedBy: doc.updatedBy,
    updatedAt: doc.updatedAt?.toISOString() ?? null,
  };
}

export async function saveDailySettings(u: UserDoc, input: Partial<DailySettings>) {
  guard(u);
  if (!canManageAuditRules(u))
    throw new UserFacingError("Only a Super Admin or operations manager can change this.", 400);
  const now = await dailySettings();
  const time = /^([01]\d|2[0-3]):00$/.test(String(input.runTime))
    ? String(input.runTime)
    : now.runTime;
  const recipients = Array.isArray(input.recipients)
    ? [...new Set(input.recipients.map((r) => String(r).slice(0, 60)))].slice(0, 12)
    : now.recipients;
  const areas = { ...now.areas };
  for (const a of AREAS)
    if (typeof input.areas?.[a.id] === "boolean") areas[a.id] = input.areas[a.id];
  const dueDays = { ...now.dueDays };
  for (const s of ["high", "medium", "low"] as const) {
    const n = Number(input.dueDays?.[s]);
    if (Number.isFinite(n)) dueDays[s] = Math.min(30, Math.max(1, Math.round(n)));
  }
  const next = {
    runTime: time,
    recipients,
    areas,
    dueDays,
    version: now.version + 1,
    updatedBy: u.name,
    updatedAt: new Date(),
  };
  await (await cols()).settings.updateOne({ _id: "default" }, { $set: next }, { upsert: true });
  await audit(u, `Changed the daily operations report settings (version ${next.version})`, null);
  return dailySettings();
}

/* ------------------------------------------------------------------ activity */

export async function activityFor(from: Date, to: Date): Promise<Activity> {
  const c = await collections();
  const inWin = { $gte: from, $lt: to };
  const [visits, referrals, accepted, notesSigned, newPatients, tasksIn, tasksDone, invoices] =
    await Promise.all([
      c.appointments
        .find(
          { start: inWin, status: { $ne: "rescheduled" } },
          {
            projection: {
              status: 1,
              discipline: 1,
              modality: 1,
              start: 1,
              therapistId: 1,
              clientId: 1,
              needId: 1,
              site: 1,
              ref: 1,
            },
          },
        )
        .toArray(),
      c.referrals.countDocuments({ createdAt: inWin }),
      c.referrals.countDocuments({
        history: { $elemMatch: { status: "Accepted", at: inWin } },
      } as never),
      c.appointments.countDocuments({ "note.signedAt": inWin } as never),
      c.clients.countDocuments({ createdAt: inWin } as never),
      c.opsTasks.countDocuments({ createdAt: inWin }),
      c.opsTasks.countDocuments({ "resolution.at": inWin } as never),
      c.invoices.countDocuments({ issuedAt: inWin }),
    ]);
  const [timesheets, runs, failed, messages, changes] = await Promise.all([
    c.db.collection("timesheets").countDocuments({ submittedAt: inWin }),
    c.opsRuns.countDocuments({ at: inWin }),
    c.opsRuns.countDocuments({ at: inWin, outcome: { $in: ["Error", "Blocked"] } }),
    c.notifications.countDocuments({ createdAt: inWin }),
    c.audit.countDocuments({ at: inWin }),
  ]);
  // The usual place for each service, for visits that don't name their own site.
  const people = await c.clients
    .find(
      {
        _id: {
          $in: [...new Set(visits.map((v) => hex(v.clientId)))].map((id) => new ObjectId(id)),
        },
      },
      { projection: { needs: 1, name: 1 } },
    )
    .toArray();
  const staff = await c.therapists
    .find(
      {
        _id: {
          $in: [...new Set(visits.map((v) => hex(v.therapistId)))].map((id) => new ObjectId(id)),
        },
      },
      { projection: { name: 1 } },
    )
    .toArray();
  const patientName = new Map(people.map((p) => [hex(p._id), p.name]));
  const therapistName = new Map(staff.map((t) => [hex(t._id), t.name]));
  const usual = new Map<string, string>();
  for (const p of people)
    for (const n of p.needs ?? []) if (n.location) usual.set(`${hex(p._id)}:${n.id}`, n.location);
  const where = (v: (typeof visits)[number]): Place =>
    placeOf(
      v.modality,
      v.site?.location,
      v.needId ? usual.get(`${hex(v.clientId)}:${v.needId}`) : null,
    );

  const by = new Map<string, TherapyRow>();
  const at = new Map<Place, PlaceRow>();
  for (const v of visits) {
    const place = where(v);
    const row = by.get(v.discipline) ?? {
      therapy: v.discipline,
      planned: 0,
      completed: 0,
      cancelled: 0,
      missed: 0,
      places: {},
    };
    row.planned += 1;
    row.places = { ...row.places, [place]: (row.places?.[place] ?? 0) + 1 };
    if (v.status === "completed") row.completed += 1;
    else if (v.status === "cancelled" || v.status === "late-cancelled") row.cancelled += 1;
    else if (v.status === "no-show") row.missed += 1;
    by.set(v.discipline, row);

    const p = at.get(place) ?? { place, planned: 0, completed: 0, therapies: [] };
    p.planned += 1;
    if (v.status === "completed") p.completed += 1;
    const t = p.therapies.find((x) => x.therapy === v.discipline);
    if (t) t.count += 1;
    else p.therapies.push({ therapy: v.discipline, count: 1 });
    at.set(place, p);
  }
  const count = (s: string[]) => visits.filter((v) => s.includes(v.status)).length;
  const tele = visits.filter((v) => v.modality === "Telehealth").length;
  return {
    visits: {
      planned: visits.length,
      completed: count(["completed"]),
      cancelled: count(["cancelled"]),
      lateCancelled: count(["late-cancelled"]),
      missed: count(["no-show"]),
      telehealth: tele,
      inPerson: visits.length - tele,
      therapists: new Set(visits.map((v) => hex(v.therapistId))).size,
      patients: new Set(visits.map((v) => hex(v.clientId))).size,
    },
    therapies: [...by.values()].sort((a, b) => b.planned - a.planned),
    visitList: [...visits]
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((v) => ({
        id: hex(v._id),
        ref: v.ref ?? "",
        start: v.start.toISOString(),
        patient: patientName.get(hex(v.clientId)) ?? "Patient",
        patientId: hex(v.clientId),
        therapist: therapistName.get(hex(v.therapistId)) ?? "Therapist",
        therapy: v.discipline,
        place: where(v),
        status: visitStatusOf(v.status),
      })),
    places: [...at.values()]
      .map((p) => ({ ...p, therapies: p.therapies.sort((a, b) => b.count - a.count) }))
      .sort((a, b) => b.planned - a.planned),
    referrals: { received: referrals, accepted },
    notesSigned,
    newPatients,
    tasks: { created: tasksIn, completed: tasksDone },
    invoicesIssued: invoices,
    timesheetsSubmitted: timesheets,
    automation: { runs, failed },
    messagesSent: messages,
    recordChanges: changes,
  };
}

function visitStatusOf(s: string): VisitLine["status"] {
  if (s === "completed") return "done";
  if (s === "cancelled" || s === "late-cancelled") return "cancelled";
  if (s === "no-show") return "did-not-attend";
  return "booked";
}

/* ------------------------------------------------------------------ narrative */

function plainNarrative(
  status: Narrative["status"],
  label: string,
  a: Activity,
  areas: AreaResult[],
  findings: StoredFinding[],
): Narrative {
  const v = a.visits;
  const open = findings.length;
  const fresh = findings.filter((f) => f.change === "new").length;
  const urgent = findings.filter((f) => f.severity === "high").length;
  const fixed = areas.reduce((s, x) => s + x.fixed, 0);
  const top = [...areas].sort((x, y) => y.urgent - x.urgent || y.open - x.open).slice(0, 3);
  const name = (id: AreaId) => AREAS.find((x) => x.id === id)?.name ?? id;
  const places = (a.places ?? [])
    .map(
      (p) =>
        `${p.planned} ${placeLabel[p.place].toLowerCase()} (${p.therapies.map((t) => t.therapy).join(", ")})`,
    )
    .join("; ");
  return {
    status,
    headline: `${label}: ${v.completed} of ${v.planned} visits done, ${open} things to follow up (${urgent} urgent).`,
    points: [
      `${v.completed} of ${v.planned} visits were done, ${v.cancelled + v.lateCancelled} cancelled and ${v.missed} did not attend.${places ? ` By place: ${places}.` : ""}`,
      `${fresh} new since the last report and ${fixed} fixed.`,
      `${a.referrals.received} new referrals came in and ${a.notesSigned} session notes were signed.`,
    ],
    actions: top
      .filter((x) => x.open > 0)
      .map((x) => ({
        text: `Work through ${x.open} open in ${name(x.id)}${x.urgent ? `, ${x.urgent} urgent first` : ""}.`,
        team: AREAS.find((y) => y.id === x.id)?.team ?? "Operations",
        keys: findings
          .filter((f) => f.area === x.id)
          .slice(0, 5)
          .map((f) => f.key),
      })),
    at: new Date().toISOString(),
  };
}

async function writeNarrative(
  label: string,
  a: Activity,
  areas: AreaResult[],
  findings: StoredFinding[],
): Promise<Narrative> {
  // The model sees totals and check names only: no patient names or record details.
  const facts = {
    day: label,
    visits: a.visits,
    visitsByTherapy: a.therapies.map((t) => ({
      therapy: t.therapy,
      planned: t.planned,
      completed: t.completed,
      places: t.places,
    })),
    visitsByPlace: (a.places ?? []).map((p) => ({
      place: p.place,
      planned: p.planned,
      completed: p.completed,
    })),
    referrals: a.referrals,
    notesSigned: a.notesSigned,
    tasks: a.tasks,
    areas: areas.map((x) => ({
      area: AREAS.find((y) => y.id === x.id)?.name,
      team: AREAS.find((y) => y.id === x.id)?.team,
      coverage: x.coverage,
      open: x.open,
      new: x.fresh,
      fixed: x.fixed,
      urgent: x.urgent,
    })),
    urgentFindings: findings
      .filter((f) => f.severity === "high")
      .slice(0, 8)
      .map((f) => ({ id: f.key, check: f.checkName, owner: f.owner, change: f.change })),
  };
  try {
    const out = await generateJson("daily-operations-report", {
      system:
        "You write the morning summary of a therapy practice's daily operations report for its director and admin team. Use ONLY the figures given; never invent numbers, names or causes, and never judge a clinician or patient. Plain Australian English, short sentences. When you mention visits, say which therapy and where (home, school, telehealth and so on); never mention hours or visit outcomes. headline: one sentence on yesterday. points: 3 or 4 short sentences on what happened and what changed. actions: up to 4 practical next steps, most important first, each naming the team exactly as given and listing the ids of the findings it covers (from urgentFindings, or none).",
      user: JSON.stringify(facts),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["headline", "points", "actions"],
        properties: {
          headline: { type: "string" },
          points: { type: "array", items: { type: "string" } },
          actions: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "team", "ids"],
              properties: {
                text: { type: "string" },
                team: { type: "string" },
                ids: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      } as never,
      schemaName: "daily_report_summary",
      maxTokens: 800,
    });
    const r = JSON.parse(out.text) as {
      headline: string;
      points: string[];
      actions: { text: string; team: string; ids: string[] }[];
    };
    const keys = new Set(findings.map((f) => f.key));
    const all = [r.headline, ...r.points, ...r.actions.map((x) => x.text)].join(" ");
    // A number the figures don't contain means the text can't be trusted: use the plain version.
    if (!r.headline || !numbersAllowed(all, facts))
      return plainNarrative("checked-out", label, a, areas, findings);
    return {
      status: "ready",
      headline: String(r.headline).slice(0, 300),
      points: (r.points ?? []).slice(0, 4).map((x) => String(x).slice(0, 280)),
      actions: (r.actions ?? []).slice(0, 4).map((x) => ({
        text: String(x.text).slice(0, 240),
        team: String(x.team).slice(0, 60),
        keys: (x.ids ?? []).filter((k) => keys.has(k)).slice(0, 8),
      })),
      at: new Date().toISOString(),
    };
  } catch (e) {
    if (e instanceof AiDisabled) return plainNarrative("off", label, a, areas, findings);
    return plainNarrative("failed", label, a, areas, findings);
  }
}

/* ------------------------------------------------------------------ generate */

function dueFor(sev: Severity, since: Date, settings: DailySettings) {
  return new Date(since.getTime() + settings.dueDays[sev] * DAY).toISOString();
}

type RunInput = Awaited<ReturnType<typeof runOperationsAudit>>;

/**
 * Puts a report together from one rule run, yesterday's activity and the last report. Nothing is
 * saved here: making a report saves the result, a preview only shows it.
 */
async function assemble(
  run: RunInput,
  opts: { trigger: DailyReport["trigger"]; by: UserDoc | null; ai: boolean; revision: number },
): Promise<DailyReportDoc> {
  const { reports } = await cols();
  const now = new Date();
  const today = brisbaneDay(now);
  const dayDate = new Date(today.getTime() - DAY);
  const day = isoDay(dayDate);
  const settings = await dailySettings();
  const window = { from: atBrisbane(dayDate, 0), to: atBrisbane(today, 0) };
  const [rules, activity, prev] = await Promise.all([
    effectiveRules(),
    activityFor(window.from, window.to),
    reports
      .find({ day: { $lt: day }, status: { $ne: "failed" } })
      .sort({ day: -1, revision: -1 })
      .limit(1)
      .next(),
  ]);
  const templateOf = new Map(rules.map((r) => [r.id, r.template.id]));
  const nameOf = new Map(run.checks.map((c) => [c.id, c.name]));
  const area = (check: string) => areaOf(templateOf.get(check) ?? check);
  const ran = new Set(run.coverage.filter((c) => c.ran).map((c) => c.check));
  const keep = (check: string) => settings.areas[area(check)];

  const current: StoredFinding[] = run.findings
    .filter((f) => keep(f.check))
    .map((f) => ({
      key: f.key,
      check: f.check,
      checkName: nameOf.get(f.check) ?? f.check,
      area: area(f.check),
      subject: f.subject,
      detail: f.detail,
      href: f.href,
      severity: f.severity,
      before: null,
      change: "new",
      since: f.since,
      owner: f.owner ?? AREAS.find((a) => a.id === area(f.check))?.team ?? "Operations",
      due: dueFor(f.severity, f.since ? new Date(f.since) : now, settings),
    }));
  const compared = compareFindings(current, prev?.findings ?? [], ran);
  const findings = compared.open.map((f) => ({ ...f })) as StoredFinding[];
  const fixed = compared.fixed.map((f) => ({ ...f, change: "resolved" as const }));

  const areas: AreaResult[] = AREAS.map((a) => {
    const checks = run.coverage
      .filter((c) => area(c.check) === a.id)
      .map((c) => ({
        id: c.check,
        name: nameOf.get(c.check) ?? c.title,
        ran: c.ran,
        count: c.count,
      }));
    const mine = findings.filter((f) => f.area === a.id);
    const coverage: Coverage = !settings.areas[a.id]
      ? "off"
      : a.checks.length === 0
        ? "partial"
        : checks.length === 0
          ? "not-checked"
          : checks.every((c) => c.ran)
            ? "checked"
            : checks.some((c) => c.ran)
              ? "partial"
              : "not-checked";
    const note =
      coverage === "off"
        ? "Turned off in the report settings."
        : a.checks.length === 0
          ? "Counted from yesterday's activity. No rules look for problems here yet."
          : checks.length === 0
            ? "Its rules are turned off in Manage rules."
            : checks.some((c) => !c.ran)
              ? `${checks.filter((c) => !c.ran).length} rule couldn't run, so its earlier findings stay open.`
              : `${checks.length} ${checks.length === 1 ? "rule" : "rules"} ran over the live records.`;
    return {
      id: a.id,
      coverage,
      open: mine.length,
      fresh: mine.filter((f) => f.change === "new").length,
      fixed: fixed.filter((f) => f.area === a.id).length,
      urgent: mine.filter((f) => f.severity === "high").length,
      checks,
      note,
    };
  });

  const label = labelOf(day);
  const narrative = opts.ai
    ? await writeNarrative(label, activity, areas, findings)
    : plainNarrative("off", label, activity, areas, findings);
  return {
    _id: new ObjectId(),
    day,
    revision: opts.revision,
    status: run.status,
    trigger: opts.trigger,
    byName: opts.by?.name ?? "Daily schedule",
    generatedAt: new Date(),
    window,
    comparisonId: prev?._id ?? null,
    comparisonDay: prev?.day ?? null,
    runId: new ObjectId(run.id),
    activity,
    areas,
    findings,
    fixed,
    narrative,
  };
}

/**
 * Makes the report for yesterday. The daily schedule makes one per day (a second trigger returns
 * the same report); "Make a fresh report" adds a labelled revision.
 */
export async function generateDailyReport(
  trigger: DailyReport["trigger"],
  by: UserDoc | null,
): Promise<DailyReportSummary> {
  if (by) guard(by);
  const { reports } = await cols();
  const day = isoDay(new Date(brisbaneDay(new Date()).getTime() - DAY));
  const existing = await reports.find({ day }).sort({ revision: -1 }).limit(1).next();
  if (existing && trigger === "schedule") return summaryOf(existing);
  const settings = await dailySettings();
  const run = await runOperationsAudit(trigger, by);
  const doc = await assemble(run, {
    trigger,
    by,
    ai: true,
    revision: (existing?.revision ?? 0) + 1,
  });
  const label = labelOf(day);
  await reports.insertOne(doc);
  if (by)
    await audit(
      by,
      `Made the daily operations report for ${label}${doc.revision > 1 ? ` (revision ${doc.revision})` : ""}`,
      null,
    );
  // The morning message carries counts and a link only; details stay inside Medisense.
  if (doc.revision === 1) {
    const { users } = await collections();
    const want = settings.recipients.map((r) => r.toLowerCase());
    const people = await users
      .find({ role: "admin", disabled: { $ne: true } } as never)
      .project<{ _id: ObjectId; staffRoles?: string[] }>({ _id: 1, staffRoles: 1 })
      .toArray();
    const to = people
      .filter((p) =>
        (p.staffRoles ?? []).some((r) => want.some((w) => r.toLowerCase().includes(w))),
      )
      .map((p) => p._id);
    const s = summaryOf(doc);
    if (to.length)
      await notify(to, {
        title: `Daily operations report for ${label}`,
        body: `${s.counts.open} to follow up, ${s.counts.urgent} urgent, ${s.counts.fixed} fixed since the last report.`,
        href: `/care/daily-audit?report=${hex(doc._id)}`,
      });
  }
  return summaryOf(doc);
}

/** Writes the AI summary again for a report whose summary failed or was replaced. */
export async function retryNarrative(u: UserDoc, id: string) {
  guard(u);
  const { reports } = await cols();
  const doc = ObjectId.isValid(id) ? await reports.findOne({ _id: new ObjectId(id) }) : null;
  if (!doc) throw new UserFacingError("Report not found.", 404);
  let narrative: Narrative;
  try {
    narrative = await writeNarrative(labelOf(doc.day), doc.activity, doc.areas, doc.findings);
  } catch (e) {
    rethrowDisabled(e);
    throw new UserFacingError("The summary couldn't be written. The report itself is unchanged.");
  }
  await reports.updateOne({ _id: doc._id }, { $set: { narrative } });
  return narrative;
}

/**
 * The report as it would look now, built from the last saved rule check and live activity. Read
 * only: nothing is saved, no rules run and nobody is told. The summary is the plain version.
 */
export async function previewDailyReport(u: UserDoc): Promise<DailyReport | null> {
  guard(u);
  const run = await getAuditRun(u).catch(() => null);
  if (!run) return null;
  const doc = await assemble(run, { trigger: "manual", by: u, ai: false, revision: 0 });
  return { ...(await toReport(doc)), id: "preview" };
}

/* ------------------------------------------------------------------ read */

function summaryOf(d: DailyReportDoc): DailyReportSummary {
  return {
    id: hex(d._id),
    day: d.day,
    dayLabel: labelOf(d.day),
    revision: d.revision,
    status: d.status,
    trigger: d.trigger,
    byName: d.byName,
    generatedAt: d.generatedAt.toISOString(),
    counts: {
      open: d.findings.length,
      fresh: d.findings.filter((f) => f.change === "new").length,
      fixed: d.fixed.length,
      urgent: d.findings.filter((f) => f.severity === "high").length,
      worse: d.findings.filter((f) => f.change === "worse").length,
    },
    coverage: {
      checked: d.areas.filter((a) => a.coverage === "checked").length,
      total: d.areas.length,
    },
    visitsCompleted: d.activity.visits.completed,
  };
}

function actionDto(a: ActionDoc | undefined): FindingActionDto | null {
  if (!a) return null;
  return {
    state: a.state,
    owner: a.owner,
    due: a.due?.toISOString() ?? null,
    overrideReason: a.overrideReason,
    task: a.taskId && a.taskRef ? { id: hex(a.taskId), ref: a.taskRef } : null,
    notes: a.notes.map((n) => ({ ...n, at: n.at.toISOString() })),
    history: a.history.map((h) => ({ ...h, at: h.at.toISOString() })),
  };
}

export async function listDailyReports(u: UserDoc) {
  guard(u);
  const docs = await (
    await cols()
  ).reports
    .find({}, { projection: { narrative: 0 } })
    .sort({ day: -1, revision: -1 })
    .limit(90)
    .toArray();
  return docs.map(summaryOf);
}

export async function getDailyReport(u: UserDoc, id?: string | null): Promise<DailyReport | null> {
  guard(u);
  const { reports } = await cols();
  const doc =
    id && ObjectId.isValid(id)
      ? await reports.findOne({ _id: new ObjectId(id) })
      : await reports.find({}).sort({ day: -1, revision: -1 }).limit(1).next();
  return doc ? toReport(doc) : null;
}

/** A stored (or previewed) report with what staff have done about each finding. */
async function toReport(doc: DailyReportDoc): Promise<DailyReport> {
  const { actions } = await cols();
  const keys = [...doc.findings, ...doc.fixed].map((f) => f.key);
  const acts = new Map(
    (await actions.find({ _id: { $in: keys } }).toArray()).map((a) => [a._id, a]),
  );
  const withAction = (f: StoredFinding): ReportFinding => {
    const a = acts.get(f.key);
    return {
      ...f,
      owner: a?.owner ?? f.owner,
      due: a?.due?.toISOString() ?? f.due,
      action: actionDto(a),
    };
  };
  return {
    ...summaryOf(doc),
    cutoff: doc.generatedAt.toISOString(),
    window: { from: doc.window.from.toISOString(), to: doc.window.to.toISOString() },
    comparison:
      doc.comparisonId && doc.comparisonDay
        ? {
            id: hex(doc.comparisonId),
            day: doc.comparisonDay,
            dayLabel: labelOf(doc.comparisonDay),
            older:
              new Date(`${doc.day}T00:00:00Z`).getTime() -
                new Date(`${doc.comparisonDay}T00:00:00Z`).getTime() >
              DAY,
          }
        : null,
    activity: doc.activity,
    areas: doc.areas,
    findings: doc.findings.map(withAction),
    fixed: doc.fixed.map(withAction),
    narrative: doc.narrative,
    runId: hex(doc.runId),
  };
}

/** Where a finding has been across the last reports, newest first. */
export async function findingTimeline(u: UserDoc, key: string) {
  guard(u);
  const docs = await (
    await cols()
  ).reports
    .find(
      { $or: [{ "findings.key": key }, { "fixed.key": key }] },
      {
        projection: {
          day: 1,
          revision: 1,
          findings: { $elemMatch: { key } },
          fixed: { $elemMatch: { key } },
        },
      },
    )
    .sort({ day: -1, revision: -1 })
    .limit(30)
    .toArray();
  return docs.map((d) => {
    const f = d.findings?.[0] ?? d.fixed?.[0];
    return {
      reportId: hex(d._id),
      day: d.day,
      dayLabel: labelOf(d.day),
      revision: d.revision,
      change: d.findings?.[0] ? (f?.change ?? "still-open") : "resolved",
      severity: f ? severityLabel[f.severity] : "",
    };
  });
}

/* ------------------------------------------------------------------ actions */

export type FindingActionInput =
  | { type: "assign"; owner: string; due?: string | null }
  | { type: "acknowledge" }
  | { type: "note"; text: string }
  | { type: "override"; reason: string }
  | { type: "reopen" }
  | { type: "task" };

const TEAM_OF: Record<
  AreaId,
  {
    team: Team;
    category:
      | "Referral"
      | "Clinical Review"
      | "Scheduling"
      | "Documentation"
      | "Billing"
      | "Visit"
      | "Other";
  }
> = {
  referrals: { team: "Intake", category: "Referral" },
  patients: { team: "Clinical", category: "Clinical Review" },
  capacity: { team: "Scheduling", category: "Scheduling" },
  timesheets: { team: FINANCE, category: "Other" },
  visits: { team: "Scheduling", category: "Visit" },
  plans: { team: "Clinical", category: "Clinical Review" },
  notes: { team: "Clinical", category: "Documentation" },
  billing: { team: FINANCE, category: "Billing" },
  comms: { team: "Operations", category: "Other" },
  access: { team: "Operations", category: "Other" },
};

/**
 * Staff decisions on a finding. They're kept by the finding's lasting key, so tomorrow's report
 * shows the same owner, notes and task instead of starting again.
 */
export async function actOnFinding(
  u: UserDoc,
  reportId: string,
  key: string,
  input: FindingActionInput,
) {
  guard(u);
  const report = await getDailyReport(u, reportId);
  const f = report?.findings.find((x) => x.key === key) ?? report?.fixed.find((x) => x.key === key);
  if (!report || !f) throw new UserFacingError("That finding isn't in this report.", 404);
  const { actions } = await cols();
  const now = new Date();
  const base: ActionDoc = (await actions.findOne({ _id: key })) ?? {
    _id: key,
    state: "open",
    owner: null,
    due: null,
    overrideReason: null,
    taskId: null,
    taskRef: null,
    notes: [],
    history: [],
    updatedAt: now,
  };
  const log = (action: string) => base.history.unshift({ action, by: u.name, at: now });
  switch (input.type) {
    case "assign": {
      const owner = String(input.owner ?? "")
        .trim()
        .slice(0, 80);
      if (!owner) throw new UserFacingError("Choose who looks after it.");
      base.owner = owner;
      const due = input.due ? new Date(input.due) : null;
      if (due && !Number.isNaN(due.getTime())) base.due = due;
      log(`Given to ${owner}${base.due ? `, due ${labelOf(isoDay(brisbaneDay(base.due)))}` : ""}`);
      break;
    }
    case "acknowledge":
      base.state = "acknowledged";
      log("Seen and being handled");
      break;
    case "note": {
      const text = String(input.text ?? "")
        .trim()
        .slice(0, 1000);
      if (!text) throw new UserFacingError("Write the note first.");
      base.notes.unshift({ text, by: u.name, at: now });
      log("Added a note");
      break;
    }
    case "override": {
      const reason = String(input.reason ?? "")
        .trim()
        .slice(0, 400);
      if (reason.length < 10)
        throw new UserFacingError("Say why in a sentence (10 characters or more).");
      base.state = "override";
      base.overrideReason = reason;
      log(`Marked as no action needed: ${reason}`);
      break;
    }
    case "reopen":
      base.state = "open";
      base.overrideReason = null;
      log("Opened again");
      break;
    case "task": {
      if (base.taskId) break;
      const t = TEAM_OF[f.area];
      const { task } = await insertTask(u, {
        title: `${f.checkName}: ${f.subject}`.slice(0, 150),
        category: t.category,
        status: "New",
        priority: f.severity === "high" ? "High" : f.severity === "medium" ? "Normal" : "Low",
        urgentReason: "",
        team: t.team,
        assigneeId: null,
        assigneeName: null,
        related: { kind: "Rule", ref: f.check, label: f.subject, href: f.href },
        clientId: null,
        referralId: null,
        appointmentId: null,
        participant: null,
        service: null,
        discipline: null,
        locationType: null,
        dueAt: new Date(base.due ?? f.due),
        sla: "Standard",
        visibility: f.area === "patients" || f.area === "plans" ? "Team Only" : "Internal",
        source: "Rule",
        ruleCode: "DAILY-REPORT",
        ruleVersion: 1,
        // One task per finding: tomorrow's report links the same task.
        idemKey: `AUDIT:${key}`,
        restrictedNote: null,
        recordingHref: null,
        suggestion: false,
        scenario: null,
        note: `From the daily operations report for ${report.dayLabel}. ${f.detail}`,
        historyNote: "Created from the daily operations report",
      });
      if (task) {
        base.taskId = task._id;
        base.taskRef = task.ref;
        log(`Made task ${task.ref} for the ${t.team} team`);
        await opsChanged();
      }
      break;
    }
    default:
      throw new UserFacingError("Unknown action.");
  }
  base.updatedAt = now;
  await actions.replaceOne({ _id: key }, base, { upsert: true });
  await audit(u, `Daily report: ${base.history[0]?.action ?? "updated"} (${f.checkName})`, null);
  return actionDto(base);
}

/** People and teams a finding can be given to. */
export async function ownerChoices() {
  const { users } = await collections();
  const staff = await users
    .find({ role: "admin", disabled: { $ne: true } } as never, { projection: { name: 1 } })
    .sort({ name: 1 })
    .limit(60)
    .toArray();
  const teams = [...new Set(AREAS.map((a) => a.team))];
  return { teams, people: staff.map((s) => s.name) };
}
