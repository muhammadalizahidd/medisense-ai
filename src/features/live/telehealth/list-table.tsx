"use client";

import {
  Ban,
  CalendarDays,
  Clock,
  Film,
  History,
  MicOff,
  Radio,
  UserCheck,
  Video,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconTag, ProgramTag } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import {
  bucketOf,
  checksDone,
  clipLength,
  daysLate,
  minutesOf,
  needsNote,
  type Bucket,
  type TeleRow,
} from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { card, dayText } from "./parts";

const groups: { id: Bucket; label: string; icon: LucideIcon }[] = [
  { id: "now", label: "Now", icon: Radio },
  { id: "upcoming", label: "Upcoming", icon: CalendarDays },
  { id: "past", label: "Past", icon: History },
];

const grid =
  "grid grid-cols-1 gap-2 px-5 md:grid-cols-[7.5rem_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1fr)_7.5rem] md:items-center md:gap-3";

const sendDay = (start: string) => dayText(new Date(Date.parse(start) - 86_400_000).toISOString());

function CallCell({ r, now }: { r: TeleRow; now: number }) {
  let tag;
  let sub = "";
  if (r.callState === "Waiting") {
    tag = (
      <IconTag icon={UserCheck} tone="bg-available-bg text-available">
        In waiting room
      </IconTag>
    );
    sub = r.waitingSince ? `joined ${timeOfDay(r.waitingSince)}` : "";
  } else if (r.callState === "In call") {
    tag = (
      <IconTag icon={Video} tone="bg-available-bg text-available">
        In call
      </IconTag>
    );
  } else if (r.callState === "Ended") {
    tag = r.drops ? (
      <IconTag icon={WifiOff} tone="bg-watch-bg text-watch">
        {r.drops} drop{r.drops > 1 ? "s" : ""}
      </IconTag>
    ) : (
      <IconTag icon={Wifi} tone="bg-healthy-bg text-healthy">
        Good call
      </IconTag>
    );
    sub = r.drops
      ? r.rejoinedSec
        ? `rejoined in ${r.rejoinedSec} s`
        : "reconnected"
      : r.outsideHours
        ? "outside hours"
        : "no drops";
  } else if (bucketOf(r, now) === "past") {
    tag = <IconTag>{r.status === "completed" ? "Held" : "Not closed out"}</IconTag>;
  } else if (r.linkSentAt) {
    tag = <IconTag icon={Clock}>Link scheduled</IconTag>;
    sub = `SMS ${sendDay(r.start)}`;
  } else {
    tag = <IconTag>Not sent yet</IconTag>;
    sub = `send by ${sendDay(r.start)}`;
  }
  return (
    <div>
      {tag}
      {sub && <p className="mt-1 text-caption text-ink-500">{sub}</p>}
    </div>
  );
}

function ChecksCell({ r, now }: { r: TeleRow; now: number }) {
  if (r.callState === "Ended" && r.checks.length) {
    const done = checksDone(r);
    return (
      <IconTag
        tone={done === r.checks.length ? "bg-healthy-bg text-healthy" : "bg-over-bg text-over"}
      >
        {done} of {r.checks.length} checks
      </IconTag>
    );
  }
  if (bucketOf(r, now) === "past") return <span className="text-small text-ink-500">—</span>;
  if (r.callState === "Waiting")
    return <IconTag tone="bg-watch-bg text-watch">Consent in call</IconTag>;
  return r.linkSentAt || r.consent !== "not-asked" ? (
    <IconTag tone="bg-healthy-bg text-healthy">Ready</IconTag>
  ) : (
    <IconTag>To set up</IconTag>
  );
}

function VideoCell({ r }: { r: TeleRow }) {
  if (r.consent === "refused")
    return (
      <IconTag icon={Ban} tone="bg-over-bg text-over">
        Recording refused
      </IconTag>
    );
  if (r.clips.length)
    return (
      <IconTag icon={Film} tone="bg-available-bg text-available">
        {r.clips.length} clip{r.clips.length > 1 ? "s" : ""} ·{" "}
        {clipLength(r.clips.reduce((n, c) => n + c.durationSec, 0))}
      </IconTag>
    );
  return <IconTag icon={MicOff}>Not recorded</IconTag>;
}

function ActionCell({
  r,
  now,
  onWriteNote,
}: {
  r: TeleRow;
  now: number;
  onWriteNote: (r: TeleRow) => void;
}) {
  const room = `/telehealth/room/${r.visitId}`;
  const link = (href: string, label: string, primary = false) => (
    <ButtonLink size="sm" variant={primary ? "primary" : "secondary"} href={href}>
      {label}
    </ButtonLink>
  );
  if (r.callState === "Waiting") return link(room, "Let in", true);
  if (r.callState === "In call") return link(room, "Return", true);
  if (needsNote(r))
    return (
      <Button size="sm" variant="primary" onClick={() => onWriteNote(r)}>
        {r.note === "draft" ? "Continue" : "Write note"}
      </Button>
    );
  if (r.note === "signed")
    return (
      <Button size="sm" onClick={() => onWriteNote(r)}>
        View note
      </Button>
    );
  if (bucketOf(r, now) === "past") return link(`/therapist/sessions/${r.visitId}`, "Open");
  const soon = Date.parse(r.start) - now < 2 * 86_400_000;
  return link(room, soon ? "Prepare" : "Open");
}

export function ListTable({
  rows,
  now,
  selected,
  onSelect,
  onWriteNote,
  footer,
}: {
  rows: TeleRow[];
  now: number;
  selected: string | null;
  onSelect: (id: string) => void;
  onWriteNote: (r: TeleRow) => void;
  footer: React.ReactNode;
}) {
  return (
    <div className={cn(card, "overflow-hidden")}>
      <div
        className={cn(grid, "hidden border-b border-border py-3 label-caps text-ink-500 md:grid")}
      >
        <span>When</span>
        <span>Patient</span>
        <span>Visit</span>
        <span>Call</span>
        <span>Checks</span>
        <span>Video</span>
        <span className="sr-only">Action</span>
      </div>
      {groups.map((g) => {
        const list = rows.filter((r) => bucketOf(r, now) === g.id);
        if (!list.length) return null;
        // Newest first for what has happened, soonest first for what is coming.
        if (g.id === "past") list.reverse();
        const Icon = g.icon;
        return (
          <section key={g.id} aria-label={g.label}>
            <h2 className="flex items-center gap-2 border-b border-border bg-sunken px-5 py-2.5 text-small font-bold text-ink-900">
              <Icon className="size-4" aria-hidden="true" />
              {g.label} · {list.length}
            </h2>
            <ul>
              {list.map((r) => {
                const mins = minutesOf(r);
                const late = daysLate(r, now);
                const on = r.visitId === selected;
                return (
                  <li
                    key={r.visitId}
                    className={cn(
                      grid,
                      "border-b border-l-4 border-b-border py-3",
                      on ? "border-l-accent-fill bg-accent-tint" : "border-l-transparent",
                      g.id === "now" && "bg-available-bg",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onSelect(r.visitId)}
                      className="cursor-pointer text-left"
                    >
                      <span className="block text-small font-bold text-ink-900">
                        {dayText(r.start)}
                      </span>
                      <span className="block text-caption text-ink-500">
                        {timeOfDay(r.start)}–{timeOfDay(r.end)}
                        {mins !== null && ` · ${mins} min`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelect(r.visitId)}
                      className="cursor-pointer text-left"
                    >
                      <span className="block text-small font-bold text-ink-900">{r.patient}</span>
                      <span className="mb-1 block text-caption text-ink-500">
                        {[r.age, r.suburb, r.companion && `with ${r.companion}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <ProgramTag program={r.program} />
                    </button>
                    <div>
                      <p className="text-small font-semibold text-ink-900">{r.visitLabel}</p>
                      <p className="text-caption text-ink-500">
                        {needsNote(r) && late > 0 ? `note ${late} days late` : r.visitSub}
                      </p>
                    </div>
                    <CallCell r={r} now={now} />
                    <div>
                      <ChecksCell r={r} now={now} />
                    </div>
                    <div>
                      <VideoCell r={r} />
                    </div>
                    <div className="md:text-right">
                      <ActionCell r={r} now={now} onWriteNote={onWriteNote} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-small text-ink-500">
        {footer}
      </div>
    </div>
  );
}
