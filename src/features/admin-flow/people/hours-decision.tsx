"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { describeWeekChange, hoursRequestVisits, weekHours, weekOn } from "@/lib/admin-flow/people";
import { firstName } from "@/lib/admin-flow/derive";
import { clock, dayYear, weekdayName } from "@/lib/admin-flow/time";
import type { FlowState, HoursRequest, Therapist } from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { ReasonDialog, Tag, WeekPattern } from "./bits";
import { askedLabel } from "./leave-tab";

/** A change of hours waiting for HR: what changes, and which regular visits need a new time. */
export function HoursDecision({
  state,
  t,
  h,
  pattern = false,
}: {
  state: FlowState;
  t: Therapist;
  h: HoursRequest;
  /** Shows the whole week beside it. */
  pattern?: boolean;
}) {
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = firstName(t.name);
  const now = weekOn(t, h.fromD);
  const visits = hoursRequestVisits(state, h);
  const a = weekHours(now);
  const b = weekHours(h.week);
  return (
    <section className="rounded-card border border-available-dot/40 bg-available-bg/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-section font-semibold text-available">
            Change of hours waiting for a decision
          </h3>
          <p className="mt-0.5 text-body text-ink-700">
            {askedLabel(h.askedD).replace(/^a/, "A")} ·{" "}
            {h.ongoing
              ? `ongoing from ${dayYear(h.fromD)}`
              : `${dayYear(h.fromD)} to ${dayYear(h.toD ?? h.fromD)}`}
            {h.reason && ` · ${h.reason}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setDeclining(true)}>Decline…</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await act({ type: "hours.approve", id: h.id });
              setBusy(false);
            }}
          >
            <Check className="size-4" aria-hidden="true" />
            Approve
          </Button>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-control border border-border bg-surface p-4">
          <p className="label-caps text-ink-500">What changes</p>
          <ul className="mt-1.5 text-body font-semibold text-ink-900">
            {describeWeekChange(now, h.week).map((c) => (
              <li key={c}>{c}.</li>
            ))}
          </ul>
          <p className="mt-1 text-small text-ink-700">
            {a} h → {b} h a week. Caseload limit stays {t.limit}.
          </p>
        </div>
        <div className="rounded-control border border-border bg-surface p-4">
          <p className="label-caps text-ink-500">
            {visits.length
              ? `${visits.length} regular ${visits.length === 1 ? "visit needs" : "visits need"} a new time`
              : "No booked visits are affected"}
          </p>
          <ul className="mt-1.5 space-y-1 text-body text-ink-900">
            {visits.map(({ visit }) => (
              <li key={visit.id}>
                <span className="font-semibold">{visit.patient}</span>
                <span className="text-small text-ink-500">
                  {" "}
                  · {visit.program} · {visit.repeat ?? weekdayName(visit.d)}, {clock(visit.start)}
                </span>
              </li>
            ))}
          </ul>
          {visits.length > 0 && (
            <p className="mt-1.5 text-small text-ink-500">
              Approve sends {visits.length === 2 ? "both" : visits.length === 1 ? "it" : "them"} to
              Change requests to offer new times.
            </p>
          )}
        </div>
      </div>
      {pattern && (
        <div className="mt-3 rounded-control border border-border bg-surface p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="flex-1 label-caps text-ink-500">The new week</p>
            <Tag tone="neutral">Striped: hours being removed</Tag>
          </div>
          <WeekPattern week={now} next={h.week} />
        </div>
      )}
      {declining && (
        <ReasonDialog
          title="Decline this change of hours"
          description={`${who} sees the reason. Their current hours stay as they are.`}
          confirm="Decline"
          onSend={(reason) => act({ type: "hours.decline", id: h.id, reason })}
          onClose={() => setDeclining(false)}
        />
      )}
    </section>
  );
}
