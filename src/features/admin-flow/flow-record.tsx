"use client";

import {
  Bell,
  CalendarCheck,
  CalendarPlus,
  CircleCheck,
  CircleDashed,
  Download,
  Eye,
  FileText,
  FileWarning,
  Lock,
  Mail,
  Send,
  Target,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, useTab } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { firstName, patientOf, therapistOf } from "@/lib/admin-flow/derive";
import { recordRows } from "@/lib/admin-flow/records";
import { clock, dayFromIso, dayRelative, dayShort, dayYear, flowDay } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Patient } from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { FlowProgram, FlowScreen, Initials } from "./ui";

/** A patient's clinical record as admin sees it: status and signed documents, read only. */
export function FlowRecord({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state) => {
        const p = patientOf(state, id);
        if (!p) {
          return (
            <div className="rounded-card border border-dashed border-border-strong p-10 text-center text-ink-700">
              No clinical record for this patient yet.{" "}
              <Link className="text-accent" href="/care/records">
                Back to Clinical records
              </Link>
            </div>
          );
        }
        return <Record state={state} p={p} />;
      }}
    </FlowScreen>
  );
}

type Tab = "assessment" | "plan" | "sessions" | "review";

interface Trail {
  title: string;
  sub: string;
  tone: "healthy" | "available" | "watch" | "neutral";
}

interface SessionRow {
  no: string;
  d: number;
  kind: string;
  where: string;
  attendance: { label: string; tone: string };
  note: { label: string; tone: string };
}

/** Dates written with the starting data stay on the calendar day they had then. */
function firstDates(state: FlowState) {
  const base = dayFromIso(state.startedOn ?? flowDay());
  return {
    base,
    on: (d: number) => dayShort(base + d),
    onYear: (d: number) => dayYear(base + d),
  };
}

/** The full story for the patient the walkthrough follows. Others are built from the workflow. */
function harper(state: FlowState) {
  const { base, on, onYear } = firstDates(state);
  const s6 = state.visits.find((v) => v.patientId === "harper-nguyen" && v.label === "S6");
  const s6Change = state.changes.find(
    (c) => c.visitId === s6?.id && (c.status === "new" || c.status === "waiting"),
  );
  const sessions: SessionRow[] = [
    {
      no: "S1",
      d: base - 57,
      kind: "Session · 60 min",
      where: "Home",
      attendance: att("Attended"),
      note: ok(`Signed ${on(-57)}`),
    },
    {
      no: "S2",
      d: base - 43,
      kind: "Session · 60 min",
      where: "Home",
      attendance: att("Attended"),
      note: ok(`Signed ${on(-42)}`),
    },
    {
      no: "S3",
      d: base - 29,
      kind: "Session · 60 min",
      where: "Home",
      attendance: att("Attended"),
      note: ok(`Signed ${on(-29)}`),
    },
    {
      no: "—",
      d: base - 22,
      kind: "Session",
      where: "Home",
      attendance: { label: "Cancelled by Linh · sick", tone: "bg-sunken text-ink-700" },
      note: { label: "Not counted", tone: "bg-sunken text-ink-700" },
    },
    {
      no: "S4",
      d: base - 15,
      kind: "Session · 60 min",
      where: "Home",
      attendance: att("Attended"),
      note: ok(`Signed ${on(-13)}`),
    },
    {
      no: "S5",
      d: base - 1,
      kind: "Session · 45 min",
      where: "Telehealth",
      attendance: att("Attended"),
      note: {
        label: `Not signed yet · due ${on(1).slice(0, 6)}`,
        tone: "bg-watch-bg text-watch",
      },
    },
  ];
  if (s6) {
    sessions.push({
      no: "S6",
      d: s6.d,
      kind: s6.type,
      where: s6.place,
      attendance: {
        label: s6Change || s6.changeRequested ? "Booked · change requested" : "Booked",
        tone: "bg-available-bg text-available",
      },
      note: { label: "—", tone: "bg-sunken text-ink-500" },
    });
  }
  return {
    assessment: {
      id: "ASM-00412",
      title: "OT initial assessment report · ASM-00412",
      sub: `Assessed ${on(-71)} · signed by Sarah Thompson ${on(-69)} · reviewed by Neil Hensley, clinical lead, ${on(-66)}`,
      status: "Signed · 1 addendum",
      addendum: {
        title: `Addendum · ${on(-44)}`,
        sub: "Goal 2 baseline corrected from 6 s to 4 s · reason: typing error · original kept",
      },
      summary: [
        ["Areas assessed", "Self-care, balance, fine motor"],
        ["Recommendation", "12 sessions, fortnightly"],
        ["Present", "Harper and Linh (mother)"],
        ["Home program", "Weekly · week 9"],
        ["Consent", `Signed by Linh · ${on(-71).slice(4)}`],
        ["Shared with", "Linh (app) · support coordinator"],
      ] as [string, string][],
      trail: [
        {
          title: "Draft created by Sarah",
          sub: `${on(-71)} · 4:05 pm · from the visit`,
          tone: "neutral",
        },
        { title: "Signed by Sarah", sub: `${on(-69)} · 10:12 am`, tone: "healthy" },
        { title: "Plan TP-00198 created", sub: `${on(-69)} · 10:15 am`, tone: "available" },
        {
          title: "Reviewed by Neil Hensley",
          sub: `${on(-66)} · 8:40 am · clinical lead`,
          tone: "healthy",
        },
        {
          title: "Shared with Linh in the app",
          sub: `${on(-66)} · 9:02 am · opened 7:48 pm`,
          tone: "available",
        },
        {
          title: "Emailed to support coordinator",
          sub: `${on(-66)} · 9:05 am · by Jo Marsh`,
          tone: "available",
        },
        {
          title: "Addendum by Sarah",
          sub: `${on(-44)} · 2:20 pm · reason recorded`,
          tone: "watch",
        },
      ] as Trail[],
    },
    plan: {
      id: "TP-00198",
      sub: `Signed by Sarah Thompson ${on(-69)} · agreed with Linh ${on(-69)} · reviewed by Neil Hensley ${on(-66)}`,
      facts: [
        ["Plan dates", `${onYear(-57).slice(4)} → ${onYear(112).slice(4)}`],
        ["Sessions", "12 · fortnightly · 5 used"],
        ["Review", "After session 6"],
        ["Home program", "Weekly · week 9 · 3 of 4 days last week"],
      ] as [string, string][],
      goals: [
        {
          n: "G1",
          goal: "Get dressed for school with less help",
          baseline: "14 min",
          latest: "11 min",
          target: "10 min",
          pct: 75,
        },
        {
          n: "G2",
          goal: "Stand on one leg",
          baseline: "4 s",
          latest: "7 s",
          target: "10 s",
          pct: 50,
        },
        {
          n: "G3",
          goal: "Cut along a line with scissors",
          baseline: "2 of 5",
          latest: "4 of 5",
          target: "5 of 5",
          pct: 67,
        },
      ],
      trail: [
        { title: "Plan signed by Sarah", sub: `${on(-69)} · 10:15 am`, tone: "healthy" },
        {
          title: "Agreed by Linh in the app",
          sub: `${on(-69)} · 6:02 pm`,
          tone: "available",
        },
        { title: "Reviewed by Neil Hensley", sub: `${on(-66)} · 8:42 am`, tone: "healthy" },
        {
          title: "Goals updated from S5",
          sub: `${on(-1)} · 4:50 pm · by Sarah`,
          tone: "neutral",
        },
      ] as Trail[],
    },
    sessions,
    sessionTrail: [
      { title: "S4 note signed by Sarah", sub: `${on(-13)} · 4:12 pm`, tone: "healthy" },
      {
        title: "S5 marked attended",
        sub: `${on(-1)} · 4:47 pm · telehealth`,
        tone: "neutral",
      },
      ...(s6Change
        ? [
            {
              title: "S6 change requested by Linh",
              sub: `${dayShort(s6Change.receivedD)} · ${clock(s6Change.receivedMin)} · ${s6Change.from.via.toLowerCase()}`,
              tone: "available" as const,
            },
          ]
        : []),
    ] as Trail[],
    used: 5,
    total: 12,
    nextD: s6?.d,
    planEnds: base + 112,
    fundingEnds: base + 88,
    unsigned: { label: `S5 note (${on(-1)}) not signed · due ${on(1).slice(0, 6)}` },
    reviewAfter: s6?.d ?? base + 6,
  };
}

const att = (label: string) => ({ label, tone: "bg-healthy-bg text-healthy" });
const ok = (label: string) => ({ label, tone: "bg-healthy-bg text-healthy" });

function Record({ state, p }: { state: FlowState; p: Patient }) {
  const t = therapistOf(state, p.therapistId);
  const tFirst = t ? firstName(t.name) : "the therapist";
  const { on, onYear } = firstDates(state);
  const full = p.id === "harper-nguyen" ? harper(state) : null;
  const assessmentRow = recordRows(state, "assessments").find((r) => r.patientId === p.id);
  const planRow = recordRows(state, "plans").find((r) => r.patientId === p.id);
  const visits = state.visits
    .filter((v) => v.patientId === p.id && v.status !== "offer")
    .sort((a, b) => a.d - b.d || a.start - b.start);
  const done = visits.filter(
    (v) => v.status === "done" || (v.d < 0 && v.status === "booked"),
  ).length;
  const next = visits.find((v) => v.d >= 0 && v.status === "booked");
  const sessionsCount = full ? full.sessions.length : visits.length;
  const [tab, setTab] = useTab(
    [
      { id: "assessment" as Tab, label: "Assessment" },
      { id: "plan" as Tab, label: "Plan and goals" },
      { id: "sessions" as Tab, label: "Sessions", count: sessionsCount },
      { id: "review" as Tab, label: "Review and reports" },
    ],
    "assessment",
  );
  const viewed = useRef(false);
  useEffect(() => {
    // Every admin view of a clinical record is recorded.
    if (viewed.current) return;
    viewed.current = true;
    void act(
      {
        type: "record.action",
        kind: "view",
        patient: p.name,
        record: `Clinical record · ${p.name}`,
        detail: "Admin view · read only",
      },
      { quiet: true },
    );
  }, [p.name]);
  const [sending, setSending] = useState<string | null>(null);
  const reviewHref = `/care/schedule/book?patient=${p.id}${p.therapistId ? `&therapist=${p.therapistId}` : ""}&type=Review&from=record`;
  const steps = full
    ? [
        { label: "Assessment", sub: `Signed ${on(-69)}`, pct: 100 },
        { label: "Treatment plan", sub: "TP-00198 v1 · active", pct: 100 },
        {
          label: "Sessions",
          sub: `${full.used} of ${full.total} done${full.nextD !== undefined ? ` · next ${dayShort(full.nextD)}` : ""}`,
          pct: (full.used / full.total) * 100,
        },
        { label: "Review", sub: "Due after session 6", pct: 0, warn: true },
        { label: "Discharge", sub: "—", pct: 0 },
      ]
    : [
        {
          label: "Assessment",
          sub: assessmentRow?.status ?? "Not yet",
          pct: assessmentRow?.tone === "healthy" ? 100 : assessmentRow ? 50 : 0,
        },
        {
          label: "Treatment plan",
          sub: planRow ? `${planRow.id} · ${planRow.status.toLowerCase()}` : "Not yet",
          pct: planRow?.group === "active" ? 100 : planRow ? 50 : 0,
        },
        {
          label: "Sessions",
          sub: `${done} done${next ? ` · next ${dayShort(next.d)}` : ""}`,
          pct: Math.min(100, done * 10),
        },
        { label: "Review", sub: "—", pct: 0 },
        {
          label: "Discharge",
          sub: p.status === "closed" ? "Closed" : "—",
          pct: p.status === "closed" ? 100 : 0,
        },
      ];
  const log = state.audit
    .filter(
      (e) =>
        e.patient === p.name &&
        e.who !== "" &&
        /Viewed|Downloaded|Sent|Exported|Reminded/.test(e.action),
    )
    .slice(0, 4);
  const extraTrail: Trail[] = log.map((e) => ({
    title: `${e.action} by ${e.who}`,
    sub: `${dayRelative(e.d)} · ${clock(e.min)}${e.details && e.details !== "—" ? ` · ${e.details}` : ""}`,
    tone: e.action === "Sent" ? "available" : "neutral",
  }));
  const openPdf = (record: string) => {
    void act(
      { type: "record.action", kind: "download", patient: p.name, record, detail: "PDF" },
      { quiet: true },
    );
    toast("PDF opened", { detail: `${record} · recorded in the audit log` });
  };

  const actions = (
    <AdminActions
      items={[
        ...(full
          ? [
              {
                icon: CalendarPlus,
                tone: "healthy",
                title: tab === "review" ? "Book the goal review" : "Book the review",
                sub: `${tab === "review" ? "After" : "Due after"} S6 (${dayShort(full.reviewAfter)}) · not booked`,
                action: (
                  <ButtonLink size="sm" variant="primary" href={reviewHref}>
                    Book
                  </ButtonLink>
                ),
              },
            ]
          : next
            ? []
            : [
                {
                  icon: CalendarPlus,
                  tone: "healthy",
                  title: "Book the next visit",
                  sub: "Nothing booked",
                  action: (
                    <ButtonLink
                      size="sm"
                      variant="primary"
                      href={`/care/schedule/book?patient=${p.id}`}
                    >
                      Book
                    </ButtonLink>
                  ),
                },
              ]),
        ...(tab === "review" && full
          ? [
              {
                icon: Send,
                tone: "available",
                title: "Send assessment to GP",
                sub: "Not sent to the GP yet",
                action: (
                  <Button size="sm" onClick={() => setSending("Assessment ASM-00412")}>
                    Send to…
                  </Button>
                ),
              },
              {
                icon: Bell,
                tone: "watch",
                title: `Remind ${tFirst} about the NDIS report`,
                sub: `Due ${on(60)} · reminder set for ${on(46)}`,
                action: <RemindButton p={p} label="Remind now" detail="NDIS progress report due" />,
              },
            ]
          : [
              ...(full
                ? [
                    {
                      icon: Bell,
                      tone: "watch",
                      title: `Remind ${tFirst}`,
                      sub: full.unsigned.label,
                      action: <RemindButton p={p} label="Remind" detail={full.unsigned.label} />,
                    },
                  ]
                : []),
              ...(assessmentRow?.tone === "healthy" || full
                ? [
                    {
                      icon: Send,
                      tone: "available",
                      title: "Send a signed document",
                      sub: full
                        ? "Assessment sent to Linh and coordinator · not to GP"
                        : "Signed documents only",
                      action: (
                        <Button
                          size="sm"
                          onClick={() =>
                            setSending(
                              full
                                ? "Assessment ASM-00412"
                                : (assessmentRow?.id ?? "Signed document"),
                            )
                          }
                        >
                          Send to…
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]),
        {
          icon: Download,
          tone: "neutral",
          title: "Export for audit",
          sub: "Signed documents and audit trail as one file",
          action: (
            <Button
              size="sm"
              onClick={() =>
                void act({
                  type: "record.action",
                  kind: "export",
                  patient: p.name,
                  record: `Clinical record · ${p.name}`,
                  detail: "Signed documents and audit trail",
                })
              }
            >
              Export
            </Button>
          ),
        },
      ]}
      funding={
        full
          ? `${full.used} of ${full.total} sessions used · treatment plan ends ${dayYear(full.planEnds).slice(4)} · NDIS plan ends ${dayYear(full.fundingEnds).slice(4)}`
          : p.dva
            ? `${p.dva.used} of ${p.dva.total} DVA sessions used · referral ends ${dayYear(p.dva.endD).slice(4)}`
            : undefined
      }
    />
  );

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/records" className="font-semibold text-accent">
          Clinical records
        </Link>
        <span className="text-ink-500">
          {" "}
          › {p.name} · {SERVICE_NAME[p.discipline]}
        </span>
      </nav>
      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Initials name={p.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-2 text-h1-compact font-bold text-ink-900">
              {p.name}
              <FlowProgram program={p.program} />
              <span className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                {p.status === "closed" ? "Closed" : planRow || full ? "Plan active" : "Active"}
              </span>
            </h1>
            <p className="mt-1 text-body text-ink-700">
              {p.age} years · {p.suburb} · {SERVICE_NAME[p.discipline]} with{" "}
              {t?.name ?? "no therapist yet"} · Home visits · booking contact {p.contact.name},{" "}
              {p.contact.relation}
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1.5 text-small font-semibold text-ink-900">
            <Eye className="size-4" aria-hidden="true" />
            Admin view · read only
          </span>
        </div>
        <ol className="mt-5 grid gap-4 sm:grid-cols-5">
          {steps.map((s) => (
            <li key={s.label}>
              <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
                <span className="block h-full bg-accent-fill" style={{ width: `${s.pct}%` }} />
              </span>
              <b className="mt-2 block text-small text-ink-900">{s.label}</b>
              <span
                className={cn(
                  "text-small",
                  "warn" in s && s.warn ? "font-semibold text-watch" : "text-ink-500",
                )}
              >
                {s.sub}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <Tabs
        tabs={[
          { id: "assessment", label: "Assessment" },
          { id: "plan", label: "Plan and goals" },
          { id: "sessions", label: "Sessions", count: sessionsCount },
          { id: "review", label: "Review and reports" },
        ]}
        value={tab}
        onChange={setTab}
        label="Record sections"
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          {tab === "assessment" && (
            <>
              <Card
                title="Signed assessment report"
                tag={full?.assessment.status ?? assessmentRow?.status}
              >
                {full ? (
                  <>
                    <DocRow
                      icon={FileText}
                      title={full.assessment.title}
                      sub={full.assessment.sub}
                      action="Open PDF"
                      onOpen={() => openPdf("Assessment ASM-00412")}
                    />
                    <DocRow
                      icon={FileWarning}
                      warn
                      title={full.assessment.addendum.title}
                      sub={full.assessment.addendum.sub}
                      action="Open"
                      onOpen={() => openPdf("Addendum · ASM-00412")}
                    />
                  </>
                ) : assessmentRow?.tone === "healthy" ? (
                  <DocRow
                    icon={FileText}
                    title={`${assessmentRow.title} · ${assessmentRow.id}`}
                    sub={`Signed · ${assessmentRow.signed.replace("\n", " · ")}`}
                    action="Open PDF"
                    onOpen={() => openPdf(`Assessment ${assessmentRow.id}`)}
                  />
                ) : (
                  <p className="text-small text-ink-700">
                    {assessmentRow
                      ? `${assessmentRow.title}: ${assessmentRow.status.toLowerCase()}. Admin sees it once it is signed.`
                      : "No assessment yet."}
                  </p>
                )}
              </Card>
              {full && (
                <Card title="Summary for admin">
                  <Facts rows={full.assessment.summary} />
                </Card>
              )}
              <LockNote>
                Assessment working (items scored, observations, measures) is visible to {tFirst} and
                the clinical lead only.
              </LockNote>
            </>
          )}
          {tab === "plan" && (
            <>
              <Card title="Signed treatment plan" tag={full ? "v1 · Active" : planRow?.status}>
                {full ? (
                  <>
                    <DocRow
                      icon={FileText}
                      title={`Treatment plan · ${full.plan.id} v1`}
                      sub={full.plan.sub}
                      action="Open PDF"
                      onOpen={() => openPdf(`Treatment plan ${full.plan.id}`)}
                    />
                    <Facts rows={full.plan.facts} />
                  </>
                ) : planRow ? (
                  <DocRow
                    icon={FileText}
                    title={`${planRow.title} · ${planRow.id}`}
                    sub={planRow.sub}
                    action="Open PDF"
                    onOpen={() => openPdf(`Treatment plan ${planRow.id}`)}
                  />
                ) : (
                  <p className="text-small text-ink-700">No signed plan yet.</p>
                )}
              </Card>
              {full && (
                <Card
                  title="Goals"
                  right={<b className="text-small text-ink-900">0 of 3 met · all on track</b>}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-160 text-small">
                      <thead>
                        <tr className="text-left label-caps text-ink-700">
                          <th className="py-2 pl-12">Goal</th>
                          <th className="py-2">Baseline</th>
                          <th className="py-2">Latest</th>
                          <th className="py-2">Target</th>
                          <th className="py-2">Progress</th>
                        </tr>
                      </thead>
                      <tbody>
                        {full.plan.goals.map((g) => (
                          <tr key={g.n} className="border-t border-border">
                            <td className="py-3">
                              <span className="flex items-center gap-3">
                                <span className="grid size-9 flex-none place-items-center rounded-full bg-accent-fill text-caption font-bold text-on-accent">
                                  {g.n}
                                </span>
                                <span>
                                  <b className="block text-body text-ink-900">{g.goal}</b>
                                  <span className="text-ink-500">
                                    Target by {onYear(112).slice(4)}
                                  </span>
                                </span>
                              </span>
                            </td>
                            <td className="py-3 text-ink-900">{g.baseline}</td>
                            <td className="py-3">
                              <b className="block text-ink-900">{g.latest}</b>
                              <span className="text-ink-500">{on(-1)}</span>
                            </td>
                            <td className="py-3 text-ink-900">{g.target}</td>
                            <td className="w-44 py-3">
                              <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
                                <span
                                  className="block h-full bg-accent-fill"
                                  style={{ width: `${g.pct}%` }}
                                />
                              </span>
                              <span className="text-caption text-ink-500">
                                {g.pct}% of the way · <span className="text-healthy">on track</span>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-small text-ink-500">
                    All goal targets fall inside the plan dates. A target after the plan end date is
                    blocked at signing.
                  </p>
                </Card>
              )}
              {full && (
                <Card title="Plan versions">
                  <p className="flex items-center gap-2 border-b border-border py-2 text-small text-ink-900">
                    <CircleCheck className="size-4 text-healthy" aria-hidden="true" />
                    <b>v1</b> Signed {on(-69)} · active
                    <button
                      type="button"
                      className="ml-auto cursor-pointer font-semibold text-accent"
                      onClick={() => openPdf("Treatment plan TP-00198 v1")}
                    >
                      Open
                    </button>
                  </p>
                  <p className="flex items-center gap-2 py-2 text-small text-ink-700">
                    <CircleDashed className="size-4 text-ink-500" aria-hidden="true" />A new version
                    (v2) is made by the therapist after the review. The old version is kept.
                  </p>
                </Card>
              )}
              <LockNote>
                How each goal was rated in each session, and the therapist&apos;s reasoning, stay
                with {tFirst} and the clinical lead.
              </LockNote>
            </>
          )}
          {tab === "sessions" && (
            <>
              <Card
                title={full ? "Sessions in plan TP-00198" : "Sessions"}
                right={
                  full ? (
                    <b className="text-small text-ink-900">
                      {full.used} of {full.total} used · {full.total - full.used} left · plan ends{" "}
                      {dayYear(full.planEnds).slice(4)}
                    </b>
                  ) : undefined
                }
              >
                <table className="w-full text-small">
                  <thead>
                    <tr className="text-left label-caps text-ink-700">
                      <th className="py-2">No.</th>
                      <th className="py-2">Date</th>
                      <th className="py-2">Where</th>
                      <th className="py-2">Attendance</th>
                      <th className="py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(full
                      ? full.sessions
                      : visits.map((v, i): SessionRow => ({
                          no: v.label ?? `V${i + 1}`,
                          d: v.d,
                          kind: `${v.type} · ${v.length} min`,
                          where: v.place,
                          attendance:
                            v.status === "cancelled"
                              ? { label: "Cancelled", tone: "bg-sunken text-ink-700" }
                              : v.status === "dna"
                                ? { label: "Did not attend", tone: "bg-over-bg text-over" }
                                : v.d >= 0 && v.status === "booked"
                                  ? {
                                      label: v.changeRequested
                                        ? "Booked · change requested"
                                        : "Booked",
                                      tone: "bg-available-bg text-available",
                                    }
                                  : att("Attended"),
                          note:
                            v.d >= 0 || v.status === "cancelled"
                              ? { label: "—", tone: "bg-sunken text-ink-500" }
                              : v.closedOff
                                ? ok("Signed")
                                : { label: "Not closed off", tone: "bg-watch-bg text-watch" },
                        }))
                    ).map((s) => (
                      <tr key={`${s.no}-${s.d}`} className="border-t border-border">
                        <td className="py-3 font-bold text-ink-900">{s.no}</td>
                        <td className="py-3">
                          <b className="block text-ink-900">{dayShort(s.d)}</b>
                          <span className="text-ink-500">{s.kind}</span>
                        </td>
                        <td className="py-3 text-ink-900">{s.where}</td>
                        <td className="py-3">
                          <span
                            className={cn(
                              "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
                              s.attendance.tone,
                            )}
                          >
                            {s.attendance.label}
                          </span>
                        </td>
                        <td className="py-3">
                          <span
                            className={cn(
                              "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
                              s.note.tone,
                            )}
                          >
                            {s.note.label}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!full && visits.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-ink-500">
                          No sessions yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </Card>
              <LockNote>
                Admin sees that a note exists and when it was signed. The note text, drafts and
                video clips stay with {tFirst} and the clinical lead.
              </LockNote>
            </>
          )}
          {tab === "review" && (
            <>
              <Card title="Reviews">
                {full ? (
                  <>
                    <ListRow
                      icon={Target}
                      title="Goal review after session 6"
                      sub={`After ${dayShort(full.reviewAfter)} · with ${tFirst} · Home`}
                      tag={["Not booked", "bg-watch-bg text-watch"]}
                      action={
                        <ButtonLink size="sm" variant="primary" href={reviewHref}>
                          Book
                        </ButtonLink>
                      }
                    />
                    <ListRow
                      icon={CalendarCheck}
                      title="NDIS plan reassessment"
                      sub={`NDIS plan ends ${dayYear(full.fundingEnds).slice(4)} · progress report needed first`}
                      tag={["Coming up", "bg-available-bg text-available"]}
                    />
                  </>
                ) : (
                  <p className="text-small text-ink-700">No review due.</p>
                )}
              </Card>
              <Card title="Reports and letters">
                {recordRows(state, "reports")
                  .filter((r) => r.patientId === p.id)
                  .map((r) => (
                    <ListRow
                      key={r.id}
                      icon={r.tone === "healthy" ? FileText : FileWarning}
                      title={r.title}
                      sub={r.sub}
                      tag={[
                        r.status,
                        r.tone === "healthy"
                          ? "bg-healthy-bg text-healthy"
                          : r.tone === "watch"
                            ? "bg-watch-bg text-watch"
                            : "bg-sunken text-ink-700",
                      ]}
                      extra={r.shared.replace("\n", " · ")}
                      action={
                        r.tone === "healthy" ? (
                          <Button size="sm" onClick={() => setSending(r.title)}>
                            Send to GP
                          </Button>
                        ) : r.group === "due" ? (
                          <RemindButton p={p} label="Remind" detail={`${r.title}: ${r.sub}`} />
                        ) : undefined
                      }
                    />
                  ))}
                {full && (
                  <ListRow
                    icon={Mail}
                    title="School summary for Term 1"
                    sub="Recommended in the assessment"
                    tag={["Planned", "bg-sunken text-ink-700"]}
                  />
                )}
              </Card>
              <Card title="Discharge">
                <p className="text-small text-ink-700">
                  {p.status === "closed"
                    ? "Discharged."
                    : `Not started. When ${tFirst} discharges ${firstName(p.name)}, the discharge summary appears here with who it was sent to.`}
                </p>
              </Card>
              <LockNote>
                Draft reports are visible to {tFirst} and the clinical lead only. Admin sees a
                report once it is signed.
              </LockNote>
            </>
          )}
        </div>
        <aside className="space-y-4">
          {actions}
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-section text-ink-900">
              {tab === "assessment"
                ? "Audit trail"
                : tab === "plan"
                  ? "Plan audit"
                  : tab === "sessions"
                    ? "Session audit"
                    : "Sent and shared"}
            </h2>
            {tab === "assessment" && full && (
              <p className="text-small text-ink-500">Assessment ASM-00412</p>
            )}
            <Timeline
              items={[
                ...(full
                  ? tab === "assessment"
                    ? full.assessment.trail
                    : tab === "plan"
                      ? full.plan.trail
                      : tab === "sessions"
                        ? full.sessionTrail
                        : full.assessment.trail.filter((x) => /Shared|Emailed/.test(x.title))
                  : []),
                ...extraTrail,
              ]}
            />
            {tab === "assessment" && (
              <>
                <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
                  Who can see what
                </p>
                <Facts
                  single
                  rows={[
                    [`${tFirst} (author)`, "Everything · edits"],
                    ["Neil (clinical lead)", "Everything · reviews"],
                    ["Admin", "Signed documents, status"],
                    [`${firstName(p.contact.name)} (family)`, "Shared reports"],
                  ]}
                />
              </>
            )}
          </section>
        </aside>
      </div>
      {sending && <SendDialog p={p} record={sending} onClose={() => setSending(null)} />}
    </div>
  );
}

function AdminActions({
  items,
  funding,
}: {
  items: { icon: LucideIcon; tone: string; title: string; sub: string; action: ReactNode }[];
  funding?: string;
}) {
  const tile: Record<string, string> = {
    healthy: "bg-healthy-bg text-healthy",
    watch: "bg-watch-bg text-watch",
    available: "bg-available-bg text-available",
    neutral: "bg-sunken text-ink-700",
  };
  return (
    <section className="rounded-card border-2 border-accent-fill bg-surface p-5">
      <h2 className="flex items-center gap-2 text-section text-ink-900">
        <Zap className="size-4 text-accent" aria-hidden="true" />
        Admin actions
      </h2>
      <p className="text-small text-ink-700">Only what applies right now</p>
      <ul className="mt-2 divide-y divide-border">
        {items.map((x) => (
          <li key={x.title} className="flex items-center gap-3 py-3">
            <span
              className={cn(
                "grid size-9 flex-none place-items-center rounded-control",
                tile[x.tone],
              )}
            >
              <x.icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-small">
              <b className="block text-ink-900">{x.title}</b>
              <span className="text-ink-500">{x.sub}</span>
            </span>
            {x.action}
          </li>
        ))}
      </ul>
      {funding && (
        <p className="mt-2 rounded-card bg-sunken px-3 py-2.5 text-small text-ink-700">
          <b className="text-ink-900">Funding:</b> {funding}
        </p>
      )}
    </section>
  );
}

function RemindButton({ p, label, detail }: { p: Patient; label: string; detail: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        await act({
          type: "record.action",
          kind: "remind",
          patient: p.name,
          therapistId: p.therapistId ?? undefined,
          record: `Clinical record · ${p.name}`,
          detail,
        });
        setBusy(false);
      }}
    >
      {label}
    </Button>
  );
}

function SendDialog({ p, record, onClose }: { p: Patient; record: string; onClose: () => void }) {
  const options = [
    `${p.contact.name} · patient app`,
    "Support coordinator · email",
    "GP · secure message",
  ];
  const [to, setTo] = useState<string[]>([options[2] ?? ""]);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={`Send ${record}`}
      description="Only signed documents can be sent. The person, time and record are kept in the audit log."
      onRequestClose={onClose}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!to.length}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await act({
                type: "record.action",
                kind: "send",
                patient: p.name,
                record,
                detail: `To ${to.join(", ")}`,
              });
              setBusy(false);
              if (ok) onClose();
            }}
          >
            Send
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        {options.map((o) => (
          <label
            key={o}
            className={cn(
              "flex cursor-pointer items-center gap-2.5 rounded-card border px-3 py-2.5 text-small font-semibold text-ink-900",
              to.includes(o) ? "border-accent-fill bg-accent-tint/30" : "border-border",
            )}
          >
            <input
              type="checkbox"
              className="size-4 accent-(--color-accent-fill)"
              checked={to.includes(o)}
              onChange={() => setTo(to.includes(o) ? to.filter((x) => x !== o) : [...to, o])}
            />
            {o}
          </label>
        ))}
      </div>
    </Dialog>
  );
}

function Card({
  title,
  tag,
  right,
  children,
}: {
  title: string;
  tag?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="label-caps text-ink-700">{title}</h2>
        {tag && (
          <span className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
            {tag}
          </span>
        )}
        {right}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function DocRow({
  icon: Icon,
  title,
  sub,
  action,
  onOpen,
  warn,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
  action: string;
  onOpen: () => void;
  warn?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-border px-4 py-3">
      <Icon
        className={cn("size-5 flex-none", warn ? "text-watch" : "text-accent")}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 text-small">
        <b className="block text-body text-ink-900">{title}</b>
        <span className="text-ink-500">{sub}</span>
      </span>
      <button
        type="button"
        onClick={onOpen}
        className="cursor-pointer text-small font-semibold text-accent hover:underline"
      >
        {action}
      </button>
    </div>
  );
}

function ListRow({
  icon: Icon,
  title,
  sub,
  tag,
  extra,
  action,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
  tag: [string, string];
  extra?: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid items-center gap-3 border-b border-border py-3 text-small last:border-0 md:grid-cols-[minmax(0,1.6fr)_auto_minmax(0,1fr)_auto]">
      <span className="flex gap-3">
        <Icon className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
        <span>
          <b className="block text-body text-ink-900">{title}</b>
          <span className="text-ink-500">{sub}</span>
        </span>
      </span>
      <span
        className={cn(
          "w-fit rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
          tag[1],
        )}
      >
        {tag[0]}
      </span>
      <span className="text-ink-700">{extra && extra !== "—" ? extra : "—"}</span>
      <span>{action}</span>
    </div>
  );
}

function Facts({ rows, single }: { rows: [string, string][]; single?: boolean }) {
  return (
    <dl className={cn("grid gap-x-8 text-small", !single && "md:grid-cols-2")}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-border py-2.5">
          <dt className="text-ink-500">{k}</dt>
          <dd className="text-right font-semibold text-ink-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Timeline({ items }: { items: Trail[] }) {
  const dot = {
    healthy: "bg-healthy-dot",
    available: "bg-available-dot",
    watch: "bg-watch-dot",
    neutral: "bg-ink-500",
  };
  if (!items.length) return <p className="mt-2 text-small text-ink-500">Nothing yet.</p>;
  return (
    <ol className="mt-3 space-y-3 border-l border-border pl-4">
      {items.map((x, i) => (
        <li key={i} className="relative text-small">
          <span
            className={cn("absolute top-1 -left-[21.5px] size-2.5 rounded-full", dot[x.tone])}
            aria-hidden="true"
          />
          <b className="block text-ink-900">{x.title}</b>
          <span className="text-ink-500">{x.sub}</span>
        </li>
      ))}
    </ol>
  );
}

function LockNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-card border border-dashed border-border-strong px-4 py-3 text-small text-ink-700">
      <Lock className="mt-0.5 size-4 flex-none" aria-hidden="true" />
      {children}
    </p>
  );
}
