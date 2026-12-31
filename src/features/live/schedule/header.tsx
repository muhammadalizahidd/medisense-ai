"use client";

import { ChevronLeft, ChevronRight, Hand, House, Plus, Stethoscope, Video } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { Button, ButtonLink } from "@/components/ui/button";
import { programLook, visitKinds } from "@/components/ui/care-tags";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { programChoices, type Program } from "@/lib/live/program";
import {
  addDays,
  mondayOf,
  scheduleSettings,
  type ScheduleKind,
  type ScheduleSetting,
} from "@/lib/live/schedule-view";
import { LiveBadge } from "../bits";
import { monthYear, rangeLabel } from "./format";
import { MultiFilter } from "./multi-filter";
import type { ListRange, ScheduleState, ScheduleView } from "./state";

const views: { id: ScheduleView; label: string }[] = [
  { id: "list", label: "List" },
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];
const ranges: { id: ListRange; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "Next 7 days" },
  { id: "month", label: "Next 30 days" },
  { id: "past", label: "Past 30 days" },
];
const kindOptions = (Object.keys(visitKinds) as ScheduleKind[]).map((id) => ({
  id,
  label: visitKinds[id].label,
  icon: visitKinds[id].icon,
}));

/** How far the arrows move: a day, a week, a month, or the length of the list's range. */
function step(s: ScheduleState, dir: 1 | -1) {
  const f = s.focus;
  if (s.view === "day") return addDays(f, dir);
  if (s.view === "week") return addDays(f, 7 * dir);
  if (s.view === "month") {
    const [y = 2026, m = 1] = f.slice(0, 7).split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10);
    return next;
  }
  if (s.range === "today") return addDays(f, dir);
  if (s.range === "week") return addDays(f, 7 * dir);
  return addDays(f, 30 * dir);
}

/** The portal spec allows four settings; there is no physical clinic. */
const PORTAL_SETTINGS: ScheduleSetting[] = ["Home", "School", "Community", "Telehealth"];

export function ScheduleHeader({ s, onBlock }: { s: ScheduleState; onBlock: () => void }) {
  const label =
    s.view === "month"
      ? monthYear(s.focus)
      : s.view === "week"
        ? rangeLabel(mondayOf(s.focus), addDays(mondayOf(s.focus), 4))
        : rangeLabel(s.window.from, s.window.to);
  const unit = { list: "range", day: "day", week: "week", month: "month" }[s.view];
  const present = (s.data?.events ?? []).flatMap((e) => (e.program ? [e.program] : []));

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <PageTitle className="text-title font-bold text-ink-900">My schedule</PageTitle>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-ink-500">
            Business hours Mon–Fri 9 am – 5 pm · Brisbane time · QLD public holidays shown
            <LiveBadge />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="View" value={s.view} onChange={s.setView} options={views} />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              aria-label={`Previous ${unit}`}
              onClick={() => s.go(step(s, -1))}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span
              className="min-w-40 text-center text-section font-semibold text-ink-900"
              aria-live="polite"
            >
              {label}
            </span>
            <Button
              size="sm"
              variant="secondary"
              aria-label={`Next ${unit}`}
              onClick={() => s.go(step(s, 1))}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <Button variant="secondary" onClick={() => s.go(null)}>
            Today
          </Button>
          <ButtonLink variant="secondary" href="/therapist/schedule/telehealth">
            <Video className="size-4" aria-hidden="true" />
            Telehealth
          </ButtonLink>
          <Button variant="primary" onClick={onBlock}>
            <Plus className="size-4" aria-hidden="true" />
            Block time
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label-caps text-ink-500">Program</span>
          {(["all", ...programChoices(present)] as (Program | "all")[]).map((p) => {
            const active = s.filters.program === p;
            const Icon = p === "all" ? null : programLook[p].icon;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={active}
                onClick={() => s.setFilters({ ...s.filters, program: p })}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-small font-semibold transition-colors duration-160 ease-out",
                  active
                    ? "border-select bg-select text-on-select"
                    : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                )}
              >
                {Icon && p !== "all" && (
                  <Icon
                    className={cn("size-4 flex-none", !active && programLook[p].icons)}
                    aria-hidden="true"
                  />
                )}
                {p === "all" ? "All" : p}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <MultiFilter<ScheduleKind>
            label="Visit type"
            options={kindOptions}
            value={s.filters.kinds}
            onChange={(kinds) => s.setFilters({ ...s.filters, kinds })}
          />
          <MultiFilter<string>
            label="Therapy"
            icon={Hand}
            options={therapies(s)}
            value={s.filters.therapies}
            onChange={(therapies) => s.setFilters({ ...s.filters, therapies })}
          />
          <MultiFilter<ScheduleSetting>
            label="Setting"
            icon={House}
            options={scheduleSettings
              .filter((id) => PORTAL_SETTINGS.includes(id))
              .map((id) => ({ id, label: id }))}
            value={s.filters.settings}
            onChange={(settings) => s.setFilters({ ...s.filters, settings })}
          />
        </div>
      </div>

      {s.view === "list" && (
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {ranges.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={s.range === r.id}
              onClick={() => s.setRange(r.id)}
              className={cn(
                "h-10 cursor-pointer rounded-full border px-4 text-small font-semibold transition-colors duration-160 ease-out",
                s.range === r.id
                  ? "border-select bg-select text-on-select"
                  : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function therapies(s: ScheduleState) {
  const names = new Set((s.data?.events ?? []).map((e) => e.discipline));
  for (const t of s.filters.therapies) names.add(t);
  return [...names].sort().map((id) => ({ id, label: id, icon: Stethoscope }));
}
