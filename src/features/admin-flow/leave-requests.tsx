"use client";

import { CalendarOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import { addBusinessDays, clock, dayShort, dayYear, HOLIDAYS, yearOf } from "@/lib/admin-flow/time";
import type { FlowState, LeaveRequest } from "@/lib/admin-flow/types";
import { act, setQueryParam, useQueryParam } from "./use-flow";
import { FlowScreen, Initials, td, th } from "./ui";

export function LeaveRequests() {
  return <FlowScreen>{(state) => <Leave state={state} />}</FlowScreen>;
}

function range(l: LeaveRequest) {
  if (l.fromD === l.toD)
    return `${dayShort(l.fromD)}${l.fromMin ? ` from ${clock(l.fromMin)}` : ""}`;
  return `${dayShort(l.fromD)} – ${dayShort(l.toD)}`;
}

function cardStatus(l: LeaveRequest) {
  const open = l.clashes.filter((c) => !c.plan).length;
  if (l.status === "approved") return { label: "Approved", cls: "bg-sunken text-ink-700" };
  if (l.status === "declined") return { label: "Declined", cls: "bg-sunken text-ink-700" };
  if (!l.clashes.length) return { label: "No clashes", cls: "bg-healthy-bg text-healthy" };
  return open
    ? { label: `${l.clashes.length} visits to move`, cls: "bg-watch-bg text-watch" }
    : { label: "Every visit planned", cls: "bg-healthy-bg text-healthy" };
}

function Leave({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const [picked, setSel] = useState<string | null>(null);
  // A link to one item opens it; a click in the list wins after that.
  const sel = picked ?? wanted;
  const [adding, setAdding] = useState(false);
  const list = [...state.leave].sort(
    (a, b) => Number(a.status !== "pending") - Number(b.status !== "pending") || a.fromD - b.fromD,
  );
  const selected = list.find((l) => l.id === sel) ?? list[0];
  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/therapists" className="font-semibold text-accent">
          Therapists
        </Link>
        <span className="text-ink-500"> › Leave</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-h1-compact font-bold text-ink-900">Leave requests</h1>
          <p className="mt-1 text-body text-ink-700">
            Approve leave only after every booked visit in that time has a plan.
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <CalendarOff className="size-4" aria-hidden="true" />
          Add leave for a therapist
        </Button>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((l) => {
          const t = therapistOf(state, l.therapistId);
          const st = cardStatus(l);
          const on = selected?.id === l.id;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setSel(l.id);
                setQueryParam("id", l.id);
              }}
              className={cn(
                "cursor-pointer rounded-card border bg-surface px-5 py-4 text-left hover:shadow-lift",
                on ? "border-2 border-accent-fill bg-accent-tint/20" : "border-border",
              )}
            >
              <b className="block text-body text-ink-900">
                {t?.name} · {t?.discipline}
              </b>
              <span className="block text-small text-ink-500">
                {l.status === "pending" ? `${l.type} · ` : ""}
                {range(l)}
              </span>
              <span
                className={cn(
                  "mt-2 inline-block rounded-tag px-2.5 py-1 text-caption font-semibold",
                  st.cls,
                )}
              >
                {st.label}
              </span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <Detail key={selected.id} state={state} l={selected} />
      ) : (
        <p className="text-ink-500">No leave requests.</p>
      )}
      {adding && <AddLeave state={state} onClose={() => setAdding(false)} />}
    </div>
  );
}

function Detail({ state, l }: { state: FlowState; l: LeaveRequest }) {
  const t = therapistOf(state, l.therapistId);
  const tFirst = t ? firstName(t.name) : "the therapist";
  const planned = l.clashes.filter((c) => c.plan).length;
  const open = l.clashes.length - planned;
  const [busy, setBusy] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const pending = l.status === "pending";
  const holidays = Object.keys(HOLIDAYS)
    .map(Number)
    .filter((d) => d >= l.fromD && d <= l.toD);
  const sameWeek = state.leave.filter(
    (x) =>
      x.id !== l.id &&
      x.status !== "declined" &&
      therapistOf(state, x.therapistId)?.discipline === t?.discipline &&
      x.fromD <= l.toD + 2 &&
      x.toD >= l.fromD - 2,
  );
  const team =
    l.team ??
    state.therapists
      .filter((x) => x.id !== l.therapistId && x.discipline === t?.discipline)
      .slice(0, 4)
      .map((x) => ({
        name: x.name,
        value: x.room > 0 ? `${x.room} slot${x.room === 1 ? "" : "s"} left` : "Full",
      }));
  const also = l.also ?? [
    {
      label: `Other ${t?.discipline.toLowerCase()} leave that week`,
      value: sameWeek.length ? String(sameWeek.length) : "None",
    },
    {
      label: "Public holidays",
      value: holidays.length ? holidays.map((d) => HOLIDAYS[d]).join(", ") : "None",
    },
  ];
  const run = async (action: { type: string } & Record<string, unknown>, key: string) => {
    setBusy(key);
    const ok = await act(action);
    setBusy(null);
    return ok;
  };
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center gap-4 px-5 py-4">
          {t && <Initials name={t.name} size="lg" />}
          <div className="min-w-0 flex-1">
            <h2 className="text-h2 font-bold text-ink-900">
              {t?.name} · {l.type.toLowerCase()}
            </h2>
            <p className="text-body text-ink-700">
              {l.fromD === l.toD
                ? dayYear(l.fromD)
                : `${dayShort(l.fromD)} – ${dayShort(l.toD)} ${yearOf(l.toD)}`}{" "}
              · {l.workDays} working day{l.workDays === 1 ? "" : "s"} · asked {dayShort(l.askedD)}{" "}
              {l.via === "phone" ? "by phone" : `in ${l.via}`}
            </p>
          </div>
          {l.clashes.length > 0 && (
            <span
              className={cn(
                "rounded-tag px-2.5 py-1 text-caption font-semibold",
                open ? "bg-watch-bg text-watch" : "bg-healthy-bg text-healthy",
              )}
            >
              {planned} of {l.clashes.length} visits planned
            </span>
          )}
        </header>
        {l.clashes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-200 border-collapse text-small">
              <thead>
                <tr>
                  <th className={th}>Visit</th>
                  <th className={th}>Patient</th>
                  <th className={th}>Type</th>
                  <th className={cn(th, "w-[34%]")}>Plan</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {l.clashes.map((c) => {
                  const idx = c.plan
                    ? Math.max(
                        0,
                        c.options.findIndex((o) => o.label === c.plan?.label),
                      )
                    : c.options.findIndex((o) => !o.kind);
                  const current = c.plan ??
                    c.options.find((o) => !o.kind) ?? {
                      label: "Choose what to do",
                      sub: "Not planned yet",
                    };
                  return (
                    <tr key={c.id} className="border-t border-border">
                      <td className={td}>
                        <b className="block text-ink-900">{dayShort(c.d)}</b>
                        <span className="text-ink-500">{clock(c.start)}</span>
                      </td>
                      <td className={td}>
                        <b className="block text-ink-900">{c.patient}</b>
                        <span className="text-ink-500">
                          {c.program}
                          {c.label ? ` · ${c.label}` : ""}
                        </span>
                      </td>
                      <td className={td}>
                        <span className="block text-ink-900">{c.type}</span>
                        <span className="text-ink-500">{c.place}</span>
                      </td>
                      <td className={td}>
                        {pending ? (
                          <Select
                            aria-label={`Plan for ${c.patient}`}
                            value={String(idx < 0 ? 0 : idx)}
                            onChange={(e) =>
                              void act(
                                {
                                  type: "leave.plan",
                                  id: l.id,
                                  clashId: c.id,
                                  option: Number(e.target.value),
                                },
                                { quiet: true },
                              )
                            }
                            className={cn(
                              c.plan ? "border-accent-fill text-accent" : "border-over text-over",
                            )}
                          >
                            {c.options.map((o, i) => (
                              <option key={i} value={i}>
                                {o.label} · {o.sub}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <span>
                            <b className="block text-ink-900">{current.label}</b>
                            <span className="text-ink-500">{current.sub}</span>
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        <span
                          className={cn(
                            "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
                            c.plan ? "bg-healthy-bg text-healthy" : "bg-over-bg text-over",
                          )}
                        >
                          {c.plan ? "Planned" : "Needs a plan"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border-t border-border px-5 py-8 text-center text-ink-500">
            No booked visits in this time. Nothing to move.
          </p>
        )}
        <footer className="flex flex-wrap items-center gap-3 border-t border-border bg-sunken/50 px-5 py-4">
          <p className="min-w-60 flex-1 text-small text-ink-700">
            {pending
              ? `When approved: visits move or change therapist, families get a text, cover therapists are told, and ${tFirst}'s calendar is blocked.`
              : l.status === "approved"
                ? `Approved. ${tFirst}'s calendar is blocked for this time.`
                : "Declined. The therapist was told."}
          </p>
          {pending && (
            <>
              <Button onClick={() => setDeclining(true)}>Decline</Button>
              <span className="flex flex-col items-end">
                <Button
                  variant="primary"
                  disabled={open > 0}
                  loading={busy === "approve"}
                  onClick={() => void run({ type: "leave.approve", id: l.id }, "approve")}
                >
                  {open
                    ? `Approve leave · ${open} visit${open === 1 ? "" : "s"} need${open === 1 ? "s" : ""} a plan`
                    : "Approve leave"}
                </Button>
              </span>
            </>
          )}
        </footer>
      </section>
      <aside className="space-y-4">
        <section className="rounded-card border border-border bg-surface p-5">
          <h3 className="text-section text-ink-900">{t?.discipline} team that week</h3>
          <dl className="mt-2 divide-y divide-border text-small">
            {team.map((x) => (
              <div key={x.name} className="flex justify-between gap-3 py-2">
                <dt className="text-ink-700">{x.name}</dt>
                <dd className="font-semibold text-ink-900">{x.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="rounded-card border border-border bg-surface p-5">
          <h3 className="text-section text-ink-900">Also check</h3>
          <dl className="mt-2 divide-y divide-border text-small">
            {also.map((x) => (
              <div key={x.label} className="flex justify-between gap-3 py-2">
                <dt className="text-ink-700">{x.label}</dt>
                <dd className="text-right font-semibold text-ink-900">{x.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="rounded-card border border-border bg-surface p-5">
          <h3 className="text-section text-ink-900">Rules</h3>
          <p className="mt-1 text-small text-ink-700">
            Reviews and first assessments stay with the treating therapist where possible. Families
            are asked before a new therapist visits a child. Leave can&apos;t be approved until
            every visit has a plan.
          </p>
        </section>
      </aside>
      {declining && (
        <Dialog
          title="Decline this leave"
          description={`${tFirst} is told, with your reason.`}
          onRequestClose={() => setDeclining(false)}
          size="sm"
          footer={
            <>
              <Button onClick={() => setDeclining(false)}>Back</Button>
              <Button
                variant="danger-solid"
                disabled={!reason.trim()}
                loading={busy === "decline"}
                onClick={async () => {
                  if (await run({ type: "leave.decline", id: l.id, reason }, "decline"))
                    setDeclining(false);
                }}
              >
                Decline leave
              </Button>
            </>
          }
        >
          <label className="block text-caption font-semibold text-ink-700">
            Reason
            <textarea
              rows={3}
              className={cn(inputClass, "mt-1 h-auto py-2")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </Dialog>
      )}
    </div>
  );
}

const LEAVE_TYPES = ["Annual leave", "Personal leave", "Professional development", "Unpaid leave"];

function AddLeave({ state, onClose }: { state: FlowState; onClose: () => void }) {
  const [therapistId, setTherapistId] = useState(state.therapists[0]?.id ?? "");
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0] ?? "Annual leave");
  const days = Array.from({ length: 40 }, (_, i) => addBusinessDays(0, i + 1));
  const [fromD, setFromD] = useState(days[4] ?? 5);
  const [toD, setToD] = useState(days[4] ?? 5);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await act({
      type: "leave.create",
      therapistId,
      leaveType,
      fromD,
      toD: Math.max(fromD, toD),
    });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog
      title="Add leave for a therapist"
      description="Booked visits in this time are listed so each one gets a plan before you approve."
      onRequestClose={onClose}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Add leave
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <label className="text-caption font-semibold text-ink-700">
          Therapist
          <Select
            className="mt-1"
            value={therapistId}
            onChange={(e) => setTherapistId(e.target.value)}
          >
            {state.therapists.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.discipline}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-caption font-semibold text-ink-700">
          Type
          <Select className="mt-1" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
            {LEAVE_TYPES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-caption font-semibold text-ink-700">
            From
            <Select
              className="mt-1"
              value={String(fromD)}
              onChange={(e) => setFromD(Number(e.target.value))}
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {dayShort(d)}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-caption font-semibold text-ink-700">
            To
            <Select
              className="mt-1"
              value={String(Math.max(fromD, toD))}
              onChange={(e) => setToD(Number(e.target.value))}
            >
              {days
                .filter((d) => d >= fromD)
                .map((d) => (
                  <option key={d} value={d}>
                    {dayShort(d)}
                  </option>
                ))}
            </Select>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
