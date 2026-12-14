"use client";

import { Check, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { readNotes, reportChecks, reviewPaper } from "@/lib/live/review-paper";
import { reportSignature, reviewedGoals } from "@/lib/live/review-measure";
import { todayInput } from "@/lib/live/time";
import type { PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, RailCard } from "./bits";
import { useUnified } from "./context";
import { isDraft, planDay } from "./plan-bits";
import { useReviewChecks } from "./review-checks";

/** The side column of Review & reports: what signing needs, the reports and what is in the way. */
export function ReviewRail({ p }: { p: PlanFullDto }) {
  const { review, reviewReport } = useUnified();
  return (
    <>
      {reviewReport && review.signed
        ? !reportSignature(review) && <BeforeSigningReport p={p} />
        : !review.signed && <BeforeSigningReview p={p} />}
      <Reports p={p} />
      <Blocking p={p} />
    </>
  );
}

function CheckLine({
  ok,
  children,
  onClick,
}: {
  ok: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  const inside = (
    <>
      {ok ? (
        <Check className="size-3.5 flex-none text-healthy" strokeWidth={3} aria-label="Done" />
      ) : (
        <X className="size-3.5 flex-none text-over" strokeWidth={3} aria-label="Not done" />
      )}
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
  const look = "flex w-full items-center gap-2.5 py-1.5 text-left text-ink-900";
  return (
    <li>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={cn(look, "cursor-pointer hover:underline")}
        >
          {inside}
        </button>
      ) : (
        <span className={look}>{inside}</span>
      )}
    </li>
  );
}

const list = "divide-y divide-dashed divide-border-strong text-small";
const ready = (done: boolean, left: number) => (
  <Chip tone={done ? "healthy" : "watch"}>{done ? "Ready" : `${left} to go`}</Chip>
);

function BeforeSigningReview({ p }: { p: PlanFullDto }) {
  const { go, setReviewReport } = useUnified();
  const { checks, required } = useReviewChecks(p);
  return (
    <RailCard title="Before signing" aside={ready(!required.length, required.length)}>
      <ul className={list}>
        {checks.map((c) => (
          <CheckLine
            key={c.name}
            ok={c.ok}
            onClick={() => {
              setReviewReport(false);
              go("progress", c.anchor);
            }}
          >
            {c.name}
          </CheckLine>
        ))}
      </ul>
      <p className="mt-2 text-caption text-ink-500">
        After signing, the measured results go onto the plan and the progress report is drafted.
      </p>
    </RailCard>
  );
}

const sendTo = ["GP", "Care partner", "Family or carer", "Referrer", "Support coordinator"];

function BeforeSigningReport({ p }: { p: PlanFullDto }) {
  const { a, act, review, sessions } = useUnified();
  const [busy, setBusy] = useState(false);
  const checks = reportChecks(reviewPaper(a, p, sessions, review), sessions);
  const left = checks.filter((c) => !c.ok).length;
  const tell = readNotes(review.comments).tell;
  const first = p.participant.split(" ")[0] ?? p.participant;
  const canSign = a.view === "clinical";
  return (
    <RailCard title="Before signing" aside={ready(!left, left)}>
      <ul className={list}>
        {checks.map((c) => (
          <CheckLine key={c.name} ok={c.ok}>
            {c.name}
          </CheckLine>
        ))}
      </ul>
      <p className="mt-3 text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
        Who it is for
      </p>
      <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Who the report is for">
        {[...new Set(["Patient", ...sendTo, ...tell])].map((x) => {
          const on = tell.includes(x);
          return (
            <button
              key={x}
              type="button"
              aria-pressed={on}
              disabled={!canSign}
              onClick={() =>
                act(
                  {
                    type: "ot-review-report",
                    tell: on ? tell.filter((t) => t !== x) : [...tell, x],
                  },
                  "",
                )
              }
              className={cn(
                "min-h-8 cursor-pointer rounded-full border px-3 text-small font-semibold",
                on
                  ? "border-select bg-select text-on-select"
                  : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
              )}
            >
              {x === "Patient" ? first : x}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-caption text-ink-500">
        Named in the report; nothing is sent from here.
      </p>
      <Button
        variant="primary"
        className="mt-3 w-full justify-center"
        disabled={!canSign || left > 0 || busy}
        onClick={async () => {
          setBusy(true);
          await act({ type: "ot-review-report", sign: true }, "Progress report signed");
          setBusy(false);
        }}
      >
        {busy ? "Signing…" : "Sign report"}
      </Button>
    </RailCard>
  );
}

function Row({ name, chip, action }: { name: string; chip: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 py-2 whitespace-nowrap first:pt-0 last:pb-0">
      <span className="min-w-0 flex-1 whitespace-normal">{name}</span>
      {chip}
      {action}
    </li>
  );
}

const pdf = (href: string, name: string) => (
  <ButtonLink size="sm" variant="soft" href={href} target="_blank" rel="noopener">
    PDF
    <span className="sr-only"> of the {name}</span>
  </ButtonLink>
);
const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));
const signedChip = (at: string | undefined) =>
  at ? <Chip tone="healthy">Signed {shortDay(at)}</Chip> : <Chip tone="watch">Draft</Chip>;

/** Every report for this patient's treatment, with where each one stands. */
function Reports({ p }: { p: PlanFullDto }) {
  const { a, go, review, reviewReport, setPlanReport, setReviewReport } = useUnified();
  const signed = reportSignature(review);
  const discharge = review.outcome === "Discharge";
  const reviewed = review.snapshot?.version ?? p.version;
  const current = p.versions.find((v) => v.version === reviewed);
  const next = p.version > reviewed ? p : null;
  const open = () => {
    go("progress");
    setReviewReport(true);
  };
  const report = (
    <Row
      name={discharge ? "Discharge report" : "Progress report"}
      chip={
        signed ? (
          signedChip(signed.at)
        ) : review.signed ? (
          <Chip tone="watch">Draft</Chip>
        ) : (
          <button type="button" className="cursor-pointer" onClick={open}>
            <Chip tone="watch">Drafts after review</Chip>
          </button>
        )
      }
      action={
        signed ? (
          pdf(`/api/care/assessments/${a.id}/pdf?report=review`, "report")
        ) : review.signed ? (
          <Button size="sm" variant="soft" onClick={open}>
            Open
          </Button>
        ) : undefined
      }
    />
  );
  return (
    <RailCard title="Reports">
      <ul className="divide-y divide-dashed divide-border-strong text-small text-ink-900">
        <Row
          name="Assessment report"
          chip={signedChip(a.signed?.at)}
          action={pdf(`/api/care/assessments/${a.id}/pdf`, "assessment report")}
        />
        <Row
          name={`Treatment plan v${reviewed}`}
          chip={signedChip(current?.signedAt ?? p.signed?.at)}
          action={pdf(`/api/care/plans/${current?.id ?? p.id}/pdf?layout=paper`, "treatment plan")}
        />
        {report}
        {next && (
          <Row
            name={`Treatment plan v${next.version}`}
            chip={signedChip(next.signed?.at)}
            action={
              <Button
                size="sm"
                variant="soft"
                onClick={() => {
                  setPlanReport(false);
                  go("plan");
                }}
              >
                Open
              </Button>
            }
          />
        )}
        {!discharge && <Row name="Discharge report" chip={<Chip>At discharge</Chip>} />}
      </ul>
      {reviewReport && (
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => setReviewReport(false)}>
          Back to the review
        </Button>
      )}
      {!reviewReport && !isDraft(p) && !review.signed && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          onClick={() => {
            setPlanReport(true);
            go("plan");
          }}
        >
          View the plan report
        </Button>
      )}
    </RailCard>
  );
}

/** Plan actions past their date: the usual reason a goal hasn't moved. */
function Blocking({ p }: { p: PlanFullDto }) {
  const { review, sessions } = useUnified();
  const goals = reviewedGoals(p, review, sessions);
  const today = todayInput();
  const late = p.ot.actions.filter((x) => x.due && x.due < today);
  if (!late.length) return null;
  return (
    <RailCard title="Blocking a goal" aside={<Chip tone="over">{late.length}</Chip>}>
      <ul className="divide-y divide-dashed divide-border-strong text-small text-ink-900">
        {late.map((x) => {
          const n = goals.findIndex((g) => g.id === x.goalId) + 1;
          const days = Math.round((Date.parse(today) - Date.parse(x.due ?? today)) / 86_400_000);
          return (
            <li key={x.id} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1">
                {n > 0 && `G${n} · `}
                {x.text} · {x.owner || "not assigned"}
                <span className="block text-caption text-ink-500">
                  Due {planDay(x.due ?? today)}
                </span>
              </span>
              <Chip tone="over">
                {days} day{days === 1 ? "" : "s"} overdue
              </Chip>
            </li>
          );
        })}
      </ul>
    </RailCard>
  );
}
