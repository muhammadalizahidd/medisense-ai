"use client";

import { ListChecks, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { SortTh, useSort } from "@/components/ui/sort";
import { Field, inputClass } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import type { Actor } from "@/lib/admin-flow/actions";
import { therapistOf } from "@/lib/admin-flow/derive";
import {
  balanceKind,
  countLeave,
  dayBlocks,
  hrCounts,
  regionLabel,
  visitsInSpan,
} from "@/lib/admin-flow/people";
import {
  addBusinessDays,
  dateOf,
  dayFromIso,
  dayShort,
  isoOfDay,
  isWeekend,
  mondayOf,
  monthName,
  weekdayName,
} from "@/lib/admin-flow/time";
import {
  LEAVE_TYPES,
  type FlowState,
  type LeavePart,
  type LeaveType,
  type Therapist,
} from "@/lib/admin-flow/types";
import { QueueFilters, useQueueFilters } from "../queue-filters";
import { act, useQueryParam } from "../use-flow";
import { Empty, FlowHeader, FlowScreen, Initials, td, th } from "../ui";
import { Pick, Tag } from "./bits";
import { ChecksTab, RequiredChecksDialog } from "./checks-tab";
import { HoursDecision } from "./hours-decision";
import { LeaveTab } from "./leave-tab";

/** Everything about the team that waits for a decision: leave, hours, and registration and checks. */
export function PeopleHr() {
  return <FlowScreen>{(state, actor) => <Hr state={state} actor={actor} />}</FlowScreen>;
}

function Hr({ state, actor }: { state: FlowState; actor: Actor }) {
  const n = hrCounts(state);
  const tabs = [
    { id: "leave", label: "Leave requests", count: n.leave, alert: true },
    { id: "hours", label: "Changes of hours", count: n.hours },
    { id: "away", label: "Who's away" },
    { id: "balances", label: "Balances" },
    { id: "checks", label: "Registration and checks", count: n.checks, alert: true },
  ] as const;
  const [tab, setTab] = useTab<(typeof tabs)[number]["id"]>(tabs);
  const [adding, setAdding] = useState(false);
  const [required, setRequired] = useState(false);
  const checks = tab === "checks";
  return (
    <div className="space-y-4">
      <FlowHeader
        title="People and HR"
        sub={
          checks
            ? "Registration and checks waiting for review, expired or due for renewal."
            : "Leave and changes of hours waiting for a decision."
        }
        actions={
          checks ? (
            <Button onClick={() => setRequired(true)}>
              <ListChecks className="size-4" aria-hidden="true" />
              Required checks by therapy
            </Button>
          ) : (
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Record leave for a therapist
            </Button>
          )
        }
      />
      <Tabs
        label="People and HR"
        tabs={tabs}
        value={tab}
        onChange={(next) => {
          // An id belongs to the tab it was opened from.
          const url = new URL(window.location.href);
          url.searchParams.delete("id");
          window.history.replaceState(null, "", url);
          setTab(next);
        }}
      />
      <TabPanel id="leave" value={tab}>
        <LeaveTab state={state} actor={actor} />
      </TabPanel>
      <TabPanel id="hours" value={tab}>
        <HoursTab state={state} />
      </TabPanel>
      <TabPanel id="away" value={tab}>
        <WhosAway state={state} />
      </TabPanel>
      <TabPanel id="balances" value={tab}>
        <Balances state={state} />
      </TabPanel>
      <TabPanel id="checks" value={tab}>
        <ChecksTab state={state} actor={actor} />
      </TabPanel>
      {adding && <RecordLeave state={state} onClose={() => setAdding(false)} />}
      {required && <RequiredChecksDialog onClose={() => setRequired(false)} />}
    </div>
  );
}

function HoursTab({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  useEffect(() => {
    if (wanted) document.getElementById(`hours-${wanted}`)?.scrollIntoView({ block: "center" });
  }, [wanted]);
  const waiting = state.hoursRequests.filter((h) => h.status === "pending");
  const decided = state.hoursRequests.filter((h) => h.status !== "pending");
  return (
    <>
      {waiting.length === 0 && (
        <Empty>
          No changes of hours are waiting. Current hours stay until you approve a change.
        </Empty>
      )}
      {waiting.map((h) => {
        const t = therapistOf(state, h.therapistId);
        if (!t) return null;
        return (
          <article
            key={h.id}
            id={`hours-${h.id}`}
            className="rounded-card border border-border bg-surface p-5"
          >
            <header className="mb-4 flex flex-wrap items-center gap-3">
              <Initials name={t.name} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="text-h2 font-bold text-ink-900">{t.name}</h2>
                <p className="text-body text-ink-700">
                  {t.discipline} · {regionLabel(t.area)}
                </p>
              </div>
              <Link
                href={`/care/therapists/${t.id}`}
                className="text-small font-semibold text-accent"
              >
                Open staff record
              </Link>
            </header>
            <HoursDecision state={state} t={t} h={h} pattern />
          </article>
        );
      })}
      {decided.length > 0 && (
        <section className="rounded-card border border-border bg-surface">
          <h2 className="border-b border-border px-5 py-3.5 text-section font-semibold text-ink-900">
            Decided
          </h2>
          <ul className="divide-y divide-border">
            {decided.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <Initials name={therapistOf(state, h.therapistId)?.name ?? ""} />
                <span className="min-w-0 flex-1 text-body text-ink-900">
                  <span className="font-semibold">{therapistOf(state, h.therapistId)?.name}</span>
                  <span className="block text-small text-ink-500">
                    {h.summary} from {dayShort(h.fromD)}
                    {h.declineReason && ` · ${h.declineReason}`}
                  </span>
                </span>
                <Tag tone={h.status === "approved" ? "healthy" : "neutral"}>
                  {h.status === "approved" ? "Approved" : "Declined"}
                </Tag>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const cell = {
  leave: { cls: "hatch-away", label: "On leave" },
  held: { cls: "hatch-over", label: "Held: waiting for HR" },
  holiday: { cls: "bg-over-bg", label: "Public holiday or closure" },
  closure: { cls: "bg-over-bg", label: "Public holiday or closure" },
  off: { cls: "bg-sunken", label: "Doesn't work" },
} as const;

/** The next four weeks, one line per therapist with something in them. */
function WhosAway({ state }: { state: FlowState }) {
  const [week, setWeek] = useState(0);
  const from = mondayOf(0) + week * 7;
  const days = Array.from({ length: 28 }, (_, i) => from + i).filter((d) => !isWeekend(d));
  const last = days.at(-1) ?? from;
  const rows = state.therapists
    .filter((t) => t.status !== "invited" && t.status !== "inactive")
    .map((t) => ({
      t,
      leave: state.leave.filter(
        (l) =>
          l.therapistId === t.id &&
          ["pending", "approved", "taken"].includes(l.status) &&
          l.toD >= from &&
          l.fromD <= last,
      ),
    }))
    .filter((x) => x.leave.length);
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3.5">
        <h2 className="flex-1 text-section font-semibold text-ink-900">
          {dayShort(from)} to {dayShort(last)}
        </h2>
        <Button size="sm" onClick={() => setWeek(week - 4)}>
          Earlier
        </Button>
        <Button size="sm" disabled={week === 0} onClick={() => setWeek(0)}>
          Now
        </Button>
        <Button size="sm" onClick={() => setWeek(week + 4)}>
          Later
        </Button>
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-body text-ink-500">
          Nobody is away in these weeks.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-240 border-collapse text-small">
            <thead>
              <tr>
                <th className={cn(th, "sticky left-0 z-1")}>Therapist</th>
                {days.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className={cn(
                      "bg-sunken px-0 py-2 text-center text-caption font-semibold",
                      d === 0 ? "text-accent" : "text-ink-500",
                    )}
                  >
                    <span className="block">{weekdayName(d).slice(0, 1)}</span>
                    {dateOf(d)}
                    {(dateOf(d) <= 1 || d === from) && (
                      <span className="block font-normal">{monthName(d).slice(0, 3)}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ t }) => (
                <tr key={t.id} className="border-t border-border">
                  <th
                    scope="row"
                    className="sticky left-0 z-1 bg-surface px-5 py-2.5 text-left font-semibold whitespace-nowrap text-ink-900"
                  >
                    {t.name}
                    <span className="block font-normal text-ink-500">
                      {t.discipline} · {t.area}
                    </span>
                  </th>
                  {days.map((d) => {
                    const b = dayBlocks(state, t, d)[0];
                    const look = b ? cell[b.kind] : null;
                    return (
                      <td key={d} className="border-l border-border p-0.5">
                        <span
                          title={b ? `${dayShort(d)}: ${b.label}` : undefined}
                          className={cn("block h-9 rounded-tag", look?.cls)}
                        >
                          <span className="sr-only">{b?.label ?? "Working"}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border px-5 py-3 text-small text-ink-700">
        {(["leave", "held", "holiday", "off"] as const).map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cn("h-4 w-6 rounded-tag border border-border", cell[k].cls)}
            />
            {cell[k].label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Balances({ state }: { state: FlowState }) {
  const f = useQueueFilters(state);
  const sort = useSort();
  const waiting = (t: Therapist) =>
    state.leave
      .filter((l) => l.therapistId === t.id && l.status === "pending")
      .reduce((n, l) => n + l.workDays, 0);
  const list = sort.apply(
    state.therapists.filter(
      (t) =>
        t.status !== "invited" &&
        t.status !== "inactive" &&
        f.match({
          patient: "",
          therapistId: t.id,
          words: `${t.discipline} ${regionLabel(t.area)}`,
        }),
    ),
    {
      name: (t) => t.name,
      annual: (t) => t.leave.annual.left,
      personal: (t) => t.leave.personal.left,
      training: (t) => t.leave.training,
      waiting,
    },
  );
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <h2 className="text-section font-semibold text-ink-900">Leave balances</h2>
        <QueueFilters
          state={state}
          f={f}
          hide={["program", "therapist"]}
          placeholder="Therapist or region"
        />
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-180 text-body">
          <thead>
            <tr>
              <SortTh sort={sort} id="name" className={th}>
                Therapist
              </SortTh>
              <SortTh sort={sort} id="annual" className={cn(th, "text-right")}>
                Annual leave left
              </SortTh>
              <SortTh sort={sort} id="personal" className={cn(th, "text-right")}>
                Personal leave left
              </SortTh>
              <SortTh sort={sort} id="training" className={cn(th, "text-right")}>
                Training used
              </SortTh>
              <SortTh sort={sort} id="waiting" className={cn(th, "text-right")}>
                Waiting
              </SortTh>
            </tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id} className="border-t border-border">
                <td className={td}>
                  <Link
                    href={`/care/therapists/${t.id}?tab=availability`}
                    className="flex items-center gap-3 font-semibold text-ink-900 hover:text-accent"
                  >
                    <Initials name={t.name} />
                    <span>
                      {t.name}
                      <span className="block text-small font-normal text-ink-500">
                        {t.discipline} · {regionLabel(t.area)}
                      </span>
                    </span>
                  </Link>
                </td>
                {(["annual", "personal"] as const).map((k) => (
                  <td key={k} className={cn(td, "text-right")}>
                    <span className="font-semibold text-ink-900">{t.leave[k].left} days</span>
                    <span className="block text-small text-ink-500">
                      {t.leave[k].left * 8} h · of {t.leave[k].of}
                    </span>
                  </td>
                ))}
                <td className={cn(td, "text-right text-ink-700")}>{t.leave.training} days</td>
                <td className={cn(td, "text-right")}>
                  {waiting(t) ? (
                    <Tag tone="watch">{waiting(t)} days</Tag>
                  ) : (
                    <span className="text-ink-500">None</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length === 0 && (
        <p className="px-5 py-8 text-center text-body text-ink-500">No therapist matches.</p>
      )}
    </section>
  );
}

/** Leave that reached HR another way: a call, an email, or a day already taken. */
export function RecordLeave({
  state,
  therapistId,
  onClose,
}: {
  state: FlowState;
  therapistId?: string;
  onClose: () => void;
}) {
  const team = state.therapists.filter((t) => t.status !== "invited" && t.status !== "inactive");
  const [who, setWho] = useState(therapistId ?? "");
  const [type, setType] = useState<LeaveType>("Annual leave");
  const [from, setFrom] = useState(isoOfDay(addBusinessDays(0, 1)));
  const [to, setTo] = useState(isoOfDay(addBusinessDays(0, 1)));
  const [part, setPart] = useState<LeavePart>("day");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const t = therapistOf(state, who);
  const fromD = from ? dayFromIso(from) : 0;
  const toD = to ? dayFromIso(to) : fromD;
  const span = { fromD, toD: Math.max(fromD, toD), part };
  const count = t ? countLeave(state, t, span) : null;
  const visits = t ? visitsInSpan(state, t, span).length : 0;
  const kind = balanceKind(type);
  return (
    <Dialog
      title="Record leave for a therapist"
      description="It joins the leave requests, so every booked visit is planned before it's approved."
      size="md"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setTried(true);
              if (!t) return;
              setBusy(true);
              const ok = await act({
                type: "leave.create",
                therapistId: t.id,
                leaveType: type,
                fromD,
                toD,
                part,
                note,
              });
              setBusy(false);
              if (ok) onClose();
            }}
          >
            Add to leave requests
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Therapist" error={tried && !t ? "Choose a therapist" : undefined}>
          <Select
            value={who}
            aria-label="Therapist"
            className="h-10"
            onChange={(e) => setWho(e.target.value)}
          >
            <option value="">Choose a therapist</option>
            {team.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.discipline}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type of leave">
          <Select
            value={type}
            aria-label="Type of leave"
            className="h-10"
            onChange={(e) => setType(LEAVE_TYPES.find((x) => x === e.target.value) ?? type)}
          >
            {LEAVE_TYPES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
        <Field label="First day">
          <DateInput
            value={from}
            aria-label="First day"
            onChange={(e) => {
              setFrom(e.target.value);
              if (e.target.value > to) setTo(e.target.value);
            }}
          />
        </Field>
        <Field label="Last day">
          <DateInput
            value={to}
            min={from}
            aria-label="Last day"
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        <div
          role="radiogroup"
          aria-label="How much of each day"
          className="flex flex-wrap gap-2 sm:col-span-2"
        >
          {(["day", "morning", "afternoon"] as const).map((p) => (
            <Pick key={p} on={part === p} onClick={() => setPart(p)}>
              {p === "day" ? "Whole day" : p === "morning" ? "Morning" : "Afternoon"}
            </Pick>
          ))}
        </div>
        <div className="sm:col-span-2">
          <Field label="Note (HR only)">
            <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>
      {t && count && (
        <p className="mt-4 rounded-control bg-sunken px-4 py-3 text-body text-ink-900">
          <span className="font-semibold">
            {count.days} working {count.days === 1 ? "day" : "days"} · {count.hours} h
          </span>
          {kind && ` · ${Math.round((t.leave[kind].left - count.days) * 10) / 10} days left after`}
          {` · ${visits} booked ${visits === 1 ? "visit" : "visits"} to plan`}
        </p>
      )}
    </Dialog>
  );
}
