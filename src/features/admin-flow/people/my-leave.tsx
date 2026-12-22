"use client";

import { CalendarDays, CircleCheck, ListChecks, Send, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { firstName } from "@/lib/admin-flow/derive";
import {
  hoursOn,
  LEAVE_NOTICE_DAYS,
  leaveChecks,
  nextHoliday,
  regionLabel,
  spanLabel,
  teamAway,
} from "@/lib/admin-flow/people";
import {
  addBusinessDays,
  clock,
  dayFromIso,
  dayLong,
  dayMonth,
  dayShort,
  isoOfDay,
  mondayOf,
  weekdayName,
} from "@/lib/admin-flow/time";
import {
  CLINICAL_LEAD,
  LEAVE_TYPES,
  type CheckFile,
  type FlowState,
  type LeavePart,
  type LeaveRequest,
  type LeaveType,
  type Therapist,
} from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { FlowProgram, Panel } from "../ui";
import { askedOn, FileField, Pick, Tag, useBusy, type Tone } from "./bits";

const PARTS: { id: LeavePart; label: string }[] = [
  { id: "day", label: "Whole day" },
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "hours", label: "Hours" },
];
const look: Record<LeaveRequest["status"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending: { label: "Waiting for HR", tone: "watch" },
  approved: { label: "Approved", tone: "healthy" },
  taken: { label: "Taken", tone: "neutral" },
  declined: { label: "Declined", tone: "neutral" },
};
const TIMES = Array.from({ length: 21 }, (_, i) => 8 * 60 + i * 30);
const n = (x: number, one: string) => `${x} ${x === 1 ? one : `${one}s`}`;

/** My leave: ask for days off with the same checks HR sees; sending holds the days at once. */
export function MyLeave({ state, t }: { state: FlowState; t: Therapist }) {
  const mine = state.leave
    .filter((l) => l.therapistId === t.id)
    .sort((a, b) => b.askedD - a.askedD || b.fromD - a.fromD);
  const saved = mine.find((l) => l.status === "draft") ?? null;
  // The form starts again from the saved draft whenever that changes, so nothing typed is mixed up.
  return <LeaveScreen key={saved?.id ?? "new"} state={state} t={t} mine={mine} saved={saved} />;
}

function LeaveScreen({
  state,
  t,
  mine,
  saved,
}: {
  state: FlowState;
  t: Therapist;
  mine: LeaveRequest[];
  saved: LeaveRequest | null;
}) {
  const start = Math.max(1, mondayOf(21));
  const [type, setType] = useState<LeaveType>(saved?.type ?? "Annual leave");
  const [from, setFrom] = useState(saved ? isoOfDay(saved.fromD) : "");
  const [to, setTo] = useState(saved ? isoOfDay(saved.toD) : "");
  const [part, setPart] = useState<LeavePart>(saved?.part ?? "day");
  const [fromMin, setFromMin] = useState(saved?.fromMin ?? 13 * 60);
  const [toMin, setToMin] = useState(saved?.toMin ?? 15 * 60);
  const [note, setNote] = useState(saved?.note ?? "");
  const [awayOn, setAwayOn] = useState(saved ? !!saved.away : true);
  const [awayText, setAwayText] = useState<string | null>(saved?.away ?? null);
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);

  const fromD = from ? dayFromIso(from) : null;
  const toD = to ? dayFromIso(to) : fromD;
  const span =
    fromD !== null && toD !== null && toD >= fromD
      ? { fromD, toD, part, fromMin, toMin, type, askedD: 0, id: saved?.id }
      : null;
  const c = span ? leaveChecks(state, t, span) : null;
  const who = firstName(t.name);
  const kindName = c?.kind === "personal" ? "personal leave" : "annual leave";
  const short = c !== null && c.after !== null && c.after < 0;
  const noticeOk = !c || type !== "Annual leave" || c.notice >= LEAVE_NOTICE_DAYS;
  let back = toD === null ? 0 : addBusinessDays(toD, 1);
  while (back < 400 && !hoursOn(t, back)) back = addBusinessDays(back, 1);
  const away =
    awayText ??
    (span
      ? `${who} is away ${span.fromD === span.toD ? `on ${dayLong(span.fromD)}` : `from ${spanLabel(span.fromD, span.toD).replace(" – ", " to ")}`} and back on ${dayLong(back)}. For anything urgent, please call Medisense on 07 3000 0000.`
      : "");
  const why =
    !fromD && fromD !== 0
      ? "Choose the first and last day."
      : !span
        ? "The last day is before the first day."
        : c?.count.hours === 0
          ? "You don't work then, so no leave is needed."
          : part === "hours" && toMin <= fromMin
            ? "The finish time must be after the start."
            : short
              ? `You don't have enough ${kindName}. Choose fewer days or unpaid leave.`
              : null;
  const send = async (draft: boolean) => {
    if (!span) return;
    setBusy(draft ? "draft" : "send");
    const ok = await act({
      type: "leave.create",
      therapistId: t.id,
      leaveType: type,
      fromD: span.fromD,
      toD: span.toD,
      part,
      ...(part === "hours" ? { fromMin, toMin } : {}),
      note,
      away: awayOn ? away : "",
      draft,
      id: saved?.id,
    });
    setBusy(null);
    if (ok && !draft) {
      setFrom("");
      setTo("");
      setNote("");
      setPart("day");
      setAwayText(null);
    }
  };

  const { annual, personal, training } = t.leave;
  const asking = c && c.kind ? c.count.days : 0;
  const holidays = nextHoliday();
  const team = teamAway(state, t, 0, 60);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Balance
          label="Annual leave"
          left={annual.left}
          of={annual.of}
          asking={c?.kind === "annual" ? asking : 0}
          sub={`${annual.of - annual.left} taken${c?.kind === "annual" && asking ? ` · ${asking} in this request` : ""}`}
        />
        <Balance
          label="Personal leave"
          left={personal.left}
          of={personal.of}
          asking={c?.kind === "personal" ? asking : 0}
          sub={`${personal.of - personal.left} taken · includes carer's leave`}
        />
        <Stat
          label="Training"
          big={String(training)}
          text={`${training === 1 ? "day" : "days"} used`}
          sub="Not taken from a balance"
        />
        <Stat
          label="Next public holiday"
          big={holidays[0] ? dayShort(holidays[0].d) : "None soon"}
          sub={
            holidays.length > 1
              ? `Then ${holidays
                  .slice(1, 3)
                  .map((h) => dayShort(h.d))
                  .join(", ")}`
              : ""
          }
        />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 rounded-card border border-border bg-surface p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-section font-semibold text-ink-900">Request leave</h2>
              <p className="text-small text-ink-500">
                Counted in your working hours, so part-time days count correctly. Public holidays
                are never counted.
              </p>
            </div>
            <Tag tone="watch">{saved ? "Draft saved · not sent" : "Draft · not sent"}</Tag>
          </div>
          <p className="mt-4 mb-2 text-caption font-semibold text-ink-700">Type of leave</p>
          <div role="radiogroup" aria-label="Type of leave" className="flex flex-wrap gap-2">
            {LEAVE_TYPES.map((x) => (
              <Pick key={x} on={type === x} onClick={() => setType(x)}>
                {x}
              </Pick>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <div className="w-44 max-sm:w-full">
              <Field label="First day">
                <DateInput
                  value={from}
                  min={isoOfDay(0)}
                  aria-label="First day"
                  onChange={(e) => {
                    setFrom(e.target.value);
                    if (!to || to < e.target.value) setTo(e.target.value);
                  }}
                />
              </Field>
            </div>
            <div className="w-44 max-sm:w-full">
              <Field label="Last day">
                <DateInput
                  value={to}
                  min={from || isoOfDay(0)}
                  aria-label="Last day"
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
            </div>
            <div>
              <p className="mb-1 text-caption font-semibold text-ink-700">How much of each day</p>
              <Segmented
                label="How much of each day"
                options={PARTS}
                value={part}
                onChange={setPart}
              />
            </div>
            <div className="min-w-52 flex-1">
              <Field label="Note for HR (optional)">
                <input
                  value={note}
                  maxLength={300}
                  placeholder="For example: family trip"
                  onChange={(e) => setNote(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>
          {part === "hours" && (
            <div className="mt-3 flex items-center gap-2 text-small text-ink-700">
              Away from
              <span className="w-32">
                <Time label="Away from" value={fromMin} onChange={setFromMin} />
              </span>
              to
              <span className="w-32">
                <Time label="Away until" value={toMin} onChange={setToMin} />
              </span>
              each day
            </div>
          )}

          {!span || !c ? (
            <p className="mt-4 rounded-card border border-dashed border-border-strong px-5 py-6 text-center text-small text-ink-500">
              Choose your days and the checks appear here, the same ones HR sees. For annual leave,
              ask at least {LEAVE_NOTICE_DAYS} days before it starts.{" "}
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent"
                onClick={() => {
                  setFrom(isoOfDay(start));
                  setTo(isoOfDay(start));
                }}
              >
                Start from {dayShort(start)}
              </button>
            </p>
          ) : (
            <>
              <div
                aria-live="polite"
                className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-card bg-sunken px-4 py-3.5 text-body text-ink-900"
              >
                <CalendarDays className="size-5 text-accent" aria-hidden="true" />
                <span>
                  <b className="text-section font-bold">
                    {part === "day" ? n(c.count.days, "working day") : n(c.count.days, "day")}
                  </b>{" "}
                  · {c.count.hours} h
                </span>
                <span className="flex-1 text-small text-ink-500">
                  {c.count.dates.length > 5
                    ? spanLabel(span.fromD, span.toD)
                    : c.count.dates.map((d) => dayShort(d)).join(", ")}
                  {c.count.skipped.map((x) => (
                    <span key={x.d} className="block">
                      {dayShort(x.d)} is {x.name}, not counted
                    </span>
                  ))}
                </span>
                {c.after !== null && (
                  <span className="text-small">
                    {c.kind === "personal" ? "Personal" : "Annual"} leave left after this:{" "}
                    <b className={cn("text-body font-bold", short && "text-over")}>
                      {n(Math.max(0, c.after), "day")} · {Math.round(Math.max(0, c.after) * 8)} h
                    </b>
                  </span>
                )}
              </div>
              <div className="mt-4 overflow-hidden rounded-card border border-border">
                <div className="flex items-center gap-2.5 bg-sunken px-4 py-3">
                  <ListChecks className="size-5 text-ink-700" aria-hidden="true" />
                  <h3 className="flex-1 text-body font-semibold text-ink-900">
                    Checked before you send
                  </h3>
                  <span className="text-small text-ink-500">HR sees the same checks</span>
                </div>
                <ul className="divide-y divide-border">
                  {c.after !== null && (
                    <Row
                      ok={!short}
                      title={short ? `Not enough ${kindName}` : `Enough ${kindName}`}
                      sub={
                        short
                          ? `${n(-c.after, "day")} more than you have`
                          : `${n(c.after, "day")} (${Math.round(c.after * 8)} h) left after this request`
                      }
                    />
                  )}
                  <Row
                    ok={noticeOk}
                    title={noticeOk ? "Enough notice" : "Short notice"}
                    sub={
                      type === "Annual leave"
                        ? `${n(c.notice, "day")} before it starts · ${LEAVE_NOTICE_DAYS} days needed for annual leave${noticeOk ? "" : ". You can still send it; HR decides."}`
                        : `${c.notice === 0 ? "Starts today" : `${n(c.notice, "day")} before it starts`} · no set notice for this type`
                    }
                  />
                  <Row
                    ok={c.away.length === 0}
                    title={
                      c.away.length === 0
                        ? `No one else in ${t.discipline} · ${regionLabel(t.area)} is away then`
                        : `${c.away.map((x) => x.who.name).join(", ")} ${c.away.length === 1 ? "is" : "are"} away then too`
                    }
                    sub={
                      c.away.length
                        ? `${t.discipline} · ${regionLabel(t.area)}. HR decides if there's enough cover.`
                        : undefined
                    }
                  />
                  <Row
                    ok={c.visits.length === 0}
                    title={
                      c.visits.length
                        ? `${n(c.visits.length, "booked visit")} on ${c.count.dates.length === 1 ? "that day" : "those days"}`
                        : "No booked visits then"
                    }
                    sub={
                      c.visits.length
                        ? "You don't need to move them. Admin plans each one before HR decides. Families are told only after approval."
                        : undefined
                    }
                  >
                    {c.visits.length > 0 && (
                      <ul className="mt-2 divide-y divide-watch-dot/30 rounded-control border border-watch-dot/40 bg-watch-bg/40">
                        {c.visits.map((v) => (
                          <li
                            key={v.id}
                            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2.5 text-small"
                          >
                            <b className="w-36 font-semibold text-ink-900">
                              {weekdayName(v.d).slice(0, 3)} {dayMonth(v.d).split(" ")[0]} ·{" "}
                              {clock(v.start)}
                            </b>
                            <span className="w-36 text-ink-900">{v.patient}</span>
                            <span className="flex flex-1 flex-wrap items-center gap-2 text-ink-700">
                              {v.program && <FlowProgram program={v.program} />}
                              {v.type} · {v.place}
                              {v.suburb && v.place !== "Telehealth" ? `, ${v.suburb}` : ""}
                            </span>
                            <b className="font-semibold text-watch">Admin plans</b>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Row>
                  <Row
                    ok={c.reports.length === 0}
                    title={
                      c.reports.length
                        ? `${n(c.reports.length, "report")} due while you're away`
                        : "No reports due while you're away"
                    }
                    sub={
                      c.reports.length
                        ? `${c.reports.map((r) => `${r.title} · due ${dayShort(r.dueD)}`).join("; ")}. Finish ${c.reports.length === 1 ? "it" : "them"} before ${dayShort(addBusinessDays(span.fromD, -1))}, or ask ${firstName(CLINICAL_LEAD)} to take ${c.reports.length === 1 ? "it" : "them"}.`
                        : undefined
                    }
                  />
                </ul>
              </div>
              <div className="mt-4 flex gap-4 rounded-card border border-border px-4 py-4">
                <Switch
                  on={awayOn}
                  label="Away message for families"
                  onToggle={() => setAwayOn(!awayOn)}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-body font-semibold text-ink-900">Away message for families</p>
                  <p className="text-small text-ink-500">
                    Sent when a family messages you while you&apos;re away. Urgent messages go to
                    admin.
                  </p>
                  {awayOn && (
                    <textarea
                      rows={2}
                      maxLength={500}
                      aria-label="Away message"
                      value={away}
                      onChange={(e) => setAwayText(e.target.value)}
                      className={cn(inputClass, "mt-2.5 h-auto py-2")}
                    />
                  )}
                </div>
              </div>
            </>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p
              className={cn(
                "min-w-60 flex-1 text-small",
                why && span ? "text-over" : "text-ink-500",
              )}
            >
              {why ??
                "When you send it, those days are held: no new visits can be booked on them while HR decides."}
            </p>
            <Button disabled={!span} loading={busy === "draft"} onClick={() => void send(true)}>
              Save draft
            </Button>
            <Button
              variant="primary"
              disabled={!!why}
              loading={busy === "send"}
              onClick={() => void send(false)}
            >
              <Send className="size-4" aria-hidden="true" />
              Send request
            </Button>
          </div>
        </section>
        <aside className="space-y-4">
          <Panel title="My requests">
            {mine.length === 0 ? (
              <p className="text-small text-ink-500">You haven&apos;t asked for leave yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {mine.map((l) => (
                  <Mine key={l.id} l={l} />
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="How leave works">
            <ol className="list-decimal space-y-1 pl-5 text-small text-ink-700">
              <li>You send the request. The days are held.</li>
              <li>Admin plans every booked visit: moves it or finds cover.</li>
              <li>HR approves or declines. You get a notification.</li>
              <li>Once approved, families are told and the days are blocked on your calendar.</li>
            </ol>
            <p className="mt-3 text-small text-ink-500">
              Sick on the day? Use I&apos;m unwell today on your Today screen.
            </p>
          </Panel>
          <Panel title="Who's away in my team">
            {team.length === 0 ? (
              <p className="text-small text-ink-500">Nobody in the next two months.</p>
            ) : (
              <ul className="divide-y divide-border">
                {team.map(({ who: x, l }) => (
                  <li
                    key={l.id}
                    className="flex items-start justify-between gap-3 py-2.5 text-small"
                  >
                    <span>
                      <b className="block font-semibold text-ink-900">{x.name}</b>
                      <span className="text-ink-500">{spanLabel(l.fromD, l.toD)}</span>
                    </span>
                    <Tag tone={l.status === "pending" ? "watch" : "healthy"}>
                      {l.status === "pending" ? "Pending" : "Approved"}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-small text-ink-500">
              {t.discipline} · {regionLabel(t.area)}. Dates only, no reasons.
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function Time({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (m: number) => void;
}) {
  return (
    <Select
      value={value}
      aria-label={label}
      className="h-10"
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {TIMES.map((m) => (
        <option key={m} value={m}>
          {clock(m)}
        </option>
      ))}
    </Select>
  );
}

function Stat({
  label,
  big,
  text,
  sub,
  children,
}: {
  label: string;
  big: string;
  text?: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-card border border-border bg-surface px-5 py-4">
      <h2 className="label-caps text-ink-500">{label}</h2>
      <p className="mt-1 text-small text-ink-700">
        <b className="text-h2 font-bold text-ink-900">{big}</b> {text}
      </p>
      {children}
      <p className="mt-auto pt-2 text-small text-ink-500">{sub}</p>
    </section>
  );
}

function Balance({
  label,
  left,
  of,
  asking,
  sub,
}: {
  label: string;
  left: number;
  of: number;
  asking: number;
  sub: string;
}) {
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / of) * 100))}%`;
  return (
    <Stat
      label={label}
      big={String(left)}
      text={`days · ${Math.round(left * 8)} h left of ${of} days`}
      sub={sub}
    >
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
        <i className="bg-ink-500" style={{ width: pct(of - left) }} />
        <i className="hatch-watch" style={{ width: pct(Math.min(left, asking)) }} />
      </div>
    </Stat>
  );
}

function Row({
  ok,
  title,
  sub,
  children,
}: {
  ok: boolean;
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  const Icon = ok ? CircleCheck : TriangleAlert;
  return (
    <li className="flex gap-3 px-4 py-3">
      <Icon
        className={cn("mt-0.5 size-5 flex-none", ok ? "text-healthy" : "text-watch")}
        aria-label={ok ? "OK" : "Check this"}
      />
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink-900">{title}</p>
        {sub && <p className="text-small text-ink-500">{sub}</p>}
        {children}
      </div>
    </li>
  );
}

function Mine({ l }: { l: LeaveRequest }) {
  const [busy, run] = useBusy();
  const [file, setFile] = useState<CheckFile | null>(null);
  const s = look[l.status];
  const holidays = nextHoliday(l.fromD).filter((h) => h.d <= l.toD);
  return (
    <li className="py-3 text-small">
      <div className="flex items-start justify-between gap-3">
        <b className="font-semibold text-ink-900">
          {l.type} · {spanLabel(l.fromD, l.toD)}
        </b>
        <Tag tone={s.tone}>{s.label}</Tag>
      </div>
      <p className="mt-0.5 text-ink-500">
        {n(l.workDays, l.part === "day" ? "working day" : "day")} ·{" "}
        {l.via === "their profile" ? askedOn(l.askedD) : l.via}
      </p>
      {holidays.map((h) => (
        <p key={h.d} className="text-ink-500">
          {dayShort(h.d)} is a public holiday, not counted
        </p>
      ))}
      {l.status === "declined" && l.declineReason && (
        <p className="mt-1 text-ink-900">
          &ldquo;{l.declineReason}&rdquo; {l.decidedBy}
        </p>
      )}
      {l.certificateNeeded && (
        <div className="mt-2 space-y-2 rounded-control bg-watch-bg/60 p-3">
          <p className="font-semibold text-ink-900">
            More than 2 days in a row: add a medical certificate
          </p>
          <FileField value={file} onChange={setFile} label="Medical certificate" />
          <Button
            size="sm"
            variant="primary"
            disabled={!file}
            loading={busy === "certificate"}
            onClick={() => void run("certificate", { type: "leave.certificate", id: l.id, file })}
          >
            Add certificate
          </Button>
        </div>
      )}
      {(l.status === "pending" || l.status === "draft") && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void run("withdraw", { type: "leave.withdraw", id: l.id })}
          className="mt-1 cursor-pointer font-semibold text-accent hover:underline"
        >
          {l.status === "draft" ? "Delete draft" : "Withdraw request"}
        </button>
      )}
    </li>
  );
}
