"use client";

import { CalendarPlus, Check, FileText, Pencil } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { gasLevels, intervalText } from "@/lib/live/ot-flow";
import { todayInput } from "@/lib/live/time";
import type { GoalDto, PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, FigureRow, Lab, UCard, alertNote } from "./bits";
import { useUnified } from "./context";
import { ActionsFields } from "./plan-actions";
import {
  attended,
  dueText,
  goalStanding,
  isRevisable,
  liveGoals,
  planDay,
  schedule,
  settingLabel,
} from "./plan-bits";
import { EditPlanButton } from "./plan-edit-button";
import { GoalMeter, GoalNumber } from "./plan-goals";
import { SessionLine } from "./plan-visual";

/** The signed plan: the figures, each goal and how far it has come, then what surrounds them. */
export function PlanSummary({ p }: { p: PlanFullDto }) {
  const { setPlanReport } = useUnified();
  const live = liveGoals(p);
  const { dates, review } = schedule(p);
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-3.5">
      <Figures p={p} review={p.reviewDate || review} />

      <UCard
        id="pl-goals"
        title={
          <>
            Goals{" "}
            <span className="ml-2 text-small font-normal text-ink-500">
              baseline → latest → target
            </span>
          </>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <EditPlanButton p={p} />
            <Button variant="soft" onClick={() => setPlanReport(true)}>
              <FileText className="size-4" aria-hidden="true" /> View as report
            </Button>
          </div>
        }
      >
        {live.length > 0 ? (
          <div className="flex flex-col gap-3">
            {live.map((g, i) => (
              <SignedGoal key={g.id} p={p} g={g} n={i + 1} />
            ))}
          </div>
        ) : (
          <p className="text-small text-ink-500">This plan has no goals.</p>
        )}
        {isRevisable(p) && (
          <p className="mt-3 text-small text-ink-500">
            Editing the plan creates version {p.version + 1}, which you sign again. Version{" "}
            {p.version} stays as history.
          </p>
        )}
      </UCard>

      <BookCard p={p} dates={dates} review={review} />

      <UCard
        id="pl-actions"
        title="Home program and actions"
        action={
          <div className="flex items-center gap-3">
            <span className="text-small text-ink-500">editable after signing</span>
            <Button size="sm" variant="soft" onClick={() => setEditing((e) => !e)}>
              {editing ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Pencil className="size-3.5" aria-hidden="true" />
              )}
              {editing ? "Done" : "Edit"}
            </Button>
          </div>
        }
      >
        {editing ? <ActionsFields p={p} /> : <ActionsList p={p} />}
      </UCard>

      {p.rationale && (
        <UCard title="Why this plan">
          <p className="text-body whitespace-pre-line text-ink-900">{p.rationale}</p>
        </UCard>
      )}
    </div>
  );
}

/** Goals, sessions, visits and review at a glance. Counted from the record. */
function Figures({ p, review }: { p: PlanFullDto; review: string }) {
  const { sessions } = useUnified();
  const live = liveGoals(p);
  const { dates } = schedule(p);
  const count = new Map<string, number>();
  for (const g of live) {
    const { label } = goalStanding(g, sessions);
    count.set(label, (count.get(label) ?? 0) + 1);
  }
  const done = sessions.filter(attended).length;
  const ahead = sessions.filter((s) => ["Scheduled", "Confirmed"].includes(s.attendance)).length;
  const before = review ? dates.filter((d) => d <= review).length : 0;
  const figures = [
    {
      label: "Goals",
      value: String(live.length),
      sub: [...count].map(([k, n]) => `${n} ${k.toLowerCase()}`).join(" · "),
    },
    {
      label: "Sessions",
      value: `${done} of ${p.ot.sessions ?? sessions.length}`,
      sub: `${ahead} booked ahead`,
    },
    {
      label: "Visits",
      value: p.ot.interval || "Not set",
      sub: [
        p.ot.interval === "Weekly" && p.ot.days?.length
          ? intervalText(p.ot.interval, p.ot.days).replace(/^Weekly \((.*)\)$/, "$1")
          : "",
        p.ot.minutes ? `${p.ot.minutes} min` : "",
        settingLabel(p.setting).toLowerCase(),
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: "Review",
      value: review ? planDay(review) : "Not set",
      sub: before ? `after session ${before}` : "",
    },
  ];
  return <FigureRow figures={figures} />;
}

function SignedGoal({ p, g, n }: { p: PlanFullDto; g: GoalDto; n: number }) {
  const { sessions } = useUnified();
  const { label, tone } = goalStanding(g, sessions);
  const ways = p.interventions.filter((x) => x.goalIds.includes(g.id)).map((x) => x.name);
  const under = [g.context.trim(), dueText(g, p)].filter(Boolean).join(" · ");
  const levels = [...gasLevels]
    .reverse()
    .map((v) => ({ v, text: g.gas[String(v) as keyof GoalDto["gas"]].trim() }))
    .filter((x) => x.text);
  return (
    <article className="rounded-(--radius-field) border border-border px-4.5 py-3.5">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <GoalNumber n={n} />
        <h3 className="min-w-40 flex-1 text-section font-bold text-ink-900">{g.title}</h3>
        <Chip tone={tone}>{label}</Chip>
      </header>
      <div className="mt-2 grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          {under && <p className="text-small text-ink-500">{under}</p>}
          {ways.length > 0 && (
            <ul aria-label="How we'll get there" className="mt-1.5 flex flex-wrap gap-1.5">
              {ways.map((x) => (
                <li
                  key={x}
                  className="inline-flex min-h-8 items-center rounded-full border border-border-strong px-3 text-small font-medium text-ink-700"
                >
                  {x}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="self-center">
          <GoalMeter g={g} sessions={sessions} />
        </div>
      </div>
      <details className="mt-2.5">
        <summary className="cursor-pointer text-small font-semibold text-accent">
          Goal in full
        </summary>
        <div className="mt-2 text-small">
          <p className="text-ink-900">{g.description}</p>
          <p className="mt-1 text-ink-500">
            {[
              g.priority && `${g.priority} priority`,
              g.category,
              g.timeframe && `within ${g.timeframe}`,
              g.state,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {levels.length > 0 && (
            <ol aria-label="Goal attainment levels" className="mt-2 flex flex-col gap-0.5">
              {levels.map(({ v, text }) => (
                <li
                  key={v}
                  className={cn(
                    "grid grid-cols-[2.25rem_minmax(0,1fr)] gap-2 rounded-control px-2 py-1",
                    v === 0 && "bg-accent-tint",
                  )}
                >
                  <span className="font-semibold text-ink-700 tabular-nums">
                    {v > 0 ? `+${v}` : v}
                  </span>
                  <span className="text-ink-900">{text}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </details>
    </article>
  );
}

/** Booking what is still to book, over the planned dates. */
function BookCard({ p, dates, review }: { p: PlanFullDto; dates: string[]; review: string }) {
  const { planAct, go, sessions } = useUnified();
  const left = Math.max(0, (p.ot.sessions ?? 0) - p.booked);
  const [start, setStart] = useState(() => dates.find((d) => d >= todayInput()) ?? todayInput());
  const [time, setTime] = useState(p.ot.time || "10:00");
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const bookable = ["Active", "Under Review"].includes(p.state);
  return (
    <UCard
      id="pl-book"
      title={left > 0 && bookable ? "Book the sessions" : "Sessions"}
      sub={`${p.ot.sessions ?? 0} planned · ${p.booked} booked`}
      action={
        <Button size="sm" variant="soft" onClick={() => go("sessions")}>
          See sessions ({sessions.length})
        </Button>
      }
    >
      {left > 0 && bookable && (
        <div className="mb-4">
          <div className="grid gap-3 md:grid-cols-[1fr_160px_auto] md:items-end">
            <div>
              <Lab>First session</Lab>
              <DateInput
                aria-label="First session date"
                value={start}
                min={todayInput()}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>
            <div>
              <Lab>Time</Lab>
              <input
                type="time"
                className={inputClass}
                aria-label="Start time"
                value={time}
                step={900}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
            <Button
              variant="primary"
              disabled={busy || !start || !time}
              onClick={async () => {
                setBusy(true);
                const r = await planAct({ type: "book-sessions", start, time }, "Sessions booked");
                setBusy(false);
                if (r) setSkipped(Array.isArray(r.skipped) ? r.skipped.map(String) : []);
              }}
            >
              <CalendarPlus className="size-4" aria-hidden="true" /> Book {left} session
              {left === 1 ? "" : "s"}
            </Button>
          </div>
          <p className="mt-2 text-caption text-ink-500">
            {p.ot.interval === "Weekly" && p.ot.days?.length
              ? `${intervalText(p.ot.interval, p.ot.days)} at the same time`
              : `Same day and time ${p.ot.interval.toLowerCase() || "each week"}`}
            ; where you&apos;re busy, the nearest free time. Clashes are never double-booked.
          </p>
        </div>
      )}
      {skipped.length > 0 && (
        <p className={cn(alertNote, "mb-4")}>
          {skipped.length} session{skipped.length === 1 ? "" : "s"} couldn&apos;t be placed near{" "}
          {skipped.map((d) => dayOnly(d)).join(", ")}. Book {skipped.length === 1 ? "it" : "them"}{" "}
          from the Schedule.
        </p>
      )}
      {dates.length > 0 ? (
        <SessionLine dates={dates} booked={p.booked} review={review} />
      ) : (
        <p className="text-small text-ink-500">No dates were planned.</p>
      )}
    </UCard>
  );
}

/** The home program and actions to read, one per line. */
function ActionsList({ p }: { p: PlanFullDto }) {
  const rows = [
    ...p.ot.homeProgram.map((x) => ({ key: `h-${x}`, text: x, owner: "", due: "" })),
    ...p.ot.actions.map((x) => ({
      key: x.id,
      text: x.text,
      owner: x.owner || "Not assigned",
      due: x.due ?? "",
    })),
  ];
  if (!rows.length && !p.ot.notes.trim())
    return <p className="text-small text-ink-500">No actions or home program yet.</p>;
  return (
    <>
      <ul className="divide-y divide-dashed divide-border-strong text-body">
        {rows.map((x) => (
          <li key={x.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
            <span className="text-ink-900">{x.text}</span>
            {x.owner ? (
              <Chip tone="watch">
                {x.due ? `Follow-up · due ${planDay(x.due)}` : `Action · ${x.owner}`}
              </Chip>
            ) : (
              <span className="flex-none text-small text-ink-500">Home program</span>
            )}
          </li>
        ))}
      </ul>
      {p.ot.notes.trim() && (
        <p className="mt-3 text-small whitespace-pre-line text-ink-700">{p.ot.notes}</p>
      )}
    </>
  );
}

/** Opens the plan's PDF, the same document the report view shows. */
export function PlanPdfLink({ p }: { p: PlanFullDto }) {
  return (
    <ButtonLink
      variant="soft"
      href={`/api/care/plans/${p.id}/pdf?layout=paper`}
      target="_blank"
      rel="noopener"
    >
      <FileText className="size-4" aria-hidden="true" /> {p.signed ? "Open PDF" : "Preview PDF"}
    </ButtonLink>
  );
}
