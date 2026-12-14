"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { timeOfDay } from "@/lib/live/time";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, FigureRow, UCard, note } from "./bits";
import { useUnified } from "./context";
import {
  attended,
  goalStanding,
  isOpenVisit,
  isToday,
  liveGoals,
  nextVisit,
  noteDue,
  planDay,
  schedule,
} from "./plan-bits";
import { GoalMeter, GoalNumber } from "./plan-goals";

const th =
  "px-3 py-2.5 text-left text-label font-bold tracking-[0.06em] whitespace-nowrap text-ink-500 uppercase @max-3xl:px-2 @max-3xl:whitespace-normal";
const td = "px-3 align-middle @max-3xl:px-2";

const signed = (s: PlanSessionRow) => ["Signed", "Amended"].includes(s.record);
/** Whether the session has this goal's result, measured or rated. */
const has = (s: PlanSessionRow, goalId: string) =>
  s.gas[goalId] !== undefined || s.results[goalId] !== undefined;
/** A note still unsigned two days after the visit: the same 48 hour rule as elsewhere. */
const overdue = (s: PlanSessionRow) => Date.now() - Date.parse(s.end) > 48 * 3_600_000;
const place = (modality: string) => (modality === "Telehealth" ? "telehealth" : "in person");

const attendanceWords: Record<string, { text: string; tone: Parameters<typeof Chip>[0]["tone"] }> =
  {
    Completed: { text: "Attended", tone: "healthy" },
    "Partially Completed": { text: "Part attended", tone: "healthy" },
    Scheduled: { text: "Booked", tone: "neutral" },
    Arrived: { text: "Arrived", tone: "available" },
    "In Progress": { text: "In progress", tone: "available" },
    "No Show": { text: "Did not attend", tone: "over" },
    "Safety Stop": { text: "Safety stop", tone: "over" },
  };

/** The plan's visits: the figures, how the goals are moving, then every session in order. */
export function SessionsTab() {
  const { plan, sessions, go } = useUnified();
  if (!plan)
    return (
      <p className={note}>
        Sessions come from the treatment plan.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("plan")}
        >
          Go to the plan
        </button>
      </p>
    );
  return (
    <div className="flex flex-col gap-3.5">
      <SessionFigures p={plan} sessions={sessions} />
      <GoalProgress p={plan} sessions={sessions} />
      <SessionTable p={plan} sessions={sessions} />
    </div>
  );
}

type Props = { p: PlanFullDto; sessions: PlanSessionRow[] };

function SessionFigures({ p, sessions }: Props) {
  const goals = liveGoals(p);
  const came = sessions.filter(attended);
  const missed = sessions.filter((s) => s.attendance === "No Show").length;
  const cancelled = sessions.filter((s) => s.attendance === "Cancelled").length;
  const next = nextVisit(sessions)?.visit;
  const rated = came.reduce((n, s) => n + goals.filter((g) => has(s, g.id)).length, 0);
  const unrated = goals
    .map((g, i) => ({ n: i + 1, done: came.some((s) => has(s, g.id)) }))
    .filter((x) => !x.done);
  const due = sessions.filter(noteDue).length;
  return (
    <FigureRow
      figures={[
        {
          label: "Sessions",
          value: `${came.length} of ${p.ot.sessions ?? sessions.length}`,
          sub: next
            ? `attended · next ${isToday(next.start) ? "today" : dayOnly(next.start)} ${timeOfDay(next.start)}`
            : "attended · none to come",
        },
        {
          label: "Attendance",
          value: `${came.length} of ${came.length + missed}`,
          sub:
            [missed && `${missed} did not attend`, cancelled && `${cancelled} cancelled`]
              .filter(Boolean)
              .join(" · ") || "no cancellations",
        },
        {
          label: "Goal results",
          value: `${rated} of ${came.length * goals.length}`,
          sub: unrated.length
            ? `${unrated.map((x) => `G${x.n}`).join(", ")} not measured yet`
            : "every goal measured",
        },
        {
          label: "Notes",
          value: `${sessions.filter(signed).length} signed`,
          sub: due ? `${due} to finish` : "none outstanding",
        },
      ]}
    />
  );
}

function GoalProgress({ p, sessions }: Props) {
  const goals = liveGoals(p);
  if (!goals.length) return null;
  return (
    <UCard
      title={
        <>
          Goal progress{" "}
          <span className="ml-2 text-small font-normal text-ink-500">from session results</span>
        </>
      }
    >
      <ul className="divide-y divide-border">
        {goals.map((g, i) => {
          const { label, tone } = goalStanding(g, sessions);
          return (
            <li
              key={g.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0 md:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_8.5rem]"
            >
              <GoalNumber n={i + 1} />
              <span className="text-body font-bold text-ink-900">{g.title}</span>
              <div className="max-md:order-last max-md:col-span-3">
                <GoalMeter g={g} sessions={sessions} />
              </div>
              <Chip tone={tone}>{label}</Chip>
            </li>
          );
        })}
      </ul>
    </UCard>
  );
}

function SessionTable({ p, sessions }: Props) {
  const { go, sessionBase } = useUnified();
  const goals = liveGoals(p);
  const left = Math.max(0, (p.ot.sessions ?? 0) - p.booked);
  const total = Math.max(p.ot.sessions ?? 0, sessions.length);
  const kinds = [...new Set(sessions.map((s) => s.modality))];
  const reviewOn = p.reviewDate || schedule(p).review;
  // The review falls at the first visit on or after its date.
  const reviewAt = sessions.find(
    (s) => s.attendance !== "Cancelled" && dayKey(s.start) >= reviewOn,
  );
  const sub = [
    p.ot.sessions ? `${p.ot.sessions} planned` : "",
    `${p.booked} booked`,
    `${sessions.filter(attended).length} attended`,
    kinds[0] && kinds.length === 1 ? `all ${place(kinds[0])}` : "",
    p.ot.minutes ? `${p.ot.minutes} min` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="@container overflow-hidden rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
        <h2 className="text-section font-bold text-ink-900">Sessions</h2>
        <p className="min-w-0 flex-1 text-small text-ink-500">{sub}</p>
        {left > 0 && (
          <Button size="sm" variant="soft" onClick={() => go("plan", "pl-book")}>
            Book {left} more
          </Button>
        )}
      </header>
      {sessions.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full text-body @max-xl:block">
            <thead className="bg-sunken @max-xl:hidden">
              <tr>
                {["Session", "When", "Attendance", "Goal results", "Note"].map((x) => (
                  <th key={x} className={cn(th, "first:pl-5")}>
                    {x}
                  </th>
                ))}
                <th className={th}>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="@max-xl:block">
              {sessions.map((s, i) => {
                const today = isToday(s.start);
                const now =
                  isOpenVisit(s) && (today || ["Arrived", "In Progress"].includes(s.attendance));
                const rated = goals.filter((g) => has(s, g.id)).length;
                const state = attendanceWords[s.attendance] ?? {
                  text: s.attendance,
                  tone: "neutral" as const,
                };
                return (
                  <tr
                    key={s.id}
                    // In a narrow column each row is a card: number and action, then when and how it went.
                    className={cn(
                      "border-t border-border @max-xl:grid @max-xl:grid-cols-[minmax(0,1fr)_auto] @max-xl:items-center @max-xl:gap-x-3 @max-xl:gap-y-1.5 @max-xl:px-4 @max-xl:py-3",
                      now && "bg-accent-tint/40",
                    )}
                  >
                    <td
                      className={cn(
                        td,
                        "py-3 pl-5 font-bold whitespace-nowrap text-ink-900 @max-xl:p-0",
                      )}
                    >
                      Session {i + 1} of {total}
                    </td>
                    <td
                      className={cn(
                        td,
                        "py-3 text-ink-900 @max-xl:order-1 @max-xl:col-span-2 @max-xl:p-0",
                      )}
                    >
                      {today && <span className="font-bold">Today · </span>}
                      {dayOnly(s.start)}, {timeOfDay(s.start)}{" "}
                      {s.id === reviewAt?.id && <Chip tone="watch">Review</Chip>}
                      {kinds.length > 1 && (
                        <span className="block text-caption text-ink-500">{place(s.modality)}</span>
                      )}
                    </td>
                    <td className={cn(td, "py-3 @max-xl:order-2 @max-xl:p-0")}>
                      <Chip tone={state.tone}>
                        {state.text}
                        {s.late && attended(s) ? " · late" : ""}
                      </Chip>
                    </td>
                    <td
                      className={cn(
                        td,
                        "py-3 font-bold text-ink-900 tabular-nums @max-xl:order-4 @max-xl:col-span-2 @max-xl:p-0",
                      )}
                    >
                      <span className="font-normal text-ink-500 @xl:hidden">Goal results: </span>
                      {attended(s) || rated ? `${rated} of ${goals.length}` : "—"}
                    </td>
                    <td
                      className={cn(
                        td,
                        "py-3 text-ink-900 @max-xl:order-3 @max-xl:p-0 @max-xl:text-right",
                      )}
                    >
                      <NoteChip s={s} now={now} />
                      {s.recording !== "Off" && (
                        <span className="mt-0.5 block text-caption text-ink-500">
                          Recording: {s.recording.toLowerCase()}
                        </span>
                      )}
                    </td>
                    <td className={cn(td, "py-3 pr-4 text-right @max-xl:p-0")}>
                      <ButtonLink
                        size="sm"
                        variant={now ? "primary" : "soft"}
                        href={`${sessionBase}/${s.id}`}
                        aria-label={`${action(s, now)}, session ${i + 1}`}
                      >
                        {action(s, now)}
                      </ButtonLink>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-5 mt-0 rounded-(--radius-field) border border-dashed border-border-strong p-6 text-center text-small text-ink-700">
          No sessions booked yet.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-accent hover:underline"
            onClick={() => go("plan", "pl-book")}
          >
            Book them from the plan
          </button>
        </p>
      )}
      {reviewOn && !reviewAt && sessions.length > 0 && (
        <p className="border-t border-border px-5 py-3 text-small text-ink-500">
          Review due {planDay(reviewOn)}, after the last session.
        </p>
      )}
    </section>
  );
}

/** A visit's Brisbane day as YYYY-MM-DD, to compare with the plan's own dates. */
const dayKey = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date(iso));

const action = (s: PlanSessionRow, now: boolean) =>
  now ? "Record session" : isOpenVisit(s) ? "Open" : noteDue(s) ? "Finish note" : "View";

function NoteChip({ s, now }: { s: PlanSessionRow; now: boolean }) {
  if (signed(s)) return <Chip tone="healthy">{s.record}</Chip>;
  if (attended(s) && overdue(s)) return <Chip tone="over">Late</Chip>;
  if (s.record !== "Not Started")
    return <Chip tone="watch">{s.record === "Draft" ? "Draft" : "Awaiting review"}</Chip>;
  return now || attended(s) ? <Chip tone="watch">Not started</Chip> : <>—</>;
}
