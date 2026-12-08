"use client";

import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AssessDto } from "@/lib/live/assess";
import { OutcomeCard, Review, type Post } from "../assess-workspace";
import { FCard } from "../funding-bits";
import { RuleMark } from "@/components/ai/provenance";
import { sectionsOf } from "./assess-step";

export type Jump = { step: number; section?: string; focus?: string };

/** Where each thing that is still needed gets fixed. */
function gapsOf(a: AssessDto): { text: string; to: Jump | null }[] {
  const sections = sectionsOf(a);
  return a.blockers.map((text) => {
    const section = sections.find((d) => text.startsWith(`${d.title}:`));
    if (section) return { text, to: { step: 1, section: section.key } };
    if (/consent|safety|risk|attendee|respondent/i.test(text)) return { text, to: { step: 0 } };
    if (/outcome/i.test(text)) return { text, to: { step: 2, focus: "outcome-card" } };
    if (/sign/i.test(text)) return { text, to: { step: 3 } };
    if (/report/i.test(text)) return { text, to: { step: 3 } };
    if (/AI/.test(text)) return { text, to: { step: 2 } };
    return { text, to: null };
  });
}

/**
 * Step 3: what was found, what could not be assessed, and the outcome. The clinician writes all of
 * it; the only AI here is the quiet "still needed" check, which rules produce.
 */
export function FindingsStep({
  a,
  post,
  onJump,
  panelId,
  tried,
}: {
  a: AssessDto;
  post: Post;
  onJump: (to: Jump) => void;
  /** The element the footer scrolls to when Next is pressed with things still missing. */
  panelId: string;
  tried: boolean;
}) {
  const gaps = gapsOf(a);
  const limits = sectionsOf(a).filter((d) => d.state === "Unable to assess");
  const assessed = a.observations.length;

  return (
    <div className="flex flex-col gap-5">
      <section
        id={panelId}
        tabIndex={-1}
        aria-label="Still needed"
        className={
          gaps.length
            ? `rounded-card border px-5 py-4 outline-none ${tried ? "border-over bg-over-bg" : "border-watch bg-watch-bg"}`
            : "rounded-card border border-border bg-healthy-bg px-5 py-4"
        }
      >
        <div className="mb-2 flex items-center gap-2">
          <p className="flex-1 text-small font-semibold text-ink-900">
            {gaps.length ? "Still needed before you can sign" : "Nothing is missing"}
          </p>
          <RuleMark>Check</RuleMark>
        </div>
        {gaps.length ? (
          <ul className="flex flex-col gap-1.5">
            {gaps.map((g) => (
              <li key={g.text} className="flex items-center gap-3 text-small text-ink-900">
                <ShieldAlert className="size-4 flex-none text-watch" aria-hidden="true" />
                <span className="min-w-0 flex-1">{g.text}</span>
                {g.to && (
                  <Button size="sm" variant="ghost" onClick={() => onJump(g.to!)}>
                    Go there <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-small text-healthy">
            <CheckCircle2 className="size-4" aria-hidden="true" /> Ready to sign once the report is
            reviewed.
          </p>
        )}
      </section>

      <FCard
        icon={ShieldAlert}
        title="Limitations"
        sub={`${assessed} finding${assessed === 1 ? "" : "s"} recorded. Anything not assessed is listed with its reason.`}
      >
        {limits.length ? (
          <ul className="flex flex-col gap-2 text-small">
            {limits.map((d) => (
              <li key={d.key} className="rounded-control border border-border px-3 py-2">
                <span className="font-semibold text-ink-900">{d.title}</span>
                <span className="block text-caption text-ink-500">
                  {d.reason || "No reason given"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-700">Every included section was assessed.</p>
        )}
      </FCard>

      <div id="outcome-card" tabIndex={-1} className="scroll-mt-24 outline-none">
        <OutcomeCard a={a} post={post} />
      </div>

      <Review a={a} post={post} go={() => undefined} hideCompleteness />
    </div>
  );
}
