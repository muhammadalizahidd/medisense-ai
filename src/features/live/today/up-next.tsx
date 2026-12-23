"use client";

import { isPracticeId } from "@/lib/admin-flow/live-visits";
import {
  ArrowRight,
  CalendarCheck,
  CircleAlert,
  Hand,
  MapPin,
  ShieldCheck,
  Video,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ProgramTag, SettingTag } from "@/components/ui/care-tags";
import { CheckTile } from "@/components/ui/check-tile";
import { Tag } from "@/components/ui/tag";
import { useResource } from "@/lib/live/client";
import { joinOpensAt } from "@/lib/live/telehealth";
import { timeOfDay } from "@/lib/live/time";
import type { WorkspaceDto, WsVisit } from "@/lib/live/workspace";
import type { Briefing } from "../visit-sheet";
import { VisitBrief } from "../visit-brief";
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
  const brief = useResource<{ briefing: Briefing }>(
    isPracticeId(visit.id) ? null : `/api/visits/${visit.id}/briefing`,
  );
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

      <VisitBrief
        visitId={visit.id}
        briefing={b}
        loading={brief.loading}
        onDrafted={brief.reload}
      />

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
