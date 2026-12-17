"use client";

import { Info, MicOff, ShieldCheck, Video, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconTag, ProgramTag } from "@/components/ui/care-tags";
import { Avatar } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import {
  consentByPatient,
  glance,
  hoursText,
  needsNote,
  REJOIN_MINUTES,
  type ClipDto,
  type ConsentState,
  type TeleRow,
} from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { useDeviceTest } from "../../telehealth/use-device-test";
import { card, ClipThumb, ConsentLine, dayText, firstName, Pairs, RailCard } from "./parts";

export function RecordingCards({
  rows,
  onClip,
  onWriteNote,
  onAddToNote,
  onWithdraw,
}: {
  rows: TeleRow[];
  onClip: (r: TeleRow, c: ClipDto) => void;
  onWriteNote: (r: TeleRow) => void;
  onAddToNote: (r: TeleRow) => void;
  onWithdraw: (r: TeleRow) => void;
}) {
  if (!rows.length)
    return (
      <p className="rounded-card border border-dashed border-border-strong p-6 text-small text-ink-500">
        No recordings match. Clips appear here after a call where the patient agreed to recording.
      </p>
    );
  const clips = rows.reduce((n, r) => n + r.clips.length, 0);
  return (
    <div className="flex flex-col gap-4">
      {[...rows].reverse().map((r) => (
        <article key={r.visitId} aria-label={r.patient} className={cn(card, "p-5")}>
          <header className="mb-3 flex flex-wrap items-center gap-3">
            <Avatar name={r.patient} size={48} />
            <div className="min-w-0 flex-1">
              <h2 className="text-section font-bold text-ink-900">
                {r.patient}
                <span className="text-small font-normal text-ink-500">
                  {[r.age, r.suburb, r.companion && `with ${r.companion}`]
                    .filter(Boolean)
                    .map((x) => ` · ${x}`)
                    .join("")}
                </span>
              </h2>
              <p className="text-small text-ink-500">
                {r.visitLabel} · {dayText(r.start)} · {timeOfDay(r.start)}–{timeOfDay(r.end)}
              </p>
            </div>
            <ProgramTag program={r.program} />
            {needsNote(r) ? (
              <IconTag tone="bg-over-bg text-over">Note to write</IconTag>
            ) : (
              <IconTag tone="bg-healthy-bg text-healthy">Note signed</IconTag>
            )}
          </header>
          <ConsentLine by={r.consentBy} how={r.consentHow} at={r.consentAt} />
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {r.clips.map((c) => (
              <li key={c.id} className="overflow-hidden rounded-card border border-border">
                <ClipThumb clip={c} onOpen={() => onClip(r, c)} className="rounded-none" />
                <div className="p-3">
                  <p className="text-small font-bold text-ink-900">{c.title}</p>
                  <p className="text-caption text-ink-500">recorded {timeOfDay(c.recordedAt)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="flex flex-1 items-center gap-2 text-small text-ink-500">
              <MicOff className="size-4" aria-hidden="true" />
              The call itself was not recorded · only{" "}
              {r.clips.length > 1 ? "these clips" : "this clip"}
            </p>
            <Button size="sm" variant="ghost" onClick={() => onWithdraw(r)}>
              Consent withdrawn
            </Button>
            {needsNote(r) ? (
              <>
                <Button size="sm" variant="primary" onClick={() => onWriteNote(r)}>
                  Write note
                </Button>
                <Button
                  size="sm"
                  disabled={r.clips.every((c) => c.inNote)}
                  onClick={() => onAddToNote(r)}
                >
                  {r.clips.every((c) => c.inNote) ? "Added to note" : "Add clip to note"}
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => onWriteNote(r)}>
                View note
              </Button>
            )}
          </div>
        </article>
      ))}
      <p className="text-small text-ink-500">
        {rows.length} session{rows.length > 1 ? "s" : ""} · {clips} clip{clips > 1 ? "s" : ""} ·
        newest first · sessions without recording consent are not shown here
      </p>
    </div>
  );
}

const consentRows: { state: ConsentState; label: string; dot: string }[] = [
  { state: "given", label: "Given", dot: "bg-healthy-dot" },
  { state: "refused", label: "Refused", dot: "bg-over-dot" },
  { state: "not-asked", label: "Not asked yet", dot: "bg-border-strong" },
];

const rules = [
  "Calls are never recorded in full",
  "Clips only with recording consent, 10–60 seconds",
  "Each clip is linked to a goal",
  "Only treating clinicians can watch, and every view is logged",
  "Clips are kept with the clinical record",
  "If consent is withdrawn, clips are hidden and admin is told",
  "Clips are never downloaded or shared outside the care team",
  `After a drop the rejoin link stays open ${REJOIN_MINUTES} minutes`,
];

export function RecordingsRail({
  rows,
  now,
  onConsent,
}: {
  rows: TeleRow[];
  now: number;
  onConsent: (r: TeleRow, given: boolean) => void;
}) {
  const g = glance(rows, now);
  const patients = consentByPatient(rows);
  // Offer the patient who is coming soonest and hasn't been asked.
  const ask = rows
    .filter((r) => r.status === "booked" && Date.parse(r.end) > now)
    .map((r) => patients.find((p) => p.clientId === r.clientId))
    .concat(patients.slice().reverse())
    .find((p) => p?.consent === "not-asked");
  const device = useDeviceTest();
  const next = rows.find((r) => r.status === "booked" && Date.parse(r.end) > now);
  const cell = (value: string, label: string) => (
    <div key={label} className="rounded-control bg-sunken p-3">
      <p className="text-section font-bold text-ink-900">{value}</p>
      <p className="text-caption text-ink-500">{label}</p>
    </div>
  );
  const net =
    typeof navigator === "undefined"
      ? undefined
      : (navigator as Navigator & { connection?: { downlink?: number } }).connection?.downlink;
  return (
    <aside aria-label="Telehealth summary" className="flex flex-col gap-4">
      <RailCard title="Telehealth at a glance" icon={Video} aside="last 30 days">
        <div className="grid grid-cols-2 gap-2">
          {cell(String(g.calls), "calls held")}
          {cell(hoursText(g.totalMin), "total call time")}
          {cell(`${g.avgMin} min`, "average call")}
          {cell(`${g.good} of ${g.calls}`, "good connection")}
          {cell(String(g.drops), "drops")}
          {cell(String(g.movedToPhone), "calls moved to phone")}
        </div>
      </RailCard>

      <RailCard title="Recording consent" icon={ShieldCheck} aside="telehealth patients">
        <ul className="flex flex-col gap-1.5 text-small">
          {consentRows.map((row) => {
            const list = patients.filter((p) => p.consent === row.state);
            return (
              <li key={row.state} className="flex items-center gap-2">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", row.dot)} />
                <span className="min-w-0 flex-1 text-ink-900">
                  {row.label}
                  {list.length > 0 &&
                    ` · ${list
                      .slice(0, 3)
                      .map((p) => firstName(p.patient))
                      .join(", ")}${list.length > 3 ? ` +${list.length - 3}` : ""}`}
                </span>
                <strong>{list.length}</strong>
              </li>
            );
          })}
        </ul>
        {ask && (
          <Button size="sm" className="mt-3" onClick={() => onConsent(ask, true)}>
            Record {firstName(ask.patient)}&rsquo;s signed consent
          </Button>
        )}
      </RailCard>

      <RailCard title="Before your next call" icon={Wifi}>
        <Pairs
          rows={[
            [
              "Camera",
              device.tested ? (device.camera ? "Working" : "Not available") : "Not tested",
            ],
            [
              "Microphone",
              device.tested ? (device.microphone ? "Working" : "Not available") : "Not tested",
            ],
            ["Internet", net ? `${net} Mbps` : "Unknown"],
            [
              "Next call",
              next
                ? `${firstName(next.patient)} · ${timeOfDay(next.start)} ${dayText(next.start)}`
                : "None booked",
            ],
          ]}
        />
        <Button
          size="sm"
          className="mt-3"
          loading={device.testing}
          onClick={() => void device.test()}
        >
          Test camera and microphone
        </Button>
      </RailCard>

      <RailCard title="Rules" icon={Info}>
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-small text-ink-700">
          {rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </RailCard>
    </aside>
  );
}
