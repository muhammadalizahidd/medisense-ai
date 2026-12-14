"use client";

import { Check, FileText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { cn } from "@/lib/cn";
import { dischargeReasons, practitioner, type Discipline } from "@/lib/live/catalogue";
import { goalProgressTable } from "@/lib/live/goal-progress";
import {
  episodeFacts,
  equipmentOf,
  readNotes,
  resultHeads,
  reviewName,
  reviewPaper,
  writeNotes,
  type ReviewNotes,
} from "@/lib/live/review-paper";
import {
  homeProgramTally,
  hoursDelivered,
  needsNewVersion,
  reportSignature,
  resultsRecorded,
  reviewedGoals,
} from "@/lib/live/review-measure";
import type { PlanFullDto } from "@/lib/live/tplan";
import { textArea } from "../ops-bits";
import { dayOnly, when } from "../ops-bits";
import { Chip, FigureRow, Lab, Pills, SaveText, Tick, UCard, goodNote, note } from "./bits";
import { useUnified } from "./context";
import { HomeProgramFields } from "./plan-actions";
import { isDraft, noteDue } from "./plan-bits";
import { ClinicalPaperView, GoalProgressSection } from "./report-document";
import { useReviewChecks } from "./review-checks";
import { ReMeasure } from "./review-goals";

/** The review at the end of a plan: the re-measure, the decisions and the report of both. */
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

function Figures({ p }: { p: PlanFullDto }) {
  const { review, sessions } = useUnified();
  const facts = episodeFacts(p, sessions);
  const results = resultsRecorded(reviewedGoals(p, review, sessions), sessions);
  const home = homeProgramTally(sessions);
  const hours = (n: number) => `${Math.round(n * 100) / 100} h`;
  const planned = p.ot.minutes ? (facts.planned * p.ot.minutes) / 60 : 0;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return (
    <FigureRow
      figures={[
        {
          label: "Sessions",
          value: `${facts.attended + facts.missed} of ${facts.planned}`,
          sub: `${facts.attended} attended · ${facts.missed} did not attend`,
        },
        {
          label: "Hours delivered",
          value: hours(hoursDelivered(sessions)),
          sub: planned ? `of ${hours(planned)} planned` : "",
        },
        {
          label: "Goal results recorded",
          value: `${results.recorded} of ${results.possible}`,
          sub: `across ${plural(results.sessions, "session")}`,
        },
        {
          label: "Home program",
          value: home.answer || "Not recorded",
          sub: home.sessions ? `from ${plural(home.sessions, "session record")}` : "",
        },
      ]}
    />
  );
}

function ReviewParts({ p }: { p: PlanFullDto }) {
  return (
    <div className="flex flex-col gap-3.5">
      <Figures p={p} />
      <ReMeasure p={p} />
      <Outcome p={p} />
      <Closing p={p} />
    </div>
  );
}

function Outcome({ p }: { p: PlanFullDto }) {
  const { a, act, review: r, editReview, sessions, setReviewReport } = useUnified();
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const { required } = useReviewChecks(p);
  const locked = Boolean(r.signed);
  const leaving = r.outcome === "Discharge";
  const notes = readNotes(r.comments);
  const setNotes = (change: Partial<ReviewNotes>) =>
    editReview({ comments: writeNotes({ ...notes, ...change }) });
  const first = p.participant.split(" ")[0] ?? p.participant;
  const goals = reviewedGoals(p, r, sessions);
  const version = (r.snapshot?.version ?? p.version) + 1;
  const newVersion = needsNewVersion({ ...r, outcome: "Continue plan" }, goals);
  const carrying = r.outcome === "Continue plan" || r.outcome === "Revise goals";
  const cards = [
    {
      value: "Continue plan",
      title: newVersion ? `Continue · plan v${version}` : "Continue plan",
      sub: newVersion ? "Carry goals over with new baselines" : "Same plan, new review date",
    },
    { value: "Reassess first", title: "Reassess first", sub: "Big change since the assessment" },
    { value: "Discharge", title: "Discharge", sub: "Goals met or no further gain" },
    { value: "Refer on", title: "Refer on", sub: "Another service is needed" },
  ];
  const sign = leaving
    ? "Sign review → discharge"
    : carrying
      ? needsNewVersion(r, goals)
        ? `Sign review → create plan v${version}`
        : "Sign review → continue plan"
      : r.outcome === "Reassess first"
        ? "Sign review → reassessment task"
        : r.outcome === "Refer on"
          ? "Sign review → referral task"
          : "Sign review";

  const choose = (outcome: string) =>
    // A reason for leaving means nothing once the patient is staying.
    editReview(
      outcome !== "Discharge" && notes.reason
        ? { outcome, comments: writeNotes({ ...notes, reason: "" }) }
        : { outcome },
    );

  return (
    <UCard id="pr-review" title="Outcome">
      <div
        role="radiogroup"
        aria-label="Outcome"
        className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
      >
        {cards.map((c) => {
          const on = c.value === r.outcome || (c.value === "Continue plan" && carrying);
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={locked}
              onClick={() => choose(c.value)}
              className={cn(
                "cursor-pointer rounded-control border-2 px-3.5 py-2.5 text-left disabled:cursor-not-allowed",
                on
                  ? "border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:bg-sunken disabled:opacity-60",
              )}
            >
              <span className="flex items-center gap-1 text-small font-bold text-ink-900">
                {on && <Check className="size-3.5" aria-hidden="true" />}
                {c.title}
              </span>
              <span className="block text-caption text-ink-500">{c.sub}</span>
            </button>
          );
        })}
      </div>

      {leaving && (
        <>
          <Lab>Reason for discharge</Lab>
          <Pills
            accent
            label="Reason for discharge"
            options={dischargeReasons}
            value={notes.reason}
            disabled={locked}
            onChange={(v) => setNotes({ reason: [v].flat()[0] ?? "" })}
          />
        </>
      )}
      {!locked && r.outcome && !leaving && (
        <div className="mt-3 max-w-xs">
          <Lab aside="8 weeks from today if left empty">Next review</Lab>
          <DateInput
            aria-label="Next review"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </div>
      )}

      {notes.partly && (
        <>
          <Lab>Goals not fully met</Lab>
          <SaveText
            label="Why goals weren't fully met"
            rows={2}
            value={notes.partly}
            disabled={locked}
            onSave={(t) => setNotes({ partly: t })}
          />
        </>
      )}
      <Lab>{leaving ? "Recommendations" : "Comments"}</Lab>
      <SaveText
        label={leaving ? "Recommendations" : "Comments"}
        rows={2}
        value={notes.advice}
        disabled={locked}
        placeholder={
          leaving
            ? "For example: re-refer after a fall, review in 6 months"
            : "What was discussed and what comes next"
        }
        onSave={(t) => setNotes({ advice: t })}
      />

      <div id="pr-sign" className="mt-3 scroll-mt-40">
        {r.signed ? (
          <div className="flex flex-col gap-3">
            <Signature
              name={r.signed.by}
              role={(practitioner[a.discipline as Discipline] ?? "Therapist").toLowerCase()}
              when={when(r.signed.at)}
              label="Review signed"
            />
            <p className={goodNote}>Outcome: {r.outcome}.</p>
          </div>
        ) : (
          <>
            <Tick on={r.confirm} onChange={(v) => editReview({ confirm: v })}>
              I reviewed the results with {first}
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
                    "Review signed",
                  );
                  setBusy(false);
                  if (ok) {
                    setReviewReport(true);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
              >
                {busy ? "Signing…" : sign}
              </Button>
            </div>
          </>
        )}
      </div>
    </UCard>
  );
}

/** What stays with the patient and what is still open, out of the way until wanted. */
function Closing({ p }: { p: PlanFullDto }) {
  const { review: r } = useUnified();
  const locked = Boolean(r.signed);
  return (
    <details id="pr-home" className="scroll-mt-40 rounded-card border border-border bg-surface p-5">
      <summary className="cursor-pointer text-section font-bold text-ink-900">
        Equipment, home program and open items
      </summary>
      <div className="mt-4">
        <Equipment p={p} />
        <Lab>Home program handed over</Lab>
        {locked || ["Completed", "Discontinued", "Superseded"].includes(p.state) || isDraft(p) ? (
          <p className="text-small text-ink-900">
            {p.ot.homeProgram.join(" · ") || "No home program was set."}
          </p>
        ) : (
          <HomeProgramFields p={p} />
        )}
        <OpenItems p={p} />
      </div>
    </details>
  );
}

const rows = "divide-y divide-dashed divide-border-strong text-body";

function Equipment({ p }: { p: PlanFullDto }) {
  const { review, sessions } = useUnified();
  const goals = reviewedGoals(p, review, sessions);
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

/** The review as a finished document: the same page as the PDF, edited section by section. */
function ReviewReport({ p }: { p: PlanFullDto }) {
  const { a, act, review, sessions } = useUnified();
  const paper = reviewPaper(a, p, sessions, review);
  const progress = goalProgressTable(reviewedGoals(p, review, sessions), sessions, dayOnly);
  const signed = reportSignature(review);
  const editable = Boolean(review.signed) && !signed && a.view === "clinical";
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null);
  const name = reviewName(review) === "Discharge report" ? "Discharge report" : "Progress report";
  const cell = "border border-border px-2 py-1 text-left align-top";
  const results = paper.results.length > 0 && (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-small">
        <thead>
          <tr className="bg-sunken">
            {resultHeads.map((x) => (
              <th key={x} scope="col" className={cn(cell, "text-label text-ink-500 uppercase")}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paper.results.map(([goal, baseline, now, target, status]) => (
            <tr key={goal}>
              <th scope="row" className={cn(cell, "font-normal")}>
                {goal}
              </th>
              <td className={cell}>{baseline}</td>
              <td className={cn(cell, "font-bold")}>{now}</td>
              <td className={cell}>{target}</td>
              <td className={cell}>{status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const tables: Partial<Record<string, ReactNode>> = results ? { goals: results } : {};
  if (editing) {
    const heading = paper.sections.find((s) => s.key === editing.key)?.heading ?? "";
    tables[editing.key] = (
      <div className="flex flex-col gap-2">
        {tables[editing.key]}
        <textarea
          autoFocus
          aria-label={heading}
          rows={4}
          maxLength={8000}
          className={cn(textArea, "min-h-0 font-sans")}
          value={editing.text}
          onChange={(e) => setEditing({ ...editing, text: e.target.value })}
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              const ok = await act(
                { type: "ot-review-report", section: { key: editing.key, body: editing.text } },
                "Section saved",
              );
              if (ok) setEditing(null);
            }}
          >
            Save
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <UCard
        title={
          <>
            {name}
            <span className="ml-3 text-caption font-normal text-ink-500">
              Written from the plan, sessions and review · looks exactly like the PDF
            </span>
          </>
        }
        className="[&>header]:mb-0 [&>header]:flex-nowrap [&>header]:items-center"
        action={
          <ButtonLink
            size="sm"
            variant="soft"
            href={`/api/care/assessments/${a.id}/pdf?report=review`}
            target="_blank"
            rel="noopener"
          >
            <FileText className="size-4" aria-hidden="true" /> {signed ? "Open PDF" : "Preview PDF"}
          </ButtonLink>
        }
      />
      {signed && (
        <p className="flex items-center gap-2">
          <Chip tone="healthy">Signed</Chip>
          <span className="text-small text-ink-500">
            {when(signed.at)} by {signed.by}
          </span>
        </p>
      )}
      <ClinicalPaperView
        clinical={paper.clinical}
        sections={
          editing
            ? paper.sections.map((s) => (s.key === editing.key ? { ...s, body: "" } : s))
            : paper.sections
        }
        tables={tables}
        onEdit={
          editable
            ? (key) =>
                setEditing({ key, text: paper.sections.find((s) => s.key === key)?.body ?? "" })
            : undefined
        }
        appendix={progress && <GoalProgressSection table={progress} />}
      />
    </div>
  );
}
