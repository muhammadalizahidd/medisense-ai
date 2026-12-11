"use client";

import { ArrowRight, ChevronDown, FileText } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { statusTone, type AssessRow } from "@/lib/live/assess";
import { useNow, useResource } from "@/lib/live/client";
import { shortDate } from "@/lib/live/time";
import { stateTone, type PlanRow, type PlanSessionRow } from "@/lib/live/tplan";
import { cn } from "@/lib/cn";
import { when } from "../ops-bits";
import type { Base } from "./care-parts";

/**
 * One treatment: an assessment and everything that follows from it (plan, booked sessions, the
 * sessions themselves, the review). Older plans made before assessments moved here stand alone.
 */
export type Treatment = { key: string; a: AssessRow | null; plan: PlanRow | null };

const ENDED_PLAN = ["Completed", "Discontinued", "Superseded"];
const DONE = ["Completed", "Partially Completed"];
const GONE = ["Cancelled", "No Show"];

const rank = (p: PlanRow) => (p.state === "Superseded" ? 1 : 0);

/**
 * Pairs each service's plan with the assessment it follows: the newest signed one (or the newest,
 * when none is signed yet), as the workspace does. The plan preferred is the newest that hasn't
 * been replaced. Newest first.
 */
export function treatmentsOf(assessments: AssessRow[], plans: PlanRow[]): Treatment[] {
  const real = plans.filter((p): p is PlanRow & { id: string } => Boolean(p.id));
  const latest = (needId: string) =>
    real
      .filter((p) => p.needId === needId)
      .sort((x, y) => rank(x) - rank(y) || y.updatedAt.localeCompare(x.updatedAt))[0] ?? null;
  const byDate = [...assessments].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
  const owner = new Map<string, string>();
  for (const a of byDate) {
    if (!a.needId || a.status === "Cancelled") continue;
    const held = owner.get(a.needId);
    const heldRow = byDate.find((x) => x.id === held);
    if (!held || (!heldRow?.signedAt && a.signedAt)) owner.set(a.needId, a.id);
  }
  const used = new Set<string>();
  const out: Treatment[] = byDate.map((a) => {
    const plan = a.needId && owner.get(a.needId) === a.id ? latest(a.needId) : null;
    if (plan) used.add(plan.id);
    return { key: a.id, a, plan };
  });
  for (const p of real) {
    if (used.has(p.id) || out.some((t) => t.plan?.needId === p.needId)) continue;
    if (latest(p.needId)?.id !== p.id) continue;
    out.push({ key: `plan-${p.id}`, a: null, plan: p });
  }
  const at = (t: Treatment) => t.a?.updatedAt ?? t.plan?.updatedAt ?? "";
  return out.sort((x, y) => at(y).localeCompare(at(x)));
}

/**
 * Still running: an assessment not yet signed (work to finish), or the signed one that holds its
 * service's plan, until the plan closes or the review is signed. The rest are earlier treatments.
 */
export function endedOf(list: Treatment[]) {
  const ended = new Set<string>();
  for (const t of list) {
    const open = t.a && !t.a.signedAt && t.a.status !== "Cancelled";
    const running =
      t.plan && !ENDED_PLAN.includes(t.plan.state) && !t.a?.reviewed && t.a?.status !== "Cancelled";
    if (!open && !running) ended.add(t.key);
  }
  return ended;
}

/** The workspace tab a treatment's next step lives on. */
const tabFor = ["assess", "plan", "plan", "sessions", "progress"] as const;

/**
 * The patient's treatments, one card each, in the same journey as the assessment header. The ones
 * still running come first; finished ones fold away under "Earlier treatments".
 */
export function TreatmentsList({
  list,
  base,
  start,
  other,
}: {
  list: Treatment[];
  base: Base;
  /** Start an assessment for a service that has none yet. */
  start?: ReactNode;
  /** Visits that belong to no treatment. */
  other?: ReactNode;
}) {
  const ended = endedOf(list);
  const current = list.filter((t) => !ended.has(t.key));
  const earlier = list.filter((t) => ended.has(t.key));
  return (
    <div className="flex flex-col gap-4">
      {start}
      {list.length === 0 && !start && (
        <div className="rounded-card border border-dashed border-border-strong bg-surface px-6 py-10 text-center">
          <p className="text-small text-ink-700">
            No treatments yet. One starts with the initial assessment for an accepted service.
          </p>
        </div>
      )}
      {current.map((t) => (
        <TreatmentCard key={t.key} t={t} base={base} />
      ))}
      {earlier.length > 0 && (
        <details className="group rounded-card border border-border bg-surface">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-small font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
            <span>
              Earlier treatments{" "}
              <span className="font-normal text-ink-500">· {earlier.length}</span>
            </span>
            <ChevronDown
              className="size-4 text-ink-500 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="flex flex-col gap-4 border-t border-border p-4">
            {earlier.map((t) => (
              <TreatmentCard key={t.key} t={t} base={base} />
            ))}
          </div>
        </details>
      )}
      {other}
    </div>
  );
}

function TreatmentCard({ t, base }: { t: Treatment; base: Base }) {
  const { a, plan } = t;
  const rows = useResource<{ sessions: PlanSessionRow[] }>(
    plan?.id ? `/api/care/plans/${plan.id}/sessions` : null,
    (e) => e.type === "care",
  );
  const sessions = rows.data?.sessions ?? [];
  const planned = plan?.planned ?? 0;
  const booked = sessions.filter((s) => !GONE.includes(s.attendance)).length;
  const done = sessions.filter((s) => DONE.includes(s.attendance)).length;
  const live = plan
    ? ["Active", "Under Review", "Paused", "Completed"].includes(plan.state)
    : false;
  const signed = a ? Boolean(a.signedAt) : true;
  const steps = [
    {
      label: "Assessment",
      sub: a ? (a.signedAt ? `Signed ${shortDate(a.signedAt)}` : a.status) : "Before this system",
      ok: signed,
    },
    { label: "Plan", sub: plan ? plan.state : "Not started", ok: live },
    {
      label: "Booked",
      sub: planned ? `${Math.min(booked, planned)} of ${planned}` : "Not set",
      ok: planned > 0 && booked >= planned,
    },
    {
      label: "Sessions",
      sub: planned ? `${done} of ${planned} done` : done ? `${done} done` : "Not started",
      ok: planned > 0 && done >= planned,
    },
    {
      label: "Review",
      sub: a?.reviewed ? "Signed" : "Not started",
      ok: Boolean(a?.reviewed),
    },
  ];
  const current = steps.findIndex((x) => !x.ok);
  const href = a
    ? `${base}/assessments/${a.id}?tab=${tabFor[current === -1 ? 4 : current]}`
    : `${base}/plans/${plan?.id ?? ""}`;

  // The one thing waiting in this treatment, if any: a session to close off or a note to sign.
  const now = useNow() ?? 0;
  const sessionHref = (id: string) => `${base}/sessions/${id}`;
  const open = sessions.find(
    (s) =>
      Date.parse(s.start) < now &&
      !GONE.includes(s.attendance) &&
      (!DONE.includes(s.attendance) || !["Signed", "Amended"].includes(s.record)),
  );
  const next = sessions.find((s) => Date.parse(s.start) >= now && !GONE.includes(s.attendance));
  const item = open
    ? {
        tone: "watch" as const,
        text: DONE.includes(open.attendance)
          ? `Sign the note for ${shortDate(open.start)}`
          : `Close off the session on ${shortDate(open.start)}`,
        href: sessionHref(open.id),
        action: "Open session",
      }
    : next
      ? {
          tone: "neutral" as const,
          text: `Next session ${when(next.start)}`,
          href: sessionHref(next.id),
          action: "Open",
        }
      : null;

  return (
    <article className="overflow-hidden rounded-card border border-border bg-surface transition-shadow duration-150 hover:shadow-lift">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {a && <Tag tone={statusTone[a.status]}>{a.status}</Tag>}
            {plan && <Tag tone={stateTone[plan.state]}>Plan {plan.state.toLowerCase()}</Tag>}
          </div>
          <h3 className="mt-2.5 text-section font-semibold text-ink-900">
            <Link href={href} className="hover:text-accent hover:no-underline">
              {a?.support ?? plan?.support}
            </Link>
          </h3>
          <p className="mt-0.5 text-small text-ink-500">
            {[a?.clinician ?? plan?.clinician, a ? a.purpose || "Assessment" : "Treatment plan"]
              .filter(Boolean)
              .join(" · ")}{" "}
            · <span className="font-mono">{a?.ref ?? plan?.ref}</span>
          </p>
        </div>
        <ButtonLink href={href} size="sm" variant="secondary">
          Open treatment
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </ButtonLink>
      </div>

      <ol
        aria-label="Where this treatment is"
        className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border px-5 py-4 sm:grid-cols-5"
      >
        {steps.map((x, i) => (
          <li key={x.label} aria-current={i === current ? "step" : undefined}>
            <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
              <span
                className="block h-full rounded-full bg-accent-fill"
                style={{ width: x.ok ? "100%" : i === current ? "40%" : "0%" }}
              />
            </span>
            <span
              className={cn(
                "mt-2 block text-small",
                x.ok || i === current ? "font-semibold text-ink-900" : "text-ink-500",
              )}
            >
              {x.label}
            </span>
            <span className="block text-caption text-ink-500">
              {plan?.id && !rows.data && (x.label === "Booked" || x.label === "Sessions")
                ? "…"
                : x.sub}
            </span>
          </li>
        ))}
      </ol>

      {/* Space is kept for the line so cards don't jump when sessions load. */}
      <div className="flex min-h-12 items-center gap-3 border-t border-border bg-sunken px-5 py-2.5 text-small">
        {item ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 flex-none rounded-full",
                item.tone === "watch" ? "bg-watch-dot" : "bg-ink-500",
              )}
            />
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                item.tone === "watch" ? "font-semibold text-ink-900" : "text-ink-700",
              )}
            >
              {item.text}
            </span>
            <Link href={item.href} className="flex-none font-semibold text-accent">
              {item.action}
            </Link>
          </>
        ) : (
          <span className="text-ink-500">
            {current === -1
              ? "Finished and reviewed."
              : `Next step: ${steps[current]?.label.toLowerCase()}.`}
          </span>
        )}
      </div>
    </article>
  );
}

/** A visit that belongs to no treatment, listed under the treatments. */
export function OtherVisits({ children, count }: { children: ReactNode; count: number }) {
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex items-center gap-2 border-b border-border px-5 py-4">
        <FileText className="size-4 text-ink-500" aria-hidden="true" />
        <h3 className="text-section font-semibold text-ink-900">Other visits</h3>
        <span className="text-caption text-ink-500">· {count} outside a treatment</span>
      </header>
      <div className="px-5 py-3">{children}</div>
    </section>
  );
}
