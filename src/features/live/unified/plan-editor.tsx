"use client";

import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { PlanFullDto } from "@/lib/live/tplan";
import { Chip, Lab, NumberedPart, PartStatus, SaveText, Tick, alertNote, note } from "./bits";
import { useUnified } from "./context";
import { ActionsFields } from "./plan-actions";
import { GoalsFields } from "./plan-goals";
import { SessionsFields } from "./plan-schedule";
import { usePlanDraft } from "./use-plan-draft";

/** The draft plan in four parts, filled in from top to bottom and signed at the end. */
export function PlanEditor({ p }: { p: PlanFullDto }) {
  const { a, f, planAct, setPlanReport } = useUnified();
  const draft = usePlanDraft(p);
  const { first, live, left, todo, header } = draft;
  const earlier = p.versions.find((v) => v.version === p.version - 1);
  const goalCount = `${live.length} goal${live.length === 1 ? "" : "s"}`;
  return (
    <div className="flex flex-col gap-3.5">
      {earlier && (
        <p className={note}>
          <span className="font-bold text-ink-900">You are editing version {p.version}.</span>{" "}
          Version {earlier.version} stays in place until you sign this one. The {p.booked} session
          {p.booked === 1 ? "" : "s"} already booked or attended count{p.booked === 1 ? "s" : ""}{" "}
          towards this plan and keep{p.booked === 1 ? "s" : ""} the same day and time; signing books
          only what is missing.
        </p>
      )}
      <NumberedPart
        n={1}
        id="pl-goals"
        title="Goals"
        sub={live.length ? goalCount : undefined}
        status={<PartStatus done={!left.goals.length} />}
      >
        <GoalsFields p={p} draft={draft} />
      </NumberedPart>
      <NumberedPart
        n={2}
        id="pl-sessions"
        title="Sessions"
        sub="booked once the plan is signed"
        status={<PartStatus done={!left.sessions.length} />}
      >
        <SessionsFields p={p} draft={draft} />
      </NumberedPart>
      <NumberedPart
        n={3}
        id="pl-actions"
        title="Actions & home program"
        sub="stays editable after signing"
        status={
          p.ot.actions.length + p.ot.homeProgram.length > 0 ? (
            <PartStatus done />
          ) : (
            <Chip>Optional</Chip>
          )
        }
      >
        <ActionsFields p={p} />
      </NumberedPart>
      <NumberedPart
        n={4}
        id="pl-agree"
        title="Agree & sign"
        status={
          draft.required.length ? (
            <PartStatus done={false} />
          ) : (
            <Chip tone="healthy">Ready to sign</Chip>
          )
        }
      >
        <Lab aside={<Chip>from your clinical interpretation · editable</Chip>}>Why this plan</Lab>
        <SaveText
          label="Why this plan"
          rows={3}
          value={p.rationale || f.interpretation}
          onSave={(t) => {
            void header({ rationale: t });
          }}
        />
        <div className="mt-3">
          <Tick
            on={p.informed === "Agreed"}
            onChange={(v) => header({ informed: v ? "Agreed" : "Pending" })}
          >
            {first} agrees to this plan, its {live.length ? goalCount : "goals"} and{" "}
            {p.ot.sessions
              ? `${p.ot.sessions} session${p.ot.sessions === 1 ? "" : "s"}`
              : "the number of sessions"}
          </Tick>
          {a.profile.precautions && (
            <Tick on={p.riskAcknowledged} onChange={(v) => header({ riskAcknowledged: v })}>
              I have considered the precautions: {a.profile.precautions}
            </Tick>
          )}
        </div>
        {draft.coSign && (
          <p className={cn(alertNote, "mt-3")}>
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
        {todo.length > 0 ? (
          <div className="mt-3 text-small text-ink-700">
            <p className="font-semibold">
              {draft.required.length ? "Still to do" : "Optional, not done yet"}
            </p>
            <ul className="mt-1 flex flex-col gap-1">
              {todo.map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-watch-dot" /> {x}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          p.blockers
            .filter((b) => !b.startsWith("Send for Clinical Lead"))
            .map((b) => (
              <p key={b} className="mt-2 text-small text-ink-700">
                {b}
              </p>
            ))
        )}
        <div
          id="pl-sign"
          className="mt-4 flex scroll-mt-40 flex-wrap items-center justify-end gap-3"
        >
          {!draft.online && (
            <span className="text-caption text-ink-500">
              Waiting for a connection: signing checks the plan and books the sessions.
            </span>
          )}
          <Button variant="soft" onClick={() => setPlanReport(true)}>
            <FileText className="size-4" aria-hidden="true" /> View as report
          </Button>
          <Button variant="primary" disabled={!draft.canSign} onClick={draft.sign}>
            {draft.signing ? "Signing…" : "Sign plan"}
          </Button>
        </div>
      </NumberedPart>
    </div>
  );
}
