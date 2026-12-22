"use client";

import { Send, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  describeWeekChange,
  visitsOutsideWeek,
  WEEKDAY_LONG,
  weekHours,
  weekOn,
} from "@/lib/admin-flow/people";
import {
  clock,
  dayFromIso,
  dayShort,
  isoOfDay,
  mondayOf,
  weekdayName,
} from "@/lib/admin-flow/time";
import type { DayHours, FlowState, Therapist } from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { FlowProgram } from "../ui";
import { DayBar, Tag } from "./bits";

const TIMES = Array.from({ length: 25 }, (_, i) => 7 * 60 + i * 30);
const hours = (h: DayHours | undefined) => (h ? (h.end - h.start) / 60 : 0);

/** A change of working hours: the week, what it removes and the visits it touches. HR decides. */
export function HoursForm({
  state,
  t,
  admin = false,
  onDone,
}: {
  state: FlowState;
  t: Therapist;
  /** Written by admin for the therapist, from their staff record. */
  admin?: boolean;
  onDone?: () => void;
}) {
  const firstMonday = mondayOf(7);
  const [ongoing, setOngoing] = useState<"ongoing" | "period">("ongoing");
  const [from, setFrom] = useState(isoOfDay(firstMonday));
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const fromD = from ? dayFromIso(from) : firstMonday;
  const toD = ongoing === "period" && to ? dayFromIso(to) : null;
  const now = weekOn(t, fromD);
  const [edited, setEdited] = useState<DayHours[] | null>(null);
  const week = edited ?? now;
  const changes = describeWeekChange(now, week);
  const a = weekHours(now);
  const b = weekHours(week);
  const visits = changes.length ? visitsOutsideWeek(state, t, week, fromD, toD) : [];
  const waiting = state.hoursRequests.find((h) => h.therapistId === t.id && h.status === "pending");
  const whose = admin ? "" : "you are ";
  const bad = week.some((h) => h.start >= h.end);
  const errors = {
    from: fromD < 1 ? "Choose a date from tomorrow" : undefined,
    to: ongoing === "period" && (toD === null || toD < fromD) ? "Choose an end date" : undefined,
    reason: reason.trim() ? undefined : "Add a reason for HR",
  };
  const set = (wd: number, next: Partial<DayHours>) =>
    setEdited(week.map((x) => (x.wd === wd ? { ...x, ...next } : x)));
  const reset = () => {
    setEdited(null);
    setReason("");
    setTo("");
    setTried(false);
    onDone?.();
  };
  const send = async () => {
    setTried(true);
    if (errors.from || errors.to || errors.reason || !changes.length || bad) return;
    setBusy(true);
    const ok = await act({
      type: "hours.request",
      therapistId: t.id,
      week,
      ongoing: ongoing === "ongoing",
      fromD,
      toD,
      reason,
    });
    setBusy(false);
    if (ok) reset();
  };
  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-[auto_11rem_minmax(0,1fr)]">
        <div>
          <p className="mb-1 text-caption font-semibold text-ink-700">Type of change</p>
          <Segmented
            label="Type of change"
            options={[
              { id: "ongoing", label: "Ongoing" },
              { id: "period", label: "For a set period" },
            ]}
            value={ongoing}
            onChange={setOngoing}
          />
        </div>
        <div className="space-y-3">
          <Field label="Starts from" error={tried ? errors.from : undefined}>
            <DateInput
              value={from}
              min={isoOfDay(1)}
              aria-label="Starts from"
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          {ongoing === "period" && (
            <Field label="Until" error={tried ? errors.to : undefined}>
              <DateInput
                value={to}
                min={from}
                aria-label="Until"
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          )}
        </div>
        <Field label="Reason (seen by HR only)" error={tried ? errors.reason : undefined}>
          <input
            value={reason}
            aria-invalid={tried && !!errors.reason}
            placeholder="For example: study on Friday afternoons for Term 1"
            onChange={(e) => setReason(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="mt-5 overflow-hidden rounded-card border border-border">
        <div className="hidden grid-cols-[9rem_17rem_minmax(0,1fr)_7rem] items-center gap-4 bg-sunken px-4 py-2.5 label-caps text-ink-500 md:grid">
          <span>Day</span>
          <span>Hours</span>
          <span className="flex justify-between">
            <span>7 am</span>
            <span>1 pm</span>
            <span>7 pm</span>
          </span>
          <span className="text-right">Hours</span>
        </div>
        <ul className="divide-y divide-border">
          {[1, 2, 3, 4, 5].map((wd) => {
            const h = week.find((x) => x.wd === wd);
            const was = now.find((x) => x.wd === wd);
            const day = WEEKDAY_LONG[wd] ?? "";
            const changed = hours(h) !== hours(was) || h?.start !== was?.start;
            return (
              <li
                key={wd}
                className="grid items-center gap-x-4 gap-y-2.5 px-4 py-3 md:grid-cols-[9rem_17rem_minmax(0,1fr)_7rem]"
              >
                <label className="flex min-h-9 cursor-pointer items-center gap-3 text-body font-semibold text-ink-900">
                  <input
                    type="checkbox"
                    checked={!!h}
                    onChange={() =>
                      setEdited(
                        h
                          ? week.filter((x) => x.wd !== wd)
                          : [...week, was ?? { wd, start: 9 * 60, end: 17 * 60 }].sort(
                              (x, y) => x.wd - y.wd,
                            ),
                      )
                    }
                    className="size-5 accent-(--color-accent-fill)"
                  />
                  {day}
                </label>
                {h ? (
                  <div className="flex items-center gap-2 text-small text-ink-700">
                    <Select
                      value={h.start}
                      aria-label={`${day} start`}
                      className="h-10"
                      onChange={(e) => set(wd, { start: Number(e.target.value) })}
                    >
                      {TIMES.map((m) => (
                        <option key={m} value={m}>
                          {clock(m)}
                        </option>
                      ))}
                    </Select>
                    to
                    <Select
                      value={h.end}
                      aria-label={`${day} finish`}
                      className="h-10"
                      onChange={(e) => set(wd, { end: Number(e.target.value) })}
                    >
                      {TIMES.map((m) => (
                        <option key={m} value={m}>
                          {clock(m)}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : (
                  <span className="text-small text-ink-500">Not working</span>
                )}
                <DayBar now={was ?? null} next={h && h.start < h.end ? h : null} />
                <span
                  className={cn(
                    "text-small md:text-right",
                    h && h.start >= h.end
                      ? "font-semibold text-over"
                      : changed
                        ? "font-semibold text-watch"
                        : "text-ink-700",
                  )}
                >
                  {h && h.start >= h.end
                    ? "Finish is before start"
                    : `${hours(h)} h${hours(h) !== hours(was) ? ` · was ${hours(was)} h` : ""}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-small text-ink-700">
        <span aria-live="polite">
          Total <b className="text-ink-900">{b} h a week</b>
          {a !== b && <b className="text-watch"> · was {a} h</b>}
        </span>
        <span className="flex items-center gap-2">
          <i className="h-3.5 w-5 rounded-tag bg-accent-fill" aria-hidden="true" />
          Working
        </span>
        <span className="flex items-center gap-2">
          <i className="hatch-over h-3.5 w-5 rounded-tag" aria-hidden="true" />
          Hours {whose}removing
        </span>
        <span className="text-ink-500 md:ml-auto">Medisense is open Mon–Fri, 9 am – 5 pm</span>
      </div>

      {visits.length > 0 && visits[0] && (
        <div className="mt-4 rounded-card border border-watch-dot/50 bg-watch-bg/50 px-4 py-3.5">
          <p className="flex items-center gap-2.5 text-body font-semibold text-ink-900">
            <TriangleAlert className="size-5 text-watch" aria-hidden="true" />
            {visits.length} regular {visits.length === 1 ? "visit falls" : "visits fall"} in the
            hours {whose}removing
          </p>
          <p className="mt-0.5 text-small text-ink-700">
            From {dayShort(visits[0].visit.d)} {visits.length === 1 ? "this needs" : "these need"} a
            new time. After approval, admin offers the families new times.
            {!admin && " You don't need to contact them."}
          </p>
          <ul className="mt-2 divide-y divide-border">
            {visits.map(({ visit }) => (
              <li key={visit.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="w-40 text-body font-semibold text-ink-900">{visit.patient}</span>
                {visit.program && <FlowProgram program={visit.program} />}
                <span className="text-small text-ink-700">
                  {visit.type} · {visit.repeat ?? weekdayName(visit.d)}, {clock(visit.start)} ·{" "}
                  {visit.place}
                  {visit.suburb && visit.place !== "Telehealth" ? `, ${visit.suburb}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <p className="flex-1 text-small text-ink-500">
          {waiting
            ? "A change of hours is already waiting for HR. Withdraw it before sending another."
            : !changes.length
              ? "Change a day or a time to send a request."
              : admin
                ? "It joins Changes of hours, for a decision."
                : "Goes to HR for approval. You'll get a notification with the decision."}
        </p>
        <Button onClick={reset}>Cancel</Button>
        <Button
          variant="primary"
          loading={busy}
          disabled={!!waiting || !changes.length || bad}
          onClick={() => void send()}
        >
          <Send className="size-4" aria-hidden="true" />
          Send for approval
        </Button>
      </div>
    </div>
  );
}

/** Whether the form has been touched is shown beside its title. */
export function DraftTag({ children }: { children: React.ReactNode }) {
  return <Tag tone="watch">{children}</Tag>;
}
