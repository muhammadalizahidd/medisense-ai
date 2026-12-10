"use client";

import { ArrowRight, ShieldAlert } from "lucide-react";
import { RuleMark } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  activeSections,
  keyOf,
  optionsOf,
  precautionOptions,
  presentOptions,
  ruleResults,
  scenarioIds,
  sectionName,
  sectionProgress,
  sectionQuestions,
  sections,
  selectedOf,
  visible,
  visitTypes,
  type Question,
  type SectionId,
} from "@/lib/live/ot-flow";
import { Lab, Pills, SaveText, Scale, Tick, UCard, alertNote, note } from "./bits";
import { useUnified } from "./context";

/* ------------------------------------------------------------------ check-in */

export function CheckInTab() {
  const { a, f, patch, locked } = useUnified();
  const first = a.participant.split(" ")[0] ?? a.participant;
  return (
    <div className="flex flex-col gap-4">
      <UCard id="ci-visit" title="The visit" sub="Who is here and where you are seeing them.">
        <Lab>Who is present</Lab>
        <Pills
          multi
          label="Who is present"
          options={presentOptions}
          value={f.present}
          disabled={locked}
          onChange={(v) => patch({ present: v as string[] })}
        />
        <Lab>Visit type</Lab>
        <Pills
          label="Visit type"
          options={visitTypes}
          value={f.visitType}
          disabled={locked}
          onChange={(v) => patch({ visitType: v as string })}
        />
      </UCard>

      {f.visitType === "Home visit" && (
        <UCard
          id="ci-door"
          title="Before you go in"
          sub="Home visit safety for the therapist, from the patient's record."
        >
          {a.profile.therapistSafety ? (
            <p className={cn(alertNote, "mb-3 flex items-start gap-2")}>
              <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
              {a.profile.therapistSafety}
            </p>
          ) : (
            <p className={cn(note, "mb-3")}>No home safety notes on the record.</p>
          )}
          <Tick
            on={f.doorstep.read}
            disabled={locked}
            onChange={(v) => patch({ doorstep: { ...f.doorstep, read: v } })}
          >
            I have read the home safety notes
          </Tick>
          <Tick
            on={f.doorstep.checkIn}
            disabled={locked}
            onChange={(v) => patch({ doorstep: { ...f.doorstep, checkIn: v } })}
          >
            I have told the office I&apos;m starting the visit
          </Tick>
        </UCard>
      )}

      <UCard id="ci-consent" title="Identity and consent">
        <Tick on={f.identity} disabled={locked} onChange={(v) => patch({ identity: v })}>
          <strong className="font-semibold">Identity confirmed</strong>
          <span className="block text-ink-500">Name and date of birth checked with {first}.</span>
        </Tick>
        <Tick on={f.consentAssess} disabled={locked} onChange={(v) => patch({ consentAssess: v })}>
          <strong className="font-semibold">{first} agrees to the assessment</strong>
          <span className="block text-ink-500">Needed before you sign the report.</span>
        </Tick>
        <Tick on={f.consentShare} disabled={locked} onChange={(v) => patch({ consentShare: v })}>
          Agrees to share information with the referrer and GP
        </Tick>
        <Tick on={f.consentPhotos} disabled={locked} onChange={(v) => patch({ consentPhotos: v })}>
          Agrees to photos of the home for the report
        </Tick>
        <p className="mt-3 text-caption text-ink-500">
          Assessments aren&apos;t recorded. Recording is offered in treatment sessions, with
          everyone&apos;s consent.
        </p>
      </UCard>

      <UCard id="ci-history" title="Referral history" sub="Check it with the patient.">
        <div className="grid gap-3 text-small md:grid-cols-2">
          <div>
            <p className="text-caption text-ink-500">Reason for referral</p>
            <p className="text-ink-900">{a.profile.reason || "Not recorded"}</p>
          </div>
          <div>
            <p className="text-caption text-ink-500">Referral details</p>
            <p className="text-ink-900">{a.profile.referral || "Not recorded"}</p>
          </div>
        </div>
        <div className="mt-3">
          <Tick
            on={f.historyVerified}
            disabled={locked}
            onChange={(v) => patch({ historyVerified: v })}
          >
            History checked with {first}
          </Tick>
        </div>
        <Lab>Precautions today</Lab>
        <Pills
          multi
          label="Precautions"
          options={precautionOptions}
          value={f.precautions}
          disabled={locked}
          onChange={(v) => patch({ precautions: v as string[] })}
        />
        {a.profile.precautions && (
          <p className="mt-3 text-caption text-ink-500">On the record: {a.profile.precautions}</p>
        )}
      </UCard>
    </div>
  );
}

/* ------------------------------------------------------------------ scenario */

export function ScenarioTab() {
  const { f, patch, locked, go } = useUnified();
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title="What is this assessment about?"
        sub="Pick one or more. Only the questions for what you pick are shown."
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scenarioIds.map((id) => {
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
                <span className="block text-small font-semibold text-ink-900">
                  {sections[id].name}
                </span>
                <span className="mt-1 block text-caption text-ink-500">{sections[id].desc}</span>
              </button>
            );
          })}
        </div>
      </UCard>
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => go("assess")} disabled={!f.scenarios.length}>
          Start the questions <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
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
            Pick a scenario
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
        <div className="mt-4 flex justify-end">
          <Button variant="secondary" onClick={() => go("findings")}>
            Go to findings <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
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
      sub={id === "core" ? "Occupational profile and priorities." : sections[id].note}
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
