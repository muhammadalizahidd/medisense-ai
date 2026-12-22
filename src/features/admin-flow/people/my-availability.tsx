"use client";

import { CalendarOff, Info } from "lucide-react";
import { useState } from "react";
import { HoursForm } from "./hours-form";
import { Button } from "@/components/ui/button";
import {
  closureApplies,
  nextHoliday,
  regionLabel,
  weekDaysLabel,
  weekHours,
  weekOn,
} from "@/lib/admin-flow/people";
import { dayShort } from "@/lib/admin-flow/time";
import type { FlowState, HoursRequest, Therapist } from "@/lib/admin-flow/types";
import { Panel } from "../ui";
import { askedOn, Tag, useBusy, WeekPattern, type Tone } from "./bits";

const look: Record<HoursRequest["status"], { label: string; tone: Tone }> = {
  pending: { label: "Waiting for HR", tone: "watch" },
  approved: { label: "Approved", tone: "healthy" },
  declined: { label: "Declined", tone: "neutral" },
};

/** My hours: a therapist asks for a change and HR decides; nothing here saves on its own. */
export function MyAvailability({ state, t }: { state: FlowState; t: Therapist }) {
  const [form, setForm] = useState(0);
  const [busy, run] = useBusy();
  const mine = state.hoursRequests.filter((h) => h.therapistId === t.id);
  const waiting = mine.find((h) => h.status === "pending");
  const week = weekOn(t, 0);
  const shut = [
    ...nextHoliday().map((h) => ({ d: h.d, name: h.name })),
    ...state.closures
      .filter((c) => c.toD >= 0 && closureApplies(c, t))
      .map((c) => ({ d: c.fromD, name: c.name })),
  ]
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  return (
    <div className="space-y-4">
      <p className="flex gap-3 rounded-card border border-border bg-surface px-5 py-3.5 text-body text-ink-700">
        <Info className="mt-0.5 size-5 flex-none text-accent" aria-hidden="true" />
        <span>
          <b className="font-semibold text-ink-900">
            Patients are only offered times when you work.
          </b>{" "}
          Changes to your hours go to HR first; your current hours apply until approved. For a day
          or two off, use Leave instead.
        </span>
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {waiting && (
            <Panel
              title="Your change of hours is with HR"
              aside={<Tag tone="watch">Waiting for HR</Tag>}
            >
              <p className="text-body text-ink-700">
                {waiting.summary} · from {dayShort(waiting.fromD)}. Your current hours stay in place
                until HR approves it.
              </p>
              <div className="mt-3">
                <WeekPattern week={week} next={waiting.week} />
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  loading={busy === "withdraw"}
                  onClick={() => void run("withdraw", { type: "hours.withdraw", id: waiting.id })}
                >
                  Withdraw request
                </Button>
              </div>
            </Panel>
          )}
          <section className="rounded-card border border-border bg-surface p-5">
            <div className="mb-4 flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-section font-semibold text-ink-900">
                  Request a change to my working hours
                </h2>
                <p className="text-small text-ink-500">
                  Your current hours stay in place until HR approves the change.
                </p>
              </div>
              {!waiting && <Tag tone="watch">Editing · not sent</Tag>}
            </div>
            <HoursForm key={form} state={state} t={t} onDone={() => setForm((n) => n + 1)} />
          </section>
        </div>
        <aside className="space-y-4">
          <Panel title="Where and how I work">
            <dl className="divide-y divide-border text-small">
              {[
                ["Region", regionLabel(t.area)],
                ["Starts from", `Home · ${t.base}`],
                ["Working week", `${weekDaysLabel(week)} · ${weekHours(week)} h`],
                ["Longest drive between visits", `${t.maxDrive} min`],
                ["Most visits in a day", String(t.maxVisits)],
                [
                  "Settings",
                  t.settings
                    .filter((x) => x.ok)
                    .map((x) => x.place)
                    .join(", "),
                ],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="text-right font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-small text-ink-500">
              Admin uses these to offer you new patients. Ask HR to change your region.
            </p>
          </Panel>
          <Panel title="Days already blocked">
            <ul className="divide-y divide-border text-small">
              {shut.map((x) => (
                <li key={`${x.d}-${x.name}`} className="flex items-center gap-2.5 py-2.5">
                  <CalendarOff className="size-4 flex-none text-over" aria-hidden="true" />
                  <b className="w-24 flex-none font-semibold text-ink-900">{dayShort(x.d)}</b>
                  <span className="text-ink-700">{x.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-small text-ink-500">
              Queensland public holidays are blocked for everyone. Nothing can be booked on them.
            </p>
          </Panel>
          <Panel title="My requests">
            {mine.length === 0 ? (
              <p className="text-small text-ink-500">You haven&apos;t asked for a change yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {mine.map((h) => (
                  <li key={h.id} className="py-3 text-small">
                    <div className="flex items-start justify-between gap-3">
                      <b className="font-semibold text-ink-900">{h.summary}</b>
                      <Tag tone={look[h.status].tone}>{look[h.status].label}</Tag>
                    </div>
                    <p className="mt-0.5 text-ink-500">
                      {h.ongoing ? "Ongoing" : "Set period"} · from {dayShort(h.fromD)}
                      {h.toD !== null && ` to ${dayShort(h.toD)}`} · {askedOn(h.askedD)}
                    </p>
                    {h.status === "declined" && h.declineReason && (
                      <p className="mt-1 text-ink-900">
                        &ldquo;{h.declineReason}&rdquo; {h.decidedBy}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
