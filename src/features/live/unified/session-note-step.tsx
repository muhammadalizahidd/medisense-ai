"use client";

import { Check, Circle, Plus } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { AiOnly, useAiEnabled, useAiText } from "@/components/ai/ai-switch";
import { AiIcon, Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { useOnline } from "@/lib/live/outbox";
import { tickSummary } from "@/lib/live/session-summary";
import {
  followUps,
  homeProgramStates,
  safetyTodayStates,
  sessionResponses,
  type SessionFull,
} from "@/lib/live/sessions";
import { todayInput } from "@/lib/live/time";
import { when } from "../ops-bits";
import { Lab, Pills, fieldHeight } from "./bits";
import { GoalSuggestions, answered } from "./session-goals";
import {
  Panel,
  SessionPlan,
  TimeField,
  firstName,
  isSigned,
  liveGoals,
  type PostFn,
  type StepId,
} from "./session-shared";

const MIN_NOTE = 50;

const noteBody = (text: string, sign: boolean, checked = false) => ({
  type: "note",
  subjective: text,
  objective: "",
  assessment: "",
  plan: "",
  forPatient: "",
  sign,
  single: true,
  checked,
});

/** What was done and how it went, the note, then the signature. */
export function NoteStep({
  s,
  text,
  onText,
  post,
  go,
  onFinished,
}: {
  s: SessionFull;
  text: string;
  /** Null goes back to the saved note, such as after an AI draft arrives. */
  onText: (text: string | null) => void;
  post: PostFn;
  go: (n: StepId | null) => void;
  onFinished: () => void;
}) {
  const plan = useContext(SessionPlan);
  const online = useOnline();
  const ai = useAiEnabled();
  const aiText = useAiText();
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  // The tick is for the words as they stand: editing them asks for it again.
  const [checkedText, setCheckedText] = useState<string | null>(
    s.note.aiDrafted && s.note.verified ? s.note.subjective.trim() : null,
  );
  const goals = liveGoals(plan.goals);
  const trimmed = text.trim();
  const checked = checkedText !== null && checkedText === trimmed;

  // The note saves itself a moment after typing stops, so leaving the page never loses it.
  const save = useRef(post);
  useEffect(() => {
    save.current = post;
  });
  const unsaved =
    trimmed !== s.note.subjective.trim() &&
    trimmed.length >= 3 &&
    Boolean(s.actualEnd) &&
    s.canEdit &&
    !isSigned(s);
  useEffect(() => {
    if (!unsaved || drafting) return;
    const t = setTimeout(() => void save.current(noteBody(text, false), ""), 1500);
    return () => clearTimeout(t);
  }, [text, unsaved, drafting]);

  if (isSigned(s))
    return (
      <Panel
        title="Note & sign"
        hint={goals.length ? "Signed. The results are in the plan’s progress." : "Signed."}
      >
        <Lab>Session note</Lab>
        <p className="text-body whitespace-pre-line text-ink-900">
          {[s.note.subjective, s.note.objective, s.note.assessment, s.note.plan]
            .filter(Boolean)
            .join("\n\n") || "–"}
        </p>
        {s.note.signedAt && (
          <div className="mt-5">
            <Signature name={s.note.by} when={when(s.note.signedAt)} label="Session signed" />
          </div>
        )}
      </Panel>
    );

  const summary = tickSummary(s, goals);
  const doneOptions = [...new Set([...plan.interventions, ...s.wrap.done])];
  const wrap = (patch: object) => void post({ type: "wrap", ...patch }, "");

  const draft = async () => {
    setDrafting(true);
    const ok = await post(
      { type: "ai-note", text: [trimmed, summary].filter(Boolean).join("\n"), single: true },
      "AI draft ready: check it",
    );
    if (ok) {
      onText(null);
      setCheckedText(null);
    }
    setDrafting(false);
  };
  const tick = async () => {
    if (checked) return setCheckedText(null);
    if (s.note.aiDrafted && !s.note.verified) await post({ type: "verify-ai" }, "");
    setCheckedText(trimmed);
  };
  const send = async (sign: boolean) => {
    setBusy(true);
    const ok = await post(
      noteBody(text, sign, checked),
      sign ? "Session signed · progress updated" : "Note saved",
    );
    if (ok && sign) onFinished();
    else setBusy(false);
  };

  const allAnswered = goals.every((g) => answered(s, g.id));
  const checks: { ok: boolean; label: string; to?: StepId }[] = [
    {
      ok: Boolean(s.identity),
      label: s.identity ? `Checked in · ${s.late ? "late" : "attended"}` : "Not checked in",
    },
    ...(plan.active && goals.length
      ? [{ ok: allAnswered, label: "Result or reason for every goal", to: "goals" as const }]
      : []),
    {
      ok: trimmed.length >= MIN_NOTE && checked,
      label: `Note checked (min. ${MIN_NOTE} characters)`,
    },
    { ok: Boolean(s.actualEnd), label: "End time" },
  ];
  const ready = checks.every((c) => c.ok);

  return (
    <Panel
      title="Note & sign"
      sub="Tick what was done, check the note, then sign."
      hint={
        !s.canEdit
          ? undefined
          : !online
            ? "Waiting for a connection to sign. Your note and results are kept on this device."
            : goals.length
              ? "Signing locks the note and updates goal progress."
              : "Signing locks the note."
      }
      actions={
        s.canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="soft"
              disabled={busy || trimmed.length < 3}
              onClick={() => send(false)}
            >
              Save draft
            </Button>
            <Button
              variant="primary"
              disabled={busy || !online || !ready}
              onClick={() => send(true)}
            >
              Sign session
            </Button>
          </div>
        )
      }
    >
      {doneOptions.length > 0 && (
        <>
          <Lab>What was done (from the plan)</Lab>
          <Pills
            accent
            multi
            tick={false}
            label="What was done"
            options={doneOptions}
            value={s.wrap.done}
            disabled={!s.canEdit}
            onChange={(v) => wrap({ done: [v].flat() })}
          />
        </>
      )}
      <Lab>{firstName(s)}&apos;s response</Lab>
      <Pills
        accent
        label="Response"
        options={sessionResponses}
        value={s.wrap.response}
        disabled={!s.canEdit}
        onChange={(v) => wrap({ response: v })}
      />
      <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-2">
        <div>
          <Lab>Home program</Lab>
          <Pills
            accent
            label="Home program"
            options={homeProgramStates}
            value={s.wrap.homeProgram}
            disabled={!s.canEdit}
            onChange={(v) => wrap({ homeProgram: v })}
          />
        </div>
        <div>
          <Lab>Safety issues today</Lab>
          <Pills
            accent
            label="Safety issues today"
            options={safetyTodayStates}
            value={s.wrap.safetyToday}
            disabled={!s.canEdit}
            onChange={(v) => wrap({ safetyToday: v })}
          />
        </div>
      </div>

      <div className="mt-6 mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
          Session note
        </span>
        {s.note.aiDrafted ? (
          <span className="flex items-center gap-1 text-caption text-ink-700">
            <AiIcon className="size-3.5" />
            {aiText("AI draft from your ticks and goal results · please check")}
          </span>
        ) : (
          <span className="text-caption text-ink-500">Patients never see clinical notes.</span>
        )}
      </div>
      {drafting ? (
        <p
          role="status"
          className="flex min-h-32 items-center justify-center p-4 text-small text-ink-700 surface-draft"
        >
          Drafting from your ticks and goal results…
        </p>
      ) : (
        <textarea
          aria-label="Session note"
          placeholder="What you did, what you saw and what the patient said"
          disabled={!s.canEdit}
          className={cn(inputClass, "h-auto min-h-32 py-3 text-body leading-relaxed")}
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
      )}
      {s.canEdit && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <AiOnly>
            <Button
              size="sm"
              variant="soft"
              disabled={drafting || !online || !s.actualEnd || (!summary && trimmed.length < 3)}
              onClick={draft}
            >
              <AiIcon className="size-3.5" /> {s.note.aiDrafted ? "Draft again" : "Draft with AI"}
            </Button>
          </AiOnly>
          {!ai && !trimmed && summary && (
            <Button size="sm" variant="soft" onClick={() => onText(summary)}>
              Start from your ticks
            </Button>
          )}
          <Button
            size="sm"
            variant={checked ? "primary" : "secondary"}
            aria-pressed={checked}
            disabled={trimmed.length < MIN_NOTE || drafting}
            onClick={tick}
          >
            <Check className="size-3.5" aria-hidden="true" /> I&apos;ve checked this note
          </Button>
          {trimmed.length < MIN_NOTE && (
            <span className="text-caption text-ink-500">
              {trimmed.length} of {MIN_NOTE} characters
            </span>
          )}
        </div>
      )}
      <div className="mt-3">
        <GoalSuggestions s={s} text={text} post={post} />
      </div>

      <div className="mb-5 grid gap-x-3 gap-y-5 md:grid-cols-[17rem_1fr]">
        <div>
          <Lab>End time</Lab>
          <TimeField s={s} which="end" post={post} />
        </div>
        <div>
          <Lab>Follow-ups</Lab>
          <FollowUps s={s} post={post} />
        </div>
      </div>
      <ul className="flex flex-col gap-2.5 rounded-card border border-border bg-sunken px-5 py-4 text-small text-ink-900">
        {checks.map((c) => (
          <li key={c.label} className="flex flex-wrap items-center gap-2.5">
            {c.ok ? (
              <Check className="size-4 flex-none text-accent" strokeWidth={3} aria-hidden="true" />
            ) : (
              <Circle className="size-4 flex-none text-ink-400" aria-hidden="true" />
            )}
            <span>
              {c.label}
              <span className="sr-only">{c.ok ? " (done)" : " (still needed)"}</span>
            </span>
            {!c.ok && c.to && (
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent hover:underline"
                onClick={() => go(c.to ?? null)}
              >
                Go to the goals
              </button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** The follow-ups raised from this visit, and a short form to add one. */
function FollowUps({ s, post }: { s: SessionFull; post: PostFn }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<string>("Care Coordination");
  const [what, setWhat] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const list = s.followUps.filter((x) => x.type !== "None");
  const add = async () => {
    setBusy(true);
    const ok = await post(
      { type: "follow-up", followUp: type, note: what.trim(), due },
      "Follow-up added",
    );
    setBusy(false);
    if (ok) {
      setOpen(false);
      setWhat("");
      setDue("");
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-border bg-surface px-3.5 py-2 text-small text-ink-900">
        <span className="min-w-0 flex-1">
          {list.length ? list.map((x) => x.note || x.type).join(" · ") : "No follow-up planned"}
        </span>
        {s.canEdit && s.actualEnd && (
          <button
            type="button"
            aria-expanded={open}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-accent hover:underline"
            onClick={() => setOpen((x) => !x)}
          >
            <Plus className="size-3.5" aria-hidden="true" /> Add
          </button>
        )}
      </div>
      {open && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Select
            aria-label="Follow-up type"
            className={fieldHeight}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {followUps
              .filter((x) => x !== "None")
              .map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
          </Select>
          <DateInput
            aria-label="Follow-up due date"
            value={due}
            min={todayInput()}
            onChange={(e) => setDue(e.target.value)}
          />
          <div className="sm:col-span-2">
            <input
              className={inputClass}
              aria-label="What needs doing"
              placeholder="What needs doing"
              maxLength={300}
              value={what}
              onChange={(e) => setWhat(e.target.value)}
            />
          </div>
          <div>
            <Button variant="soft" disabled={busy || what.trim().length < 3} onClick={add}>
              Add follow-up
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
