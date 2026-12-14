"use client";

import { ArrowLeft, CloudOff } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { TabPanel, Tabs, useTab, type TabDef } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { entryOf } from "@/lib/live/review-measure";
import type { AssessDto } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import type { OtFlow } from "@/lib/live/ot-flow";
import { send } from "@/lib/live/outbox";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { ops } from "../ops-bits";
import { AssessHeader } from "./assess-header";
import { AssessStep } from "./assess-step";
import { EarlierNotes, ScenarioTab } from "./assess-tabs";
import { UnifiedProvider, useFlowState, type ReviewEdit, type TabId } from "./context";
import { firstSpot, spotFor, type Spot } from "./flat-questions";
import { mainTab, places, stepTab, type MainTab, type StepId } from "./places";
import { applyPlanAction } from "./plan-optimistic";
import { PlanTab } from "./plan-tab";
import { ProgressTab } from "./progress-tab";
import { Rail } from "./rail";
import { FindingsTab, RemarksTab, ReportTab } from "./report-tabs";
import { SessionsTab } from "./sessions-list";
import { StepCards, StepFooter } from "./steps";
import { useOutboxFailures, useQueued } from "./use-queued";

/** Every address (?tab=…) the workspace opens; places.ts says which tab and step each one is. */
const addresses: readonly TabDef<TabId>[] = (Object.keys(places) as TabId[]).map((id) => ({
  id,
  label: id,
}));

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

function applyReview(r: OtFlow["review"], x: ReviewEdit): OtFlow["review"] {
  const { rescore, goal, ...rest } = x;
  if (goal) {
    const { goalId, ...change } = goal;
    return { ...r, goals: { ...r.goals, [goalId]: { ...entryOf(r, goalId), ...change } } };
  }
  if (!rescore) return { ...r, ...rest };
  const { goalId, p, s } = rescore;
  const mine = { ...r.rescore[goalId] };
  if (p === null) delete mine.p;
  else if (p !== undefined) mine.p = p;
  if (s === null) delete mine.s;
  else if (s !== undefined) mine.s = s;
  return { ...r, ...rest, rescore: { ...r.rescore, [goalId]: mine } };
}

/**
 * One treatment in one window (docs/assessment-four-tabs-plan.md): the assessment in four steps,
 * then the plan, its sessions and the review, with the patient over the top. Rules suggest and are
 * labelled; the therapist decides and signs.
 */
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
  const { f, patch, answer, item, flush, offline, unsaved } = useFlowState(a, url);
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
  const [tab, setTab] = useTab(addresses);
  const { main, step = null } = places[tab];
  // Coming back to Assessment returns to the step that was open.
  const [lastStep, setLastStep] = useState<StepId | null>(null);
  // Worked out once, not on every answer, so the open question never changes by itself.
  const [spot, setSpot] = useState<Spot>(() => firstSpot(f));
  const [planReport, setPlanReport] = useState(false);
  const [reviewReport, setReviewReport] = useState(false);
  const [reviewEdits, setReviewEdits] = useState<ReviewEdit[]>([]);
  const locked = Boolean(a.signed) || !a.canEdit;
  const { reload: reloadPlanRes } = planRes;
  const { reload: reloadSessions } = sessRes;
  const reloadPlan = useCallback(() => {
    reloadPlanRes();
    reloadSessions();
  }, [reloadPlanRes, reloadSessions]);

  const go = (wanted: TabId, at?: string) => {
    const found = at ? spotFor(at, f) : null;
    // Observed activities and scores moved into Assess; older links still name their old tab.
    const t = found ? stepTab.assess : wanted;
    const { step: opened, anchor: home } = places[t];
    const anchor = at ?? home;
    if (found) setSpot(found);
    else if (opened === "assess" && step !== "assess") setSpot(firstSpot(f));
    setTab(t);
    if (opened) setLastStep(opened);
    if (anchor)
      requestAnimationFrame(() =>
        document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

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
  const done = sessions.filter((s) => ["Completed", "Partially Completed"].includes(s.attendance));
  const tabs: TabDef<MainTab>[] = [
    { id: "assessment", label: "Assessment" },
    { id: "plan", label: "Plan & goals" },
    { id: "sessions", label: "Sessions", count: sessions.length || undefined },
    { id: "review", label: "Review & reports" },
  ];
  const openMain = (next: MainTab) => {
    if (next !== "assessment") return go(mainTab[next]);
    const back = step ?? lastStep ?? (a.signed ? "sign" : f.scenarios.length ? "assess" : "areas");
    go(stepTab[back]);
  };

  // Review changes show at once; one the server refuses is taken back.
  const review = reviewEdits.reduce(applyReview, f.review);
  const editReview = (change: ReviewEdit) => {
    setReviewEdits((x) => [...x, change]);
    void act({ type: "ot-review", ...change }, "").then((ok) => {
      if (!ok) setReviewEdits((x) => x.filter((y) => y !== change));
    });
  };

  const value = {
    a,
    f,
    locked,
    patch,
    answer,
    item,
    flush,
    act,
    planAct,
    plan,
    planLoading: planRes.loading,
    sessions,
    reloadPlan,
    reload,
    go,
    spot,
    setSpot,
    planReport,
    setPlanReport,
    review,
    editReview,
    reviewReport,
    setReviewReport,
    sessionBase: base.startsWith("/care") ? "/care/sessions" : "/therapist/sessions",
  };

  return (
    <UnifiedProvider value={value}>
      {/* The header runs edge to edge under the top bar, so it cancels the page's own padding. */}
      <div data-face="work" className="-mx-4 -mt-4 md:-mx-6 md:-mt-5 xl:-mx-10">
        <AssessHeader a={a} f={{ ...f, review }} plan={plan} done={done.length} base={base} />
        <Tabs
          attached
          tabs={tabs}
          value={main}
          onChange={openMain}
          label="Assessment and treatment"
          className="mb-0"
        />
        <div className="px-4 md:px-6 xl:px-10">
          {/* Space is kept for the note, so it never pushes the page about. */}
          <p
            role="status"
            className="flex min-h-5 items-center gap-1.5 py-px text-caption text-ink-500"
          >
            {waitingCount > 0 && (
              <>
                <CloudOff className="size-3.5" aria-hidden="true" />
                Offline · {waitingCount} change{waitingCount === 1 ? "" : "s"} kept on this device,
                saved when you&apos;re back online.
              </>
            )}
          </p>
          <TabPanel id={main} value={main}>
            <div className="flex flex-col gap-4">
              {step && <StepCards step={step} />}
              <div
                className={cn(
                  "grid gap-3.5",
                  // The review's side column lists each report with its status.
                  main === "review"
                    ? "xl:grid-cols-[minmax(0,1fr)_20rem]"
                    : "xl:grid-cols-[minmax(0,1fr)_18rem]",
                )}
              >
                <div className="flex min-w-0 flex-col gap-4">
                  {step === "areas" && <ScenarioTab />}
                  {step === "assess" && <AssessStep />}
                  {step === "interpret" && (
                    <>
                      <FindingsTab />
                      <EarlierNotes />
                    </>
                  )}
                  {step === "sign" && (
                    <>
                      <ReportTab />
                      <RemarksTab />
                    </>
                  )}
                  {main === "plan" && <PlanTab />}
                  {main === "sessions" && <SessionsTab />}
                  {main === "review" && <ProgressTab />}
                  {step && <StepFooter step={step} />}
                  {(main === "plan" || main === "review") && (
                    <div>
                      <Button
                        variant="soft"
                        onClick={() => openMain(main === "plan" ? "assessment" : "sessions")}
                      >
                        <ArrowLeft className="size-4" aria-hidden="true" />{" "}
                        {main === "plan" ? "Assessment" : "Sessions"}
                      </Button>
                    </div>
                  )}
                </div>
                <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-32 xl:self-start">
                  <Rail main={main} step={step} />
                </aside>
              </div>
            </div>
          </TabPanel>
        </div>
      </div>
    </UnifiedProvider>
  );
}
