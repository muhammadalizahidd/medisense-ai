"use client";

import { Activity, CircleCheck, CircleDashed, ClipboardCheck, Film, Video } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  checkLabel,
  checksDone,
  clipLength,
  daysLate,
  minutesOf,
  needsNote,
  type ClipDto,
  type TeleRow,
} from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { ClipThumb, dayText, firstName, Pairs, RailCard } from "./parts";

export function DetailRail({
  row,
  now,
  onClip,
  onWriteNote,
}: {
  row: TeleRow;
  now: number;
  onClip: (clip: ClipDto) => void;
  onWriteNote: (row: TeleRow) => void;
}) {
  const mins = minutesOf(row);
  const late = daysLate(row, now);
  const note = needsNote(row)
    ? `${row.note === "draft" ? "Draft to sign" : "To write"}${late ? ` · ${late} days late` : ""}`
    : row.note === "signed"
      ? "Signed"
      : "After the call";
  const open = `/therapist/sessions/${row.visitId}`;
  const clip = row.clips[0];
  return (
    <aside aria-label="Selected visit" className="flex flex-col gap-4">
      <RailCard
        title="Session details"
        icon={Video}
        aside={`${firstName(row.patient)} · ${dayText(row.start)}`}
      >
        <Pairs
          rows={[
            ["Visit", row.visitLabel],
            [
              "Call",
              row.admittedAt && row.endedAt
                ? `${timeOfDay(row.admittedAt)}–${timeOfDay(row.endedAt)} · ${mins} min`
                : `${timeOfDay(row.start)}–${timeOfDay(row.end)}`,
            ],
            [
              "Connection",
              row.endedAt
                ? row.drops
                  ? `${row.drops} drop${row.drops > 1 ? "s" : ""}`
                  : "Good · no drops"
                : row.linkSentAt
                  ? "Link sent"
                  : "Link not sent",
              row.endedAt ? (row.drops ? "text-watch" : "text-healthy") : undefined,
            ],
            ["Note", note, needsNote(row) ? "text-over" : undefined],
          ]}
        />
      </RailCard>

      <RailCard title="Clips" icon={Film} aside={row.clips.length || "none"}>
        {clip ? (
          <>
            <ClipThumb clip={clip} onOpen={() => onClip(clip)} />
            <p className="mt-2 text-small font-semibold text-ink-900">{clip.title}</p>
            <p className="mb-2 text-caption text-ink-500">
              Recorded {timeOfDay(clip.recordedAt)} by {clip.byName} · {clip.goalCode} ·{" "}
              {clipLength(clip.durationSec)}
            </p>
            <Pairs
              rows={[
                ["Consent", `${row.consentBy} · short clips`, "text-healthy"],
                ["Who can watch", "Treating clinicians"],
                ["Kept", "with the clinical record"],
              ]}
            />
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => onClip(clip)}>
                Open clip
              </Button>
              {row.clips.length > 1 && (
                <span className="self-center text-small text-ink-500">
                  + {row.clips.length - 1} more
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="text-small text-ink-500">
            {row.consent === "refused"
              ? "Recording was refused, so no clips are kept."
              : "No clips for this visit."}
          </p>
        )}
      </RailCard>

      {row.timeline.length > 0 && (
        <RailCard title="Call timeline" icon={Activity}>
          <ol className="flex flex-col gap-2 text-small">
            {row.timeline.map((t) => (
              <li key={t.at + t.text} className="flex gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 size-1.5 flex-none rounded-full bg-healthy-dot"
                />
                <span className="text-ink-900">
                  {timeOfDay(t.at)} · {t.text}
                </span>
              </li>
            ))}
          </ol>
        </RailCard>
      )}

      <RailCard
        title="Telehealth checks"
        icon={ClipboardCheck}
        aside={row.checks.length ? `${checksDone(row)} of ${row.checks.length}` : "not started"}
      >
        <ul className="flex flex-col gap-2 text-small">
          {row.checks.map((c) => (
            <li key={c.key} className="flex items-center gap-2">
              {c.at ? (
                <CircleCheck className="size-4 flex-none text-healthy" aria-hidden="true" />
              ) : (
                <CircleDashed className="size-4 flex-none text-ink-500" aria-hidden="true" />
              )}
              <span className="text-ink-900">{checkLabel[c.key]}</span>
              <span className={cn("ml-auto text-caption", c.at ? "text-ink-500" : "text-watch")}>
                {c.at ? timeOfDay(c.at) : "open"}
              </span>
            </li>
          ))}
        </ul>
        {(row.dictations > 0 || row.followUps.length > 0) && (
          <div className="mt-3 text-small text-ink-900">
            {row.dictations > 0 && (
              <p>
                <strong>Dictation</strong> · {row.dictations} recording
                {row.dictations > 1 ? "s" : ""} · {clipLength(row.dictationSec)} · transcript only
              </p>
            )}
            {row.followUps.map((f) => (
              <p key={f.title}>
                <strong>Follow-up</strong> · {f.title}
                {f.done && " · done"}
              </p>
            ))}
          </div>
        )}
        <div className="mt-3 flex gap-2">
          {needsNote(row) && (
            <Button size="sm" variant="primary" onClick={() => onWriteNote(row)}>
              Write note
            </Button>
          )}
          <ButtonLink size="sm" variant="secondary" href={open}>
            Open visit
          </ButtonLink>
        </div>
      </RailCard>
    </aside>
  );
}
