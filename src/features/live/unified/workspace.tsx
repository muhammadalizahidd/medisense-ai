"use client";

import { ArrowLeft, ArrowRight, CloudOff, FileText, Lock, ShieldAlert } from "lucide-react";
import { useCallback, useMemo } from "react";
import { RuleMark } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { TabPanel, Tabs, useTab, type TabDef } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { statusTone, type AssessDto } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import {
  activeSections,
  escalations,
  reportBlockers,
  reportOptional,
  sectionName,
  sectionProgress,
  type OtFlow,
} from "@/lib/live/ot-flow";
import { stateTone, type PlanFullDto, type PlanSessionRow } from "@/lib/live/tplan";
import { cn } from "@/lib/cn";
import { LiveBadge } from "../bits";
import { dayOnly, ops, when } from "../ops-bits";
import { AssessTab, ClinicalNotesTab, ScenarioTab } from "./assess-tabs";
import { CheckList } from "./bits";
import { UnifiedProvider, useFlowState, type TabId } from "./context";
import { applyPlanAction } from "./plan-optimistic";
import { useOutboxFailures, useQueued } from "./use-queued";
import { send } from "@/lib/live/outbox";
import { PlanTab, schedule } from "./plan-tab";
import { ProgressTab } from "./progress-tab";
import { FindingsTab, RemarksTab, ReportTab } from "./report-tabs";
import { SessionsTab } from "./sessions-tab";

const tabDefs: readonly TabDef<TabId>[] = [
  { id: "scenario", label: "Scenario" },
  { id: "assess", label: "Assess" },
  { id: "notes", label: "Clinical notes" },
  { id: "findings", label: "Findings" },
  { id: "report", label: "Report" },
  { id: "plan", label: "Treatment plan" },
  { id: "sessions", label: "Sessions" },
  { id: "progress", label: "Progress" },
  { id: "remarks", label: "Remarks" },
];

/** "Occupational Therapy" reads as "Occupational therapy" after a name. */
const sentence = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();

/**
 * The unified OT workspace (docs/unified-ot-assessment-plan.md): assessment, report, treatment
 * plan, recorded sessions and progress in one window, with the patient over the top. AI never
 * writes anything here; rules suggest and are labelled; the therapist decides and signs.
 */
/** Assessment actions that are plain edits, so they can be kept on the device while offline. */
const offlineActs = new Set([
  "ot-comment",
  "ot-observation-remove",
  "ot-report-extra",
  "ot-report-section",
  "ot-review",
  "observe",
  "score",
]);

/** Plan actions that are plain edits, so they can be kept on the device while offline. */
const offlineEdits = new Set([
  "header",
  "ot-plan",
  "goal",
  "goal-gas",
  "goal-remove",
  "goal-state",
  "intervention",
  "intervention-remove",
  "barrier",
  "measure",
]);

export function UnifiedWorkspace({
  a,
  url,
  reload,
  base,
}: {
  a: AssessDto;
  url: string;
  reload: () => void;
  base: string;
}) {
  const { f, patch, answer, flush, offline, unsaved } = useFlowState(a, url);
  const planUrl = a.planId ? `/api/care/plans/${a.planId}` : null;
  const planRes = useResource<{ plan: PlanFullDto }>(planUrl, (e) => e.type === "care");
  const sessRes = useResource<{ sessions: PlanSessionRow[] }>(
    a.planId ? `${planUrl}/sessions` : null,
    (e) => e.type === "care",
  );
  const serverPlan = planRes.data?.plan ?? null;
  // Plan edits show at once and are sent in order; offline they wait on this device and go
  // when the connection is back (src/lib/live/outbox.ts).
  const { reload: reloadPlanOnly } = planRes;
  const queued = useQueued(planUrl, serverPlan, applyPlanAction, reloadPlanOnly);
  const plan = queued.view;
  const box = useOutboxFailures();
  const sessions = useMemo(() => sessRes.data?.sessions ?? [], [sessRes.data]);
  const [tab, setTab] = useTab(tabDefs);
  const locked = Boolean(a.signed) || !a.canEdit;
  const { reload: reloadPlanRes } = planRes;
  const { reload: reloadSessions } = sessRes;
  const reloadPlan = useCallback(() => {
    reloadPlanRes();
    reloadSessions();
  }, [reloadPlanRes, reloadSessions]);

  const go = useCallback(
    (t: TabId, anchor?: string) => {
      setTab(t);
      if (anchor)
        requestAnimationFrame(() =>
          document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
      else window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setTab],
  );

  const act = useCallback(
    async (body: unknown, ok?: string) => {
      const type = body && typeof body === "object" && "type" in body ? String(body.type) : "";
      // Comments, observations, scores and report wording are kept on the device while offline;
      // signing, submitting and reopening need the server's checks and stay online-only.
      if (offlineActs.has(type)) {
        try {
          const r = await send(url, body, { label: "Assessment change" });
          if (r.queued)
            toast("Kept on this device", {
              tone: "info",
              detail: "It will save when you're back online.",
            });
          else {
            if (ok !== "") toast(ok ?? "Saved", { tone: "success" });
            reload();
            reloadPlan();
          }
          return true;
        } catch (e) {
          toast("Couldn't do that", { tone: "error", detail: e instanceof Error ? e.message : "" });
          return false;
        }
      }
      // Actions read the saved answers, so waiting taps go first; offline, nothing is sent.
      try {
        await flush();
      } catch (e) {
        toast("Not sent yet", { tone: "error", detail: e instanceof Error ? e.message : "" });
        return false;
      }
      const res = await ops(url, body, ok ?? "Saved");
      reload();
      reloadPlan();
      return Boolean(res);
    },
    [flush, url, reload, reloadPlan],
  );
  const { run: runPlan } = queued;
  const planAct = useCallback(
    async (body: unknown, ok?: string): Promise<Record<string, unknown> | null> => {
      if (!planUrl) return null;
      const type = body && typeof body === "object" && "type" in body ? String(body.type) : "";
      // Edits can wait for the connection. Signing, booking and review steps need the server's
      // checks there and then, so they go now or not at all.
      if (offlineEdits.has(type)) {
        const r = await runPlan(body, {
          label: "Plan change",
          ok: !ok || ok === "Saved" ? undefined : ok,
        });
        reloadSessions();
        return r;
      }
      const res = await ops(planUrl, body, !ok || ok === "Saved" ? "" : ok);
      reloadPlan();
      if (type === "sign") reload();
      return res ?? null;
    },
    [planUrl, runPlan, reloadPlan, reloadSessions, reload],
  );

  // Answers, plan edits and session changes all wait the same way while offline.
  const waitingCount = (offline ? unsaved : 0) + (box.offline ? box.entries.length : 0);
  const blockers = reportBlockers(f);
  const done = sessions.filter((s) => ["Completed", "Partially Completed"].includes(s.attendance));
  const tabs = tabDefs.map((t) => ({
    ...t,
    count:
      t.id === "report" && !a.signed
        ? blockers.length || undefined
        : t.id === "sessions"
          ? sessions.length || undefined
          : t.id === "findings"
            ? a.observations.filter((o) => o.accepted).length || undefined
            : undefined,
    alert: t.id === "report",
  }));

  const value = {
    a,
    f,
    locked,
    patch,
    answer,
    flush,
    act,
    planAct,
    plan,
    planLoading: planRes.loading,
    sessions,
    reloadPlan,
    reload,
    go,
  };

  return (
    <UnifiedProvider value={value}>
      <AssessHeader a={a} f={f} plan={plan} done={done.length} base={base} />
      {/* Space is kept for the note, so it never pushes the page about. */}
      <p role="status" className="flex min-h-6 items-center gap-1.5 pt-2 text-caption text-ink-500">
        {waitingCount > 0 && (
          <>
            <CloudOff className="size-3.5" aria-hidden="true" />
            Offline · {waitingCount} change{waitingCount === 1 ? "" : "s"} kept on this device,
            saved when you&apos;re back online.
          </>
        )}
      </p>
      <div className="mt-2">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Assessment and treatment" />
      </div>
      <div className="mt-5 grid gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          {tabDefs.map((t) => (
            <TabPanel key={t.id} id={t.id} value={tab}>
              {t.id === "scenario" && <ScenarioTab />}
              {t.id === "assess" && <AssessTab />}
              {t.id === "notes" && <ClinicalNotesTab />}
              {t.id === "findings" && <FindingsTab />}
              {t.id === "report" && <ReportTab />}
              {t.id === "plan" && <PlanTab />}
              {t.id === "sessions" && <SessionsTab />}
              {t.id === "progress" && <ProgressTab />}
              {t.id === "remarks" && <RemarksTab />}
              <StepNav at={t.id} go={go} needs={a.signed ? [] : blockers} />
            </TabPanel>
          ))}
        </div>
        <aside className="flex flex-col gap-4 xl:sticky xl:top-36 xl:col-span-4 xl:self-start">
          <Rail a={a} f={f} plan={plan} done={done.length} sessions={sessions.length} go={go} />
        </aside>
      </div>
    </UnifiedProvider>
  );
}

/**
 * Back and Next under every tab, so the assessment runs as numbered steps. Next is never blocked:
 * almost everything is optional, and the few things signing needs are named here instead.
 */
function StepNav({
  at,
  go,
  needs,
}: {
  at: TabId;
  go: (t: TabId, anchor?: string) => void;
  needs: { label: string; tab: string }[];
}) {
  const i = tabDefs.findIndex((t) => t.id === at);
  const prev = tabDefs[i - 1];
  const next = tabDefs[i + 1];
  const here = needs.filter((n) => n.tab === at).map((n) => n.label);
  return (
    <nav
      aria-label="Steps"
      className="mt-4 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3"
    >
      {prev ? (
        <Button variant="ghost" size="sm" onClick={() => go(prev.id)}>
          <ArrowLeft className="size-3.5" aria-hidden="true" /> {prev.label}
        </Button>
      ) : (
        <span />
      )}
      <p className="min-w-0 flex-1 text-caption text-ink-500">
        Step {i + 1} of {tabDefs.length}
        {here.length
          ? ` · needed to sign: ${here.join(", ").toLowerCase()}`
          : " · everything here is optional"}
      </p>
      {next && (
        <Button variant="primary" size="sm" onClick={() => go(next.id)}>
          Next: {next.label} <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      )}
    </nav>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** One labelled cell of the patient grid: small caps label, the value, a quiet line under it. */
function Cell({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="p-4">
      <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">{label}</p>
      <p className="mt-1 text-body font-semibold text-ink-900">{value}</p>
      {sub && <p className="text-small text-ink-500">{sub}</p>}
    </div>
  );
}

/**
 * The page head: what this is and where it stands, the journey as five bars, and the patient in
 * a bordered grid. It only shows what is already on the record; nothing here is filled in.
 */
function AssessHeader({
  a,
  f,
  plan,
  done,
  base,
}: {
  a: AssessDto;
  f: OtFlow;
  plan: PlanFullDto | null;
  done: number;
  base: string;
}) {
  const p = a.profile;
  const flags = escalations(f);
  const planned = plan?.ot.sessions ?? 0;
  const live = plan
    ? ["Active", "Under Review", "Paused", "Completed"].includes(plan.state)
    : false;
  const steps = [
    {
      label: "Assessment",
      sub: a.signed ? `Signed ${dayOnly(a.signed.at)}` : a.status,
      ok: Boolean(a.signed),
    },
    { label: "Plan", sub: plan ? plan.state : "Not started", ok: live },
    {
      label: "Booked",
      sub: planned ? `${plan?.booked ?? 0} of ${planned}` : "Not set",
      ok: planned > 0 && (plan?.booked ?? 0) >= planned,
    },
    {
      label: "Sessions",
      sub: planned ? `${done} of ${planned} done` : "Not started",
      ok: planned > 0 && done >= planned,
    },
    {
      label: "Review",
      sub: f.review.signed ? f.review.outcome || "Signed" : "Not started",
      ok: f.review.signed,
    },
  ];
  const current = steps.findIndex((x) => !x.ok);
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <ButtonLink size="sm" variant="ghost" href={base} className="mb-2 -ml-3">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Assessments
          </ButtonLink>
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={statusTone[a.status]}>{a.status}</Tag>
            {plan && <Tag tone={stateTone[plan.state]}>Plan {plan.state.toLowerCase()}</Tag>}
            <Tag tone={f.consentAssess ? "healthy" : "watch"}>
              Consent {f.consentAssess ? "given" : "not recorded"}
            </Tag>
            {flags.length > 0 && <Tag tone="over">Escalation flag</Tag>}
          </div>
          <h1 className="mt-3 text-h2 font-bold text-ink-900">
            {a.participant} · {sentence(a.discipline)}
          </h1>
          <p className="mt-1 text-body text-ink-500">
            {[
              a.clinician,
              a.purpose,
              f.visitType || a.mode,
              a.nextVisit ? `next visit ${when(a.nextVisit)}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            · <span className="font-mono">{a.ref}</span>
          </p>
        </div>
        <LiveBadge />
      </div>

      <ol
        aria-label="Progress"
        className="grid gap-4 border-y border-border px-6 py-5 sm:grid-cols-5"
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
            <span className="block text-caption text-ink-500">{x.sub}</span>
          </li>
        ))}
      </ol>

      <div className="p-6">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 flex-none items-center justify-center rounded-full bg-ink-900 text-small font-semibold text-surface"
          >
            {initials(a.participant)}
          </span>
          <div className="min-w-0">
            <p className="text-section font-semibold text-ink-900">{a.participant}</p>
            <p className="font-mono text-caption text-ink-500">{a.participantId}</p>
          </div>
          {p.precautions && (
            <span className="ml-auto inline-flex items-start gap-1.5 rounded-tag border border-over bg-over-bg px-2 py-1 text-caption text-ink-900">
              <ShieldAlert className="mt-0.5 size-3.5 flex-none text-over" aria-hidden="true" />
              <span>
                <strong className="font-semibold">Precaution</strong> {p.precautions}
              </span>
            </span>
          )}
        </div>
        <div className="mt-4 grid divide-border overflow-hidden rounded-card border border-border md:grid-cols-3 md:divide-x">
          <Cell
            label="Patient"
            value={p.age !== null ? `${p.age} years` : "Age not recorded"}
            sub={[p.dateOfBirth ? `born ${dayOnly(p.dateOfBirth)}` : "", p.suburb]
              .filter(Boolean)
              .join(" · ")}
          />
          <Cell
            label="Therapist"
            value={a.clinician}
            sub={`${a.purpose} · ${f.visitType || a.mode}`}
          />
          <Cell label="Reason for referral" value={p.reason || "Not recorded"} />
        </div>
      </div>
    </section>
  );
}

function Rail({
  a,
  f,
  plan,
  done,
  sessions,
  go,
}: {
  a: AssessDto;
  f: OtFlow;
  plan: PlanFullDto | null;
  done: number;
  sessions: number;
  go: (t: TabId, anchor?: string) => void;
}) {
  const blockers = reportBlockers(f);
  const optional = reportOptional(f, a.observations.filter((o) => o.accepted).length);
  const nav = (t: string, x: string) => go(t as TabId, x || undefined);
  const card = "rounded-card border border-border bg-surface p-4";
  return (
    <>
      <section className={card}>
        <p className="mb-2 text-section font-semibold text-ink-900">Next step</p>
        {!a.signed ? (
          blockers.length ? (
            <>
              <p className="mb-2 text-small text-ink-900">Before you can sign the report:</p>
              <CheckList items={blockers} onGo={nav} />
            </>
          ) : (
            <p className="text-small text-ink-900">
              Ready to sign.{" "}
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent hover:underline"
                onClick={() => go("report", "rp-sign")}
              >
                Go to the report
              </button>
            </p>
          )
        ) : !plan ? (
          <p className="text-small text-ink-900">
            Report signed.{" "}
            {f.nextStep &&
              !["Start treatment plan", "Follow-up"].includes(f.nextStep) &&
              `Next step: ${f.nextStep}. `}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("plan")}
            >
              Start the treatment plan
            </button>
          </p>
        ) : ["Draft", "Pending Review", "Ready for Approval", "Not Started"].includes(
            plan.state,
          ) ? (
          <p className="text-small text-ink-900">
            Agree the goals and sessions with the patient, then sign the plan.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("plan", "pl-sign")}
            >
              Go to the plan
            </button>
          </p>
        ) : plan.booked < (plan.ot.sessions ?? 0) ? (
          <p className="text-small text-ink-900">
            Book the sessions: {plan.booked} of {plan.ot.sessions} booked.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("plan", "pl-book")}
            >
              Book
            </button>
          </p>
        ) : f.review.signed ? (
          <p className="text-small text-ink-900">Review signed: {f.review.outcome}.</p>
        ) : (
          <p className="text-small text-ink-900">
            {done} of {sessions} sessions done. Rate goals in each session, then{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("progress", "pr-review")}
            >
              review progress
            </button>
            .
          </p>
        )}
      </section>

      {!a.signed && (
        <section className={card}>
          <p className="mb-2 flex items-center gap-2 text-section font-semibold text-ink-900">
            Progress <RuleMark />
          </p>
          <ul className="flex flex-col gap-2">
            {activeSections(f).map((id) => {
              const p = sectionProgress(id, f);
              const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go("assess", `sec-${id}`)}
                    className="w-full cursor-pointer text-left"
                  >
                    <span className="flex justify-between text-small text-ink-900">
                      {sectionName(id)}
                      <span className="text-ink-500 tabular-nums">
                        {p.done}/{p.total}
                      </span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-sunken">
                      <span className="block h-full bg-accent-fill" style={{ width: `${pct}%` }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {optional.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-caption font-semibold text-ink-700">
                Optional, not done yet ({optional.length})
              </summary>
              <div className="mt-1.5">
                <CheckList muted items={optional} onGo={nav} />
              </div>
            </details>
          )}
        </section>
      )}

      {plan && (
        <section className={card}>
          <p className="mb-2 text-section font-semibold text-ink-900">Treatment plan</p>
          <p className="flex flex-wrap items-center gap-2 text-small text-ink-900">
            <span className="font-mono">{plan.ref}</span>
            <Tag tone={stateTone[plan.state]}>{plan.state}</Tag>
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-small">
            <div>
              <dt className="text-caption text-ink-500">Sessions</dt>
              <dd className="text-ink-900 tabular-nums">
                {done} done · {plan.booked} booked · {plan.ot.sessions ?? "–"} planned
              </dd>
            </div>
            <div>
              <dt className="text-caption text-ink-500">Review</dt>
              <dd className="text-ink-900">
                {plan.reviewDate
                  ? dayOnly(`${plan.reviewDate}T00:00:00+10:00`)
                  : schedule(plan).review
                    ? dayOnly(`${schedule(plan).review}T00:00:00+10:00`)
                    : "–"}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <section className={cn(card, "flex flex-wrap gap-2")}>
        <ButtonLink
          size="sm"
          variant="primary"
          href={`/api/care/assessments/${a.id}/pdf`}
          target="_blank"
          rel="noopener"
        >
          <FileText className="size-3.5" aria-hidden="true" /> Report PDF
        </ButtonLink>
        {plan && (
          <ButtonLink
            size="sm"
            variant="secondary"
            href={`/api/care/plans/${plan.id}/pdf?layout=paper`}
            target="_blank"
            rel="noopener"
          >
            <FileText className="size-3.5" aria-hidden="true" /> Plan PDF
          </ButtonLink>
        )}
        {a.signed && (
          <p className="flex w-full items-center gap-1.5 text-caption text-ink-500">
            <Lock className="size-3.5" aria-hidden="true" /> Report signed {when(a.signed.at)} by{" "}
            {a.signed.by}
          </p>
        )}
      </section>
    </>
  );
}
