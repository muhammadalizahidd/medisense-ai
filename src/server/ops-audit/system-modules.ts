import "server-only";
import type { Document, Filter } from "mongodb";
import type { OpsModule } from "@/lib/ops-audit/operational";
import { getDb } from "../db";

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

type Period = { start: Date; end: Date };
type Window = { now: Period; then: Period; from: string; to: string; bf: string; bt: string };

/**
 * Every part of the system in one pass, so the report leaves nothing out: referrals, patients,
 * visits, notes, assessments, plans, progress reports, funding, billing, staff, tasks and
 * messages. Each part counts what happened in the period (and the period before) and what is
 * still open right now. Read only.
 */
export async function systemModules(
  w: Window,
  visitCounts: {
    now: { visits: number; done: number; cancelled: number; didNotAttend: number };
    then: { visits: number; done: number; cancelled: number; didNotAttend: number };
  },
): Promise<OpsModule[]> {
  const db = await getDb();
  const at = new Date();
  const today = isoDay(new Date(at.getTime() + 10 * 3_600_000));
  const in30 = isoDay(new Date(at.getTime() + 10 * 3_600_000 + 30 * DAY));
  const count = (name: string, filter: Filter<Document>) =>
    db.collection(name).countDocuments(filter);
  /** The same count for the period and the period before. */
  const both = async (name: string, field: string, extra: Filter<Document> = {}) => {
    const [a, b] = await Promise.all(
      [w.now, w.then].map((p) => count(name, { ...extra, [field]: { $gte: p.start, $lt: p.end } })),
    );
    return [a ?? 0, b ?? 0] as const;
  };
  const sumDay = async (name: string, field: string, sum: string, extra: Filter<Document> = {}) => {
    const out = await Promise.all(
      [
        [w.from, w.to],
        [w.bf, w.bt],
      ].map(async ([f, t]) => {
        const r = await db
          .collection(name)
          .aggregate<{ total: number }>([
            { $match: { ...extra, [field]: { $gte: f, $lte: t } } },
            { $group: { _id: null, total: { $sum: `$${sum}` } } },
          ])
          .toArray();
        return Math.round(r[0]?.total ?? 0);
      }),
    );
    return [out[0] ?? 0, out[1] ?? 0] as const;
  };
  const m = (
    label: string,
    pair: readonly [number, number],
    opts: { upIsBad?: boolean; money?: boolean } = {},
  ) => ({
    label,
    now: pair[0],
    then: pair[1],
    ...opts,
  });

  const [
    refNew,
    refAccepted,
    refWaiting,
    refWaitlist,
    patNew,
    patDischarged,
    patActive,
    patNeed,
    notesSigned,
    notesMissing,
    assessNew,
    assessSigned,
    assessOpen,
    plansNew,
    plansApproved,
    plansReviewDue,
    progNew,
    progSigned,
    progOverdue,
    agrSigned,
    agrWaiting,
    fundEnding,
    invIssued,
    paid,
    claimsMade,
    invDisputed,
    billHeld,
    invUnpaid,
    leaveAsked,
    sheetsIn,
    leavePending,
    sheetsWaiting,
    staff,
    tasksNew,
    tasksDone,
    tasksOverdue,
    approvalsWaiting,
    careNew,
    careOverdue,
    msgs,
    calls,
    callsWaiting,
  ] = await Promise.all([
    both("referrals", "createdAt"),
    both("referrals", "history.at", { "history.status": "Accepted" }),
    count("referrals", {
      status: {
        $in: [
          "Submitted",
          "Needs Information",
          "Under Admin Review",
          "Clinical Triage",
          "Funding Review",
        ],
      },
    }),
    count("referrals", { status: "Waitlisted" }),
    both("clients", "createdAt"),
    both("clients", "discharged.at"),
    count("clients", { discharged: { $in: [null] } }),
    count("clients", {
      "needs.status": { $in: ["needs-therapist", "waiting"] },
      discharged: { $in: [null] },
    }),
    both("appointments", "note.signedAt"),
    count("appointments", {
      status: "completed",
      start: { $gte: new Date(at.getTime() - 30 * DAY), $lt: at },
      "note.signedAt": { $in: [null] },
    }),
    both("assessments", "createdAt"),
    both("assessments", "signed.at"),
    count("assessments", { status: { $in: ["Draft", "In Progress", "Awaiting Review"] } }),
    both("plans", "createdAt"),
    both("plans", "approved.at"),
    count("plans", { status: "Active", reviewDate: { $gt: "", $lt: today } }),
    both("clinicalReports", "createdAt"),
    both("clinicalReports", "signed.at"),
    count("clinicalReports", {
      status: { $in: ["Requested", "Draft", "In Review", "Changes Requested"] },
      dueAt: { $lt: at },
    }),
    both("agreements", "updatedAt", { status: "Signed" }),
    count("agreements", {
      status: { $in: ["Issued", "Viewed", "Changes Requested", "Internal Review"] },
    }),
    count("fundingPlans", { status: "Active", end: { $gte: today, $lte: in30 } }),
    both("invoices", "issuedAt"),
    sumDay("payments", "receivedOn", "amount", { status: { $ne: "Reversed" } }),
    both("claims", "createdAt"),
    count("invoices", { status: "Disputed" }),
    count("billables", { status: "Held" }),
    count("invoices", { status: { $in: ["Issued", "Part-Paid"] } }),
    both("leaveRequests", "requestedAt"),
    both("timesheets", "submittedAt"),
    count("leaveRequests", { status: "Pending" }),
    count("timesheets", { status: "Submitted" }),
    db
      .collection("therapists")
      .find({ active: true }, { projection: { "staff.credentials": 1 } })
      .toArray(),
    both("opsTasks", "createdAt"),
    both("opsTasks", "resolution.at"),
    count("opsTasks", { status: { $nin: ["Completed", "Cancelled"] }, dueAt: { $lt: at } }),
    count("opsApprovals", { status: "Pending" }),
    both("careTasks", "createdAt"),
    count("careTasks", {
      status: { $nin: ["Completed", "Cancelled", "Draft"] },
      dueAt: { $lt: at },
    }),
    both("messages", "createdAt"),
    both("telehealth", "endedAt"),
    count("telehealth", { state: "Waiting" }),
  ]);

  let credExpired = 0;
  let credSoon = 0;
  for (const t of staff) {
    const list =
      (t.staff as { credentials?: { expiry?: string }[] } | undefined)?.credentials ?? [];
    for (const cr of list) {
      if (!cr.expiry) continue;
      if (cr.expiry < today) credExpired += 1;
      else if (cr.expiry <= in30) credSoon += 1;
    }
  }

  return [
    {
      id: "referrals",
      name: "Referrals and intake",
      href: "/care/referrals",
      metrics: [m("New referrals", refNew), m("Accepted", refAccepted)],
      open: [
        { label: "Waiting for review", count: refWaiting, level: refWaiting ? "watch" : "calm" },
        { label: "On the waitlist", count: refWaitlist, level: refWaitlist ? "watch" : "calm" },
      ],
    },
    {
      id: "patients",
      name: "Patients",
      href: "/care",
      metrics: [m("New patients", patNew), m("Discharged", patDischarged)],
      open: [
        { label: "Active patients", count: patActive, level: "calm" },
        { label: "Need a therapist", count: patNeed, level: patNeed ? "alert" : "calm" },
      ],
    },
    {
      id: "visits",
      name: "Visits and sessions",
      href: "/care/schedule",
      metrics: [
        m("Visits planned", [visitCounts.now.visits, visitCounts.then.visits]),
        m("Sessions done", [visitCounts.now.done, visitCounts.then.done]),
        m("Cancelled", [visitCounts.now.cancelled, visitCounts.then.cancelled], { upIsBad: true }),
        m("Did not attend", [visitCounts.now.didNotAttend, visitCounts.then.didNotAttend], {
          upIsBad: true,
        }),
      ],
      open: [],
    },
    {
      id: "notes",
      name: "Clinical notes",
      href: "/care/documentation",
      metrics: [m("Notes signed", notesSigned)],
      open: [
        {
          label: "Done visits without a signed note (last 30 days)",
          count: notesMissing,
          level: notesMissing ? "alert" : "calm",
        },
      ],
    },
    {
      id: "assessments",
      name: "Assessments",
      href: "/care/assessments",
      metrics: [m("Started", assessNew), m("Signed", assessSigned)],
      open: [
        { label: "Still in progress", count: assessOpen, level: assessOpen ? "watch" : "calm" },
      ],
    },
    {
      id: "plans",
      name: "Treatment plans",
      href: "/care/plans",
      metrics: [m("New plans", plansNew), m("Approved", plansApproved)],
      open: [
        {
          label: "Review date passed",
          count: plansReviewDue,
          level: plansReviewDue ? "alert" : "calm",
        },
      ],
    },
    {
      id: "progress",
      name: "Progress reports",
      href: "/care/progress",
      metrics: [m("Requested", progNew), m("Signed", progSigned)],
      open: [
        { label: "Past their due date", count: progOverdue, level: progOverdue ? "alert" : "calm" },
      ],
    },
    {
      id: "funding",
      name: "Funding and agreements",
      href: "/care/funding",
      metrics: [m("Agreements signed", agrSigned)],
      open: [
        {
          label: "Agreements waiting to be signed",
          count: agrWaiting,
          level: agrWaiting ? "watch" : "calm",
        },
        {
          label: "Funding plans ending in 30 days",
          count: fundEnding,
          level: fundEnding ? "watch" : "calm",
        },
      ],
    },
    {
      id: "billing",
      name: "Billing and payments",
      href: "/care/billing",
      metrics: [
        m("Invoices sent", invIssued),
        m("Claims made", claimsMade),
        m("Payments received", paid, { money: true }),
      ],
      open: [
        { label: "Invoices not fully paid", count: invUnpaid, level: invUnpaid ? "watch" : "calm" },
        { label: "Disputed invoices", count: invDisputed, level: invDisputed ? "alert" : "calm" },
        { label: "Charges on hold", count: billHeld, level: billHeld ? "watch" : "calm" },
      ],
    },
    {
      id: "staff",
      name: "Staff and HR",
      href: "/care/hr",
      metrics: [m("Leave requests", leaveAsked), m("Timesheets sent in", sheetsIn)],
      open: [
        {
          label: "Leave waiting for a decision",
          count: leavePending,
          level: leavePending ? "watch" : "calm",
        },
        {
          label: "Timesheets waiting for approval",
          count: sheetsWaiting,
          level: sheetsWaiting ? "watch" : "calm",
        },
        {
          label: "Registration and checks expired",
          count: credExpired,
          level: credExpired ? "alert" : "calm",
        },
        {
          label: "Registration and checks ending in 30 days",
          count: credSoon,
          level: credSoon ? "watch" : "calm",
        },
      ],
    },
    {
      id: "tasks",
      name: "Tasks and approvals",
      href: "/care/operations",
      metrics: [
        m("Tasks created", [refSum(tasksNew[0], careNew[0]), refSum(tasksNew[1], careNew[1])]),
        m("Tasks finished", tasksDone),
      ],
      open: [
        {
          label: "Tasks past their due date",
          count: tasksOverdue + careOverdue,
          level: tasksOverdue + careOverdue ? "alert" : "calm",
        },
        {
          label: "Approvals waiting",
          count: approvalsWaiting,
          level: approvalsWaiting ? "watch" : "calm",
        },
      ],
    },
    {
      id: "comms",
      name: "Messages and telehealth",
      href: "/care/messages",
      metrics: [m("Messages sent", msgs), m("Telehealth calls", calls)],
      open: [
        {
          label: "Patients waiting in a call room",
          count: callsWaiting,
          level: callsWaiting ? "alert" : "calm",
        },
      ],
    },
  ];
}

const refSum = (a: number, b: number) => a + b;
