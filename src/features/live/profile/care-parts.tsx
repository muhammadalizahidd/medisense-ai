"use client";

import {
  ClipboardCheck,
  ArrowLeft,
  CalendarCheck,
  FileText,
  Home,
  MessageCircle,
  TrendingUp,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { KpiLabel } from "@/components/ui/kpi-icon";
import { Avatar } from "@/components/ui/premium";
import {} from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { episodeTone, reportTone, type EpisodeRow, type ReportRow } from "@/lib/live/progress";
import { ageLabel, shortDate, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ClientDetailDto } from "@/lib/live/types";
import { EmptyNote, ErrorNote, LiveBadge, Panel, Skeleton, StageTag } from "../bits";
import {} from "../care-sheets";
import {} from "../client-detail";
import {} from "../clinical-panel";
import {} from "../conversations";
import {} from "../patient-actions";
import {} from "../therapist-funding";
import {} from "../visit-list";

const BNE = "Australia/Brisbane";
export const DAY = 86_400_000;
export const bne = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: BNE, ...o }).format(new Date(iso));
/** The visit itself, in guided steps: check in, finish, note. */
export const visitHref = (base: Base, id: string) => `${base}/sessions/${id}`;
export type Base = "/care" | "/therapist";
export const OPEN_ASSESSMENT = ["Requested", "Ready", "In Progress", "Paused", "Pending Signature"];

/**
 * The patient's cover: their portrait and name, and a line through their care from the last visit,
 * through today, to the next one. The timeline is the one thing on the page meant to stand out.
 */
export function Cover({
  p,
  now,
  next,
  lastSeen,
  conversationId,
  onDischarge,
  assess,
  base,
  extra,
}: {
  base: Base;
  /** Office-only actions: funding, status, what intake still has to finish. */
  extra?: ReactNode;
  p: ClientDetailDto;
  now: number;
  next: AppointmentDto | null;
  lastSeen: AppointmentDto | null;
  conversationId: string | null;
  onDischarge: () => void;
  /** Start or continue the assessment: the first thing to do for a new patient. */
  assess: ReactNode;
}) {
  const age = now ? ageLabel(p.dateOfBirth, new Date(now)) : null;
  const tele = next?.modality === "Telehealth";
  return (
    <section
      aria-label={p.name}
      className="mb-6 overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-col gap-6 px-5 pt-5 pb-6 md:px-8 md:pt-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={base === "/care" ? "/care" : "/therapist/patients"}
            className="inline-flex items-center gap-1.5 text-small font-semibold text-ink-700 hover:text-ink-900 hover:no-underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Patients
          </Link>
          <LiveBadge />
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <Avatar
              name={p.name}
              src={p.photoUrl}
              size={96}
              kind="patient"
              className="ring-4 ring-accent-tint"
            />
            <div className="min-w-0">
              <h1 className="type-display text-h1 leading-tight text-ink-900 md:text-[44px]">
                {p.name}
              </h1>
              <p className="mt-1.5 text-body text-ink-700">
                {[age, `${p.suburb}, ${p.region}`, p.funding].filter(Boolean).join("  ·  ")}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <StageTag stage={p.stage} />
                {p.mrn && (
                  <span className="rounded-tag border border-border-strong px-2 py-0.5 font-mono text-caption text-ink-700">
                    {p.mrn}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!p.discharged && assess}
            {next && (
              <ButtonLink
                href={visitHref(base, next.id)}
                variant={assess ? "secondary" : "primary"}
              >
                {tele ? (
                  <Video className="size-4" aria-hidden="true" />
                ) : (
                  <CalendarCheck className="size-4" aria-hidden="true" />
                )}
                Open next visit
              </ButtonLink>
            )}
            {base === "/therapist" &&
              p.needs.some((n) => n.discipline === "Occupational Therapy") && (
                <ButtonLink href={`/therapist/patients/${p.id}/review`}>
                  <FileText className="size-4" aria-hidden="true" />
                  Progress review
                </ButtonLink>
              )}
            {conversationId && (
              <ButtonLink href={`/messages?c=${conversationId}`}>
                <MessageCircle className="size-4" aria-hidden="true" />
                Message
              </ButtonLink>
            )}
            {extra}
            {!p.discharged && (
              <Button variant="ghost" onClick={onDischarge} className="text-over">
                Discharge
              </Button>
            )}
          </div>
        </div>
      </div>

      <CareLine now={now} lastSeen={lastSeen} next={next} />
    </section>
  );
}

/** Last visit, today, next visit on one line, so where this patient is in their care reads at once. */
export function CareLine({
  now,
  lastSeen,
  next,
}: {
  now: number;
  lastSeen: AppointmentDto | null;
  next: AppointmentDto | null;
}) {
  const days = (iso: string) => Math.round(Math.abs(Date.parse(iso) - now) / DAY);
  const stops: {
    key: string;
    label: string;
    when: string;
    detail: string;
    on: boolean;
    icon?: ReactNode;
  }[] = [
    {
      key: "last",
      label: "Last seen",
      when: lastSeen
        ? bne(lastSeen.start, { weekday: "short", day: "numeric", month: "short" })
        : "Not yet",
      detail: lastSeen
        ? `${days(lastSeen.start) === 0 ? "Today" : `${days(lastSeen.start)} days ago`}${lastSeen.note?.status === "Final" ? ", note signed" : ", note open"}`
        : "No completed visits",
      on: Boolean(lastSeen),
    },
    {
      key: "today",
      label: "Today",
      when: now
        ? bne(new Date(now).toISOString(), { weekday: "short", day: "numeric", month: "short" })
        : "",
      detail: "",
      on: true,
    },
    {
      key: "next",
      label: "Next visit",
      when: next
        ? `${bne(next.start, { weekday: "short", day: "numeric", month: "short" })}, ${timeOfDay(next.start)}`
        : "Not booked",
      detail: next
        ? `${days(next.start) === 0 ? "Today" : days(next.start) === 1 ? "Tomorrow" : `In ${days(next.start)} days`}, ${next.modality === "Telehealth" ? "video visit" : "home visit"}`
        : "Book from the schedule",
      on: Boolean(next),
      icon: next ? (
        next.modality === "Telehealth" ? (
          <Video className="size-3.5" aria-hidden="true" />
        ) : (
          <Home className="size-3.5" aria-hidden="true" />
        )
      ) : null,
    },
  ];
  return (
    <ol
      aria-label="Care timeline"
      className="relative grid grid-cols-3 border-t border-border bg-sunken px-5 py-5 md:px-8"
    >
      <span
        aria-hidden="true"
        className="absolute top-[30px] right-[16.66%] left-[16.66%] h-px bg-border-strong"
      />
      {stops.map((s) => (
        <li key={s.key} className="relative flex flex-col items-center gap-1.5 text-center">
          <span
            aria-hidden="true"
            className={cn(
              "z-1 size-3 rounded-full border-2",
              s.key === "today"
                ? "border-accent bg-accent-fill ring-4 ring-accent-tint"
                : s.on
                  ? "border-accent bg-surface"
                  : "border-border-strong bg-surface",
            )}
          />
          <span className="mt-1 text-caption font-semibold text-ink-500">{s.label}</span>
          <span className="flex items-center gap-1.5 text-small font-semibold text-ink-900">
            {s.icon}
            {s.when}
          </span>
          {s.detail && <span className="text-caption text-ink-500">{s.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Figure({
  label,
  value,
  caption,
  tone,
}: {
  label: string;
  value: ReactNode;
  caption?: ReactNode;
  tone?: "over";
}) {
  return (
    <div className="flex flex-col gap-1.5 bg-surface px-4 py-4">
      <KpiLabel label={label} tone={tone} />
      <span
        className={cn("type-display text-h2 leading-none", tone ? "text-over" : "text-ink-900")}
      >
        {value}
      </span>
      {caption && <span className="text-caption text-ink-500">{caption}</span>}
    </div>
  );
}

/** This patient's episodes of care and their reports, from the progress records. */
export function ProgressTab({
  episodes,
  reports,
  loading,
  error,
  onRetry,
  base,
}: {
  base: Base;
  episodes: EpisodeRow[];
  reports: ReportRow[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (error && loading) return <ErrorNote message={error} onRetry={onRetry} />;
  if (loading) return <Skeleton className="h-64" />;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <Panel title="Goals and progress">
        {episodes.length === 0 ? (
          <EmptyNote title="No progress recorded yet.">
            Goals appear here once a treatment plan is in place.
          </EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {episodes.map((e) => {
              const pct = e.goals ? Math.round((e.achieved / e.goals) * 100) : 0;
              return (
                <li key={e.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    href={`${base}/progress/${encodeURIComponent(e.id)}`}
                    className="group flex flex-col gap-2 hover:no-underline"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-small font-semibold text-ink-900 group-hover:text-accent">
                        <TrendingUp className="size-4 text-accent" aria-hidden="true" />
                        {e.service}
                      </span>
                      <Tag
                        tone={episodeTone[e.state] === "outline" ? "outline" : episodeTone[e.state]}
                      >
                        {e.state}
                      </Tag>
                    </span>
                    <span
                      className="h-1.5 overflow-hidden rounded-full bg-sunken"
                      aria-hidden="true"
                    >
                      <span className="block h-full bg-accent-fill" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="flex flex-wrap justify-between gap-2 text-caption text-ink-500">
                      <span>
                        {e.achieved} of {e.goals} goal{e.goals === 1 ? "" : "s"} achieved,{" "}
                        {e.improving} improving
                      </span>
                      {e.reviewDue && (
                        <span className={e.reviewOverdue ? "font-semibold text-over" : undefined}>
                          Review {e.reviewOverdue ? "was due" : "due"} {shortDate(e.reviewDue)}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Reports">
        {reports.length === 0 ? (
          <EmptyNote title="No reports yet.">
            Progress and review reports for this patient appear here.
          </EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {reports.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <Link
                  href={`${base}/progress/reports/${r.id}`}
                  className="group flex items-center gap-3 hover:no-underline"
                >
                  <span className="flex size-9 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-ink-900 group-hover:text-accent">
                      {r.type}
                    </span>
                    <span className="block text-caption text-ink-500">
                      Due {shortDate(r.dueAt)}
                      {r.overdue ? ", overdue" : ""}
                    </span>
                  </span>
                  <Tag tone={reportTone[r.status] === "outline" ? "outline" : reportTone[r.status]}>
                    {r.status}
                  </Tag>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/** One booked visit, quietly: its date, time and kind, and the one button that opens it. */
export function UpcomingRow({ v, base }: { v: AppointmentDto; base: Base }) {
  const tele = v.modality === "Telehealth";
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="flex h-14 w-13 flex-none flex-col items-center justify-center rounded-control border border-border bg-surface">
        <span className="text-label font-semibold text-ink-500">
          {bne(v.start, { weekday: "short" })}
        </span>
        <span className="type-display text-h2 leading-none text-ink-900">
          {bne(v.start, { day: "numeric" })}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-small font-semibold text-ink-900">
          {timeOfDay(v.start)}, {bne(v.start, { month: "long" })}
        </span>
        <span className="flex items-center gap-1.5 text-caption text-ink-500">
          {tele ? (
            <Video className="size-3.5" aria-hidden="true" />
          ) : (
            <Home className="size-3.5" aria-hidden="true" />
          )}
          {tele ? "Video visit" : "Home visit"}, {v.discipline}
        </span>
      </span>
      <Tag tone={v.confirmedByPatient ? "healthy" : "neutral"}>
        {v.confirmedByPatient ? "Patient confirmed" : "Booked"}
      </Tag>
      <ButtonLink href={visitHref(base, v.id)} size="sm">
        Open
      </ButtonLink>
    </li>
  );
}

/** Services of mine with no assessment yet: the first visit starts here, one click away. */
export function StartAssessments({
  clientId,
  name,
  needs,
}: {
  clientId: string;
  name: string;
  needs: ClientDetailDto["needs"];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (!needs.length) return null;
  async function start(needId: string) {
    setBusy(needId);
    try {
      const r = await api<{ id: string }>("/api/care/assessments", {
        body: { clientId, needId, kind: "Initial" },
      });
      router.push(`/therapist/assessments/${r.id}`);
    } catch (e) {
      toast("Couldn't start the assessment", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
      setBusy(null);
    }
  }
  return (
    <>
      {needs.map((n) => (
        <section
          key={n.id}
          className="flex flex-wrap items-center gap-4 rounded-card border-2 border-accent bg-accent-tint px-5 py-4"
        >
          <span className="flex size-12 flex-none items-center justify-center rounded-card bg-accent-fill text-on-accent">
            <ClipboardCheck className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="label-caps text-accent">Step 1 · first visit</p>
            <h2 className="text-section font-semibold text-ink-900">
              Start the initial assessment · {n.support}
            </h2>
            <p className="text-small text-ink-700">
              Four guided steps: setup, findings, report, sign. The treatment plan for {name}{" "}
              follows from it.
            </p>
          </div>
          <Button
            variant="primary"
            className="h-11 px-5"
            loading={busy === n.id}
            onClick={() => void start(n.id)}
          >
            Start assessment
          </Button>
        </section>
      ))}
    </>
  );
}

/** The header's assessment action: continue one that's open, or start the first for my service. */
export function AssessButton({
  clientId,
  open,
  need,
}: {
  clientId: string;
  open: { id: string; status: string } | undefined;
  need: ClientDetailDto["needs"][number] | undefined;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (open) {
    return (
      <ButtonLink href={`/therapist/assessments/${open.id}`} variant="primary">
        <ClipboardCheck className="size-4" aria-hidden="true" />
        Continue assessment
      </ButtonLink>
    );
  }
  if (!need) return null;
  return (
    <Button
      variant="primary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await api<{ id: string }>("/api/care/assessments", {
            body: { clientId, needId: need.id, kind: "Initial" },
          });
          router.push(`/therapist/assessments/${r.id}`);
        } catch (e) {
          toast("Couldn't start the assessment", {
            tone: "error",
            detail: e instanceof Error ? e.message : "Try again.",
          });
          setBusy(false);
        }
      }}
    >
      <ClipboardCheck className="size-4" aria-hidden="true" />
      Start initial assessment
    </Button>
  );
}
