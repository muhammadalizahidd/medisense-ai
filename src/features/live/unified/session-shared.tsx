"use client";

import { createContext, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { SessionFull } from "@/lib/live/sessions";
import { atBrisbane, brisbaneDay, brisbaneMinutes, timeOfDay } from "@/lib/live/time";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";

/**
 * The plan behind a session: the goals it measures, the earlier sessions (for the result before
 * this one), what the plan set out to do, and how to refresh them after a change.
 */
export const SessionPlan = createContext<{
  goals: PlanFullDto["goals"];
  sessions: PlanSessionRow[];
  interventions: string[];
  /** The plan is in force, so every goal needs a result or a reason before signing. */
  active: boolean;
  reload: () => void;
}>({
  goals: [],
  sessions: [],
  interventions: [],
  active: false,
  reload: () => undefined,
});

export const liveGoals = (goals: PlanFullDto["goals"]) =>
  goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

export type PostFn = (body: unknown, ok: string) => Promise<boolean>;
export type StepId = "checkin" | "record" | "goals" | "note";

export const ENDED = ["Completed", "Partially Completed", "Safety Stop", "No Show", "Cancelled"];

export const isSigned = (s: SessionFull) => s.record === "Signed" || s.record === "Amended";

export const firstName = (s: SessionFull) => s.participant.split(" ")[0] ?? s.participant;

/** One calm panel per step, centred at a readable width, with its actions along the bottom. */
export function Panel({
  title,
  sub,
  children,
  hint,
  back,
  actions,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  /** A quiet line beside the actions: what pressing them does. */
  hint?: ReactNode;
  /** An action at the bottom left. */
  back?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="mx-auto w-full max-w-4xl rounded-card border border-border bg-surface p-6 max-sm:p-4 md:p-8">
      <h3 className="text-h2 font-bold text-ink-900">{title}</h3>
      {sub && <p className="mt-1 text-small text-ink-500">{sub}</p>}
      <div className="mt-5">{children}</div>
      {(hint || actions || back) && (
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {back}
          <div className="min-w-0 flex-1 basis-60 text-caption text-ink-500">{hint}</div>
          {actions}
        </div>
      )}
    </section>
  );
}

/** A saved value shown where the design has a field: it can't be typed into. */
export function ReadBox({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-11 items-center rounded-control border border-border bg-sunken px-3.5 py-2 text-small text-ink-900 tabular-nums">
      {children}
    </p>
  );
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * A recorded start or end time, editable in place. Changing what was recorded asks for a reason,
 * which is kept on the session.
 */
export function TimeField({
  s,
  which,
  post,
}: {
  s: SessionFull;
  which: "start" | "end";
  post: PostFn;
}) {
  const iso = which === "start" ? s.actualStart : s.actualEnd;
  const [value, setValue] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // The server needs both ends, so times are changed once the visit has ended.
  if (!iso || !s.actualStart || !s.actualEnd || !s.canEdit || isSigned(s))
    return <ReadBox>{iso ? timeOfDay(iso) : "–"}</ReadBox>;
  const saved = clock(brisbaneMinutes(new Date(iso)));
  const changed = value !== null && value !== "" && value !== saved;
  const label = which === "start" ? "Start time" : "End time";
  const save = async () => {
    const [h = 0, m = 0] = (value ?? saved).split(":").map(Number);
    const next = atBrisbane(brisbaneDay(new Date(iso)), h * 60 + m).toISOString();
    setBusy(true);
    const ok = await post(
      {
        type: "times",
        actualStart: which === "start" ? next : s.actualStart,
        actualEnd: which === "end" ? next : s.actualEnd,
        reason: reason.trim(),
      },
      "Time changed",
    );
    setBusy(false);
    if (ok) {
      setValue(null);
      setReason("");
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <input
        type="time"
        aria-label={label}
        className={cn(inputClass, "tabular-nums")}
        value={value ?? saved}
        onChange={(e) => setValue(e.target.value)}
      />
      {changed && (
        <div className="flex flex-wrap gap-2">
          <div className="min-w-40 flex-1">
            <input
              className={inputClass}
              aria-label={`Reason for changing the ${label.toLowerCase()}`}
              placeholder="Why it changed"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <Button variant="soft" disabled={busy || reason.trim().length < 5} onClick={save}>
            Save time
          </Button>
        </div>
      )}
    </div>
  );
}
