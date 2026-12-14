import { goalStanding as byResults } from "@/lib/live/goal-standing";
import { gasLevels, goalProgress, intervals, sessionDates } from "@/lib/live/ot-flow";
import { plannedDates } from "@/lib/live/plan-dates";
import type { IntervalName } from "@/lib/live/ot-flow";
import {
  progressShare,
  type GoalDto,
  type PlanFullDto,
  type PlanSessionRow,
} from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";

export const isDraft = (p: PlanFullDto) =>
  ["Not Started", "Draft", "Pending Review", "Ready for Approval"].includes(p.state);

/** A signed plan changes by starting a new version; a closed one doesn't change at all. */
export const isRevisable = (p: PlanFullDto) =>
  p.canEdit && ["Active", "Under Review", "Paused"].includes(p.state);

export const liveGoals = (p: PlanFullDto) =>
  p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

/** A plan's own date (YYYY-MM-DD) as "Fri, 5 Feb". */
export const planDay = (ymd: string) => (ymd ? dayOnly(`${ymd}T00:00:00+10:00`) : "");

/** The schedule the therapist typed: dates from the start, and a review a week after the last. */
export function schedule(p: PlanFullDto) {
  const every = intervals[p.ot.interval as IntervalName] ?? 7;
  const days = p.ot.interval === "Weekly" ? (p.ot.days ?? []) : [];
  const dates =
    p.startDate && p.ot.sessions ? plannedDates(p.startDate, p.ot.sessions, every, days) : [];
  const last = dates.at(-1);
  const review = last ? (sessionDates(last, 2, 7)[1] ?? "") : "";
  return { dates, review, every };
}

/** The date a goal is due: its own date, or its timeframe counted from the first session. */
export function dueDate(timeframe: string, start: string, own = "") {
  if (own) return own;
  const weeks = Number(/^(\d+) weeks?$/.exec(timeframe)?.[1]);
  return weeks && start ? (sessionDates(start, 2, weeks * 7)[1] ?? "") : "";
}

/** "by Fri, 5 Feb", or "within 6 weeks" until the first session has a date. */
export function dueText(g: GoalDto, p: PlanFullDto) {
  const due = dueDate(g.timeframe, p.startDate, g.targetDate);
  return due ? `by ${planDay(due)}` : g.timeframe ? `within ${g.timeframe}` : "";
}

export const settingLabel = (x: string) => (x === "Home" ? "Home visit" : x);

/** "of 10" for a 0 to 10 rating, otherwise the goal's own unit. */
export const unitText = (unit: string) => (unit === "/10" ? "of 10" : unit);

/** A goal as the plan's goal action takes it, with some fields changed. */
export function goalBody(g: GoalDto, change: Partial<Record<string, string>>) {
  return {
    type: "goal",
    goal: {
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category,
      ownership: g.ownership,
      priority: g.priority,
      horizon: g.horizon,
      horizonReason: g.horizonReason,
      type: g.type,
      direction: g.direction,
      baseline: g.baseline,
      target: g.target,
      unit: g.unit,
      instrument: g.instrument,
      context: g.context,
      reviewFrequency: g.reviewFrequency,
      targetDate: g.targetDate,
      sourceItem: g.sourceItem || undefined,
      baselineAlternative: g.baseline ? "" : "Rated at the first session",
      ...change,
    },
  };
}

/** The session went ahead. */
export const attended = (s: PlanSessionRow) =>
  ["Completed", "Partially Completed"].includes(s.attendance);

/** Still to come, or under way. */
export const isOpenVisit = (s: PlanSessionRow) =>
  ["Scheduled", "Confirmed", "Arrived", "In Progress"].includes(s.attendance);

/** It went ahead but its note isn't signed or waiting for review. */
export const noteDue = (s: PlanSessionRow) =>
  attended(s) && ["Not Started", "Draft"].includes(s.record);

export const isToday = (iso: string) => dayOnly(iso) === dayOnly(new Date().toISOString());

/** The visit to deal with next, one under way first, with its number in the plan. */
export function nextVisit(sessions: PlanSessionRow[]) {
  const going = sessions.findIndex((s) => ["Arrived", "In Progress"].includes(s.attendance));
  const at = going >= 0 ? going : sessions.findIndex(isOpenVisit);
  const visit = sessions[at];
  return visit ? { visit, n: at + 1 } : null;
}

/**
 * Where a goal stands, from what was last recorded: a measured value when there is one, otherwise
 * the rating from the latest session. Counted, never a clinical judgement.
 */
export function goalStanding(
  g: GoalDto,
  sessions: PlanSessionRow[],
): {
  label: string;
  tone: "healthy" | "watch" | "over" | "neutral";
  latest: string;
  share: number;
} {
  const measured = g.points.length > 0 && g.current ? progressShare(g) : null;
  const rating = sessions.filter((s) => attended(s) && s.gas[g.id] !== undefined).at(-1)?.gas[g.id];
  const level = gasLevels.find((l) => l === rating);
  const latest =
    measured !== null ? g.current : level !== undefined ? goalProgress[level] : "not rated";
  // "Same" is the starting point and "Much better" the far end, three steps apart.
  const share = measured ?? (level === undefined ? 0 : (level + 1) / 3);
  const width = Math.max(0, Math.min(1, share));
  if (g.state === "Achieved") return { label: "Achieved", tone: "healthy", latest, share: 1 };
  if (g.state === "On Hold") return { label: "On hold", tone: "neutral", latest, share: width };
  if (measured === null && level === undefined)
    return { label: "Not measured yet", tone: "neutral", latest, share: 0 };
  if (share < 0) return { label: "Worse", tone: "over", latest, share: 0 };
  // A rule: the share of the way to the target against the share of sessions already held.
  const rule = byResults({
    baseline: 0,
    target: 1,
    latest: share,
    attended: sessions.filter(attended).length,
    planned: sessions.length,
  });
  return {
    label: rule,
    tone: rule === "Slow" ? "watch" : "healthy",
    latest,
    share: width,
  };
}
