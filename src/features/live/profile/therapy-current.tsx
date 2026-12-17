"use client";

import { ArrowRight, Home, Hourglass, Video } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { statusTone, type AssessDto, type AssessRow } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import { keyResults } from "@/lib/live/key-results";
import { todayInput } from "@/lib/live/time";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { Tag } from "@/components/ui/tag";
import { Skeleton } from "../bits";
import { Chip } from "../unified/bits";
import type { Base } from "./care-parts";
import {
  GoalRow,
  KeyResults,
  Tiles,
  assessmentName,
  caps,
  shortDay,
  weekDay,
} from "./therapy-bits";

const card = "flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5";

function Restricted({ children }: { children: string }) {
  return <p className="rounded-control bg-sunken px-4 py-3 text-small text-ink-700">{children}</p>;
}

/** Who gave consent for the assessment, in a few words. */
const consentLine = (a: AssessDto, first: string) =>
  a.consent === "Obtained"
    ? `Given · ${a.consentLog.assessment ? first : "recorded"}`
    : a.consent || "Not recorded";

/** The assessment the plan rests on, read at a glance. */
export function AssessmentPanel({
  row,
  others,
  base,
  readOnly = false,
}: {
  /** Another therapist's therapy: nothing here is carried on from this screen. */
  readOnly?: boolean;
  row: AssessRow | null;
  /** Other assessments for this service; one still open is offered to continue. */
  others: AssessRow[];
  base: Base;
}) {
  const res = useResource<{ assessment: AssessDto }>(
    row ? `/api/care/assessments/${row.id}` : null,
    (e) => e.type === "care",
  );
  const a = res.data?.assessment;
  const open = others.filter((x) => !x.signedAt && x.status !== "Cancelled" && x.id !== row?.id);
  const href = row ? `${base}/assessments/${row.id}` : "";
  const first = row?.participant.split(" ")[0] ?? "";
  if (!row)
    return (
      <section className={card} aria-label="Current assessment">
        <h3 className={caps}>Current assessment</h3>
        <p className="text-small text-ink-700">No assessment yet for this service.</p>
      </section>
    );
  const f = a?.ot;
  const Where = row.mode === "Telehealth" ? Video : Home;
  const rows = a ? keyResults(a) : [];
  const picked = f ? [...new Set([...f.recommendations, ...f.recsAgreed])] : [];
  const present = f?.present.join(" · ");
  return (
    <section className={card} aria-label="Current assessment">
      <header>
        <h3 className={caps}>Current assessment</h3>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-section font-bold text-ink-900">
          {assessmentName(row.purpose)} · {row.ref}
          <Tag tone={statusTone[row.status]}>{row.signedAt ? "Signed" : row.status}</Tag>
        </p>
        <p className="flex flex-wrap items-center gap-x-1 text-caption text-ink-500">
          {row.clinician}
          {row.mode && (
            <span className="inline-flex items-center gap-1">
              · <Where className="size-3.5" aria-hidden="true" /> {row.mode}
            </span>
          )}
          <span>· {weekDay(row.signedAt ?? row.updatedAt)}</span>
        </p>
      </header>
      {res.error && !a ? (
        <Restricted>The assessment’s details aren’t available to your role.</Restricted>
      ) : !a ? (
        <Skeleton className="h-64" />
      ) : a.view !== "clinical" ? (
        <Restricted>Clinical details are restricted to the treating team.</Restricted>
      ) : (
        <>
          <Tiles
            items={[
              { label: "Consent", value: consentLine(a, first) },
              { label: "Present", value: present || "Not recorded" },
              {
                label: "Areas",
                value: `${f?.scenarios.length ?? a.domains.filter((d) => d.included).length} assessed`,
              },
            ]}
          />
          <KeyResults rows={rows} />
          {f?.interpretation && (
            <div>
              <h4 className={cn(caps, "mb-1.5")}>Clinical interpretation</h4>
              <blockquote className="rounded-r-control border-l-4 border-accent-fill bg-sunken px-3.5 py-2.5 text-small text-ink-900">
                {f.interpretation}
              </blockquote>
            </div>
          )}
          {picked.length > 0 && (
            <div>
              <h4 className={cn(caps, "mb-1.5")}>Recommendations</h4>
              <ul className="flex flex-wrap gap-1.5">
                {picked.map((x) => (
                  <li
                    key={x}
                    className="rounded-full bg-select px-3 py-1 text-caption font-semibold text-on-select"
                  >
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {open.map((o) => (
        <p
          key={o.id}
          className="flex flex-wrap items-center gap-2 rounded-control border border-watch bg-watch-bg px-3.5 py-2.5 text-small text-ink-900"
        >
          <Hourglass className="size-4 text-watch" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <b>
              {assessmentName(o.purpose)} {o.ref}
            </b>{" "}
            in progress · {o.progress}%
            {o.due
              ? ` · ${o.due.slice(0, 10) < todayInput() ? "was due" : "due"} ${weekDay(o.due)}`
              : ""}
          </span>
          <Link href={`${base}/assessments/${o.id}`} className="font-semibold text-accent">
            {base === "/therapist" && !readOnly ? "Continue" : "Open"}{" "}
            <ArrowRight className="inline size-3.5" aria-hidden="true" />
          </Link>
        </p>
      ))}
      <div>
        <ButtonLink href={`${href}?tab=report`} size="sm" variant="secondary">
          View full report
        </ButtonLink>
      </div>
    </section>
  );
}

/** The plan now being followed, with each goal's progress and what is still to be done. */
export function PlanPanel({
  plan,
  sessions,
  assessmentHref,
  canAct,
  loading,
  draft,
  base,
}: {
  plan: PlanFullDto | null;
  sessions: PlanSessionRow[];
  /** The workspace the plan is worked in, when there is one. */
  assessmentHref: string | null;
  /** The viewer is the treating therapist. */
  canAct: boolean;
  loading: boolean;
  /** A next version waiting to be signed, while this one is still followed. */
  draft: { version: number } | null;
  base: Base;
}) {
  if (!plan)
    return (
      <section className={card} aria-label="Active plan and goals">
        <h3 className={caps}>Active plan &amp; goals</h3>
        {loading ? (
          <Skeleton className="h-64" />
        ) : (
          <p className="text-small text-ink-700">No treatment plan yet.</p>
        )}
      </section>
    );
  const goals = plan.goals.filter((g) => g.state !== "Revised");
  const met = goals.filter((g) => g.state === "Achieved").length;
  // A plan without a session count is read from the visits booked for it.
  const planned = plan.ot.sessions ?? sessions.length;
  const done = sessions.filter((s) =>
    ["Completed", "Partially Completed"].includes(s.attendance),
  ).length;
  const overdue =
    Boolean(plan.reviewDate) &&
    plan.reviewDate < todayInput() &&
    ["Active", "Under Review"].includes(plan.state);
  const today = todayInput();
  const href = assessmentHref ? `${assessmentHref}?tab=plan` : `${base}/plans/${plan.id}`;
  const every = [
    (plan.ot.interval || plan.frequency).toLowerCase(),
    plan.ot.minutes ? `${plan.ot.minutes} min` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <section className={card} aria-label="Active plan and goals">
      <header>
        <h3 className={caps}>Active plan &amp; goals</h3>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-section font-bold text-ink-900">
          Treatment plan · {plan.ref} v{plan.version}
          <Chip tone={plan.state === "Active" ? "healthy" : "neutral"}>{plan.state}</Chip>
        </p>
        <p className="text-caption text-ink-500">
          {[
            plan.informed === "Agreed" ? `Agreed with ${plan.participant.split(" ")[0]}` : "",
            plan.signed ? `signed ${weekDay(plan.signed.at)}` : "not signed yet",
            plan.signed?.by ?? plan.clinician,
          ]
            .filter(Boolean)
            .join(" · ")
            .replace(/^./, (c) => c.toUpperCase())}
        </p>
      </header>
      <Tiles
        items={[
          {
            label: "Sessions",
            value: planned
              ? [`${done} of ${planned}`, every].filter(Boolean).join(" · ")
              : every || "Not set",
          },
          {
            label: "Dates",
            value: plan.startDate
              ? `${shortDay(plan.startDate)} → ${shortDay(plan.expectedEnd || plan.reviewDate) || "open"}`
              : "Not set",
          },
          {
            label: "Review",
            value: plan.reviewDate
              ? `${overdue ? "Overdue · " : ""}${shortDay(plan.reviewDate)}`
              : "Not set",
            over: overdue,
          },
        ]}
      />
      {goals.length > 0 && (
        <div>
          <h4 className={cn(caps, "mb-1.5")}>
            Goals · {met} of {goals.length} met
          </h4>
          <ul className="flex flex-col gap-2">
            {goals.map((g, i) => (
              <GoalRow
                key={g.id}
                g={g}
                n={i + 1}
                sessions={sessions}
                planned={planned}
                figures={plan.view === "clinical"}
              />
            ))}
          </ul>
        </div>
      )}
      {plan.interventions.length > 0 && (
        <div>
          <h4 className={cn(caps, "mb-1.5")}>Interventions</h4>
          <ul className="flex flex-wrap gap-1.5">
            {plan.interventions.map((x) => (
              <li
                key={x.id}
                className="rounded-full border border-border-strong px-3 py-1 text-caption font-semibold text-ink-900"
              >
                {x.name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.ot.actions.length > 0 && (
        <div>
          <h4 className={cn(caps, "mb-1")}>Actions</h4>
          <ul className="divide-y divide-dashed divide-border-strong text-small">
            {plan.ot.actions.map((x) => (
              <li key={x.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 text-ink-900">{x.text}</span>
                <span className="text-caption text-ink-500">{x.owner || "Not assigned"}</span>
                {x.status === "Done" ? (
                  <Chip tone="healthy">Done</Chip>
                ) : x.due ? (
                  <Chip tone={x.due < today ? "over" : "watch"}>
                    {x.due < today ? "Overdue" : `Due ${shortDay(x.due)}`}
                  </Chip>
                ) : (
                  <Chip>Ongoing</Chip>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {draft && (
        <p className="flex flex-wrap items-center gap-2 rounded-control border border-watch bg-watch-bg px-3.5 py-2.5 text-small text-ink-900">
          <Hourglass className="size-4 text-watch" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <b>Version {draft.version}</b> is drafted and waiting to be signed
          </span>
          <Link href={href} className="font-semibold text-accent">
            Open <ArrowRight className="inline size-3.5" aria-hidden="true" />
          </Link>
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        <ButtonLink href={href} size="sm" variant="secondary">
          View plan
        </ButtonLink>
        {canAct &&
          !draft &&
          assessmentHref &&
          ["Active", "Under Review", "Paused"].includes(plan.state) && (
            <>
              <ButtonLink href={href} size="sm" variant="secondary">
                Revise plan (v{plan.version + 1})
              </ButtonLink>
              <ButtonLink href={`${assessmentHref}?tab=progress`} size="sm" variant="primary">
                Start review
              </ButtonLink>
            </>
          )}
      </div>
    </section>
  );
}
