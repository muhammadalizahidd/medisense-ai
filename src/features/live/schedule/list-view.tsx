"use client";

import { Clock } from "lucide-react";
import { VisitRow, shortDiscipline } from "@/components/care/visit-row";
import { Button, ButtonLink } from "@/components/ui/button";
import type { TagTone } from "@/components/ui/tag";
import { useNow } from "@/lib/live/client";
import { publicHoliday } from "@/lib/live/holidays";
import {
  addDays,
  awayLabel,
  dayOf,
  dayTotals,
  takesTime,
  weekdayOf,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";
import { clock12, longDate, minutesOfVisit } from "./format";
import type { ScheduleState } from "./state";

/** What stands in the way of a booked visit, or how a finished one ended. */
function tagOf(e: ScheduleVisit): { label: string; tone: TagTone } {
  if (e.status === "Held") return { label: "Awaiting your acceptance", tone: "watch" };
  if (e.rawStatus !== "booked")
    return {
      label: e.status,
      tone:
        e.status === "Completed"
          ? "healthy"
          : e.rawStatus === "no-show" || e.rawStatus === "late-cancelled"
            ? "over"
            : "neutral",
    };
  const open = e.readiness[0];
  if (!open || open.id === "ready") return { label: "Ready", tone: "healthy" };
  return {
    label: open.id === "confirm" ? "Awaiting confirmation" : open.label,
    tone: open.id === "address" || open.id === "change" ? "over" : "watch",
  };
}

export function ListView({ s }: { s: ScheduleState }) {
  const data = s.data;
  if (!data) return null;
  const past = s.view === "list" && s.range === "past";
  const { from, to } = s.window;
  // Past visits keep their outcome; coming ones leave out the cancelled and moved.
  const shown = s.events
    .filter((e) => {
      const day = dayOf(e.start);
      return day >= from && day <= to && (past || takesTime(e));
    })
    .sort((a, b) => (past ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
  const byDay = new Map<string, ScheduleVisit[]>();
  for (const e of shown) byDay.set(dayOf(e.start), [...(byDay.get(dayOf(e.start)) ?? []), e]);
  // A week or less lists every working day, so an empty one reads as free.
  const days =
    !past && (s.range === "today" || s.range === "week")
      ? Array.from({ length: s.range === "today" ? 1 : 7 }, (_, i) => addDays(from, i)).filter(
          (d) => byDay.has(d) || weekdayOf(d) <= 5,
        )
      : [...byDay.keys()];

  if (days.length === 0)
    return (
      <section className="flex flex-col items-center rounded-card border border-border bg-surface px-6 py-16 text-center">
        <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-accent-tint text-accent">
          <Clock className="size-5" aria-hidden="true" />
        </span>
        <p className="text-body font-semibold">No visits to show</p>
        <p className="mt-1 text-small text-ink-500">
          {s.filters.program === "all" && !s.filters.kinds.length
            ? "New patients appear here once you accept their request."
            : "Try clearing a filter."}
        </p>
      </section>
    );

  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="flex flex-col gap-6">
        {days.map((day) => {
          const list = byDay.get(day) ?? [];
          const holiday = publicHoliday(day);
          const away = awayLabel(day, data.away);
          const totals = dayTotals(
            list,
            data.blocks.filter((b) => dayOf(b.start) === day),
          );
          return (
            <section key={day}>
              <h2 className="mb-2 text-small font-bold tracking-[0.05em] text-ink-700 uppercase">
                {day === s.today && "Today · "}
                {longDate(day)}
                {totals.label && ` · ${totals.label.replace(" · ", " · ")}`}
                {holiday && ` · ${holiday}`}
              </h2>
              {list.length === 0 ? (
                <p className="px-2 text-small text-ink-500">
                  {holiday ? "Public holiday · no visits" : "No visits"}
                  {away && ` · ${away.toLowerCase().replace("on leave", "on leave")}`}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {list.map((e) => (
                    <Row key={e.id} e={e} s={s} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

function Row({ e, s }: { e: ScheduleVisit; s: ScheduleState }) {
  const now = useNow() ?? 0;
  const risk = e.flags.find((f) => f.kind === "risk");
  const video = e.setting === "Telehealth";
  const series = e.series ? `${e.series.index} of ${e.series.total} · ` : "";
  const startable = e.rawStatus === "booked" && dayOf(e.start) === s.today;
  const upcoming = e.rawStatus === "booked" && Date.parse(e.start) > now;
  const open = () => s.setVisit(e.id);
  return (
    <div id={`visit-${e.id}`}>
      <VisitRow
        time={clock12(e.start)}
        length={`${minutesOfVisit(e)} min`}
        purpose={e.purpose}
        meta={`${series || (e.kind === "assessment" ? "First visit · " : e.kind === "meeting" ? `${e.setting === "School" ? "School team" : "Team"} · ` : "")}${shortDiscipline(e.discipline)}`}
        name={e.patient}
        program={e.program ?? null}
        readiness={tagOf(e)}
        line={[
          video ? "Video visit" : (e.site?.address ?? e.suburb ?? e.location),
          e.site?.siteName,
          risk?.label,
          e.travelMinutes && `${e.travelMinutes} min travel`,
        ]
          .filter(Boolean)
          .join(" · ")}
        mode={e.setting}
        selected={s.visit === e.id}
        onOpen={open}
        action={
          startable ? (
            <ButtonLink size="sm" variant="primary" href={`/therapist/sessions/${e.id}`}>
              {e.status === "In Progress" ? "Resume" : "Start visit"}
            </ButtonLink>
          ) : (
            <Button size="sm" variant={upcoming ? "primary" : "secondary"} onClick={open}>
              {e.status === "Held" || e.confirmation === "Change requested"
                ? "Review"
                : upcoming && e.kind !== "meeting"
                  ? "Prepare"
                  : "Open"}
            </Button>
          )
        }
      />
    </div>
  );
}
