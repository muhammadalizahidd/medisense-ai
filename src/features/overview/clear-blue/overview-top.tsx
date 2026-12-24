"use client";

import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  FileInput,
  ClipboardCheck,
  FileCheck2,
  Layers,
  ChartColumn,
  CirclePlay,
  UserPlus,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Changed } from "@/components/ai/marks";
import { colour } from "@/components/charts/chart-kit";
import { DonutChart } from "@/components/charts/donut-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { allScope, clinicianById } from "@/data/clinicians";
import { currentUser, organisation, summarise } from "@/data/organisation";
import {
  formatTime,
  liveSchedule,
  NOW,
  scheduleDays,
  TODAY as TODAY_COLUMN,
  type ScheduleItem,
} from "@/data/schedule";
import { weeks } from "@/data/weeks";
import { BookVisitSheet } from "@/features/schedule/book-visit";
import { BookVisitPanel } from "@/features/live/quick-book";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { WelcomeHero } from "@/components/shell/welcome-hero";
import { useSession } from "@/lib/live/client";
import { useDemoStore } from "@/state/demo-store";
import { adjustClinician } from "@/state/story-selectors";
import { Panel } from "./blue-overview";
import { VisitsChart } from "./visits-chart";

export function useFigures() {
  const notes = useDemoStore((s) => s.caseNotes);
  const tasks = useDemoStore((s) => s.tasks);
  const story = useDemoStore((s) => s.story);
  const live = summarise(allScope, adjustClinician({ caseNotes: notes, tasks, story }));
  const base = summarise(allScope);
  return { live, base, story, tasks };
}

/** Every visit on the live schedule (accepted suggestions, bookings and changes included). */
function useVisits() {
  const suggestions = useDemoStore((s) => s.suggestions);
  const accepted = Object.entries(suggestions)
    .filter(([, v]) => v === "accepted")
    .map(([id]) => id);
  const bookings = useDemoStore((s) => s.bookings);
  const changes = useDemoStore((s) => s.visitChanges);
  return liveSchedule(accepted, bookings, changes).filter(
    (i) => i.type === "Home visit" || i.type === "Telehealth",
  );
}

/* ------------------------------------------------------------------ hero */

/** The Super Admin's welcome: the same panel every role sees on their home page. */
export function Hero() {
  const { user } = useSession();
  const [place] = organisation.location.split(" · ");
  return (
    <WelcomeHero
      name={user?.name ?? currentUser.name}
      place={place}
      line="Here's what's happening across your service today, from live records."
      actions={[
        { href: "/care/schedule", label: "Book a visit", icon: CalendarPlus },
        { href: "/care/reports", label: "View reports", icon: ChartColumn },
      ]}
    />
  );
}

/* ------------------------------------------------------------- KPI cards */

function IconBubble({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-11 flex-none items-center justify-center rounded-full bg-accent-tint text-accent"
    >
      <Icon className="size-5.5" strokeWidth={1.75} />
    </span>
  );
}

/** Percentage change, coloured by whether the move is good news rather than its direction. */
function Delta({
  now,
  before,
  upIsGood,
  since,
}: {
  now: number;
  before: number;
  upIsGood: boolean;
  since: string;
}) {
  const change = before ? Math.round(((now - before) / before) * 100) : 0;
  const good = change === 0 || change > 0 === upIsGood;
  const Arrow = change < 0 ? ArrowDown : ArrowUp;
  return (
    <span className="flex items-center gap-1 text-caption text-ink-500">
      <span
        className={cn(
          "flex items-center gap-0.5 font-semibold",
          good ? "text-healthy" : "text-over",
        )}
      >
        {change !== 0 && <Arrow className="size-3.5" strokeWidth={2.25} aria-hidden="true" />}
        {change > 0 ? "+" : change < 0 ? "−" : "±"}
        {Math.abs(change)}%
      </span>
      from {since}
    </span>
  );
}

function KpiCard({
  href,
  icon,
  title,
  value,
  footer,
  visual,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  value: ReactNode;
  footer: ReactNode;
  visual: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-5 text-ink-900 hover:border-border-strong hover:text-ink-900 hover:no-underline"
    >
      <span className="flex items-center gap-3">
        <IconBubble icon={icon} />
        <span className="text-small font-semibold text-ink-900">{title}</span>
      </span>
      <span className="mt-3 flex items-end gap-3">
        <span className="min-w-0 flex-1">
          <span className="block type-display text-[34px] leading-10 font-semibold">{value}</span>
          <span className="mt-1.5 block">{footer}</span>
        </span>
        <span className="w-[46%] max-w-32 flex-none">{visual}</span>
      </span>
    </Link>
  );
}

export function KpiCards() {
  const { live, base } = useFigures();
  const last = (s: number[]) => s[s.length - 1] ?? 0;
  const prev = (s: number[]) => s[s.length - 2] ?? 0;
  const kpi = (label: string) => live.kpis.find((k) => k.label === label);
  const was = (label: string) => base.kpis.find((k) => k.label === label)?.value;
  const notesNow = Number(kpi("Notes due")?.value ?? 0);
  const utilisation = live.capacity ? Math.round((live.active / live.capacity) * 100) : 0;
  const spark = (values: number[], labels: readonly string[], unit: string) => (
    <Sparkline values={values} labels={labels} colour={colour.series1} height={44} unit={unit} />
  );
  const changed = (label: string) => {
    const k = kpi(label);
    const w = was(label);
    return <Changed value={k?.value ?? "0"} was={w !== k?.value ? w : undefined} />;
  };

  return (
    <section aria-label="Key figures" className="grid grid-cols-1 gap-5 sm:grid-cols-3">
      <KpiCard
        href="/patients"
        icon={UsersRound}
        title="Active patients"
        value={changed("Active patients")}
        footer={
          <Delta
            now={last(live.series.active)}
            before={prev(live.series.active)}
            upIsGood
            since="last week"
          />
        }
        visual={spark(live.series.active, weeks, "active patients")}
      />
      <KpiCard
        href="/case-notes/mia-robinson"
        icon={ClipboardCheck}
        title="Notes due"
        value={changed("Notes due")}
        footer={
          <Delta
            now={notesNow}
            before={prev(live.series.notesDue)}
            upIsGood={false}
            since="last week"
          />
        }
        visual={spark([...live.series.notesDue.slice(0, -1), notesNow], weeks, "notes due")}
      />
      <Link
        href="/team-capacity"
        className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-5 text-ink-900 hover:border-border-strong hover:text-ink-900 hover:no-underline"
      >
        <span className="flex items-center gap-3">
          <IconBubble icon={Users} />
          <span className="text-small font-semibold">Team capacity</span>
        </span>
        <span className="mt-3 block type-display text-[34px] leading-10 font-semibold">
          {utilisation}%
        </span>
        <span
          role="img"
          aria-label={`${live.active} of ${live.capacity} places in use`}
          className="mt-3 block h-2.5 overflow-hidden rounded-full bg-canvas"
        >
          <i
            className="block h-full rounded-full bg-linear-to-r from-accent-fill to-accent-fill-pressed"
            style={{ width: `${Math.min(utilisation, 100)}%` }}
          />
        </span>
        <span className="mt-2 block text-caption text-ink-500">
          {live.active} of {live.capacity} places in use
        </span>
      </Link>
    </section>
  );
}

/* --------------------------------------------------------- quick actions */

type Action = { label: string; icon: LucideIcon } & (
  { href: string; sheet?: never } | { sheet: "visit" | "patient"; href?: never }
);

const actions: Action[] = [
  { label: "New patient", icon: UserPlus, sheet: "patient" },
  { label: "Book appointment", icon: CalendarPlus, sheet: "visit" },
  { label: "Add referral", icon: FileInput, href: "/care?add=referral" },
  { label: "Add clinical note", icon: FileCheck2, href: "/case-notes/mia-robinson" },
  { label: "Create care plan", icon: Layers, href: "/patients" },
  { label: "Log session", icon: CirclePlay, href: "/sessions/oliver-grant" },
  { label: "Generate report", icon: ChartColumn, href: "/reports" },
];

const actionTile =
  "flex min-w-0 cursor-pointer flex-col items-center justify-center gap-2.5 rounded-card border border-border bg-surface px-3 py-5 text-small font-semibold text-ink-900 hover:border-border-strong hover:text-accent hover:no-underline";

export function QuickActions() {
  const router = useRouter();
  const [sheet, setSheet] = useState<"visit" | "patient" | null>(null);
  const { user } = useSession();
  // Signed-in staff book against live records; the sample roles keep the sample sheet.
  const live = user?.role === "admin";

  return (
    <nav
      aria-label="Quick actions"
      className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7"
    >
      {actions.map((a) => {
        const body = (
          <>
            <a.icon className="size-7 text-accent" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-center">{a.label}</span>
          </>
        );
        return a.href ? (
          <Link key={a.label} href={a.href} className={actionTile}>
            {body}
          </Link>
        ) : (
          <button
            key={a.label}
            type="button"
            onClick={() =>
              a.sheet === "patient" && (!live || user.permissions.includes("referrals.process"))
                ? router.push(live ? "/care/referrals/new?patient=1" : "/care?add=patient")
                : setSheet(a.sheet ?? null)
            }
            className={actionTile}
          >
            {body}
          </button>
        );
      })}
      {sheet && live && (
        <Sheet
          title={sheet === "patient" ? "Add a patient" : "Book a visit"}
          description={
            sheet === "patient"
              ? "The patient and what they need. Booking a visit is optional; anything not asked here is left for intake."
              : "Book for an existing patient, or add someone new and book them in one go."
          }
          onClose={() => setSheet(null)}
          size="lg"
          fluid
        >
          <BookVisitPanel mode={sheet === "patient" ? "add" : "book"} />
        </Sheet>
      )}
      {sheet === "visit" && !live && (
        <BookVisitSheet onClose={() => setSheet(null)} onBooked={() => router.push("/schedule")} />
      )}
    </nav>
  );
}

/* ------------------------------------------------------- today's schedule */

function statusOf(item: ScheduleItem) {
  if (item.status === "cancelled") return { label: "Cancelled", pill: "bg-over-bg text-over" };
  if (item.status === "completed")
    return { label: "Completed", pill: "bg-healthy-bg text-healthy" };
  if (item.start <= NOW && NOW < item.start + item.duration)
    return { label: "In progress", pill: "bg-available-bg text-available" };
  return { label: "Scheduled", pill: "bg-canvas text-ink-700" };
}

/** One visit per start time first, then the rest, so a short list shows the shape of the day. */
function spread(visits: ScheduleItem[], count: number) {
  const seen = new Set<number>();
  const first = visits.filter((v) => {
    if (seen.has(v.start)) return false;
    seen.add(v.start);
    return true;
  });
  const rest = visits.filter((v) => !first.includes(v));
  return [...first, ...rest].slice(0, count).sort((a, b) => a.start - b.start);
}

export function TodaysSchedule({ className }: { className?: string }) {
  const visits = useVisits()
    .filter((v) => v.day === TODAY_COLUMN && v.status !== "cancelled")
    .sort((a, b) => a.start - b.start);
  const from = Math.max(
    0,
    visits.findIndex((v) => v.start >= NOW - 60),
  );

  return (
    <Panel
      className={className}
      title="Today's schedule"
      action={{ href: "/schedule", label: "View all" }}
    >
      <ul className="flex-1 divide-y divide-border">
        {spread(visits.slice(from), 5).map((item) => {
          const status = statusOf(item);
          return (
            <li key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="w-16 flex-none text-small whitespace-nowrap text-ink-700">
                {formatTime(item.start)}
              </span>
              <i aria-hidden="true" className="h-8 w-0.5 flex-none rounded-full bg-accent-fill" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold">{item.title}</span>
                <span className="block truncate text-caption text-ink-500">
                  {item.type} · {clinicianById(item.clinicianId)?.name}
                </span>
              </span>
              <span
                className={cn(
                  "flex-none rounded-tag px-2 py-0.5 text-caption font-medium whitespace-nowrap",
                  status.pill,
                )}
              >
                {status.label}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ---------------------------------------------------------- client status */

export function ClientStatus({ className }: { className?: string }) {
  const { live } = useFigures();
  const atRisk = live.attention.filter((a) => a.priority === "High").length;
  const monitor = live.attention.length - atRisk;
  return (
    <Panel
      className={className}
      title="Patient status"
      action={{ href: "/patients-requiring-attention", label: "View all" }}
    >
      <div className="flex flex-1 items-center">
        <DonutChart
          label="Active patients by status"
          size={150}
          centre={live.active}
          centreCaption="Patients"
          slices={[
            {
              id: "active",
              label: "Active care",
              value: live.active - live.attention.length,
              colour: "var(--color-accent-fill)",
            },
            {
              id: "monitor",
              label: "Watch",
              value: monitor,
              colour: "color-mix(in srgb, var(--color-accent-fill) 55%, white)",
            },
            {
              id: "at-risk",
              label: "At Risk",
              value: atRisk,
              colour: "color-mix(in srgb, var(--color-accent-fill) 28%, white)",
            },
          ]}
        />
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------- caseload overview */

/** Visits booked per day this week across the team, as the caseload chart draws them. */
export function useVisitsByDay() {
  const visits = useVisits().filter((v) => v.status !== "cancelled");
  return scheduleDays.map((d) => ({
    day: d.short,
    label: d.label,
    visits: visits.filter((v) => v.day === d.id).length,
    today: d.id === TODAY_COLUMN,
  }));
}

export function CaseloadOverview({ className }: { className?: string }) {
  const data = useVisitsByDay();

  return (
    <Panel
      className={className}
      title="Caseload overview"
      action={{ href: "/schedule", label: "View all" }}
    >
      <p className="-mt-2 mb-2 text-caption text-ink-500">Visits booked per day across the team</p>
      <figure aria-label="Visits booked per day" className="m-0 min-h-52 flex-1">
        <VisitsChart data={data} />
      </figure>
    </Panel>
  );
}
