"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Download,
  FileDown,
  ClipboardList,
  FileSignature,
  HeartPulse,
  Hourglass,
  Inbox,
  NotebookPen,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  UserPlus,
  UserRoundSearch,
  UserX,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { StackedColumns } from "@/components/charts/stacked-columns";
import { colour as chartColour } from "@/components/charts/chart-kit";
import { Button, buttonClasses } from "@/components/ui/button";
import { Tabs, useTab, type TabDef } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import type { Place } from "@/lib/ops-audit/daily";
import type { OperationalReport as Report, OpsModule } from "@/lib/ops-audit/operational";
import { DateRangePicker } from "../live/date-range-picker";
import { PatientLists, VisitCharts } from "./audit-sections";
import { IconTile } from "./bits";
import { MODULE_LOOK, type Range } from "./compare-modal";
import {
  Attention,
  NewPatients,
  Pill,
  SessionsList,
  Skeleton,
  TherapistTable,
  TherapyTable,
  TopTherapies,
  TopTherapists,
  Waiting,
  quickPeriods,
} from "./operational-report";
import { VisitsDialog } from "./visits-dialog";

/*
 * System stats audit: every number in Medisense for the days picked, section by section, with what
 * is waiting right now at the end of each. No comparison here; that is the System comparison page.
 */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const money = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});
const brisbaneDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" });
const brisbaneHour = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  hour: "numeric",
  hourCycle: "h23",
});
const shortDay = new Intl.DateTimeFormat("en-AU", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/* ----------------------------------------------------------------------------------------------
 * Coloured stat tiles.
 * -------------------------------------------------------------------------------------------- */

type Tone =
  "accent" | "healthy" | "over" | "watch" | "available" | "teal" | "violet" | "blue" | "orange";

const TONE: Record<Tone, { card: string; icon: string; text: string; bar: string }> = {
  accent: {
    card: "bg-accent-tint border-accent-fill/20",
    icon: "bg-surface text-accent",
    text: "text-accent",
    bar: "bg-accent-fill",
  },
  healthy: {
    card: "bg-healthy-bg border-healthy/20",
    icon: "bg-surface text-healthy",
    text: "text-healthy",
    bar: "bg-healthy-dot",
  },
  over: {
    card: "bg-over-bg border-over/20",
    icon: "bg-surface text-over",
    text: "text-over",
    bar: "bg-over-dot",
  },
  watch: {
    card: "bg-watch-bg border-watch/20",
    icon: "bg-surface text-watch",
    text: "text-watch",
    bar: "bg-watch-dot",
  },
  available: {
    card: "bg-available-bg border-available/20",
    icon: "bg-surface text-available",
    text: "text-available",
    bar: "bg-available-dot",
  },
  teal: {
    card: "bg-kind-teal/10 border-kind-teal/20",
    icon: "bg-surface text-kind-teal",
    text: "text-kind-teal",
    bar: "bg-kind-teal",
  },
  violet: {
    card: "bg-kind-violet/10 border-kind-violet/20",
    icon: "bg-surface text-kind-violet",
    text: "text-kind-violet",
    bar: "bg-kind-violet",
  },
  blue: {
    card: "bg-kind-blue/10 border-kind-blue/20",
    icon: "bg-surface text-kind-blue",
    text: "text-kind-blue",
    bar: "bg-kind-blue",
  },
  orange: {
    card: "bg-kind-orange/10 border-kind-orange/20",
    icon: "bg-surface text-kind-orange",
    text: "text-kind-orange",
    bar: "bg-kind-orange",
  },
};

type Stat = {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: Tone;
  caption: string;
  money?: boolean;
};

function StatTile({ stat }: { stat: Stat }) {
  const t = TONE[stat.tone];
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-card border p-4 transition-shadow duration-(--duration-fast) hover:shadow-lift",
        t.card,
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-small font-semibold text-ink-900" title={stat.label}>
          {stat.label}
        </span>
        <IconTile icon={stat.icon} tone={t.icon} size="sm" />
      </span>
      <span className={cn("type-display text-h1-compact leading-none tabular-nums", t.text)}>
        {stat.money ? money.format(stat.value) : stat.value}
      </span>
      <span className="text-caption text-ink-700">{stat.caption}</span>
    </div>
  );
}

function StatRow({ stats }: { stats: Stat[] }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 md:grid-cols-3",
        stats.length >= 6
          ? "xl:grid-cols-6"
          : stats.length === 5
            ? "xl:grid-cols-5"
            : "xl:grid-cols-4",
      )}
    >
      {stats.map((s) => (
        <StatTile key={s.label} stat={s} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------
 * A numbered section with its own header and "waiting right now" footer.
 * -------------------------------------------------------------------------------------------- */

type SectionId = "visits" | "patients" | "sessions" | "assessments" | "money" | "team" | "audit";

const SECTION_LOOK: Record<SectionId, { title: string; icon: LucideIcon; tone: string }> = {
  visits: { title: "Visits", icon: CalendarCheck, tone: "bg-accent-tint text-accent" },
  patients: { title: "Patients", icon: HeartPulse, tone: "bg-kind-violet/12 text-kind-violet" },
  sessions: {
    title: "Sessions and notes",
    icon: CheckCircle2,
    tone: "bg-healthy-bg text-healthy",
  },
  assessments: {
    title: "Assessments and plans",
    icon: ClipboardList,
    tone: "bg-kind-blue/12 text-kind-blue",
  },
  money: { title: "Funding and billing", icon: Wallet, tone: "bg-watch-bg text-watch" },
  team: { title: "Staff, tasks and messages", icon: Users, tone: "bg-kind-teal/12 text-kind-teal" },
  audit: { title: "Needs action now", icon: ShieldAlert, tone: "bg-over-bg text-over" },
};
const SECTION_ORDER: SectionId[] = [
  "visits",
  "patients",
  "sessions",
  "assessments",
  "money",
  "team",
  "audit",
];

function Section({
  id,
  hint,
  action,
  children,
}: {
  id: SectionId;
  hint: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const look = SECTION_LOOK[id];
  const n = SECTION_ORDER.indexOf(id) + 1;
  return (
    <section
      id={`stats-${id}`}
      aria-labelledby={`stats-${id}-title`}
      className="scroll-mt-32 overflow-hidden rounded-card border border-border bg-surface"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-5">
        <div className="flex min-w-0 items-center gap-4">
          <span className="font-mono text-small font-semibold text-ink-400 tabular-nums">
            {String(n).padStart(2, "0")}
          </span>
          <IconTile icon={look.icon} tone={look.tone} size="lg" />
          <div className="min-w-0">
            <h2
              id={`stats-${id}-title`}
              className="type-display text-h2 leading-tight text-ink-900"
            >
              {look.title}
            </h2>
            <p className="text-small text-ink-500">{hint}</p>
          </div>
        </div>
        {action}
      </header>
      <div className="flex flex-col gap-5 p-6">{children}</div>
    </section>
  );
}

const LEVEL = {
  alert: { label: "Needs action", tag: "bg-over-bg text-over", dot: "bg-over-dot" },
  watch: { label: "Keep an eye on", tag: "bg-watch-bg text-watch", dot: "bg-watch-dot" },
  calm: { label: "Fine for now", tag: "bg-sunken text-ink-700", dot: "bg-ink-400" },
} as const;

/** What is open right now for some parts of the system, as small coloured chips. */
function WaitingNow({ modules }: { modules: OpsModule[] }) {
  const items = modules.flatMap((m) => m.open.map((o) => ({ ...o, mod: m })));
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-canvas px-4 py-3">
      <span className="mr-1 label-caps text-ink-500">Waiting right now</span>
      {items.map((o) => (
        <Link
          key={`${o.mod.id}:${o.label}`}
          href={o.mod.href}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-tag px-2.5 py-1 text-caption font-semibold hover:no-underline",
            o.count > 0 ? LEVEL[o.level].tag : "bg-sunken text-ink-500",
          )}
        >
          <i aria-hidden="true" className={cn("size-1.5 rounded-full", LEVEL[o.level].dot)} />
          {o.label} · {o.count}
        </Link>
      ))}
    </div>
  );
}

/** One module's numbers for the period as tiles, using the module's own colour and icon. */
function moduleStats(
  m: OpsModule | undefined,
  tones: Tone[],
  rename: Record<string, string> = {},
): Stat[] {
  if (!m) return [];
  return m.metrics.map((x, i) => ({
    label: rename[x.label] ?? x.label,
    value: x.now,
    icon: MODULE_LOOK[m.id].icon,
    tone: tones[i % tones.length] ?? "accent",
    caption: m.name,
    money: x.money,
  }));
}

/* ----------------------------------------------------------------------------------------------
 * The dark headline band.
 * -------------------------------------------------------------------------------------------- */

/** A large solid icon badge for the dark headline band. */
function BigIcon({ icon: Icon, tile }: { icon: LucideIcon; tile: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-13 items-center justify-center rounded-card text-on-accent ring-4 ring-sidebar-border",
        tile,
      )}
    >
      <Icon className="size-7" strokeWidth={2.1} />
    </span>
  );
}

function Headline({ report }: { report: Report }) {
  const n = report.now;
  const alerts = report.system.flatMap((m) => m.open).filter((o) => o.level === "alert");
  const actionNow = alerts.reduce((t, o) => t + o.count, 0);
  const parts = [
    { label: "Done", value: n.done, bar: "bg-healthy-dot" },
    { label: "Still booked", value: n.booked, bar: "bg-available-dot" },
    { label: "Cancelled", value: n.cancelled, bar: "bg-over-dot" },
    { label: "Did not attend", value: n.didNotAttend, bar: "bg-watch-dot" },
  ];
  const sum = Math.max(
    1,
    parts.reduce((t, p) => t + p.value, 0),
  );
  const side = [
    { label: "Sessions done", value: n.done, icon: CheckCircle2, tile: "bg-healthy-dot" },
    { label: "Patients seen", value: n.patientsSeen, icon: HeartPulse, tile: "bg-kind-violet" },
    { label: "New patients", value: n.newPatients, icon: UserPlus, tile: "bg-kind-teal" },
    {
      label: "Therapists working",
      value: n.therapistsWorking,
      icon: Stethoscope,
      tile: "bg-kind-blue",
    },
  ];
  return (
    <section
      aria-label="Headline"
      className="grid overflow-hidden rounded-card bg-sidebar text-sidebar-ink xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
    >
      <div className="flex flex-col justify-between gap-6 border-b border-sidebar-border p-7 xl:border-r xl:border-b-0">
        <div>
          <p className="label-caps text-sidebar-muted">
            {report.label} · {plural(report.days, "day")}
          </p>
          <p className="mt-3 flex items-baseline gap-3">
            <span className="type-display text-display leading-none tabular-nums">{n.visits}</span>
            <span className="text-section text-sidebar-muted">visits planned</span>
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-sidebar-border">
            {parts.map((p) =>
              p.value > 0 ? (
                <span
                  key={p.label}
                  className={cn("h-full", p.bar)}
                  style={{ width: `${(p.value / sum) * 100}%` }}
                  title={`${p.label}: ${p.value}`}
                />
              ) : null,
            )}
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {parts.map((p) => (
              <li key={p.label} className="flex items-center justify-between gap-2 text-small">
                <span className="flex items-center gap-2 text-sidebar-muted">
                  <i aria-hidden="true" className={cn("size-2 rounded-full", p.bar)} />
                  {p.label}
                </span>
                <span className="font-semibold tabular-nums">{p.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5">
        {side.map((s) => (
          <div
            key={s.label}
            className="flex flex-col justify-between gap-6 border-b border-sidebar-border p-6 lg:border-r lg:border-b-0"
          >
            <BigIcon icon={s.icon} tile={s.tile} />
            <div>
              <p className="type-display text-h1 leading-none tabular-nums">{s.value}</p>
              <p className="mt-2 text-small text-sidebar-muted">{s.label}</p>
            </div>
          </div>
        ))}
        <a
          href="#stats-audit"
          className="group col-span-2 flex flex-col justify-between gap-6 p-6 hover:no-underline lg:col-span-1"
        >
          <span className="flex items-center justify-between">
            <BigIcon icon={AlertTriangle} tile="bg-over-dot" />
            <ArrowUpRight
              className="size-4 text-sidebar-muted transition-transform duration-(--duration-fast) group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </span>
          <div>
            <p className="type-display text-h1 leading-none text-sidebar-ink tabular-nums">
              {actionNow}
            </p>
            <p className="mt-2 text-small text-sidebar-muted">
              Need action now · {plural(alerts.length, "check")}
            </p>
          </div>
        </a>
      </div>
    </section>
  );
}

/** Quick links to each section, kept in view while scrolling. */
function SectionBar() {
  return (
    <nav
      aria-label="Sections"
      className="sticky top-(--topbar-h) z-10 -mx-1 flex gap-2 overflow-x-auto bg-page px-1 py-2"
    >
      {SECTION_ORDER.map((id, i) => {
        const look = SECTION_LOOK[id];
        return (
          <a
            key={id}
            href={`#stats-${id}`}
            className="inline-flex h-9 flex-none items-center gap-2 rounded-full border border-border bg-surface pr-3.5 pl-1.5 text-small font-semibold text-ink-700 transition-colors duration-(--duration-fast) hover:border-accent-fill hover:text-accent hover:no-underline"
          >
            <span className={cn("flex size-6 items-center justify-center rounded-full", look.tone)}>
              <look.icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="font-mono text-caption text-ink-400">
              {String(i + 1).padStart(2, "0")}
            </span>
            {look.title}
          </a>
        );
      })}
    </nav>
  );
}

/* ----------------------------------------------------------------------------------------------
 * Visits by day (or by hour for a single day).
 * -------------------------------------------------------------------------------------------- */

function VisitsOverTime({ report }: { report: Report }) {
  const rows = useMemo(() => {
    const oneDay = report.days === 1;
    const keys: string[] = [];
    if (oneDay) {
      for (let h = 6; h <= 19; h += 1) keys.push(String(h));
    } else {
      const d = new Date(`${report.from}T00:00:00Z`);
      const end = new Date(`${report.to}T00:00:00Z`);
      while (d <= end) {
        keys.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
      }
    }
    const blank = () => ({ done: 0, booked: 0, cancelled: 0, dna: 0 });
    const by = new Map(keys.map((k) => [k, blank()]));
    for (const v of report.visits) {
      const at = new Date(v.start);
      let key = oneDay ? brisbaneHour.format(at) : brisbaneDay.format(at);
      if (oneDay) key = String(Math.min(19, Math.max(6, Number(key))));
      const row = by.get(key);
      if (!row) continue;
      if (v.status === "done") row.done += 1;
      else if (v.status === "booked") row.booked += 1;
      else if (v.status === "cancelled") row.cancelled += 1;
      else row.dna += 1;
    }
    return keys.map((k) => ({
      when: oneDay
        ? `${Number(k) % 12 || 12} ${Number(k) < 12 ? "am" : "pm"}`
        : shortDay.format(new Date(`${k}T00:00:00Z`)),
      ...(by.get(k) ?? blank()),
    }));
  }, [report]);
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-canvas p-5">
      <div>
        <h3 className="text-section text-ink-900">
          {report.days === 1 ? "Visits through the day" : "Visits day by day"}
        </h3>
        <p className="text-caption text-ink-500">How each visit ended, or is still booked</p>
      </div>
      <StackedColumns
        label="Visits over time"
        data={rows}
        xKey="when"
        height={240}
        series={[
          { key: "done", label: "Done", colour: chartColour.healthy },
          { key: "booked", label: "Still booked", colour: chartColour.available },
          { key: "cancelled", label: "Cancelled", colour: chartColour.over },
          { key: "dna", label: "Did not attend", colour: chartColour.watch },
        ]}
      />
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------
 * The audit: everything open across the system, most urgent first.
 * -------------------------------------------------------------------------------------------- */

function AuditList({ modules }: { modules: OpsModule[] }) {
  const rank = { alert: 0, watch: 1, calm: 2 } as const;
  const rows = modules
    .flatMap((m) => m.open.map((o) => ({ ...o, mod: m })))
    .filter((o) => o.count > 0)
    .sort((a, b) => rank[a.level] - rank[b.level] || b.count - a.count);
  const totals = {
    alert: rows.filter((r) => r.level === "alert").length,
    watch: rows.filter((r) => r.level === "watch").length,
  };
  const clear = modules.filter((m) => m.open.every((o) => o.count === 0 || o.level === "calm"));
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="flex items-center gap-4 rounded-card border border-over/20 bg-over-bg p-4">
          <IconTile icon={ShieldAlert} tone="bg-surface text-over" size="lg" />
          <div>
            <p className="type-display text-h1-compact leading-none text-over tabular-nums">
              {totals.alert}
            </p>
            <p className="mt-1 text-small text-ink-700">Checks that need action</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-card border border-watch/20 bg-watch-bg p-4">
          <IconTile icon={Hourglass} tone="bg-surface text-watch" size="lg" />
          <div>
            <p className="type-display text-h1-compact leading-none text-watch tabular-nums">
              {totals.watch}
            </p>
            <p className="mt-1 text-small text-ink-700">To keep an eye on</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-card border border-healthy/20 bg-healthy-bg p-4">
          <IconTile icon={CheckCircle2} tone="bg-surface text-healthy" size="lg" />
          <div>
            <p className="type-display text-h1-compact leading-none text-healthy tabular-nums">
              {clear.length}
            </p>
            <p className="mt-1 text-small text-ink-700">
              Parts of the system all clear, of {modules.length}
            </p>
          </div>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-4 py-10 text-center text-small text-ink-500">
          Nothing is waiting anywhere in the system.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
          {rows.map((r) => {
            const look = MODULE_LOOK[r.mod.id];
            return (
              <li key={`${r.mod.id}:${r.label}`}>
                <Link
                  href={r.mod.href}
                  className="group flex items-center gap-4 px-5 py-3.5 hover:bg-sunken hover:no-underline"
                >
                  <i
                    aria-hidden="true"
                    className={cn("h-9 w-1 rounded-full", LEVEL[r.level].dot)}
                  />
                  <IconTile icon={look.icon} tone={look.tone} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-ink-900">
                      {r.label}
                    </span>
                    <span className="block truncate text-caption text-ink-500">{r.mod.name}</span>
                  </span>
                  <span
                    className={cn(
                      "hidden rounded-tag px-2 py-0.5 text-caption font-semibold sm:inline-flex",
                      LEVEL[r.level].tag,
                    )}
                  >
                    {LEVEL[r.level].label}
                  </span>
                  <span className="w-14 text-right type-display text-h2 leading-none text-ink-900 tabular-nums">
                    {r.count}
                  </span>
                  <ArrowUpRight
                    className="size-4 text-ink-400 transition-colors group-hover:text-accent"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ----------------------------------------------------------------------------------------------
 * The page.
 * -------------------------------------------------------------------------------------------- */

type TabId = "sessions" | "therapists" | "new" | "waiting" | "attention";

function StatsBody({ report, busy }: { report: Report; busy: boolean }) {
  const [visits, setVisits] = useState<{ place?: Place; therapy?: string } | null>(null);
  const multiDay = report.days > 1;
  const n = report.now;
  const mod = (id: OpsModule["id"]) => report.system.find((m) => m.id === id);
  const mods = (ids: OpsModule["id"][]) => ids.map(mod).filter((m): m is OpsModule => Boolean(m));
  const metric = (id: OpsModule["id"], label: string) =>
    mod(id)?.metrics.find((x) => x.label === label)?.now ?? 0;
  const unsigned = report.visits.filter((v) => v.note === "not-signed" || v.note === "none").length;

  const tabs: TabDef<TabId>[] = [
    { id: "sessions", label: "Sessions", count: report.visits.length },
    { id: "therapists", label: "Therapists", count: report.therapists.length },
    { id: "new", label: "New patients", count: report.newPatients.length },
    {
      id: "waiting",
      label: "Need a therapist",
      count: report.waiting.length,
      alert: report.waiting.length > 0,
    },
    {
      id: "attention",
      label: "Need attention",
      count: report.attention.length,
      alert: report.attention.length > 0,
    },
  ];
  const [tab, setTab] = useTab(tabs);

  return (
    <div
      className={cn("flex flex-col gap-6 transition-opacity", busy && "opacity-60")}
      aria-busy={busy}
    >
      <Headline report={report} />
      <SectionBar />

      <Section
        id="visits"
        hint="Every visit in the period: how many, how they ended, where and what for"
        action={
          <Button variant="secondary" size="sm" onClick={() => setVisits({})}>
            View all {n.visits} visits
          </Button>
        }
      >
        <StatRow
          stats={[
            {
              label: "Visits planned",
              value: n.visits,
              icon: CalendarClock,
              tone: "accent",
              caption: "Booked for these days",
            },
            {
              label: "Sessions done",
              value: n.done,
              icon: CheckCircle2,
              tone: "healthy",
              caption: "Finished visits",
            },
            {
              label: "Still booked",
              value: n.booked,
              icon: CalendarCheck,
              tone: "available",
              caption: "Not happened yet",
            },
            {
              label: "Cancelled",
              value: n.cancelled,
              icon: CalendarX2,
              tone: "over",
              caption: "By patient or clinic",
            },
            {
              label: "Did not attend",
              value: n.didNotAttend,
              icon: UserX,
              tone: "watch",
              caption: "Patient did not come",
            },
            {
              label: "Telehealth",
              value: n.telehealth,
              icon: Stethoscope,
              tone: "violet",
              caption: `${n.home} home · ${n.school} school`,
            },
          ]}
        />
        <VisitsOverTime report={report} />
        <VisitCharts report={report} onOpenPlace={(place) => setVisits({ place })} />
        <WaitingNow modules={mods(["visits"])} />
      </Section>

      <Section id="patients" hint="Who joined, who was seen, referrals, and who is waiting">
        <StatRow
          stats={[
            {
              label: "New patients",
              value: n.newPatients,
              icon: UserPlus,
              tone: "teal",
              caption: "Joined in this period",
            },
            {
              label: "Patients seen",
              value: n.patientsSeen,
              icon: HeartPulse,
              tone: "violet",
              caption: "Had a session done",
            },
            {
              label: "Discharged",
              value: metric("patients", "Discharged"),
              icon: UserX,
              tone: "blue",
              caption: "Care finished",
            },
            {
              label: "New referrals",
              value: metric("referrals", "New referrals"),
              icon: Inbox,
              tone: "accent",
              caption: "Came in",
            },
            {
              label: "Need a therapist",
              value: report.waiting.length,
              icon: UserRoundSearch,
              tone: "over",
              caption: "Waiting right now",
            },
            {
              label: "Need attention",
              value: report.attention.length,
              icon: AlertTriangle,
              tone: "watch",
              caption: "From this period",
            },
          ]}
        />
        <PatientLists report={report} />
        <WaitingNow modules={mods(["referrals", "patients"])} />
      </Section>

      <Section id="sessions" hint="Sessions done, their notes, each therapy and who did the work">
        <StatRow
          stats={[
            {
              label: "Sessions done",
              value: n.done,
              icon: CheckCircle2,
              tone: "healthy",
              caption: "Finished visits",
            },
            {
              label: "Notes signed",
              value: n.notesSigned,
              icon: FileSignature,
              tone: "blue",
              caption: "For these sessions",
            },
            {
              label: "Notes still to sign",
              value: unsigned,
              icon: NotebookPen,
              tone: unsigned ? "orange" : "healthy",
              caption: "From these sessions",
            },
            {
              label: "Therapists working",
              value: n.therapistsWorking,
              icon: Stethoscope,
              tone: "violet",
              caption: "Had at least one visit",
            },
          ]}
        />
        <TherapyTable
          report={report}
          compare={false}
          onOpen={(therapy) => setVisits({ therapy })}
        />
        <div className="grid items-stretch gap-5 lg:grid-cols-2">
          <TopTherapists report={report} />
          <TopTherapies report={report} onOpen={(therapy) => setVisits({ therapy })} />
        </div>
        <WaitingNow modules={mods(["notes"])} />
      </Section>

      <Section id="assessments" hint="Assessments, treatment plans and progress reports">
        <StatRow
          stats={[
            ...moduleStats(mod("assessments"), ["blue", "healthy"], {
              Started: "Assessments started",
              Signed: "Assessments signed",
            }),
            ...moduleStats(mod("plans"), ["teal", "accent"], {
              "New plans": "Treatment plans made",
              Approved: "Plans approved",
            }),
            ...moduleStats(mod("progress"), ["violet", "orange"], {
              Requested: "Reports asked for",
              Signed: "Reports signed",
            }),
          ]}
        />
        <WaitingNow modules={mods(["assessments", "plans", "progress"])} />
      </Section>

      <Section id="money" hint="Funding agreements, invoices, claims and payments">
        <StatRow
          stats={[
            ...moduleStats(mod("funding"), ["teal"]),
            ...moduleStats(mod("billing"), ["watch", "blue", "healthy"]),
          ]}
        />
        <WaitingNow modules={mods(["funding", "billing"])} />
      </Section>

      <Section id="team" hint="Leave and timesheets, tasks and approvals, messages and calls">
        <StatRow
          stats={[
            ...moduleStats(mod("staff"), ["blue", "violet"]),
            ...moduleStats(mod("tasks"), ["accent", "healthy"]),
            ...moduleStats(mod("comms"), ["orange", "teal"]),
          ]}
        />
        <WaitingNow modules={mods(["staff", "tasks", "comms"])} />
      </Section>

      <Section id="audit" hint="Everything open across Medisense right now, most urgent first">
        <AuditList modules={report.system} />
      </Section>

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Report details" />
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "sessions" && <SessionsList report={report} multiDay={multiDay} />}
          {tab === "therapists" && <TherapistTable report={report} />}
          {tab === "new" && <NewPatients rows={report.newPatients} />}
          {tab === "waiting" && <Waiting report={report} />}
          {tab === "attention" && <Attention rows={report.attention} />}
        </div>
      </div>

      {visits && (
        <VisitsDialog
          visits={report.visits}
          dayLabel={report.label}
          title={`Visits · ${report.label}`}
          multiDay={multiDay}
          place={visits.place ?? "all"}
          therapy={visits.therapy ?? "all"}
          onClose={() => setVisits(null)}
        />
      )}
    </div>
  );
}

export function SystemStats() {
  const periods = useMemo(() => quickPeriods(), []);
  const today = periods[0].range.to;
  const [range, setRange] = useState<Range>(periods[0].range);
  const [preset, setPreset] = useState<string | null>(periods[0].label);
  const { data, error, loading, reload } = useResource<{ report: Report }>(
    `/api/care/system-audit?from=${range.from}&to=${range.to}`,
  );
  const report = data?.report ?? null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5 rounded-card border border-border bg-surface px-6 py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <IconTile icon={ShieldAlert} tone="bg-accent-tint text-accent" size="lg" />
            <div className="min-w-0">
              <p className="label-caps text-ink-500">Operations and audits</p>
              <h1 className="mt-1 type-display text-h1 leading-tight text-ink-900">
                System stats audit
              </h1>
              <p className="mt-1 max-w-3xl text-small text-ink-700">
                Every number in Medisense for the days you pick, section by section, and what is
                waiting right now.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-72">
              <DateRangePicker
                id="stats-range"
                variant="field"
                max={today}
                value={range}
                onChange={(r) => {
                  const next = { from: r.from || range.from, to: r.to || r.from || range.to };
                  setRange(next);
                  setPreset(
                    periods.find((p) => p.range.from === next.from && p.range.to === next.to)
                      ?.label ?? null,
                  );
                }}
              />
            </div>
            <a
              href={`/api/care/system-stats/pdf?from=${range.from}&to=${range.to}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary" })}
            >
              <FileDown className="size-4" aria-hidden="true" />
              View PDF
            </a>
            <a
              href={`/api/care/system-stats/pdf?from=${range.from}&to=${range.to}&download=1`}
              className={buttonClasses({ variant: "primary" })}
            >
              <Download className="size-4" aria-hidden="true" />
              Download PDF
            </a>
            <Button variant="secondary" onClick={reload} aria-label="Refresh the stats">
              <RefreshCw className={cn("size-4", loading && "animate-spin")} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {periods.map((p) => (
            <Pill
              key={p.label}
              on={p.label === preset}
              onClick={() => {
                setRange(p.range);
                setPreset(p.label);
              }}
            >
              {p.label}
            </Pill>
          ))}
        </div>
      </header>

      {error && !report ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
          <p className="text-small text-ink-700">{error}</p>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : !report ? (
        <Skeleton />
      ) : (
        <StatsBody report={report} busy={loading} />
      )}
    </div>
  );
}
