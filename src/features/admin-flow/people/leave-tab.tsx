"use client";

import {
  CalendarX2,
  Check,
  ChevronDown,
  CircleCheck,
  Mail,
  MessageSquare,
  TriangleAlert,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { Actor } from "@/lib/admin-flow/actions";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import {
  daysWaiting,
  leaveChecks,
  leaveNotReady,
  LEAVE_NOTICE_DAYS,
  leaveVisits,
  notDecidedInTime,
  planReady,
  spanLabel,
  spanOf,
} from "@/lib/admin-flow/people";
import { clock, dayShort } from "@/lib/admin-flow/time";
import { CLINICAL_LEAD, type FlowState, type LeaveRequest } from "@/lib/admin-flow/types";
import { act, setQueryParam, useQueryParam } from "../use-flow";
import { Empty, Initials } from "../ui";
import { AfterTile, afterGrid, Callout, ReasonDialog, Step, Tag, type Tone } from "./bits";
import { PlanRow } from "./plan-visit";

const short = (type: string) =>
  type.replace(/ leave$/, "").replace("Personal or carer's", "Personal");
const names = (list: string[]) =>
  list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;

export function askedLabel(askedD: number) {
  const n = daysWaiting(askedD);
  return askedD === 0
    ? "asked today"
    : `asked ${dayShort(askedD)}${n > 0 ? ` · ${n} business ${n === 1 ? "day" : "days"} ago` : ""}`;
}

/** Leave requests: check, plan every visit, then decide. */
export function LeaveTab({ state, actor }: { state: FlowState; actor: Actor }) {
  const wanted = useQueryParam("id");
  const [picked, setPicked] = useState<string | null>(null);
  const pending = state.leave.filter((l) => l.status === "pending");
  const late = pending.filter(notDecidedInTime).sort((a, b) => a.fromD - b.fromD);
  const open = pending
    .filter((l) => !notDecidedInTime(l))
    .sort((a, b) => (a.askedD === b.askedD ? a.fromD - b.fromD : b.askedD - a.askedD));
  const id = picked ?? wanted;
  const selected = pending.find((l) => l.id === id) ?? open[0] ?? late[0];
  const [showLate, setShowLate] = useState(false);
  const lateOpen = showLate || (selected ? late.includes(selected) : false);
  const choose = (l: LeaveRequest) => {
    setPicked(l.id);
    setQueryParam("id", l.id);
  };
  if (!selected)
    return <Empty>No leave requests are waiting. New ones appear here straight away.</Empty>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        <ul className="divide-y divide-border">
          {open.map((l) => (
            <LeaveRow
              key={l.id}
              state={state}
              l={l}
              on={l.id === selected.id}
              onClick={() => choose(l)}
            />
          ))}
        </ul>
        {late.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={lateOpen}
              onClick={() => setShowLate(!lateOpen)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 border-t border-border bg-over-bg px-4 py-3 text-left text-body font-semibold text-over"
            >
              <TriangleAlert className="size-4.5 flex-none" aria-hidden="true" />
              <span className="flex-1">{late.length} not decided in time</span>
              <ChevronDown
                className={cn("size-4.5 transition-transform", lateOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {lateOpen ? (
              <ul className="divide-y divide-border">
                {late.map((l) => (
                  <LeaveRow
                    key={l.id}
                    state={state}
                    l={l}
                    on={l.id === selected.id}
                    onClick={() => choose(l)}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3.5 text-small text-ink-500">
                {names(late.map((l) => firstName(therapistOf(state, l.therapistId)?.name ?? "")))}.
                Their dates have started or passed: record what was taken, or decline.
              </p>
            )}
          </>
        )}
      </div>
      <LeaveDetail key={selected.id} state={state} l={selected} actor={actor} />
    </div>
  );
}

function LeaveRow({
  state,
  l,
  on,
  onClick,
}: {
  state: FlowState;
  l: LeaveRequest;
  on: boolean;
  onClick: () => void;
}) {
  const t = therapistOf(state, l.therapistId);
  const n = leaveNotReady(state, l).length;
  const late = notDecidedInTime(l);
  const tag: { label: string; tone: Tone } = late
    ? { label: l.toD < 0 ? "Passed" : "Started", tone: "over" }
    : n
      ? { label: `${n} not ready`, tone: "watch" }
      : { label: "Ready", tone: "healthy" };
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 border-l-4 px-3.5 py-3.5 text-left",
          on ? "border-l-accent bg-accent-tint" : "border-l-transparent hover:bg-sunken",
        )}
      >
        <Initials name={t?.name ?? ""} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold text-ink-900">{t?.name}</span>
          <span className="block truncate text-small text-ink-500">
            {short(l.type)} · {spanLabel(l.fromD, l.toD)}
          </span>
        </span>
        <Tag tone={tag.tone}>{tag.label}</Tag>
      </button>
    </li>
  );
}

function LeaveDetail({ state, l, actor }: { state: FlowState; l: LeaveRequest; actor: Actor }) {
  const [declining, setDeclining] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = therapistOf(state, l.therapistId);
  if (!t) return null;
  const who = firstName(t.name);
  const late = notDecidedInTime(l);
  const c = leaveChecks(state, t, { ...spanOf(l), type: l.type, askedD: l.askedD, id: l.id });
  const visits = late && l.toD < 0 ? [] : leaveVisits(state, l);
  const not = late && l.toD < 0 ? [] : leaveNotReady(state, l);
  const planned = visits.filter((v) => planReady(l.plans[v.id])).length;
  const toPlan = visits.filter((v) => !l.plans[v.id]).length;
  const family = visits.length - planned - toPlan;
  const covers = names([
    ...new Set(
      visits.flatMap((v) => {
        const name = therapistOf(state, l.plans[v.id]?.therapistId)?.name;
        return name ? [firstName(name)] : [];
      }),
    ),
  ]);
  const short = c.kind && c.after !== null && c.after < 0;
  const lowNotice = l.type === "Annual leave" && c.notice < LEAVE_NOTICE_DAYS;
  return (
    <article className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-5">
        <Initials name={t.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-h2 font-bold text-ink-900">
            {t.name} · {l.type}
          </h2>
          <p className="mt-0.5 text-body text-ink-700">
            {spanLabel(l.fromD, l.toD, true)}
            {l.part !== "day" &&
              ` · ${l.part === "hours" ? `${clock(l.fromMin ?? 0)} to ${clock(l.toMin ?? 0)}` : l.part}`}{" "}
            · {l.workDays} working {l.workDays === 1 ? "day" : "days"} · {askedLabel(l.askedD)}
            {l.note && ` · "${l.note}"`}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-small text-ink-500">
            <UserCheck className="size-4 flex-none" aria-hidden="true" />
            Decided by {actor.name} (HR)
            {actor.name !== CLINICAL_LEAD && ` · ${CLINICAL_LEAD}, clinical lead, is told`}
          </p>
        </div>
        <Tag tone={late ? "over" : "available"}>
          {late ? "Not decided in time" : "Days held while you decide"}
        </Tag>
      </header>
      <Step n={1} title="Check">
        <ul className="flex flex-wrap gap-2.5">
          {c.kind && (
            <CheckChip ok={!short}>
              {short
                ? `Only ${t.leave[c.kind].left} days left, ${l.workDays} asked for`
                : `Balance: ${c.after} days (${(c.after ?? 0) * 8} h) left after`}
            </CheckChip>
          )}
          {!c.kind && <CheckChip ok>Not taken from a balance</CheckChip>}
          <CheckChip ok={!lowNotice}>
            Notice: {Math.max(0, c.notice)} {c.notice === 1 ? "day" : "days"}
            {lowNotice && `, ${LEAVE_NOTICE_DAYS} needed`}
          </CheckChip>
          <CheckChip ok={c.away.length === 0}>
            {c.away.length
              ? `${names(c.away.map((x) => x.who.name))} ${c.away.length === 1 ? "is" : "are"} away then too`
              : `No other ${t.discipline} ${t.area} away`}
          </CheckChip>
          {c.reports.length > 0 && (
            <CheckChip ok={false}>
              {c.reports.length} {c.reports.length === 1 ? "report" : "reports"} due · {who}{" "}
              finishes {c.reports.length === 1 ? "it" : "them"} first
            </CheckChip>
          )}
          {c.count.skipped.map((x) => (
            <CheckChip key={x.d} ok>
              {x.name} isn&apos;t counted
            </CheckChip>
          ))}
        </ul>
      </Step>
      <Step
        n={2}
        title={
          visits.length
            ? `Plan the ${visits.length} booked ${visits.length === 1 ? "visit" : "visits"}`
            : "No booked visits to plan"
        }
        aside={
          visits.length > 0 && (
            <>
              {planned > 0 && <Tag tone="healthy">{planned} planned</Tag>}
              {family > 0 && <Tag tone="watch">{family} waiting for family</Tag>}
              {toPlan > 0 && <Tag tone="over">{toPlan} to plan</Tag>}
            </>
          )
        }
      >
        {visits.length ? (
          <ul className="overflow-hidden rounded-card border border-border">
            {visits.map((v) => (
              <PlanRow key={v.id} state={state} leave={l} visit={v} />
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-500">
            {late && l.toD < 0
              ? "Those dates have passed."
              : `${who} has no visits on ${l.fromD === l.toD ? "that day" : "those days"}.`}
          </p>
        )}
      </Step>
      <Step
        n={3}
        title="Decide"
        aside={
          <>
            <Button onClick={() => setDeclining(true)}>Decline…</Button>
            {late ? (
              <Button variant="primary" onClick={() => setRecording(true)}>
                <Check className="size-4" aria-hidden="true" />
                Record what was taken
              </Button>
            ) : (
              <Button
                variant="primary"
                loading={busy}
                disabled={not.length > 0 || !!short}
                onClick={async () => {
                  setBusy(true);
                  await act({ type: "leave.approve", id: l.id });
                  setBusy(false);
                }}
              >
                <Check className="size-4" aria-hidden="true" />
                {not.length
                  ? `Approve · ${not.length} ${not.length === 1 ? "visit" : "visits"} not ready`
                  : short
                    ? "Approve · not enough leave"
                    : "Approve leave"}
              </Button>
            )}
          </>
        }
      >
        {late ? (
          <Callout tone="over" icon={TriangleAlert} title="This wasn't decided before it started">
            Record how many days {who} took, or decline.{" "}
            {l.toD >= 0 && visits.length > 0
              ? "Visits still to come go to Change requests as urgent."
              : ""}
          </Callout>
        ) : (
          <>
            <p className="text-body text-ink-700">
              Decline asks for a reason and lets you suggest other dates. {who} sees it on their
              Leave tab. After you approve, and not before:
            </p>
            <ul className={afterGrid}>
              <AfterTile icon={MessageSquare}>
                {visits.length
                  ? "Families get a text with the new time"
                  : "No families need telling"}
              </AfterTile>
              <AfterTile icon={UserCheck}>
                {covers
                  ? `${covers} ${covers.includes(" and ") ? "are" : "is"} told`
                  : `${who} is told`}
              </AfterTile>
              <AfterTile icon={CalendarX2}>Days blocked on every calendar</AfterTile>
              <AfterTile icon={Mail}>
                {l.away ? `${who}'s away message turns on` : `${who} hasn't set an away message`}
              </AfterTile>
            </ul>
          </>
        )}
      </Step>
      {declining && (
        <ReasonDialog
          title="Decline this leave"
          description={`${who} sees the reason on their Leave tab, and the days are free again.`}
          confirm="Decline"
          extra={{
            label: "Suggest other dates (optional)",
            placeholder: "For example: any week from Mon 18 Jan works",
          }}
          onSend={(reason, other) =>
            act({ type: "leave.decline", id: l.id, reason, other: other || undefined })
          }
          onClose={() => setDeclining(false)}
        />
      )}
      {recording && <RecordTaken l={l} name={who} onClose={() => setRecording(false)} />}
    </article>
  );
}

function CheckChip({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CircleCheck : TriangleAlert;
  return (
    <li
      className={cn(
        "inline-flex min-h-10 items-center gap-2 rounded-control border px-3 py-2 text-small font-semibold",
        ok
          ? "border-healthy-dot/40 bg-healthy-bg/50 text-ink-900"
          : "border-watch-dot/50 bg-watch-bg/50 text-watch",
      )}
    >
      <Icon
        className={cn("size-4 flex-none", ok ? "text-healthy" : "text-watch")}
        aria-hidden="true"
      />
      <span>{children}</span>
    </li>
  );
}

function RecordTaken({ l, name, onClose }: { l: LeaveRequest; name: string; onClose: () => void }) {
  const [days, setDays] = useState(l.workDays);
  const [busy, setBusy] = useState(false);
  const steps = Array.from({ length: Math.ceil(l.workDays) }, (_, i) => i + 1);
  return (
    <Dialog
      title="Record what was taken"
      description={`${name} asked for ${spanLabel(l.fromD, l.toD, true)}. Choose the working days really taken.`}
      size="sm"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await act({ type: "leave.record", id: l.id, days });
              setBusy(false);
              if (ok) onClose();
            }}
          >
            Record {days} {days === 1 ? "day" : "days"}
          </Button>
        </>
      }
    >
      <Select
        value={days}
        aria-label="Days taken"
        className="h-10"
        onChange={(e) => setDays(Number(e.target.value))}
      >
        {[...new Set([0, ...steps.filter((n) => n < l.workDays), l.workDays])].map((n) => (
          <option key={n} value={n}>
            {n === 0
              ? "None: they worked"
              : `${n} ${n === 1 ? "day" : "days"}${n === l.workDays ? " (all of it)" : ""}`}
          </option>
        ))}
      </Select>
      <p className="mt-3 text-small text-ink-500">
        This comes off their balance. Public holidays aren&apos;t counted.
      </p>
    </Dialog>
  );
}
