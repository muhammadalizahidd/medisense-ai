"use client";

import {
  Building2,
  House,
  MapPin,
  School,
  TriangleAlert,
  Video,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent, MouseEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { initialsOf } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import type { MyPatientRow, Tone } from "@/lib/live/my-patients";
import { timeOfDay } from "@/lib/live/time";
import type { RowActions } from "./my-patients";

const groupTitle: Record<MyPatientRow["group"], string> = {
  week: "Seeing this week",
  "no-visit": "Active plan, no visit booked",
  other: "Other patients",
};

const settingIcon: Record<string, LucideIcon> = {
  Home: House,
  Telehealth: Video,
  Clinic: Building2,
  School,
  Community: MapPin,
};

const toneTag: Record<Tone, string> = {
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
  neutral: "bg-tag-neutral text-ink-700",
};

const chip =
  "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-caption leading-none font-semibold whitespace-nowrap";

const stop = (e: MouseEvent | KeyboardEvent) => e.stopPropagation();

/** Five steps: assessment, plan, sessions, review, discharge. */
function StageBar({ stage }: { stage: MyPatientRow["stage"] }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 w-10 rounded-full",
            i < stage.step
              ? "bg-accent-fill"
              : i === stage.step
                ? stage.tone === "watch"
                  ? "bg-watch-dot"
                  : "bg-healthy-dot"
                : "bg-track",
          )}
        />
      ))}
    </span>
  );
}

function Stage({ r }: { r: MyPatientRow }) {
  return (
    <div className="flex flex-col gap-2">
      <StageBar stage={r.stage} />
      <div>
        <p className="text-small font-semibold text-ink-900">{r.stage.kind}</p>
        <p className="text-small text-ink-500">{r.stage.detail}</p>
      </div>
    </div>
  );
}

function DateLeaf({ iso }: { iso: string }) {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString("en-AU", { ...o, timeZone: "Australia/Brisbane" });
  return (
    <span className="flex w-11 flex-none flex-col items-center rounded-control border border-border-strong py-1 leading-none">
      <span className="text-caption text-ink-500">{part({ weekday: "short" })}</span>
      <span className="my-0.5 text-section font-bold text-ink-900">{part({ day: "numeric" })}</span>
      <span className="text-caption text-ink-500">{part({ month: "short" })}</span>
    </span>
  );
}

function NextVisit({ r }: { r: MyPatientRow }) {
  if (r.next) {
    const Icon = settingIcon[r.next.setting] ?? MapPin;
    return (
      <div className="flex items-center gap-3">
        <DateLeaf iso={r.next.at} />
        <div className="min-w-0">
          <p className="text-small font-semibold text-ink-900">{timeOfDay(r.next.at)}</p>
          <p className="flex items-center gap-1 text-small whitespace-nowrap text-ink-500">
            {r.next.label} ·
            <Icon
              className={cn("size-3.5", r.next.setting === "Telehealth" && "text-available")}
              aria-hidden="true"
            />
          </p>
          <p className="text-small text-ink-500">{r.next.setting}</p>
        </div>
      </div>
    );
  }
  if (r.noMoreVisits) return <span className="text-small text-ink-500">No more visits</span>;
  return (
    <span className="inline-flex rounded-control border border-dashed border-border-strong px-2.5 py-1 text-small text-ink-500">
      No visit booked
    </span>
  );
}

function Goals({ r }: { r: MyPatientRow }) {
  if (r.goals.plain) return <span className="text-small text-ink-500">{r.goals.label}</span>;
  return <span className={cn(chip, toneTag[r.goals.tone])}>{r.goals.label}</span>;
}

function Needs({ r, actions }: { r: MyPatientRow; actions: RowActions }) {
  return (
    <ul className="flex max-w-64 flex-wrap gap-1.5">
      {r.needs.map((n) => {
        const safety = n.kind === "falls-risk" || n.kind === "precaution";
        return (
          <li key={n.kind}>
            {safety ? (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  actions.precaution(r);
                }}
                className={cn(chip, toneTag[n.tone], "cursor-pointer hover:underline")}
                aria-label={`${n.label}: read the precaution`}
              >
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {n.label}
              </button>
            ) : (
              <span className={cn(chip, toneTag[n.tone])}>{n.label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Action({ r, actions }: { r: MyPatientRow; actions: RowActions }) {
  const variant = r.action.primary ? "primary" : "secondary";
  if (!r.action.href)
    return (
      <Button
        variant={variant}
        onClick={(e) => {
          stop(e);
          actions.book(r);
        }}
      >
        {r.action.kind}
      </Button>
    );
  return (
    <ButtonLink variant={variant} href={r.action.href} onClick={stop}>
      {r.action.kind}
    </ButtonLink>
  );
}

function Tick({ r, actions }: { r: MyPatientRow; actions: RowActions }) {
  return (
    <input
      type="checkbox"
      aria-label={`Select ${r.name}`}
      checked={actions.selected.has(r.id)}
      onChange={() => actions.toggle(r.id)}
      onClick={stop}
      className="size-4.5 cursor-pointer accent-(--color-accent-fill)"
    />
  );
}

function Who({ r }: { r: MyPatientRow }) {
  return (
    // The initials circle is the frame's look; keep the app-wide name photos out of it.
    <div data-no-photo="" className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-10 flex-none items-center justify-center rounded-full bg-sunken text-small font-bold text-ink-700"
      >
        {initialsOf(r.name)}
      </span>
      <div className="min-w-0">
        <Link
          href={`/therapist/patients/${r.id}`}
          onClick={stop}
          className="text-body font-semibold text-ink-900 hover:underline"
        >
          {r.name}
        </Link>
        <p className="font-mono text-small text-ink-500" title={r.mrn}>
          {[r.mrnShort, r.age.replace(/ years?$/, ""), r.suburb].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
}

/** Rows grouped by when they're next seen; a group's heading repeats on the page it continues. */
export function PatientTable({
  rows,
  all,
  discipline,
  actions,
  allOnPage,
  togglePage,
}: {
  rows: MyPatientRow[];
  all: MyPatientRow[];
  discipline: string;
  actions: RowActions;
  allOnPage: boolean;
  togglePage: () => void;
}) {
  const groups = (["week", "no-visit", "other"] as const)
    .map((g) => ({ g, items: rows.filter((r) => r.group === g) }))
    .filter((x) => x.items.length);
  const th = "px-3 py-3 text-left label-caps text-ink-500";
  return (
    <div className="overflow-x-auto max-md:hidden">
      <table className="w-full min-w-240 border-collapse">
        <thead className="bg-sunken">
          <tr>
            <th scope="col" className="w-12 py-3 pl-6">
              <input
                type="checkbox"
                aria-label="Select everyone on this page"
                checked={allOnPage}
                onChange={togglePage}
                className="size-4.5 cursor-pointer accent-(--color-accent-fill)"
              />
            </th>
            <th scope="col" className={th}>
              Patient
            </th>
            <th scope="col" className={th}>
              Program
            </th>
            <th scope="col" className={th}>
              Stage · {discipline}
            </th>
            <th scope="col" className={th}>
              Next visit
            </th>
            <th scope="col" className={cn(th, "max-lg:hidden")}>
              Goals
            </th>
            <th scope="col" className={th}>
              Needs
            </th>
            <th scope="col" className="pr-6">
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        {groups.map(({ g, items }) => (
          <tbody key={g} className="border-t border-border">
            <tr className={g === "no-visit" ? "bg-watch-bg" : "bg-page"}>
              <th scope="colgroup" colSpan={8} className="px-6 py-2.5 text-left">
                <span className="flex items-center justify-between text-small font-semibold text-ink-900">
                  <span className="flex items-center gap-2">
                    {g === "no-visit" && (
                      <TriangleAlert className="size-4 text-watch" aria-hidden="true" />
                    )}
                    {groupTitle[g]}
                  </span>
                  <span>
                    {all.filter((r) => r.group === g).length} patient
                    {all.filter((r) => r.group === g).length === 1 ? "" : "s"}
                  </span>
                </span>
              </th>
            </tr>
            {items.map((r) => (
              <tr
                key={r.id}
                onClick={() => actions.open(r)}
                className={cn(
                  "cursor-pointer border-t border-border align-middle transition-colors duration-(--duration-fast) hover:bg-sunken",
                  actions.selected.has(r.id) && "bg-accent-tint hover:bg-accent-tint",
                )}
              >
                <td className="py-4 pl-6">
                  <Tick r={r} actions={actions} />
                </td>
                <td className="px-3 py-4">
                  <Who r={r} />
                </td>
                <td className="px-3 py-4">
                  <ProgramTag program={r.program} />
                </td>
                <td className="px-3 py-4">
                  <Stage r={r} />
                </td>
                <td className="px-3 py-4">
                  <NextVisit r={r} />
                </td>
                <td className="px-3 py-4 max-lg:hidden">
                  <Goals r={r} />
                </td>
                <td className="px-3 py-4">
                  <Needs r={r} actions={actions} />
                </td>
                <td className="py-4 pr-6 text-right">
                  <Action r={r} actions={actions} />
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Under 768px each patient is a card: who, program, next visit, the first need and the action. */
export function PatientCard({ r, actions }: { r: MyPatientRow; actions: RowActions }) {
  const first = r.needs[0];
  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <Tick r={r} actions={actions} />
        <div className="min-w-0 flex-1">
          <Who r={r} />
        </div>
        <ProgramTag program={r.program} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NextVisit r={r} />
        {first && <span className={cn(chip, toneTag[first.tone])}>{first.label}</span>}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-small text-ink-700">
          {r.stage.kind} · {r.stage.detail}
        </span>
        <Action r={r} actions={actions} />
      </div>
    </li>
  );
}
