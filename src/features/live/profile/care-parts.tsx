"use client";

import { ClipboardCheck, Home, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ClientDetailDto } from "@/lib/live/types";

const BNE = "Australia/Brisbane";
export const DAY = 86_400_000;
export const bne = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: BNE, ...o }).format(new Date(iso));
/** The visit itself, in guided steps: check in, finish, note. */
export const visitHref = (base: Base, id: string) => `${base}/sessions/${id}`;
export type Base = "/care" | "/therapist";
export const OPEN_ASSESSMENT = ["Requested", "Ready", "In Progress", "Paused", "Pending Signature"];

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
