"use client";

import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CalendarX,
  Clock,
  MapPin,
  Phone,
  Plus,
  Repeat,
  Send,
  UserCheck,
  UserRound,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { Select } from "@/components/ui/select";
import { SortTh, useSort } from "@/components/ui/sort";
import { inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  changeAge,
  changeCounts,
  firstName,
  freeColleagues,
  patientOf,
  therapistOf,
} from "@/lib/admin-flow/derive";
import { businessDaysBetween, clock, dayShort } from "@/lib/admin-flow/time";
import { bookingWhen } from "@/lib/admin-flow/portal-actions";
import {
  SERVICE_NAME,
  type BookingRequest,
  type ChangeKind,
  type ChangeRequest,
  type FlowState,
} from "@/lib/admin-flow/types";
import { Tag } from "./people/bits";
import { QueueFilters, useQueueFilters } from "./queue-filters";
import { act, setQueryParam, useQueryParam } from "./use-flow";
import { Chip, Empty, Footnote, FlowScreen, GroupRow, td, th } from "./ui";

export const kindLook: Record<ChangeKind, { icon: LucideIcon; label: string; tone: string }> = {
  time: { icon: Clock, label: "Time change", tone: "text-available" },
  telehealth: { icon: Video, label: "To telehealth", tone: "text-available" },
  location: { icon: MapPin, label: "Change location", tone: "text-healthy" },
  therapist: { icon: UserRound, label: "Change therapist", tone: "text-visit-assessment" },
  cancel: { icon: CalendarX, label: "Cancel", tone: "text-over" },
};

export function ChangeRequests() {
  return <FlowScreen>{(state) => <Requests state={state} />}</FlowScreen>;
}

function received(c: Pick<ChangeRequest, "receivedD" | "receivedMin">) {
  return c.receivedD === 0 ? `Today ${clock(c.receivedMin)}` : dayShort(c.receivedD);
}

/** The two kinds of request families send about visits: changes to booked ones, and new ones. */
function Requests({ state }: { state: FlowState }) {
  const wanted = useQueryParam("show");
  const [picked, setPicked] = useState<"changes" | "bookings" | null>(null);
  const show = picked ?? (wanted === "bookings" ? "bookings" : "changes");
  const counts = changeCounts(state);
  const pick = (v: "changes" | "bookings") => {
    setPicked(v);
    setQueryParam("id", null);
    setQueryParam("show", v === "bookings" ? v : null);
  };
  return (
    <div className="space-y-5">
      <div role="group" aria-label="Kind of request" className="flex flex-wrap gap-2">
        <Chip
          active={show === "changes"}
          onClick={() => pick("changes")}
          count={counts.new + counts.waiting}
        >
          Changes to visits
        </Chip>
        <Chip active={show === "bookings"} onClick={() => pick("bookings")} count={counts.bookings}>
          New visits asked for
        </Chip>
      </div>
      {show === "bookings" ? <Bookings state={state} /> : <Changes state={state} />}
    </div>
  );
}

const bookingStatus: Record<BookingRequest["status"], [string, string]> = {
  new: ["New", "bg-available-bg text-available"],
  booked: ["Booked", "bg-healthy-bg text-healthy"],
  declined: ["Declined", "bg-sunken text-ink-700"],
  withdrawn: ["Withdrawn", "bg-sunken text-ink-700"],
};

function BookingPill({ b }: { b: BookingRequest }) {
  const age = businessDaysBetween(b.receivedD, 0);
  const [label, look] =
    b.status === "new" && age >= 1
      ? [`${age} day${age === 1 ? "" : "s"}`, "bg-watch-bg text-watch"]
      : bookingStatus[b.status];
  return (
    <span
      className={cn("rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap", look)}
    >
      {label}
    </span>
  );
}

function Bookings({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const [picked, setSel] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const f = useQueueFilters(state);
  const sort = useSort();
  const every = state.bookingRequests ?? [];
  const all = sort.apply(
    every.filter((b) => f.match({ ...b, words: b.from.name })),
    {
      patient: (b) => b.patient,
      service: (b) => SERVICE_NAME[b.discipline],
      received: (b) => b.receivedD * 1440 + b.receivedMin,
      status: (b) => b.status,
    },
  );
  const open = all.filter((b) => b.status === "new");
  const done = all.filter((b) => b.status !== "new");
  const selected = every.find((b) => b.id === (picked ?? wanted)) ?? open[0];
  const rows = [...open, ...(showDone ? done : done.filter((b) => b.id === selected?.id))];
  return (
    <>
      <header>
        <h1 className="text-h1-compact font-bold text-ink-900">New visits asked for</h1>
        <p className="mt-1 text-body text-ink-700">
          Visits patients and families would like. Nothing is booked until admin books it, and they
          see the answer in their portal.
        </p>
      </header>
      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          {every.length > 0 && <QueueFilters state={state} f={f} />}
          {rows.length === 0 ? (
            <Empty>
              {f.on ? "No request matches these filters." : "No new visits have been asked for."}
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-card border border-border bg-surface">
              <table className="w-full min-w-180 border-collapse text-small">
                <thead>
                  <tr>
                    <SortTh sort={sort} id="patient" className={th}>
                      Patient
                    </SortTh>
                    <SortTh sort={sort} id="service" className={th}>
                      Service
                    </SortTh>
                    <th className={th}>When suits</th>
                    <SortTh sort={sort} id="received" className={th}>
                      Received
                    </SortTh>
                    <SortTh sort={sort} id="status" className={th}>
                      Status
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => {
                    const isSel = selected?.id === b.id;
                    const pick = () => {
                      setSel(b.id);
                      setQueryParam("id", b.id);
                    };
                    return (
                      <tr
                        key={b.id}
                        onClick={pick}
                        className={cn(
                          "cursor-pointer border-t border-border hover:bg-sunken/60",
                          isSel &&
                            "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                        )}
                      >
                        <td className={td}>
                          <button
                            type="button"
                            className="cursor-pointer text-left"
                            onClick={pick}
                            aria-pressed={isSel}
                          >
                            <b className="block text-body text-ink-900">{b.patient}</b>
                            <span className="text-ink-500">
                              {b.program} · from {b.from.name}
                            </span>
                          </button>
                        </td>
                        <td className={td}>
                          <b className="block text-ink-900">{SERVICE_NAME[b.discipline]}</b>
                          <span className="text-ink-500">{b.place}</span>
                        </td>
                        <td className={cn(td, "text-ink-700")}>{bookingWhen(b)}</td>
                        <td className={cn(td, "font-semibold whitespace-nowrap text-ink-900")}>
                          {received(b)}
                        </td>
                        <td className={td}>
                          <BookingPill b={b} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Footnote
            left={
              done.length > 0 ? (
                <button
                  type="button"
                  className="cursor-pointer font-semibold text-accent"
                  onClick={() => setShowDone((x) => !x)}
                >
                  Answered: {done.length} · {showDone ? "hide" : "show"}
                </button>
              ) : (
                "Answer within 1 business day"
              )
            }
            right="Requests older than 1 business day turn amber"
          />
        </div>
        {selected && <BookingDetail key={selected.id} state={state} b={selected} />}
      </div>
    </>
  );
}

function BookingDetail({ state, b }: { state: FlowState; b: BookingRequest }) {
  const t = therapistOf(state, b.therapistId);
  const p = patientOf(state, b.patientId);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const book = new URLSearchParams({
    patient: b.patientId,
    place: b.place,
    booking: b.id,
    from: "change",
    ...(b.therapistId ? { therapist: b.therapistId } : {}),
  });
  return (
    <aside className="rounded-card border border-border bg-surface p-5 text-small xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-available">
          <CalendarCheck className="size-4" aria-hidden="true" />
          New visit
        </span>
        <BookingPill b={b} />
      </div>
      <h2 className="mt-2 text-h2 font-bold text-ink-900">{b.patient}</h2>
      <p className="text-ink-500">
        From {b.from.name}
        {b.from.relation && b.from.name !== b.patient ? `, ${b.from.relation}` : ""} · patient
        portal
      </p>
      {b.note && (
        <blockquote className="mt-3 rounded-card border-l-4 border-border-strong bg-sunken px-4 py-3 text-body text-ink-900">
          &ldquo;{b.note}&rdquo;
        </blockquote>
      )}
      <dl className="mt-3 divide-y divide-border">
        {[
          ["Service", SERVICE_NAME[b.discipline]],
          ["Usual therapist", t?.name ?? "Not matched yet"],
          ["Where", b.place],
          ["When suits", bookingWhen(b)],
          ["Phone", p?.contact.phone || "Not recorded"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-500">{k}</dt>
            <dd className="text-right font-semibold text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>
      {b.status !== "new" ? (
        <p
          className={cn(
            "mt-4 rounded-card px-4 py-3 font-semibold",
            b.status === "booked" ? "bg-healthy-bg text-healthy" : "bg-sunken text-ink-700",
          )}
        >
          {b.status === "booked" ? "Booked: " : b.status === "declined" ? "Declined: " : ""}
          {b.outcome ?? "They withdrew this request."}
        </p>
      ) : declining ? (
        <div className="mt-4">
          <label className="block text-caption font-semibold text-ink-700">
            Reason they will read
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={cn(inputClass, "mt-1 h-auto py-2")}
            />
          </label>
          <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={() => setDeclining(false)}>Back</Button>
            <Button
              variant="danger-solid"
              loading={busy}
              disabled={!reason.trim()}
              onClick={async () => {
                setBusy(true);
                await act({ type: "booking.decline", id: b.id, reason });
                setBusy(false);
              }}
            >
              Decline request
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
          <Button onClick={() => setDeclining(true)}>Decline</Button>
          <ButtonLink href={`/care/schedule/book?${book.toString()}`} variant="primary">
            <CalendarCheck className="size-4" aria-hidden="true" />
            Choose a time and book
          </ButtonLink>
        </div>
      )}
    </aside>
  );
}

function Changes({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const f = useQueueFilters(state);
  const [kinds, setKinds] = useState<ChangeKind[]>([]);
  const sort = useSort();
  const list = sort.apply(
    state.changes.filter(
      (c) => f.match({ ...c, words: `${c.from.name} ${c.detail}` }) && fits(kinds, c.kind),
    ),
    {
      patient: (c) => c.patient,
      request: (c) => kindLook[c.kind].label,
      from: (c) => c.from.name,
      received: (c) => c.receivedD * 1440 + c.receivedMin,
      status: (c) => c.status,
    },
  );
  const open = list.filter((c) => c.status === "new" || c.status === "waiting");
  const done = list.filter((c) => c.status === "done" || c.status === "declined");
  const [picked, setSel] = useState<string | null>(null);
  // A link to one item opens it; a click in the list wins after that.
  const sel = picked ?? wanted;
  const [logging, setLogging] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const selected = state.changes.find((c) => c.id === sel) ?? open[0];
  const counts = changeCounts(state);
  const groups = [
    {
      key: "new",
      label: "New · needs you",
      tone: "available" as const,
      list: open.filter((c) => c.status === "new"),
    },
    {
      key: "waiting",
      label: "Waiting on family",
      tone: "watch" as const,
      list: open.filter((c) => c.status === "waiting"),
    },
    ...(showDone
      ? [{ key: "done", label: "Done this week", tone: "neutral" as const, list: done }]
      : []),
  ];
  const pick = (id: string) => {
    setSel(id);
    setQueryParam("id", id);
  };

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-h1-compact font-bold text-ink-900">Change requests</h1>
          <p className="mt-1 text-body text-ink-700">
            Requests to move, change or cancel a booked visit, from families, therapists and
            schools. One list, owned by admin.
          </p>
        </div>
        <Button onClick={() => setLogging(true)}>
          <Plus className="size-4" aria-hidden="true" />
          Log a request
        </Button>
      </header>
      <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-card border border-border bg-surface px-5 py-3.5 text-small font-semibold text-ink-900">
        <span className="flex items-center gap-2">
          <UserCheck className="size-4 text-accent" aria-hidden="true" />
          Admin owns every change request
        </span>
        <span className="flex items-center gap-2">
          <Clock className="size-4 text-accent" aria-hidden="true" />
          Answer within 1 business day
        </span>
        <span className="flex items-center gap-2">
          <Bell className="size-4 text-accent" aria-hidden="true" />
          Therapist and family are told automatically
        </span>
        <span className="flex items-center gap-2">
          <Repeat className="size-4 text-accent" aria-hidden="true" />
          Therapists send their requests here too
        </span>
      </div>

      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <QueueFilters state={state} f={f} />
            <MultiSelect
              chip
              prefix="Request"
              aria-label="Kind of request"
              value={kinds}
              onChange={setKinds}
            >
              {(Object.keys(kindLook) as ChangeKind[]).map((k) => (
                <option key={k} value={k}>
                  {kindLook[k].label}
                </option>
              ))}
            </MultiSelect>
          </div>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-180 border-collapse text-small">
              <thead>
                <tr>
                  <SortTh sort={sort} id="patient" className={th}>
                    Patient
                  </SortTh>
                  <SortTh sort={sort} id="request" className={th}>
                    Request
                  </SortTh>
                  <SortTh sort={sort} id="from" className={th}>
                    From
                  </SortTh>
                  <SortTh sort={sort} id="received" className={th}>
                    Received
                  </SortTh>
                  <SortTh sort={sort} id="status" className={th}>
                    Status
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {groups
                  .filter((g) => g.list.length)
                  .map((g) => [
                    <GroupRow
                      key={g.key}
                      label={g.label}
                      count={g.list.length}
                      tone={g.tone}
                      cols={5}
                    />,
                    ...g.list.map((c) => {
                      const K = kindLook[c.kind];
                      const t = therapistOf(state, c.therapistId);
                      const age = changeAge(c);
                      const isSel = selected?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => pick(c.id)}
                          className={cn(
                            "cursor-pointer border-t border-border hover:bg-sunken/60",
                            isSel &&
                              "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                          )}
                        >
                          <td className={td}>
                            <button
                              type="button"
                              className="cursor-pointer text-left"
                              onClick={() => pick(c.id)}
                              aria-pressed={isSel}
                            >
                              <b className="block text-body text-ink-900">{c.patient}</b>
                              <span className="text-ink-500">
                                {c.program} · {c.discipline} · {t ? firstName(t.name) : ""}
                              </span>
                            </button>
                          </td>
                          <td className={td}>
                            <span className={cn("flex items-center gap-1.5 font-semibold", K.tone)}>
                              <K.icon className="size-4" aria-hidden="true" />
                              {K.label}
                            </span>
                            <span className="text-ink-500">{c.detail}</span>
                          </td>
                          <td className={td}>
                            <b className="block text-ink-900">
                              {c.from.name}
                              {c.from.relation && c.from.relation !== "therapist"
                                ? `, ${c.from.relation}`
                                : ""}
                            </b>
                            <span className="text-ink-500">{c.from.via}</span>
                          </td>
                          <td className={cn(td, "font-semibold text-ink-900")}>{received(c)}</td>
                          <td className={td}>
                            <span
                              className={cn(
                                "rounded-tag px-2.5 py-1 text-caption font-semibold",
                                c.status === "waiting"
                                  ? "bg-sunken text-ink-700"
                                  : c.status === "new" && age >= 1
                                    ? "bg-watch-bg text-watch"
                                    : c.status === "new"
                                      ? "bg-available-bg text-available"
                                      : "bg-healthy-bg text-healthy",
                              )}
                            >
                              {c.status === "waiting"
                                ? "Waiting"
                                : c.status === "new"
                                  ? age >= 1
                                    ? `${age} day${age === 1 ? "" : "s"}`
                                    : "New"
                                  : c.status === "declined"
                                    ? "Declined"
                                    : "Done"}
                            </span>
                          </td>
                        </tr>
                      );
                    }),
                  ])}
                {open.length === 0 && !showDone && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                      {f.on || kinds.length
                        ? "No request matches these filters."
                        : "No change requests are open."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent"
                onClick={() => setShowDone((x) => !x)}
              >
                Done this week: {counts.doneWeek} · {showDone ? "hide" : "show"}
              </button>
            }
            right="Requests older than 1 business day turn amber"
          />
        </div>
        {selected && <Detail key={selected.id} state={state} c={selected} />}
      </div>
      {logging && <LogRequest state={state} onClose={() => setLogging(false)} />}
    </>
  );
}

const causeLabel: Record<NonNullable<ChangeRequest["cause"]>, string> = {
  unwell: "Therapist unwell",
  hours: "Therapist's hours change",
  closure: "Medisense closed",
  check: "Therapist's check not current",
  leave: "Therapist away",
};

function Detail({ state, c }: { state: FlowState; c: ChangeRequest }) {
  const K = kindLook[c.kind];
  const t = therapistOf(state, c.therapistId);
  const p = patientOf(state, c.patientId);
  const contact = firstName(
    c.from.via === "Therapist" ? (p?.contact.name ?? c.from.name) : c.from.name,
  );
  const [ticked, setTicked] = useState<number[]>(() =>
    c.options
      .map((o, i) => (o.tag === "Tight" ? -1 : i))
      .filter((i) => i >= 0)
      .slice(0, 2),
  );
  const [mode, setMode] = useState<"offer" | "book" | "decline">(
    c.kind === "cancel" ? "book" : "offer",
  );
  const [bookIdx, setBookIdx] = useState(0);
  const [newTherapist, setNewTherapist] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = c.status === "done" || c.status === "declined";
  const booked = state.visits.find((v) => v.id === c.visitId);
  const colleagues = booked ? freeColleagues(state, booked) : [];

  const run = async (action: { type: string } & Record<string, unknown>) => {
    setBusy(true);
    await act(action);
    setBusy(false);
  };
  const send = () => {
    if (mode === "offer") void run({ type: "change.offer", id: c.id, options: ticked });
    else if (mode === "book") {
      if (c.kind === "cancel") void run({ type: "change.book", id: c.id });
      else
        void run({
          type: "change.book",
          id: c.id,
          option: bookIdx,
          therapistId: newTherapist || undefined,
        });
    } else void run({ type: "change.decline", id: c.id, reason });
  };

  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex items-center gap-1.5 text-small font-semibold", K.tone)}>
          <K.icon className="size-4" aria-hidden="true" />
          {K.label}
        </span>
        <span className="rounded-tag bg-available-bg px-2.5 py-1 text-caption font-semibold text-available">
          {c.status === "new"
            ? "New"
            : c.status === "waiting"
              ? "Waiting"
              : c.status === "done"
                ? "Done"
                : "Declined"}{" "}
          · {received(c).replace("Today ", "")}
        </span>
      </div>
      <h2 className="mt-2 text-h2 font-bold text-ink-900">{c.patient}</h2>
      <p className="text-small text-ink-500">
        From {c.from.name}
        {c.from.relation && c.from.relation !== "therapist" ? `, ${c.from.relation}` : ""} ·{" "}
        {c.from.via.toLowerCase()}
      </p>
      {(c.urgent || c.cause) && (
        <p className="mt-2 flex flex-wrap gap-2">
          {c.urgent && <Tag tone="over">Urgent</Tag>}
          {c.cause && <Tag tone="watch">{causeLabel[c.cause]}</Tag>}
        </p>
      )}
      <blockquote className="mt-3 rounded-card border-l-4 border-border-strong bg-sunken px-4 py-3 text-body text-ink-900">
        &ldquo;{c.words}&rdquo;
      </blockquote>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="rounded-card border border-watch-dot bg-watch-bg px-3 py-2 text-small">
          <p className="text-watch">Booked now</p>
          <b className="block text-ink-900">
            {dayShort(c.booked.d)} · {clock(c.booked.start)}
          </b>
          <span className="text-ink-700">
            {c.booked.type} · {c.booked.place} · {c.booked.suburb}
          </span>
        </div>
        <ArrowRight className="size-5 text-ink-500" aria-hidden="true" />
        <div className="rounded-card border border-border px-3 py-2 text-small">
          <p className="text-ink-500">Asked for</p>
          <b className="text-ink-900">{c.asked}</b>
        </div>
      </div>
      {closed ? (
        <p className="mt-4 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
          {c.outcome}
        </p>
      ) : (
        <>
          {c.kind !== "cancel" && (
            <>
              <p className="mt-5 border-t border-dashed border-border pt-4 label-caps text-ink-700">
                Times that work for {t ? firstName(t.name) : "the therapist"}
              </p>
              <ul className="mt-2 space-y-2">
                {c.options.map((o, i) => {
                  const on = mode === "offer" ? ticked.includes(i) : bookIdx === i;
                  return (
                    <li key={i}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-card border p-3",
                          on ? "border-accent-fill bg-accent-tint/40" : "border-border",
                        )}
                      >
                        <input
                          type={mode === "offer" ? "checkbox" : "radio"}
                          name="slot"
                          checked={on}
                          onChange={() =>
                            mode === "offer"
                              ? setTicked((x) =>
                                  x.includes(i) ? x.filter((y) => y !== i) : [...x, i],
                                )
                              : setBookIdx(i)
                          }
                          className="size-4 accent-(--color-accent-fill)"
                        />
                        <span className="flex-1 text-small">
                          <b className="block text-body text-ink-900">
                            {dayShort(o.d)} · {clock(o.start)}
                          </b>
                          <span className="text-ink-500">{o.note}</span>
                        </span>
                        {o.tag && (
                          <span
                            className={cn(
                              "rounded-tag px-2.5 py-1 text-caption font-semibold",
                              o.tag === "Best"
                                ? "bg-healthy-bg text-healthy"
                                : "bg-watch-bg text-watch",
                            )}
                          >
                            {o.tag}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
              {c.kind === "therapist" && mode === "book" && (
                <label className="mt-3 block text-caption font-semibold text-ink-700">
                  New therapist
                  <Select
                    className="mt-1"
                    value={newTherapist}
                    onChange={(e) => setNewTherapist(e.target.value)}
                  >
                    <option value="">Keep {t?.name}</option>
                    {colleagues.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.base}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
            </>
          )}
          <p className="mt-5 border-t border-dashed border-border pt-4 label-caps text-ink-700">
            Reply
          </p>
          <div role="radiogroup" aria-label="Reply" className="mt-2 flex flex-wrap gap-2">
            {(c.kind === "cancel"
              ? ([
                  ["book", "Confirm cancellation"],
                  ["decline", "Decline"],
                ] as const)
              : ([
                  [
                    "offer",
                    `Offer ${ticked.length} time${ticked.length === 1 ? "" : "s"} to ${contact}`,
                  ],
                  ["book", "Book one now"],
                  ["decline", "Decline"],
                ] as const)
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={mode === k}
                onClick={() => setMode(k)}
                className={cn(
                  "h-9 cursor-pointer rounded-control border px-3 text-small font-semibold",
                  mode === k
                    ? "border-accent-fill bg-accent-tint text-accent"
                    : "border-border-strong text-ink-900",
                )}
              >
                {k === "offer" && <Send className="mr-1.5 inline size-3.5" aria-hidden="true" />}
                {l}
              </button>
            ))}
          </div>
          {mode === "decline" ? (
            <label className="mt-3 block text-caption font-semibold text-ink-700">
              Reason sent to {contact}
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={cn(inputClass, "mt-1")}
                placeholder="No other time fits this week"
              />
            </label>
          ) : (
            <p className="mt-3 rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
              {c.kind === "cancel"
                ? `The visit is cancelled, ${t ? firstName(t.name) : "the therapist"} is told, and it moves to Cancelled and did not attend for follow-up.`
                : mode === "offer"
                  ? `${contact} picks a time in the patient portal. The visit moves, ${t ? firstName(t.name) : "the therapist"} is told, and the old time is freed.`
                  : `The visit moves now, ${t ? firstName(t.name) : "the therapist"} and ${contact} are told, and the old time is freed.`}
            </p>
          )}
          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={() => toast(`Calling ${contact}`, { detail: p?.contact.phone ?? "" })}>
              <Phone className="size-4" aria-hidden="true" />
              Call {contact}
            </Button>
            <Button
              variant={mode === "decline" ? "danger-solid" : "primary"}
              loading={busy}
              disabled={
                (mode === "offer" && ticked.length === 0) ||
                (mode === "decline" && !reason.trim()) ||
                (c.status === "waiting" && mode === "offer")
              }
              onClick={send}
            >
              {mode === "offer"
                ? `Send times to ${contact}`
                : mode === "book"
                  ? c.kind === "cancel"
                    ? "Confirm cancellation"
                    : "Book this time"
                  : "Decline request"}
            </Button>
          </div>
          {c.status === "waiting" && (
            <p className="mt-3 text-small text-ink-500">
              Times sent:{" "}
              {(c.offered ?? [])
                .flatMap((i) => c.options[i] ?? [])
                .map((o) => `${dayShort(o.d)} ${clock(o.start)}`)
                .join(" or ")}
              . Waiting for {contact} to pick.
            </p>
          )}
          <ButtonLink
            href={`/care/schedule/book?move=${c.visitId ?? ""}&change=${c.id}&from=change`}
            variant="ghost"
            className="mt-2 w-full"
          >
            Open in Book a visit
          </ButtonLink>
        </>
      )}
    </aside>
  );
}

function LogRequest({ state, onClose }: { state: FlowState; onClose: () => void }) {
  const upcoming = state.visits
    .filter((v) => v.status === "booked" && v.d >= 0 && v.patientId)
    .sort((a, b) => a.d - b.d || a.start - b.start)
    .slice(0, 120);
  const [visitId, setVisitId] = useState("");
  const [kind, setKind] = useState<ChangeKind>("time");
  const [words, setWords] = useState("");
  const [fromName, setFromName] = useState("");
  const [via, setVia] = useState("Phone");
  const [busy, setBusy] = useState(false);
  const v = upcoming.find((x) => x.id === visitId);
  return (
    <Dialog
      title="Log a change request"
      description="For requests that came by phone, email or from a school."
      size="md"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!v || !words.trim()}
            onClick={async () => {
              setBusy(true);
              const ok = await act(
                {
                  type: "change.create",
                  visitId,
                  kind,
                  words,
                  fromName: fromName || undefined,
                  via,
                  fromRelation: "",
                },
                { quiet: true },
              );
              setBusy(false);
              if (ok) {
                toast("Request logged in Change requests");
                onClose();
              }
            }}
          >
            Log request
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block text-caption font-semibold text-ink-700">
          Visit
          <Select className="mt-1" value={visitId} onChange={(e) => setVisitId(e.target.value)}>
            <option value="">Choose a booked visit</option>
            {upcoming.map((x) => (
              <option key={x.id} value={x.id}>
                {x.patient} · {dayShort(x.d)} {clock(x.start)} · {x.type}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-caption font-semibold text-ink-700">
          Type
          <Select
            className="mt-1"
            value={kind}
            onChange={(e) => setKind(e.target.value as ChangeKind)}
          >
            {(Object.keys(kindLook) as ChangeKind[]).map((k) => (
              <option key={k} value={k}>
                {kindLook[k].label}
              </option>
            ))}
          </Select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-caption font-semibold text-ink-700">
            Who asked
            <input
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder={v ? patientOf(state, v.patientId)?.contact.name : "Name"}
              className={cn(inputClass, "mt-1")}
            />
          </label>
          <label className="block text-caption font-semibold text-ink-700">
            How
            <Select className="mt-1" value={via} onChange={(e) => setVia(e.target.value)}>
              {["Phone", "Email", "School"].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label className="block text-caption font-semibold text-ink-700">
          Their words
          <textarea
            value={words}
            onChange={(e) => setWords(e.target.value)}
            rows={3}
            className={cn(inputClass, "mt-1 h-auto py-2")}
          />
        </label>
      </div>
    </Dialog>
  );
}
