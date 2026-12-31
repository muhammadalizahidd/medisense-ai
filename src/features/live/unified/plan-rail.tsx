"use client";

import { ArrowRight, Check, FileText } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ratedCopm } from "@/lib/live/ot-flow";
import type { PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, FactList, RailCard } from "./bits";
import { useUnified } from "./context";
import { isDraft } from "./plan-bits";
import { PlanPdfLink } from "./plan-summary";
import { usePlanDraft } from "./use-plan-draft";

/** The draft plan's four checks, with the signature at the end of them. */
export function BeforeSigningPlan({ p }: { p: PlanFullDto }) {
  const { go } = useUnified();
  const { checks, canSign, sign, signing, first } = usePlanDraft(p);
  const done = checks.filter((c) => c.ok).length;
  const toBook = Math.max(0, (p.ot.sessions ?? 0) - p.booked);
  const visits = `${toBook} visit${toBook === 1 ? "" : "s"}`;
  const afterSigning = !p.booked
    ? `${p.ot.sessions ? visits : "the visits"} ${toBook === 1 ? "is" : "are"} booked and ${first}'s goals are ready to rate in each session.`
    : toBook
      ? `${visits} more ${toBook === 1 ? "is" : "are"} booked; the ${p.booked} already in the calendar stay.`
      : "no new visits are booked; the ones in the calendar stay.";
  return (
    <RailCard
      title="Before signing"
      aside={
        <Chip tone={done === checks.length ? "healthy" : "watch"}>
          {done} of {checks.length}
        </Chip>
      }
    >
      <ul className="divide-y divide-dashed divide-border-strong text-small">
        {checks.map((c) => (
          <li key={c.name}>
            <button
              type="button"
              onClick={() => go("plan", c.anchor)}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-control py-2 text-left hover:bg-sunken"
            >
              {c.ok ? (
                <Check
                  className="mt-0.5 size-3.5 flex-none text-healthy"
                  strokeWidth={3}
                  aria-label="Done"
                />
              ) : (
                <span
                  role="img"
                  aria-label="To do"
                  className="mx-0.5 mt-1.5 size-2.5 flex-none rounded-full border-2 border-watch-dot"
                />
              )}
              <span className="text-ink-700">
                <span className="font-bold text-ink-900">{c.name}</span> · {c.text}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {canSign && done < checks.length && (
        <p className="mt-2 text-caption text-ink-500">
          What is left is optional. You can sign now.
        </p>
      )}
      <Button variant="primary" className="mt-3 w-full" disabled={!canSign} onClick={sign}>
        {signing ? "Signing…" : "Sign plan"}
      </Button>
      <p className="mt-2 text-caption text-ink-500">After signing, {afterSigning}</p>
    </RailCard>
  );
}

/** What the plan is built on. */
export function FromAssessment() {
  const { a, f } = useUnified();
  const precautions = [a.profile.precautions, ...f.precautions.filter((x) => x !== "None")].filter(
    Boolean,
  );
  return (
    <RailCard title="From the assessment">
      <FactList
        rows={[
          {
            name: "Report",
            value: a.signed ? (
              <Chip tone="healthy">Signed {dayOnly(a.signed.at)}</Chip>
            ) : (
              <Chip tone="watch">Not signed</Chip>
            ),
          },
          {
            name: "Consent",
            value: f.consentAssess ? (
              <Chip tone="healthy">Recorded</Chip>
            ) : (
              <Chip tone="watch">Not recorded</Chip>
            ),
          },
          {
            name: "Measured baselines",
            value: String(
              ratedCopm(f).length +
                Object.values(f.items).filter((r) => r.baseline && r.value).length,
            ),
          },
          { name: "Precautions", value: precautions.join(" · ") || "None recorded" },
        ]}
      />
    </RailCard>
  );
}

/** The signed plan's facts: which version, who signed it, who agreed and who can see it. */
export function PlanFacts({ p }: { p: PlanFullDto }) {
  const { a } = useUnified();
  const { sharing } = p;
  return (
    <RailCard title="Plan" aside={<Chip tone={isDraft(p) ? "watch" : "healthy"}>{p.state}</Chip>}>
      <FactList
        rows={[
          { name: "Version", value: `${p.ref} · v${p.version}` },
          {
            name: "Signed",
            value: p.signed ? `${p.signed.by} · ${dayOnly(p.signed.at)}` : "Not yet",
          },
          {
            name: "Agreed",
            value: p.informed === "Agreed" ? (a.participant.split(" ")[0] ?? "") : p.informed,
          },
          {
            name: "Shared",
            value: sharing.shared
              ? sharing.recipients.map((x) => (x === "Participant" ? "Patient app" : x)).join(", ")
              : "Not shared",
          },
        ]}
      />
    </RailCard>
  );
}

export function PlanVersions({ p }: { p: PlanFullDto }) {
  if (!p.versions.length) return null;
  return (
    <RailCard title="Versions">
      <ul className="flex flex-col gap-2 text-small">
        {[...p.versions].reverse().map((v) => (
          <li key={v.id} className="flex items-baseline justify-between gap-3">
            <span className="text-ink-900">
              v{v.version} · {v.id === p.id ? "current" : v.state.toLowerCase()}
            </span>
            <span className="flex items-baseline gap-3 text-ink-500">
              {v.signedAt ? dayOnly(v.signedAt) : "Not signed"}
              {v.signedAt && (
                <Link
                  href={`/therapist/plans/${v.id}?tab=sharing`}
                  className="font-semibold text-accent"
                  aria-label={`Sharing for version ${v.version}`}
                >
                  Sharing
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
    </RailCard>
  );
}

/** The plan as a document: read it here or open the PDF. */
export function PlanDocument({ p }: { p: PlanFullDto }) {
  const { planReport, setPlanReport, go } = useUnified();
  return (
    <RailCard title="Plan report">
      <p className="mb-3 text-small text-ink-500">The treatment plan as a finished document.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="soft"
          onClick={() => {
            setPlanReport(!planReport);
            go("plan");
          }}
        >
          <FileText className="size-4" aria-hidden="true" />
          {planReport ? "Back to the plan" : "View as report"}
        </Button>
        <PlanPdfLink p={p} />
      </div>
    </RailCard>
  );
}

/** The accent card that says what to do next, in whatever tab is open. */
export function NextPanel({
  title = "Next",
  text,
  label,
  href,
  onClick,
}: {
  title?: string;
  text: string;
  label?: string;
  href?: string;
  onClick?: () => void;
}) {
  const look =
    "mt-2.5 inline-flex min-h-9.5 max-w-full cursor-pointer items-center gap-1.5 rounded-control bg-surface px-3.5 py-1.5 text-left text-body font-bold text-accent no-underline transition-transform duration-(--duration-fast) focus-visible:outline-on-accent active:scale-[0.98]";
  const words = (
    <>
      {label} <ArrowRight className="size-4 flex-none" aria-hidden="true" />
    </>
  );
  return (
    <section className="rounded-card bg-accent-fill p-5 text-on-accent">
      <h2 className="text-section font-bold">{title}</h2>
      <p className="mt-1.5 text-small">{text}</p>
      {label &&
        (href ? (
          <a href={href} className={cn(look)}>
            {words}
          </a>
        ) : (
          <button type="button" onClick={onClick} className={look}>
            {words}
          </button>
        ))}
    </section>
  );
}
