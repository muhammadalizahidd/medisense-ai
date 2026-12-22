import "server-only";
import { builtInRoles } from "@/lib/permissions/catalogue";
import { ObjectId } from "mongodb";
import { generateJson } from "@/lib/ai/engine";
import { rethrowDisabled } from "@/lib/ai/types";
import { applyRule, mergeRules, type StoredRule } from "@/lib/ask/audit-rules";
import { placeOf, visitKind } from "@/lib/ops-audit/daily";
import { collections } from "../db";
import { invoiceTotals } from "../finance";
import { UserFacingError } from "../http";
import { audit, notify } from "../live";
import type { UserDoc } from "../models";
import { can } from "../permissions";

/**
 * The daily operations audit (spec §7). Each check is a rule over live records, not AI: it finds
 * the records that break an operating standard. A run compares itself with the last one, so every
 * finding is New or Recurring and anything that went away is Resolved. A check that fails doesn't
 * hide the rest: the run is marked Partial and says which check didn't run.
 */

export type Severity = "high" | "medium" | "low";
export type Finding = {
  key: string;
  check: string;
  subject: string;
  detail: string;
  href: string;
  severity: Severity;
  since: string | null;
  /** Who acts on it: a named person, or the team that owns this kind of work. */
  owner?: string;
};
/**
 * A kind of check. Its one number (hours, days or a score) is the setting a rule can change; the
 * name, title and standard are written from that number so they always say what is checked.
 */
export type CheckDef = {
  id: string;
  unit: "hours" | "days" | "score";
  /** The default number, and the range a rule may set. */
  limit: number;
  min: number;
  max: number;
  limitLabel: string;
  name: (n: number) => string;
  hint: (n: number) => string;
  title: (n: number) => string;
  standard: (n: number) => string;
  /** What it looks for, in plain words, for people and for the rule-drafting assistant. */
  what: string;
  run: (now: Date, n: number) => Promise<Omit<Finding, "check">[]>;
};

/** Clinical findings are owned by the clinical lead role, named as the Super Admin named it. */
export const LEAD_OWNER =
  builtInRoles.find((r) => r.slug === "clinical-lead")?.name ?? "Clinical lead";
const DAY = 86_400_000;
const hex = (id: ObjectId) => id.toHexString();
const dayFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const ageDays = (d: Date, now: Date) => Math.floor((now.getTime() - d.getTime()) / DAY);

/** Patient and therapist names, loaded once per run and shared by every check. */
let namesCache: {
  at: number;
  value: Promise<{
    client: Map<string, string>;
    therapist: Map<string, string>;
    usual: Map<string, string>;
  }>;
} | null = null;
function names() {
  if (!namesCache || Date.now() - namesCache.at > 60_000)
    namesCache = { at: Date.now(), value: loadNames() };
  return namesCache.value;
}

async function loadNames() {
  const { clients, therapists } = await collections();
  const [c, t] = await Promise.all([
    clients.find({}, { projection: { name: 1, "needs.id": 1, "needs.location": 1 } }).toArray(),
    therapists.find({}, { projection: { name: 1 } }).toArray(),
  ]);
  const usual = new Map<string, string>();
  for (const x of c)
    for (const n of x.needs ?? []) if (n.location) usual.set(`${hex(x._id)}:${n.id}`, n.location);
  return {
    client: new Map(c.map((x) => [hex(x._id), x.name])),
    therapist: new Map(t.map((x) => [hex(x._id), x.name])),
    usual,
  };
}

/** "Occupational Therapy · Home visit": which therapy and where, for any visit a check lists. */
function kindOfVisit(
  nm: Awaited<ReturnType<typeof names>>,
  a: {
    clientId: ObjectId;
    discipline?: string;
    modality?: string | null;
    needId?: string | null;
    site?: { location?: string } | null;
  },
) {
  const place = placeOf(
    a.modality,
    a.site?.location,
    a.needId ? nm.usual.get(`${hex(a.clientId)}:${a.needId}`) : null,
  );
  return visitKind(a.discipline ?? "Therapy", place);
}

const OPEN_ASSESSMENT = ["Draft", "In Progress", "Awaiting Review"] as const;
const today = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(now);

/** Checks added for the spec's wider coverage: assessments, reviews, timesheets, safety and more. */
const EXTRA_CHECKS: CheckDef[] = [
  {
    id: "assessments-open",
    unit: "days",
    limit: 14,
    min: 1,
    max: 90,
    limitLabel: "Flag after",
    name: () => "Unfinished assessments",
    hint: (n) => `Assessments started over ${n} days ago and still not signed.`,
    title: (n) => `Assessments open for more than ${n} days`,
    standard: (n) => `An assessment is completed and signed within ${n} days of starting it.`,
    what: "Assessments (draft, in progress or awaiting review) open longer than N days. Owner: the assessing therapist.",
    run: async (now, n) => {
      const { assessments } = await collections();
      const nm = await names();
      const list = await assessments
        .find({
          status: { $in: [...OPEN_ASSESSMENT] },
          createdAt: { $lt: new Date(now.getTime() - n * DAY) },
        })
        .limit(2000)
        .toArray();
      return list.map((a) => ({
        key: `assessments-open:${hex(a._id)}`,
        subject: `${nm.client.get(hex(a.clientId)) ?? "Patient"} · ${a.kind} assessment`,
        detail: `${a.discipline}, ${a.status.toLowerCase()} for ${ageDays(a.createdAt, now)} days.`,
        href: `/care/${hex(a.clientId)}`,
        severity:
          ageDays(a.createdAt, now) > Math.max(30, n * 2) ? ("high" as const) : ("medium" as const),
        since: a.createdAt.toISOString(),
        owner: a.therapistName || "Treating therapist",
      }));
    },
  },
  {
    id: "plan-reviews",
    unit: "days",
    limit: 0,
    min: 0,
    max: 90,
    limitLabel: "Days past the review date",
    name: () => "Care plans due for review",
    hint: (n) =>
      n
        ? `Active care plans more than ${n} days past their review date.`
        : "Active care plans past their review date.",
    title: (n) =>
      n ? `Care plan reviews more than ${n} days late` : "Care plan reviews past their review date",
    standard: () => "An active care plan is reviewed on or before its review date.",
    what: "Active care plans whose review date passed more than N days ago (0 = any overdue). Owner: the treating therapist.",
    run: async (now, n) => {
      const { plans } = await collections();
      const nm = await names();
      const day = today(now);
      const list = await plans
        .find({ status: "Active", reviewDate: { $lt: day, $gt: "" } })
        .limit(2000)
        .toArray();
      return list.flatMap((p) => {
        const late = ageDays(new Date(`${p.reviewDate}T00:00:00+10:00`), now);
        if (late <= n) return [];
        return {
          key: `plan-reviews:${hex(p._id)}`,
          subject: nm.client.get(hex(p.clientId)) ?? "Patient",
          detail: `Care plan review was due ${p.reviewDate}, ${late} days ago.`,
          href: `/care/${hex(p.clientId)}`,
          severity: late > 30 ? ("high" as const) : ("medium" as const),
          since: new Date(`${p.reviewDate}T00:00:00+10:00`).toISOString(),
          owner: nm.therapist.get(hex(p.therapistId)) ?? "Treating therapist",
        };
      });
    },
  },
  {
    id: "no-next-visit",
    unit: "days",
    limit: 14,
    min: 1,
    max: 90,
    limitLabel: "Flag after",
    name: () => "No next visit booked",
    hint: (n) => `Patients in care, last seen over ${n} days ago, with nothing booked.`,
    title: (n) => `Patients in care with no visit for ${n} days and none booked`,
    standard: (n) =>
      `A patient in active care has their next visit booked within ${n} days of the last.`,
    what: "Patients in active care whose last completed visit was more than N days ago and who have no upcoming visit booked. Owner: their last therapist.",
    run: async (now, n) => {
      const { clients, appointments } = await collections();
      const nm = await names();
      const active = await clients
        .find({ "needs.status": "assigned", discharged: { $in: [null] } } as never, {
          projection: { name: 1 },
        })
        .toArray();
      const ids = active.map((c) => c._id);
      const visits = await appointments
        .find(
          { clientId: { $in: ids }, start: { $gte: new Date(now.getTime() - 90 * DAY) } },
          {
            projection: {
              clientId: 1,
              therapistId: 1,
              start: 1,
              status: 1,
              discipline: 1,
              modality: 1,
              needId: 1,
              site: 1,
            },
          },
        )
        .toArray();
      return active.flatMap((c) => {
        const mine = visits.filter((v) => v.clientId.equals(c._id));
        const upcoming = mine.some(
          (v) => v.start > now && (v.status === "booked" || v.status === "tentative"),
        );
        if (upcoming) return [];
        const last = mine
          .filter((v) => v.status === "completed")
          .sort((a, b) => b.start.getTime() - a.start.getTime())[0];
        if (!last) return [];
        const gap = ageDays(last.start, now);
        if (gap <= n) return [];
        return [
          {
            key: `no-next-visit:${hex(c._id)}`,
            subject: c.name,
            detail: `Last visit ${dayFmt.format(last.start)} (${kindOfVisit(nm, last)}), ${gap} days ago; nothing booked since.`,
            href: `/care/${hex(c._id)}`,
            severity: gap > n * 2 ? ("high" as const) : ("medium" as const),
            since: last.start.toISOString(),
            owner: nm.therapist.get(hex(last.therapistId)) ?? "Scheduling team",
          },
        ];
      });
    },
  },
  {
    id: "timesheets",
    unit: "days",
    limit: 3,
    min: 1,
    max: 14,
    limitLabel: "Approval within",
    name: () => "Timesheets pending",
    hint: (n) => `Not submitted after the week, or waiting over ${n} days for approval.`,
    title: () => "Timesheets waiting on staff or approval",
    standard: (n) => `Timesheets are submitted after the week ends and approved within ${n} days.`,
    what: "Timesheets submitted but not approved within N days, or still draft/returned 2 days after the week ended. Owner: payroll team or the staff member.",
    run: async (now, n) => {
      const { db } = await collections();
      const list = await db
        .collection<{
          _id: ObjectId;
          ref: string;
          staffName: string;
          week: string;
          status: string;
          submittedAt: Date | null;
        }>("timesheets")
        .find({ status: { $in: ["Draft", "Returned", "Submitted"] } })
        .limit(2000)
        .toArray();
      const weekEnded = (week: string) =>
        new Date(new Date(`${week}T00:00:00+10:00`).getTime() + 7 * DAY);
      return list.flatMap((t): Omit<Finding, "check">[] => {
        if (t.status === "Submitted") {
          if (!t.submittedAt || ageDays(t.submittedAt, now) <= n) return [];
          return [
            {
              key: `timesheets:${hex(t._id)}`,
              subject: `${t.staffName} · week of ${t.week}`,
              detail: `${t.ref} submitted ${ageDays(t.submittedAt, now)} days ago, not yet approved.`,
              href: "/care/hr/timesheets",
              severity: "medium" as const,
              since: t.submittedAt.toISOString(),
              owner: "Payroll team",
            },
          ];
        }
        const ended = weekEnded(t.week);
        if (ageDays(ended, now) <= 2) return [];
        return [
          {
            key: `timesheets:${hex(t._id)}`,
            subject: `${t.staffName} · week of ${t.week}`,
            detail: `${t.ref} is ${t.status === "Returned" ? "returned for changes" : "still a draft"}, ${ageDays(ended, now)} days after the week ended.`,
            href: "/care/hr/timesheets",
            severity: "low" as const,
            since: ended.toISOString(),
            owner: t.staffName,
          },
        ];
      });
    },
  },
  {
    id: "safety",
    unit: "days",
    limit: 30,
    min: 1,
    max: 180,
    limitLabel: "Look back",
    name: () => "Safety concerns",
    hint: (n) => `A safety concern or incident recorded at a visit in the last ${n} days.`,
    title: (n) => `Safety concerns and incidents from visits in the last ${n} days`,
    standard: () =>
      "A safety concern or incident at a visit is escalated and reviewed by a clinical lead.",
    what: "Visits in the last N days with a safety concern, unsafe-to-proceed or incident recorded. Owner: clinical lead.",
    run: async (now, n) => {
      const { db, appointments } = await collections();
      const nm = await names();
      const rows = await db
        .collection<{
          _id: ObjectId;
          ref: string;
          safety: { status: string; detail: string; escalated: boolean };
          incident: { severity: string; detail: string; at: Date; ref: string } | null;
        }>("sessionExt")
        .find({
          $or: [
            { "safety.status": { $in: ["Concern / Precaution", "Unsafe to Proceed"] } },
            { incident: { $ne: null } },
          ],
        })
        .limit(500)
        .toArray();
      const visits = await appointments
        .find(
          { _id: { $in: rows.map((r) => r._id) } },
          { projection: { clientId: 1, therapistId: 1, start: 1 } },
        )
        .toArray();
      return rows.flatMap((r) => {
        const v = visits.find((x) => x._id.equals(r._id));
        if (!v || ageDays(v.start, now) > n) return [];
        const patient = nm.client.get(hex(v.clientId)) ?? "Patient";
        const what = r.incident
          ? `Incident ${r.incident.ref} (${r.incident.severity.toLowerCase()})`
          : `${r.safety.status} recorded`;
        return [
          {
            key: `safety:${hex(r._id)}`,
            subject: `${patient} · ${dayFmt.format(v.start)}`,
            detail: `${what}${r.safety.escalated ? ", escalated" : ", not escalated"}${r.safety.detail ? `: ${r.safety.detail.slice(0, 90)}` : ""}.`,
            href: `/care/${hex(v.clientId)}`,
            severity:
              !r.safety.escalated || r.safety.status === "Unsafe to Proceed"
                ? ("high" as const)
                : ("low" as const),
            since: v.start.toISOString(),
            owner: LEAD_OWNER,
          },
        ];
      });
    },
  },
  {
    id: "caseload",
    unit: "score",
    limit: 80,
    min: 50,
    max: 100,
    limitLabel: "Score at or above",
    name: () => "Therapists At Risk",
    hint: (n) => `Caseload Health score of ${n} or more.`,
    title: (n) => `Therapists with a caseload score of ${n} or more`,
    standard: (n) => `Caseload Health stays below ${n}; above it, work is rebalanced.`,
    what: "Therapists whose Caseload Health score is N or more (80 = At Risk). Owner: clinical lead.",
    run: async (_now, n) => {
      const { therapists } = await collections();
      const list = await therapists
        .find({ active: { $ne: false }, caseloadScore: { $gte: n } })
        .toArray();
      return list.map((t) => ({
        key: `caseload:${hex(t._id)}`,
        subject: t.name,
        detail: `Caseload Health ${t.caseloadScore}${t.caseloadScore >= 80 ? " (At Risk)" : ""}, capacity ${t.capacity}. Review rebalancing.`,
        href: `/care/therapists/${hex(t._id)}`,
        severity: "high" as const,
        since: null,
        owner: LEAD_OWNER,
      }));
    },
  },
  {
    id: "availability",
    unit: "days",
    limit: 60,
    min: 7,
    max: 365,
    limitLabel: "Flag after",
    name: () => "Working hours not confirmed",
    hint: (n) => `The therapist hasn't confirmed their hours in ${n} days.`,
    title: (n) => `Therapist availability not confirmed in ${n} days`,
    standard: (n) => `Each therapist confirms their working hours at least every ${n} days.`,
    what: "Therapists who haven't confirmed their working hours in N days. Owner: the therapist.",
    run: async (now, n) => {
      const { therapists } = await collections();
      const list = await therapists.find({ active: { $ne: false } }).toArray();
      return list
        .filter((t) => !t.availabilityUpdatedAt || ageDays(t.availabilityUpdatedAt, now) > n)
        .map((t) => ({
          key: `availability:${hex(t._id)}`,
          subject: t.name,
          detail: t.availabilityUpdatedAt
            ? `Working hours last confirmed ${ageDays(t.availabilityUpdatedAt, now)} days ago.`
            : "Working hours have never been confirmed in Medisense.",
          href: `/care/therapists/${hex(t._id)}`,
          severity: "low" as const,
          since: t.availabilityUpdatedAt ? t.availabilityUpdatedAt.toISOString() : null,
          owner: t.name,
        }));
    },
  },
];

export const AUDIT_TEMPLATES: CheckDef[] = [
  {
    id: "unsigned-notes",
    unit: "hours",
    limit: 48,
    min: 4,
    max: 336,
    limitLabel: "Flag after",
    name: () => "Notes not signed",
    hint: (n) => `Visit done, but the session note isn't signed after ${n} hours.`,
    title: (n) => `Session notes not signed within ${n} hours`,
    standard: (n) => `Clinical Documentation Timeframes: sign within ${n} hours of the visit.`,
    what: "Completed visits whose session note is missing or unsigned N hours after the visit. Owner: the treating therapist.",
    run: async (now, n) => {
      const { appointments } = await collections();
      const nm = await names();
      const list = await appointments
        .find({
          status: "completed",
          end: {
            $lt: new Date(now.getTime() - n * 3_600_000),
            $gt: new Date(now.getTime() - 60 * DAY),
          },
          $or: [
            { note: null },
            { note: { $exists: false } },
            { "note.signedAt": null },
            { "note.signedAt": { $exists: false } },
          ],
        })
        .limit(2000)
        .toArray();
      return list.map((a) => ({
        key: `unsigned-notes:${hex(a._id)}`,
        subject: `${nm.client.get(hex(a.clientId)) ?? "Patient"} · ${dayFmt.format(a.start)}`,
        detail: `${kindOfVisit(nm, a)} · ${nm.therapist.get(hex(a.therapistId)) ?? "Therapist"}: ${a.note ? "note drafted, not signed" : "no note"}, ${ageDays(a.end, now)} days since the visit.`,
        href: `/care/${hex(a.clientId)}`,
        severity: ageDays(a.end, now) > 7 ? ("high" as const) : ("medium" as const),
        since: a.end.toISOString(),
        owner: nm.therapist.get(hex(a.therapistId)) ?? "Treating therapist",
      }));
    },
  },
  {
    id: "outcome-missing",
    unit: "hours",
    limit: 12,
    min: 1,
    max: 168,
    limitLabel: "Flag after",
    name: () => "Visits not closed",
    hint: (n) =>
      `The visit ended over ${n} hours ago but isn't marked done, cancelled or did not attend.`,
    title: (n) => `Past visits with no outcome after ${n} hours`,
    standard: (n) =>
      `Every visit is marked completed, cancelled, did not attend or incomplete within ${n} hours.`,
    what: "Visits still booked or tentative N hours after they ended (nobody recorded the outcome). Owner: the treating therapist.",
    run: async (now, n) => {
      const { appointments } = await collections();
      const nm = await names();
      const list = await appointments
        .find({
          status: { $in: ["booked", "tentative"] },
          end: {
            $lt: new Date(now.getTime() - n * 3_600_000),
            $gt: new Date(now.getTime() - 60 * DAY),
          },
        })
        .limit(2000)
        .toArray();
      return list.map((a) => ({
        key: `outcome-missing:${hex(a._id)}`,
        subject: `${nm.client.get(hex(a.clientId)) ?? "Patient"} · ${dayFmt.format(a.start)}`,
        detail: `${kindOfVisit(nm, a)} with ${nm.therapist.get(hex(a.therapistId)) ?? "therapist"} (${a.ref ?? "visit"}) is still marked ${a.status}.`,
        href: `/care/schedule`,
        severity: "medium" as const,
        since: a.end.toISOString(),
        owner: nm.therapist.get(hex(a.therapistId)) ?? "Treating therapist",
      }));
    },
  },
  {
    id: "credentials",
    unit: "days",
    limit: 30,
    min: 0,
    max: 180,
    limitLabel: "Warn this many days ahead",
    name: () => "Expiring credentials",
    hint: (n) => `A therapist's registration or check has expired or ends within ${n} days.`,
    title: (n) => `Required registration and checks expired or expiring within ${n} days`,
    standard: () =>
      "A clinician's required registration and checks are current before they take new patients.",
    what: "Required therapist registration and checks that have expired or expire within N days. Owner: HR team.",
    run: async (now, n) => {
      const { therapists } = await collections();
      const list = await therapists.find({ active: { $ne: false } }).toArray();
      const soon = new Date(now.getTime() + n * DAY).toISOString().slice(0, 10);
      const today = now.toISOString().slice(0, 10);
      return list.flatMap((t) =>
        (t.staff?.credentials ?? [])
          .filter((c) => c.required && c.expiry && c.expiry <= soon)
          .map((c) => ({
            key: `credentials:${hex(t._id)}:${c.id}`,
            subject: t.name,
            detail: `${c.name} ${c.expiry < today ? "expired" : "expires"} ${c.expiry}.`,
            href: `/care/therapists/${hex(t._id)}`,
            severity: c.expiry < today ? ("high" as const) : ("low" as const),
            since: null,
            owner: "HR team",
          })),
      );
    },
  },
  {
    id: "waiting-therapist",
    unit: "days",
    limit: 7,
    min: 1,
    max: 60,
    limitLabel: "Flag after",
    name: () => "Waiting for a therapist",
    hint: (n) => `Accepted patients still without a therapist after ${n} days.`,
    title: (n) => `Patients waiting more than ${n} days for a therapist`,
    standard: (n) => `Accepted services are matched to a therapist within ${n} days.`,
    what: "Accepted patients whose service still has no therapist after N days. Owner: intake team.",
    run: async (now, n) => {
      const { clients } = await collections();
      const list = await clients
        .find({ "needs.status": "needs-therapist", discharged: { $in: [null] } } as never)
        .toArray();
      return list
        .filter((c) => ageDays(c.createdAt, now) > n)
        .flatMap((c) =>
          c.needs
            .filter((nd) => nd.status === "needs-therapist")
            .map((nd) => ({
              key: `waiting-therapist:${hex(c._id)}:${nd.id}`,
              subject: c.name,
              detail: `${nd.support} has waited ${ageDays(c.createdAt, now)} days for a therapist.`,
              href: `/care/${hex(c._id)}`,
              severity: ageDays(c.createdAt, now) > n * 3 ? ("high" as const) : ("medium" as const),
              since: c.createdAt.toISOString(),
              owner: "Intake team",
            })),
        );
    },
  },
  {
    id: "referrals-stalled",
    unit: "days",
    limit: 5,
    min: 1,
    max: 60,
    limitLabel: "Flag after",
    name: () => "Stuck referrals",
    hint: (n) => `Referrals that haven't moved to the next step for ${n} days.`,
    title: (n) => `Referrals with no movement for ${n} days`,
    standard: (n) => `Open referrals move to the next step within ${n} days.`,
    what: "Open referrals with no status change for N days. Owner: intake, finance or clinical lead depending on the step.",
    run: async (now, n) => {
      const { referrals } = await collections();
      const list = await referrals
        .find({
          status: {
            $in: [
              "Submitted",
              "Needs Information",
              "Under Admin Review",
              "Clinical Triage",
              "Funding Review",
            ],
          },
          updatedAt: { $lt: new Date(now.getTime() - n * DAY) },
        })
        .limit(2000)
        .toArray();
      return list.map((r) => {
        const p = r.data.participant;
        return {
          key: `referrals-stalled:${hex(r._id)}`,
          subject: `${`${p.firstName} ${p.lastName}`.trim() || r.reference}`,
          detail: `${r.reference} has been ${r.status} for ${ageDays(r.updatedAt, now)} days.`,
          href: `/care/referrals/${hex(r._id)}`,
          severity:
            ageDays(r.updatedAt, now) > Math.max(14, n * 3)
              ? ("high" as const)
              : ("medium" as const),
          since: r.updatedAt.toISOString(),
          owner:
            r.status === "Clinical Triage"
              ? LEAD_OWNER
              : r.status === "Funding Review"
                ? "Finance team"
                : "Intake team",
        };
      });
    },
  },
  {
    id: "invoices-overdue",
    unit: "days",
    limit: 0,
    min: 0,
    max: 120,
    limitLabel: "Days past the due date",
    name: () => "Unpaid invoices",
    hint: (n) =>
      n
        ? `Invoices still owing more than ${n} days after the due date.`
        : "Invoices past their due date.",
    title: (n) =>
      n ? `Invoices more than ${n} days past their due date` : "Invoices past their due date",
    standard: () => "Issued invoices are followed up when the due date passes.",
    what: "Issued or part-paid invoices with a balance more than N days after the due date (0 = any overdue). Owner: finance team.",
    run: async (now, n) => {
      const { invoices } = await collections();
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(
        new Date(now.getTime() - n * DAY),
      );
      const list = await invoices
        .find({ status: { $in: ["Issued", "Part-Paid"] }, dueDate: { $lt: today, $ne: null } })
        .limit(2000)
        .toArray();
      return list
        .map((i) => ({ i, balance: invoiceTotals(i).balance }))
        .filter((x) => x.balance > 0)
        .map(({ i, balance }) => ({
          key: `invoices-overdue:${hex(i._id)}`,
          subject: `${i.number} · ${i.payer}`,
          detail: `$${balance.toFixed(2)} owing, due ${i.dueDate}.`,
          href: `/care/billing/${hex(i._id)}`,
          severity: "low" as const,
          since: i.dueDate ? new Date(`${i.dueDate}T00:00:00+10:00`).toISOString() : null,
          owner: "Finance team",
        }));
    },
  },
  {
    id: "tasks-overdue",
    unit: "hours",
    limit: 0,
    min: 0,
    max: 168,
    limitLabel: "Hours past due",
    name: () => "Late team tasks",
    hint: (n) =>
      n
        ? `Operations tasks more than ${n} hours past their due time.`
        : "Operations tasks past their due time.",
    title: (n) =>
      n ? `Operations tasks more than ${n} hours past due` : "Operations tasks past due",
    standard: () => "Team tasks are done or re-planned by their due time.",
    what: "Open operations tasks past their due time by more than N hours. Owner: the assignee or their team.",
    run: async (now, n) => {
      const { opsTasks } = await collections();
      const list = await opsTasks
        .find({
          status: { $nin: ["Completed", "Cancelled"] },
          dueAt: { $lt: new Date(now.getTime() - n * 3_600_000) },
        })
        .limit(2000)
        .toArray();
      return list.map((t) => ({
        key: `tasks-overdue:${hex(t._id)}`,
        subject: `${t.ref} · ${t.title}`,
        detail: `${t.team} team, ${t.assigneeName ?? "unassigned"}, due ${dayFmt.format(t.dueAt)}.`,
        href: `/care/operations/tasks/${hex(t._id)}`,
        severity:
          t.priority === "Urgent" || t.priority === "High" ? ("high" as const) : ("low" as const),
        since: t.dueAt.toISOString(),
        owner: t.assigneeName ?? `${t.team} team`,
      }));
    },
  },
  ...EXTRA_CHECKS,
];

export type AuditRunDoc = {
  _id: ObjectId;
  startedAt: Date;
  finishedAt: Date;
  trigger: "schedule" | "manual";
  byName: string;
  status: "complete" | "partial" | "failed";
  coverage: { check: string; title: string; ran: boolean; count: number; error: string }[];
  findings: (Finding & { state: "new" | "recurring" })[];
  resolved: Finding[];
  previousRunId: ObjectId | null;
  /** Which set of rules ran, so findings from different rule versions aren't mistaken as new. */
  rulesVersion?: string;
  /** AI's short reading of the run; null when AI was off or the call failed. */
  summary?: AuditSummary | null;
  /** The rules as they were when this run happened: names, settings and linked policies. */
  checks?: AuditCheckInfo[];
};

export type AuditCheckInfo = {
  id: string;
  name: string;
  hint: string;
  title: string;
  standard: string;
  policyId: string | null;
  policyTitle: string | null;
};

export type AuditSummary = {
  headline: string;
  changes: string[];
  actions: { text: string; owner: string; check: string }[];
  at: string;
};

export const AUDIT_RULES_VERSION = "2026-12-05";

async function runsCol() {
  const { db } = await collections();
  return db.collection<AuditRunDoc>("auditRuns");
}

export async function rulesCol() {
  const { db } = await collections();
  return db.collection<StoredRule>("auditRules");
}

/** Every rule with its current settings, including turned-off and removed ones. */
export async function effectiveRules() {
  const docs = await (await rulesCol()).find({}).toArray();
  return mergeRules(AUDIT_TEMPLATES, docs);
}

/** The current title of each linked policy, by policy id. */
export async function policyTitles(ids: readonly (string | null)[]) {
  const want = [...new Set(ids.filter((x): x is string => !!x && /^[a-f0-9]{24}$/.test(x)))];
  const out = new Map<string, string>();
  if (!want.length) return out;
  const { db } = await collections();
  const rows = await db
    .collection<{ policyId: ObjectId; title: string; version: number }>("policyVersions")
    .find(
      { policyId: { $in: want.map((x) => new ObjectId(x)) } },
      { projection: { policyId: 1, title: 1, version: 1 } },
    )
    .sort({ version: -1 })
    .toArray();
  for (const r of rows) if (!out.has(hex(r.policyId))) out.set(hex(r.policyId), r.title);
  return out;
}

export const canReadAudits = (u: UserDoc) =>
  u.role === "admin" && (can(u, "operations.team.operations") || can(u, "reports.read.audit"));

/** Runs every check now. The schedule calls this daily; staff can also press Run now. */
export async function runOperationsAudit(trigger: AuditRunDoc["trigger"], by: UserDoc | null) {
  const col = await runsCol();
  const prev = await col
    .find({ status: { $ne: "failed" } })
    .sort({ startedAt: -1 })
    .limit(1)
    .next();
  const startedAt = new Date();
  const coverage: AuditRunDoc["coverage"] = [];
  const found: Finding[] = [];
  const all = await effectiveRules();
  const rules = all.filter((r) => r.enabled && !r.deleted);
  // Rules run side by side; one that fails is recorded and the others still count.
  const settled = await Promise.allSettled(rules.map((c) => c.template.run(startedAt, c.limit)));
  rules.forEach((c, i) => {
    const r = settled[i];
    if (r?.status === "fulfilled") {
      found.push(...applyRule(c, r.value));
      coverage.push({ check: c.id, title: c.title, ran: true, count: r.value.length, error: "" });
    } else {
      const e = r?.reason;
      coverage.push({
        check: c.id,
        title: c.title,
        ran: false,
        count: 0,
        error: e instanceof Error ? e.message.slice(0, 160) : "Failed",
      });
    }
  });
  const prevKeys = new Set(prev?.findings.map((f) => f.key) ?? []);
  const nowKeys = new Set(found.map((f) => f.key));
  const ranChecks = new Set(coverage.filter((c) => c.ran).map((c) => c.check));
  const doc: AuditRunDoc = {
    _id: new ObjectId(),
    startedAt,
    finishedAt: new Date(),
    trigger,
    byName: by?.name ?? "Daily schedule",
    status: coverage.every((c) => c.ran)
      ? "complete"
      : coverage.some((c) => c.ran)
        ? "partial"
        : "failed",
    coverage,
    findings: found.map((f) => ({ ...f, state: prevKeys.has(f.key) ? "recurring" : "new" })),
    // Only a check that ran can resolve its findings; a failed check keeps them open.
    resolved: (prev?.findings ?? [])
      .filter((f) => !nowKeys.has(f.key) && ranChecks.has(f.check))
      .map(({ state: _s, ...f }) => f),
    previousRunId: prev?._id ?? null,
    rulesVersion:
      all
        .map((r) => r.updatedAt ?? "")
        .sort()
        .at(-1) || AUDIT_RULES_VERSION,
    checks: await (async () => {
      const titles = await policyTitles(rules.map((r) => r.policyId));
      return rules.map((r) => ({
        id: r.id,
        name: r.name,
        hint: r.hint,
        title: r.title,
        standard: r.standard,
        policyId: r.policyId,
        policyTitle: (r.policyId && titles.get(r.policyId)) || null,
      }));
    })(),
  };
  // The page no longer shows a written summary, so a run doesn't wait on a model call for one;
  // summariseAuditRun still writes it on request.
  await col.insertOne(doc);
  if (by) await audit(by, `Ran the operations audit (${doc.findings.length} findings)`, null);
  const fresh = doc.findings.filter((f) => f.state === "new" && f.severity === "high").length;
  if (fresh) {
    const { users } = await collections();
    const leads = await users
      .find({ role: "admin" })
      .project<{ _id: ObjectId; staffRoles?: string[] }>({ _id: 1, staffRoles: 1 })
      .toArray();
    const to = leads
      .filter((l) => (l.staffRoles ?? []).some((r) => /operations|super admin/i.test(r)))
      .map((l) => l._id);
    if (to.length)
      await notify(to, {
        title: `Operations audit: ${fresh} new high-priority finding${fresh === 1 ? "" : "s"}`,
        body: "Open the audit to see what changed since the last run.",
        href: `/care/audits?run=${hex(doc._id)}`,
      });
  }
  return toDto(doc);
}

export type AuditRunDto = {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: AuditRunDoc["trigger"];
  byName: string;
  status: AuditRunDoc["status"];
  coverage: AuditRunDoc["coverage"];
  findings: AuditRunDoc["findings"];
  resolved: Finding[];
  counts: { total: number; new: number; recurring: number; resolved: number; high: number };
  checks: AuditCheckInfo[];
  rulesVersion: string;
  summary: AuditSummary | null;
};

const toDto = (d: AuditRunDoc): AuditRunDto => ({
  id: hex(d._id),
  startedAt: d.startedAt.toISOString(),
  finishedAt: d.finishedAt.toISOString(),
  trigger: d.trigger,
  byName: d.byName,
  status: d.status,
  coverage: d.coverage,
  findings: d.findings,
  resolved: d.resolved,
  counts: {
    total: d.findings.length,
    new: d.findings.filter((f) => f.state === "new").length,
    recurring: d.findings.filter((f) => f.state === "recurring").length,
    resolved: d.resolved.length,
    high: d.findings.filter((f) => f.severity === "high").length,
  },
  checks:
    d.checks ??
    AUDIT_TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name(t.limit),
      hint: t.hint(t.limit),
      title: t.title(t.limit),
      standard: t.standard(t.limit),
      policyId: null,
      policyTitle: null,
    })),
  rulesVersion: d.rulesVersion ?? "2026-12-04",
  summary: d.summary ?? null,
});

/**
 * AI's reading of a run: what changed since the last one and who should act first. It sees only
 * counts, check titles and owners (team or staff names), never patient names or record details.
 */
async function summariseRun(doc: AuditRunDoc, prev: AuditRunDoc | null): Promise<AuditSummary> {
  const per = doc.coverage.map((c) => {
    const mine = doc.findings.filter((f) => f.check === c.check);
    const before = prev?.coverage.find((p) => p.check === c.check)?.count;
    const owners = new Map<string, number>();
    for (const f of mine)
      owners.set(f.owner ?? "Unassigned", (owners.get(f.owner ?? "Unassigned") ?? 0) + 1);
    return {
      check: c.check,
      title: c.title,
      ran: c.ran,
      now: c.count,
      before: before ?? null,
      new: mine.filter((f) => f.state === "new").length,
      high: mine.filter((f) => f.severity === "high").length,
      resolved: doc.resolved.filter((f) => f.check === c.check).length,
      topOwners: [...owners.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([o, n]) => `${o} (${n})`),
    };
  });
  const out = await generateJson("operations-audit-summary", {
    system:
      "You summarise a daily operations audit for a therapy practice's operations lead. Use ONLY the figures given. Be concrete and brief, Australian English, no clinical judgements. headline: one sentence on the overall picture. changes: up to 4 short sentences on what changed since the previous run (new, resolved, rising or falling checks); if there is no previous run, describe the biggest areas instead. actions: up to 4 practical next steps, highest impact first, each naming the owner exactly as given and the check id it relates to. Never invent numbers, names or causes.",
    user: JSON.stringify({ previousRun: Boolean(prev), checks: per }),
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["headline", "changes", "actions"],
      properties: {
        headline: { type: "string" },
        changes: { type: "array", items: { type: "string" } },
        actions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["text", "owner", "check"],
            properties: {
              text: { type: "string" },
              owner: { type: "string" },
              check: { type: "string" },
            },
          },
        },
      },
    } as never,
    schemaName: "audit_summary",
    maxTokens: 700,
  });
  const r = JSON.parse(out.text) as Omit<AuditSummary, "at">;
  const ids = new Set(doc.coverage.map((c) => c.check));
  return {
    headline: String(r.headline ?? "").slice(0, 300),
    changes: (r.changes ?? []).slice(0, 4).map((x) => String(x).slice(0, 240)),
    actions: (r.actions ?? []).slice(0, 4).map((a) => ({
      text: String(a.text).slice(0, 240),
      owner: String(a.owner).slice(0, 80),
      check: ids.has(a.check) ? a.check : "",
    })),
    at: new Date().toISOString(),
  };
}

/** Writes the AI summary for a run that has none (AI was off, or it failed at the time). */
export async function summariseAuditRun(u: UserDoc, runId: string) {
  if (!canReadAudits(u))
    throw new UserFacingError("You don't have access to the operations audit.", 400);
  if (!/^[a-f0-9]{24}$/.test(runId)) throw new UserFacingError("Audit run not found.", 404);
  const col = await runsCol();
  const doc = await col.findOne({ _id: new ObjectId(runId) });
  if (!doc) throw new UserFacingError("Audit run not found.", 404);
  const prev = doc.previousRunId ? await col.findOne({ _id: doc.previousRunId }) : null;
  let summary: AuditSummary;
  try {
    summary = await summariseRun(doc, prev);
  } catch (e) {
    rethrowDisabled(e);
    throw new UserFacingError(
      "The summary couldn't be written. The findings below are unchanged.",
      409,
    );
  }
  await col.updateOne({ _id: doc._id }, { $set: { summary } });
  return summary;
}

export async function auditOverview(u: UserDoc, runId?: string | null) {
  if (!canReadAudits(u))
    throw new UserFacingError("You don't have access to the operations audit.", 400);
  const col = await runsCol();
  const runs = await col
    .find({}, { projection: { findings: 0, resolved: 0 } })
    .sort({ startedAt: -1 })
    .limit(30)
    .toArray();
  const pick =
    runId && /^[a-f0-9]{24}$/.test(runId)
      ? await col.findOne({ _id: new ObjectId(runId) })
      : await col.find({}).sort({ startedAt: -1 }).limit(1).next();
  return {
    run: pick ? toDto(pick) : null,
    history: runs.map((r) => ({
      id: hex(r._id),
      startedAt: r.startedAt.toISOString(),
      status: r.status,
      trigger: r.trigger,
      total: r.coverage.reduce((s, c) => s + c.count, 0),
    })),
  };
}

export async function getAuditRun(u: UserDoc, runId?: string) {
  const o = await auditOverview(u, runId);
  if (!o.run) throw new UserFacingError("No audit has run yet.", 404);
  return o.run;
}
