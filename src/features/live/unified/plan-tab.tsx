"use client";

import {
  CalendarPlus,
  ExternalLink,
  FileText,
  GitBranch,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateInput } from "@/components/ui/date-picker";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { planPaper } from "@/lib/live/plan-paper";
import { cn } from "@/lib/cn";
import {
  actionOwners,
  areaOf,
  deliveredByOptions,
  gasFromScores,
  gasLevels,
  homeProgramOptions,
  interventionGroups,
  intervals,
  ratedCopm,
  intervalText,
  sessionDates,
  weekdays,
  type IntervalName,
} from "@/lib/live/ot-flow";
import { stateTone, type GoalDto, type PlanFullDto } from "@/lib/live/tplan";
import { useOnline } from "@/lib/live/outbox";
import { todayInput } from "@/lib/live/time";
import { dayOnly, when } from "../ops-bits";
import {
  AddPill,
  Lab,
  Pills,
  Required,
  SaveText,
  Scale,
  Tick,
  UCard,
  alertNote,
  goodNote,
  note,
} from "./bits";
import { useUnified } from "./context";
import { ActionsVisual, GoalVisual, PlanSnapshot, SessionLine } from "./plan-visual";
import { PaperView } from "./report-document";

const timeframes = ["4 weeks", "6 weeks", "8 weeks", "12 weeks"] as const;
const lengths = [30, 45, 60, 90] as const;
const gasKey = (v: number) => String(v) as keyof GoalDto["gas"];
const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));

const isDraft = (p: PlanFullDto) =>
  ["Not Started", "Draft", "Pending Review", "Ready for Approval"].includes(p.state);

/** The schedule the therapist typed: dates from the start, and a review a week after the last. */
export function schedule(p: PlanFullDto) {
  const every = intervals[p.ot.interval as IntervalName] ?? 7;
  const days = p.ot.interval === "Weekly" ? (p.ot.days ?? []) : [];
  const dates =
    p.startDate && p.ot.sessions ? sessionDates(p.startDate, p.ot.sessions, every, days) : [];
  const last = dates.at(-1);
  const review = last ? (sessionDates(last, 2, 7)[1] ?? "") : "";
  return { dates, review, every };
}

/** A goal as the plan's goal action takes it, with some fields changed. */
function goalBody(g: GoalDto, change: Partial<Record<string, string>>) {
  return {
    type: "goal",
    goal: {
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category,
      ownership: g.ownership,
      priority: g.priority,
      horizon: g.horizon,
      horizonReason: g.horizonReason,
      type: g.type,
      direction: g.direction,
      baseline: g.baseline,
      target: g.target,
      unit: g.unit,
      instrument: g.instrument,
      context: g.context,
      reviewFrequency: g.reviewFrequency,
      targetDate: g.targetDate,
      baselineAlternative: g.baseline ? "" : "Rated at the first session",
      ...change,
    },
  };
}

/** The plan's buttons keep the Navy rail green in every theme (globals.css, data-plan-green). */
export function PlanTab() {
  return (
    <div data-plan-green>
      <PlanBody />
    </div>
  );
}

function PlanBody() {
  const { a, plan, planLoading, reload, go } = useUnified();
  const [busy, setBusy] = useState(false);
  if (!a.signed)
    return (
      <p className={note}>
        Sign the assessment report first. The treatment plan builds on its findings.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("report", "rp-sign")}
        >
          Go to the report
        </button>
      </p>
    );
  if (a.planId && (planLoading || !plan))
    return (
      <div className="h-64 animate-pulse rounded-card bg-sunken" aria-label="Loading the plan" />
    );
  if (!plan)
    return (
      <UCard
        title="Start the treatment plan"
        sub="A draft plan, built from this assessment. Nothing is active until you and the patient agree it and you sign."
      >
        <Button
          // A signed report is locked (canEdit is false), but its therapist still starts the plan.
          disabled={busy || !(a.canEdit || a.canReopen)}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/api/care/plans", { body: { clientId: a.clientId, needId: a.needId } });
              toast("Draft plan started");
              reload();
            } catch (e) {
              toast("Couldn't start the plan", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            }
            setBusy(false);
          }}
        >
          <Plus className="size-4" aria-hidden="true" /> Start the plan
        </Button>
      </UCard>
    );
  return isDraft(plan) ? <PlanEditor p={plan} /> : <PlanSummary p={plan} />;
}

/** The plan as the finished document, in the report's paper layout. */
function PlanPaper({ p }: { p: PlanFullDto }) {
  const { a } = useUnified();
  const paper = planPaper(p, a.profile.dateOfBirth);
  const cell = "border border-ink-700 px-1.5 py-1 align-top";
  const goals =
    paper.goals.length > 0 ? (
      <div className="flex flex-col gap-4">
        {paper.goals.map((g) => (
          <table key={g.n} className="w-full border-collapse text-small">
            <thead>
              <tr>
                <th colSpan={2} className={cn(cell, "bg-sunken text-left font-semibold")}>
                  Goal {g.n}: {g.title}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={cn(cell, "w-1/4 text-left font-normal")}>
                  Goal
                </th>
                <td className={cn(cell, "font-semibold")}>{g.description}</td>
              </tr>
              {g.change && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Baseline and target
                  </th>
                  <td className={cn(cell, "font-semibold")}>{g.change}</td>
                </tr>
              )}
              {g.timeframe && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Timeframe
                  </th>
                  <td className={cn(cell, "font-semibold")}>Within {g.timeframe}</td>
                </tr>
              )}
              {g.levels.length > 0 && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Goal attainment levels
                  </th>
                  <td className={cn(cell, "font-semibold")}>
                    {g.levels.map((l) => (
                      <span key={l.level} className="block">
                        <span className="inline-block w-8 tabular-nums">{l.level}</span> {l.text}
                      </span>
                    ))}
                  </td>
                </tr>
              )}
              <tr>
                <th scope="row" className={cn(cell, "text-left font-normal")}>
                  Interventions
                </th>
                <td className={cn(cell, "font-semibold")}>
                  {g.interventions.join(", ") || (
                    <span className="font-normal text-over">Choose the interventions</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>
    ) : undefined;
  return (
    <PaperView paper={paper} tables={goals ? { goals } : {}}>
      {p.signed && (
        <div className="mt-10">
          <Signature
            name={p.signed.by}
            role={p.discipline}
            when={when(p.signed.at)}
            label="Plan signed"
          />
        </div>
      )}
    </PaperView>
  );
}

/**
 * The plan opens as a visual summary. The report (the plan as a finished document) is one tap
 * away, so the screen shows the plan itself, not paperwork, by default.
 */
function PlanHead({
  p,
  report,
  onReport,
  editing,
  onEdit,
  editLabel = "Edit actions",
  onRevise,
}: {
  p: PlanFullDto;
  report: boolean;
  onReport: () => void;
  editing?: boolean;
  onEdit?: () => void;
  editLabel?: string;
  onRevise?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex flex-wrap items-center gap-2 text-small text-ink-700">
        <span className="font-mono">{p.ref}</span> v{p.version}
        <Tag tone={stateTone[p.state]}>{p.state}</Tag>
        <span>
          {report
            ? "The plan as a document."
            : isDraft(p)
              ? "Everything here saves as you go. Red shows what is still to set."
              : "The signed plan."}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {onEdit && !report && (
          <Button size="sm" variant={editing ? "secondary" : "primary"} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden="true" />{" "}
            {editing ? "Done editing" : editLabel}
          </Button>
        )}
        {onRevise && !report && (
          <Button size="sm" variant="secondary" onClick={onRevise}>
            <GitBranch className="size-3.5" aria-hidden="true" /> Revise plan
          </Button>
        )}
        <Button size="sm" variant={report ? "primary" : "secondary"} onClick={onReport}>
          {report ? (
            <>
              <LayoutGrid className="size-3.5" aria-hidden="true" /> Back to plan
            </>
          ) : (
            <>
              <FileText className="size-3.5" aria-hidden="true" /> View report
            </>
          )}
        </Button>
        <ButtonLink
          size="sm"
          variant="secondary"
          href={`/api/care/plans/${p.id}/pdf?layout=paper`}
          target="_blank"
          rel="noopener"
        >
          <FileText className="size-3.5" aria-hidden="true" />
          {p.signed ? "Open PDF" : "Preview PDF"}
          <ExternalLink className="size-3" aria-hidden="true" />
        </ButtonLink>
        <ButtonLink size="sm" variant="ghost" href={`/therapist/plans/${p.id}`}>
          Full plan <ExternalLink className="size-3" aria-hidden="true" />
        </ButtonLink>
      </div>
    </div>
  );
}

/** Starts a new draft version of a signed plan; the signed one stays current until it is signed. */
function ReviseDialog({ onClose }: { onClose: () => void }) {
  const { planAct, reload } = useUnified();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      title="Revise this plan?"
      confirmLabel="Start new version"
      busy={busy}
      onClose={onClose}
      onConfirm={async () => {
        if (reason.trim().length < 5) {
          toast("Say why the plan is changing", {
            tone: "error",
            detail: "A few words is enough.",
          });
          return;
        }
        setBusy(true);
        const r = await planAct({ type: "revise", reason: reason.trim() }, "New version drafted");
        setBusy(false);
        if (r) {
          reload();
          onClose();
        }
      }}
    >
      <p className="text-small text-ink-700">
        A signed plan isn&apos;t edited directly. This makes a new draft you can change, add goals
        to and sign again. The signed version stays current until then.
      </p>
      <label className="mt-3 block text-small font-semibold text-ink-900">
        Why is it changing?
        <input
          className={cn(inputClass, "mt-1 font-normal")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="For example: new goal after the review"
        />
      </label>
    </ConfirmDialog>
  );
}

/** What the plan says it is for, before the goals. */
function WhyCard({
  text,
  onSave,
}: {
  text: string;
  /** Present while the plan is a draft; a signed plan just shows the words. */
  onSave?: (next: string) => void;
}) {
  if (!onSave && !text) return null;
  return (
    <UCard
      title="Why this plan"
      sub={onSave ? "From your clinical interpretation. Edit it for the plan." : undefined}
    >
      {onSave ? (
        <SaveText label="Plan rationale" rows={3} value={text} onSave={onSave} />
      ) : (
        <p className="text-body text-ink-900">{text}</p>
      )}
    </UCard>
  );
}

/* ------------------------------------------------------------------ draft */

function PlanEditor({ p }: { p: PlanFullDto }) {
  const { a, f, planAct } = useUnified();
  const first = a.participant.split(" ")[0] ?? a.participant;
  const live = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const copm = ratedCopm(f).filter((r) => !live.some((g) => g.title === r.activity));
  const { dates, review } = schedule(p);
  const [own, setOwn] = useState("");
  const [signing, setSigning] = useState(false);
  // The plan itself shows first; the report (the plan as a document) is one tap away.
  const [report, setReport] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const header = (change: Record<string, unknown>) => {
    const next = {
      type: "header",
      planType: "Initial",
      rationale: p.rationale || f.interpretation,
      priorities: p.priorities,
      setting: f.visitType === "Telehealth" ? "Telehealth" : "Home",
      startDate: p.startDate,
      reviewDate: p.reviewDate,
      expectedEnd: p.expectedEnd,
      informed: p.informed,
      informedNotes: p.informedNotes,
      riskAcknowledged: p.riskAcknowledged,
      frequency: p.frequency,
      duration: p.duration,
      noAssessmentReason: p.noAssessmentReason,
      ...change,
    };
    return planAct(next, "Saved");
  };

  const addGoal = async (title: string, baseline: number | null, importance: number | null) => {
    const id = crypto.randomUUID();
    const target = baseline === null ? null : Math.min(10, baseline + 3);
    const area = areaOf[title] ?? "";
    const ok = await planAct(
      {
        type: "goal",
        goal: {
          id,
          title: title.slice(0, 120),
          description:
            baseline === null
              ? `${first} will improve their ${title.toLowerCase()}.`
              : `${first} will rate their performance in ${title.toLowerCase()} at ${target}/10, from ${baseline}/10 now.`,
          category: /self/i.test(area) ? "Self-care" : "Participation",
          ownership: "Shared decision",
          priority: (importance ?? 5) >= 8 ? "High" : (importance ?? 5) >= 5 ? "Medium" : "Low",
          horizon: "Short-term",
          horizonReason: "",
          type: "Numeric",
          direction: "Increase",
          baseline: baseline === null ? "" : String(baseline),
          target: target === null ? "" : String(target),
          unit: "/10",
          instrument: "COPM",
          context: "",
          reviewFrequency: "Every 4 sessions",
          targetDate: "",
          baselineAlternative: baseline === null ? "Rated at the first session" : "",
        },
      },
      "Goal added",
    );
    if (!ok) return;
    await planAct(
      {
        type: "goal-gas",
        goalId: id,
        gas: gasFromScores(baseline, target),
        timeframe: "6 weeks",
      },
      "Goal attainment levels drafted",
    );
    // A new goal opens straight away, so its words can be set.
    setOpenId(id);
  };

  // Signing books the sessions too; the message says how many, and which dates still need a time.
  const signAndBook = async () => {
    const r = await planAct({ type: "sign" }, "Saved");
    if (!r) return false;
    const booked = Array.isArray(r.booked) ? r.booked.length : 0;
    const skipped = Array.isArray(r.skipped) ? r.skipped.length : 0;
    const problem = typeof r.bookingNote === "string" ? r.bookingNote : "";
    toast(
      booked
        ? `Plan signed · ${booked} session${booked === 1 ? "" : "s"} booked`
        : "Plan signed and active",
      {
        tone: problem || skipped ? "warning" : "success",
        detail: problem
          ? `The sessions weren't booked: ${problem}`
          : skipped
            ? `${skipped} date${skipped === 1 ? "" : "s"} clashed and still need a time. Book them under Sessions.`
            : undefined,
      },
    );
    return true;
  };

  const sign = async () => {
    setSigning(true);
    // The plan's own rules decide; this only sends what the tab already shows.
    const ok =
      (await header({
        rationale: p.rationale || f.interpretation,
        reviewDate: p.reviewDate || review,
        expectedEnd: dates.at(-1) ?? p.expectedEnd,
        frequency: p.ot.interval
          ? `${intervalText(p.ot.interval, p.ot.days)}, ${p.ot.sessions ?? 0} sessions`
          : p.frequency,
        duration: p.ot.minutes ? `${p.ot.minutes} minutes` : p.duration,
      })) &&
      (p.state === "Ready for Approval" ||
        (await planAct({ type: "move", to: "Ready for Approval", reason: "" }, "Plan checked"))) &&
      (await signAndBook());
    setSigning(false);
    return ok;
  };

  const coSign = p.blockers.some((b) => b.startsWith("Send for Clinical Lead"));
  const online = useOnline();
  const local = [
    !live.length && "Add at least one goal",
    !p.ot.sessions && "Type the number of sessions",
    !p.ot.interval && "Choose how often",
    p.ot.interval === "Weekly" && !p.ot.days?.length && "Choose the day of the week",
    !p.ot.time && "Choose the session time",
    p.startDate === todayInput() &&
      p.ot.time &&
      p.ot.time <= new Date().toTimeString().slice(0, 5) &&
      "Choose a later time or date: the first session has already started",
    !p.startDate && "Choose the first session date",
    p.informed !== "Agreed" && `Record that ${first} agrees to the plan`,
    a.profile.precautions && !p.riskAcknowledged && "Acknowledge the precautions",
  ].filter((x): x is string => Boolean(x));

  return (
    <div className="flex flex-col gap-4">
      <PlanHead p={p} report={report} onReport={() => setReport((r) => !r)} />
      {report ? (
        <PlanPaper p={p} />
      ) : (
        <>
          <PlanSnapshot p={p} review={review} live={live} />
          <WhyCard
            text={p.rationale || f.interpretation}
            onSave={(t) => {
              void header({ rationale: t });
            }}
          />

          <UCard
            id="pl-goals"
            title={
              <>
                Goals
                <Required />
              </>
            }
            sub="Set with the patient. Open a goal to change its words, target, levels and interventions."
          >
            {copm.length > 0 && (
              <div className="mb-4">
                <Lab>From the COPM priorities</Lab>
                <div className="flex flex-wrap gap-2">
                  {copm.map((r) => (
                    <AddPill
                      key={r.activity}
                      onClick={() => addGoal(r.activity, r.performance, r.importance)}
                    >
                      <Plus className="size-3" aria-hidden="true" /> {r.activity} ({r.performance}
                      /10)
                    </AddPill>
                  ))}
                </div>
              </div>
            )}
            {live.length > 0 ? (
              <div className="flex flex-col gap-4">
                {live.map((g, i) => (
                  <GoalVisual
                    key={g.id}
                    g={g}
                    n={i + 1}
                    editable
                    open={openId === g.id}
                    onToggle={() => setOpenId((x) => (x === g.id ? null : g.id))}
                    onRemove={() => {
                      void planAct({ type: "goal-remove", goalId: g.id }, "Goal removed");
                    }}
                    interventions={p.interventions
                      .filter((x) => x.goalIds.includes(g.id))
                      .map((x) => x.name)}
                  >
                    <GoalEditor p={p} g={g} />
                  </GoalVisual>
                ))}
              </div>
            ) : (
              <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-center text-small text-ink-500">
                No goals yet. Pick one from the patient&apos;s priorities above, or write your own
                below.
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <input
                className={inputClass}
                aria-label="Your own goal"
                placeholder="Or write your own goal"
                value={own}
                onChange={(e) => setOwn(e.target.value)}
              />
              <Button
                variant="secondary"
                disabled={own.trim().length < 3}
                onClick={async () => {
                  await addGoal(own.trim(), null, null);
                  setOwn("");
                }}
              >
                Add goal
              </Button>
            </div>
          </UCard>

          <UCard
            id="pl-sessions"
            title={
              <>
                Sessions
                <Required />
              </>
            }
            sub="How many sessions, how often, and when. Signing the plan books them all."
          >
            {dates.length > 0 && (
              <div className="mb-5">
                <SessionLine dates={dates} booked={p.booked} review={review} />
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <Lab>Number of sessions</Lab>
                <SaveText
                  single
                  type="number"
                  label="Number of sessions"
                  value={p.ot.sessions ? String(p.ot.sessions) : ""}
                  placeholder="For example 6"
                  onSave={(t) => {
                    const n = Math.round(Number(t));
                    planAct(
                      { type: "ot-plan", sessions: t.trim() && n >= 1 && n <= 60 ? n : null },
                      "Saved",
                    );
                  }}
                />
              </div>
              <div>
                <Lab>First session</Lab>
                <DateInput
                  aria-label="First session"
                  value={p.startDate}
                  min={todayInput()}
                  onChange={(e) => {
                    const start = e.target.value;
                    // A later start moves an earlier review date along with it (a week after
                    // the last session), so the change isn't refused.
                    const moved =
                      p.reviewDate && start && p.reviewDate < start
                        ? { reviewDate: schedule({ ...p, startDate: start }).review || start }
                        : {};
                    void header({ startDate: start, ...moved });
                  }}
                />
              </div>
              <div>
                <Lab>Time</Lab>
                <input
                  type="time"
                  className={inputClass}
                  aria-label="Session time"
                  step={900}
                  value={p.ot.time ?? ""}
                  onChange={(e) => planAct({ type: "ot-plan", time: e.target.value }, "Saved")}
                />
              </div>
            </div>
            <Lab>How often</Lab>
            <Pills
              label="How often"
              options={Object.keys(intervals)}
              value={p.ot.interval}
              onChange={(v) => planAct({ type: "ot-plan", interval: v as string }, "Saved")}
            />
            {p.ot.interval === "Weekly" && (
              <>
                <Lab>Which day</Lab>
                <Pills
                  label="Which day"
                  options={weekdays.map(([, name]) => name)}
                  value={weekdays.find(([n]) => p.ot.days?.[0] === n)?.[1] ?? ""}
                  onChange={(v) => {
                    const day = weekdays.find(([, name]) => name === v)?.[0];
                    planAct({ type: "ot-plan", days: day === undefined ? [] : [day] }, "Saved");
                  }}
                />
                <p className="mt-1 text-caption text-ink-500">
                  Every session is on this day each week, from the first session date on.
                </p>
              </>
            )}
            <Lab>Session length</Lab>
            <Pills
              label="Session length"
              options={lengths.map((m) => `${m} minutes`)}
              value={p.ot.minutes ? `${p.ot.minutes} minutes` : ""}
              onChange={(v) =>
                planAct(
                  { type: "ot-plan", minutes: v ? Number(String(v).split(" ")[0]) : null },
                  "Saved",
                )
              }
            />
            <Lab>Delivered by</Lab>
            <Pills
              multi
              label="Delivered by"
              options={deliveredByOptions}
              value={p.ot.deliveredBy}
              onChange={(v) => planAct({ type: "ot-plan", deliveredBy: v as string[] }, "Saved")}
            />
          </UCard>

          <ActionsCard p={p} />
        </>
      )}

      <UCard id="pl-agree" title="Agreement">
        <Tick
          on={p.informed === "Agreed"}
          onChange={(v) => header({ informed: v ? "Agreed" : "Pending" })}
        >
          {first} agrees to this plan, its goals and the number of sessions
        </Tick>
        {a.profile.precautions && (
          <Tick on={p.riskAcknowledged} onChange={(v) => header({ riskAcknowledged: v })}>
            I have considered the precautions: {a.profile.precautions}
          </Tick>
        )}
      </UCard>

      <UCard id="pl-sign" title="Sign the plan">
        {local.length > 0 ? (
          <ul className="mb-3 flex flex-col gap-1 text-small text-ink-900">
            {local.map((x) => (
              <li key={x} className="flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-watch-dot" /> {x}
              </li>
            ))}
          </ul>
        ) : (
          p.blockers.filter((b) => !b.startsWith("Send for Clinical Lead")).length > 0 && (
            <ul className="mb-3 flex flex-col gap-1 text-small text-ink-900">
              {p.blockers.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )
        )}
        {coSign && (
          <p className={cn(alertNote, "mb-3")}>
            This plan needs a Clinical Lead review before it&apos;s signed.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() =>
                planAct({ type: "move", to: "Pending Review", reason: "" }, "Sent for review")
              }
            >
              Send for review
            </button>
          </p>
        )}
        <div className="flex items-center justify-end gap-3">
          {local.length > 0 ? (
            <span className="text-caption text-ink-500">Finish the items above to sign.</span>
          ) : (
            !online && (
              <span className="text-caption text-ink-500">
                Waiting for a connection to sign: signing checks the plan and books the sessions.
              </span>
            )
          )}
          <Button
            disabled={
              local.length > 0 || signing || !online || (coSign && p.state !== "Ready for Approval")
            }
            onClick={sign}
          >
            {p.ot.sessions ? "Sign plan and book sessions" : "Sign plan"}
          </Button>
        </div>
      </UCard>
    </div>
  );
}

/** Everything about one goal that the therapist can change while the plan is a draft. */
function GoalEditor({ p, g }: { p: PlanFullDto; g: GoalDto }) {
  const { planAct } = useUnified();
  const draft = isDraft(p);
  const mine = p.interventions.filter((i) => i.goalIds.includes(g.id));
  const toggle = async (name: string) => {
    const existing = p.interventions.find((i) => i.name === name);
    if (existing && existing.goalIds.includes(g.id)) {
      const rest = existing.goalIds.filter((id) => id !== g.id);
      if (!rest.length)
        return planAct({ type: "intervention-remove", id: existing.id }, "Intervention removed");
      return planAct(
        { type: "intervention", intervention: { ...existing, goalIds: rest } },
        "Saved",
      );
    }
    if (existing)
      return planAct(
        {
          type: "intervention",
          intervention: { ...existing, goalIds: [...existing.goalIds, g.id] },
        },
        "Saved",
      );
    return planAct(
      {
        type: "intervention",
        intervention: {
          name,
          goalIds: [g.id],
          rationale: "",
          mode: p.setting === "Telehealth" ? "Telehealth" : "In person",
          sessionsPerWeek: 1,
          minutes: p.ot.minutes ?? 60,
          weeks: 6,
          dosage: {
            sets: "",
            reps: "",
            distance: "",
            time: "",
            resistance: "",
            assistance: "",
            prompts: "",
          },
          home: null,
          precautions: "",
          stopCriteria: "",
          status: "Planned",
        },
      },
      "Intervention added",
    );
  };
  return (
    <div>
      <Lab>Goal</Lab>
      <SaveText
        single
        label={`Goal title ${g.title}`}
        value={g.title}
        disabled={!draft}
        onSave={(t) => {
          if (t.trim().length >= 3)
            void planAct(goalBody(g, { title: t.trim().slice(0, 120) }), "Saved");
        }}
      />
      <Lab>In words</Lab>
      <SaveText
        label={`Goal description ${g.title}`}
        rows={2}
        value={g.description}
        disabled={!draft}
        onSave={(t) => {
          if (t.trim()) void planAct(goalBody(g, { description: t.trim() }), "Saved");
        }}
      />
      <Lab>Priority</Lab>
      <Pills
        label="Priority"
        options={["High", "Medium", "Low"]}
        value={g.priority}
        disabled={!draft}
        onChange={(v) => {
          if (v) void planAct(goalBody(g, { priority: v as string }), "Saved");
        }}
      />
      {g.unit === "/10" && (
        <div className="mt-4 grid items-center gap-2 md:grid-cols-[140px_1fr]">
          <span className="text-caption text-ink-700">Where they are now</span>
          <Scale
            label={`${g.title} baseline`}
            values={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
            value={g.baseline ? Number(g.baseline) : null}
            disabled={!draft}
            onChange={async (v) => {
              if (v === null) return;
              const tgt = g.target ? Number(g.target) : null;
              if (await planAct(goalBody(g, { baseline: String(v) }), "Saved"))
                await planAct(
                  {
                    type: "goal-gas",
                    goalId: g.id,
                    gas: gasFromScores(v, tgt),
                    timeframe: g.timeframe,
                  },
                  "Goal attainment levels updated",
                );
            }}
          />
          <span className="text-caption text-ink-700">Target (baseline {g.baseline || "–"})</span>
          <Scale
            label={`${g.title} target`}
            values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
            value={g.target ? Number(g.target) : null}
            disabled={!draft}
            onChange={async (v) => {
              if (v === null) return;
              const base = g.baseline ? Number(g.baseline) : null;
              if (await planAct(goalBody(g, { target: String(v) }), "Target saved"))
                await planAct(
                  {
                    type: "goal-gas",
                    goalId: g.id,
                    gas: gasFromScores(base, v),
                    timeframe: g.timeframe,
                  },
                  "Goal attainment levels updated",
                );
            }}
          />
        </div>
      )}
      <Lab>Timeframe</Lab>
      <Pills
        label="Timeframe"
        options={timeframes}
        value={g.timeframe}
        disabled={!draft}
        onChange={(v) =>
          planAct({ type: "goal-gas", goalId: g.id, gas: g.gas, timeframe: v as string }, "Saved")
        }
      />
      <Lab aside="what each level looks like">Goal attainment levels</Lab>
      <div className="flex flex-col gap-1.5">
        {[...gasLevels].reverse().map((v) => (
          <div key={v} className="grid items-center gap-2 md:grid-cols-[48px_1fr]">
            <span
              className={cn(
                "text-small font-semibold tabular-nums",
                v === 0 ? "text-accent" : "text-ink-700",
              )}
            >
              {gasLabel(v)}
            </span>
            <SaveText
              single
              label={`Goal attainment level ${gasLabel(v)}`}
              value={g.gas[gasKey(v)]}
              disabled={!draft}
              placeholder={v === 0 ? "Expected outcome" : ""}
              onSave={(t) =>
                planAct(
                  {
                    type: "goal-gas",
                    goalId: g.id,
                    gas: { ...g.gas, [gasKey(v)]: t },
                    timeframe: g.timeframe,
                  },
                  "Saved",
                )
              }
            />
          </div>
        ))}
      </div>
      <Lab>Interventions (optional)</Lab>
      {draft ? (
        <div className="flex flex-col gap-2">
          {Object.entries(interventionGroups).map(([group, list]) => (
            <div key={group}>
              <p className="mb-1 text-caption text-ink-500">{group}</p>
              <Pills
                multi
                label={group}
                options={list}
                value={mine.map((x) => x.name)}
                onChange={(next) => {
                  const now = next as string[];
                  const changed = list.find(
                    (x) => now.includes(x) !== mine.some((m) => m.name === x),
                  );
                  if (changed) void toggle(changed);
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-small text-ink-900">{mine.map((x) => x.name).join(", ") || "None"}</p>
      )}
    </div>
  );
}

function ActionsCard({ p }: { p: PlanFullDto }) {
  const { planAct } = useUnified();
  const [text, setText] = useState("");
  const [owner, setOwner] = useState("");
  const [own, setOwn] = useState("");
  return (
    <UCard title="Actions and home program" sub="Stays editable after signing.">
      {p.ot.actions.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {p.ot.actions.map((x) => (
            <li
              key={x.id}
              className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-small"
            >
              <span>
                {x.text} <span className="text-ink-500">· {x.owner || "Not assigned"}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${x.text}`}
                onClick={() =>
                  planAct(
                    { type: "ot-plan", actions: p.ot.actions.filter((y) => y.id !== x.id) },
                    "Action removed",
                  )
                }
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <input
        className={inputClass}
        aria-label="New action"
        placeholder="An action, for example: Ask the GP to review blood pressure"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Pills
          label="Who"
          options={actionOwners}
          value={owner}
          onChange={(v) => setOwner(v as string)}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={text.trim().length < 2}
          onClick={async () => {
            if (
              await planAct(
                {
                  type: "ot-plan",
                  actions: [...p.ot.actions, { id: crypto.randomUUID(), text: text.trim(), owner }],
                },
                "Action added",
              )
            ) {
              setText("");
              setOwner("");
            }
          }}
        >
          Add action
        </Button>
      </div>
      <Lab>Home program</Lab>
      <Pills
        multi
        label="Home program"
        options={[...new Set([...homeProgramOptions, ...p.ot.homeProgram])]}
        value={p.ot.homeProgram}
        onChange={(v) => planAct({ type: "ot-plan", homeProgram: v as string[] }, "Saved")}
      />
      <div className="mt-2 flex gap-2">
        <input
          className={inputClass}
          aria-label="Your own home activity"
          placeholder="Add your own"
          value={own}
          onChange={(e) => setOwn(e.target.value)}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={!own.trim()}
          onClick={async () => {
            if (
              await planAct(
                { type: "ot-plan", homeProgram: [...p.ot.homeProgram, own.trim()] },
                "Added",
              )
            )
              setOwn("");
          }}
        >
          Add
        </Button>
      </div>
      <Lab>Notes</Lab>
      <SaveText
        label="Plan notes"
        rows={3}
        value={p.ot.notes}
        onSave={(t) => planAct({ type: "ot-plan", notes: t }, "Saved")}
      />
    </UCard>
  );
}

/* ------------------------------------------------------------------ signed */

function PlanSummary({ p }: { p: PlanFullDto }) {
  const { planAct, go, sessions } = useUnified();
  const { dates, review } = schedule(p);
  const live = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const left = Math.max(0, (p.ot.sessions ?? 0) - p.booked);
  const [start, setStart] = useState(() => dates.find((d) => d >= todayInput()) ?? todayInput());
  const [time, setTime] = useState(p.ot.time || "10:00");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ booked: number; skipped: string[] } | null>(null);
  // Actions and the home program stay editable after signing; goals change by revising the plan.
  const [editing, setEditing] = useState(false);
  const [report, setReport] = useState(false);
  const [revising, setRevising] = useState(false);
  const bookable = ["Active", "Under Review"].includes(p.state);
  const revisable = p.canEdit && ["Active", "Under Review", "Paused"].includes(p.state);
  return (
    <div className="flex flex-col gap-4">
      <PlanHead
        p={p}
        report={report}
        onReport={() => setReport((r) => !r)}
        editing={editing}
        onEdit={() => setEditing((e) => !e)}
        editLabel="Edit actions"
        onRevise={revisable ? () => setRevising(true) : undefined}
      />
      {report ? (
        <PlanPaper p={p} />
      ) : (
        <>
          <UCard
            id="pl-book"
            title="Book the sessions"
            sub={`${p.ot.sessions ?? 0} planned · ${p.booked} booked${p.ot.interval ? ` · ${p.ot.interval.toLowerCase()}` : ""}${p.ot.minutes ? ` · ${p.ot.minutes} minutes` : ""}`}
          >
            {left > 0 && bookable ? (
              <>
                <div className="grid gap-3 md:grid-cols-[1fr_160px_auto] md:items-end">
                  <div>
                    <Lab>First session</Lab>
                    <DateInput
                      aria-label="First session date"
                      value={start}
                      min={todayInput()}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </div>
                  <div>
                    <Lab>Time</Lab>
                    <input
                      type="time"
                      className={inputClass}
                      aria-label="Start time"
                      value={time}
                      step={900}
                      onChange={(e) => setTime(e.target.value)}
                    />
                  </div>
                  <Button
                    disabled={busy || !start || !time}
                    onClick={async () => {
                      setBusy(true);
                      const r = await planAct(
                        { type: "book-sessions", start, time },
                        "Sessions booked",
                      );
                      setBusy(false);
                      if (r)
                        setResult({
                          booked: Array.isArray(r.booked) ? r.booked.length : 0,
                          skipped: Array.isArray(r.skipped) ? (r.skipped as string[]) : [],
                        });
                    }}
                  >
                    <CalendarPlus className="size-4" aria-hidden="true" /> Book {left} session
                    {left === 1 ? "" : "s"}
                  </Button>
                </div>
                <p className="mt-2 text-caption text-ink-500">
                  {p.ot.interval === "Weekly" && p.ot.days?.length
                    ? `${intervalText(p.ot.interval, p.ot.days)} at the same time`
                    : `Same day and time ${p.ot.interval.toLowerCase() || "each week"}`}
                  ; where you&apos;re busy, the nearest free time. Clashes are never double-booked.
                </p>
              </>
            ) : (
              <p className={goodNote}>
                {left === 0
                  ? "All planned sessions are booked."
                  : "Booking opens once the plan is active."}{" "}
                <button
                  type="button"
                  className="cursor-pointer font-semibold text-accent hover:underline"
                  onClick={() => go("sessions")}
                >
                  See sessions ({sessions.length})
                </button>
              </p>
            )}
            {result && result.skipped.length > 0 && (
              <p className={cn(alertNote, "mt-3")}>
                {result.skipped.length} session{result.skipped.length === 1 ? "" : "s"}{" "}
                couldn&apos;t be placed near {result.skipped.map((d) => dayOnly(d)).join(", ")}.
                Book {result.skipped.length === 1 ? "it" : "them"} from the Schedule.
              </p>
            )}
          </UCard>
          <PlanSnapshot p={p} review={review} live={live} />
          <WhyCard text={p.rationale} />
          <UCard
            id="pl-goals"
            title="Goals"
            sub={
              revisable
                ? "To add or change a goal, revise the plan. That starts a new version you sign again."
                : undefined
            }
            action={
              revisable ? (
                <Button size="sm" variant="secondary" onClick={() => setRevising(true)}>
                  <Plus className="size-3.5" aria-hidden="true" /> Add or change goals
                </Button>
              ) : undefined
            }
          >
            {live.length > 0 ? (
              <div className="flex flex-col gap-4">
                {live.map((g, i) => (
                  <GoalVisual
                    key={g.id}
                    g={g}
                    n={i + 1}
                    editable={false}
                    open={false}
                    onToggle={() => undefined}
                    onRemove={() => undefined}
                    interventions={p.interventions
                      .filter((x) => x.goalIds.includes(g.id))
                      .map((x) => x.name)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-small text-ink-500">This plan has no goals.</p>
            )}
          </UCard>
          {dates.length > 0 && (
            <UCard title="Sessions" sub="Booked sessions are filled in.">
              <SessionLine dates={dates} booked={p.booked} review={review} />
            </UCard>
          )}
          {editing ? (
            <ActionsCard p={p} />
          ) : (
            <UCard title="Actions and home program" sub="Stays editable after signing.">
              <ActionsVisual p={p} />
            </UCard>
          )}
        </>
      )}
      {revising && <ReviseDialog onClose={() => setRevising(false)} />}
    </div>
  );
}
