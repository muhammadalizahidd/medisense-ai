"use client";

import { Check, FileText, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { episodeFacts, goalOutcome, reviewGoals, reviewName } from "@/lib/live/review-paper";
import type { PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, FactList, RailCard } from "./bits";
import { useUnified } from "./context";
import { NextPanel } from "./plan-rail";
import { useReviewChecks } from "./review-checks";

/** The side column of Review & reports: the report, what signing needs, and the episode in brief. */
export function ReviewRail({ p }: { p: PlanFullDto }) {
  const { review, reviewReport, setReviewReport } = useUnified();
  const { required } = useReviewChecks(p);
  const name = reviewName(review).toLowerCase();
  const text = review.signed
    ? `The ${name} is signed.`
    : required[0]
      ? `Still needed: ${required.map((x) => x.name.toLowerCase()).join(", ")}. You can preview the ${name} at any time.`
      : `Everything needed is done. Check the ${name}, then sign.`;
  return (
    <>
      <NextPanel
        title="Next step"
        text={text}
        label={
          reviewReport ? "Back to the review" : review.signed ? "View report" : "Preview report"
        }
        onClick={() => {
          setReviewReport(!reviewReport);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      {!review.signed && <BeforeSigningReview p={p} />}
      <EpisodeSummary p={p} />
      <Reports p={p} />
    </>
  );
}

function BeforeSigningReview({ p }: { p: PlanFullDto }) {
  const { go, setReviewReport } = useUnified();
  const { checks } = useReviewChecks(p);
  const done = checks.filter((c) => c.ok).length;
  return (
    <RailCard
      title="Before signing"
      aside={
        <Chip tone={done === checks.length ? "healthy" : "watch"}>
          {done} of {checks.length}
        </Chip>
      }
    >
      <ul className="divide-y divide-dashed divide-border-strong text-small">
        {checks.map((c) => (
          <li key={c.anchor + c.name}>
            <button
              type="button"
              onClick={() => {
                setReviewReport(false);
                go("progress", c.anchor);
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-control py-2 text-left text-ink-900 hover:bg-sunken"
            >
              {c.ok ? (
                <Check
                  className="size-3.5 flex-none text-healthy"
                  strokeWidth={3}
                  aria-label="Done"
                />
              ) : (
                <X className="size-3.5 flex-none text-over" strokeWidth={3} aria-label="Not done" />
              )}
              <span className="min-w-0 flex-1">{c.name}</span>
              {!c.ok && !c.blocks && <span className="text-caption text-ink-500">optional</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-small text-ink-500">
        After signing, the final scores go onto the plan. A discharge also completes the plan and
        asks the team to run the closure checks.
      </p>
    </RailCard>
  );
}

function EpisodeSummary({ p }: { p: PlanFullDto }) {
  const { a, review, sessions } = useUnified();
  const facts = episodeFacts(p, sessions);
  const count = new Map<string, number>();
  for (const g of reviewGoals(p)) {
    const k = goalOutcome(g, review.rescore[g.id]?.p).toLowerCase();
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const from = a.signed?.at;
  const to = review.signed?.at ?? facts.last?.visit.start;
  const weeks = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / (7 * 86_400_000)) : 0;
  return (
    <RailCard title="Episode summary">
      <FactList
        rows={[
          {
            name: "Length",
            value:
              from && to
                ? `${dayOnly(from)} → ${dayOnly(to)}${weeks > 0 ? ` · ${weeks} week${weeks === 1 ? "" : "s"}` : ""}`
                : "Not started",
          },
          { name: "Sessions", value: `${facts.attended} of ${facts.planned} attended` },
          { name: "Did not attend", value: String(facts.missed) },
          { name: "Recorded sessions", value: String(facts.recorded) },
          { name: "Goals", value: [...count].map(([k, n]) => `${n} ${k}`).join(" · ") || "None" },
          { name: "Plan", value: `${p.ref} v${p.version}` },
        ]}
      />
    </RailCard>
  );
}

/** Every report for this patient's treatment, in one place. */
function Reports({ p }: { p: PlanFullDto }) {
  const { a, go, review, setPlanReport, setReviewReport } = useUnified();
  return (
    <RailCard title="Reports">
      <ul className="flex flex-col gap-2.5 text-small text-ink-900">
        <li className="flex items-center justify-between gap-3">
          {reviewName(review)}
          <span className="flex flex-none gap-1.5">
            <Button size="sm" variant="soft" onClick={() => setReviewReport(true)}>
              View
            </Button>
            <ButtonLink
              size="sm"
              variant="soft"
              href={`/api/care/assessments/${a.id}/pdf?report=review`}
              target="_blank"
              rel="noopener"
            >
              <FileText className="size-3.5" aria-hidden="true" /> PDF
            </ButtonLink>
          </span>
        </li>
        <li className="flex items-center justify-between gap-3">
          Assessment report
          <ButtonLink
            size="sm"
            variant="soft"
            href={`/api/care/assessments/${a.id}/pdf`}
            target="_blank"
            rel="noopener"
          >
            <FileText className="size-3.5" aria-hidden="true" /> PDF
          </ButtonLink>
        </li>
        <li className="flex items-center justify-between gap-3">
          Treatment plan
          <span className="flex gap-1.5">
            <Button
              size="sm"
              variant="soft"
              onClick={() => {
                setPlanReport(true);
                go("plan");
              }}
            >
              View
            </Button>
            <ButtonLink
              size="sm"
              variant="soft"
              href={`/api/care/plans/${p.id}/pdf?layout=paper`}
              target="_blank"
              rel="noopener"
            >
              <FileText className="size-3.5" aria-hidden="true" /> PDF
            </ButtonLink>
          </span>
        </li>
      </ul>
    </RailCard>
  );
}
