"use client";

import {
  CircleCheck,
  CircleDashed,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Mic,
  Settings,
  Users,
  Video,
  Volume2,
  Wifi,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { Avatar } from "@/components/ui/premium";
import { Tag } from "@/components/ui/tag";
import { api, useNow, useResource } from "@/lib/live/client";
import type { TelehealthDto } from "@/lib/live/telehealth";
import { timeOfDay } from "@/lib/live/time";
import type { VisitDrawerDto } from "@/lib/live/visit-drawer";
import { useDeviceTest } from "../telehealth/use-device-test";
import { SelfView } from "./telehealth-room";
import { VisitBrief } from "./visit-brief";
import type { Briefing } from "./visit-sheet";

/** A short tone on the speakers, so "speaker tested" means a sound was played. */
async function playTone() {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  gain.gain.value = 0.08;
  osc.frequency.value = 660;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  await new Promise((r) => setTimeout(r, 450));
  osc.stop();
  await ctx.close();
}

const dayText = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));

function Chip({
  ok,
  icon: Icon,
  children,
}: {
  ok: boolean | null;
  icon: typeof Mic;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex h-9 items-center gap-2 rounded-full bg-call-tile px-3.5 text-small font-semibold text-call-ink">
      <Icon
        className={
          ok === false
            ? "size-4 text-over-dot"
            : ok
              ? "size-4 text-healthy-dot"
              : "size-4 opacity-60"
        }
        aria-hidden="true"
      />
      {children}
    </span>
  );
}

/**
 * Before the call: the clinician's own camera, real device checks, who is waiting, and what is
 * ready. Nothing records from here, and nothing starts until the clinician lets the patient in.
 */
export function WaitingRoom({
  c,
  visitId,
  busy,
  act,
  onSettings,
}: {
  c: TelehealthDto;
  visitId: string;
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
  onSettings: () => void;
}) {
  const now = useNow() ?? 0;
  const drawer = useResource<VisitDrawerDto>(`/api/visits/${visitId}/drawer`);
  const brief = useResource<{ briefing: Briefing }>(`/api/visits/${visitId}/briefing`);
  const device = useDeviceTest();
  const [speaker, setSpeaker] = useState<boolean | null>(null);
  const [net, setNet] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const d = drawer.data;
  const b = brief.data?.briefing;
  const first = c.patient.split(" ")[0] ?? c.patient;
  const initials = c.patient
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
  const waiting = c.state === "Waiting" && c.guest;
  const mins = c.waitingSince
    ? Math.max(0, Math.round((now - Date.parse(c.waitingSince)) / 60_000))
    : 0;

  async function checks() {
    await device.test();
    await playTone().then(
      () => setSpeaker(true),
      () => setSpeaker(false),
    );
    const t0 = performance.now();
    await fetch("/favicon.ico", { cache: "no-store" }).catch(() => undefined);
    const down = (navigator as Navigator & { connection?: { downlink?: number } }).connection
      ?.downlink;
    setNet(down ? `${down} Mbps` : `${Math.round(performance.now() - t0)} ms`);
  }

  // The visit's own check-in, so starting here records the start time like starting in person.
  async function start() {
    setStarting(true);
    setError(null);
    try {
      const r = await act({ action: "admit" });
      if (!r) return;
      await api(`/api/visits/${visitId}/checkin`, {
        body: { attendees: c.patient, safe: true, notes: "Checked in from the telehealth room" },
      }).catch((e: unknown) => {
        setError(
          e instanceof Error
            ? `${e.message} The patient is in the call; check in from the session when ready.`
            : "Check in from the session when ready.",
        );
      });
    } finally {
      setStarting(false);
    }
  }

  const ready = [
    { ok: device.camera && device.microphone && speaker, text: "Camera, mic and speaker" },
    { ok: Boolean(d?.address), text: `${first}'s address and phone on file` },
    {
      ok: Boolean(d?.contact),
      text: d?.contact
        ? `Emergency contact · ${d.contact.name} (${d.contact.relationship.toLowerCase()})`
        : "Emergency contact",
    },
    { ok: Boolean(b?.plan), text: "Goals and brief loaded" },
  ];
  const done = ready.filter((r) => r.ok).length;
  const rec = c.consents.recording;

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <span className="flex size-16 items-center justify-center rounded-full bg-avatar text-h2 font-bold text-on-avatar">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-title font-bold text-ink-900">
            Telehealth · {waiting ? "ready to join" : "waiting for the patient"}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-700">
            {d?.series && (
              <Tag tone="healthy">
                Session {d.series.index} of {d.series.total}
              </Tag>
            )}
            {d && <ProgramTag program={d.program} />}
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              {dayText(c.start)} · {timeOfDay(c.start)}–{timeOfDay(c.end)}
              {d?.planRef && ` · plan ${d.planRef}`}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink variant="secondary" href={`/therapist/patients/${c.clientId}`}>
            <FolderOpen className="size-4" aria-hidden="true" />
            Patient
          </ButtonLink>
          <Button variant="secondary" onClick={onSettings}>
            <Settings className="size-4" aria-hidden="true" />
            Room settings
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <section
            aria-label="Your camera"
            className="relative overflow-hidden rounded-card bg-call-stage p-4"
          >
            <div className="mb-3 flex flex-wrap gap-2">
              <Chip ok={device.camera} icon={Video}>
                {device.camera === null
                  ? "Camera not tested"
                  : device.camera
                    ? "Your camera"
                    : "No camera"}
              </Chip>
              <Chip ok={device.microphone && device.level > 0.02} icon={Mic}>
                {device.microphone === null
                  ? "Mic not tested"
                  : device.microphone && device.level > 0.02
                    ? "Mic working"
                    : "No sound heard"}
              </Chip>
              <Chip ok={speaker} icon={Volume2}>
                {speaker === null
                  ? "Speaker not tested"
                  : speaker
                    ? "Speaker tested"
                    : "Speaker failed"}
              </Chip>
              <Chip ok={net ? true : null} icon={Wifi}>
                {net ?? "Connection not checked"}
              </Chip>
            </div>
            <SelfView on label={`${c.therapist} (you)`} />
            <div className="mt-3 flex justify-center">
              <Button variant="secondary" loading={device.testing} onClick={checks}>
                Test camera, mic and speaker
              </Button>
            </div>
          </section>

          <section
            aria-label="Waiting room"
            className="rounded-card border border-border bg-surface p-5"
          >
            <h2 className="mb-3 flex items-center gap-2 text-section font-semibold text-ink-900">
              <Users className="size-4.5" aria-hidden="true" />
              Waiting room
            </h2>
            {waiting ? (
              <div className="flex items-center gap-4 rounded-card border border-available/30 bg-available-bg px-4 py-3">
                <Avatar name={c.guest?.name ?? c.patient} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="text-body font-semibold text-ink-900">{c.guest?.name} is waiting</p>
                  <p className="text-small text-ink-700">
                    {c.waitingSince && `joined ${timeOfDay(c.waitingSince)} `}
                    {c.device && `· ${c.device.network === "good" ? "good" : "weak"} connection`}
                    {c.device && !c.device.camera && " · camera off"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-small font-semibold text-available">
                  <Clock className="size-3.5" aria-hidden="true" />
                  {mins} min
                </span>
              </div>
            ) : (
              <p className="text-small text-ink-500">
                {c.linkSent
                  ? "Nobody has joined yet."
                  : "No join link has been sent. Open Room settings to send one."}
              </p>
            )}
            <p className="mt-3 text-small text-ink-500">
              Only you can let {first} in. Others join only if you add them.
            </p>
          </section>
        </div>

        <aside className="flex flex-col gap-4" aria-label="Visit summary">
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-3 text-section font-semibold text-ink-900">This visit</h2>
            <dl className="flex flex-col gap-2.5 text-small">
              {d?.series && (
                <Row
                  k="Session"
                  v={`${d.series.index} of ${d.series.total} · ${d.visit.discipline}`}
                />
              )}
              <Row k="Time" v={`${timeOfDay(c.start)}–${timeOfDay(c.end)}`} />
              <Row
                k="Link"
                v={c.linkSent ? (waiting ? "Sent · opened" : "Sent · not opened yet") : "Not sent"}
              />
            </dl>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-section font-semibold text-ink-900">
              <ClipboardCheck className="size-4.5" aria-hidden="true" />
              Ready to start
              <span className="ml-auto rounded-full bg-healthy-bg px-2.5 py-0.5 text-caption font-semibold text-healthy">
                {done} of {ready.length}
              </span>
            </h2>
            <ul className="flex flex-col divide-y divide-border text-small">
              {ready.map((r) => (
                <li key={r.text} className="flex items-center gap-2.5 py-2.5 first:pt-0">
                  {r.ok ? (
                    <CircleCheck className="size-4.5 text-healthy" aria-hidden="true" />
                  ) : (
                    <CircleDashed className="size-4.5 text-ink-400" aria-hidden="true" />
                  )}
                  <span className="text-ink-900">{r.text}</span>
                  {!r.ok && <span className="sr-only">not yet</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-small text-ink-500">
              Telehealth consent is asked in the first minute and ticked in the call.
            </p>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-2 text-section font-semibold text-ink-900">Recording</h2>
            <p className="text-small text-ink-700">
              {rec?.given
                ? "Patient agreed in advance. It stays off until you start it in the call."
                : "Off · asked in the call."}{" "}
              Nothing records from the waiting room.
            </p>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <VisitBrief
              visitId={visitId}
              briefing={b}
              loading={brief.loading}
              onDrafted={brief.reload}
            />
          </section>
          {error && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              {error}
            </p>
          )}
          <Button
            size="lg"
            variant="primary"
            className="w-full"
            disabled={!waiting || busy || starting}
            loading={starting}
            onClick={start}
          >
            <Video className="size-4.5" aria-hidden="true" />
            Let {first} in and start
          </Button>
          <p className="-mt-2 text-center text-small text-ink-500">
            {waiting
              ? "Starts the visit timer and checks in the visit"
              : `Available once ${first} is waiting`}
          </p>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-700">{k}</dt>
      <dd className="text-right font-semibold text-ink-900">{v}</dd>
    </div>
  );
}
