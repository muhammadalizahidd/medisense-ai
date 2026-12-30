"use client";

import { AlertTriangle, CalendarPlus, CalendarX, Phone, UserX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { Select } from "@/components/ui/select";
import { SortTh, useSort } from "@/components/ui/sort";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { firstName, missedCounts, suggestSlots, therapistOf } from "@/lib/admin-flow/derive";
import {
  addBusinessDays,
  businessDaysBetween,
  clock,
  dayShort,
  dayYear,
  monthName,
} from "@/lib/admin-flow/time";
import type { FlowState, MissedCase } from "@/lib/admin-flow/types";
import { QueueFilters, useQueueFilters } from "./queue-filters";
import { act, setQueryParam, useQueryParam } from "./use-flow";
import { Footnote, FlowScreen, GroupRow, td, th } from "./ui";

export function MissedVisits() {
  return <FlowScreen>{(state) => <Missed state={state} />}</FlowScreen>;
}

function when(m: MissedCase) {
  return m.whenD === 0 ? `Today ${clock(m.whenMin ?? 9 * 60)}` : dayShort(m.whenD);
}

function Missed({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const [picked, setSel] = useState<string | null>(null);
  // A link to one item opens it; a click in the list wins after that.
  const sel = picked ?? wanted;
  const c = missedCounts(state);
  const f = useQueueFilters(state);
  const [what, setWhat] = useState<MissedCase["what"][]>([]);
  const sort = useSort();
  const shown = sort.apply(
    state.missed.filter((m) => f.match({ ...m, words: m.summary }) && fits(what, m.what)),
    {
      patient: (m) => m.patient,
      what: (m) => m.what,
      next: (m) => m.next.title,
      when: (m) => m.whenD,
      status: (m) => m.status,
    },
  );
  const need = shown.filter((m) => m.status === "new" || m.status === "open");
  const hold = shown.filter((m) => m.status === "on-hold");
  const selected = state.missed.find((m) => m.id === sel) ?? need[0] ?? hold[0];
  const month = monthName(0);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-h1-compact font-bold text-ink-900">Cancelled and did not attend</h1>
        <p className="mt-1 text-body text-ink-700">
          Every visit that didn&apos;t happen. Therapists record what happened, admin follows up
          with the family and rebooks.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [c.needYou, "need you", null],
          [c.dna, `did not attend · ${month}`, null],
          [c.cancelled, `cancelled · ${month}`, `${c.shortNotice} short notice`],
          [c.rebooked, "rebooked this week", null],
        ].map(([n, label, extra]) => (
          <div
            key={String(label)}
            className="rounded-card border border-border bg-surface px-5 py-4"
          >
            <p className="text-h2 font-bold text-ink-900">{n}</p>
            <p className="text-small text-ink-700">
              {label}
              {extra && <b className="text-watch"> · {extra}</b>}
            </p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <QueueFilters state={state} f={f} />
            <MultiSelect
              chip
              prefix="What happened"
              aria-label="What happened"
              value={what}
              onChange={setWhat}
            >
              <option value="cancelled">Cancelled</option>
              <option value="dna">Did not attend</option>
            </MultiSelect>
          </div>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-180 border-collapse text-small">
              <thead>
                <tr>
                  <SortTh sort={sort} id="patient" className={th}>
                    Patient
                  </SortTh>
                  <SortTh sort={sort} id="what" className={th}>
                    What happened
                  </SortTh>
                  <SortTh sort={sort} id="next" className={th}>
                    Next step
                  </SortTh>
                  <SortTh sort={sort} id="when" className={th}>
                    When
                  </SortTh>
                  <SortTh sort={sort} id="status" className={th}>
                    Status
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {[
                  { key: "need", label: "Needs you", tone: "available" as const, list: need },
                  {
                    key: "hold",
                    label: "On hold · nothing to do until the review date",
                    tone: "neutral" as const,
                    list: hold,
                  },
                ]
                  .filter((g) => g.list.length)
                  .map((g) => [
                    <GroupRow
                      key={g.key}
                      label={g.label}
                      count={g.list.length}
                      tone={g.tone}
                      cols={5}
                    />,
                    ...g.list.map((m) => {
                      const t = therapistOf(state, m.therapistId);
                      const age = businessDaysBetween(m.whenD, 0);
                      const isSel = selected?.id === m.id;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => {
                            setSel(m.id);
                            setQueryParam("id", m.id);
                          }}
                          className={cn(
                            "cursor-pointer border-t border-border hover:bg-sunken/60",
                            isSel &&
                              "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                          )}
                        >
                          <td className={td}>
                            <b className="block text-body text-ink-900">{m.patient}</b>
                            <span className="text-ink-500">
                              {m.program} · {m.discipline} · {t ? firstName(t.name) : ""}
                            </span>
                          </td>
                          <td className={td}>
                            <span
                              className={cn(
                                "flex items-center gap-1.5 font-semibold",
                                m.what === "cancelled" ? "text-over" : "text-ink-900",
                              )}
                            >
                              {m.what === "cancelled" ? (
                                <CalendarX className="size-4" aria-hidden="true" />
                              ) : (
                                <UserX className="size-4" aria-hidden="true" />
                              )}
                              {m.what === "cancelled" ? "Cancelled" : "Did not attend"}
                            </span>
                            <span className="text-ink-500">{m.summary}</span>
                            {m.streak >= 2 && (
                              <span className="mt-1 flex w-fit items-center gap-1 rounded-tag bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                                <AlertTriangle className="size-3.5" aria-hidden="true" />
                                {m.streak === 2 ? "2nd" : `${m.streak}th`}{" "}
                                {m.what === "cancelled" ? "cancellation" : "missed visit"} in a row
                              </span>
                            )}
                          </td>
                          <td className={td}>
                            <b className="block text-ink-900">{m.next.title}</b>
                            <span className="text-ink-500">{m.next.sub}</span>
                          </td>
                          <td className={cn(td, "font-semibold text-ink-900")}>{when(m)}</td>
                          <td className={td}>
                            <span
                              className={cn(
                                "rounded-tag px-2.5 py-1 text-caption font-semibold",
                                m.status === "on-hold"
                                  ? "bg-sunken text-ink-700"
                                  : m.status === "new"
                                    ? "bg-available-bg text-available"
                                    : age >= 2
                                      ? "bg-watch-bg text-watch"
                                      : "bg-sunken text-ink-700",
                              )}
                            >
                              {m.status === "on-hold"
                                ? "On hold"
                                : m.status === "new"
                                  ? "New"
                                  : `${age} days`}
                            </span>
                          </td>
                        </tr>
                      );
                    }),
                  ])}
                {need.length + hold.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                      {f.on || what.length
                        ? "Nothing matches these filters."
                        : "Nothing to follow up."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={
              <Link href="/care/schedule">
                Rebooked this week: {c.rebooked} · see all in Calendar
              </Link>
            }
            right="2 cancellations or 2 missed visits in a row raise an alert"
          />
        </div>
        {selected && <Detail state={state} m={selected} />}
      </div>
    </div>
  );
}

function Detail({ state, m }: { state: FlowState; m: MissedCase }) {
  const t = therapistOf(state, m.therapistId);
  const [outcome, setOutcome] = useState<"rebook" | "hold" | "close">("rebook");
  const [until, setUntil] = useState(addBusinessDays(0, 10));
  const [busy, setBusy] = useState(false);
  const slots = suggestSlots(state, m.therapistId, addBusinessDays(0, 2), 60, 13 * 60 + 30).slice(
    0,
    2,
  );
  const contact = firstName(m.contact.name);
  const done = m.status === "rebooked" || m.status === "closed";
  const run = async (action: { type: string } & Record<string, unknown>) => {
    setBusy(true);
    await act(action);
    setBusy(false);
  };
  const workers = m.program === "Workers Comp";
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex items-center gap-1.5 text-small font-semibold",
            m.what === "cancelled" ? "text-over" : "text-ink-900",
          )}
        >
          {m.what === "cancelled" ? (
            <CalendarX className="size-4" aria-hidden="true" />
          ) : (
            <UserX className="size-4" aria-hidden="true" />
          )}
          {m.what === "cancelled" ? "Cancelled" : "Did not attend"}
          {m.shortNotice ? " · short notice" : ""}
        </span>
        <span className="rounded-tag bg-available-bg px-2.5 py-1 text-caption font-semibold text-available">
          {when(m)}
        </span>
      </div>
      <h2 className="mt-2 text-h2 font-bold text-ink-900">{m.patient}</h2>
      <p className="text-small text-ink-500">
        {m.program} · {m.discipline} with {t?.name} · contact {m.contact.name}, {m.contact.relation}
      </p>
      {m.streak >= 2 && (
        <p className="mt-3 flex gap-2.5 rounded-card bg-over-bg px-4 py-3 text-small font-semibold text-over">
          <AlertTriangle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {m.what === "cancelled"
            ? "Second cancellation in a row."
            : "Second missed visit in a row."}{" "}
          Check that {firstName(m.patient)} is well and still wants {m.discipline} before rebooking.
        </p>
      )}
      <p className="mt-4 label-caps text-ink-700">History</p>
      <ul className="mt-2 space-y-2">
        {m.history.map((h) => (
          <li key={h.title} className="rounded-card border border-border px-3 py-2 text-small">
            <b className="block text-ink-900">{h.title}</b>
            <span className="text-ink-500">{h.sub}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
        To do
      </p>
      <ul className="mt-1 divide-y divide-border">
        {[
          ...m.todo,
          ...(workers && !m.todo.some((x) => /insurer|case manager/i.test(x.label))
            ? [{ label: "Tell the insurer case manager", done: false }]
            : []),
        ].map((x, i) => (
          <li key={x.label}>
            <label className="flex cursor-pointer items-center gap-2.5 py-2 text-small">
              <input
                type="checkbox"
                checked={x.done}
                disabled={i === 0 || i >= m.todo.length}
                onChange={() =>
                  void act({ type: "missed.todo", id: m.id, index: i }, { quiet: true })
                }
                className="size-4 accent-(--color-accent-fill)"
              />
              <span
                className={cn(x.done ? "text-ink-500 line-through" : "font-semibold text-ink-900")}
              >
                {x.label}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {done ? (
        <p className="mt-4 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
          {m.outcome}
        </p>
      ) : (
        <>
          <div
            role="radiogroup"
            aria-label="What happens next"
            className="mt-3 flex flex-wrap gap-2"
          >
            {(
              [
                ["rebook", "Rebook"],
                ["hold", "Put on hold"],
                ["close", "Close the referral"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={outcome === k}
                onClick={() => setOutcome(k)}
                className={cn(
                  "h-9 cursor-pointer rounded-control border px-3 text-small font-semibold",
                  outcome === k
                    ? "border-accent-fill bg-accent-tint text-accent"
                    : "border-border-strong text-ink-900",
                )}
              >
                {l}
              </button>
            ))}
          </div>
          {outcome === "rebook" && (
            <p className="mt-3 rounded-card bg-sunken px-4 py-3 text-small text-ink-900">
              {m.suggestion} {t ? firstName(t.name) : "The therapist"} is free{" "}
              {slots.map((s, i) => (
                <span key={i}>
                  {i > 0 && " and "}
                  <b>
                    {dayShort(s.d)} {clock(s.start)}
                  </b>
                </span>
              ))}
              .
            </p>
          )}
          {outcome === "hold" && (
            <label className="mt-3 block text-caption font-semibold text-ink-700">
              Review on
              <Select
                className="mt-1"
                value={until}
                onChange={(e) => setUntil(Number(e.target.value))}
              >
                {[5, 10, 15, 20]
                  .map((n) => addBusinessDays(0, n))
                  .map((x) => (
                    <option key={x} value={x}>
                      {dayYear(x)}
                    </option>
                  ))}
              </Select>
            </label>
          )}
          {outcome === "close" && (
            <p className="mt-3 rounded-card bg-watch-bg px-4 py-3 text-small font-semibold text-watch">
              The patient record closes and {t ? firstName(t.name) : "the therapist"} is told. Only
              do this after speaking with {contact}.
            </p>
          )}
          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={() => toast(`Calling ${contact}`, { detail: m.contact.phone })}>
              <Phone className="size-4" aria-hidden="true" />
              Call {contact}
            </Button>
            {outcome === "rebook" ? (
              <ButtonLink
                variant="primary"
                href={`/care/schedule/book?patient=${m.patientId ?? ""}&therapist=${m.therapistId}&missed=${m.id}&from=missed${slots[0] ? `&d=${slots[0].d}&start=${slots[0].start}` : ""}`}
              >
                <CalendarPlus className="size-4" aria-hidden="true" />
                Rebook
              </ButtonLink>
            ) : (
              <Button
                variant={outcome === "close" ? "danger-solid" : "primary"}
                loading={busy}
                onClick={() =>
                  void run({ type: "missed.outcome", id: m.id, outcome, holdUntilD: until })
                }
              >
                {outcome === "hold" ? "Put on hold" : "Close the referral"}
              </Button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
