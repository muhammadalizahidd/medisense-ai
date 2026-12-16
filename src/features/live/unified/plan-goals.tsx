"use client";

import { Check, Lock, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  bankOf,
  gasFromScores,
  gasLevels,
  goalsId,
  interventionGroups,
  itemById,
  ratedCopm,
  isScore,
} from "@/lib/live/ot-flow";
import type { GoalDto, PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { AddPill, Chip, Lab, Pills, SaveText, fieldHeight } from "./bits";
import { useUnified } from "./context";
import { dueDate, dueText, goalBody, goalStanding, planDay, unitText } from "./plan-bits";
import type { PlanDraft } from "./use-plan-draft";

const timeframes = ["4 weeks", "6 weeks", "8 weeks", "12 weeks"];
const ratings = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const gasKey = (v: number) => String(v) as keyof GoalDto["gas"];
const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));

type Suggestion = {
  title: string;
  sub: string;
  quoted: boolean;
  baseline: number | null;
  importance: number | null;
  /** A starred result from the assessment: the goal keeps its number and unit. */
  item?: { id: string; value: string; unit: string; conditions: string };
};

const isNumber = (x: string) => /^-?\d+(\.\d+)?$/.test(x);

/** The sentence a measured goal carries until the therapist rewords it. */
const measuredWords = (first: string, title: string, from: string, to: string, unit: string) =>
  to
    ? `${first} will go from ${from} to ${to} ${unit} in ${title.toLowerCase()}.`
    : `${first} will improve in ${title.toLowerCase()}, from ${from} ${unit} now.`;

/** What the assessment says the goals could be: rated activities, then the patient's own words. */
function useSuggestions(): Suggestion[] {
  const { a, f } = useUnified();
  const scored: Suggestion[] = a.scores
    .filter((s) => isScore(s.score))
    .map((s) => ({
      title: s.instrument,
      sub: `Standardised score: ${s.score.trim()}`,
      quoted: false,
      baseline: Number(s.score),
      importance: null,
      item: { id: `score:${s.id}`, value: s.score.trim(), unit: "points", conditions: s.version },
    }));
  const measured = Object.entries(f.items).flatMap(([id, r]) => {
    const name = itemById[id]?.name;
    if (!name || !r.baseline || !isNumber(r.value.trim())) return [];
    const unit = r.unit.trim() || "points";
    return [
      {
        title: name,
        sub: `Measure: ${r.value} ${unit} · ${r.how.toLowerCase() || "recorded"}`,
        quoted: false,
        baseline: Number(r.value),
        importance: null,
        item: { id, value: r.value.trim(), unit, conditions: r.conditions },
      },
    ];
  });
  const rated = ratedCopm(f).map((r) => ({
    title: r.activity,
    sub: `Measure: ${r.performance} of 10 now${r.importance === null ? "" : ` · importance ${r.importance}/10`}`,
    quoted: false,
    baseline: r.performance,
    importance: r.importance,
  }));
  const words = bankOf(f).copm ? f.answers.c1 : f.answers[goalsId(bankOf(f).id)];
  const own = (Array.isArray(words) ? words : typeof words === "string" ? [words] : [])
    .map((x) => x.trim())
    // A goal's title holds 120 characters; a longer answer is a story, not a goal.
    .filter((x) => x.length >= 3 && x.length <= 120)
    .map((x) => ({
      title: x,
      sub: "Patient priority",
      quoted: true,
      baseline: null,
      importance: null,
    }));
  return [...scored, ...measured, ...rated, ...own];
}

/** A suggestion stays ticked after its goal is reworded, while the title or the words name it. */
const isFrom = (g: GoalDto, s: Suggestion) =>
  s.item
    ? g.sourceItem === s.item.id
    : g.title === s.title || g.description.toLowerCase().includes(s.title.toLowerCase());

/** The goals: suggestions to tick, each goal's fields, and a line for one in the therapist's words. */
export function GoalsFields({ p, draft }: { p: PlanFullDto; draft: PlanDraft }) {
  const { a, planAct } = useUnified();
  const { live, addGoal, addMeasured } = draft;
  const suggestions = useSuggestions();
  const [openId, setOpenId] = useState<string | null>(live[0]?.id ?? null);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<GoalDto | null>(null);
  const add = async (...args: Parameters<typeof addGoal>) => {
    setBusy(true);
    const id = await addGoal(...args);
    if (id) setOpenId(id);
    setBusy(false);
    return Boolean(id);
  };
  return (
    <>
      {suggestions.length > 0 && (
        <>
          <Lab>Suggested from the assessment · tick to use</Lab>
          <div className="grid gap-2 md:grid-cols-2">
            {suggestions.map((s) => {
              const g = live.find((x) => isFrom(x, s));
              return (
                <button
                  key={`${s.quoted}-${s.title}`}
                  type="button"
                  role="checkbox"
                  aria-checked={Boolean(g)}
                  disabled={busy}
                  onClick={() => {
                    if (g) return setRemoving(g);
                    if (!s.item) return void add(s.title, s.baseline, s.importance, s.quoted);
                    setBusy(true);
                    void addMeasured({ title: s.title, ...s.item }).then((id) => {
                      if (id) setOpenId(id);
                      setBusy(false);
                    });
                  }}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-(--radius-field) border px-3.5 py-2.5 text-left transition-colors duration-(--duration-fast) disabled:cursor-wait",
                    g
                      ? "border-accent-fill bg-accent-tint"
                      : "border-border bg-surface hover:border-border-strong hover:bg-sunken",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-4.5 flex-none items-center justify-center rounded-[5px] border",
                      g
                        ? "border-accent-fill bg-accent-fill text-on-accent"
                        : "border-border-strong bg-surface",
                    )}
                  >
                    {g && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-small font-bold text-ink-900">
                      {s.quoted ? `“${s.title}”` : s.title}
                    </span>
                    <span className="block text-caption text-ink-500">{s.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="mt-3 flex flex-col gap-2.5">
        {live.map((g, i) => (
          <GoalRow
            key={g.id}
            p={p}
            g={g}
            n={i + 1}
            open={openId === g.id}
            onToggle={() => setOpenId((x) => (x === g.id ? null : g.id))}
            onRemove={() => setRemoving(g)}
          />
        ))}
        {!live.length && (
          <p className="rounded-(--radius-field) border border-dashed border-border-strong px-4 py-5 text-center text-small text-ink-500">
            No goals yet. {suggestions.length ? "Tick one above, or write" : "Write"} your own
            below.
          </p>
        )}
        <div className="flex gap-2">
          <input
            className={inputClass}
            aria-label="Your own goal"
            placeholder="Or write your own goal"
            maxLength={120}
            value={own}
            onChange={(e) => setOwn(e.target.value)}
          />
          <Button
            variant="soft"
            disabled={own.trim().length < 3 || busy}
            onClick={async () => {
              if (await add(own.trim(), null, null)) setOwn("");
            }}
          >
            Add goal
          </Button>
        </div>
        <p className="rounded-control bg-watch-bg px-3.5 py-2.5 text-small font-semibold text-watch">
          Scope check: goals must fit {a.discipline.toLowerCase()} and the assessment findings.
        </p>
      </div>
      {removing && (
        <ConfirmDialog
          title="Remove this goal?"
          confirmLabel="Remove goal"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            void planAct({ type: "goal-remove", goalId: removing.id }, "Goal removed");
            setRemoving(null);
          }}
        >
          <p className="text-small text-ink-700">
            “{removing.title}” and everything set for it (target, levels and interventions) comes
            off this draft.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** The round "G1" in front of a goal. */
export function GoalNumber({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 flex-none items-center justify-center rounded-full bg-accent-fill text-caption font-bold text-on-accent"
    >
      G{n}
    </span>
  );
}

/** Baseline, latest and target in words, with how far along that is. */
export function GoalMeter({ g, sessions }: { g: GoalDto; sessions: PlanSessionRow[] }) {
  const { label, latest, share } = goalStanding(g, sessions);
  return (
    <>
      <p className="mb-1 text-small font-bold text-ink-900 tabular-nums">
        {g.baseline || "–"} → {latest} → {g.target || "–"} {g.target && unitText(g.unit)}
      </p>
      <div
        role="img"
        aria-label={`${g.title}: ${label.toLowerCase()}, ${Math.round(share * 100)}% of the way to the target`}
        className="h-2 overflow-hidden rounded-full bg-sunken"
      >
        <div className="h-full rounded-full bg-accent-fill" style={{ width: `${share * 100}%` }} />
      </div>
    </>
  );
}

function GoalRow({
  p,
  g,
  n,
  open,
  onToggle,
  onRemove,
}: {
  p: PlanFullDto;
  g: GoalDto;
  n: number;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { f } = useUnified();
  const due = dueText(g, p);
  const importance = ratedCopm(f).find((r) => r.activity === g.title)?.importance;
  return (
    <article
      className={cn(
        "rounded-(--radius-field) border bg-surface px-4",
        open ? "border-accent-fill pt-3.5 pb-4" : "border-border py-2.5",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <GoalNumber n={n} />
        <h3 className="min-w-40 flex-1 text-body font-bold text-ink-900">{g.title}</h3>
        {open ? (
          <Chip>
            {importance ? `Importance ${importance}/10` : `${g.priority || "No"} priority`}
          </Chip>
        ) : (
          <p className="text-small text-ink-500 tabular-nums">
            {g.baseline || "to rate"} →{" "}
            <span className="font-bold text-ink-900">
              {g.target ? `${g.target} ${unitText(g.unit)}` : "no target"}
            </span>
            {due && <span className="ml-3">{due}</span>}
          </p>
        )}
        <Button
          size="sm"
          variant="soft"
          aria-expanded={open}
          aria-label={`${open ? "Close" : "Edit"} goal ${g.title}`}
          onClick={onToggle}
        >
          {open ? "Close" : "Edit"}
        </Button>
      </header>
      {open && <GoalFields p={p} g={g} onRemove={onRemove} />}
    </article>
  );
}

/** Everything about one goal that can change while the plan is a draft. */
function GoalFields({ p, g, onRemove }: { p: PlanFullDto; g: GoalDto; onRemove: () => void }) {
  const { f, planAct } = useUnified();
  const { a } = useUnified();
  const rated = g.unit === "/10";
  const first = a.participant.split(" ")[0] ?? a.participant;
  const locked = Boolean(g.sourceItem);
  // A measured goal keeps its number and unit; only where it is heading changes.
  const setMeasuredTarget = (value: string) => {
    const target = value.trim();
    const auto = measuredWords(first, g.title, g.baseline, g.target, g.unit);
    void planAct(
      goalBody(g, {
        target,
        ...(target && g.baseline
          ? { direction: Number(target) < Number(g.baseline) ? "Decrease" : "Increase" }
          : {}),
        ...(g.description === auto
          ? { description: measuredWords(first, g.title, g.baseline, target, g.unit) }
          : {}),
      }),
      "Saved",
    );
  };
  const fromAssessment = ratedCopm(f).some(
    (r) => r.activity === g.title && String(r.performance) === g.baseline,
  );
  const saveGas = (gas: GoalDto["gas"], timeframe = g.timeframe) =>
    planAct({ type: "goal-gas", goalId: g.id, gas, timeframe }, "Saved");
  // The levels are worded from the two numbers, so they are drafted again when either changes.
  const setNumber = async (key: "baseline" | "target", v: string) => {
    const next = { baseline: g.baseline, target: g.target, [key]: v };
    const n = (x: string) => (x ? Number(x) : null);
    if (await planAct(goalBody(g, { [key]: v }), "Saved"))
      await saveGas(gasFromScores(n(next.baseline), n(next.target)));
  };
  const due = dueDate(g.timeframe, p.startDate, g.targetDate);
  const conditions = g.context.trim().replace(/\.$/, "");
  return (
    <div className="mt-3">
      <div className="grid items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.35fr_1.6fr]">
        <div>
          <Lab aside={fromAssessment || locked ? "from assessment" : undefined}>
            Baseline
            {locked && <Lock className="ml-1 inline size-3" aria-label="Fixed" />}
          </Lab>
          {rated ? (
            <Select
              aria-label={`${g.title}: where they are now, 0 to 10`}
              className={fieldHeight}
              value={g.baseline}
              onChange={(e) => {
                if (e.target.value) void setNumber("baseline", e.target.value);
              }}
            >
              {!g.baseline && <option value="">To rate</option>}
              {ratings.map((n) => (
                <option key={n} value={String(n)}>{`${n} of 10`}</option>
              ))}
            </Select>
          ) : (
            <Fixed>{`${g.baseline || "–"} ${g.unit}`}</Fixed>
          )}
        </div>
        <div>
          <Lab>Target</Lab>
          {rated ? (
            <Select
              aria-label={`${g.title}: target, 1 to 10`}
              className={fieldHeight}
              value={g.target}
              onChange={(e) => {
                if (e.target.value) void setNumber("target", e.target.value);
              }}
            >
              {!g.target && <option value="">Choose</option>}
              {ratings.slice(1).map((n) => (
                <option key={n} value={String(n)}>{`${n} of 10`}</option>
              ))}
            </Select>
          ) : (
            <SaveText
              single
              label={`${g.title}: target in ${g.unit}`}
              placeholder={g.unit}
              value={g.target}
              onSave={setMeasuredTarget}
            />
          )}
        </div>
        <div>
          <Lab aside="optional">Conditions</Lab>
          <SaveText
            single
            label={`${g.title}: conditions`}
            placeholder="Seated, rails fitted"
            value={g.context}
            onSave={(t) => {
              void planAct(goalBody(g, { context: t.trim().slice(0, 300) }), "Saved");
            }}
          />
        </div>
        <div>
          <Lab>By</Lab>
          <Select
            aria-label={`${g.title}: timeframe`}
            className={fieldHeight}
            value={g.timeframe}
            onChange={(e) => {
              if (e.target.value) void saveGas(g.gas, e.target.value);
            }}
          >
            {!g.timeframe && <option value="">{due ? planDay(due) : "Choose"}</option>}
            {[...new Set([...timeframes, ...(g.timeframe ? [g.timeframe] : [])])].map((x) => {
              const day = dueDate(x, p.startDate);
              return (
                <option key={x} value={x}>
                  {day ? `${planDay(day)} (${x})` : `Within ${x}`}
                </option>
              );
            })}
          </Select>
        </div>
      </div>
      <Interventions p={p} g={g} />
      <p className="mt-3 rounded-control bg-available-bg px-3.5 py-2.5 text-small text-available">
        <span className="font-bold">SMART:</span> {due ? `By ${planDay(due)}: ` : ""}
        {g.description}
        {conditions && ` Conditions: ${conditions}.`}
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer text-small font-semibold text-accent">
          Wording, priority and attainment levels
        </summary>
        <div className="mt-3">
          <Lab>Goal</Lab>
          <SaveText
            single
            label={`Goal title ${g.title}`}
            value={g.title}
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
            onSave={(t) => {
              if (t.trim()) void planAct(goalBody(g, { description: t.trim() }), "Saved");
            }}
          />
          <Lab>Priority</Lab>
          <Pills
            label="Priority"
            options={["High", "Medium", "Low"]}
            value={g.priority}
            onChange={(v) => {
              const [next] = [v].flat();
              if (next) void planAct(goalBody(g, { priority: next }), "Saved");
            }}
          />
          <Lab aside="what each level looks like">Goal attainment levels</Lab>
          <div className="flex flex-col gap-1.5">
            {[...gasLevels].reverse().map((v) => (
              <div key={v} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-2">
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
                  placeholder={v === 0 ? "Expected outcome" : ""}
                  onSave={(t) => {
                    void saveGas({ ...g.gas, [gasKey(v)]: t });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </details>
      <div className="mt-1 flex justify-end">
        <Button size="sm" variant="danger" onClick={onRemove}>
          <Trash2 className="size-3.5" aria-hidden="true" /> Remove goal
        </Button>
      </div>
    </div>
  );
}

/** A value set elsewhere, shown in the shape of a field. */
function Fixed({ children }: { children: ReactNode }) {
  return (
    <p className="flex h-10 items-center rounded-(--radius-field) border border-border bg-sunken px-3 text-small text-ink-500">
      {children}
    </p>
  );
}

/** The chosen interventions as pills; Add opens the full list by group. */
function Interventions({ p, g }: { p: PlanFullDto; g: GoalDto }) {
  const { planAct } = useUnified();
  const [adding, setAdding] = useState(false);
  const mine = p.interventions.filter((i) => i.goalIds.includes(g.id)).map((x) => x.name);
  const toggle = (name: string) => {
    const existing = p.interventions.find((i) => i.name === name);
    if (existing?.goalIds.includes(g.id)) {
      const rest = existing.goalIds.filter((id) => id !== g.id);
      return rest.length
        ? planAct({ type: "intervention", intervention: { ...existing, goalIds: rest } }, "Saved")
        : planAct({ type: "intervention-remove", id: existing.id }, "Intervention removed");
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
    <>
      <Lab aside="optional">How we&apos;ll get there</Lab>
      <div className="flex flex-wrap items-center gap-1.5">
        {mine.length > 0 && (
          <Pills
            multi
            tick={false}
            label="Chosen interventions"
            options={mine}
            value={mine}
            onChange={(next) => {
              const gone = mine.find((x) => ![next].flat().includes(x));
              if (gone) void toggle(gone);
            }}
          />
        )}
        <AddPill onClick={() => setAdding((x) => !x)}>
          {adding ? (
            "Close the list"
          ) : (
            <>
              <Plus className="size-3.5" aria-hidden="true" /> Add
            </>
          )}
        </AddPill>
      </div>
      {adding && (
        <div className="mt-2.5 flex flex-col gap-2.5 rounded-control bg-sunken p-3.5">
          {Object.entries(interventionGroups).map(([group, list]) => {
            const rest = list.filter((x) => !mine.includes(x));
            return (
              rest.length > 0 && (
                <div key={group}>
                  <p className="mb-1.5 text-caption font-semibold text-ink-700">{group}</p>
                  <Pills
                    multi
                    tick={false}
                    label={group}
                    options={rest}
                    value={[]}
                    onChange={(next) => {
                      const [added] = [next].flat();
                      if (added) void toggle(added);
                    }}
                  />
                </div>
              )
            );
          })}
        </div>
      )}
    </>
  );
}
