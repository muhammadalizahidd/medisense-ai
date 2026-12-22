"use client";

import {
  CircleUserRound,
  House,
  MapPin,
  RotateCcw,
  Stethoscope,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import {
  isNarrowed,
  NO_FILTERS,
  SETTINGS,
  type Filters,
  type Period,
} from "@/lib/admin-flow/dashboard";
import { dayFromIso, dayZero, mondayOf } from "@/lib/admin-flow/time";
import { AREAS, DISCIPLINES, PROGRAMS, SERVICE_NAME, type FlowState } from "@/lib/admin-flow/types";

const DAY = 86_400_000;
const isoOf = (d: number) => new Date(dayZero() + d * DAY).toISOString().slice(0, 10);

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
];

function Pick({
  icon: Icon,
  label,
  value,
  onChange,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "h-10 w-auto max-w-60 px-2.5 font-semibold 2xl:px-3",
        value !== "all" && "border-accent",
      )}
      lead={
        <>
          <Icon className="size-4 flex-none text-ink-500 xl:max-2xl:hidden" aria-hidden="true" />
          <span className="font-medium text-ink-500">{label}</span>
        </>
      }
    >
      {children}
    </Select>
  );
}

/** One set of filters for every chart, number and list. */
export function FilterBar({
  state,
  filters: f,
  set,
}: {
  state: FlowState;
  filters: Filters;
  set: (change: Partial<Filters>) => void;
}) {
  const therapies = DISCIPLINES.filter((d) => state.therapists.some((t) => t.discipline === d));
  const team = state.therapists
    .filter(
      (t) =>
        (f.region === "all" || t.area === f.region) &&
        (f.therapy === "all" || t.discipline === f.therapy),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  // A therapist outside the new region or therapy would leave every chart empty.
  const narrow = (change: Partial<Filters>) => {
    const next = { ...f, ...change };
    const t = state.therapists.find((x) => x.id === next.therapist);
    const fits =
      !t ||
      ((next.region === "all" || t.area === next.region) &&
        (next.therapy === "all" || t.discipline === next.therapy));
    set(fits ? change : { ...change, therapist: "all" });
  };
  const current = (p: Period) =>
    f.period === p &&
    (p === "today" || mondayOf(f.d) === mondayOf(0) || (p === "month" && f.d === 0));
  return (
    <section
      aria-label="Filters"
      className="flex flex-wrap items-center gap-1.5 rounded-card border border-border bg-surface p-3 2xl:gap-2.5"
    >
      <div
        role="group"
        aria-label="Period"
        className="flex flex-wrap items-center gap-1 rounded-control bg-sunken p-1"
      >
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={current(p.id)}
            onClick={() => set({ period: p.id, d: 0 })}
            className={cn(
              "h-9 cursor-pointer rounded-control px-2 text-small font-semibold whitespace-nowrap transition-colors duration-(--duration-fast) 2xl:px-3.5",
              current(p.id) ? "bg-accent-fill text-on-accent" : "text-ink-700 hover:bg-surface",
            )}
          >
            {p.label}
          </button>
        ))}
        <DateInput
          aria-label="Show one day"
          className="h-9 w-35 2xl:w-40"
          value={isoOf(f.d)}
          min={isoOf(mondayOf(0) - 49)}
          max={isoOf(mondayOf(0) + 34)}
          onChange={(e) => {
            if (!e.target.value) return;
            const d = dayFromIso(e.target.value);
            set(d === 0 ? { period: "today", d: 0 } : { period: "date", d });
          }}
        />
      </div>
      <Pick
        icon={MapPin}
        label="Region"
        value={f.region}
        onChange={(v) => narrow({ region: v as Filters["region"] })}
      >
        <option value="all">All</option>
        {AREAS.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </Pick>
      <Pick
        icon={Stethoscope}
        label="Therapy"
        value={f.therapy}
        onChange={(v) => narrow({ therapy: v as Filters["therapy"] })}
      >
        <option value="all">{`All ${therapies.length}`}</option>
        {therapies.map((d) => (
          <option key={d} value={d}>
            {SERVICE_NAME[d]}
          </option>
        ))}
      </Pick>
      <Pick
        icon={Wallet}
        label="Program"
        value={f.program}
        onChange={(v) => set({ program: v as Filters["program"] })}
      >
        <option value="all">All</option>
        {PROGRAMS.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </Pick>
      <Pick
        icon={House}
        label="Setting"
        value={f.setting}
        onChange={(v) => set({ setting: v as Filters["setting"] })}
      >
        <option value="all">All</option>
        {SETTINGS.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Pick>
      <Pick
        icon={CircleUserRound}
        label="Therapist"
        value={f.therapist}
        onChange={(v) => set({ therapist: v })}
      >
        <option value="all">All</option>
        {team.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Pick>
      <button
        type="button"
        onClick={() => set(NO_FILTERS)}
        disabled={!isNarrowed(f) && f.period === "today"}
        className="ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-control px-1.5 text-small font-semibold text-accent hover:bg-accent-tint disabled:cursor-default disabled:text-ink-400 disabled:hover:bg-transparent"
      >
        <RotateCcw className="size-4 xl:max-2xl:hidden" aria-hidden="true" />
        Reset
      </button>
    </section>
  );
}
