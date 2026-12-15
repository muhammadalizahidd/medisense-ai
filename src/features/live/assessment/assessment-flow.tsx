"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { useResource } from "@/lib/live/client";
import { statusTone, type AssessDto } from "@/lib/live/assess";
import { cn } from "@/lib/cn";
import { PatientStrip } from "../profile/patient-strip";
import {
  Approval,
  guideTodo,
  HistoryTab,
  Overview,
  Report,
  Visits,
  type Post,
} from "../assess-workspace";
import { AssessStep, sectionsOf } from "./assess-step";
import { FindingsStep, type Jump } from "./findings-step";
import { WhatNext } from "./what-next";
import { RecordingBar, RecordingPanel } from "./recording-bar";
import { useAssessmentRecorder } from "./use-assessment-recorder";
import { CheckInStep, checkInIssues } from "./check-in-step";
import { ErrorNote, LiveBadge, Skeleton } from "../bits";
import { UnifiedWorkspace } from "../unified/workspace";
import { ops, when } from "../ops-bits";

const steps = [
  { id: "checkin", title: "Check-in and consent", short: "Check-in" },
  { id: "assess", title: "Assess", short: "Assess" },
  { id: "findings", title: "Findings and recommendations", short: "Findings" },
  { id: "sign", title: "Notes, report and sign", short: "Sign" },
] as const;

/** What each of the four steps still needs, in plain words; empty means the step is done. */
function stepTodo(a: AssessDto): string[][] {
  const [, findings, report, sign] = guideTodo(a);
  return [checkInIssues(a), findings ?? [], a.blockers, [...(report ?? []), ...(sign ?? [])]];
}

/**
 * Blocks "Next" while a required answer is missing and brings the missing list into view, the same
 * behaviour the add-patient form has. Returns true when the step may be left.
 */
const missingId = "assessment-missing";

function useStepGuard() {
  const [tried, setTried] = useState<number | null>(null);
  const check = useCallback((step: number, missing: string[]) => {
    if (!missing.length) return true;
    setTried(step);
    requestAnimationFrame(() => {
      const el = document.getElementById(missingId);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    });
    return false;
  }, []);
  return { tried, check, clear: () => setTried(null) };
}

/**
 * One assessment from check-in to signature, in four steps. The patient strip and the stepper stay
 * put; each step shows the pieces that used to be separate tabs.
 */
export function AssessmentFlow({
  id,
  base,
}: {
  id: string;
  base: "/therapist/assessments" | "/care/assessments";
}) {
  const url = `/api/care/assessments/${id}`;
  const { data, error, loading, reload } = useResource<{ assessment: AssessDto }>(
    url,
    (e) => e.type === "care",
  );
  const [step, setStepState] = useState(0);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const guard = useStepGuard();
  const rec = useAssessmentRecorder({
    id,
    recording: data?.assessment.recording ?? null,
    onChange: reload,
  });
  const asked = useRef(false);

  const setStep = useCallback((next: number) => {
    setStepState(next);
    const u = new URL(window.location.href);
    u.searchParams.set("step", String(next + 1));
    window.history.replaceState(window.history.state, "", u);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Open the step named in the address, or the first one that still needs something.
  useEffect(() => {
    if (!data || asked.current) return;
    asked.current = true;
    const wanted = Number(new URLSearchParams(window.location.search).get("step"));
    const open = stepTodo(data.assessment).findIndex((t) => t.length > 0);
    const firstOpen = sectionsOf(data.assessment).find(
      (d) => d.state !== "Complete" && d.state !== "Unable to assess",
    );
    setOpenSection(firstOpen?.key ?? null);
    setStepState(wanted >= 1 && wanted <= steps.length ? wanted - 1 : open === -1 ? 3 : open);
  }, [data]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-[720px]" />;
  const a = data.assessment;
  // The OT home template runs as one workspace from check-in to progress review.
  if (a.ot && a.view === "clinical")
    return <UnifiedWorkspace a={a} url={url} reload={reload} base={base} />;
  const post: Post = async (body, ok, detail) => {
    const res = await ops(url, body, ok, detail);
    if (res) {
      reload();
      setSaved(new Date().toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }));
    }
    return Boolean(res);
  };
  const statusOnly = a.view === "status";
  const todo = stepTodo(a);
  const left = todo[step] ?? [];
  const last = step === steps.length - 1;
  const jump = (to: Jump) => {
    if (to.section) setOpenSection(to.section);
    setStep(to.step);
    if (to.focus)
      setTimeout(() => {
        const el = document.getElementById(to.focus!);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus({ preventScroll: true });
      }, 80);
  };
  const next = () => {
    if (step === 0 && !guard.check(0, left)) return;
    guard.clear();
    setStep(step + 1);
  };

  const header = (
    <PatientStrip
      name={a.participant}
      mrn={a.participantId}
      detail={`${a.discipline} · ${a.clinician}`}
      riskFlagged={a.risk === "Concern"}
      chips={
        <>
          <Tag tone={statusTone[a.status]}>{a.status}</Tag>
          <Tag tone="outline">
            {a.purpose} · {a.mode}
          </Tag>
          <Tag tone="outline">
            <span className="font-mono">{a.ref}</span>
          </Tag>
          {a.restricted && (
            <Tag tone="outline">
              <Lock className="size-3" aria-hidden="true" /> Restricted discipline
            </Tag>
          )}
        </>
      }
      trailing={
        <>
          <LiveBadge />
          <ButtonLink size="sm" variant="ghost" href={`/therapist/patients/${a.clientId}`}>
            Patient
          </ButtonLink>
        </>
      }
    />
  );

  if (statusOnly) {
    return (
      <div className="flex flex-col gap-5">
        <ButtonLink size="sm" variant="ghost" href={base} className="self-start">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Assessments
        </ButtonLink>
        {header}
        <p className="flex items-center gap-2 rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700">
          <Lock className="size-4 text-ink-500" aria-hidden="true" /> Status view: clinical
          responses, scores and the report aren&apos;t shown to your role.
        </p>
        <Overview a={a} go={() => undefined} />
        <Visits a={a} post={post} />
        <HistoryTab a={a} />
      </div>
    );
  }

  return (
    <div className="@container flex flex-col gap-5">
      <ButtonLink size="sm" variant="ghost" href={base} className="self-start">
        <ArrowLeft className="size-3.5" aria-hidden="true" /> Assessments
      </ButtonLink>
      {header}
      <ol
        aria-label="Assessment steps"
        className="flex items-stretch gap-1 overflow-x-auto border-b border-border"
      >
        {steps.map((s, i) => {
          const done = todo[i]?.length === 0 && i < step;
          const on = i === step;
          return (
            <li key={s.id} className="flex-1">
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => {
                  guard.clear();
                  setStep(i);
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-center gap-2 border-b-2 px-3 py-3 text-small font-semibold whitespace-nowrap transition-colors duration-(--duration-fast)",
                  on
                    ? "border-accent text-accent"
                    : "border-transparent text-ink-500 hover:text-ink-900",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 flex-none items-center justify-center rounded-full text-caption",
                    done
                      ? "bg-healthy-bg text-healthy"
                      : on
                        ? "bg-accent-fill text-on-accent"
                        : "bg-sunken text-ink-500",
                  )}
                >
                  {done ? <CheckCircle2 className="size-4" /> : i + 1}
                </span>
                <span className="hidden @2xl:inline">{s.title}</span>
                <span className="@2xl:hidden">{s.short}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="sticky top-(--topbar-h) z-10">
        <RecordingBar a={a} rec={rec} />
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {left.length > 0 && step !== 2 ? (
          <div
            id={missingId}
            tabIndex={-1}
            className={cn(
              "rounded-card border px-5 py-4 outline-none",
              guard.tried === step ? "border-over bg-over-bg" : "border-watch bg-watch-bg",
            )}
          >
            <p className="text-small font-semibold text-ink-900">
              {guard.tried === step ? "Finish these to go on" : "Still needed in this step"}
            </p>
            <ul className="mt-1 list-disc pl-5 text-small text-ink-700">
              {left.slice(0, 5).map((t) => (
                <li key={t}>{t}</li>
              ))}
              {left.length > 5 && <li>and {left.length - 5} more</li>}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 rounded-card border border-border bg-healthy-bg px-5 py-3 text-small font-semibold text-healthy">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            {last && a.signed ? "Assessment signed." : "This step is done."}
          </p>
        )}

        {step === 0 && (
          <CheckInStep
            a={a}
            post={post}
            onStarted={async () => {
              setStep(1);
              // Recording begins with the assessment, but only if the patient agreed to it.
              // A telehealth visit is recorded by its room, so tie that recording in instead.
              if (a.mode === "Telehealth") {
                if (a.room && !a.room.linked)
                  await post({ type: "linkroom" }, "Room recording linked");
              } else if (a.recordingConsent === "Obtained") await rec.start();
            }}
          />
        )}
        {step === 1 && <AssessStep a={a} post={post} open={openSection} onOpen={setOpenSection} />}
        {step === 2 && (
          <FindingsStep a={a} post={post} onJump={jump} panelId={missingId} tried={false} />
        )}
        {step === 3 && (
          <>
            {a.canEdit &&
              (a.recording?.status === "recording" || a.recording?.status === "paused") && (
                <div className="flex flex-wrap items-center gap-3 rounded-card border border-over bg-over-bg px-5 py-3">
                  <p className="min-w-0 flex-1 text-small text-ink-900">
                    <span className="font-semibold">The recording is still running.</span> End it
                    when the assessment with the patient is finished.
                  </p>
                  <Button size="sm" disabled={rec.busy} onClick={rec.stop}>
                    End recording
                  </Button>
                </div>
              )}
            <RecordingPanel a={a} canDelete={Boolean(a.recording?.canDelete)} post={post} />
            <Report a={a} post={post} />
            <Approval a={a} post={post} showOutcome={false} />
            <WhatNext a={a} therapist={base === "/therapist/assessments"} />
            <HistoryTab a={a} />
          </>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-3">
        <Button
          disabled={step === 0}
          onClick={() => {
            guard.clear();
            setStep(step - 1);
          }}
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back
        </Button>
        <span className="text-caption text-ink-500" role="status">
          {saved
            ? `Step ${step + 1} of ${steps.length} · All changes saved ${saved}`
            : `Step ${step + 1} of ${steps.length} · Changes save as you make them`}
          {a.nextVisit ? ` · next visit ${when(a.nextVisit)}` : ""}
        </span>
        <span className="flex items-center gap-2">
          {!last && (
            <Button variant="primary" onClick={next}>
              Next: {steps[step + 1]?.short} <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </span>
      </div>
    </div>
  );
}
