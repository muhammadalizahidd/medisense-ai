"use client";

import {
  Circle,
  ClipboardList,
  FileImage,
  FileText,
  Film,
  FolderOpen,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Share2,
  ShieldCheck,
  Square,
  TriangleAlert,
  UserPlus,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { inputClass, Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useResource } from "@/lib/live/client";
import type { TelehealthDto } from "@/lib/live/telehealth";
import type { CallDetailDto } from "@/lib/live/telehealth-call";
import {
  clipLength,
  CLIP_MAX_SEC,
  CLIP_MIN_SEC,
  OTHER_GOAL,
  REJOIN_MINUTES,
  type ClipDto,
} from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { SelfView } from "../telehealth-room";
import { VisitBrief } from "../visit-brief";
import type { Briefing } from "../visit-sheet";
import { CallPanel, Checks, type HubAct } from "./call-panel";
import { ConnectionDialog, ConsentWithdrawnDialog } from "./call-dialogs";
import { ClipViewer } from "./clip-viewer";
import { card, ClipThumb, ConsentLine, dayText, Figure, firstName, Pairs, RailCard } from "./parts";

const shareable = [
  {
    name: "Home program · meal preparation",
    href: "/demo-media/home-program-meal-prep.pdf",
    icon: FileText,
  },
  {
    name: "Equipment options picture",
    href: "/demo-media/perching-stool-options.png",
    icon: FileImage,
  },
  { name: "Progress chart", href: "/demo-media/standing-tolerance-chart.png", icon: ClipboardList },
];

function useSeconds(since: string | null) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [since]);
  return since && now ? Math.max(0, Math.floor((now - Date.parse(since)) / 1000)) : 0;
}

function Chip({
  icon: Icon,
  children,
  tone,
}: {
  icon: LucideIcon;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full px-3 text-small font-semibold text-call-ink",
        tone ?? "bg-call-tile",
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {children}
    </span>
  );
}

function Control({
  label,
  icon: Icon,
  onClick,
  off,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  off?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-11 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-40",
        off ? "bg-call-ink text-call-stage" : "bg-call-tile text-call-ink",
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}

function ClipPanel({
  d,
  seconds,
  goalId,
  setGoal,
  title,
  setTitle,
  onSave,
  onDiscard,
  busy,
}: {
  d: CallDetailDto;
  seconds: number;
  goalId: string;
  setGoal: (v: string) => void;
  title: string;
  setTitle: (v: string) => void;
  onSave: () => void;
  onDiscard: () => void;
  busy: boolean;
}) {
  const options = [
    ...d.goals.map((g) => ({ id: g.id, label: `${g.code} · ${g.title}` })),
    { id: OTHER_GOAL, label: "Other – not linked to a goal" },
  ];
  return (
    <section
      aria-label="Recording a clip"
      className={cn(card, "flex flex-col gap-3 border-over p-4")}
    >
      <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
        <Film className="size-4.5 text-over" aria-hidden="true" />
        Recording a clip
        <span className="ml-auto text-small text-over tabular-nums">
          {clipLength(seconds)} / {clipLength(CLIP_MAX_SEC)}
        </span>
      </h2>
      <ConsentLine by={d.row.consentBy} how={d.row.consentHow} at={d.row.consentAt} />
      <fieldset>
        <legend className="mb-2 label-caps text-ink-500">This clip shows</legend>
        <div className="flex flex-col gap-1.5">
          {options.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-2 text-small">
              <input
                type="radio"
                name="clip-goal"
                checked={goalId === o.id}
                onChange={() => setGoal(o.id)}
                className="accent-(--color-accent-fill)"
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-small font-semibold text-ink-900">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          className={inputClass}
        />
      </label>
      <div className="flex gap-2">
        <Button
          variant="primary"
          disabled={busy || seconds < CLIP_MIN_SEC || title.trim().length < 3}
          onClick={onSave}
        >
          Stop &amp; save
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onDiscard}>
          Discard
        </Button>
      </div>
      <p className="text-caption text-ink-500">
        {seconds < CLIP_MIN_SEC
          ? `Keep recording: a clip needs ${CLIP_MIN_SEC} seconds.`
          : "Treating clinicians only. It stops by itself at 1 minute."}
      </p>
    </section>
  );
}

export function CallScreen({
  c,
  visitId,
  busy,
  act,
  onWriteNote,
}: {
  c: TelehealthDto;
  visitId: string;
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
  onWriteNote: () => void;
}) {
  const detail = useResource<CallDetailDto>(
    `/api/telehealth/${visitId}/hub`,
    (e) => e.type === "care",
  );
  const brief = useResource<{ briefing: Briefing }>(`/api/visits/${visitId}/briefing`);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [small, setSmall] = useState(false);
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [person, setPerson] = useState({ name: "", role: "Support person" });
  const [safety, setSafety] = useState("");
  const [goalId, setGoal] = useState(OTHER_GOAL);
  const [title, setTitle] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inCall = c.state === "In call";
  const liveSec = useSeconds(inCall ? c.admittedAt : null);
  const d = detail.data;
  const clipSec = Math.min(CLIP_MAX_SEC, useSeconds(d?.clipStartedAt ?? null));
  const reload = detail.reload;

  const hub: HubAct = async (body) => {
    try {
      await api(`/api/telehealth/${visitId}/hub`, { body });
      reload();
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", { tone: "error" });
      return false;
    }
  };

  const recording = Boolean(d?.clipStartedAt);
  const saveClip = async () => {
    setSaving(true);
    if (await hub({ action: "clip-save", goalId, title: title.trim() })) toast("Clip saved");
    setSaving(false);
  };
  // At one minute the clip stops and saves itself.
  useEffect(() => {
    if (!recording || clipSec < CLIP_MAX_SEC || saving || title.trim().length < 3) return;
    const t = setTimeout(() => void saveClip(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the limit is reached
  }, [recording, clipSec]);

  async function startClip() {
    const goal = d?.goals[0];
    setGoal(goal?.id ?? OTHER_GOAL);
    setTitle(d?.activities[0] ?? goal?.title ?? "Task practice");
    await hub({ action: "clip-start" });
  }

  const share = (name: string, href: string) => {
    window.open(href, "_blank", "noopener");
    void hub({ action: "share", name });
  };

  if (!d) return <div className={cn(card, "p-6 text-small text-ink-500")}>Opening the call…</div>;
  const first = firstName(c.patient);
  const canClip = inCall && d.row.consent === "given";
  const clips: ClipDto[] = d.row.clips;
  const drops = d.row.drops;

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center gap-4">
        <span className="flex size-16 items-center justify-center rounded-full bg-avatar text-h2 font-bold text-on-avatar">
          {c.patient
            .split(" ")
            .map((p) => p[0])
            .join("")
            .slice(0, 2)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-title font-bold text-ink-900">
            {inCall ? "Telehealth" : "Visit ended"} · {c.patient}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-500">
            <Tag tone="healthy">{d.row.visitLabel}</Tag>
            <ProgramTag program={d.row.program} />
            <span>
              {dayText(c.start)} · {timeOfDay(c.start)}–{timeOfDay(c.end)}
            </span>
          </p>
        </div>
        <ButtonLink href={`/therapist/patients/${c.clientId}`}>
          <FolderOpen className="size-4" aria-hidden="true" />
          Patient
        </ButtonLink>
        {inCall ? (
          <Button onClick={() => setSmall(!small)} aria-pressed={small}>
            <Minimize2 className="size-4" aria-hidden="true" />
            {small ? "Full window" : "Small window"}
          </Button>
        ) : (
          <ButtonLink href="/therapist/schedule/telehealth">All telehealth</ButtonLink>
        )}
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {inCall ? (
            <section
              aria-label="Call"
              className={cn(
                "overflow-hidden rounded-card bg-call-stage",
                recording && "ring-4 ring-call-danger",
                small && "max-w-xl",
              )}
            >
              <div className="relative aspect-video">
                <Figure />
                <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
                  <span className="inline-flex h-8 items-center gap-2 rounded-full bg-call-danger px-3 text-small font-semibold text-call-ink">
                    <Circle className="size-3" aria-hidden="true" />
                    Live · {clipLength(liveSec)}
                  </span>
                  <Chip icon={drops > 0 ? WifiOff : Wifi} tone={drops > 0 ? "bg-over" : undefined}>
                    {drops > 0 ? "Weak connection" : "Good connection"}
                  </Chip>
                  <span role="status">
                    <Chip
                      icon={recording ? Film : MicOff}
                      tone={recording ? "bg-call-danger" : undefined}
                    >
                      {recording
                        ? `Recording clip · ${clipLength(clipSec)} of 1:00`
                        : "Call not recorded · clips with consent"}
                    </Chip>
                  </span>
                  <span className="ml-auto">
                    <Chip icon={ShieldCheck}>Encrypted · Australian servers</Chip>
                  </span>
                </div>
                {c.screenShare && (
                  <p className="absolute top-14 left-3 rounded-full bg-call-tile px-3 py-1 text-small text-call-ink">
                    You are sharing your screen
                  </p>
                )}
                <span className="absolute bottom-3 left-3 rounded-control bg-call-tile px-3 py-1.5 text-small text-call-ink">
                  {[c.guest?.name ?? c.patient, "home", d.row.suburb].join(" · ")}
                  {c.participants.length > 1 &&
                    ` · with ${c.participants
                      .slice(1)
                      .map((p) => p.name)
                      .join(", ")}`}
                </span>
                <div className="absolute right-3 bottom-3 w-1/5 min-w-28">
                  <SelfView on={cam} label="You" />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 bg-call-tile/60 p-3">
                <Control
                  label={mic ? "Mute" : "Unmute"}
                  icon={mic ? Mic : MicOff}
                  off={!mic}
                  onClick={() => setMic(!mic)}
                />
                <Control
                  label={cam ? "Stop video" : "Start video"}
                  icon={cam ? Video : VideoOff}
                  off={!cam}
                  onClick={() => setCam(!cam)}
                />
                <Control
                  label={c.screenShare ? "Stop sharing" : "Share screen"}
                  icon={MonitorUp}
                  off={c.screenShare}
                  disabled={busy}
                  onClick={() => void act({ action: "screen-share", on: !c.screenShare })}
                />
                <Control
                  label="Share a file"
                  icon={FileImage}
                  onClick={() =>
                    document.getElementById("call-share")?.scrollIntoView({ behavior: "smooth" })
                  }
                />
                <Control
                  label="Chat"
                  icon={MessageSquare}
                  onClick={() => toast("Chat is in the Notes tab on the right.")}
                />
                <Control label="Add a person" icon={UserPlus} onClick={() => setAdding(true)} />
                {recording ? (
                  <button
                    type="button"
                    disabled={saving || clipSec < CLIP_MIN_SEC}
                    onClick={() => void saveClip()}
                    className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-call-danger px-5 text-small font-semibold text-call-ink disabled:opacity-40"
                  >
                    <Square className="size-4" aria-hidden="true" />
                    Stop clip
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canClip}
                    title={canClip ? "Record clip" : "Needs recording consent"}
                    onClick={() => void startClip()}
                    className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-call-tile px-4 text-small font-semibold text-call-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Film className="size-4" aria-hidden="true" />
                    Record clip
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEnding(true)}
                  className="ml-4 flex h-11 cursor-pointer items-center gap-2 rounded-full bg-call-danger px-5 text-small font-semibold text-call-ink"
                >
                  <PhoneOff className="size-4" aria-hidden="true" />
                  End visit
                </button>
              </div>
              {!canClip && (
                <p className="px-4 pb-3 text-center text-caption text-call-muted">
                  Record clip needs {first}&rsquo;s recording consent (Check-in tab).
                </p>
              )}
            </section>
          ) : (
            <section className={cn(card, "p-5")}>
              <h2 className="text-section font-semibold text-ink-900">Wrap-up</h2>
              <p className="mt-1 mb-3 text-small text-ink-700">
                The visit is closed. The note is filled from the goal results, activities and
                dictation; add your assessment and sign it. All five telehealth checks must be done
                before signing.
              </p>
              <Button variant="primary" onClick={onWriteNote}>
                {d.row.note === "signed" ? "View note" : "Write session note"}
              </Button>
              {clips.length > 0 && (
                <ul className="mt-4 grid gap-3 sm:grid-cols-3">
                  {clips.map((clip) => (
                    <li key={clip.id}>
                      <ClipThumb clip={clip} onOpen={() => setViewing(clip.id)} />
                      <p className="mt-1 text-small font-semibold">{clip.title}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {inCall && !small && (
            <div className="grid gap-4 md:grid-cols-3">
              <div id="call-share">
                <RailCard title="Share on screen" icon={Share2}>
                  <ul className="flex flex-col divide-y divide-border text-small">
                    {shareable.map((s) => (
                      <li key={s.name}>
                        <button
                          type="button"
                          onClick={() => share(s.name, s.href)}
                          className="flex w-full cursor-pointer items-center gap-2 py-2.5 text-left"
                        >
                          <s.icon className="size-4 flex-none text-accent" aria-hidden="true" />
                          {s.name}
                          {d.shared.includes(s.name) && (
                            <span className="ml-auto text-caption text-ink-500">sent</span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </RailCard>
              </div>
              <RailCard title="If something goes wrong" icon={TriangleAlert}>
                <Pairs
                  rows={[
                    [`${first}'s address`, d.row.suburb],
                    [
                      "Support person",
                      d.contact ? `${d.contact.name} · ${d.contact.relationship}` : "None on file",
                    ],
                    ["Emergency", "000"],
                  ]}
                />
                <input
                  value={safety}
                  onChange={(e) => setSafety(e.target.value)}
                  placeholder="Safety concern"
                  aria-label="Safety concern"
                  className={cn(inputClass, "mt-3 w-full")}
                />
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy || safety.trim().length < 3}
                  onClick={async () => {
                    if (await act({ action: "safety", text: safety })) {
                      setSafety("");
                      toast("Sent to the Clinical Lead");
                    }
                  }}
                >
                  Escalate to Clinical Lead
                </Button>
              </RailCard>
              <RailCard title="If the call drops" icon={WifiOff}>
                <p className="text-small text-ink-700">
                  The rejoin link stays open {REJOIN_MINUTES} min, then phone {d.phone || "them"}.
                  Visit time keeps running.
                  {drops > 0 && ` Dropped ${drops} time${drops > 1 ? "s" : ""} today.`}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => setTrouble(true)}>
                    Connection problem
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => setWithdrawn(true)}>
                    Consent withdrawn
                  </Button>
                </div>
              </RailCard>
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-4" aria-label="Visit record">
          {recording && (
            <ClipPanel
              d={d}
              seconds={clipSec}
              goalId={goalId}
              setGoal={setGoal}
              title={title}
              setTitle={setTitle}
              busy={saving}
              onSave={() => void saveClip()}
              onDiscard={() => void hub({ action: "clip-discard" })}
            />
          )}
          <CallPanel d={d} act={hub} />
          <Checks d={d} act={hub} disabled={d.row.note === "signed"} />
          <section className={cn(card, "p-5")}>
            <VisitBrief
              visitId={visitId}
              briefing={brief.data?.briefing}
              loading={brief.loading}
              onDrafted={brief.reload}
            />
          </section>
        </aside>
      </div>

      {adding && (
        <Sheet
          title="Add a person"
          description="They join only because you add them."
          onClose={() => setAdding(false)}
        >
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-small font-semibold">
              Name
              <input
                value={person.name}
                onChange={(e) => setPerson((p) => ({ ...p, name: e.target.value }))}
                className={inputClass}
              />
            </label>
            <div role="radiogroup" aria-label="Role" className="flex gap-2">
              {["Support person", "Interpreter"].map((r) => (
                <Button
                  key={r}
                  role="radio"
                  aria-checked={person.role === r}
                  variant={person.role === r ? "primary" : "secondary"}
                  onClick={() => setPerson((p) => ({ ...p, role: r }))}
                >
                  {r}
                </Button>
              ))}
            </div>
            <Button
              variant="primary"
              disabled={busy || person.name.trim().length < 2}
              onClick={async () => {
                if (await act({ action: "add-participant", ...person })) {
                  setPerson({ name: "", role: "Support person" });
                  setAdding(false);
                }
              }}
            >
              Add to call
            </Button>
          </div>
        </Sheet>
      )}
      {trouble && (
        <ConnectionDialog
          first={first}
          phone={d.phone || null}
          drops={drops}
          act={act}
          onClose={() => setTrouble(false)}
          onRebook={onWriteNote}
        />
      )}
      {withdrawn && (
        <ConsentWithdrawnDialog
          first={first}
          recording={recording}
          hub={hub}
          onClose={() => setWithdrawn(false)}
          onEnded={onWriteNote}
        />
      )}
      {ending && (
        <ConfirmDialog
          title="End this visit?"
          confirmLabel="End visit"
          busy={busy}
          onClose={() => setEnding(false)}
          onConfirm={async () => {
            if (recording) await hub({ action: "clip-discard" });
            const done = await act({ action: "end" });
            setEnding(false);
            if (done) {
              reload();
              onWriteNote();
            }
          }}
        >
          The call closes for everyone and the note opens with today&rsquo;s results.
          {recording && " The clip being recorded is discarded."}
        </ConfirmDialog>
      )}
      {viewing && (
        <ClipViewer
          patient={d.row}
          rows={[d.row]}
          clipId={viewing}
          onSelect={setViewing}
          onClose={() => setViewing(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}
