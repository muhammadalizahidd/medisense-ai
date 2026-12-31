"use client";

import { AlertTriangle, Bell, CalendarPlus } from "lucide-react";
import { useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { SortTh, useSort } from "@/components/ui/sort";
import { cn } from "@/lib/cn";
import {
  closeOffRows,
  closeOffTotals,
  daysLate,
  firstName,
  leadOf,
  type CloseOffRow,
} from "@/lib/admin-flow/derive";
import { addBusinessDays, dayShort } from "@/lib/admin-flow/time";
import { type FlowState } from "@/lib/admin-flow/types";
import { QueueFilters, useQueueFilters } from "./queue-filters";
import { act } from "./use-flow";
import { Footnote, FlowScreen, Initials, td, th } from "./ui";

export function CloseOff() {
  return <FlowScreen>{(state) => <List state={state} />}</FlowScreen>;
}

const statusLook: Record<CloseOffRow["status"], { label: string; cls: string }> = {
  lead: { label: "Clinical lead told", cls: "bg-over-bg text-over" },
  remind: { label: "Remind", cls: "bg-watch-bg text-watch" },
  reminded: { label: "Reminded", cls: "bg-sunken text-ink-700" },
  "on-time": { label: "On time", cls: "bg-healthy-bg text-healthy" },
};

function List({ state }: { state: FlowState }) {
  const f = useQueueFilters(state);
  const [status, setStatus] = useState<CloseOffRow["status"][]>([]);
  const sort = useSort();
  const all = closeOffRows(state);
  const rows = sort.apply(
    all.filter(
      (r) =>
        f.match({ patient: "", therapistId: r.therapist.id, words: r.therapist.discipline }) &&
        fits(status, r.status),
    ),
    {
      name: (r) => r.therapist.name,
      open: (r) => r.open,
      late: (r) => r.late,
      started: (r) => r.started.count,
      oldest: (r) => r.oldest,
      status: (r) => statusLook[r.status].label,
    },
  );
  const totals = closeOffTotals(state);
  const [sel, setSel] = useState(rows[0]?.therapist.id ?? "");
  const selected = rows.find((r) => r.therapist.id === sel) ?? rows[0];
  return (
    <div className="space-y-4">
      <header>
        <PageTitle>Visits to close off</PageTitle>
        <p className="mt-1 text-body text-ink-700">
          Visits that have passed but haven&apos;t been marked as attended, did not attend or
          cancelled, by therapist.
        </p>
      </header>
      <ol className="flex flex-wrap gap-x-6 gap-y-2 rounded-card border border-border bg-surface px-4 py-3 text-small text-ink-700">
        <li className="flex items-center gap-2">
          <Bell className="size-4 flex-none text-available" aria-hidden="true" />
          <span>
            <b className="text-ink-900">1 business day late:</b> automatic reminder
          </span>
        </li>
        <li className="flex items-center gap-2">
          <AlertTriangle className="size-4 flex-none text-watch" aria-hidden="true" />
          <span>
            <b className="text-ink-900">3 days late:</b> admin reminds or books catch-up time
          </span>
        </li>
        <li className="flex items-center gap-2">
          <AlertTriangle className="size-4 flex-none text-over" aria-hidden="true" />
          <span>
            <b className="text-ink-900">5 days late:</b> {leadOf(state)}, the clinical lead, is told
          </span>
        </li>
      </ol>
      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <QueueFilters state={state} f={f} hide={["program"]} placeholder="Therapist" />
            <MultiSelect
              chip
              prefix="Status"
              aria-label="Status"
              value={status}
              onChange={setStatus}
            >
              {(["lead", "remind", "reminded", "on-time"] as const).map((x) => (
                <option key={x} value={x}>
                  {statusLook[x].label}
                </option>
              ))}
            </MultiSelect>
          </div>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-160 border-collapse text-small [&_td]:px-2 [&_td:first-child]:pl-4 [&_th]:px-2 [&_th:first-child]:pl-4">
              <thead>
                <tr>
                  <SortTh sort={sort} id="name" className={th}>
                    Therapist
                  </SortTh>
                  <SortTh sort={sort} id="open" className={th}>
                    Open
                  </SortTh>
                  <SortTh sort={sort} id="late" className={th}>
                    Late
                  </SortTh>
                  <SortTh sort={sort} id="started" className={th}>
                    Started, not ended
                  </SortTh>
                  <SortTh sort={sort} id="oldest" className={th}>
                    Oldest · last reminder
                  </SortTh>
                  <SortTh sort={sort} id="status" className={th}>
                    Status
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const isSel = selected?.therapist.id === r.therapist.id;
                  const worst = daysLate(r.oldest);
                  return (
                    <tr
                      key={r.therapist.id}
                      onClick={() => setSel(r.therapist.id)}
                      className={cn(
                        "cursor-pointer border-t border-border hover:bg-sunken/60",
                        r.status === "remind" && "bg-watch-bg/40",
                        isSel &&
                          "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                      )}
                    >
                      <td className={td}>
                        <button
                          type="button"
                          aria-pressed={isSel}
                          className="flex cursor-pointer items-center gap-3 text-left"
                          onClick={() => setSel(r.therapist.id)}
                        >
                          <Initials name={r.therapist.name} />
                          <span>
                            <b className="block text-body text-ink-900">{r.therapist.name}</b>
                            <span className="text-ink-500">{r.therapist.discipline}</span>
                          </span>
                        </button>
                      </td>
                      <td className={cn(td, "text-h2 font-bold text-ink-900")}>{r.open}</td>
                      <td
                        className={cn(
                          td,
                          "text-h2 font-bold",
                          r.late ? "text-over" : "text-ink-500",
                        )}
                      >
                        {r.late}
                      </td>
                      <td className={td}>
                        <span
                          className={cn(
                            "rounded-tag px-2.5 py-1 text-caption font-semibold",
                            r.started.count ? "bg-watch-bg text-watch" : "bg-sunken text-ink-500",
                          )}
                        >
                          {r.started.count}
                          {r.started.d !== null ? ` · ${dayShort(r.started.d)}` : ""}
                        </span>
                      </td>
                      <td className={td}>
                        <b className="block text-ink-900">
                          {dayShort(addBusinessDays(0, -r.oldest))} ·{" "}
                          {worst ? `${worst} day${worst === 1 ? "" : "s"} late` : "due today"}
                        </b>
                        <span className="text-ink-500">{r.lastReminder}</span>
                      </td>
                      <td className={td}>
                        <span
                          className={cn(
                            "inline-block rounded-tag px-2.5 py-1 text-caption font-semibold",
                            statusLook[r.status].cls,
                          )}
                        >
                          {statusLook[r.status].label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-ink-500">
                      {all.length
                        ? "No therapist matches these filters."
                        : "Every visit is closed off."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={`${totals.open} open · ${totals.late} late · ${totals.started} started but not ended`}
            right="Late = not closed off within 2 business days"
          />
        </div>
        {selected && <Detail state={state} r={selected} />}
      </div>
    </div>
  );
}

function Detail({ state, r }: { state: FlowState; r: CloseOffRow }) {
  const [busy, setBusy] = useState<string | null>(null);
  const items = state.closeOff
    .filter((c) => c.therapistId === r.therapist.id)
    .sort((a, b) => b.bdAgo - a.bdAgo);
  const late = items.filter((c) => daysLate(c.bdAgo) > 0);
  const atLead = late.filter((c) => daysLate(c.bdAgo) >= 5).length;
  const thisWeek = items.filter((c) => c.bdAgo <= 4).length;
  const reminders = state.reminders.filter((x) => x.therapistId === r.therapist.id);
  const run = async (type: string) => {
    setBusy(type);
    await act({ type, therapistId: r.therapist.id });
    setBusy(null);
  };
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center gap-3">
        <Initials name={r.therapist.name} size="lg" />
        <div>
          <h2 className="text-h2 font-bold text-ink-900">{r.therapist.name}</h2>
          <p className="text-small text-ink-500">
            {r.open} to close off · {r.late} late · {thisWeek} from this week
          </p>
        </div>
      </div>
      {atLead > 0 && (
        <p className="mt-3 flex gap-2.5 rounded-card bg-over-bg px-4 py-3 text-small font-semibold text-over">
          <AlertTriangle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {atLead} visit{atLead === 1 ? " is" : "s are"} 5 or more business days late, so{" "}
          {leadOf(state)}, clinical lead, has been told. Until they are closed off, these
          patients&apos; records are incomplete.
        </p>
      )}
      <p className="mt-4 label-caps text-ink-700">{late.length ? "Late visits" : "Open visits"}</p>
      <ul className="mt-1 divide-y divide-border">
        {(late.length ? late : items).map((c) => {
          const n = daysLate(c.bdAgo);
          return (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-small">
              <span>
                <b className="block text-ink-900">{c.patient}</b>
                <span className="text-ink-500">
                  {dayShort(addBusinessDays(0, -c.bdAgo))} · {c.type} · {c.place}
                  {c.startedNotEnded ? " · started, not ended" : ""}
                </span>
              </span>
              <span
                className={cn(
                  "rounded-tag px-2.5 py-1 text-caption font-semibold",
                  n >= 5
                    ? "bg-over-bg text-over"
                    : n >= 3
                      ? "bg-watch-bg text-watch"
                      : n
                        ? "bg-watch-bg text-watch"
                        : "bg-healthy-bg text-healthy",
                )}
              >
                {n ? `${n} day${n === 1 ? "" : "s"} late` : "on time"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
        Reminders
      </p>
      {reminders.length === 0 ? (
        <p className="mt-1 text-small text-ink-500">None yet.</p>
      ) : (
        <ol className="mt-2 space-y-2 border-l border-border pl-4 text-small">
          {reminders.map((x, i) => (
            <li key={i}>
              <b className="block text-ink-900">{x.text}</b>
              <span className="text-ink-500">
                {dayShort(x.d)} · {x.sub}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button loading={busy === "closeoff.catchup"} onClick={() => void run("closeoff.catchup")}>
          <CalendarPlus className="size-4" aria-hidden="true" />
          Book catch-up time
        </Button>
        <Button
          variant="primary"
          loading={busy === "closeoff.remind"}
          onClick={() => void run("closeoff.remind")}
        >
          <Bell className="size-4" aria-hidden="true" />
          Send reminder
        </Button>
      </div>
      <p className="mt-3 rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
        Admin can&apos;t close off a visit for a therapist. Only {firstName(r.therapist.name)} knows
        what happened.
      </p>
    </aside>
  );
}
