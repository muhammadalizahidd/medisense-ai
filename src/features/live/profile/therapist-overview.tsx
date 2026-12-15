"use client";

import { ArrowRight, Check, Hand, MessageSquare, Plus, TriangleAlert, Video } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { shortDate, timeOfDay } from "@/lib/live/time";
import type { AssessRow } from "@/lib/live/assess";
import type { PlanRow } from "@/lib/live/tplan";
import type { AppointmentDto, ClientDetailDto, MessageDto, NeedDto } from "@/lib/live/types";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { Chip, FactList, FigureTile, RailCard } from "../unified/bits";
import { visitHref } from "./care-parts";

/** A date that may be missing or not a full date. */
function day(iso: string | null | undefined) {
  return iso && !Number.isNaN(Date.parse(iso)) ? shortDate(iso) : "—";
}

const STEPS = ["Assessment", "Plan", "Sessions", "Review", "Discharge"] as const;

type Stage = {
  /** Index of the step in progress; steps before it are done. */
  at: number;
  tone: "current" | "watch";
  chip: string;
  chipTone: "available" | "watch" | "over" | "healthy";
  label: string;
  action: { label: string; href: string } | { label: string; tab: "therapies" };
};

/** Where one therapy is, from the plan and assessment on the patient's record. */
function stageOf(
  need: NeedDto,
  plan: PlanRow | undefined,
  assessment: AssessRow | undefined,
  held: number,
  patientId: string,
): Stage {
  const care = `/therapist/patients/${patientId}`;
  if (need.status === "needs-therapist" || need.status === "waiting")
    return {
      at: 0,
      tone: "watch",
      chip: "Needs a therapist",
      chipTone: "over",
      label: "Therapist",
      action: { label: "Match therapist", tab: "therapies" },
    };
  if (!plan) {
    const signed = Boolean(assessment?.signedAt);
    return {
      at: signed ? 1 : 0,
      tone: signed ? "current" : "watch",
      chip: signed ? "Plan to write" : assessment ? "Report to sign" : "Assessment",
      chipTone: signed ? "available" : "watch",
      label: signed ? "Plan" : "Assessment",
      action: assessment
        ? { label: "Open", href: `/therapist/assessments/${assessment.id}` }
        : { label: "Open", href: care },
    };
  }
  if (plan.reviewOverdue)
    return {
      at: 3,
      tone: "watch",
      chip: `Plan review overdue · ${day(plan.reviewDate)}`,
      chipTone: "over",
      label: "Review",
      action: { label: "Start review", href: `${care}/review` },
    };
  return {
    at: 2,
    tone: "current",
    chip: held >= plan.planned && plan.planned > 0 ? "Review due" : "Sessions",
    chipTone: "available",
    label: "Sessions",
    action: {
      label: `Open ${need.discipline === "Occupational Therapy" ? "OT " : ""}care`,
      href: care,
    },
  };
}

function StepBar({ stage, held, planned }: { stage: Stage; held: number; planned: number }) {
  return (
    <ol className="mt-4 grid grid-cols-5 gap-2" aria-label="Where this therapy is">
      {STEPS.map((s, i) => {
        const done = i < stage.at;
        const now = i === stage.at;
        const partial = now && s === "Sessions" && planned > 0 ? Math.min(1, held / planned) : 0;
        return (
          <li key={s} className="min-w-0">
            <span
              aria-hidden="true"
              className="relative block h-1.5 overflow-hidden rounded-full bg-track"
            >
              <span
                className={cn(
                  "absolute inset-y-0 left-0 rounded-full",
                  done
                    ? "w-full bg-accent-fill"
                    : now && stage.tone === "watch"
                      ? "w-full bg-watch-dot"
                      : "bg-accent-fill",
                )}
                style={
                  now && !done && stage.tone !== "watch"
                    ? { width: `${Math.max(partial, 0.35) * 100}%` }
                    : undefined
                }
              />
            </span>
            <span
              className={cn(
                "mt-1.5 block truncate text-small",
                now
                  ? stage.tone === "watch"
                    ? "font-semibold text-watch"
                    : "font-semibold text-accent"
                  : "text-ink-500",
              )}
            >
              {s}
              {now && s === "Sessions" && planned > 0 ? ` · ${held} of ${planned} held` : ""}
              {now && s === "Review" && stage.tone === "watch" ? " · overdue" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function TherapyIcon({ discipline }: { discipline: string }) {
  const Icon = /speech/i.test(discipline) ? MessageSquare : Hand;
  return <Icon className="size-5" />;
}

function TherapyCard({
  need,
  plan,
  assessment,
  held,
  patientId,
  therapist,
  openTab,
}: {
  need: NeedDto;
  plan: PlanRow | undefined;
  assessment: AssessRow | undefined;
  held: number;
  patientId: string;
  therapist: string;
  openTab: (t: "therapies") => void;
}) {
  const stage = stageOf(need, plan, assessment, held, patientId);
  return (
    <article className="rounded-card border border-border bg-surface p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 flex-none items-center justify-center rounded-control bg-healthy-bg text-healthy"
          >
            <TherapyIcon discipline={need.discipline} />
          </span>
          <div className="min-w-0">
            <h3 className="text-section font-bold text-ink-900">{need.support}</h3>
            <p className="text-small text-ink-500">
              {[
                need.therapistName,
                need.location,
                need.frequency.toLowerCase(),
                plan ? `plan ${plan.ref} v${plan.version}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Chip tone={stage.chipTone}>{stage.chip}</Chip>
          {"href" in stage.action ? (
            <ButtonLink href={stage.action.href} variant="primary">
              {stage.action.label} <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          ) : (
            <Button variant="primary" onClick={() => openTab("therapies")}>
              {stage.action.label} <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </header>
      <StepBar stage={stage} held={held} planned={plan?.planned ?? 0} />
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FigureTile
          label="Goals"
          value={plan ? `${plan.achieved} of ${plan.goals} met` : "No plan yet"}
        />
        <FigureTile
          label="Sessions"
          value={
            plan && plan.planned
              ? `Session ${Math.min(held + 1, plan.planned)} of ${plan.planned}`
              : `${held} held`
          }
        />
        <FigureTile label="Therapist" value={therapist || "Not matched"} />
        <FigureTile
          label="Plan review"
          tone={plan?.reviewOverdue ? "over" : "default"}
          value={
            plan
              ? plan.reviewOverdue
                ? `Overdue · was ${day(plan.reviewDate)}`
                : day(plan.reviewDate)
              : "—"
          }
        />
      </dl>
    </article>
  );
}

type Item = {
  count: number;
  tone: "over" | "watch" | "neutral";
  title: string;
  sub: string;
  action: ReactNode;
};

/** The Overview for a therapist: each therapy and where it is, what needs doing, and who and when. */
export function TherapistOverview({
  p,
  profile,
  plans,
  assessments,
  visits,
  next,
  now,
  conversationId,
  unread,
  openTab,
  addTherapy,
  bookVisit,
}: {
  p: ClientDetailDto;
  profile: PatientSummaryDto | undefined;
  plans: PlanRow[];
  assessments: AssessRow[];
  visits: AppointmentDto[];
  next: AppointmentDto | null;
  now: number;
  conversationId: string | null;
  unread: number;
  openTab: (t: "therapies" | "visits" | "details") => void;
  addTherapy: () => void;
  bookVisit: () => void;
}) {
  const messages = useResource<{ messages: MessageDto[] }>(
    conversationId ? `/api/conversations/${conversationId}/messages` : null,
    (e) => e.type === "message",
  );
  const base = "/therapist" as const;
  const done = visits.filter((v) => v.status === "completed");
  const toClose = visits.filter((v) => v.status === "booked" && new Date(v.end).getTime() < now);
  const noteMissing = done.filter((v) => !v.note || v.note.status === "Draft");
  const attendance = {
    attended: done.length,
    dna: visits.filter((v) => v.status === "no-show").length,
    cancelled: visits.filter((v) => v.status === "cancelled" || v.status === "late-cancelled")
      .length,
    ahead: visits.filter((v) => v.status === "booked" && new Date(v.end).getTime() >= now).length,
  };
  const heldFor = (n: NeedDto) => done.filter((v) => v.discipline === n.discipline).length;
  const overdue = plans.filter((x) => x.reviewOverdue);
  const toSign = assessments.filter((a) => a.status === "Pending Signature" && !a.signedAt);
  const waiting = p.needs.filter((n) => n.status === "needs-therapist" || n.status === "waiting");
  const expired = (profile?.contacts ?? []).filter((c) => c.state === "Expired");
  const follow = p.needs.length === 0;
  const items: Item[] = [
    ...(toClose.length
      ? [
          {
            count: toClose.length,
            tone: "watch" as const,
            title: "Visits to close off",
            sub: "Mark attended, did not attend or cancelled",
            action: (
              <Button variant="secondary" onClick={() => openTab("visits")}>
                Close off
              </Button>
            ),
          },
        ]
      : []),
    ...(noteMissing.length
      ? [
          {
            count: noteMissing.length,
            tone: "watch" as const,
            title: "Session notes to write",
            sub: `Oldest ${day(noteMissing.at(-1)?.start)}`,
            action: (
              <ButtonLink href={`${base}/documentation`} variant="secondary">
                Write notes
              </ButtonLink>
            ),
          },
        ]
      : []),
    ...overdue.map((x) => ({
      count: 1,
      tone: "over" as const,
      title: `${x.support} plan review overdue`,
      sub: `Was due ${day(x.reviewDate)} · ${x.ref}`,
      action: (
        <ButtonLink href={`${base}/patients/${p.id}/review`} variant="secondary">
          Start review
        </ButtonLink>
      ),
    })),
    ...toSign.map((a) => ({
      count: 1,
      tone: "watch" as const,
      title: `${a.support} assessment report to sign`,
      sub: `${a.clinician} · ${a.ref}`,
      action: (
        <ButtonLink href={`${base}/assessments/${a.id}`} variant="secondary">
          Open
        </ButtonLink>
      ),
    })),
    ...waiting.map((n) => ({
      count: 1,
      tone: "watch" as const,
      title: `${n.support} needs a therapist`,
      sub: "Waiting to be matched",
      action: (
        <Button variant="secondary" onClick={() => openTab("therapies")}>
          Match
        </Button>
      ),
    })),
    ...expired.map((c) => ({
      count: 1,
      tone: "neutral" as const,
      title: "Contact authority expired",
      sub: `${c.name} (${c.role.toLowerCase()})`,
      action: (
        <Button variant="secondary" onClick={() => openTab("details")}>
          Verify
        </Button>
      ),
    })),
  ];
  const careConsent = (profile?.consents ?? []).find((c) => /care/i.test(c.label));
  const start = [
    {
      title: "Personal details",
      sub: "Name, date of birth",
      done: Boolean(p.name && p.dateOfBirth),
    },
    {
      title: "Phone and address",
      sub: [p.phone, p.suburb].filter(Boolean).join(" · ") || "Needed to book home visits",
      done: Boolean(p.phone && p.suburb),
    },
    {
      title: "Emergency contact",
      sub: "Needed before the first home visit",
      done: Boolean(p.emergencyContact),
    },
    {
      title: "Consent: care & privacy",
      sub: "Record before the assessment",
      done: careConsent?.state === "Given",
    },
    { title: "Funding", sub: p.funding || "Not set", done: Boolean(p.funding) },
  ];
  const missing = profile?.completeness.missing ?? p.missing;
  const percent = profile?.completeness.percent ?? p.completeness;

  const consents = (profile?.consents ?? []).slice(0, 5);
  const tone = (s: string) =>
    s === "Given" ? "healthy" : s === "Refused" || s === "Withdrawn" ? "over" : "neutral";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {percent !== null && percent < 100 && missing.length > 0 && (
          <div
            role="note"
            className="flex flex-wrap items-center gap-3 rounded-card border border-watch-dot bg-watch-bg px-5 py-3 text-small text-ink-900"
          >
            <TriangleAlert className="size-4 flex-none text-watch" aria-hidden="true" />
            <span>
              <strong>
                Profile {percent}% · {missing.length} missing:
              </strong>{" "}
              {missing.join(" · ").toLowerCase()}
            </span>
            <button
              type="button"
              onClick={() => openTab("details")}
              className="ml-auto cursor-pointer font-bold text-accent hover:underline"
            >
              Complete →
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-h2 font-bold text-ink-900">
            {p.needs.length === 1 ? "Therapy" : "Therapies"}{" "}
            <span className="text-small font-normal text-ink-500">
              {p.needs.length} active
              {p.needs.length > 1
                ? " · each opens its own care: assessment, plan, sessions, review, discharge"
                : ""}
            </span>
          </h2>
          {p.needs.length > 0 && (
            <Button variant="secondary" size="sm" onClick={addTherapy}>
              <Plus className="size-4" aria-hidden="true" /> Add therapy
            </Button>
          )}
        </div>

        {follow ? (
          <div className="rounded-card border border-border bg-surface px-6 py-12 text-center">
            <h3 className="type-display text-h2 text-ink-900">No therapy yet</h3>
            <p className="mx-auto mt-2 max-w-md text-small text-ink-500">
              Add a therapy to start: choose the service, setting and how often, then match a
              therapist. The first visit is the assessment.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="secondary" onClick={() => openTab("details")}>
                Link a referral
              </Button>
              <Button variant="primary" onClick={addTherapy}>
                <Plus className="size-4" aria-hidden="true" /> Add therapy
              </Button>
            </div>
          </div>
        ) : (
          p.needs.map((n) => (
            <TherapyCard
              key={n.id}
              need={n}
              plan={plans.find((x) => x.needId === n.id)}
              assessment={assessments.find((a) => a.needId === n.id)}
              held={heldFor(n)}
              patientId={p.id}
              therapist={n.therapistName ?? ""}
              openTab={openTab}
            />
          ))
        )}

        {follow && (
          <section
            aria-label="Getting started"
            className="rounded-card border border-border bg-surface p-5"
          >
            <h2 className="text-h2 font-bold text-ink-900">
              Getting started{" "}
              <span className="text-small font-normal text-ink-500">
                {start.filter((x) => x.done).length} of {start.length} done
              </span>
            </h2>
            <ul className="mt-3 divide-y divide-border">
              {start.map((x) => (
                <li key={x.title} className="flex items-center gap-4 py-3">
                  <span
                    className={cn(
                      "flex size-10 flex-none items-center justify-center rounded-control font-bold",
                      x.done ? "bg-healthy-bg text-healthy" : "bg-watch-bg text-watch",
                    )}
                  >
                    {x.done ? <Check className="size-4" aria-hidden="true" /> : "!"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body text-ink-900">{x.title}</p>
                    <p className="text-small text-ink-500">{x.sub}</p>
                  </div>
                  <Button variant="secondary" onClick={() => openTab("details")}>
                    {x.done ? "Edit" : "Add"}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          aria-label="Needs doing"
          hidden={follow}
          className="rounded-card border border-border bg-surface p-5"
        >
          <h2 className="text-h2 font-bold text-ink-900">
            Needs doing{" "}
            <span className="text-small font-normal text-ink-500">
              {items.length === 0
                ? "nothing waiting"
                : `${items.length} item${items.length === 1 ? "" : "s"}`}
            </span>
          </h2>
          {items.length > 0 && (
            <ul className="mt-3 divide-y divide-border">
              {items.map((it, i) => (
                <li key={i} className="flex items-center gap-4 py-3">
                  <span
                    className={cn(
                      "flex size-10 flex-none items-center justify-center rounded-control text-body font-bold",
                      it.tone === "over"
                        ? "bg-over-bg text-over"
                        : it.tone === "watch"
                          ? "bg-watch-bg text-watch"
                          : "bg-sunken text-ink-700",
                    )}
                  >
                    {it.count}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body text-ink-900">{it.title}</p>
                    <p className="text-small text-ink-500">{it.sub}</p>
                  </div>
                  {it.action}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4" aria-label="Patient summary">
        {follow && (
          <RailCard title="Other tabs">
            <p className="text-small text-ink-500">
              Therapies, Visits and Documents show a short “nothing yet” message with one button
              (Add therapy · Book visit · Upload). Details and History work as normal.
            </p>
          </RailCard>
        )}
        {next ? (
          <section className="rounded-card bg-accent-fill p-5 text-on-accent">
            <h2 className="text-section font-bold">Next visit</h2>
            <p className="mt-1 flex flex-wrap items-center gap-1 text-small">
              {shortDate(next.start)}, {timeOfDay(next.start)} ·{" "}
              {next.discipline === "Occupational Therapy" ? "OT" : next.discipline}
              {next.series ? ` session ${next.series.index} of ${next.series.total}` : ""}
              {next.modality === "Telehealth" && (
                <Video className="size-4" aria-label="Telehealth" />
              )}{" "}
              · {next.therapistName}
            </p>
            <ButtonLink href={visitHref(base, next.id)} variant="secondary" className="mt-4">
              Open visit <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          </section>
        ) : (
          <RailCard title="Next visit">
            <p className="text-small text-ink-500">None booked yet</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={bookVisit}>
              Book visit
            </Button>
          </RailCard>
        )}

        {conversationId && (
          <RailCard
            title="Messages"
            aside={unread > 0 ? <Chip tone="watch">{unread} unread</Chip> : undefined}
          >
            <ul className="flex flex-col gap-3 text-small">
              {(messages.data?.messages ?? [])
                .slice(-2)
                .reverse()
                .map((m) => (
                  <li
                    key={m.id}
                    className="border-b border-dashed border-border-strong pb-3 last:border-0 last:pb-0"
                  >
                    <p className="font-bold text-ink-900">{m.senderName}</p>
                    <p className="line-clamp-2 text-ink-700">
                      “{m.body}” · {day(m.createdAt)}
                    </p>
                  </li>
                ))}
              {messages.data && messages.data.messages.length === 0 && (
                <li className="text-ink-500">No messages yet.</li>
              )}
            </ul>
            <Link
              href={`/messages?c=${conversationId}`}
              className="mt-3 inline-flex items-center gap-1 text-small font-bold text-accent hover:underline"
            >
              Open all messages <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </RailCard>
        )}

        <RailCard
          title="Attendance"
          aside={<span className="text-small text-ink-500">all therapies</span>}
        >
          <FactList
            rows={[
              { name: "Attended", value: attendance.attended },
              { name: "Did not attend", value: attendance.dna },
              { name: "Cancelled", value: attendance.cancelled },
              toClose.length
                ? {
                    name: "Not closed off",
                    value: <span className="text-watch">{toClose.length}</span>,
                  }
                : { name: "Booked ahead", value: attendance.ahead },
            ]}
          />
        </RailCard>

        <RailCard title="Contacts">
          {(profile?.contacts ?? []).length === 0 ? (
            <p className="text-small text-ink-500">No contacts yet.</p>
          ) : (
            <ul className="flex flex-col gap-3 text-small">
              {(profile?.contacts ?? []).slice(0, 4).map((c) => (
                <li
                  key={c.id}
                  className="flex items-start justify-between gap-3 border-b border-dashed border-border-strong pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-ink-900">
                      {c.name} · {c.role.toLowerCase()}
                    </p>
                    {c.responsibilities.length > 0 && (
                      <p className="text-ink-500">{c.responsibilities.join(" · ").toLowerCase()}</p>
                    )}
                  </div>
                  <Chip
                    tone={
                      c.state === "Verified"
                        ? "healthy"
                        : c.state === "Expired" || c.state === "Revoked"
                          ? "over"
                          : "watch"
                    }
                  >
                    {c.state}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
        </RailCard>

        <RailCard title="Consent">
          {consents.length === 0 ? (
            <p className="text-small text-ink-500">None recorded.</p>
          ) : (
            <ul className="flex flex-col gap-2.5 text-small">
              {consents.map((c) => (
                <li
                  key={c.key}
                  className="flex items-center justify-between gap-3 border-b border-dashed border-border-strong pb-2.5 last:border-0 last:pb-0"
                >
                  <span className="text-ink-900">{c.label}</span>
                  <Chip tone={tone(c.state)}>
                    {c.state === "Not asked" ? "Not given" : c.state}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
        </RailCard>

        <RailCard title="Funding">
          <FactList
            rows={[
              {
                name: p.funding,
                value: p.management ? p.management.replace("Managed", "managed") : "—",
              },
            ]}
          />
        </RailCard>
      </aside>
    </div>
  );
}
