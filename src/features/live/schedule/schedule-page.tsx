"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { dayOf } from "@/lib/live/schedule-view";
import { ErrorNote, Skeleton } from "../bits";
import { VisitDrawer } from "../visit-drawer";
import { BlockTimeSheet } from "./block-time-sheet";
import { ScheduleHeader } from "./header";
import { TravelCards } from "./travel";
import { DayView, NextVisitCard, WeekStrip } from "./day-view";
import { ListView } from "./list-view";
import { MonthRail, MonthView } from "./month-view";
import {
  AvailabilityCard,
  BeforeVisitsCard,
  ColoursCard,
  MiniMonth,
  RequestsCard,
  ThisWeekCard,
  ToCloseOffCard,
} from "./rail";
import { useScheduleState } from "./state";
import { WeekView } from "./week-view";

/** The clinician's own schedule: list, day, week and month of the same visits, with a right rail. */
export function SchedulePage() {
  const s = useScheduleState();
  const [blocking, setBlocking] = useState(false);
  const loaded = Boolean(s.data);

  useEffect(() => {
    if (!s.visit || !loaded) return;
    document.getElementById(`visit-${s.visit}`)?.scrollIntoView({ block: "nearest" });
  }, [s.visit, loaded, s.view]);

  if (s.error && !s.data) return <ErrorNote message={s.error} onRetry={s.reload} />;
  if (!s.data) return <ScheduleSkeleton />;

  const inWeek = s.events.filter((e) => {
    const d = dayOf(e.start);
    return d >= s.week.from && d <= s.week.to;
  });

  return (
    <>
      <ScheduleHeader s={s} onBlock={() => setBlocking(true)} />
      <div className={cn("grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]")}>
        <div className="min-w-0">
          {s.view === "week" && <WeekView s={s} />}
          {s.view === "list" && <ListView s={s} />}
          {s.view === "day" && (
            <>
              <WeekStrip s={s} />
              <DayView s={s} onBlock={() => setBlocking(true)} />
            </>
          )}
          {s.view === "month" && <MonthView s={s} />}
        </div>
        <aside aria-label="Schedule summary" className="flex flex-col gap-4">
          <ToCloseOffCard onOpen={s.setVisit} />
          {s.view === "list" ? (
            <>
              <RequestsCard s={s} onReview={s.setVisit} />
              <BeforeVisitsCard events={inWeek} />
              <AvailabilityCard s={s} />
            </>
          ) : s.view === "day" ? (
            <>
              <NextVisitCard s={s} />
              <TravelCards s={s} />
              <RequestsCard s={s} onReview={s.setVisit} />
              <ThisWeekCard s={s} />
            </>
          ) : s.view === "month" ? (
            <MonthRail s={s} />
          ) : (
            <>
              <MiniMonth s={s} />
              <RequestsCard s={s} onReview={s.setVisit} />
              <ThisWeekCard s={s} />
              <ColoursCard />
            </>
          )}
        </aside>
      </div>
      {blocking && (
        <BlockTimeSheet day={s.focus} onClose={() => setBlocking(false)} onSaved={s.reload} />
      )}
      {s.visit && (
        <VisitDrawer
          key={s.visit}
          visitId={s.visit}
          onClose={() => s.setVisit(null)}
          onChanged={s.reload}
          requests={s.data.requests.filter((q) => q.appointmentId === s.visit)}
        />
      )}
    </>
  );
}

function ScheduleSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Loading your schedule</span>
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-10 w-96" />
      </div>
      <Skeleton className="h-10 w-full max-w-3xl" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <Skeleton className="h-[34rem]" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}
