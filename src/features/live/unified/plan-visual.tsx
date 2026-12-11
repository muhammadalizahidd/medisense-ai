"use client";

import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  ListChecks,
  Pencil,
  Repeat,
  Target,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { gasLevels, intervalText } from "@/lib/live/ot-flow";
import type { GoalDto, PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";

const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));
const gasKey = (v: number) => String(v) as keyof GoalDto["gas"];

/** One figure in the plan's summary band. */
function Figure({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-border bg-surface p-4">
      <span
        aria-hidden="true"
        className="flex size-10 flex-none items-center justify-center rounded-control bg-accent-tint text-accent"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">{label}</p>
        <p className="type-display text-h2 leading-tight text-ink-900">{value}</p>
        {sub && <p className="truncate text-caption text-ink-500">{sub}</p>}
      </div>
    </div>
  );
}

/** Goals, sessions, rhythm and review date at a glance. */
export function PlanSnapshot({
  p,
  review,
  live,
}: {
  p: PlanFullDto;
  review: string;
  live: GoalDto[];
}) {
  const planned = p.ot.sessions ?? 0;
  const reviewDate = p.reviewDate || review;
  const achieved = live.filter((g) => g.state === "Achieved").length;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Figure
        icon={Target}
        label="Goals"
        value={live.length}
        sub={achieved > 0 ? `${achieved} achieved` : "Set with the patient"}
      />
      <Figure
        icon={CalendarDays}
        label="Sessions"
        value={planned ? `${p.booked} of ${planned}` : "Not set"}
        sub={planned ? "booked so far" : "Choose how many"}
      />
      <Figure
        icon={Repeat}
        label="Rhythm"
        value={intervalText(p.ot.interval, p.ot.days) || "Not set"}
        sub={p.ot.minutes ? `${p.ot.minutes} minutes each` : "Choose a length"}
      />
      <Figure
        icon={Clock}
        label="Review"
        value={reviewDate ? dayOnly(`${reviewDate}T00:00:00+10:00`) : "Not set"}
        sub={reviewDate ? "A week after the last session" : "Set from the sessions"}
      />
    </div>
  );
}

/** Where the patient is now and where the goal aims, on a 0 to 10 track or as plain figures. */
function Journey({ g }: { g: GoalDto }) {
  const base = g.baseline.trim() === "" ? null : Number(g.baseline);
  const target = g.target.trim() === "" ? null : Number(g.target);
  const scaled = g.unit === "/10" && (base === null || !Number.isNaN(base));
  if (scaled) {
    const pct = (n: number | null) => (n === null || Number.isNaN(n) ? 0 : Math.min(100, n * 10));
    return (
      <div>
        <div
          role="img"
          aria-label={`${g.title}: now ${base ?? "not rated"} out of 10, aiming for ${target ?? "not set"}`}
          className="relative h-3 overflow-hidden rounded-full bg-sunken"
        >
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-accent-tint"
            style={{ width: `${pct(target)}%` }}
          />
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-accent-fill"
            style={{ width: `${pct(base)}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-caption tabular-nums">
          <span className="text-ink-700">
            Now <b className="text-ink-900">{base ?? "to rate"}</b>
          </span>
          <span className="text-ink-500">0 to 10</span>
          <span className="text-ink-700">
            Aim <b className="text-ink-900">{target ?? "to set"}</b>
          </span>
        </div>
      </div>
    );
  }
  if (!g.baseline && !g.target) return null;
  return (
    <p className="flex items-center gap-2 text-small text-ink-900 tabular-nums">
      <span className="rounded-tag bg-sunken px-2 py-0.5">
        {g.baseline || "–"} {g.unit}
      </span>
      <span aria-hidden="true" className="text-ink-500">
        to
      </span>
      <span className="rounded-tag bg-accent-tint px-2 py-0.5 font-semibold text-accent">
        {g.target || "–"} {g.unit}
      </span>
    </p>
  );
}

/** The five goal attainment levels as a ladder, with the expected outcome (0) picked out. */
function Ladder({ g, prompt }: { g: GoalDto; prompt: boolean }) {
  const any = gasLevels.some((v) => g.gas[gasKey(v)].trim());
  if (!any && !prompt) return null;
  return (
    <ol aria-label="Goal attainment levels" className="flex flex-col gap-1">
      {[...gasLevels].reverse().map((v) => {
        const text = g.gas[gasKey(v)].trim();
        return (
          <li
            key={v}
            className={cn(
              "grid grid-cols-[36px_1fr] items-baseline gap-2 rounded-control px-2 py-1 text-small",
              v === 0 && "bg-accent-tint",
            )}
          >
            <span
              className={cn(
                "font-semibold tabular-nums",
                v === 0 ? "text-accent" : v > 0 ? "text-healthy" : "text-ink-500",
              )}
            >
              {gasLabel(v)}
            </span>
            {text ? (
              <span className="text-ink-900">{text}</span>
            ) : (
              <span className={prompt ? "text-over" : "text-ink-500"}>
                {prompt ? "Write what this level looks like" : "Not written"}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A goal as a card: what it is, the journey from now to the aim, the attainment ladder and the
 * interventions that serve it. In a draft the card opens to its editor.
 */
export function GoalVisual({
  g,
  n,
  interventions,
  editable,
  open,
  onToggle,
  onRemove,
  children,
}: {
  g: GoalDto;
  n: number;
  interventions: string[];
  editable: boolean;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  /** The editor, shown while the card is open. */
  children?: ReactNode;
}) {
  return (
    <article
      className={cn(
        "flex flex-col rounded-card border bg-surface p-5 transition-colors duration-(--duration-fast)",
        open ? "border-accent" : "border-border",
      )}
    >
      <header className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-tint text-small font-semibold text-accent tabular-nums"
        >
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-section font-semibold text-ink-900">{g.title}</h3>
          <p className="mt-0.5 text-small text-ink-700">{g.description}</p>
        </div>
        {editable && (
          <div className="flex flex-none gap-1">
            <Button
              size="sm"
              variant={open ? "secondary" : "ghost"}
              aria-expanded={open}
              aria-label={`${open ? "Close" : "Edit"} goal ${g.title}`}
              onClick={onToggle}
            >
              {open ? (
                <ChevronDown className="size-3.5 rotate-180" aria-hidden="true" />
              ) : (
                <Pencil className="size-3.5" aria-hidden="true" />
              )}
              {open ? "Done" : "Edit"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Remove goal ${g.title}`}
              onClick={onRemove}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}
      </header>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {g.priority && <Tag tone="outline">{g.priority} priority</Tag>}
        {g.category && <Tag tone="outline">{g.category}</Tag>}
        {g.timeframe && <Tag tone="outline">Within {g.timeframe}</Tag>}
        {g.state !== "Not Started" && (
          <Tag
            tone={
              g.state === "Achieved" ? "healthy" : g.state === "On Hold" ? "watch" : "available"
            }
          >
            {g.state}
          </Tag>
        )}
      </div>

      <div className="mt-4">
        <Journey g={g} />
      </div>

      {!open && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr] lg:gap-8">
          <div>
            <Ladder g={g} prompt={editable} />
          </div>
          <div className="border-t border-border pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <p className="mb-1.5 text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
              How we will get there
            </p>
            {interventions.length > 0 ? (
              <p className="flex flex-wrap gap-1.5">
                {interventions.map((x) => (
                  <span
                    key={x}
                    className="inline-flex items-center gap-1 rounded-full border border-border-strong px-2.5 py-0.5 text-caption font-medium text-ink-900"
                  >
                    <CheckCircle2 className="size-3 text-accent" aria-hidden="true" /> {x}
                  </span>
                ))}
              </p>
            ) : (
              <p className={cn("text-small", editable ? "text-over" : "text-ink-500")}>
                {editable ? "Choose the interventions" : "None chosen"}
              </p>
            )}
          </div>
        </div>
      )}
      {open && <div className="mt-4 border-t border-border pt-4">{children}</div>}
    </article>
  );
}

/** The planned sessions as a line of dots, with the review at the end. */
export function SessionLine({
  dates,
  booked,
  review,
}: {
  dates: string[];
  booked: number;
  review: string;
}) {
  return (
    <ol aria-label="Planned sessions" className="flex flex-wrap gap-2">
      {dates.map((d, i) => {
        const done = i < booked;
        return (
          <li
            key={d}
            className={cn(
              "flex min-w-24 flex-col rounded-control border px-3 py-2",
              done ? "border-accent bg-accent-tint" : "border-border bg-surface",
            )}
          >
            <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-500">
              {done ? (
                <CheckCircle2 className="size-3.5 text-accent" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-border-strong"
                />
              )}
              Session {i + 1}
            </span>
            <span className="text-small font-semibold text-ink-900 tabular-nums">
              {dayOnly(`${d}T00:00:00+10:00`)}
            </span>
            <span className="text-caption text-ink-500">{done ? "Booked" : "Planned"}</span>
          </li>
        );
      })}
      {review && (
        <li className="flex min-w-24 flex-col rounded-control border border-dashed border-border-strong px-3 py-2">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-500">
            <ListChecks className="size-3.5" aria-hidden="true" /> Review
          </span>
          <span className="text-small font-semibold text-ink-900 tabular-nums">
            {dayOnly(`${review}T00:00:00+10:00`)}
          </span>
          <span className="text-caption text-ink-500">Progress check</span>
        </li>
      )}
    </ol>
  );
}

/** Actions, the home program and notes as a read-only summary. */
export function ActionsVisual({ p }: { p: PlanFullDto }) {
  const empty = !p.ot.actions.length && !p.ot.homeProgram.length && !p.ot.notes.trim();
  if (empty) return <p className="text-small text-ink-500">No actions or home program yet.</p>;
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div>
        <p className="mb-2 text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
          Actions
        </p>
        {p.ot.actions.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {p.ot.actions.map((x) => (
              <li
                key={x.id}
                className="flex items-start justify-between gap-3 rounded-control border border-border px-3 py-2 text-small"
              >
                <span className="text-ink-900">{x.text}</span>
                <Tag tone="outline">{x.owner || "Not assigned"}</Tag>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-500">None yet.</p>
        )}
      </div>
      <div>
        <p className="mb-2 text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
          Home program
        </p>
        {p.ot.homeProgram.length > 0 ? (
          <p className="flex flex-wrap gap-1.5">
            {p.ot.homeProgram.map((x) => (
              <span
                key={x}
                className="rounded-full bg-sunken px-2.5 py-1 text-caption font-medium text-ink-900"
              >
                {x}
              </span>
            ))}
          </p>
        ) : (
          <p className="text-small text-ink-500">None yet.</p>
        )}
        {p.ot.notes.trim() && <p className="mt-3 text-small text-ink-700">{p.ot.notes}</p>}
      </div>
    </div>
  );
}
