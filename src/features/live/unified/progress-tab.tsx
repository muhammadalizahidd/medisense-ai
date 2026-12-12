"use client";

import { ArrowLeft, FileText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Signature } from "@/components/ai/provenance";
import { TrendChart } from "@/components/charts/trend-chart";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { dischargeReasons, practitioner, type Discipline } from "@/lib/live/catalogue";
import { goalProgressTable } from "@/lib/live/goal-progress";
import { goalProgress, reviewOutcomes, type GasLevel } from "@/lib/live/ot-flow";
import {
  episodeFacts,
  equipmentOf,
  goalOutcome,
  readNotes,
  resultHeads,
  reviewGoals,
  reviewName,
  reviewPaper,
  writeNotes,
  type GoalOutcome,
  type ReviewNotes,
} from "@/lib/live/review-paper";
import type { GoalDto, PlanFullDto } from "@/lib/live/tplan";
import { dayOnly, when } from "../ops-bits";
import {
  Chip,
  Lab,
  NumberedPart,
  PartStatus,
  Pills,
  ReadField,
  SaveText,
  Tick,
  UCard,
  fieldHeight,
  goodNote,
  note,
} from "./bits";
import { useUnified } from "./context";
import { HomeProgramFields } from "./plan-actions";
import { attended, isDraft, noteDue, unitText } from "./plan-bits";
import { EditPlanButton } from "./plan-edit-button";
import { GoalNumber } from "./plan-goals";
import { GoalProgressSection, PaperView } from "./report-document";
import { useReviewChecks } from "./review-checks";

const outcomeTone: Record<GoalOutcome, Parameters<typeof Chip>[0]["tone"]> = {
  Met: "healthy",
  "Partly met": "watch",
  "Not met": "over",
  Scored: "neutral",
  "Not scored": "neutral",
};
const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const tellOptions = ["Patient", "Family or carer", "GP", "Referrer", "Support coordinator"];
const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));
const isLevel = (v: number): v is GasLevel => v in goalProgress;

/** The review at the end of a plan: what is decided, the final results, and the report of both. */
export function ProgressTab() {
  const { plan, review, reviewReport, go } = useUnified();
  const ready =
    plan &&
    (["Active", "Under Review", "Paused", "Completed"].includes(plan.state) || review.signed);
  if (!ready)
    return (
      <p className={note}>
        The review opens once the treatment plan is signed and sessions start.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("plan")}
        >
          Go to the plan
        </button>
      </p>
    );
  return reviewReport ? <ReviewReport p={plan} /> : <ReviewParts p={plan} />;
}

function ReviewParts({ p }: { p: PlanFullDto }) {
  const { a, act, review: r, editReview, sessions, setReviewReport } = useUnified();
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const { required } = useReviewChecks(p);
  const locked = Boolean(r.signed);
  const leaving = r.outcome === "Discharge";
  const goals = reviewGoals(p);
  const facts = episodeFacts(p, sessions);
  const notes = readNotes(r.comments);
  const setNotes = (change: Partial<ReviewNotes>) =>
    editReview({ comments: writeNotes({ ...notes, ...change }) });
  const unmet = goals.filter((g) =>
    ["Partly met", "Not met"].includes(goalOutcome(g, r.rescore[g.id]?.p)),
  );
  const unmetNames = unmet.map((g) => `G${goals.indexOf(g) + 1}`).join(", ");
  const name = reviewName(r);
  return (
    <div className="flex flex-col gap-3.5">
      <UCard
        title="Review & reports"
        sub={
          locked
            ? `The ${name.toLowerCase()} is signed and ready to read.`
            : "Fill in the four parts, check the report, then sign."
        }
        className="[&>header]:mb-0"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setReviewReport(true)}>
              <FileText className="size-4" aria-hidden="true" />{" "}
              {locked ? `View ${name.toLowerCase()}` : `Preview ${name.toLowerCase()}`}
            </Button>
            <EditPlanButton p={p} soft />
          </div>
        }
      />

      <NumberedPart
        n={1}
        id="pr-review"
        title={leaving ? "Reason for discharge" : "Outcome of the review"}
        status={
          <PartStatus
            done={locked || (Boolean(r.outcome) && (!leaving || Boolean(notes.reason)))}
          />
        }
      >
        <Lab>What happens next</Lab>
        <Pills
          label="What happens next"
          options={reviewOutcomes}
          value={r.outcome}
          disabled={locked}
          onChange={(v) => {
            const outcome = reviewOutcomes.find((x) => x === [v].flat()[0]) ?? "";
            // A reason for leaving means nothing once the patient is staying.
            editReview(
              outcome !== "Discharge" && notes.reason
                ? { outcome, comments: writeNotes({ ...notes, reason: "" }) }
                : { outcome },
            );
          }}
        />
        {leaving && (
          <>
            <Lab>Reason</Lab>
            <Pills
              label="Reason for discharge"
              options={dischargeReasons}
              value={notes.reason}
              disabled={locked}
              onChange={(v) => setNotes({ reason: [v].flat()[0] ?? "" })}
            />
          </>
        )}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <div>
            {r.outcome === "Continue plan" && !locked ? (
              <>
                <Lab aside="8 weeks from today if left empty">Next review</Lab>
                <DateInput
                  aria-label="Next review"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
              </>
            ) : (
              <>
                <Lab>{leaving ? "Discharge date" : "Review date"}</Lab>
                <ReadField>{r.signed ? dayOnly(r.signed.at) : "The day you sign"}</ReadField>
              </>
            )}
          </div>
          <div>
            <Lab>Last session</Lab>
            <ReadField>
              {facts.last
                ? `Session ${facts.last.n} · ${dayOnly(facts.last.visit.start)}`
                : "None attended yet"}
            </ReadField>
          </div>
        </div>
      </NumberedPart>

      <NumberedPart
        n={2}
        id="pr-goals"
        title="Final goal results"
        sub="scored by the patient, 1 to 10"
        status={
          <PartStatus
            done={
              locked || (goals.length > 0 && goals.every((g) => r.rescore[g.id]?.p !== undefined))
            }
          />
        }
      >
        <FinalResults goals={goals} />
        {((unmet.length > 0 && !locked) || notes.partly) && (
          <div className="mt-4">
            <Lab>{unmet.length ? `Why ${unmetNames} wasn't fully met` : "Goals not fully met"}</Lab>
            <SaveText
              label="Why goals weren't fully met"
              rows={2}
              value={notes.partly}
              disabled={locked}
              onSave={(t) => setNotes({ partly: t })}
            />
          </div>
        )}
        <SessionBySession goals={goals} />
      </NumberedPart>

      <NumberedPart
        n={3}
        id="pr-home"
        title="Equipment & home program"
        status={
          p.ot.homeProgram.length + equipmentOf(p).length ? (
            <PartStatus done />
          ) : (
            <Chip>Optional</Chip>
          )
        }
      >
        <Equipment p={p} />
        <Lab>Home program handed over</Lab>
        {locked || ["Completed", "Discontinued", "Superseded"].includes(p.state) || isDraft(p) ? (
          <p className="text-small text-ink-900">
            {p.ot.homeProgram.join(" · ") || "No home program was set."}
          </p>
        ) : (
          <HomeProgramFields p={p} />
        )}
      </NumberedPart>

      <NumberedPart
        n={4}
        id="pr-advice"
        title={leaving ? "Recommendations & who to tell" : "Comments & who to tell"}
        status={<PartStatus done={locked || Boolean(notes.advice.trim())} />}
      >
        <SaveText
          label={leaving ? "Recommendations" : "Comments"}
          rows={3}
          value={notes.advice}
          disabled={locked}
          placeholder={
            leaving
              ? "For example: re-refer after a fall, review in 6 months"
              : "What was discussed and what comes next"
          }
          onSave={(t) => setNotes({ advice: t })}
        />
        <Lab aside="named in the report; nothing is sent from here">Who the report is for</Lab>
        <Pills
          multi
          tick={false}
          label="Who the report is for"
          options={[...new Set([...tellOptions, ...notes.tell])]}
          value={notes.tell}
          disabled={locked}
          onChange={(v) => setNotes({ tell: [v].flat() })}
        />
        <OpenItems p={p} />
        <div id="pr-sign" className="mt-5 scroll-mt-40 border-t border-border pt-4">
          {r.signed ? (
            <div className="flex flex-col gap-3">
              <Signature
                name={r.signed.by}
                role={(practitioner[a.discipline as Discipline] ?? "Therapist").toLowerCase()}
                when={when(r.signed.at)}
                label={`${name} signed`}
              />
              <p className={goodNote}>
                Outcome: {r.outcome}. The plan was updated with the final scores.
              </p>
            </div>
          ) : (
            <>
              <Tick on={r.confirm} onChange={(v) => editReview({ confirm: v })}>
                I reviewed the scores and session records with the patient.
              </Tick>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                {required.length > 0 && (
                  <p className="text-small text-ink-500">
                    Still needed: {required.map((x) => x.name.toLowerCase()).join(", ")}.
                  </p>
                )}
                <Button
                  variant="primary"
                  disabled={required.length > 0 || busy}
                  onClick={async () => {
                    setBusy(true);
                    const ok = await act(
                      { type: "ot-review-sign", nextReviewDate: next },
                      `${name} signed`,
                    );
                    setBusy(false);
                    if (ok) setReviewReport(true);
                  }}
                >
                  {busy ? "Signing…" : leaving ? "Sign discharge report" : "Sign review"}
                </Button>
              </div>
            </>
          )}
        </div>
      </NumberedPart>
    </div>
  );
}

const head =
  "px-2 py-2 text-left text-label font-bold tracking-[0.06em] whitespace-nowrap text-ink-500 uppercase";

/** Baseline, target and the score the patient gives now, with how the two compare. */
function FinalResults({ goals }: { goals: GoalDto[] }) {
  const { review: r, editReview, sessions } = useUnified();
  const locked = Boolean(r.signed);
  if (!goals.length) return <p className="text-small text-ink-500">This plan has no goals.</p>;
  const cell = (g: GoalDto, k: "p" | "s", label: string) => {
    const v = r.rescore[g.id]?.[k];
    if (locked)
      return <span className="font-bold text-ink-900">{v === undefined ? "—" : `${v} of 10`}</span>;
    return (
      <Select
        aria-label={`${g.title}: ${label} now, 1 to 10`}
        className={cn(fieldHeight, "w-28")}
        value={v === undefined ? "" : String(v)}
        onChange={(e) =>
          editReview({
            rescore: { goalId: g.id, [k]: e.target.value ? Number(e.target.value) : null },
          })
        }
      >
        <option value="">To score</option>
        {scores.map((n) => (
          <option key={n} value={String(n)}>{`${n} of 10`}</option>
        ))}
      </Select>
    );
  };
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-body sm:min-w-160">
        <thead>
          <tr>
            <th scope="col" colSpan={2} className={cn(head, "pl-10")}>
              Goal
            </th>
            <th scope="col" className={cn(head, "max-sm:hidden")}>
              Baseline
            </th>
            <th scope="col" className={cn(head, "max-sm:hidden")}>
              Target
            </th>
            <th scope="col" className={head}>
              Final
            </th>
            <th scope="col" className={head}>
              Satisfaction
            </th>
            <th scope="col" className={head}>
              Outcome
            </th>
          </tr>
        </thead>
        <tbody>
          {goals.map((g, i) => {
            const outcome = goalOutcome(g, r.rescore[g.id]?.p);
            const last = sessions.filter((s) => attended(s) && s.gas[g.id] !== undefined).at(-1)
              ?.gas[g.id];
            return (
              <tr key={g.id} className="border-t border-border">
                <td className="w-9 py-2.5 align-middle">
                  <GoalNumber n={i + 1} />
                </td>
                <td className="px-2 py-2.5 align-middle sm:min-w-40">
                  <span className="font-bold text-ink-900">{g.title}</span>
                  <span className="block text-caption text-ink-500 sm:hidden">
                    {g.baseline || "–"} → {g.target || "–"} {g.target && unitText(g.unit)}
                  </span>
                  {last !== undefined && isLevel(last) && (
                    <span className="block text-caption text-ink-500">
                      Last session: {goalProgress[last].toLowerCase()}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 align-middle whitespace-nowrap text-ink-700 max-sm:hidden">
                  {g.baseline ? `${g.baseline} ${unitText(g.unit)}` : "—"}
                </td>
                <td className="px-2 py-2.5 align-middle whitespace-nowrap text-ink-700 max-sm:hidden">
                  {g.target ? `${g.target} ${unitText(g.unit)}` : "—"}
                </td>
                <td className="px-2 py-2.5 align-middle">{cell(g, "p", "performance")}</td>
                <td className="px-2 py-2.5 align-middle">{cell(g, "s", "satisfaction")}</td>
                <td className="px-2 py-2.5 align-middle whitespace-nowrap">
                  <Chip tone={outcomeTone[outcome]}>{outcome}</Chip>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Each goal's ratings over the sessions, one chart per goal. */
function SessionBySession({ goals }: { goals: GoalDto[] }) {
  const { sessions } = useUnified();
  const done = sessions.filter(attended);
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-small font-semibold text-accent">
        Progress session by session
      </summary>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        {goals.map((g, i) => {
          const points = done
            .filter((s) => s.gas[g.id] !== undefined)
            .map((s, n) => ({ day: `${n + 1}. ${dayOnly(s.start)}`, value: s.gas[g.id] ?? 0 }));
          return (
            <div key={g.id} className="min-w-0">
              <p className="mb-2 text-small font-bold text-ink-900">
                G{i + 1}. {g.title}
              </p>
              {points.length ? (
                <TrendChart
                  label={`${g.title} goal attainment by session`}
                  // Goal attainment starts at -1 by definition: the level as at assessment.
                  data={[{ day: "Assessment", value: -1 }, ...points]}
                  xKey="day"
                  height={170}
                  domain={[-2, 2]}
                  format={gasLabel}
                  references={[{ y: 0, label: "Expected" }]}
                  series={[
                    { key: "value", label: "Goal attainment", colour: "var(--color-series-1)" },
                  ]}
                />
              ) : (
                <p className="text-small text-ink-500">No session ratings.</p>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}

const rows = "divide-y divide-dashed divide-border-strong text-body";

function Equipment({ p }: { p: PlanFullDto }) {
  const goals = reviewGoals(p);
  const kit = equipmentOf(p);
  if (!kit.length)
    return <p className="mb-4 text-small text-ink-500">The plan&apos;s goals list no equipment.</p>;
  return (
    <ul className={cn(rows, "mb-4 border-b border-dashed border-border-strong")}>
      {kit.map((x) => (
        <li
          key={x.id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]"
        >
          <span className="text-ink-900">{x.name}</span>
          <span className="text-small text-ink-500 max-sm:order-last">
            For{" "}
            {goals.flatMap((g, i) => (x.goalIds.includes(g.id) ? [`G${i + 1}`] : [])).join(", ") ||
              "the plan"}
          </span>
          <Chip tone={["Active", "Completed"].includes(x.status) ? "healthy" : "neutral"}>
            {x.status}
          </Chip>
        </li>
      ))}
    </ul>
  );
}

/** What is still open around this plan: its actions, and notes that aren't signed. */
function OpenItems({ p }: { p: PlanFullDto }) {
  const { sessions, sessionBase } = useUnified();
  const due = sessions.flatMap((s, i) => (noteDue(s) ? [{ s, n: i + 1 }] : []));
  const line = (key: string, text: ReactNode, side: ReactNode) => (
    <li key={key} className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-ink-900">{text}</span>
      {side}
    </li>
  );
  return (
    <>
      <Lab>Open items before closing</Lab>
      {due.length + p.ot.actions.length === 0 ? (
        <p className="text-small text-ink-500">Nothing is open.</p>
      ) : (
        <ul className={rows}>
          {due.map(({ s, n }) =>
            line(
              s.id,
              <a
                href={`${sessionBase}/${s.id}`}
                className="font-semibold text-accent hover:underline"
              >
                Finish the note for session {n}
              </a>,
              <Chip tone="watch">Note {s.record.toLowerCase()}</Chip>,
            ),
          )}
          {p.ot.actions.map((x) => line(x.id, x.text, <Chip>{x.owner || "Not assigned"}</Chip>))}
        </ul>
      )}
    </>
  );
}

/** The review as a finished document, in the same paper layout as the other two reports. */
function ReviewReport({ p }: { p: PlanFullDto }) {
  const { a, review, sessions, setReviewReport } = useUnified();
  const goals = reviewGoals(p);
  const paper = reviewPaper(a, p, sessions, review);
  const progress = goalProgressTable(goals, sessions, dayOnly);
  const name = reviewName(review);
  const cell = "border border-ink-700 px-1.5 py-1 text-left align-top";
  const results = paper.results.length > 0 && (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-small">
        <thead>
          <tr className="bg-sunken">
            {resultHeads.map((x) => (
              <th key={x} scope="col" className={cell}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paper.results.map(([goal, ...rest]) => (
            <tr key={goal}>
              <th scope="row" className={cn(cell, "font-semibold")}>
                {goal}
              </th>
              {rest.map((x, i) => (
                <td key={resultHeads[i + 1]} className={cn(cell, "font-semibold")}>
                  {x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <UCard
      title={name}
      sub={
        review.signed
          ? `Signed ${when(review.signed.at)} by ${review.signed.by}.`
          : "A preview. Red text shows what is still to write; signing is on the review."
      }
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => setReviewReport(false)}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to the review
          </Button>
          <ButtonLink
            variant="primary"
            href={`/api/care/assessments/${a.id}/pdf?report=review`}
            target="_blank"
            rel="noopener"
          >
            <FileText className="size-4" aria-hidden="true" />{" "}
            {review.signed ? "Open PDF" : "Preview PDF"}
          </ButtonLink>
        </div>
      }
    >
      <PaperView paper={paper} tables={results ? { goals: results } : {}}>
        {progress && <GoalProgressSection table={progress} />}
        {review.signed && (
          <div className="mt-10">
            <Signature
              name={review.signed.by}
              role={p.discipline}
              when={when(review.signed.at)}
              label={`${name} signed`}
            />
          </div>
        )}
      </PaperView>
    </UCard>
  );
}
