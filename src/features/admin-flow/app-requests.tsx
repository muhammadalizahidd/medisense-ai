"use client";

import {
  Bell,
  CalendarDays,
  FileText,
  FolderOpen,
  HeartPulse,
  Home,
  Lock,
  MessageSquare,
  Phone,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { inputClass } from "@/components/ui/sheet";
import { SortTh, useSort } from "@/components/ui/sort";
import { cn } from "@/lib/cn";
import { firstName, openAppRequests, therapistOf } from "@/lib/admin-flow/derive";
import { businessDaysBetween, clock, dayShort } from "@/lib/admin-flow/time";
import type { AppRequest, FlowState } from "@/lib/admin-flow/types";
import { QueueFilters, useQueueFilters } from "./queue-filters";
import { act, setQueryParam, useQueryParam } from "./use-flow";
import { Footnote, FlowScreen, td, th } from "./ui";

export function AppRequests() {
  return <FlowScreen>{(state) => <List state={state} />}</FlowScreen>;
}

const kindLook: Record<
  AppRequest["kind"],
  { icon: LucideIcon; label: string; title: string; cls: string }
> = {
  health: { icon: HeartPulse, label: "Health info", title: "Health info update", cls: "text-over" },
  contact: {
    icon: Phone,
    label: "Contact details",
    title: "Contact details update",
    cls: "text-available",
  },
  address: { icon: Home, label: "Address", title: "Address update", cls: "text-healthy" },
};
const goesIcon = { file: FolderOpen, bell: Bell, lock: Lock, calendar: CalendarDays } as const;

function received(r: AppRequest) {
  return r.receivedD === 0 ? `Today ${clock(r.receivedMin)}` : dayShort(r.receivedD);
}

function StatusPill({ r }: { r: AppRequest }) {
  const age = businessDaysBetween(r.receivedD, 0);
  const [label, cls] =
    r.status === "approved"
      ? ["Approved", "bg-healthy-bg text-healthy"]
      : r.status === "declined"
        ? ["Declined", "bg-sunken text-ink-700"]
        : r.status === "asked"
          ? ["Asked family", "bg-sunken text-ink-700"]
          : age >= 1
            ? [`${age} day${age === 1 ? "" : "s"}`, "bg-watch-bg text-watch"]
            : ["New", "bg-available-bg text-available"];
  return (
    <span
      className={cn("rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap", cls)}
    >
      {label}
    </span>
  );
}

function List({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const [picked, setSel] = useState<string | null>(null);
  // A link to one item opens it; a click in the list wins after that.
  const sel = picked ?? wanted;
  const f = useQueueFilters(state);
  const sort = useSort();
  const all = openAppRequests(state);
  const open = sort.apply(
    all.filter((r) => f.match({ ...r, words: `${r.from.name} ${r.summary}` })),
    {
      patient: (r) => r.patient,
      request: (r) => kindLook[r.kind].label,
      from: (r) => r.from.name,
      received: (r) => r.receivedD * 1440 + r.receivedMin,
      status: (r) => r.status,
    },
  );
  const selected = state.appRequests.find((r) => r.id === sel) ?? open[0];
  const done = state.appRequests.filter((r) => r.status === "approved" || r.status === "declined");
  const rows = selected && !open.includes(selected) ? [...open, selected] : open;
  const approved = done.filter((r) => r.status === "approved").length;
  const declined = done.filter((r) => r.status === "declined").length;
  return (
    <div className="space-y-4">
      <header>
        <PageTitle>Patient app requests</PageTitle>
        <p className="mt-1 text-body text-ink-700">
          Changes families send from the patient app. Nothing changes in the record until admin
          approves it.
        </p>
      </header>
      <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-card border border-border bg-surface px-4 py-2.5 text-small font-semibold text-ink-900">
        <span className="flex items-center gap-2">
          <Phone className="size-4 text-accent" aria-hidden="true" />
          Contact details: admin approves
        </span>
        <span className="flex items-center gap-2">
          <Home className="size-4 text-accent" aria-hidden="true" />
          Address: admin approves and checks bookings
        </span>
        <span className="flex items-center gap-2">
          <HeartPulse className="size-4 text-over" aria-hidden="true" />
          Health info: admin checks, therapist must read it before the next visit
        </span>
      </div>
      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-3">
          <QueueFilters state={state} f={f} />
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
                {rows.map((r) => {
                  const k = kindLook[r.kind];
                  const t = therapistOf(state, r.therapistId);
                  const isSel = selected?.id === r.id;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => {
                        setSel(r.id);
                        setQueryParam("id", r.id);
                      }}
                      className={cn(
                        "cursor-pointer border-t border-border hover:bg-sunken/60",
                        isSel &&
                          "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                      )}
                    >
                      <td className={td}>
                        <b className="block text-body text-ink-900">{r.patient}</b>
                        <span className="text-ink-500">
                          {r.program} · {r.discipline} · {t ? firstName(t.name) : ""}
                        </span>
                      </td>
                      <td className={td}>
                        <span className={cn("flex items-center gap-1.5 font-semibold", k.cls)}>
                          <k.icon className="size-4" aria-hidden="true" />
                          {k.label}
                        </span>
                        <span className="text-ink-500">{r.summary}</span>
                      </td>
                      <td className={td}>
                        <b className="block text-ink-900">
                          {r.from.name}, {r.from.relation}
                        </b>
                        <span className="text-ink-500">Patient app</span>
                      </td>
                      <td className={cn(td, "font-semibold whitespace-nowrap text-ink-900")}>
                        {received(r)}
                      </td>
                      <td className={td}>
                        <StatusPill r={r} />
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-ink-500">
                      {f.on
                        ? "No request matches these filters."
                        : "No requests waiting. New ones from the patient app appear here."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={`Approved: ${approved} · declined: ${declined}`}
            right="Health info always goes to the treating therapist too"
          />
        </div>
        {selected && <Detail key={selected.id} state={state} r={selected} />}
      </div>
    </div>
  );
}

function Detail({ state, r }: { state: FlowState; r: AppRequest }) {
  const k = kindLook[r.kind];
  const t = therapistOf(state, r.therapistId);
  const tFirst = t ? firstName(t.name) : "the therapist";
  const from = firstName(r.from.name);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"decline" | "ask" | null>(null);
  const [text, setText] = useState("");
  const next = state.visits
    .filter((v) => v.patientId === r.patientId && v.d >= 0 && v.status === "booked")
    .sort((a, b) => a.d - b.d || a.start - b.start)[0];
  const open = r.status === "new" || r.status === "asked";
  const run = async (decision: "approve" | "decline" | "ask", reason?: string) => {
    setBusy(decision);
    const ok = await act({ type: "app.decide", id: r.id, decision, reason });
    setBusy(null);
    if (ok) setDialog(null);
  };
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex items-center gap-1.5 text-small font-semibold", k.cls)}>
          <k.icon className="size-4" aria-hidden="true" />
          {k.title}
        </span>
        <StatusPill r={r} />
      </div>
      <h2 className="mt-2 text-h2 font-bold text-ink-900">{r.patient}</h2>
      <p className="text-small text-ink-500">
        From {r.from.name}, {r.from.relation} · patient app
      </p>
      <blockquote className="mt-3 rounded-card border-l-4 border-border-strong bg-sunken px-4 py-3 text-body text-ink-900">
        &ldquo;{r.words}&rdquo;
      </blockquote>
      {r.question && (
        <dl className="mt-3 space-y-2 rounded-card border border-border px-4 py-3 text-small">
          <div>
            <dt className="text-ink-500">We asked</dt>
            <dd className="text-ink-900">{r.question}</dd>
          </div>
          <div>
            <dt className="text-ink-500">{from} answered</dt>
            <dd className="font-semibold text-ink-900">{r.reply ?? "No answer yet"}</dd>
          </div>
        </dl>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3 text-small">
        <div className="rounded-card border border-border px-3 py-2.5">
          <p className="text-ink-500">{r.now.label}</p>
          <p className="text-ink-900">{r.now.value}</p>
        </div>
        <div className="rounded-card border-2 border-accent-fill bg-accent-tint/30 px-3 py-2.5">
          <p className="text-ink-500">After approval</p>
          <p className="font-semibold text-ink-900">{r.after}</p>
        </div>
      </div>
      <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
        Where it goes
      </p>
      <ul className="mt-2 space-y-3 text-small text-ink-900">
        {r.goes.map((g) => {
          const Icon = goesIcon[g.icon];
          return (
            <li key={g.text} className="flex gap-2.5">
              <Icon
                className={cn(
                  "mt-0.5 size-4 flex-none",
                  g.icon === "bell"
                    ? "text-watch"
                    : g.icon === "file"
                      ? "text-accent"
                      : "text-ink-500",
                )}
                aria-hidden="true"
              />
              <span>
                {g.text}
                {g.icon === "bell" && next && g.text.endsWith("next visit")
                  ? `, ${dayShort(next.d)}. It shows on ${tFirst}'s visit as "New health info"`
                  : ""}
              </span>
            </li>
          );
        })}
        {r.kind === "address" && (
          <li className="flex gap-2.5">
            <CalendarDays className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
            <span>
              Home visits booked from now use the new address; check travel for {tFirst} in the
              Calendar.
            </span>
          </li>
        )}
      </ul>
      {open ? (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setText("");
              setDialog("decline");
            }}
          >
            Decline
          </Button>
          <Button
            onClick={() => {
              setText("");
              setDialog("ask");
            }}
          >
            <MessageSquare className="size-4" aria-hidden="true" />
            Ask {from}
          </Button>
          <Button
            variant="primary"
            className="grow"
            loading={busy === "approve"}
            onClick={() => void run("approve")}
          >
            {r.kind === "health" ? `Approve, send to ${tFirst}` : "Approve"}
          </Button>
        </div>
      ) : (
        <p
          className={cn(
            "mt-5 flex items-center gap-2 rounded-card px-4 py-3 text-small font-semibold",
            r.status === "approved" ? "bg-healthy-bg text-healthy" : "bg-sunken text-ink-700",
          )}
        >
          <FileText className="size-4" aria-hidden="true" />
          {r.status === "approved"
            ? r.kind === "health"
              ? `Approved and sent to ${tFirst}`
              : "Approved. The record is updated."
            : `Declined. The family was told why.${r.reason ? ` ${r.reason}` : ""}`}
        </p>
      )}
      {dialog && (
        <Dialog
          title={dialog === "decline" ? "Decline this request" : `Ask ${from} a question`}
          description={
            dialog === "decline"
              ? `${from} sees the reason in the patient app.`
              : `Sent to ${from} in the patient app. The request stays open.`
          }
          onRequestClose={() => setDialog(null)}
          size="sm"
          footer={
            <>
              <Button onClick={() => setDialog(null)}>Back</Button>
              <Button
                variant={dialog === "decline" ? "danger-solid" : "primary"}
                disabled={!text.trim()}
                loading={busy === dialog}
                onClick={() => void run(dialog, text)}
              >
                {dialog === "decline" ? "Decline" : "Send question"}
              </Button>
            </>
          }
        >
          <label className="block text-caption font-semibold text-ink-700">
            {dialog === "decline" ? "Reason" : "Question"}
            <textarea
              rows={3}
              className={cn(inputClass, "mt-1 h-auto py-2")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        </Dialog>
      )}
    </aside>
  );
}
