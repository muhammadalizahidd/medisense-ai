"use client";

import { ChevronLeft, ChevronRight, Download, Home, Lock, Target, Video } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { AssessDto, AssessRow } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import { keyResults } from "@/lib/live/key-results";
import { planChanges } from "@/lib/live/plan-changes";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { ErrorNote, Skeleton } from "../bits";
import { Chip } from "../unified/bits";
import type { Base } from "./care-parts";
import { GoalRow, KeyResults, assessmentName, caps, shortDay } from "./therapy-bits";

export type Version = { id: string; version: number; state: string; signedAt: string | null };

/** Assessments and plans from an episode that closed before the current one began. */
export type EarlierEpisode = {
  label: string;
  /** "Mar → Jun 2025". */
  span: string;
  assessments: AssessRow[];
  versions: Version[];
};

const usePlan = (id: string | null) =>
  useResource<{ plan: PlanFullDto }>(id ? `/api/care/plans/${id}` : null, (e) => e.type === "care");
const useSessions = (id: string | null) =>
  useResource<{ sessions: PlanSessionRow[] }>(
    id ? `/api/care/plans/${id}/sessions` : null,
    (e) => e.type === "care",
  );

const liveGoals = (p: PlanFullDto) => p.goals.filter((g) => g.state !== "Revised");
const metLine = (p: PlanFullDto) => {
  const goals = liveGoals(p);
  return `${goals.filter((g) => g.state === "Achieved").length} of ${goals.length} goals met`;
};
const ENDED = ["Completed", "Discontinued", "Superseded"];
/** A replaced plan ran until its successor was signed. */
const dates = (p: PlanFullDto, replacedAt: string | null) => {
  if (!p.startDate) return "Not started";
  const end =
    p.state === "Superseded" && replacedAt ? replacedAt : p.expectedEnd || p.reviewDate || "";
  return `${shortDay(p.startDate)} → ${shortDay(end) || "open"}`;
};

const columns = "grid grid-cols-[2rem_minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-x-3";

function Head({ left, right }: { left: string; right: string }) {
  return (
    <div className={cn(columns, "border-b border-border pr-3 pb-2 pl-3")} aria-hidden="true">
      <span />
      <span className={caps}>{left}</span>
      <span className={caps}>{right}</span>
    </div>
  );
}

function Row({
  on,
  current,
  title,
  sub,
  side,
  onClick,
}: {
  on: boolean;
  current: boolean;
  title: string;
  sub: string;
  side: ReactNode;
  onClick: () => void;
}) {
  const Icon = current ? Target : Lock;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          columns,
          "w-full cursor-pointer border-l-4 py-3 pr-3 pl-2 text-left hover:bg-sunken",
          on
            ? "rounded-control border-accent-fill bg-accent-tint"
            : cn("border-transparent", current && "bg-sunken"),
        )}
      >
        <span className="flex size-8 items-center justify-center rounded-control bg-sunken text-ink-500">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-small font-bold text-ink-900">{title}</span>
          <span className="block text-caption text-ink-500">{sub}</span>
        </span>
        <span className="min-w-0 text-small text-ink-900">{side}</span>
      </button>
    </li>
  );
}

function PlanRowItem({
  v,
  current,
  on,
  replacedAt,
  onOpen,
}: {
  v: Version;
  current: boolean;
  on: boolean;
  replacedAt: string | null;
  onOpen: () => void;
}) {
  const res = usePlan(v.id);
  const p = res.data?.plan;
  const lead =
    v.state === "Superseded"
      ? replacedAt
        ? `Replaced on ${shortDay(replacedAt)}`
        : "Replaced"
      : v.state === "Completed"
        ? ""
        : v.state;
  const based = p?.sources[0] ? `based on ${p.sources[0].ref}` : "";
  const sub = current
    ? "Current plan · shown on Current"
    : [lead, based].filter(Boolean).join(" · ") || v.state;
  return (
    <Row
      on={on}
      current={current}
      onClick={onOpen}
      title={p ? `${p.ref} · v${v.version}` : `Version ${v.version}`}
      sub={sub.replace(/^./, (c) => c.toUpperCase())}
      side={
        p ? (
          <>
            <span className="block">{dates(p, replacedAt)}</span>
            <span className="block text-caption text-ink-500">{metLine(p)}</span>
          </>
        ) : res.error ? (
          "Not available"
        ) : (
          "…"
        )
      }
    />
  );
}

function ReadOnly({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-control bg-sunken px-3.5 py-2.5 text-small text-ink-700">
      <Lock className="size-4 flex-none" aria-hidden="true" />
      <span>
        <b className="text-ink-900">Read only.</b> {children}
      </span>
    </p>
  );
}

function Actions({
  children,
  at,
  count,
  onGo,
}: {
  children: ReactNode;
  at: number;
  count: number;
  onGo: (i: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <span className="ml-auto flex gap-2">
        <Button size="sm" variant="secondary" disabled={at <= 0} onClick={() => onGo(at - 1)}>
          <ChevronLeft className="size-4" aria-hidden="true" /> Prev
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={at >= count - 1}
          onClick={() => onGo(at + 1)}
        >
          Next <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </span>
    </div>
  );
}

const goalsLine = (p: PlanFullDto) => {
  const goals = liveGoals(p);
  return goals.length ? `${goals.length} · ${goals.map((g) => g.title).join(", ")}` : "None";
};
/** How often, from the booking detail or else the frequency written on the plan. */
const every = (p: PlanFullDto) => (p.ot.interval || p.frequency).toLowerCase();
const sessionsLine = (p: PlanFullDto) =>
  [p.ot.sessions, every(p)].filter(Boolean).join(" · ") || "Not set";

/** Why the next version was made: the assessment it rests on and the reason given. */
function whyOf(next: PlanFullDto) {
  const reason = next.timeline.find((t) => /^Version \d+ drafted/.test(t.action))?.reason;
  const said = reason || next.rationale.split(/(?<=\.)\s/)[0] || next.noAssessmentReason;
  const basis = next.sources[0] ? `Assessment ${next.sources[0].ref}` : "";
  return [basis, said].filter(Boolean).join(" · ") || "Not recorded";
}

function Changes({ p, next }: { p: PlanFullDto; next: PlanFullDto }) {
  const changes = planChanges(p, next);
  const changed = (kinds: string[]) => changes.some((c) => kinds.includes(c.kind));
  const cell = "border-t border-border px-2 py-2 text-left align-top";
  const rows = [
    {
      name: "Goals",
      a: goalsLine(p),
      b: goalsLine(next),
      on: changed(["added", "stopped", "reworded", "target", "date"]),
    },
    { name: "Sessions", a: sessionsLine(p), b: sessionsLine(next), on: changed(["sessions"]) },
  ];
  return (
    <div>
      <h3 className={cn(caps, "mb-1")}>What changed in the next version</h3>
      <table className="w-full table-fixed text-small">
        <thead>
          <tr>
            <th scope="col" className="w-[30%] px-2 py-1">
              <span className="sr-only">What</span>
            </th>
            <th scope="col" className={cn(caps, "px-2 py-1 text-left")}>
              This version
            </th>
            <th scope="col" className={cn(caps, "px-2 py-1 text-left")}>
              {next.ref} v{next.version}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <th scope="row" className={cn(cell, "font-normal text-ink-900")}>
                {r.name}
              </th>
              <td className={cell}>{r.a}</td>
              <td className={cn(cell, r.on && "bg-watch-bg")}>
                {r.b}
                {r.on && <span className="sr-only"> (changed)</span>}
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className={cn(cell, "border-b font-normal text-ink-900")}>
              Why
            </th>
            <td colSpan={2} className={cn(cell, "border-b")}>
              {next.view === "clinical" ? whyOf(next) : "Restricted to the treating team"}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** One plan version in the side drawer. Nothing here can change it. */
function PlanDrawer({
  chain,
  at,
  offset,
  onGo,
  onClose,
  support,
  base,
}: {
  /** Every signed version, newest first, so the one before an entry is what replaced it. */
  chain: Version[];
  /** Position among the earlier versions, which is what Prev and Next walk. */
  at: number;
  /** How many entries of the chain sit above the earlier ones (the current plan). */
  offset: number;
  onGo: (i: number) => void;
  onClose: () => void;
  support: string;
  base: Base;
}) {
  const v = chain[at + offset];
  const newer = chain[at + offset - 1] ?? null;
  const res = usePlan(v?.id ?? null);
  const after = usePlan(newer?.id ?? null);
  const rows = useSessions(v?.id ?? null);
  const p = res.data?.plan;
  const next = after.data?.plan;
  const replacedAt = p?.state === "Superseded" ? (newer?.signedAt ?? null) : null;
  // A version that has ended only counts the visits made while it was followed.
  const until =
    replacedAt ??
    (p && ENDED.includes(p.state) && p.expectedEnd ? `${p.expectedEnd}T23:59:59+10:00` : null);
  const sessions = (rows.data?.sessions ?? []).filter(
    (s) => s.attendance !== "Cancelled" && (!until || Date.parse(s.start) <= Date.parse(until)),
  );
  const attended = sessions.filter((s) =>
    ["Completed", "Partially Completed"].includes(s.attendance),
  ).length;
  const goals = p ? liveGoals(p) : [];
  const planned = p?.ot.sessions ?? sessions.length;
  const Where = p?.setting === "Telehealth" ? Video : Home;
  const dose = [p?.ot.sessions, p && every(p), p?.ot.minutes ? `${p.ot.minutes} min` : ""].filter(
    Boolean,
  );
  return (
    <Sheet
      size="drawer-wide"
      title={p ? `${p.ref} · v${p.version}` : "Treatment plan"}
      titleAside={p && <Chip>{p.state}</Chip>}
      eyebrow={<span className="text-caption text-ink-500">Treatment plan · {support}</span>}
      description={
        p
          ? [
              dates(p, replacedAt),
              p.signed ? `signed by ${p.signed.by}` : "not signed",
              p.sources[0] ? `based on ${p.sources[0].ref}` : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
      onClose={onClose}
    >
      {res.error && !p ? (
        <ErrorNote message={res.error} onRetry={res.reload} />
      ) : !p ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="flex flex-col gap-4">
          <ReadOnly>
            {p.state === "Superseded" && next
              ? `Replaced by ${next.ref} v${next.version}${next.signed ? ` on ${shortDay(next.signed.at)}` : ""}.`
              : ENDED.includes(p.state)
                ? `This plan is ${p.state.toLowerCase()}.`
                : "Changes are made from the plan itself."}
          </ReadOnly>
          {goals.length > 0 && (
            <div>
              <h3 className={cn(caps, "mb-1.5")}>{goals.length === 1 ? "Goal" : "Goals"}</h3>
              <ul className="flex flex-col gap-2">
                {goals.map((g, i) => (
                  <GoalRow
                    key={g.id}
                    g={g}
                    n={i + 1}
                    sessions={sessions}
                    planned={planned}
                    latestLabel="Final"
                    closed={ENDED.includes(p.state)}
                    figures={p.view === "clinical"}
                  />
                ))}
              </ul>
            </div>
          )}
          <div>
            <h3 className={cn(caps, "mb-1")}>Sessions &amp; interventions</h3>
            <p className="flex flex-wrap items-center gap-x-1.5 text-small text-ink-700">
              {dose.map((x, i) => (
                <span key={i}>{x} ·</span>
              ))}
              {p.setting && (
                <span className="inline-flex items-center gap-1">
                  <Where className="size-3.5" aria-hidden="true" /> {p.setting}
                </span>
              )}
              {planned > 0 && (
                <span>
                  · {attended} of {planned} attended
                </span>
              )}
            </p>
            {p.interventions.length > 0 && (
              <p className="text-small text-ink-700">
                {p.interventions.map((x) => x.name).join(" · ")}
              </p>
            )}
          </div>
          {next && <Changes p={p} next={next} />}
          <Actions at={at} count={chain.length - offset} onGo={onGo}>
            <ButtonLink
              href={`/api/care/plans/${p.id}/pdf?layout=paper`}
              size="sm"
              variant="secondary"
              target="_blank"
              rel="noopener"
            >
              <Download className="size-4" aria-hidden="true" /> Download PDF
            </ButtonLink>
            <ButtonLink href={`${base}/plans/${p.id}`} size="sm" variant="secondary">
              Open full plan
            </ButtonLink>
            {p.canShare && (
              <ButtonLink href={`${base}/plans/${p.id}?tab=sharing`} size="sm" variant="secondary">
                Patient sharing
              </ButtonLink>
            )}
          </Actions>
        </div>
      )}
    </Sheet>
  );
}

function AssessmentDrawer({
  rows,
  at,
  onGo,
  onClose,
  base,
}: {
  rows: AssessRow[];
  at: number;
  onGo: (i: number) => void;
  onClose: () => void;
  base: Base;
}) {
  const row = rows[at];
  const res = useResource<{ assessment: AssessDto }>(
    row ? `/api/care/assessments/${row.id}` : null,
    (e) => e.type === "care",
  );
  const a = res.data?.assessment;
  const f = a?.ot;
  if (!row) return null;
  return (
    <Sheet
      size="drawer-wide"
      title={row.ref}
      titleAside={<Chip>{row.signedAt ? "Signed" : row.status}</Chip>}
      eyebrow={<span className="text-caption text-ink-500">Assessment · {row.support}</span>}
      description={[
        assessmentName(row.purpose),
        row.clinician,
        row.mode,
        shortDay(row.signedAt ?? row.updatedAt, true),
      ]
        .filter(Boolean)
        .join(" · ")}
      onClose={onClose}
    >
      {res.error && !a ? (
        <p className="text-small text-ink-700">These details aren’t available to your role.</p>
      ) : !a ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="flex flex-col gap-4">
          <ReadOnly>A signed assessment changes only by amendment.</ReadOnly>
          {a.view !== "clinical" ? (
            <p className="text-small text-ink-700">
              Clinical details are restricted to the treating team.
            </p>
          ) : (
            <>
              <KeyResults rows={keyResults(a)} />
              {f?.interpretation && (
                <div>
                  <h3 className={cn(caps, "mb-1")}>Clinical interpretation</h3>
                  <p className="text-small text-ink-900">{f.interpretation}</p>
                </div>
              )}
              {f && f.recommendations.length > 0 && (
                <div>
                  <h3 className={cn(caps, "mb-1")}>Recommendations</h3>
                  <p className="text-small text-ink-900">{f.recommendations.join(" · ")}</p>
                </div>
              )}
            </>
          )}
          <Actions at={at} count={rows.length} onGo={onGo}>
            {a.view === "clinical" && (
              <ButtonLink
                href={`/api/care/assessments/${row.id}/pdf`}
                size="sm"
                variant="secondary"
                target="_blank"
                rel="noopener"
              >
                <Download className="size-4" aria-hidden="true" /> Download PDF
              </ButtonLink>
            )}
            <ButtonLink
              href={`${base}/assessments/${row.id}?tab=report`}
              size="sm"
              variant="secondary"
            >
              Open full report
            </ButtonLink>
          </Actions>
        </div>
      )}
    </Sheet>
  );
}

/** Every earlier assessment and plan version for one service, opened read only. */
export function TherapyHistory({
  currentAssessment,
  previousAssessments,
  currentPlan,
  previousPlans,
  earlier,
  support,
  base,
  onShowCurrent,
}: {
  currentAssessment: AssessRow | null;
  /** Signed, newest first, without the current one. */
  previousAssessments: AssessRow[];
  currentPlan: Version | null;
  /** Signed versions, newest first, without the current one. */
  previousPlans: Version[];
  earlier: EarlierEpisode[];
  support: string;
  base: Base;
  onShowCurrent: () => void;
}) {
  const [kind, setKind] = useState<"assessments" | "plans">(
    previousPlans.length || !previousAssessments.length ? "plans" : "assessments",
  );
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  const extra = earlier.filter((x) => shown.includes(x.label));
  const assessments = [...previousAssessments, ...extra.flatMap((x) => x.assessments)];
  const plans = [...previousPlans, ...extra.flatMap((x) => x.versions)];
  const chain = currentPlan ? [currentPlan, ...plans] : plans;
  const offset = currentPlan ? 1 : 0;
  const empty =
    kind === "plans" ? !currentPlan && !plans.length : !currentAssessment && !assessments.length;
  const assessmentRow = (a: AssessRow, i: number | null) => (
    <Row
      key={a.id}
      on={i !== null && open === i}
      current={i === null}
      onClick={i === null ? onShowCurrent : () => setOpen(i)}
      title={`${assessmentName(a.purpose)} · ${a.ref}`}
      sub={i === null ? "Current assessment · shown on Current" : a.clinician}
      side={
        <>
          <span className="block">{shortDay(a.signedAt ?? a.updatedAt, true)}</span>
          <span className="block text-caption text-ink-500">
            {a.signedAt ? "Signed" : a.status}
          </span>
        </>
      }
    />
  );
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="History"
          options={[
            { id: "assessments", label: `Assessments ${previousAssessments.length}` },
            { id: "plans", label: `Treatment plans ${previousPlans.length}` },
          ]}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setOpen(null);
          }}
        />
        <p className="text-caption text-ink-500">{support} · previous versions open read only</p>
      </div>
      {empty ? (
        <p className="text-small text-ink-500">
          {kind === "plans" ? "No treatment plan yet." : "No assessment yet."}
        </p>
      ) : (
        <>
          {kind === "plans" ? (
            <Head left="Plan" right="Dates · goals" />
          ) : (
            <Head left="Assessment" right="Date · status" />
          )}
          <ul className="flex flex-col divide-y divide-border">
            {kind === "assessments" ? (
              <>
                {currentAssessment && assessmentRow(currentAssessment, null)}
                {assessments.map((a, i) => assessmentRow(a, i))}
              </>
            ) : (
              <>
                {currentPlan && (
                  <PlanRowItem
                    key={currentPlan.id}
                    v={currentPlan}
                    current
                    on={false}
                    replacedAt={null}
                    onOpen={onShowCurrent}
                  />
                )}
                {plans.map((v, i) => (
                  <PlanRowItem
                    key={v.id}
                    v={v}
                    current={false}
                    on={open === i}
                    replacedAt={chain[i + offset - 1]?.signedAt ?? null}
                    onOpen={() => setOpen(i)}
                  />
                ))}
              </>
            )}
          </ul>
        </>
      )}
      {earlier
        .filter((x) => !shown.includes(x.label))
        .map((x) => {
          const n = kind === "plans" ? x.versions.length : x.assessments.length;
          const word = kind === "plans" ? "plan" : "assessment";
          return n ? (
            <p key={x.label} className="mt-2 border-t border-border pt-3 text-caption text-ink-500">
              {x.label}: {n} {word}
              {n === 1 ? "" : "s"} ·{" "}
              <button
                type="button"
                className="cursor-pointer font-bold text-accent hover:underline"
                onClick={() => setShown([...shown, x.label])}
              >
                show
              </button>
            </p>
          ) : null;
        })}
      {open !== null && kind === "plans" && plans[open] && (
        <PlanDrawer
          chain={chain}
          at={open}
          offset={offset}
          onGo={setOpen}
          onClose={() => setOpen(null)}
          support={support}
          base={base}
        />
      )}
      {open !== null && kind === "assessments" && assessments[open] && (
        <AssessmentDrawer
          rows={assessments}
          at={open}
          onGo={setOpen}
          onClose={() => setOpen(null)}
          base={base}
        />
      )}
    </section>
  );
}
