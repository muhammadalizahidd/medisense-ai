"use client";

import { CheckCircle2, ChevronDown } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { AssessDto } from "@/lib/live/assess";
import { AiNotesBar, Capture, Evidence, Measures, Visits, type Post } from "../assess-workspace";

/** Check-in, consent and safety are Step 1, so the guided sections here start after them. */
const stepOneKeys = ["identity", "consent", "safety"];

export const sectionsOf = (a: AssessDto) =>
  a.domains.filter((d) => d.included && !stepOneKeys.includes(d.key));

/** Every section after step 1, including ones the therapist has left out, so each can be switched back on. */
const allSectionsOf = (a: AssessDto) => a.domains.filter((d) => !stepOneKeys.includes(d.key));

export const extraSections = [
  {
    key: "_measures",
    title: "Measures and scores",
    sub: "Instrument, version, date and raw score",
  },
  { key: "_evidence", title: "Evidence", sub: "Photos and files, with sensitivity and consent" },
  { key: "_visits", title: "This assessment across visits", sub: "Each visit that added to it" },
] as const;

function Card({
  id,
  title,
  sub,
  tag,
  summary,
  open,
  onToggle,
  include,
  children,
}: {
  id: string;
  title: string;
  sub?: string;
  tag?: ReactNode;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  /** Every section is optional: when given, a switch leaves it out of this assessment or brings it back. */
  include?: { on: boolean; disabled: boolean; onChange: () => void };
  children: ReactNode;
}) {
  return (
    <section
      id={`section-${id}`}
      className="scroll-mt-24 overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex items-center">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex w-full cursor-pointer items-center gap-3 px-5 py-4 text-left hover:bg-sunken"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-section text-ink-900">{title}</span>
              {(open ? sub : summary) && (
                <span className="block truncate text-caption text-ink-500">
                  {open ? sub : summary}
                </span>
              )}
            </span>
            {tag}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-4 flex-none text-ink-500 transition-transform duration-(--duration-fast)",
                open && "rotate-180",
              )}
            />
          </button>
        </h3>
        {include && (
          <span className="flex flex-none items-center gap-2 pr-5 text-caption text-ink-500">
            {include.on ? "Included" : "Left out"}
            <Switch
              on={include.on}
              label={`Include ${title}`}
              disabled={include.disabled}
              onToggle={include.onChange}
            />
          </span>
        )}
      </div>
      {open && <div className="border-t border-border p-5">{children}</div>}
    </section>
  );
}

/**
 * Step 2: one card per section of the template, each folding to a line once it is done. Every
 * change saves as you make it, so there is nothing to lose by closing a card.
 */
export function AssessStep({
  a,
  post,
  open,
  onOpen,
}: {
  a: AssessDto;
  post: Post;
  /** The open card's key; `null` means all are folded. */
  open: string | null;
  onOpen: (key: string | null) => void;
}) {
  const sections = allSectionsOf(a);
  // Another step can ask for a card to open; bring it into view once it has rendered.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(
      () =>
        document.getElementById(`section-${open}`)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      60,
    );
    return () => clearTimeout(t);
  }, [open]);
  const toggle = (key: string) => onOpen(open === key ? null : key);

  return (
    <div className="flex flex-col gap-3">
      {a.canEdit && <AiNotesBar a={a} post={post} />}
      {sections.map((d) => {
        const n = a.observations.filter((o) => o.domain === d.key).length;
        const done = d.state === "Complete" || d.state === "Unable to assess";
        const shown = d.included && open === d.key;
        return (
          <Card
            key={d.key}
            id={d.key}
            title={d.title}
            sub={d.hint || "Record each finding with its source, context and assistance"}
            summary={
              !d.included
                ? "Left out of this assessment"
                : d.state === "Unable to assess"
                  ? `Not assessed: ${d.reason || "no reason given"}`
                  : n
                    ? `${n} recorded`
                    : "Optional. Nothing recorded yet"
            }
            include={{
              on: d.included,
              disabled: !a.canEdit || Boolean(a.signed),
              onChange: () =>
                post(
                  { type: "domain", key: d.key, included: !d.included },
                  d.included ? `${d.title} left out` : `${d.title} included`,
                ),
            }}
            tag={
              !d.included ? (
                <Tag tone="outline">Left out</Tag>
              ) : done ? (
                <Tag tone={d.state === "Complete" ? "healthy" : "neutral"}>
                  {d.state === "Complete" && <CheckCircle2 className="size-3" aria-hidden="true" />}
                  {d.state}
                </Tag>
              ) : (
                <Tag tone="outline">{d.state === "Not started" ? "Optional" : d.state}</Tag>
              )
            }
            open={shown}
            onToggle={() => d.included && toggle(d.key)}
          >
            <Capture a={a} post={post} focus={d.key} onNext={(k) => onOpen(k)} />
          </Card>
        );
      })}
      {extraSections.map((x) => (
        <Card
          key={x.key}
          id={x.key}
          title={x.title}
          sub={x.sub}
          summary={
            x.key === "_measures"
              ? `${a.measurements.length} measure${a.measurements.length === 1 ? "" : "s"}, ${a.scores.length} score${a.scores.length === 1 ? "" : "s"}`
              : x.key === "_evidence"
                ? `${a.evidence.length} item${a.evidence.length === 1 ? "" : "s"}`
                : `${a.visits.length} visit${a.visits.length === 1 ? "" : "s"}`
          }
          open={open === x.key}
          onToggle={() => toggle(x.key)}
        >
          {x.key === "_measures" && <Measures a={a} post={post} />}
          {x.key === "_evidence" && <Evidence a={a} post={post} />}
          {x.key === "_visits" && <Visits a={a} post={post} />}
        </Card>
      ))}
    </div>
  );
}
