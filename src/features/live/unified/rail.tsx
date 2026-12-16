"use client";

import { Check, FileText, Lock } from "lucide-react";
import { RuleMark } from "@/components/ai/provenance";
import { ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import {
  bankOf,
  isEscalation,
  measuredItems,
  ratedCopm,
  isScore,
  reportBlockers,
  reportOptional,
  ruleResults,
  sectionItems,
  sectionName,
  type OtFlow,
} from "@/lib/live/ot-flow";
import { birthDate, timeOfDay } from "@/lib/live/time";
import { stateTone, type PlanFullDto } from "@/lib/live/tplan";
import { dayOnly, when } from "../ops-bits";
import { CheckList, Chip, FactList, RailCard } from "./bits";
import { useUnified, type TabId } from "./context";
import { openRow, unfinishedAreas } from "./flat-questions";
import type { MainTab, StepId } from "./places";
import { isDraft, isToday, liveGoals, nextVisit, noteDue, schedule } from "./plan-bits";
import {
  BeforeSigningPlan,
  FromAssessment,
  NextPanel,
  PlanDocument,
  PlanFacts,
  PlanVersions,
} from "./plan-rail";
import { SignCard } from "./report-tabs";
import { ReviewRail } from "./review-rail";

const DONE = ["Completed", "Partially Completed"];

/**
 * What isn't done but doesn't stop signing. COPM belongs to occupational therapy's questions only,
 * and its ratings sit in the core section.
 */
export function optionalLeft(f: OtFlow, observations: number, scored = false) {
  return reportOptional(f, observations, scored)
    .filter((x) => x.label !== "COPM ratings" || bankOf(f).copm)
    .map((x) => (x.anchor === "core" ? { ...x, anchor: `sec-${bankOf(f).coreId}` } : x));
}

type Action = { label: string; tab: TabId; anchor?: string };

/** The one thing to do next, for the tab and step that is open. */
function useNext(main: MainTab, step: StepId | null): { text: string; action?: Action } {
  const { a, f, plan, planLoading, sessions, spot } = useUnified();
  if (!a.signed) {
    if (a.status === "Cancelled") return { text: "This assessment was cancelled." };
    if (!a.canEdit) return { text: "The therapist is still working on this assessment." };
    if (step === "areas")
      return {
        text: "Pick the areas, then start assessing.",
        action: { label: "Start assessing", tab: "assess" },
      };
    if (step === "assess") {
      const left = unfinishedAreas(f);
      // Finish the area that is open before moving on to the next one.
      const area = left.includes(spot.area) ? spot.area : left[0];
      const q = area && openRow(area, f);
      if (!area || !q)
        return {
          text: "Everything here is filled in.",
          action: { label: "Go to interpretation", tab: "findings" },
        };
      // Whole questions are too long for a button; those name the area instead.
      const name = q.t.length <= 28 ? q.t.replace(/\?$/, "") : sectionName(area);
      const after = left.find((x) => x !== area);
      return {
        text: `Finish ${name}${after ? `, then ${sectionName(after)}` : ""}.`,
        action: { label: `Go to ${name}`, tab: "assess", anchor: `q-${q.id}` },
      };
    }
    if (step === "interpret")
      return {
        text: f.interpretation.trim()
          ? "Check the next step, then preview the report."
          : "Write the interpretation, then preview the report.",
        action: { label: "Preview report", tab: "report" },
      };
    const blockers = reportBlockers(f);
    const first = blockers[0];
    return first
      ? {
          text: `${blockers.length} thing${blockers.length === 1 ? "" : "s"} left before the report can be signed.`,
          action: {
            label: first.label,
            tab: first.tab as TabId,
            anchor: first.anchor || undefined,
          },
        }
      : {
          text: "The report is ready to sign.",
          action: { label: "Sign the report", tab: "report", anchor: "rp-sign" },
        };
  }
  if (!plan) {
    if (a.planId && planLoading) return { text: "Report signed. Opening the plan…" };
    const other =
      f.nextStep && !["Start treatment plan", "Follow-up"].includes(f.nextStep)
        ? ` Next step: ${f.nextStep.toLowerCase()}.`
        : "";
    return {
      text: `Report signed.${other}`,
      action: { label: "Start the treatment plan", tab: "plan" },
    };
  }
  if (isDraft(plan))
    return {
      text: "Agree the goals and sessions with the patient, then sign the plan.",
      action: { label: "Go to the plan", tab: "plan", anchor: "pl-sign" },
    };
  const planned = plan.ot.sessions ?? 0;
  if (plan.booked < planned)
    return {
      text: `Book the sessions: ${plan.booked} of ${planned} booked.`,
      action: { label: "Book sessions", tab: "plan", anchor: "pl-book" },
    };
  if (f.review.signed) return { text: `Review signed: ${f.review.outcome.toLowerCase()}.` };
  const done = sessions.filter((s) => DONE.includes(s.attendance)).length;
  return {
    text: `${done} of ${sessions.length} sessions done. Rate the goals in each session, then review progress.`,
    action: { label: "Review progress", tab: "progress", anchor: "pr-review" },
  };
}

function NextCard({ main, step }: { main: MainTab; step: StepId | null }) {
  const { go, plan, sessions, sessionBase } = useUnified();
  const { text, action } = useNext(main, step);
  const next = nextVisit(sessions);
  const signedPlan = plan && !isDraft(plan);
  if (main === "sessions" && signedPlan) {
    // A visit today comes first; otherwise a note left open does.
    const open = sessions.findIndex(noteDue);
    const late = sessions[open];
    if (late && !(next && isToday(next.visit.start)))
      return (
        <NextPanel
          title="Next step"
          text={`Session ${open + 1} on ${dayOnly(late.start)} still needs its note signed.`}
          label={`Finish session ${open + 1}`}
          href={`${sessionBase}/${late.id}`}
        />
      );
  }
  // On the plan, booking comes first; the list of sessions always points at the next visit.
  const booked = plan && plan.booked >= (plan.ot.sessions ?? 0);
  if (signedPlan && next && (main === "sessions" || (main === "plan" && booked))) {
    const { visit, n } = next;
    const going = ["Arrived", "In Progress"].includes(visit.attendance);
    const today = isToday(visit.start);
    return (
      <NextPanel
        title="Next step"
        text={`Session ${n} ${going ? "is under way" : `is ${today ? "today" : `on ${dayOnly(visit.start)}`} at ${timeOfDay(visit.start)}`}. Record attendance, goal results and a note.`}
        label={`${going || today ? "Record" : "Open"} session ${n}`}
        href={`${sessionBase}/${visit.id}`}
      />
    );
  }
  return (
    <NextPanel
      text={text}
      label={action?.label}
      onClick={action && (() => go(action.tab, action.anchor))}
    />
  );
}

/** The right-hand column: what to do next, then what helps with the step that is open. */
export function Rail({ main, step }: { main: MainTab; step: StepId | null }) {
  const { a, f, plan } = useUnified();
  if (main === "plan" && plan)
    return isDraft(plan) ? (
      <>
        <BeforeSigningPlan p={plan} />
        <FromAssessment />
        <PlanDocument p={plan} />
      </>
    ) : (
      <>
        <NextCard main={main} step={step} />
        <PlanFacts p={plan} />
        <PlanVersions p={plan} />
        <PlanDocument p={plan} />
      </>
    );
  if (main === "review" && plan && (!isDraft(plan) || f.review.signed))
    return <ReviewRail p={plan} />;
  if (main === "sessions" && plan)
    return (
      <>
        <NextCard main={main} step={step} />
        <BeforeVisit p={plan} />
        <FollowUps p={plan} />
      </>
    );
  return (
    <>
      <NextCard main={main} step={step} />
      {step === "areas" && <ReferralCard />}
      {step === "assess" && <MeasuredCard />}
      {step === "assess" && <FlagsCard />}
      {step === "sign" && !a.signed && a.canEdit && <BeforeSigning />}
      {step === "sign" && (a.canEdit || a.signed) && <SignCard />}
      {main !== "assessment" && <PlanCard />}
      {(main !== "assessment" || step === "sign") && <Documents />}
    </>
  );
}

/** What to have in mind at the door. */
function BeforeVisit({ p }: { p: PlanFullDto }) {
  const { a, f } = useUnified();
  const safety = [
    ...new Set([a.profile.precautions, ...f.precautions.filter((x) => x !== "None")]),
  ].filter(Boolean);
  const goals = liveGoals(p).map((g, i) => `G${i + 1} ${g.title}`);
  return (
    <RailCard title="Before the visit">
      <FactList
        rows={[
          {
            name: "Safety",
            value: safety.length ? (
              <Chip tone="over">{safety.join(" · ")}</Chip>
            ) : (
              <Chip>No precautions</Chip>
            ),
          },
          { name: "Focus today", value: goals.join(", ") || "None set" },
          { name: "Recording consent", value: <Chip>At check-in</Chip> },
        ]}
      />
    </RailCard>
  );
}

function FollowUps({ p }: { p: PlanFullDto }) {
  const { go } = useUnified();
  const n = p.ot.actions.length;
  return (
    <RailCard title="Follow-ups" aside={n > 0 && <Chip tone="watch">{n} in the plan</Chip>}>
      {n ? (
        <FactList
          rows={p.ot.actions.map((x) => ({
            name: `${x.text} · ${x.owner || "Not assigned"}`,
            value: x.due ? (
              <span className="font-normal text-ink-500">Due {dayOnly(x.due)}</span>
            ) : (
              ""
            ),
          }))}
        />
      ) : (
        <p className="text-small text-ink-500">
          None yet.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-accent hover:underline"
            onClick={() => go("plan", "pl-actions")}
          >
            Add one in the plan
          </button>
        </p>
      )}
    </RailCard>
  );
}

function ReferralCard() {
  const { a } = useUnified();
  const p = a.profile;
  const facts = [
    ["Born", p.dateOfBirth ? birthDate(p.dateOfBirth) : ""],
    ["Purpose", a.purpose],
    ["Next visit", a.nextVisit ? when(a.nextVisit) : ""],
    ["Reference", a.ref],
  ].filter(([, v]) => v);
  return (
    <>
      <RailCard title="From the referral">
        <p className="text-small text-ink-500">Reason: {p.reason || "not recorded"}</p>
        {p.referral && (
          <p className="mt-1 text-small whitespace-pre-line text-ink-500">{p.referral}</p>
        )}
      </RailCard>
      <RailCard title="This assessment">
        <FactList rows={facts.map(([k = "", v = ""]) => ({ name: k, value: v }))} />
      </RailCard>
    </>
  );
}

/** Measured results, the patient's own ratings and any scores: the numbers the plan starts from. */
function MeasuredCard() {
  const { a, f } = useUnified();
  const copm = ratedCopm(f);
  const measured = measuredItems(f);
  const rows = [
    ...measured.map((m) => ({
      name: m.name,
      value: m.value,
      note: m.baseline ? "Goal baseline" : undefined,
    })),
    ...copm.map((r) => ({
      name: r.activity,
      value: `${r.performance} of 10`,
      note: `Importance ${r.importance ?? "–"}, satisfaction ${r.satisfaction ?? "–"}`,
    })),
    ...a.scores.map((s) => ({ name: s.instrument, value: s.score, note: s.notes || undefined })),
  ];
  return (
    <RailCard title="Measured so far">
      {rows.length ? (
        <FactList rows={rows} />
      ) : (
        <p className="text-small text-ink-500">Nothing measured yet.</p>
      )}
      {(copm.length > 0 || measured.some((m) => m.baseline)) && (
        <p className="mt-2 border-t border-dashed border-border-strong pt-2 text-small text-ink-500">
          Starred results and the patient&apos;s own ratings become goal baselines in the plan.
        </p>
      )}
    </RailCard>
  );
}

function FlagsCard() {
  const { f } = useUnified();
  const { flags } = ruleResults(f);
  if (!flags.length) return null;
  return (
    <RailCard
      title={
        <>
          Flags so far <RuleMark />
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {flags.map((x) => (
          <Chip key={x.text} tone={isEscalation(x.text) ? "over" : "watch"}>
            {x.text}
          </Chip>
        ))}
      </div>
      <p className="mt-2 text-caption text-ink-500">
        From your answers, for your review. Not a diagnosis.
      </p>
    </RailCard>
  );
}

function BeforeSigning() {
  const { a, f, go } = useUnified();
  const blockers = reportBlockers(f);
  const scores = a.scores.filter((s) => isScore(s.score)).length;
  const optional = optionalLeft(f, a.observations.filter((o) => o.accepted).length, scores > 0);
  const nav = (t: string, x: string) => go(t as TabId, x || undefined);
  const measured = measuredItems(f).length + scores;
  const areas = f.scenarios.filter((s) => sectionItems(s).length).length;
  const unscored = optional.some((b) => b.label.endsWith("not scored"));
  const done = [
    f.consentAssess && `Consent${f.present.length ? " and who was present" : ""}`,
    a.profile.reason && "Reason for referral",
    areas > 0 &&
      !unscored &&
      `${areas} area${areas === 1 ? "" : "s"} assessed · ${measured} measure${measured === 1 ? "" : "s"}`,
    (ruleResults(f).flags.length > 0 || f.precautions.length > 0) && "Risks recorded",
    f.interpretation.trim() && "Clinical interpretation",
    f.nextStep && "Recommendations and plan",
  ].filter((x): x is string => Boolean(x));
  return (
    <RailCard
      title={
        <>
          Before signing
          {!blockers.length && <Tag tone="healthy">Ready</Tag>}
        </>
      }
    >
      {done.length > 0 && <Done items={done} />}
      {blockers.length > 0 && <CheckList items={blockers} onGo={nav} />}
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
    </RailCard>
  );
}

function Done({ items }: { items: string[] }) {
  return (
    <ul className="mb-1 flex flex-col">
      {items.map((x) => (
        <li
          key={x}
          className="flex items-center gap-2 border-b border-dashed border-border py-1.5 text-small text-ink-900 last:border-0"
        >
          <Check className="size-3.5 flex-none text-healthy" aria-hidden="true" />
          {x}
        </li>
      ))}
    </ul>
  );
}

function PlanCard() {
  const { plan, sessions } = useUnified();
  if (!plan) return null;
  const done = sessions.filter((s) => DONE.includes(s.attendance)).length;
  const review = plan.reviewDate || schedule(plan).review;
  return (
    <RailCard title="Treatment plan">
      <p className="flex flex-wrap items-center gap-2 text-small text-ink-900">
        <span className="font-mono">{plan.ref}</span>
        <Tag tone={stateTone[plan.state]}>{plan.state}</Tag>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-small">
        <div>
          <dt className="text-caption text-ink-500">Sessions</dt>
          <dd className="text-ink-900 tabular-nums">
            {done} done · {plan.booked} booked · {plan.ot.sessions ?? "–"} planned
          </dd>
        </div>
        <div>
          <dt className="text-caption text-ink-500">Review</dt>
          <dd className="text-ink-900">{review ? dayOnly(`${review}T00:00:00+10:00`) : "–"}</dd>
        </div>
      </dl>
    </RailCard>
  );
}

function Documents() {
  const { a, plan } = useUnified();
  return (
    <RailCard title="Documents">
      <div className="flex flex-wrap gap-2">
        <ButtonLink
          variant="soft"
          size="sm"
          href={`/api/care/assessments/${a.id}/pdf`}
          target="_blank"
          rel="noopener"
        >
          <FileText className="size-3.5" aria-hidden="true" /> Report PDF
        </ButtonLink>
        {plan && (
          <ButtonLink
            variant="soft"
            size="sm"
            href={`/api/care/plans/${plan.id}/pdf?layout=paper`}
            target="_blank"
            rel="noopener"
          >
            <FileText className="size-3.5" aria-hidden="true" /> Plan PDF
          </ButtonLink>
        )}
      </div>
      {a.signed && (
        <p className="mt-3 flex items-start gap-1.5 text-caption text-ink-500">
          <Lock className="mt-px size-3.5 flex-none" aria-hidden="true" /> Report signed{" "}
          {when(a.signed.at)} by {a.signed.by}
        </p>
      )}
    </RailCard>
  );
}
