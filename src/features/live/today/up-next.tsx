"use client";

import {
  ArrowRight,
  CalendarCheck,
  CircleAlert,
  Hand,
  MapPin,
  ShieldCheck,
  Video,
} from "lucide-react";
import { useState } from "react";
import { AiDraft } from "@/components/ai/provenance";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag, SettingTag } from "@/components/ui/care-tags";
import { CheckTile } from "@/components/ui/check-tile";
import { Tag } from "@/components/ui/tag";
import { api, useResource } from "@/lib/live/client";
import { joinOpensAt } from "@/lib/live/telehealth";
import { timeOfDay } from "@/lib/live/time";
import type { WorkspaceDto, WsVisit } from "@/lib/live/workspace";
import type { Briefing } from "../visit-sheet";
import { dayKey, minutesBetween, shortDay } from "./dates";

const clip = (text: string, length = 48) =>
  text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;

/** The next visit: who, when, what to read first and the four things to check before leaving. */
export function UpNext({
  visit,
  data,
  now,
  onOpen,
}: {
  visit: WsVisit | null;
  data: WorkspaceDto;
  now: number;
  onOpen: (visit: WsVisit) => void;
}) {
  if (!visit) {
    return (
      <section className="rounded-card border border-l-[5px] border-border border-l-accent-fill bg-surface p-5">
        <p className="text-caption font-bold tracking-[0.05em] text-ink-500 uppercase">Up next</p>
        <p className="mt-2 text-body text-ink-700">No visits booked ahead.</p>
      </section>
    );
  }
  return <Card visit={visit} data={data} now={now} onOpen={onOpen} />;
}

function Card({
  visit,
  data,
  now,
  onOpen,
}: {
  visit: WsVisit;
  data: WorkspaceDto;
  now: number;
  onOpen: (visit: WsVisit) => void;
}) {
  const brief = useResource<{ briefing: Briefing }>(`/api/visits/${visit.id}/briefing`);
  const b = brief.data?.briefing;
  const tele = visit.mode === "Telehealth";
  const when = `${shortDay(visit.start)} · ${timeOfDay(visit.start)}`;
  const room = data.telehealth.find((t) => t.visitId === visit.id);
  const today = dayKey(visit.start) === data.today;
  const start = visit.checkIn ? "Continue visit" : tele ? "Join video visit" : "Start visit";

  return (
    <section
      aria-label="Up next"
      className="rounded-card border border-l-[5px] border-border border-l-accent-fill bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption font-bold tracking-[0.05em] text-ink-500 uppercase">
          {new Date(visit.start).getTime() <= now ? "Happening now" : "Up next"} · {when}
        </p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink size="sm" href={`/therapist/patients/${visit.clientId}`}>
            Open patient
          </ButtonLink>
          <ButtonLink size="sm" variant="primary" href={`/therapist/sessions/${visit.id}`}>
            {start}
            <ArrowRight className="size-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
      {tele && today && now < joinOpensAt(visit.start) && (
        <p className="mt-1 text-right text-caption text-ink-500">
          The video link opens at {timeOfDay(new Date(joinOpensAt(visit.start)))}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-h2 font-bold text-ink-900">
          <button type="button" onClick={() => onOpen(visit)} className="cursor-pointer text-left">
            {visit.clientName}
          </button>
        </h2>
        <ProgramTag program={visit.program} />
        {visit.series && (
          <Tag tone="healthy" icon={CalendarCheck}>
            Session {visit.series.index} of {visit.series.total}
          </Tag>
        )}
        <SettingTag mode={visit.mode} />
        <span className="flex items-center gap-1 text-small text-ink-500">
          <Hand className="size-3.5" aria-hidden="true" />
          {[visit.discipline, visit.suburb, `${minutesBetween(visit.start, visit.end)} min`]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      <Brief visit={visit} briefing={b} loading={brief.loading} onDrafted={brief.reload} />

      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {visit.consent === "Outstanding" || visit.consent === "Needs Review" ? (
          <CheckTile tone="todo" icon={CircleAlert} onClick={() => onOpen(visit)}>
            Consent to confirm
          </CheckTile>
        ) : b && !b.consent ? (
          <CheckTile tone="todo" icon={CircleAlert} onClick={() => onOpen(visit)}>
            Consent not recorded
          </CheckTile>
        ) : (
          <CheckTile tone="fine" icon={ShieldCheck}>
            {b ? "Consent given" : "Checking consent…"}
          </CheckTile>
        )}
        {visit.confirmedByPatient ? (
          <CheckTile tone="fine" icon={ShieldCheck}>
            Confirmed by patient
          </CheckTile>
        ) : (
          <CheckTile tone="todo" icon={CircleAlert} onClick={() => onOpen(visit)}>
            Not confirmed by patient
          </CheckTile>
        )}
        {tele ? (
          <CheckTile tone={room?.link === "Sent" ? "fine" : "todo"} icon={Video}>
            {room?.link === "Sent" ? "Video link sent" : "Video link not sent yet"}
          </CheckTile>
        ) : visit.site?.access ? (
          <CheckTile tone="fine" icon={MapPin} onClick={() => onOpen(visit)}>
            {clip(visit.site.access)}
          </CheckTile>
        ) : (
          <CheckTile tone="todo" icon={CircleAlert} onClick={() => onOpen(visit)}>
            Add access notes
          </CheckTile>
        )}
        {visit.precaution ? (
          <CheckTile
            tone="precaution"
            icon={CircleAlert}
            href={`/therapist/patients/${visit.clientId}`}
          >
            {clip(visit.precaution)}
          </CheckTile>
        ) : (
          <CheckTile tone="fine" icon={ShieldCheck}>
            No precautions recorded
          </CheckTile>
        )}
      </div>
    </section>
  );
}

/** AI's brief where there is one; otherwise the same records, listed by rule. */
function Brief({
  visit,
  briefing,
  loading,
  onDrafted,
}: {
  visit: WsVisit;
  briefing: Briefing | undefined;
  loading: boolean;
  onDrafted: () => void;
}) {
  const ai = useAiEnabled();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/visits/${visit.id}/ai-briefing`, { method: "POST" });
      onDrafted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI isn't available.");
    } finally {
      setBusy(false);
    }
  }

  if (!briefing) {
    return loading ? (
      <div className="mt-3 h-20 animate-pulse rounded-control bg-sunken motion-reduce:animate-none" />
    ) : null;
  }
  if (ai && briefing.ai) {
    return (
      <div className="mt-3">
        <AiDraft label="AI brief" meta="from plan and signed notes · check before the visit">
          <p className="text-small text-ink-900">
            {briefing.ai.points.map((p) => p.text).join(" ")}
          </p>
        </AiDraft>
      </div>
    );
  }
  const goals = briefing.plan?.goals.map((g) => g.description).slice(0, 3) ?? [];
  return (
    <div className="mt-3 rounded-control border border-border bg-sunken px-4 py-3 text-small text-ink-900">
      <p>
        <span className="font-semibold">Last visit: </span>
        {briefing.lastVisit
          ? `${shortDay(briefing.lastVisit.at)} · ${briefing.lastVisit.plan || briefing.lastVisit.summary || "no note yet"}`
          : "none with you yet."}
      </p>
      <p className="mt-0.5">
        <span className="font-semibold">Goals: </span>
        {goals.length ? goals.join(" · ") : "no active plan."}
      </p>
      {ai && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={draft} loading={busy}>
            Draft brief
          </Button>
          {error && (
            <span role="alert" className="text-caption text-over">
              {error}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
