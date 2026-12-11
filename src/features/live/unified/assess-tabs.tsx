"use client";

import { RuleMark } from "@/components/ai/provenance";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  activeSections,
  bankOf,
  keyOf,
  optionsOf,
  ruleResults,
  sectionName,
  sectionNote,
  sectionProgress,
  sectionQuestions,
  selectedOf,
  visible,
  type Question,
  type SectionId,
} from "@/lib/live/ot-flow";
import { Pills, SaveText, Scale, UCard, note } from "./bits";
import { useUnified } from "./context";

/* ------------------------------------------------------------------ scenario */

export function ScenarioTab() {
  const { f, patch, locked } = useUnified();
  const bank = bankOf(f);
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title={bank.copm ? "What is this assessment about?" : "Which areas will you assess?"}
        sub="Pick one or more. Only the questions for what you pick are shown."
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {bank.sections.map(({ id, name, desc }) => {
            const on = f.scenarios.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() =>
                  patch({
                    scenarios: on ? f.scenarios.filter((x) => x !== id) : [...f.scenarios, id],
                  })
                }
                className={cn(
                  "cursor-pointer rounded-card border p-4 text-left transition-colors duration-(--duration-fast) disabled:cursor-not-allowed",
                  on
                    ? "border-accent bg-accent-tint"
                    : "border-border-strong bg-surface hover:bg-sunken",
                )}
              >
                <span className="block text-small font-semibold text-ink-900">{name}</span>
                <span className="mt-1 block text-caption text-ink-500">{desc}</span>
              </button>
            );
          })}
        </div>
      </UCard>
    </div>
  );
}

/* ------------------------------------------------------------------ questions */

function Answer({ q }: { q: Question }) {
  const { f, answer, locked } = useUnified();
  const v = f.answers[q.id];
  if (q.type === "num")
    return (
      <Scale
        label={q.t}
        value={typeof v === "number" ? v : null}
        disabled={locked}
        onChange={(n) => answer(q.id, n)}
      />
    );
  if (q.type === "text")
    return (
      <SaveText
        label={q.t}
        value={typeof v === "string" ? v : ""}
        disabled={locked}
        onSave={(t) => answer(q.id, t.trim() ? t : null)}
      />
    );
  const opts = optionsOf(q, f);
  return (
    <Pills
      multi={q.type === "many"}
      label={q.t}
      options={opts}
      value={selectedOf(q, f.answers)}
      disabled={locked}
      onChange={(next) =>
        answer(q.id, Array.isArray(next) ? (next.length ? next : null) : next || null)
      }
    />
  );
}

/** A question, then the follow-ups its answers open, indented under it. */
function QuestionBlock({ q, depth = 0 }: { q: Question; depth?: number }) {
  const { f } = useUnified();
  if (!visible(q, f)) return null;
  const flags = selectedOf(q, f.answers)
    .map((o) => q.flag?.[o])
    .filter((x): x is string => Boolean(x));
  const v = f.answers[q.id];
  if (q.type === "num" && q.hi && typeof v === "number" && v >= q.hi.n) flags.push(q.hi.flag);
  return (
    <div className={cn(depth > 0 && "border-l-2 border-border pl-4")}>
      <div className="py-3">
        <p className="mb-2 text-small font-semibold text-ink-900">{q.t}</p>
        {q.hint && <p className="-mt-1 mb-2 text-caption text-ink-500">{q.hint}</p>}
        <Answer q={q} />
        {flags.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-caption text-ink-700">
            <RuleMark />
            {flags.join(" · ")}
          </p>
        )}
      </div>
      {q.f &&
        selectedOf(q, f.answers).map((o) =>
          (q.f?.[o] ?? []).map((c) => (
            <QuestionBlock key={`${o}-${c.id}`} q={c} depth={depth + 1} />
          )),
        )}
      {q.id === "copm" && <CopmRatings />}
    </div>
  );
}

/** Importance, performance and satisfaction for each chosen activity, rated by the patient. */
function CopmRatings() {
  const { f, answer, locked } = useUnified();
  const chosen = f.answers.copm;
  if (!Array.isArray(chosen) || !chosen.length) return null;
  const n = (k: string) => {
    const v = f.answers[k];
    return typeof v === "number" ? v : null;
  };
  return (
    <div className="mb-3 rounded-card border border-border bg-sunken p-4">
      <p className="mb-1 text-small font-semibold text-ink-900">COPM ratings</p>
      <p className="mb-3 text-caption text-ink-500">
        The patient rates each activity from 1 to 10. Performance and satisfaction are re-scored at
        review.
      </p>
      <div className="flex flex-col gap-4">
        {chosen.map((act) => (
          <div key={act} className="rounded-control border border-border bg-surface p-3">
            <p className="mb-2 text-small font-semibold text-ink-900">{act}</p>
            {(
              [
                ["I", "Importance"],
                ["P", "Performance"],
                ["S", "Satisfaction"],
              ] as const
            ).map(([k, label]) => (
              <div
                key={k}
                className="mb-2 grid items-center gap-2 last:mb-0 md:grid-cols-[110px_1fr]"
              >
                <span className="text-caption text-ink-700">{label}</span>
                <Scale
                  label={`${act} ${label.toLowerCase()}`}
                  values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
                  value={n(`c${k}${keyOf(act)}`)}
                  disabled={locked}
                  onChange={(v) => answer(`c${k}${keyOf(act)}`, v)}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AssessTab() {
  const { f, go } = useUnified();
  const list = activeSections(f);
  const { flags } = ruleResults(f);
  return (
    <div className="flex flex-col gap-4">
      {!f.scenarios.length && (
        <p className={note}>
          Only the core questions are shown.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-accent underline-offset-2 hover:underline"
            onClick={() => go("scenario")}
          >
            {bankOf(f).copm ? "Pick a scenario" : "Pick the areas"}
          </button>{" "}
          to add its questions.
        </p>
      )}
      <nav aria-label="Sections" className="flex flex-wrap gap-2">
        {list.map((id) => {
          const p = sectionProgress(id, f);
          return (
            <a
              key={id}
              href={`#sec-${id}`}
              className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-small text-ink-900 hover:bg-sunken"
            >
              {sectionName(id)}
              <span className="text-caption text-ink-500 tabular-nums">
                {p.done}/{p.total}
              </span>
            </a>
          );
        })}
      </nav>
      {list.map((id) => (
        <Section key={id} id={id} />
      ))}
      <UCard
        title={
          <span className="flex items-center gap-2">
            Flags so far <RuleMark />
          </span>
        }
        sub="Requires review based on what you recorded. Not a diagnosis."
      >
        {flags.length ? (
          <div className="flex flex-wrap gap-2">
            {flags.map((x) => (
              <Tag key={x.text} tone={x.text.startsWith("Escalate") ? "over" : "watch"}>
                {x.text}
              </Tag>
            ))}
          </div>
        ) : (
          <p className="text-small text-ink-500">No flags from the answers yet.</p>
        )}
      </UCard>
    </div>
  );
}

function Section({ id }: { id: SectionId }) {
  const { f } = useUnified();
  const p = sectionProgress(id, f);
  return (
    <UCard
      id={`sec-${id}`}
      title={sectionName(id)}
      sub={sectionNote(id)}
      action={
        <Tag tone={p.total && p.done === p.total ? "healthy" : "outline"}>
          {p.done} of {p.total} answered
        </Tag>
      }
    >
      <div className="divide-y divide-border">
        {sectionQuestions(id).map((q) => (
          <QuestionBlock key={q.id} q={q} />
        ))}
      </div>
    </UCard>
  );
}

/** The therapist's clinical notes from the assessment: written once, after the questions. */
export function ClinicalNotesTab() {
  const { f, patch, locked } = useUnified();
  return (
    <UCard
      id="cn-notes"
      title="Clinical notes"
      sub="Your notes from the assessment, written once it's done. They stay in the clinical record and aren't part of the report."
    >
      <SaveText
        label="Clinical notes"
        rows={14}
        value={f.clinicalNotes}
        disabled={locked}
        placeholder="What you observed, what the patient and family told you, and anything to follow up."
        onSave={(t) => patch({ clinicalNotes: t })}
      />
    </UCard>
  );
}
