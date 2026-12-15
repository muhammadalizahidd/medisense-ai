"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useResource, useToday } from "@/lib/live/client";
import type { Program } from "@/lib/live/program";
import {
  addDays,
  mondayOf,
  takesTime,
  type MyScheduleDto,
  type ScheduleKind,
  type ScheduleSetting,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";

export type ScheduleView = "list" | "day" | "week" | "month";
export type ListRange = "today" | "week" | "month" | "past";
export type Filters = {
  program: Program | "all";
  kinds: ScheduleKind[];
  therapies: string[];
  settings: ScheduleSetting[];
};

const VIEWS: ScheduleView[] = ["list", "day", "week", "month"];
const RANGES: ListRange[] = ["today", "week", "month", "past"];
const VIEW_KEY = "medisense.schedule.view";
const DATE_KEY = "medisense.schedule";
const isDay = (v: string | null | undefined): v is string =>
  Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const csv = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

/** The days each view looks at, from the day being viewed. */
export function windowOf(view: ScheduleView, range: ListRange, focus: string) {
  if (view === "day") return { from: focus, to: focus };
  if (view === "week") return { from: mondayOf(focus), to: addDays(mondayOf(focus), 6) };
  if (view === "month") {
    const first = `${focus.slice(0, 7)}-01`;
    return { from: mondayOf(first), to: addDays(mondayOf(first), 41) };
  }
  if (range === "today") return { from: focus, to: focus };
  if (range === "week") return { from: focus, to: addDays(focus, 6) };
  if (range === "month") return { from: focus, to: addDays(focus, 29) };
  return { from: addDays(focus, -30), to: addDays(focus, -1) };
}

/**
 * What the schedule page is looking at: the view, the day, the filters and the open visit. It all
 * lives in the address (so a link or a refresh lands on the same place); the view is also kept per
 * person on this device and the day for this tab.
 */
export function useScheduleState() {
  const today = useToday();
  const [view, setViewState] = useState<ScheduleView>("list");
  const [range, setRange] = useState<ListRange>("week");
  const [date, setDate] = useState<string | null>(null);
  const [visit, setVisit] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({
    program: "all",
    kinds: [],
    therapies: [],
    settings: [],
  });
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    let savedView: string | null = null;
    let savedDate: string | null = null;
    try {
      savedView = localStorage.getItem(VIEW_KEY);
      savedDate =
        (JSON.parse(sessionStorage.getItem(DATE_KEY) ?? "null") as { date?: string } | null)
          ?.date ?? null;
    } catch {
      // Private windows can block storage; the address alone then decides.
    }
    // Older links: "calendar" was the week, and "all" was a long list.
    const asked = q.get("view") === "calendar" ? "week" : (q.get("view") ?? savedView);
    const oldRange = q.get("range") === "all" ? "month" : q.get("range");
    /* eslint-disable react-hooks/set-state-in-effect -- read the address once, after hydration */
    if (VIEWS.includes(asked as ScheduleView)) setViewState(asked as ScheduleView);
    if (RANGES.includes(oldRange as ListRange)) setRange(oldRange as ListRange);
    const d = q.get("date") ?? savedDate;
    if (isDay(d)) setDate(d);
    setVisit(q.get("visit"));
    setFilters({
      program: (q.get("program") as Program | null) ?? "all",
      kinds: csv(q.get("kind")) as ScheduleKind[],
      therapies: csv(q.get("therapy")),
      settings: csv(q.get("setting")) as ScheduleSetting[],
    });
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(VIEW_KEY, view);
      sessionStorage.setItem(DATE_KEY, JSON.stringify({ date }));
    } catch {
      // See above.
    }
    const url = new URL(window.location.href);
    const set = (k: string, v: string | null) =>
      v ? url.searchParams.set(k, v) : url.searchParams.delete(k);
    set("view", view);
    set("range", view === "list" && range !== "week" ? range : null);
    set("date", date);
    set("visit", visit);
    set("program", filters.program === "all" ? null : filters.program);
    set("kind", filters.kinds.join(",") || null);
    set("therapy", filters.therapies.join(",") || null);
    set("setting", filters.settings.join(",") || null);
    window.history.replaceState(window.history.state, "", url);
  }, [restored, view, range, date, visit, filters]);

  const todayKey = today ?? "";
  const focus = date ?? todayKey;
  const win = windowOf(view, range, focus || "2026-01-05");
  // The rail always talks about the week being looked at, so that week is always loaded.
  const week = {
    from: mondayOf(focus || "2026-01-05"),
    to: addDays(mondayOf(focus || "2026-01-05"), 6),
  };
  const from = win.from < week.from ? win.from : week.from;
  const to = win.to > week.to ? win.to : week.to;
  const resource = useResource<MyScheduleDto>(
    today ? `/api/care/schedule/mine?from=${from}&to=${to}` : null,
    (e) => e.type === "care",
  );

  // Keep showing the last schedule while the next range loads, so moving between weeks doesn't blank.
  const [last, setLast] = useState<MyScheduleDto | null>(null);
  if (resource.data && resource.data !== last) setLast(resource.data);
  const data = resource.data ?? last;

  const setView = useCallback((next: ScheduleView) => setViewState(next), []);
  const go = useCallback(
    (day: string | null) => setDate(day && day === todayKey ? null : day),
    [todayKey],
  );

  const filtered = useMemo<ScheduleVisit[]>(() => {
    if (!data) return [];
    return data.events.filter(
      (e) =>
        (filters.program === "all" || e.program === filters.program) &&
        (!filters.kinds.length || filters.kinds.includes(e.kind)) &&
        (!filters.therapies.length || filters.therapies.includes(e.discipline)) &&
        (!filters.settings.length || filters.settings.includes(e.setting)),
    );
  }, [data, filters]);
  const live = useMemo(() => filtered.filter(takesTime), [filtered]);

  return {
    today: todayKey,
    focus,
    view,
    setView,
    range,
    setRange,
    date,
    go,
    visit,
    setVisit,
    filters,
    setFilters,
    window: win,
    week,
    data,
    events: filtered,
    live,
    loading: resource.loading,
    error: resource.error,
    reload: resource.reload,
  };
}

export type ScheduleState = ReturnType<typeof useScheduleState>;
