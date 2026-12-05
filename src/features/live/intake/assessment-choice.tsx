"use client";

import { ClipboardCheck } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/sheet";
import {
  assessmentChoiceHint,
  assessmentChoiceLabel,
  assessmentChoices,
  type AssessmentChoice,
} from "@/lib/live/intake";
import type { SessionFull } from "@/lib/live/sessions";
import { slotLabel } from "@/lib/live/time";
import { FCard } from "../funding-bits";

type Post = (body: unknown, ok: string, detail?: string) => Promise<boolean>;

/**
 * How this visit covers assessment: brief findings in the note, a prior assessment that still
 * holds, a formal assessment, or an assessment-only visit. The clinician chooses; nothing starts
 * an assessment on its own.
 */
export function AssessmentChoiceCard({ p, post }: { p: SessionFull; post: Post }) {
  const saved = p.assessmentChoice;
  const [choice, setChoice] = useState<AssessmentChoice>(saved?.choice ?? "brief");
  const [assessmentId, setAssessmentId] = useState(
    saved?.assessmentId ?? p.assessments[0]?.id ?? "",
  );
  const needsLink = choice === "prior" || choice === "formal";
  const linked = p.assessments.find((a) => a.id === assessmentId);
  const locked = !p.canEdit || p.closure !== null;

  return (
    <FCard
      icon={ClipboardCheck}
      title="Assessment at this visit"
      sub={
        saved
          ? `${assessmentChoiceLabel[saved.choice]} · chosen by ${saved.byName}, ${slotLabel(saved.at)}`
          : "Choose how this visit covers assessment. It decides how the visit is counted."
      }
      footer={
        !locked && (
          <>
            <Button
              size="sm"
              variant="primary"
              disabled={choice === "prior" && !assessmentId}
              onClick={() =>
                void post(
                  {
                    type: "assessment-choice",
                    choice,
                    assessmentId: needsLink ? assessmentId : "",
                  },
                  "Assessment choice saved",
                  assessmentChoiceLabel[choice],
                )
              }
            >
              Save choice
            </Button>
            {choice === "formal" && !p.assessments.length && (
              <ButtonLink size="sm" variant="ghost" href="/therapist/assessments">
                Start the assessment
              </ButtonLink>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div
          role="radiogroup"
          aria-label="Assessment at this visit"
          className="grid gap-2 sm:grid-cols-2"
        >
          {assessmentChoices.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={choice === c}
              disabled={locked}
              onClick={() => setChoice(c)}
              className={
                choice === c
                  ? "cursor-pointer rounded-control border border-accent bg-accent-tint px-3 py-2 text-left disabled:cursor-default"
                  : "cursor-pointer rounded-control border border-border-strong bg-surface px-3 py-2 text-left hover:border-accent disabled:cursor-default disabled:hover:border-border-strong"
              }
            >
              <span className="block text-small font-semibold text-ink-900">
                {assessmentChoiceLabel[c]}
              </span>
              <span className="block text-caption text-ink-500">{assessmentChoiceHint[c]}</span>
            </button>
          ))}
        </div>
        {needsLink &&
          (p.assessments.length ? (
            <Field
              label={
                choice === "prior" ? "The assessment it relies on" : "The assessment to continue"
              }
            >
              <Select
                aria-label={
                  choice === "prior" ? "The assessment it relies on" : "The assessment to continue"
                }
                value={assessmentId}
                onChange={(e) => setAssessmentId(e.target.value)}
                disabled={locked}
              >
                {p.assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {`${a.ref} · ${a.title} · ${a.status}`}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className="text-caption text-ink-500">
              {choice === "prior"
                ? "No earlier assessment is on file for this service. Choose another option."
                : "No assessment is open for this service yet. Start one, then link it here."}
            </p>
          ))}
        {linked && needsLink && (
          <p className="text-caption text-ink-500">
            Linked: <span className="font-mono">{linked.ref}</span>, {linked.title}.
          </p>
        )}
      </div>
    </FCard>
  );
}
