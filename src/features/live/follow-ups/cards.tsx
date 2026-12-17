import {
  CheckCircle2,
  Clock,
  ListChecks,
  ListTodo,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { FollowUp, Kind, Tab } from "@/lib/live/follow-ups";
import { initials, kindLook } from "./parts";

const card = "flex min-w-0 items-start gap-3.5 rounded-card border border-border bg-surface p-4";

function Stat({
  icon: Icon,
  tile,
  number,
  value,
  label,
  onClick,
  children,
}: {
  icon: LucideIcon;
  tile: string;
  number: string;
  value: number;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(card, "cursor-pointer text-left hover:shadow-lift")}
    >
      <span
        aria-hidden="true"
        className={cn("flex size-11 flex-none items-center justify-center rounded-card", tile)}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn("text-h2 font-bold tabular-nums", number)}>{value}</span>
          <span className="text-small font-bold text-ink-900">{label}</span>
        </span>
        {children}
      </span>
    </button>
  );
}

const note = "mt-1 block text-caption text-ink-500";

export function TaskCards({
  open,
  overdue,
  week,
  later,
  others,
  done,
  weekTotal,
  types,
  typeTotal,
  chosenTypes,
  onTab,
  onType,
}: {
  open: number;
  overdue: FollowUp[];
  week: number;
  later: number;
  others: FollowUp[];
  done: number;
  weekTotal: number;
  types: { kind: Kind; count: number }[];
  typeTotal: number;
  chosenTypes: Kind[];
  onTab: (t: Tab) => void;
  onType: (k: Kind) => void;
}) {
  const oldest = overdue[0];
  const share = weekTotal ? Math.round((done / weekTotal) * 100) : 0;
  const owners = [...new Set(others.map((i) => i.task.assignee))].slice(0, 3);
  return (
    <section
      aria-label="Summary"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.15fr_1fr_1.55fr]"
    >
      <Stat
        icon={ListTodo}
        tile="bg-watch-bg text-watch"
        number="text-watch"
        value={open}
        label="Open · mine"
        onClick={() => onTab("mine")}
      >
        <span className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          {(
            [
              [overdue.length, "bg-over-dot"],
              [week, "bg-watch-dot"],
              [later, "bg-border-strong"],
            ] as const
          ).map(
            ([n, tone]) => n > 0 && <span key={tone} className={tone} style={{ flexGrow: n }} />,
          )}
        </span>
        <span className={note}>
          {overdue.length} overdue · {week} this week · {later} later
        </span>
      </Stat>
      <Stat
        icon={AlertTriangle}
        tile="bg-over-bg text-over"
        number="text-over"
        value={overdue.length}
        label="Overdue"
        onClick={() => onTab("overdue")}
      >
        <span className={cn(note, oldest && "font-bold text-over")}>
          {oldest
            ? `Oldest: ${oldest.title} · ${oldest.daysLate} day${oldest.daysLate === 1 ? "" : "s"} late`
            : "Nothing late"}
        </span>
      </Stat>
      <Stat
        icon={Clock}
        tile="bg-available-bg text-available"
        number="text-available"
        value={others.length}
        label="Waiting on others"
        onClick={() => onTab("waiting")}
      >
        <span className="mt-2 flex flex-wrap items-center gap-2">
          <span className="flex -space-x-1.5" aria-hidden="true">
            {owners.map((n) => (
              <span
                key={n}
                className="flex size-6 items-center justify-center rounded-full border-2 border-surface bg-avatar text-label font-bold text-on-avatar"
              >
                {initials(n)}
              </span>
            ))}
          </span>
          <span className="text-caption text-ink-500">
            {owners.length
              ? owners
                  .map(
                    (n) =>
                      `${n.split(" ")[0]} ${others.filter((i) => i.task.assignee === n).length}`,
                  )
                  .join(" · ")
              : "Nothing is waiting"}
          </span>
        </span>
      </Stat>
      <Stat
        icon={CheckCircle2}
        tile="bg-healthy-bg text-healthy"
        number="text-healthy"
        value={done}
        label="Done this week"
        onClick={() => onTab("done")}
      >
        <span
          className="mt-1.5 block h-2 overflow-hidden rounded-full bg-sunken"
          aria-hidden="true"
        >
          <span className="block h-full bg-healthy-dot" style={{ width: `${share}%` }} />
        </span>
        <span className={note}>
          {done} of {weekTotal} this week · {share}%
        </span>
      </Stat>
      <div className={card}>
        <span
          aria-hidden="true"
          className="flex size-11 flex-none items-center justify-center rounded-card bg-sunken text-ink-700"
        >
          <ListChecks className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2">
            <span className="text-h2 font-bold text-ink-900 tabular-nums">{typeTotal}</span>
            <span className="text-small font-bold text-ink-900">Task types</span>
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
            {types.map(({ kind, count }) => {
              const Icon = kindLook[kind].icon;
              const on = chosenTypes.includes(kind);
              return (
                <li key={kind}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onType(kind)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 rounded-tag px-1 py-0.5 text-caption hover:bg-sunken",
                      on ? "bg-accent-tint text-accent" : "text-ink-700",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {kind} <b className="tabular-nums">{count}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
