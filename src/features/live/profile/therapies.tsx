"use client";

import { ArrowRight, CircleDot, Hand, HeartPulse, Home, Plus, Video } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import { useNow, useResource } from "@/lib/live/client";
import { todayInput } from "@/lib/live/time";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import type { ClientDetailDto, NeedDto } from "@/lib/live/types";
import { Chip } from "../unified/bits";
import { StartAssessments, type Base } from "./care-parts";
import { shortDay, weekDay } from "./therapy-bits";
import { AssessmentPanel, PlanPanel } from "./therapy-current";
import { TherapyHistory, type EarlierEpisode, type Version } from "./therapy-history";
import { endedOf, type Treatment } from "./treatments";

/** One service the patient has, with every assessment and plan made under it. */
type Therapy = {
  key: string;
  name: string;
  discipline: string;
  need: NeedDto | null;
  /** Newest first. */
  treatments: Treatment[];
  current: Treatment | null;
  /** Closed episodes with no service of their own any more. */
  earlier: Treatment[][];
};

function therapiesOf(needs: NeedDto[], list: Treatment[]): Therapy[] {
  const ended = endedOf(list);
  const keyOf = (t: Treatment) =>
    t.a?.needId ?? t.plan?.needId ?? t.a?.support ?? t.plan?.support ?? t.key;
  const keys = [...new Set([...needs.map((n) => n.id), ...list.map(keyOf)])];
  const all = keys.map((key): Therapy => {
    const need = needs.find((n) => n.id === key) ?? null;
    const treatments = list.filter((t) => keyOf(t) === key);
    // The running one that holds the plan, else any running one, else the newest.
    const current =
      treatments.find((t) => !ended.has(t.key) && t.plan) ??
      treatments.find((t) => !ended.has(t.key)) ??
      treatments[0] ??
      null;
    const first = treatments[0];
    return {
      key,
      name: need?.support ?? first?.a?.support ?? first?.plan?.support ?? "Therapy",
      discipline: need?.discipline ?? first?.a?.discipline ?? first?.plan?.discipline ?? "",
      need,
      treatments,
      current,
      earlier: [],
    };
  });
  const closed = (t: Therapy) =>
    !t.need && t.treatments.length > 0 && t.treatments.every((x) => ended.has(x.key));
  const kept = all.filter((t) => !closed(t));
  for (const old of all.filter(closed)) {
    const home = kept.find((t) => t.discipline === old.discipline);
    if (home) home.earlier.push(old.treatments);
    else kept.push(old);
  }
  return kept;
}

/** "Mar → Jun 2025", giving the year once when both ends share it. */
function monthSpan(from: string, to: string) {
  const of = (iso: string, year: boolean) => shortDay(iso, year).replace(/^\d+ /, "");
  if (of(from, true) === of(to, true)) return of(from, true);
  const sameYear = of(from, true).slice(-4) === of(to, true).slice(-4);
  return `${of(from, !sameYear)} → ${of(to, true)}`;
}

const shortName = (discipline: string) =>
  discipline === "Occupational Therapy" ? "OT" : discipline.toLowerCase();

/** "Earlier OT episode (Mar 2025 → Jun 2025)", with what it holds. */
function episodeOf(treatments: Treatment[]): EarlierEpisode {
  const dates = treatments
    .flatMap((x) => [x.a?.signedAt ?? x.a?.updatedAt, x.plan?.updatedAt])
    .filter((x): x is string => Boolean(x))
    .sort();
  const from = dates[0];
  const to = dates.at(-1);
  const discipline = treatments[0]?.a?.discipline ?? treatments[0]?.plan?.discipline ?? "";
  const span = from && to ? monthSpan(from, to) : "";
  return {
    label: `Earlier ${shortName(discipline)} episode${span ? ` (${span})` : ""}`,
    span,
    assessments: treatments.flatMap((x) => (x.a?.signedAt ? [x.a] : [])),
    versions: treatments.flatMap((x) =>
      x.plan?.id
        ? [
            {
              id: x.plan.id,
              version: x.plan.version,
              state: x.plan.state,
              signedAt: x.plan.updatedAt,
            },
          ]
        : [],
    ),
  };
}

/** Where a service stands, in a word or two, and how it should look. */
function standingOf(t: Therapy): { text: string; dot: string } {
  const c = t.current;
  if (t.need && t.need.status !== "assigned" && !c)
    return t.need.status === "needs-therapist"
      ? { text: "needs therapist", dot: "bg-over-dot" }
      : { text: "referral waiting", dot: "bg-watch-dot" };
  if (!c) return { text: "to assess", dot: "bg-watch-dot" };
  if (c.a && !c.a.signedAt) return { text: "assessment to sign", dot: "bg-watch-dot" };
  if (c.a?.reviewed) return { text: "reviewed", dot: "bg-healthy-dot" };
  if (!c.plan) return { text: "needs a plan", dot: "bg-watch-dot" };
  return c.plan.state === "Active"
    ? { text: "sessions", dot: "bg-healthy-dot" }
    : { text: `plan ${c.plan.state.toLowerCase()}`, dot: "bg-watch-dot" };
}

export function Therapies({
  p,
  base,
  list,
  assessments,
  me,
  canBook,
  onBook,
  onAddService,
  initial = null,
  onBookReview,
  onDischarge,
}: {
  /** The therapy to open first, when the page was asked for one. */
  initial?: string | null;
  onBookReview: () => void;
  onDischarge: () => void;
  p: ClientDetailDto;
  base: Base;
  list: Treatment[];
  assessments: AssessRow[];
  me: string | undefined;
  canBook: boolean;
  onBook: () => void;
  onAddService: () => void;
}) {
  const office = base === "/care";
  const therapies = therapiesOf(p.needs, list);
  const mine = (t: Therapy) =>
    (t.current?.a?.clinician ?? t.current?.plan?.clinician ?? t.need?.therapistName) === me;
  const [picked, setPicked] = useState<string | null>(initial);
  const t =
    therapies.find((x) => x.key === picked) ??
    therapies.find((x) => x.current && mine(x)) ??
    therapies.find((x) => x.current) ??
    therapies.find(mine) ??
    therapies[0];
  // Services assigned to me that have no assessment yet.
  const toStart =
    office || p.discharged
      ? []
      : p.needs.filter(
          (n) =>
            n.status === "assigned" &&
            (!me || n.therapistName === me) &&
            !assessments.some((x) => x.needId === n.id || x.support === n.support),
        );
  // Admin adds therapies; a therapist only sees them.
  const add = office && !p.discharged && (
    <Button size="sm" variant="secondary" className="ml-auto" onClick={onAddService}>
      <Plus className="size-4" aria-hidden="true" /> Add therapy
    </Button>
  );
  if (!t)
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface px-6 py-10">
        <p className="text-small text-ink-700">
          No therapies yet.{office ? "" : " Admin adds them."}
        </p>
        {add}
      </div>
    );
  return (
    <div className="flex flex-col gap-3.5">
      <StartAssessments clientId={p.id} name={p.name} needs={toStart} />
      <div className="flex flex-wrap items-center gap-2">
        {therapies.map((x) => {
          const s = standingOf(x);
          const on = x.key === t.key;
          return (
            <button
              key={x.key}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(x.key)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-3.5 text-small",
                on
                  ? "border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:bg-sunken",
              )}
            >
              <span aria-hidden="true" className={cn("size-2 flex-none rounded-full", s.dot)} />
              <b className="text-ink-900">{x.name}</b>
              <span className="text-caption text-ink-500">
                · {s.text}
                {office
                  ? ""
                  : x.need && x.need.status !== "assigned"
                    ? ""
                    : mine(x)
                      ? " · yours"
                      : " · view only"}
              </span>
            </button>
          );
        })}
        {add}
      </div>
      <TherapyView
        key={t.key}
        t={t}
        p={p}
        base={base}
        assessments={assessments}
        me={me}
        canBook={canBook}
        onBook={onBook}
        onPick={setPicked}
        onBookReview={onBookReview}
        onDischarge={onDischarge}
      />
    </div>
  );
}

function TherapyView({
  t,
  p,
  base,
  assessments,
  me,
  canBook,
  onBook,
  onPick,
  onBookReview,
  onDischarge,
}: {
  onBookReview: () => void;
  onDischarge: () => void;
  t: Therapy;
  p: ClientDetailDto;
  base: Base;
  assessments: AssessRow[];
  me: string | undefined;
  canBook: boolean;
  onBook: () => void;
  onPick: (key: string) => void;
}) {
  const office = base === "/care";
  const now = useNow() ?? 0;
  const [view, setView] = useState<"current" | "history">("current");
  const a = t.current?.a ?? null;
  const planId = t.current?.plan?.id ?? null;
  const latest = useResource<{ plan: PlanFullDto }>(
    planId ? `/api/care/plans/${planId}` : null,
    (e) => e.type === "care",
  );
  // A drafted next version waits beside the one still being followed; show the one in use.
  const inUse =
    latest.data?.plan.state === "Draft"
      ? latest.data.plan.versions.find((v) =>
          ["Active", "Under Review", "Paused"].includes(v.state),
        )
      : undefined;
  const followed = useResource<{ plan: PlanFullDto }>(
    inUse ? `/api/care/plans/${inUse.id}` : null,
    (e) => e.type === "care",
  );
  const plan = inUse ? (followed.data?.plan ?? null) : (latest.data?.plan ?? null);
  const rows = useResource<{ sessions: PlanSessionRow[] }>(
    plan ? `/api/care/plans/${plan.id}/sessions` : null,
    (e) => e.type === "care",
  );
  const sessions = rows.data?.sessions ?? [];

  const rowsFor = assessments
    .filter((x) => (x.needId ? x.needId === t.key : x.support === t.name))
    .filter((x) => x.status !== "Cancelled")
    .sort((x, y) => (y.signedAt ?? y.updatedAt).localeCompare(x.signedAt ?? x.updatedAt));
  const currentRow = rowsFor.find((x) => x.id === a?.id) ?? rowsFor[0] ?? null;
  const earlierPlans = t.treatments.flatMap((x) =>
    x.plan?.id && x.plan.id !== planId
      ? [
          {
            id: x.plan.id,
            version: x.plan.version,
            state: x.plan.state,
            signedAt: x.plan.updatedAt,
          },
        ]
      : [],
  );
  // Newest signature first, a draft above everything, so each entry's successor is the one above.
  const versions: Version[] = [...(latest.data?.plan.versions ?? []), ...earlierPlans]
    .filter((v, i, all) => all.findIndex((y) => y.id === v.id) === i)
    .sort((x, y) => (y.signedAt ?? "9").localeCompare(x.signedAt ?? "9") || y.version - x.version);

  const Icon = t.discipline === "Occupational Therapy" ? Hand : HeartPulse;
  const where = t.need?.location ?? "";
  const Where = where === "Telehealth" ? Video : Home;
  const since = rowsFor.map((x) => x.signedAt ?? x.updatedAt).sort()[0];
  const therapist = a?.clinician ?? t.current?.plan?.clinician ?? t.need?.therapistName ?? null;
  const href = a ? `${base}/assessments/${a.id}` : null;
  const canAct = !office && therapist === me;
  const planned = plan?.ot.sessions ?? (t.current?.plan?.planned || sessions.length);
  const done = sessions.filter((s) =>
    ["Completed", "Partially Completed"].includes(s.attendance),
  ).length;
  const overdue =
    Boolean(plan?.reviewDate) &&
    (plan?.reviewDate ?? "") < todayInput() &&
    !a?.reviewed &&
    ["Active", "Under Review"].includes(plan?.state ?? "");
  const running = plan
    ? ["Active", "Under Review", "Paused", "Completed"].includes(plan.state)
    : false;
  const steps = [
    {
      label: "Assessment",
      sub: a ? (a.signedAt ? `signed ${shortDay(a.signedAt)}` : a.status.toLowerCase()) : "",
      fill: a?.signedAt ? 100 : a ? 40 : 0,
    },
    {
      label: "Plan",
      sub: plan ? `v${plan.version} ${plan.state.toLowerCase()}` : "",
      fill: running ? 100 : plan ? 40 : 0,
    },
    {
      label: "Sessions",
      sub: planned ? `${done} of ${planned}` : "",
      fill: planned ? Math.min(100, Math.round((done / planned) * 100)) : 0,
    },
    {
      label: "Review",
      sub: a?.reviewed
        ? "signed"
        : overdue
          ? "overdue"
          : plan?.reviewDate
            ? shortDay(plan.reviewDate)
            : "",
      fill: a?.reviewed || overdue ? 100 : 0,
      late: overdue,
    },
    {
      label: "Discharge",
      sub: p.discharged ? shortDay(p.discharged.at) : "",
      fill: p.discharged ? 100 : 0,
    },
  ];
  // An assessment with no plan behind it is a report-only service: three steps, no sessions.
  const assessOnly = Boolean(currentRow) && !planId && !p.discharged;
  const shownSteps = assessOnly
    ? [
        { label: "Assessment visit", sub: "", fill: a ? 100 : 0, late: false },
        {
          label: "Report & sign",
          sub: "",
          fill: a?.signedAt ? 100 : a ? 50 : 0,
          late: false,
        },
        { label: "Closed", sub: "", fill: a?.reviewed || a?.signedAt ? 100 : 0, late: false },
      ]
    : steps;
  const step = shownSteps.findIndex((x) => x.fill < 100);

  // The one thing waiting in this therapy, if any: a session to close off or a note to sign.
  const waiting = sessions.find(
    (s) =>
      Date.parse(s.start) < now &&
      !["Cancelled", "No Show"].includes(s.attendance) &&
      (!["Completed", "Partially Completed"].includes(s.attendance) ||
        !["Signed", "Amended"].includes(s.record)),
  );

  const currentPlan = versions.find((v) => v.id === plan?.id) ?? null;
  const previousPlans = versions.filter((v) => v.id !== plan?.id && v.state !== "Draft");
  const previousAssessments = rowsFor.filter((x) => x.signedAt && x.id !== currentRow?.id);
  const draft = inUse && latest.data ? { version: latest.data.plan.version } : null;
  const earlier = t.earlier.map(episodeOf);

  let body: ReactNode;
  if (view === "history")
    body = (
      <TherapyHistory
        currentAssessment={currentRow}
        previousAssessments={previousAssessments}
        currentPlan={currentPlan}
        previousPlans={previousPlans}
        earlier={earlier}
        support={t.name}
        base={base}
        onShowCurrent={() => setView("current")}
      />
    );
  else
    body = (
      <div className="grid items-stretch gap-3.5 lg:grid-cols-[515fr_645fr]">
        <AssessmentPanel
          row={currentRow}
          others={rowsFor}
          base={base}
          readOnly={!office && !canAct}
        />
        {assessOnly ? (
          <section className="flex flex-col items-center justify-center gap-3 rounded-card border border-border bg-surface px-6 py-10 text-center">
            <CircleDot className="size-8 text-ink-700" aria-hidden="true" />
            <h3 className="text-section font-bold text-ink-900">No plan for this assessment</h3>
            <p className="max-w-md text-small text-ink-500">
              This is an assessment-only service. Its result is a report and a recommendation
              {p.needs.some((n) => n.id !== t.key)
                ? " that can lead to another service on this record."
                : "."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {p.needs
                .filter((n) => n.id !== t.key)
                .slice(0, 1)
                .map((n) => (
                  <Button key={n.id} variant="secondary" size="sm" onClick={() => onPick(n.id)}>
                    Open {n.support}
                  </Button>
                ))}
            </div>
          </section>
        ) : (
          <PlanPanel
            plan={plan}
            sessions={sessions}
            assessmentHref={href}
            canAct={canAct}
            loading={Boolean(planId) && !latest.error}
            draft={draft}
            base={base}
          />
        )}
      </div>
    );

  return (
    <>
      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex size-10 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-section font-bold text-ink-900">
              {t.name}
              {assessOnly ? " · Assessment only" : ""}
            </h2>
            <p className="flex flex-wrap items-center gap-x-1 text-caption text-ink-500">
              {therapist ?? "No therapist yet"}
              {where && (
                <span className="inline-flex items-center gap-1">
                  · <Where className="size-3.5" aria-hidden="true" />
                  {where === "Home" ? "Home visit" : where}
                </span>
              )}
              {t.need?.frequency && <span>· {t.need.frequency.toLowerCase()}</span>}
              {since && <span>· since {weekDay(since)}</span>}
            </p>
          </div>
          {overdue && <Chip tone="over">Plan review overdue · {shortDay(plan?.reviewDate)}</Chip>}
          {!office &&
            (canAct ? <Chip tone="healthy">Yours · you can edit</Chip> : <Chip>View only</Chip>)}
          {canAct && plan && !p.discharged && (
            <Button size="sm" variant="secondary" onClick={onBookReview}>
              Book review
            </Button>
          )}
          {canAct && href && overdue && (
            <ButtonLink href={`${href}?tab=progress`} size="sm" variant="primary">
              Start review
            </ButtonLink>
          )}
          {canBook && !p.discharged && (
            <Button size="sm" variant="secondary" onClick={onBook}>
              Book visit
            </Button>
          )}
          {href && !(canAct && overdue) && (
            <ButtonLink href={href} size="sm" variant={office || canAct ? "primary" : "secondary"}>
              Open
              {assessOnly || (!office && !canAct)
                ? ""
                : t.discipline === "Occupational Therapy"
                  ? " OT care"
                  : " care"}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </ButtonLink>
          )}
        </div>
        <ol
          aria-label="Where this therapy is"
          className={cn("mt-3 grid gap-1.5", assessOnly ? "grid-cols-3 md:w-2/3" : "grid-cols-5")}
        >
          {shownSteps.map((x, i) => (
            <li key={x.label} aria-current={i === step ? "step" : undefined} className="min-w-0">
              <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    x.late ? "bg-watch-dot" : "bg-accent-fill",
                  )}
                  style={{ width: `${x.fill}%` }}
                />
              </span>
              <span
                className={cn(
                  "mt-1 block truncate text-caption",
                  x.late
                    ? "font-bold text-watch"
                    : i === step
                      ? "font-bold text-accent"
                      : "text-ink-700",
                )}
              >
                {x.label}
                {x.sub && <span className="max-sm:hidden"> · {x.sub}</span>}
              </span>
            </li>
          ))}
        </ol>
        {waiting && canAct && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-small text-ink-900">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-watch-dot" />
            {["Completed", "Partially Completed"].includes(waiting.attendance)
              ? `Sign the note for ${shortDay(waiting.start)}`
              : `Close off the session on ${shortDay(waiting.start)}`}
            <Link href={`${base}/sessions/${waiting.id}`} className="font-semibold text-accent">
              Open session
            </Link>
          </p>
        )}
        <div className="mt-3">
          <Segmented
            look="soft"
            label="What to show"
            options={[
              { id: "current", label: "Current" },
              {
                id: "history",
                label: `History ${previousAssessments.length + previousPlans.length}`,
              },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </section>
      {body}
      {canAct && view === "current" && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {t.discipline === "Occupational Therapy" && (
            <ButtonLink href={`/therapist/patients/${p.id}/review`} size="sm" variant="ghost">
              Progress review
            </ButtonLink>
          )}
          {!p.discharged && (
            <Button size="sm" variant="danger" onClick={onDischarge}>
              Discharge
            </Button>
          )}
        </div>
      )}
      {view === "current" &&
        t.earlier.map((list) => {
          const x = list[0];
          if (!x) return null;
          const how = p.discharged ? "discharged" : x.a?.reviewed ? "reviewed" : "closed";
          return (
            <p
              key={x.key}
              className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface px-5 py-3 text-small text-ink-900"
            >
              <Icon className="size-4 text-accent" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b>Earlier {shortName(t.discipline)} episode:</b> {episodeOf(list).span} · {how}
              </span>
              <Link
                href={
                  x.a ? `${base}/assessments/${x.a.id}?tab=report` : `${base}/plans/${x.plan?.id}`
                }
                className="font-semibold text-accent"
              >
                Open (read only) <ArrowRight className="inline size-3.5" aria-hidden="true" />
              </Link>
            </p>
          );
        })}
    </>
  );
}
