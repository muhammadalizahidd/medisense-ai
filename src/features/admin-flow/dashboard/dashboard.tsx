"use client";

import {
  Activity,
  ArrowRight,
  BellRing,
  CalendarCheck,
  CalendarOff,
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  ClockAlert,
  FileClock,
  Funnel,
  Inbox,
  ListTodo,
  MapPin,
  MessageSquareWarning,
  NotebookPen,
  Plane,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Stethoscope,
  Target,
  Thermometer,
  TrendingUp,
  UserPlus,
  Users,
  UserX,
  Video,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { ButtonLink } from "@/components/ui/button";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import { cn } from "@/lib/cn";
import { clinicalWork, recordsHref } from "@/lib/admin-flow/clinical-work";
import {
  headlineNumbers,
  isNarrowed,
  kindCounts,
  listHref,
  needHref,
  needs,
  periodWords,
  programCounts,
  referralFunnel,
  roomFor,
  roomTone,
  settingCounts,
  taskCounts,
  teamToday,
  therapyCounts,
  todayStatus,
  visitsIn,
  weeklyVisits,
  type Change,
  type Filters,
  type Need,
  type NeedId,
  type Opens,
} from "@/lib/admin-flow/dashboard";
import { clock, dayFromIso, dayLong, dayShort, mondayOf, nowMin } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState } from "@/lib/admin-flow/types";
import { usePlansAndAssessments } from "../clinical-lists";
import { FlowScreen } from "../ui";
import { useFlow } from "../use-flow";
import { Gauge, Ring, WeekChart } from "./charts";
import { FigureStrip, type Figure } from "./figure-strip";
import { FilterBar } from "./filter-bar";
import { HeaderSearch } from "./header-search";
import { kindLook, PROGRAM_ORDER, programLook, settingLook, therapyLook } from "./looks";
import { DashboardSkeleton } from "./skeleton";
import { useFilters } from "./use-filters";
import { useOpens } from "./use-opens";

export function AdminDashboard() {
  const { state, error } = useFlow();
  if (!state && !error) return <DashboardSkeleton />;
  return <FlowScreen>{(state) => <Board state={state} />}</FlowScreen>;
}

function Board({ state }: { state: FlowState }) {
  const { filters: f, set } = useFilters();
  const opens = useOpens();
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <PageTitle>Dashboard</PageTitle>
          <p className="mt-1.5 text-body text-ink-500">
            {dayLong(0)} · {clock(nowMin())} · Brisbane
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <HeaderSearch state={state} opens={opens} />
          {opens("/care/intake?who=new") && (
            <ButtonLink href="/care/intake?who=new" className="h-11">
              <Inbox className="size-4" aria-hidden="true" />
              Add referral
            </ButtonLink>
          )}
          {opens("/care/schedule/book") && (
            <ButtonLink href="/care/schedule/book" variant="primary" className="h-11">
              <CalendarPlus className="size-4" aria-hidden="true" />
              Book a visit
            </ButtonLink>
          )}
        </div>
      </header>
      <StatusLine state={state} f={f} opens={opens} />
      <FilterBar state={state} filters={f} set={set} />
      <Strip state={state} f={f} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_25.5rem]">
        <div className="grid gap-4 lg:grid-cols-2">
          <Referrals state={state} f={f} opens={opens} />
          {opens("/care/records") && <ClinicalWork state={state} f={f} />}
          <Weekly state={state} f={f} opens={opens} />
          <Therapies state={state} f={f} />
          <Programs state={state} f={f} />
          <VisitTypes state={state} f={f} />
          <Where state={state} f={f} />
        </div>
        <aside
          aria-label="Today and what needs action"
          className="grid gap-4 md:max-xl:grid-cols-2"
        >
          <Team state={state} f={f} />
          <Attention state={state} f={f} opens={opens} />
          <Tasks state={state} f={f} />
          <Room state={state} f={f} />
        </aside>
      </div>
      <p className="px-1 text-small text-ink-500">
        Filters apply to every chart · every chart opens the list behind it
      </p>
    </div>
  );
}

type Part = { state: FlowState; f: Filters };
type Gated = Part & { opens: Opens };

function Card({
  icon: Icon,
  title,
  sub,
  link,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  sub: ReactNode;
  link?: { href: string; label: string; about: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn("@container rounded-card border border-border bg-surface p-5", className)}
    >
      <div className="mb-4 flex items-center gap-3">
        <span className="inline-flex size-10 flex-none items-center justify-center rounded-control bg-healthy-bg text-accent">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-card font-bold text-ink-900">{title}</h2>
          <p className="text-body text-ink-500">{sub}</p>
        </div>
        {link && (
          <Link
            href={link.href}
            aria-label={link.about}
            className="inline-flex min-h-8 flex-none items-center gap-1 text-body font-semibold text-accent"
          >
            {link.label}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const None = ({ children }: { children: ReactNode }) => (
  <p className="rounded-control border border-dashed border-border-strong px-4 py-8 text-center text-body text-ink-500">
    {children}
  </p>
);

function StatusLine({ state, f, opens }: Gated) {
  const st = todayStatus(state, f, opens);
  const n = st.list.length;
  // "Act today" beside it can still hold something, so the line never claims there is nothing.
  const act = needs(state, f, opens)
    .filter((x) => x.group === "act")
    .reduce((sum, x) => sum + x.items.length, 0);
  const title =
    st.level === "good" && act > 0
      ? `Nothing is urgent · ${act} thing${act === 1 ? "" : "s"} to act on today`
      : st.level === "good"
        ? // Never call the day on track because of queues this person's role hides.
          todayStatus(state, f).level === "good"
          ? "Today is on track · nothing needs you right now"
          : "Nothing in your queues needs you right now"
        : `Today is ${st.level === "mostly" ? "mostly on track" : "behind"} · ${n} thing${n === 1 ? " needs" : "s need"} you before ${st.by}`;
  return (
    <section
      aria-label="Today at a glance"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-select px-5 py-4 text-on-select"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-3.5 flex-none rounded-full ring-4",
          st.level === "good"
            ? "bg-later ring-later/30"
            : st.level === "mostly"
              ? "bg-cat-6 ring-cat-6/30"
              : "bg-late ring-late/30",
        )}
      />
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-section font-bold">{title}</p>
        {st.reasons && <p className="text-body opacity-80">{st.reasons}</p>}
      </div>
      {n > 0 && (
        <Link
          href={listHref(f, { show: "now" })}
          className="inline-flex h-10 items-center rounded-control bg-surface px-4 text-small font-semibold text-ink-900 hover:no-underline hover:opacity-90"
        >
          See what needs you
        </Link>
      )}
    </section>
  );
}

function Delta({ change }: { change: Change }) {
  if (!change) return null;
  if (change.by === 0) return <span className="text-ink-500">Same as {change.than}</span>;
  const up = change.by > 0;
  // More or fewer visits isn't good or bad by itself, so a fall is quiet rather than red.
  return (
    <span className={cn("font-semibold", up ? "text-healthy" : "text-ink-700")}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {up ? "+" : "−"}
      {Math.abs(change.by)} vs {change.than}
    </span>
  );
}

function Strip({ state, f }: Part) {
  const n = headlineNumbers(state, f);
  const progress = (
    <span className="text-ink-500">
      {n.done} done · {n.visits - n.done} to go
    </span>
  );
  const cells: Figure[] = [
    {
      icon: CalendarCheck,
      tile: "bg-cat-1/10 text-cat-1",
      label: "Visits",
      value: n.visits,
      sub: n.visitsChange ? <Delta change={n.visitsChange} /> : progress,
      href: listHref(f, { show: "visits" }),
    },
    {
      icon: ClipboardList,
      tile: "bg-cat-2/10 text-cat-2",
      label: "Assessments",
      value: n.initial + n.review,
      sub: (
        <span className="text-ink-500">
          {n.initial} initial · {n.review} review
        </span>
      ),
      href: listHref(f, { show: "visits", kind: "Assessments" }),
    },
    {
      icon: Activity,
      tile: "bg-cat-4/10 text-cat-4",
      label: "Sessions",
      value: n.sessions,
      sub: n.sessionsChange ? (
        <Delta change={n.sessionsChange} />
      ) : (
        <span className="text-ink-500">
          {n.visits ? Math.round((n.sessions / n.visits) * 100) : 0}% of visits
        </span>
      ),
      href: listHref(f, { show: "visits", kind: "Sessions" }),
    },
    {
      icon: Video,
      tile: "bg-cat-3/10 text-cat-3",
      label: "Telehealth",
      value: n.telehealth,
      sub: <span className="text-ink-500">{n.telehealthShare}% of visits</span>,
      href: listHref({ ...f, setting: ["Telehealth"] }, { show: "visits" }),
    },
    {
      icon: Users,
      tile: "bg-program-workers-bg text-program-workers",
      label: "Patients in care",
      value: n.patients,
      sub:
        n.newPatients > 0 ? (
          <span className="font-semibold text-healthy">
            <span aria-hidden="true">▲</span> +{n.newPatients} this week
          </span>
        ) : (
          <span className="text-ink-500">none new this week</span>
        ),
      href: listHref(f, { show: "patients" }),
    },
    {
      icon: ListTodo,
      tile: "bg-over-bg text-over",
      label: "Tasks due",
      value: n.tasksDue,
      sub:
        n.tasksOverdue > 0 ? (
          <span className="font-semibold text-over">
            <span aria-hidden="true">●</span> {n.tasksOverdue} overdue
          </span>
        ) : (
          <span className="text-ink-500">none overdue</span>
        ),
      href: listHref(f, { show: "tasks", due: "due" }),
    },
  ];
  return <FigureStrip label="Key numbers" figures={cells} />;
}

function Weekly({ state, f, opens }: Gated) {
  const w = weeklyVisits(state, f);
  return (
    <Card
      icon={TrendingUp}
      title="Visits per week"
      sub="Last 8 weeks · all visits and sessions"
      link={
        opens("/care/reports")
          ? { href: "/care/reports", label: "Reports", about: "Open Reports" }
          : undefined
      }
      className="lg:col-span-2"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-body font-medium text-ink-700">
        <span className="flex items-center gap-2">
          <i className="size-3 rounded-sm bg-cat-2" aria-hidden="true" />
          All visits
        </span>
        <span className="flex items-center gap-2">
          <i className="size-3 rounded-sm bg-cat-1" aria-hidden="true" />
          Sessions
        </span>
        <span className="text-ink-500 sm:ml-auto">
          Average {w.average} · this week {w.thisWeek}
          {w.holiday && ", holiday week"}
        </span>
      </div>
      {w.weeks.every((x) => x.visits === 0) ? (
        <div className="mt-4">
          <None>No visits in the last 8 weeks match these filters.</None>
        </div>
      ) : (
        <WeekChart
          weeks={w.weeks.map((x) => ({
            ...x,
            href: listHref(
              { ...f, period: "week", d: x.d === mondayOf(0) ? 0 : x.d },
              { show: "visits" },
            ),
          }))}
        />
      )}
    </Card>
  );
}

function Where({ state, f }: Part) {
  const visits = visitsIn(state, f);
  return (
    <Card icon={MapPin} title="Where" sub={`Visits ${periodWords(f)} by setting`}>
      {visits.length === 0 ? (
        <None>No visits {periodWords(f)} match these filters.</None>
      ) : (
        <Ring
          total={visits.length}
          unit={visits.length === 1 ? "visit" : "visits"}
          parts={settingCounts(visits).map((x) => ({
            ...x,
            look: settingLook[x.key],
            href: listHref({ ...f, setting: [x.key] }, { show: "visits" }),
          }))}
        />
      )}
    </Card>
  );
}

function VisitTypes({ state, f }: Part) {
  const visits = visitsIn(state, f);
  return (
    <Card icon={ClipboardList} title="Visit types" sub={`Visits ${periodWords(f)}`}>
      {visits.length === 0 ? (
        <None>No visits {periodWords(f)} match these filters.</None>
      ) : (
        <Ring
          total={visits.length}
          unit={visits.length === 1 ? "visit" : "visits"}
          parts={kindCounts(visits).map((x) => ({
            ...x,
            look: kindLook[x.key],
            href: listHref(f, { show: "visits", kind: x.key }),
          }))}
        />
      )}
    </Card>
  );
}

const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** One bar cut into its parts; the list or table beneath it names them. */
function SplitBar({ parts }: { parts: { key: string; n: number; bar: string }[] }) {
  return (
    <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-track">
      {parts
        .filter((x) => x.n > 0)
        .map((x) => (
          <span key={x.key} className={cn("min-w-1", x.bar)} style={{ flexGrow: x.n }} />
        ))}
    </div>
  );
}

const breakdownHead = "pb-2 label-caps font-semibold text-ink-500";

function Breakdown({
  noun,
  columns,
  rows,
}: {
  noun: string;
  columns: string[];
  rows: { key: string; name: string; bar: string; href: string; cells: string[] }[];
}) {
  return (
    <table className="mt-4 w-full border-collapse text-body">
      <thead>
        <tr>
          <th className={cn(breakdownHead, "text-left")}>{noun}</th>
          {columns.map((c) => (
            <th key={c} className={cn(breakdownHead, "w-20 text-right")}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-border hover:bg-sunken">
            <th scope="row" className="p-0 text-left font-medium">
              <Link
                href={r.href}
                className="flex min-h-10 items-center gap-2.5 text-ink-900 hover:text-accent"
              >
                <i className={cn("size-2.5 flex-none rounded-full", r.bar)} aria-hidden="true" />
                {r.name}
              </Link>
            </th>
            {r.cells.map((c, i) => (
              <td
                key={columns[i]}
                className={cn(
                  "text-right",
                  i === 0 ? "font-semibold text-ink-900" : "text-ink-700",
                )}
              >
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Therapies({ state, f }: Part) {
  const visits = visitsIn(state, f);
  const rows = therapyCounts(state, visits);
  return (
    <Card
      icon={Stethoscope}
      title="Therapy services"
      sub={`${visits.length} visit${visits.length === 1 ? "" : "s"} ${periodWords(f)}`}
    >
      {rows.length === 0 ? (
        <None>No visits {periodWords(f)} match these filters.</None>
      ) : (
        <>
          <SplitBar parts={rows.map((x) => ({ ...x, bar: therapyLook[x.key].bar }))} />
          <Breakdown
            noun="Service"
            columns={["Visits", "Share"]}
            rows={rows.map(({ key, n }) => ({
              key,
              name: SERVICE_NAME[key],
              bar: therapyLook[key].bar,
              href: listHref({ ...f, therapy: [key] }, { show: "visits" }),
              cells: [String(n), `${share(n, visits.length)}%`],
            }))}
          />
        </>
      )}
    </Card>
  );
}

function Programs({ state, f }: Part) {
  const visits = visitsIn(state, f);
  const all = programCounts(state, f, visits);
  const rows = PROGRAM_ORDER.flatMap((p) => all.find((x) => x.program === p) ?? []);
  const patients = rows.reduce((n, x) => n + x.patients, 0);
  return (
    <Card
      icon={Wallet}
      title="Programs"
      sub={`${patients} patient${patients === 1 ? "" : "s"} in care${f.setting.length ? ", in every setting" : ""}`}
    >
      {rows.length === 0 ? (
        <None>No program matches these filters.</None>
      ) : (
        <>
          <SplitBar
            parts={rows.map((x) => ({
              key: x.program,
              n: x.patients,
              bar: programLook[x.program].bar,
            }))}
          />
          <Breakdown
            noun="Program"
            columns={["Patients", "Share", "Visits"]}
            rows={rows.map((x) => ({
              key: x.program,
              name: x.program,
              bar: programLook[x.program].bar,
              href: listHref({ ...f, program: [x.program] }, { show: "patients" }),
              cells: [String(x.patients), `${share(x.patients, patients)}%`, String(x.visits)],
            }))}
          />
        </>
      )}
    </Card>
  );
}

const NEXT_SHOWN = 3;

/** Treatment plans and assessments being worked on, counted by the Records page's own rules. */
function ClinicalWork({ state, f }: Part) {
  const { lists, error, retry } = usePlansAndAssessments();
  const w = lists ? clinicalWork(state, f, lists) : null;
  const halves = w && [
    {
      id: "plans" as const,
      label: "Active treatment plans",
      n: w.plans.length,
      notes: [
        { n: w.reviewOverdue, label: "review overdue", group: ["review"], late: true },
        { n: w.reviewSoon, label: "review in 14 days", group: ["soon"] },
        { n: w.noPlan, label: "no plan yet", group: ["none"] },
      ],
    },
    {
      id: "assessments" as const,
      label: "Open assessments",
      n: w.assessments.length,
      notes: [
        { n: w.overdue, label: "overdue", group: ["overdue"], late: true },
        { n: w.awaiting, label: "to review or sign", group: ["awaiting"] },
        { n: w.draft, label: "in progress", group: ["draft"] },
      ],
    },
  ];
  return (
    <Card
      icon={Target}
      title="Assessments and treatment plans"
      sub={`In progress now${f.setting.length ? ", in every setting" : ""}`}
      link={{
        href: recordsHref(state, f, "plans"),
        label: "Records",
        about: "Open clinical records",
      }}
    >
      {error ? (
        <ErrorNote message={error} onRetry={retry} />
      ) : !w || !halves ? (
        <Skeleton className="h-72" />
      ) : (
        <>
          <div className="grid gap-x-6 gap-y-5 @sm:grid-cols-2">
            {halves.map((half) => (
              <div key={half.id}>
                <Link
                  href={recordsHref(state, f, half.id)}
                  className="group block hover:no-underline"
                >
                  <b className="block text-kpi font-bold text-ink-900 group-hover:text-accent">
                    {half.n}
                  </b>
                  <span className="block text-body font-medium text-ink-700">{half.label}</span>
                </Link>
                <ul className="mt-2 border-t border-border">
                  {half.notes.map((x) => (
                    <li key={x.label} className="border-b border-border">
                      <Link
                        href={recordsHref(state, f, half.id, x.group)}
                        className="flex min-h-9 items-center justify-between gap-2 text-small text-ink-700 hover:bg-sunken hover:no-underline"
                      >
                        <span className="first-letter:uppercase">{x.label}</span>
                        <b className={x.late && x.n > 0 ? "text-over" : "text-ink-900"}>{x.n}</b>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <h3 className="mt-5 label-caps text-ink-500">Due next</h3>
          {w.next.length === 0 ? (
            <p className="mt-1.5 text-small text-ink-500">Nothing is due in the next 14 days.</p>
          ) : (
            <ul className="mt-1 divide-y divide-border">
              {w.next.slice(0, NEXT_SHOWN).map((r) => (
                <li key={r.id}>
                  <Link
                    href={r.href ?? "/care/records"}
                    className="flex min-h-12 items-center gap-3 py-1.5 hover:bg-sunken hover:no-underline"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-ink-900">
                        {r.patient}
                      </span>
                      <span className="block truncate text-small text-ink-500">
                        {[r.title, r.therapist].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "flex-none text-small font-semibold",
                        r.tone === "over" ? "text-over" : "text-ink-700",
                      )}
                    >
                      {r.tone === "over"
                        ? "Overdue"
                        : r.group === "soon"
                          ? `Review ${dayShort(dayFromIso(r.at.slice(0, 10)))}`
                          : r.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

const stepLook = ["bg-cat-2", "bg-cat-soft", "bg-cat-4", "bg-cat-1"];

function Referrals({ state, f, opens }: Gated) {
  const r = referralFunnel(state, f);
  const most = Math.max(1, r.steps[0]?.n ?? 0);
  const waiting = [
    { n: r.review, label: "review", stage: "needs-review" },
    { n: r.info, label: "need info", stage: "needs-info" },
    { n: r.toMatch, label: "to match", stage: "ready" },
    { n: r.offers, label: r.offers === 1 ? "offer" : "offers", stage: "matched" },
  ];
  return (
    <Card
      icon={Funnel}
      title="Referrals"
      sub={`Last 30 days${r.daysToVisit === null ? "" : ` · ${r.daysToVisit} business days to first visit`}`}
      link={{
        href: opens("/care/intake") ? "/care/intake" : listHref(f, { show: "referrals" }),
        label: "Referrals",
        about: "Open Referrals",
      }}
      className="flex flex-col"
    >
      <ul className="flex flex-1 flex-col justify-between gap-2.5">
        {r.steps.map((step, i) => (
          <li key={step.stage} className="flex max-h-16 flex-1">
            <Link
              href={listHref(f, { show: "referrals", stage: step.stage })}
              className="flex flex-1 items-center gap-3 rounded-control hover:bg-sunken hover:no-underline"
            >
              <span className="w-20 flex-none text-body font-semibold text-ink-900">
                {step.label}
              </span>
              <span className="h-full min-h-7 flex-1 overflow-hidden rounded-control bg-track">
                <span
                  className={cn("block h-full rounded-control", stepLook[i])}
                  style={{ width: `${(step.n / most) * 100}%` }}
                />
              </span>
              <b className="w-7 flex-none text-right text-section font-bold text-ink-900">
                {step.n}
              </b>
            </Link>
          </li>
        ))}
      </ul>
      <ul className="mt-4 grid grid-cols-2 gap-2 @md:flex">
        {waiting.map((x) => (
          <li key={x.stage} className="flex-auto">
            <Link
              href={
                isNarrowed(f) || !opens("/care/intake")
                  ? listHref(f, { show: "referrals", open: x.stage })
                  : x.stage === "matched"
                    ? listHref(f, { show: "need", id: "offers" })
                    : x.stage === "ready"
                      ? "/care/intake/matching?stage=ready"
                      : `/care/intake?stage=${x.stage}`
              }
              className="block rounded-control border border-border bg-sunken px-3 py-2 text-small whitespace-nowrap text-ink-700 hover:no-underline hover:shadow-lift"
            >
              <b className="text-section font-bold text-ink-900">{x.n}</b> {x.label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const roomCell = {
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
};

function Room({ state, f }: Part) {
  const r = roomFor(state, f);
  return (
    <Card
      icon={UserPlus}
      title="Room for new patients"
      sub={`Places free · ${r.total} in total`}
      link={{
        href: listHref(f, { show: "room" }),
        label: "Therapists",
        about: "Free places for each therapist",
      }}
    >
      {r.rows.length === 0 ? (
        <None>No therapist matches these filters.</None>
      ) : (
        <table className="w-full border-separate border-spacing-x-1.5 border-spacing-y-1">
          <thead>
            <tr>
              <th className="text-left">
                <span className="sr-only">Therapy</span>
              </th>
              {r.areas.map((a) => (
                <th key={a} className="w-18 pb-1 text-center label-caps text-ink-500 2xl:w-22">
                  {a}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.rows.map((row) => {
              const Icon = therapyLook[row.discipline].icon;
              return (
                <tr key={row.discipline}>
                  <th scope="row" className="text-left text-body font-semibold text-ink-900">
                    <span className="flex items-center gap-2.5">
                      <Icon className="size-4.5 text-ink-500" aria-hidden="true" />
                      {row.discipline}
                    </span>
                  </th>
                  {row.cells.map((c) => (
                    <td key={c.area} className="p-0">
                      {c.team === 0 ? (
                        <span
                          title={`No ${SERVICE_NAME[row.discipline]} therapist in Brisbane ${c.area}`}
                          className="flex h-8 items-center justify-center rounded-control bg-sunken text-small text-ink-500"
                        >
                          None
                        </span>
                      ) : (
                        <Link
                          href={listHref(
                            { ...f, therapy: [row.discipline], region: [c.area] },
                            { show: "room" },
                          )}
                          aria-label={`${SERVICE_NAME[row.discipline]}, Brisbane ${c.area}: ${c.n} places free`}
                          className={cn(
                            "flex h-8 items-center justify-center rounded-control text-body font-bold hover:no-underline hover:shadow-lift",
                            roomCell[roomTone(c.n)],
                          )}
                        >
                          {c.n}
                        </Link>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Team({ state, f }: Part) {
  const t = teamToday(state, f);
  const away = [
    { n: t.off, label: "day off", icon: CalendarOff, tone: "text-ink-500", id: "off" },
    { n: t.leave, label: "on leave", icon: Plane, tone: "text-cat-3", id: "leave" },
    { n: t.unwell, label: "unwell", icon: Thermometer, tone: "text-over", id: "unwell" },
    {
      n: t.blocked,
      label: "can't be booked",
      icon: ShieldAlert,
      tone: "text-watch",
      id: "blocked",
    },
  ];
  return (
    <Card
      icon={Users}
      title="Team today"
      sub={dayShort(0)}
      link={{
        href: listHref(f, { show: "team" }),
        label: "All",
        about: "Everyone in the team today",
      }}
    >
      <Link
        href={listHref(f, { show: "team", state: "working" })}
        aria-label={`${t.working} of ${t.total} therapists working. Open the list`}
        className="block hover:no-underline"
      >
        <Gauge value={t.working} total={t.total} />
      </Link>
      <ul className="mt-4 grid grid-cols-2 gap-2">
        {away.map((x) => (
          <li key={x.id}>
            <Link
              href={listHref(f, { show: "team", state: x.id })}
              className="flex items-center gap-2 rounded-control bg-sunken px-2.5 py-2.5 text-small font-medium text-ink-900 hover:no-underline hover:shadow-lift 2xl:px-3 2xl:text-body"
            >
              <x.icon className={cn("size-4 flex-none", x.tone)} aria-hidden="true" />
              <span>
                {x.n} {x.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const needIcon: Record<NeedId, LucideIcon> = {
  incidents: ShieldAlert,
  unwell: Thermometer,
  "not-started": ClockAlert,
  texts: MessageSquareWarning,
  expired: ShieldX,
  notes: NotebookPen,
  reports: FileClock,
  leave: CalendarOff,
  documents: ShieldCheck,
  offers: Send,
};
const needGroups: { id: Need["group"]; label: string; text: string; dot: string; tile: string }[] =
  [
    {
      id: "act",
      label: "Act today",
      text: "text-over",
      dot: "bg-over-dot",
      tile: "bg-over-bg text-over",
    },
    {
      id: "late",
      label: "Late",
      text: "text-watch",
      dot: "bg-watch-dot",
      tile: "bg-watch-bg text-watch",
    },
    {
      id: "waiting",
      label: "Waiting on someone",
      text: "text-available",
      dot: "bg-available-dot",
      tile: "bg-available-bg text-available",
    },
  ];

function Attention({ state, f, opens }: Gated) {
  const all = needs(state, f, opens);
  return (
    <Card
      icon={BellRing}
      title="Needs attention"
      sub="Tap a row to open it"
      link={
        opens("/care/operations")
          ? { href: "/care/operations", label: "All", about: "Open Work and approvals" }
          : undefined
      }
      className="md:max-xl:row-span-2"
    >
      <div className="space-y-3">
        {needGroups.map((g) => {
          const rows = all.filter((n) => n.group === g.id);
          const open = rows.filter((n) => n.items.length > 0);
          return (
            <div key={g.id}>
              <h3 className={cn("flex items-center gap-2.5 text-body font-bold", g.text)}>
                <i className={cn("size-2.5 rounded-full", g.dot)} aria-hidden="true" />
                <span className="flex-1 uppercase">{g.label}</span>
                <span className="text-section">{rows.reduce((n, r) => n + r.items.length, 0)}</span>
              </h3>
              {open.length === 0 ? (
                <p className="py-2.5 text-body text-ink-500">Nothing for you here.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {open.map((n) => {
                    const Icon = needIcon[n.id];
                    return (
                      <li key={n.id}>
                        <Link
                          href={needHref(n, f)}
                          className="flex min-h-12 items-center gap-3 py-1.5 hover:bg-sunken hover:no-underline"
                        >
                          <span
                            className={cn(
                              "inline-flex size-9 flex-none items-center justify-center rounded-control",
                              g.tile,
                            )}
                          >
                            <Icon className="size-4.5" aria-hidden="true" />
                          </span>
                          <span className="flex-1 text-body font-medium text-ink-900">
                            {n.label}
                          </span>
                          <b className={cn("text-section font-bold", g.text)}>{n.items.length}</b>
                          <ChevronRight className="size-4 text-ink-400" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Tasks({ state, f }: Part) {
  const t = taskCounts(state, f);
  const parts = [
    { id: "overdue", label: "Overdue", n: t.overdue, tone: "bg-late" },
    { id: "today", label: "Today", n: t.today, tone: "bg-cat-6" },
    { id: "later", label: "Later", n: t.later, tone: "bg-later" },
  ];
  return (
    <Card
      icon={ListTodo}
      title="Tasks this week"
      sub={`${t.open} open`}
      link={{ href: listHref(f, { show: "tasks" }), label: "All", about: "All open tasks" }}
    >
      {t.open === 0 ? (
        <None>No open tasks match these filters.</None>
      ) : (
        <>
          <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {parts
              .filter((p) => p.n > 0)
              .map((p) => (
                <span key={p.id} className={p.tone} style={{ flexGrow: p.n, flexBasis: 0 }} />
              ))}
          </div>
          <ul className="mt-3 flex flex-wrap justify-between gap-2">
            {parts.map((p) => (
              <li key={p.id}>
                <Link
                  href={listHref(f, { show: "tasks", due: p.id })}
                  className="flex items-center gap-2 text-body font-medium text-ink-700"
                >
                  <i className={cn("size-3 rounded-sm", p.tone)} aria-hidden="true" />
                  {p.label} <b className="text-ink-900">{p.n}</b>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {t.noOwner > 0 && (
        <Link
          href={listHref(f, { show: "tasks", due: "none" })}
          className="mt-3 flex items-center gap-2.5 rounded-control bg-watch-bg px-3.5 py-2.5 text-body font-semibold text-watch hover:no-underline"
        >
          <UserX className="size-4 flex-none" aria-hidden="true" />
          <span className="flex-1">
            {t.noOwner} task{t.noOwner === 1 ? " has" : "s have"} no owner
          </span>
          <span className="underline">Assign</span>
        </Link>
      )}
    </Card>
  );
}
