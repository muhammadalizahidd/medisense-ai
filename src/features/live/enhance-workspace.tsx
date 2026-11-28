"use client";

import { CalendarDays, Diamond, FileText, type LucideIcon, Search, UsersRound } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import type { TherapistHomeDto } from "@/lib/live/types";
import type { TherapistEnhanceDto } from "@/lib/live/enhance";
import { shortDate, timeOfDay } from "@/lib/live/time";
import { PatientAiTab, TherapistAiInbox, VisitCheckin } from "./enhance-therapist";

/** A figure at the top of the page, the same card shape as the patient updates card. */
function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-4">
      <span className={cn("grid size-11 flex-none place-items-center rounded-card", tone)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-small font-semibold text-ink-700">{label}</span>
        <span className="block type-display text-h2 leading-tight text-ink-900">{value}</span>
      </span>
    </div>
  );
}

/** The therapist portal's view of the same AI assistants as the therapist app. */
export function AiWorkspace() {
  const home = useResource<TherapistHomeDto>("/api/care/therapist", (e) => e.type === "care");
  const clients = (home.data?.clients ?? []).filter((c) => !c.discharged);
  const [picked, setPicked] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const current = picked ?? clients[0]?.id ?? null;
  const query = q.trim().toLowerCase();
  const listed = clients.filter(
    (c) => !query || `${c.name} ${c.discipline}`.toLowerCase().includes(query),
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(
    new Date(),
  );
  const todayVisits = (home.data?.upcoming ?? []).filter(
    (a) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(
        new Date(a.start),
      ) === today,
  ).length;
  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-4">
        <span className="grid size-12 flex-none place-items-center rounded-card bg-accent-fill text-on-accent">
          <Diamond className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="type-display text-h2 leading-tight text-ink-900">AI assistants</h1>
          <p className="text-small text-ink-700">
            Home coach, pre-visit check-ins, concerns, effectiveness insights, care-team
            coordination and your clinical copilot. AI drafts and suggests; you review, approve and
            sign.
          </p>
        </div>
      </header>
      <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TherapistAiInbox />
        <Stat
          icon={UsersRound}
          label="Active patients"
          value={clients.length}
          tone="bg-accent-tint text-accent"
        />
        <Stat
          icon={CalendarDays}
          label="Today's visits"
          value={todayVisits}
          tone="bg-available-bg text-available"
        />
        <Stat
          icon={FileText}
          label="Notes to write"
          value={home.data?.notesToWrite.length ?? 0}
          tone="bg-watch-bg text-watch"
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <nav
          aria-label="Patients"
          className="flex flex-col overflow-hidden rounded-card border border-border bg-surface lg:sticky lg:top-20"
        >
          <div className="flex flex-col gap-2 border-b border-border p-3">
            <p className="text-section font-semibold text-ink-900">
              My patients <span className="text-ink-500">({clients.length})</span>
            </p>
            <label className="flex h-9 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search patients"
                placeholder="Search patients"
                className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
              />
            </label>
          </div>
          <div className="flex max-h-[70vh] flex-col gap-1.5 overflow-y-auto p-2">
            {listed.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPicked(c.id)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-control border p-2.5 text-left",
                  current === c.id
                    ? "border-accent-fill bg-accent-tint"
                    : "border-transparent hover:bg-sunken",
                )}
              >
                <Avatar name={c.name} size={34} kind="patient" />
                <span className="min-w-0">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {c.name}
                  </span>
                  <span className="block truncate text-caption text-ink-500">{c.discipline}</span>
                </span>
              </button>
            ))}
            {!listed.length && (
              <p className="px-2 py-4 text-center text-small text-ink-500">No patients match.</p>
            )}
          </div>
        </nav>
        <section aria-label="Assistants" className="relative flex min-w-0 flex-col gap-4">
          {current && <WebCheckins key={`c-${current}`} clientId={current} />}
          {current && <PatientAiTab key={current} clientId={current} />}
        </section>
      </div>
    </div>
  );
}

/** Pre-visit check-ins for the patient's upcoming visits, the same controls as the app's visit sheet. */
function WebCheckins({ clientId }: { clientId: string }) {
  const r = useResource<TherapistEnhanceDto>(
    `/api/enhance?clientId=${clientId}`,
    (e) => e.type === "care",
  );
  const visits = r.data?.upcoming ?? [];
  if (!visits.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="label-caps text-ink-500">Pre-visit check-ins</p>
      {/* One visit takes the full width; two sit side by side. */}
      <div className={cn("grid grid-cols-1 gap-3", visits.length > 1 && "xl:grid-cols-2")}>
        {visits.slice(0, 2).map((v) => (
          <div key={v.id} className="relative">
            <p className="mb-1 text-caption text-ink-700">
              {v.service} · {shortDate(v.start)}, {timeOfDay(v.start)}
            </p>
            <VisitCheckin clientId={clientId} appointmentId={v.id} />
          </div>
        ))}
      </div>
    </div>
  );
}
