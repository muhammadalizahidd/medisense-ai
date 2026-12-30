"use client";

import { AiOnly, useAiEnabled, useAiText } from "@/components/ai/ai-switch";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FileSignature,
  FileText,
  History,
  Lock,
  Mic,
  NotebookPen,
  Pause,
  Play,
  RefreshCcw,
  Share2,
  ShieldAlert,
  TriangleAlert,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AiDraft, AiIcon, RuleMark, Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { useTab } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { useResource } from "@/lib/live/client";
import {
  amendReasons,
  consentStates,
  dueAtOf,
  kindLabel,
  noteKindOf,
  shareRecipients,
  speakers,
  statusTone,
  type DocFull,
  type DocSection,
  type TranscriptSeg,
} from "@/lib/live/docs";
import { useDictation } from "@/features/case-notes/use-dictation";
import { cn } from "@/lib/cn";
import { timeOfDay } from "@/lib/live/time";
import { ErrorNote, LiveBadge, Skeleton } from "./bits";
import { GoalResults, TimeAndBilling, VisitFollowUps, WhatWasDone, useVisit } from "./doc-visit";
import { StructuredNote, hasOwnScreen } from "./doc-structured";
import { FCard } from "./funding-bits";
import { ops, textArea, when } from "./ops-bits";

/* The address still takes the old tab names, so saved links keep opening the right part. */
const allTabs = [
  { id: "overview", label: "Overview" },
  { id: "capture", label: "Capture" },
  { id: "transcript", label: "Transcript" },
  { id: "draft", label: "Draft" },
  { id: "sign", label: "Review & sign" },
  { id: "share", label: "Addenda & sharing" },
  { id: "history", label: "History" },
] as const;
type T = (typeof allTabs)[number]["id"];
type Post = (body: unknown, ok: string, detail?: string) => Promise<boolean>;
type Step = "capture" | "draft" | "sign";
type View = Step | "share" | "history";
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Where the note stands decides the step it opens on. */
function firstStep(p: DocFull): Step {
  if (["Signed", "Addendum", "Awaiting Co-sign"].includes(p.status)) return "sign";
  if (p.offline.state === "Conflict") return "sign";
  const written = p.sections.some((s) => s.text);
  if (!p.observations && !p.transcript.length && !written) return "capture";
  if (p.transcript.some((s) => s.uncertain && !s.corrected)) return "capture";
  if (!written || p.sections.some((s) => s.origin === "ai" && s.state === "pending"))
    return "draft";
  return "sign";
}

export function DocWorkspace({
  id,
  base,
}: {
  id: string;
  base: "/therapist/documentation" | "/care/documentation";
}) {
  const url = `/api/care/documentation/${id}`;
  const { data, error, loading, reload } = useResource<{ doc: DocFull }>(
    url,
    (e) => e.type === "care",
  );
  const [tab, setTab] = useTab(allTabs);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-[760px]" />;
  const p = data.doc;
  const post: Post = async (body, ok, detail) => {
    const res = await ops(url, body, ok, detail);
    if (res) reload();
    return Boolean(res);
  };
  const asked: View = tab === "overview" ? firstStep(p) : tab === "transcript" ? "capture" : tab;
  // A role that only sees progress has the timeline and nothing else.
  const view: View = p.view === "status" ? "history" : asked;
  const k = p.timeline.length;
  const own = hasOwnScreen(p) && ["capture", "draft", "sign"].includes(view);
  return (
    <div className="flex flex-col gap-4">
      <NoteHeader p={p} base={base} view={view} go={setTab} />
      {p.view === "status" ? (
        <p className="flex items-center gap-2 rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700">
          <Lock className="size-4 text-ink-500" aria-hidden="true" /> Status view: completion and
          timeline only. Note content, transcripts and recordings aren&apos;t shown to your role.
        </p>
      ) : own ? null : (
        <Steps p={p} view={view} go={setTab} />
      )}
      {own && (
        <StructuredNote
          p={p}
          reload={reload}
          post={post}
          quiet={async (body) => {
            await ops(url, body, "");
          }}
        />
      )}
      {!own && view === "capture" && (
        <div className="flex flex-col gap-4">
          <Capture key={k} p={p} post={post} />
          <Transcript key={`t${k}`} p={p} post={post} />
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setTab("draft")}>
              Next: Draft <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      {!own && view === "draft" && (
        <Draft
          p={p}
          post={post}
          go={setTab}
          base={base.startsWith("/care") ? "/care" : "/therapist"}
        />
      )}
      {!own && view === "sign" && (
        <>
          {p.canSupervise && <SupervisorReview post={post} />}
          {p.signed && <SignedBanner p={p} base={base} go={setTab} />}
          <Sign key={k} p={p} post={post} />
        </>
      )}
      {view === "share" && <Share key={k} p={p} post={post} />}
      {view === "history" && (
        <FCard
          icon={History}
          title="Audit timeline"
          sub="Capture, AI generation, edits, warnings, signatures, addenda and shares"
          flush
        >
          <ol className="max-h-[620px] divide-y divide-border overflow-y-auto">
            {p.timeline.map((h, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-4 px-5 py-3">
                <span className="min-w-0 flex-1 text-small text-ink-900">{h.action}</span>
                <span className="text-caption text-ink-500">
                  {h.by} · {when(h.at)}
                  {h.reason ? ` · ${h.reason}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </FCard>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ header and steps */

const noteName = (type: string) =>
  type === "Therapy session note" ? "Session note" : /^[A-Z]+$/.test(type) ? `${type} note` : type;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function NoteHeader({
  p,
  base,
  view,
  go,
}: {
  p: DocFull;
  base: "/therapist/documentation" | "/care/documentation";
  view: View;
  go: (t: T) => void;
}) {
  const open = p.warnings.filter((w) => !w.resolved).length;
  const saved = p.timeline[0]?.at;
  const more = [
    ["share", "Addenda & sharing"],
    ["history", "History"],
  ] as const;
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-surface px-5 py-4">
      <span
        aria-hidden="true"
        className="flex size-14 flex-none items-center justify-center rounded-full bg-avatar text-section font-bold text-on-avatar"
      >
        {initials(p.participant)}
      </span>
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap items-center gap-1.5 text-caption text-ink-500">
          <Link href={base} className="inline-flex items-center gap-1 hover:text-accent">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Notes
          </Link>
          · <span className="font-mono">{p.ref}</span>
          {saved && <span>· saved {timeOfDay(saved)}</span>}
        </p>
        <h1 className="text-h2 font-bold text-ink-900">
          {noteName(p.noteType)} · {p.participant}
        </h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-500">
          <Tag tone="healthy">{p.discipline}</Tag>
          <Tag tone="outline">{kindLabel[noteKindOf(p.noteType)]}</Tag>
          {p.appointment && <Tag tone="outline">{p.appointment.ref}</Tag>}
          <Tag tone="outline">{p.mode === "Home" ? "Home visit" : p.mode}</Tag>
          <span>
            {when(p.encounterAt)} · {p.clinician}
            {!p.appointment && ` · not linked: ${p.unlinkedReason}`}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={statusTone[p.status]}>{p.status}</Tag>
        {p.overdue && <Tag tone="over">Late</Tag>}
        {p.restricted && (
          <Tag tone="outline">
            <Lock className="size-3" aria-hidden="true" /> Protected
          </Tag>
        )}
        {open > 0 && <Tag tone="over">{open} to resolve</Tag>}
        {p.coSign.required && (
          <Tag tone={p.coSign.status === "Approved" ? "healthy" : "watch"}>
            Co-sign: {p.coSign.status}
          </Tag>
        )}
        {p.offline.state !== "Synced" && <Tag tone="over">{p.offline.state}</Tag>}
        <LiveBadge />
        {p.view !== "status" && (
          <details key={view} className="relative">
            <summary className="flex h-8 cursor-pointer list-none items-center gap-1 rounded-control border border-border-strong px-3 text-small font-semibold text-ink-900 hover:bg-sunken">
              More <ChevronDown className="size-3.5" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 z-20 mt-1 flex w-52 flex-col rounded-card border border-border bg-surface p-1 shadow-overlay">
              {more.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-current={view === id ? "page" : undefined}
                  className="cursor-pointer rounded-control px-3 py-2 text-left text-small text-ink-900 hover:bg-sunken"
                  onClick={() => go(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

function Steps({ p, view, go }: { p: DocFull; view: View; go: (t: T) => void }) {
  const unsure = p.transcript.filter((x) => x.uncertain && !x.corrected).length;
  const written = p.sections.some((x) => x.text);
  const pending = p.sections.filter((x) => x.origin === "ai" && x.state === "pending").length;
  const captured = Boolean(p.observations) || p.transcript.length > 0;
  const steps: { id: Step; label: string; line: string; done: boolean }[] = [
    {
      id: "capture",
      label: "Capture",
      line: p.dictation.seconds
        ? `Dictation ${mmss(p.dictation.seconds)} · ${unsure ? `${unsure} to check` : "transcript checked"}`
        : p.observations
          ? "Observations typed"
          : "Type or dictate",
      done: captured && !unsure,
    },
    {
      id: "draft",
      label: "Draft",
      line: pending
        ? `AI draft ready · check ${pending} part${pending === 1 ? "" : "s"}`
        : written
          ? "Written"
          : "Choose sources, or write it",
      done: written && !pending,
    },
    {
      id: "sign",
      label: "Review & sign",
      line: p.signed
        ? `Signed ${when(p.signed.at)}`
        : p.blockers.length
          ? `${p.blockers.length} to do before signing`
          : "Ready to sign",
      done: Boolean(p.signed),
    },
  ];
  return (
    <ol role="tablist" aria-label="Note steps" className="grid gap-2.5 md:grid-cols-3">
      {steps.map((x, i) => {
        const on = x.id === view;
        return (
          <li key={x.id} className="flex">
            <button
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => go(x.id)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-(--duration-fast)",
                on
                  ? "border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:bg-sunken",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 flex-none items-center justify-center rounded-full text-small font-bold",
                  on
                    ? "bg-accent-fill text-on-accent"
                    : x.done
                      ? "bg-accent-tint text-accent"
                      : "bg-sunken text-ink-500",
                )}
              >
                {x.done && !on ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-section font-bold text-ink-900">{x.label}</span>
                <span className="block text-caption text-ink-500">{x.line}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ supervisor */

function SupervisorReview({ post }: { post: Post }) {
  const [note, setNote] = useState("");
  return (
    <FCard
      icon={UserCheck}
      title="Supervisor review"
      sub="Approve to co-sign, or send it back with a reason"
      action={<RuleMark>Policy</RuleMark>}
    >
      <textarea
        aria-label="Feedback"
        placeholder="Feedback for the author"
        className={textArea}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          onClick={() => post({ type: "co-sign", decision: "Approve", note }, "Co-signed")}
        >
          Approve and co-sign
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            post(
              { type: "co-sign", decision: "Request changes", note },
              "Changes requested",
              "The author has a correction task",
            )
          }
        >
          Request changes
        </Button>
      </div>
    </FCard>
  );
}

/* ------------------------------------------------------------------ capture */

function Capture({ p, post }: { p: DocFull; post: Post }) {
  const ai = useAiEnabled();
  const [text, setText] = useState(p.observations);
  const [phrases, setPhrases] = useState<{ at: number; text: string }[]>([]);
  const [secs, setSecs] = useState(0);
  const mic = useDictation((said) => setPhrases((list) => [...list, { at: secs, text: said }]));
  const rec = mic.listening ? "recording" : secs || phrases.length ? "paused" : "idle";
  const can = p.canEdit;
  useEffect(() => {
    if (rec !== "recording") return;
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [rec]);
  return (
    <div className="grid items-stretch gap-6 xl:grid-cols-12">
      <FCard
        icon={FileText}
        title="Typed observations"
        sub="What you observed and what was reported; AI is optional"
        className="xl:col-span-7"
        footer={
          can && (
            <Button
              variant="primary"
              onClick={() => post({ type: "observations", text }, "Observations saved")}
            >
              Save observations
            </Button>
          )
        }
      >
        <textarea
          aria-label="Observations"
          disabled={!can}
          className={cn(textArea, "min-h-72")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="For example: Dressing, upper body independent with set-up; lower body needed physical help with socks."
        />
      </FCard>
      <div className="flex flex-col gap-6 xl:col-span-5 [&>*:last-child]:flex-1">
        <FCard
          icon={Mic}
          title="Dictation"
          sub="Dictate observations only; this is not a recording of the visit"
        >
          {!mic.supported ? (
            <p className="text-small text-ink-700">
              This browser can&apos;t turn speech into text. Use Chrome or Edge, or type your
              observations.
            </p>
          ) : (
            <div className="flex flex-col items-center gap-4 py-2">
              <div
                className="flex h-12 w-full items-center justify-center gap-1"
                aria-hidden="true"
              >
                {Array.from({ length: 28 }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "w-1 rounded-full bg-accent-fill transition-all duration-220",
                      rec === "recording" ? "opacity-90" : "opacity-25",
                    )}
                    style={{
                      height: rec === "recording" ? `${8 + ((i * 37 + secs * 13) % 36)}px` : "6px",
                    }}
                  />
                ))}
              </div>
              <p className="font-mono text-h2 text-ink-900" role="status">
                {mmss(secs)}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {rec === "idle" && (
                  <Button variant="primary" disabled={!can} onClick={mic.start}>
                    <Mic className="size-4" aria-hidden="true" /> Start
                  </Button>
                )}
                {rec === "recording" && (
                  <Button onClick={mic.stop}>
                    <Pause className="size-4" aria-hidden="true" /> Pause
                  </Button>
                )}
                {rec === "paused" && (
                  <Button onClick={mic.start}>
                    <Play className="size-4" aria-hidden="true" /> Resume
                  </Button>
                )}
                {rec === "paused" && phrases.length > 0 && (
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const saved = await post(
                        {
                          type: "dictation",
                          phrases,
                          seconds: Math.max(secs, 1),
                          language: "English (Australia)",
                        },
                        "Dictation added",
                        "Read it through in the Transcript tab",
                      );
                      if (!saved) return;
                      setSecs(0);
                      setPhrases([]);
                    }}
                  >
                    <Check className="size-4" aria-hidden="true" /> Add to transcript
                  </Button>
                )}
                {rec === "paused" && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSecs(0);
                      setPhrases([]);
                    }}
                  >
                    Discard
                  </Button>
                )}
              </div>
              {(phrases.length > 0 || mic.interim) && (
                <p className="w-full rounded-control bg-sunken p-3 text-small text-ink-900">
                  {phrases.map((x) => x.text).join(". ")}{" "}
                  <span className="text-ink-500">{mic.interim}</span>
                </p>
              )}
              {mic.error && (
                <p role="alert" className="text-caption text-over">
                  {mic.error}
                </p>
              )}
              <p className="text-caption text-ink-500">
                Language: {p.dictation.language} · {mmss(p.dictation.seconds)} dictated so far
              </p>
            </div>
          )}
        </FCard>
        <FCard
          icon={ShieldAlert}
          title="Consent"
          sub="Each purpose is recorded separately; nothing is inferred"
        >
          <div className="flex flex-col gap-3">
            {[
              ...(ai ? ["ai"] : []),
              ...(p.mode === "Telehealth" ? ["recording"] : []),
              "sharing",
            ].map((w) => (
              <div key={w} className="flex items-center justify-between gap-3">
                <span className="text-small text-ink-900">
                  {w === "ai"
                    ? "AI processing"
                    : w === "recording"
                      ? "Visit recording"
                      : "Sharing with third parties"}
                </span>
                <div className="w-40">
                  <Select
                    aria-label={`${w} consent`}
                    className="h-9"
                    value={p.consents[w as keyof DocFull["consents"]]}
                    onChange={(e) =>
                      post({ type: "consent", which: w, state: e.target.value }, "Consent recorded")
                    }
                  >
                    {consentStates.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </div>
              </div>
            ))}
          </div>
        </FCard>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ transcript */

function Segment({ s, can, post }: { s: TranscriptSeg; can: boolean; post: Post }) {
  const [text, setText] = useState(s.text);
  const [speaker, setSpeaker] = useState<string>(s.speaker);
  const needs = s.uncertain && !s.corrected;
  return (
    <li className={cn("px-5 py-3", needs && "bg-watch-bg")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-caption text-ink-500">{mmss(s.at)}</span>
        <div className="w-36">
          <Select
            aria-label="Speaker"
            className="h-8"
            disabled={!can}
            value={speaker}
            onChange={(e) => setSpeaker(e.target.value)}
          >
            {speakers.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </div>
        {needs && <Tag tone="watch">Uncertain</Tag>}
        {s.corrected && (
          <Tag tone="healthy">{s.text !== s.original ? "Corrected" : "Confirmed"}</Tag>
        )}
      </div>
      <input
        aria-label="Transcript text"
        disabled={!can}
        className={cn(inputClass, "mt-2")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {s.text !== s.original && (
        <p className="mt-1 text-caption text-ink-500">Original: {s.original}</p>
      )}
      {can && (
        <div className="mt-2 flex gap-2">
          <Button
            size="sm"
            variant={needs ? "primary" : "secondary"}
            onClick={() =>
              post(
                { type: "segment", id: s.id, text, speaker, confirm: true },
                text !== s.original ? "Correction saved" : "Confirmed",
              )
            }
          >
            <Check className="size-3.5" aria-hidden="true" />{" "}
            {text !== s.original ? "Save correction" : "Confirm as heard"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => post({ type: "redact", id: s.id }, "Redacted")}
          >
            Redact
          </Button>
        </div>
      )}
    </li>
  );
}

function Transcript({ p, post }: { p: DocFull; post: Post }) {
  const authorised =
    p.mode !== "Telehealth" ||
    p.capture !== "Transcript import" ||
    (p.consents.recording === "Granted" && p.consents.ai === "Granted");
  return (
    <div className="grid items-stretch gap-6 xl:grid-cols-12">
      <FCard
        icon={Mic}
        title="Transcript"
        sub="Machine-generated until you review it; originals are kept"
        className="xl:col-span-8"
        flush
      >
        {!authorised ? (
          <p className="px-5 py-10 text-center text-small text-ink-700">
            No transcript: recording or AI processing wasn&apos;t authorised. Document the visit
            manually.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {p.transcript.map((s) => (
              <Segment key={s.id} s={s} can={p.canEdit} post={post} />
            ))}
            {!p.transcript.length && (
              <li className="px-5 py-10 text-center text-small text-ink-500">
                No transcript yet. Dictate from the Capture tab, or type your observations.
              </li>
            )}
          </ul>
        )}
      </FCard>
      <FCard
        icon={ShieldAlert}
        title="How to review"
        className="xl:col-span-4"
        action={<RuleMark>Rule</RuleMark>}
      >
        <ul className="flex flex-col gap-2 text-small text-ink-700">
          <li>Uncertain words are highlighted and must be corrected or confirmed.</li>
          <li>Label each speaker: clinician, patient, carer or unknown.</li>
          <li>Corrections keep the original for the reviewer.</li>
          <li>Redact anything that shouldn&apos;t be kept.</li>
        </ul>
        <p className="mt-4 text-caption text-ink-500">
          {p.transcript.filter((s) => s.uncertain && !s.corrected).length} uncertain ·{" "}
          {p.transcript.filter((s) => s.corrected).length} reviewed · {p.transcript.length} segments
        </p>
      </FCard>
    </div>
  );
}

/* ------------------------------------------------------------------ sources and AI draft */

function SectionCard({ s, p, post }: { s: DocSection; p: DocFull; post: Post }) {
  const [text, setText] = useState(s.text);
  const ai = s.origin === "ai";
  const pending = ai && s.state === "pending";
  return (
    <div
      className={cn(
        "rounded-card border p-4",
        pending ? "border-dashed surface-draft" : "border-border bg-surface",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-small font-semibold text-ink-900">{s.title}</span>
        {s.required && <span className="text-caption text-ink-500">required</span>}
        {ai && (
          <Tag tone={pending ? "watch" : "outline"}>
            {pending ? "AI generated · not clinically verified" : `AI · ${s.state}`}
          </Tag>
        )}
        {s.cites.length > 0 && (
          <span className="ml-auto font-mono text-caption text-ink-500">{s.cites.join(" ")}</span>
        )}
      </div>
      <textarea
        aria-label={s.title}
        disabled={!p.canEdit}
        className={cn(textArea, "min-h-24")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {p.canEdit && (
        <div className="mt-2 flex flex-wrap gap-2">
          {ai ? (
            <>
              <Button
                size="sm"
                variant={pending ? "primary" : "secondary"}
                // Once reviewed, the button only saves a change; there's nothing left to accept.
                disabled={!pending && text === s.text}
                onClick={() =>
                  post(
                    {
                      type: "section",
                      key: s.key,
                      text,
                      state: text !== s.text ? "edited" : "accepted",
                    },
                    text !== s.text ? "Section edited" : "Section accepted",
                  )
                }
              >
                <Check className="size-3.5" aria-hidden="true" />{" "}
                {text !== s.text ? "Save edit" : pending ? "Accept" : "Reviewed"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  post(
                    { type: "section", key: s.key, text: "", state: "rejected" },
                    "Section rejected",
                  )
                }
              >
                <X className="size-3.5" aria-hidden="true" /> Reject
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                post({ type: "section", key: s.key, text, state: "clinician" }, "Section saved")
              }
            >
              Save
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** SOAP reads as what was reported, what was observed, and progress with the plan. */
function groups(p: DocFull): { heading: string; sections: DocSection[] }[] {
  const by = (keys: string[]) => p.sections.filter((s) => keys.includes(s.key));
  if (p.noteType === "SOAP")
    return [
      { heading: "Reported", sections: by(["s"]) },
      { heading: "Observed", sections: by(["o"]) },
      { heading: "Progress & plan", sections: by(["a", "p"]) },
    ];
  return p.sections.map((s) => ({ heading: s.title, sections: [s] }));
}

function Cites({ cites }: { cites: string[] }) {
  return cites.map((c) => (
    <span
      key={c}
      title={`Source ${c}`}
      className={cn(
        "ml-1 inline-block rounded-tag px-1.5 align-baseline text-label font-bold",
        c.startsWith("G") ? "bg-healthy-bg text-healthy" : "bg-available-bg text-available",
      )}
    >
      {c}
    </span>
  ));
}

function Draft({
  p,
  post,
  go,
  base,
}: {
  p: DocFull;
  post: Post;
  go: (t: T) => void;
  base: "/therapist" | "/care";
}) {
  const visit = useVisit(p.appointment?.id ?? null, base);
  const aiText = useAiText();
  // Until something is chosen, this visit's own material is ticked; nothing is sent until asked.
  const [sel, setSel] = useState<string[]>(() =>
    p.selected.length || !p.canEdit
      ? p.selected
      : p.sources
          .filter((x) => ["Observation", "Transcript", "Session activity"].includes(x.kind))
          .map((x) => x.id),
  );
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const toggle = (id: string) => {
    const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
    setSel(next);
    void post({ type: "sources", selected: next }, "");
  };
  const aiBlocked = p.consents.ai === "Declined" || p.consents.ai === "Withdrawn";
  const aiPending = p.consents.ai === "Pending";
  const written = p.sections.some((s) => s.text);
  const fromAi = p.sections.some((s) => s.origin === "ai" && s.text);
  const draft = async () => {
    setBusy(true);
    if (sel.join() !== p.selected.join()) await post({ type: "sources", selected: sel }, "");
    await post({ type: "generate" }, "Draft generated", "Check each part before signing");
    setBusy(false);
  };
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {visit && <GoalResults v={visit} />}
        {visit && <WhatWasDone v={visit} />}
        <section className="rounded-card border border-border bg-surface p-4">
          <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <NotebookPen className="size-4 flex-none text-accent" aria-hidden="true" />
            <h2 className="text-section font-bold text-ink-900">{noteName(p.noteType)}</h2>
            <p className="min-w-0 flex-1 text-small text-ink-500">
              {p.noteType} template · {p.mode === "Home" ? "home visit" : p.mode.toLowerCase()}
            </p>
            {p.canEdit && !aiBlocked && !aiPending && (
              <AiOnly>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || !sel.length}
                  onClick={draft}
                >
                  <AiIcon className="size-3.5" /> {p.aiAt ? "Redraft" : "Draft with AI"}
                </Button>
              </AiOnly>
            )}
            {p.canEdit && (
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={editing}
                onClick={() => setEditing((x) => !x)}
              >
                {editing ? "Done editing" : "Edit all"}
              </Button>
            )}
          </header>
          {p.canEdit && aiPending && (
            <AiOnly>
              <div className="mb-3 flex flex-wrap items-center gap-3 rounded-control border border-watch bg-watch-bg p-3 text-small">
                <span className="min-w-0 flex-1">
                  AI processing consent is pending. Nothing is sent to AI until it is recorded.
                </span>
                <Button
                  size="sm"
                  onClick={() =>
                    post({ type: "consent", which: "ai", state: "Granted" }, "AI consent recorded")
                  }
                >
                  Patient consented to AI processing
                </Button>
              </div>
            </AiOnly>
          )}
          {aiBlocked && (
            <p className="mb-3 text-small text-ink-700">
              AI processing consent isn&apos;t in place. Write each section yourself.
            </p>
          )}
          {busy ? (
            <AiDraft label="Drafting from your chosen sources" suggestionsOnly generating />
          ) : editing ? (
            <div className="flex flex-col gap-3">
              {p.sections.map((s) => (
                <SectionCard key={`${s.key}-${s.state}-${s.text.length}`} s={s} p={p} post={post} />
              ))}
            </div>
          ) : (
            <div className={cn("rounded-card p-4", fromAi ? "surface-draft" : "bg-sunken")}>
              {groups(p).map((g) => (
                <div key={g.heading} className="mb-4 last:mb-0">
                  <h3 className="mb-1 text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
                    {g.heading}
                  </h3>
                  {g.sections.every((s) => !s.text) ? (
                    <p className="text-small text-ink-500">Nothing written yet.</p>
                  ) : (
                    g.sections
                      .filter((s) => s.text)
                      .map((s) => (
                        <div key={s.key} className="mb-2 last:mb-0">
                          <p className="text-body leading-relaxed whitespace-pre-line text-ink-900">
                            {s.text}
                            <Cites cites={s.cites} />
                          </p>
                          {p.canEdit && s.origin === "ai" && s.state === "pending" && (
                            <div className="mt-1 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  post(
                                    {
                                      type: "section",
                                      key: s.key,
                                      text: s.text,
                                      state: "accepted",
                                    },
                                    "Section accepted",
                                  )
                                }
                              >
                                <Check className="size-3.5" aria-hidden="true" /> Accept
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  post(
                                    { type: "section", key: s.key, text: "", state: "rejected" },
                                    "Section rejected",
                                  )
                                }
                              >
                                <X className="size-3.5" aria-hidden="true" /> Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      ))
                  )}
                </div>
              ))}
              {fromAi && (
                <p className="mt-3 flex items-center gap-1.5 text-caption text-ink-500">
                  <AiIcon className="size-3.5" />
                  {aiText("AI draft · sources shown after each part · check before signing")}
                </p>
              )}
              {!written && p.canEdit && (
                <Button size="sm" variant="soft" className="mt-3" onClick={() => setEditing(true)}>
                  Write it yourself
                </Button>
              )}
            </div>
          )}
        </section>
        {visit && <VisitFollowUps v={visit} />}
      </div>
      <aside className="flex flex-col gap-4">
        <section className="rounded-card border border-border bg-surface p-4">
          <header className="mb-2 flex items-center gap-2">
            <FileText className="size-4 text-accent" aria-hidden="true" />
            <h2 className="min-w-0 flex-1 text-section font-bold text-ink-900">
              Sources for the draft
            </h2>
            <span className="text-caption text-ink-500">{sel.length} chosen</span>
          </header>
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {p.sources.map((x, i) => (
              <li key={x.id} className="py-2">
                <label className="flex cursor-pointer items-start gap-2.5 text-small">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-accent-fill"
                    disabled={!p.canEdit}
                    checked={sel.includes(x.id)}
                    onChange={() => toggle(x.id)}
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-900">
                      <span className="mr-1.5 font-mono text-caption text-ink-500">
                        S{p.selected.includes(x.id) ? p.selected.indexOf(x.id) + 1 : i + 1}
                      </span>
                      {x.label}
                    </span>
                    <span className="line-clamp-2 text-caption text-ink-500">
                      {x.reported} · {x.text}
                    </span>
                  </span>
                </label>
              </li>
            ))}
            {!p.sources.length && (
              <li className="py-4 text-small text-ink-500">
                No sources yet. Capture observations or dictate first.
              </li>
            )}
          </ul>
          <p className="mt-2 text-caption text-ink-500">
            Only what is ticked is used. Other patients&apos; notes are never available.
          </p>
        </section>
        {written && <DraftChecks p={p} go={go} />}
        {visit && <TimeAndBilling v={visit} />}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => go("capture")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Capture
          </Button>
          <Button variant="primary" className="flex-1" onClick={() => go("sign")}>
            Next: Review &amp; sign <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </aside>
    </div>
  );
}

const checkKinds: [string, string][] = [
  ["Conflict", "No conflicting measures"],
  ["Unsupported", "No unsupported statements"],
  ["Mismatch", "Measures match the records"],
  ["Uncertain", "No uncertain words left"],
  ["Risk", "No open risk wording"],
];

/** What the rules found in the note as it stands; anything open links to where it's resolved. */
function DraftChecks({ p, go }: { p: DocFull; go: (t: T) => void }) {
  return (
    <section className="rounded-card border border-border bg-surface p-4">
      <header className="mb-2 flex items-center gap-2">
        <ShieldAlert className="size-4 text-accent" aria-hidden="true" />
        <h2 className="min-w-0 flex-1 text-section font-bold text-ink-900">Draft checks</h2>
        <RuleMark>Rule</RuleMark>
      </header>
      <ul className="flex flex-col gap-2 text-small text-ink-900">
        {checkKinds.map(([kind, clear]) => {
          const found = p.warnings.filter((w) => w.kind === kind && !w.resolved);
          return found.length ? (
            found.map((w) => (
              <li key={w.id} className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 flex-none text-watch" aria-hidden="true" />
                <button
                  type="button"
                  className="cursor-pointer text-left hover:text-accent hover:underline"
                  onClick={() => go("sign")}
                >
                  {w.text}
                </button>
              </li>
            ))
          ) : (
            <li key={kind} className="flex items-center gap-2">
              <Check className="size-4 flex-none text-accent" strokeWidth={3} aria-hidden="true" />
              {clear}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ review and sign */

/** A signed note is locked: who signed, whether it was on time, and the ways to change or print it. */
function SignedBanner({
  p,
  base,
  go,
}: {
  p: DocFull;
  base: "/therapist/documentation" | "/care/documentation";
  go: (t: T) => void;
}) {
  if (!p.signed) return null;
  const onTime = new Date(p.signed.at).getTime() <= dueAtOf(p.encounterAt).getTime();
  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <section
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-healthy bg-healthy-bg px-5 py-4 xl:col-span-12"
      >
        <div className="flex items-center gap-3">
          <Lock className="size-6 text-healthy" aria-hidden="true" />
          <div>
            <p className="text-section font-bold text-healthy">Note signed and locked</p>
            <p className="text-small text-ink-700">
              Saved to {p.participant.split(" ")[0]}&rsquo;s record · changes add a dated addendum,
              the original stays as signed
            </p>
          </div>
        </div>
        <Link
          href={base}
          className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent-fill px-4 text-small font-bold text-on-accent hover:bg-accent-fill-hover hover:no-underline"
        >
          Next note <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>
      <FCard
        icon={Lock}
        title="Signed and locked"
        sub={`${p.signed.by} · ${when(p.signed.at)}`}
        className="xl:col-span-12"
        action={<Tag tone={onTime ? "healthy" : "over"}>{onTime ? "On time" : "Late"}</Tag>}
        footer={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => go("share")}>
              Add addendum
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              PDF
            </Button>
            <Button size="sm" onClick={() => go("history")}>
              History
            </Button>
          </div>
        }
      >
        <p className="text-small text-ink-700">
          Due {when(dueAtOf(p.encounterAt).toISOString())}. The signature line and AHPRA number
          print with the note. Patients never see clinical notes.
        </p>
      </FCard>
    </div>
  );
}

function Sign({ p, post }: { p: DocFull; post: Post }) {
  const [res, setRes] = useState<Record<string, string>>({});
  return (
    <div className="flex flex-col gap-6">
      {p.offline.conflict && p.canEdit && (
        <FCard
          icon={RefreshCcw}
          title="Phone and web versions differ"
          sub={`Section: ${p.offline.conflict.section}. Choose one; nothing is overwritten silently.`}
          action={<RuleMark>Sync</RuleMark>}
        >
          <div className="grid items-stretch gap-4 md:grid-cols-2">
            {(["mobile", "web"] as const).map((side) => (
              <div
                key={side}
                className="flex flex-col gap-3 rounded-control border border-border-strong p-4"
              >
                <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
                  {side === "mobile" ? "Phone (offline draft)" : "Web"}
                </p>
                <p className="flex-1 text-small text-ink-900">
                  {side === "mobile" ? p.offline.conflict?.mobile : p.offline.conflict?.web}
                </p>
                <Button
                  size="sm"
                  onClick={() => post({ type: "resolve-sync", keep: side }, "Conflict resolved")}
                >
                  Keep this version
                </Button>
              </div>
            ))}
          </div>
        </FCard>
      )}
      <div className="grid items-stretch gap-6 xl:grid-cols-12">
        <FCard
          icon={ShieldAlert}
          title="Review warnings"
          sub="Conflicts, unsupported claims, uncertain words and risks; rules never resolve them for you"
          className="xl:col-span-7"
          action={<RuleMark>Check</RuleMark>}
          flush
        >
          <ul className="divide-y divide-border">
            {p.warnings.map((w) => (
              <li key={w.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag
                    tone={
                      w.resolved
                        ? "healthy"
                        : w.kind === "Risk" || w.kind === "Conflict"
                          ? "over"
                          : "watch"
                    }
                  >
                    {w.resolved ? "Resolved" : w.kind}
                  </Tag>
                  <span className="min-w-0 flex-1 text-small text-ink-900">{w.text}</span>
                </div>
                {w.resolved ? (
                  <p className="mt-1 text-caption text-ink-500">Resolution: {w.resolution}</p>
                ) : (
                  p.canEdit && (
                    <div className="mt-2 flex gap-2">
                      <input
                        aria-label="Resolution"
                        placeholder={
                          w.kind === "Conflict"
                            ? "Which value is correct, and why"
                            : "How you resolved it"
                        }
                        className={inputClass}
                        value={res[w.id] ?? ""}
                        onChange={(e) => setRes({ ...res, [w.id]: e.target.value })}
                      />
                      <Button
                        size="sm"
                        disabled={(res[w.id] ?? "").length < 3}
                        onClick={() =>
                          post(
                            { type: "resolve", id: w.id, resolution: res[w.id] ?? "" },
                            "Resolved",
                          )
                        }
                      >
                        Resolve
                      </Button>
                    </div>
                  )
                )}
              </li>
            ))}
            {!p.warnings.length && (
              <li className="px-5 py-8 text-center text-small text-healthy">
                No conflicts, unsupported claims or uncertain words.
              </li>
            )}
          </ul>
        </FCard>
        <FCard
          icon={FileSignature}
          title="Sign and finalise"
          sub="Signing locks the note; changes then need an addendum"
          className="xl:col-span-5"
          footer={
            p.canEdit && (
              <Button
                variant="primary"
                disabled={p.blockers.length > 0}
                onClick={() =>
                  post(
                    { type: "sign" },
                    p.coSign.required ? "Signed; sent for co-signature" : "Signed and locked",
                  )
                }
              >
                <FileSignature className="size-4" aria-hidden="true" />{" "}
                {p.coSign.required ? "Sign and send to supervisor" : "Sign note"}
              </Button>
            )
          }
        >
          <div className="flex flex-col gap-3">
            {p.signed && (
              <Signature name={p.signed.by} when={when(p.signed.at)} label="Author signed" />
            )}
            {p.canEdit && (
              <label
                className={cn(
                  "flex items-start gap-2.5 rounded-control border p-3 text-small",
                  p.reviewedAck ? "border-healthy bg-healthy-bg" : "border-border-strong",
                )}
              >
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={p.reviewedAck}
                  onChange={(e) =>
                    post(
                      { type: "review", ack: e.target.checked },
                      e.target.checked ? "Review confirmed" : "Confirmation removed",
                    )
                  }
                />
                <span>
                  <strong>I reviewed and verified this note.</strong> It reflects what happened, and
                  I am responsible for its content.
                </span>
              </label>
            )}
            {p.blockers.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {p.blockers.map((b) => (
                  <li
                    key={b}
                    className="rounded-control border border-watch bg-watch-bg px-3 py-1.5 text-small"
                  >
                    {b}
                  </li>
                ))}
              </ul>
            )}
            {!p.blockers.length && p.canEdit && (
              <p className="text-small text-healthy">Ready to sign.</p>
            )}
          </div>
        </FCard>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ addenda and sharing */

function Share({ p, post }: { p: DocFull; post: Post }) {
  const signed = ["Signed", "Addendum"].includes(p.status);
  const [a, setA] = useState({ reason: "Correction", text: "" });
  const [s, setS] = useState({ recipient: "Participant", authorityChecked: false, summary: "" });
  const mine = p.view === "edit";
  return (
    <div className="grid items-stretch gap-6 xl:grid-cols-12">
      <FCard
        icon={FileSignature}
        title="Addenda"
        sub="The signed note stays unchanged; each addendum keeps its reason, author and time"
        className="xl:col-span-6"
        footer={
          mine &&
          signed && (
            <Button
              size="sm"
              disabled={a.text.length < 5}
              onClick={() => post({ type: "addendum", ...a }, "Addendum added")}
            >
              Add addendum
            </Button>
          )
        }
      >
        <ul className="flex flex-col gap-2">
          {p.addenda.map((x) => (
            <li key={x.at} className="rounded-control border border-border p-3 text-small">
              <p className="text-ink-900">{x.text}</p>
              <p className="text-caption text-ink-500">
                {x.reason} · {x.by} · {when(x.at)}
              </p>
            </li>
          ))}
          {!p.addenda.length && <li className="text-small text-ink-500">No addenda.</li>}
        </ul>
        {mine && signed && (
          <div className="mt-4 flex flex-col gap-2">
            <Select
              aria-label="Amendment reason"
              value={a.reason}
              onChange={(e) => setA({ ...a, reason: e.target.value })}
            >
              {amendReasons.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
            <textarea
              aria-label="Addendum text"
              placeholder="Addendum"
              className={textArea}
              value={a.text}
              onChange={(e) => setA({ ...a, text: e.target.value })}
            />
          </div>
        )}
        {!signed && (
          <p className="mt-3 text-small text-ink-500">Available once the note is signed.</p>
        )}
      </FCard>
      <FCard
        icon={Share2}
        title="Share an approved summary"
        sub="Only what you write here is shared, and only with an authorised recipient"
        className="xl:col-span-6"
        footer={
          mine &&
          signed && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => post({ type: "share", ...s }, "Shared", "Recorded in the audit")}
            >
              Share summary
            </Button>
          )
        }
      >
        <ul className="mb-3 flex flex-col gap-2">
          {p.shares.map((x) => (
            <li key={x.at} className="rounded-control border border-border p-3 text-small">
              <p className="font-semibold text-ink-900">{x.recipient}</p>
              <p className="text-ink-700">{x.summary}</p>
              <p className="text-caption text-ink-500">
                {x.by} · {when(x.at)}
              </p>
            </li>
          ))}
          {!p.shares.length && (
            <li className="text-small text-ink-500">
              Nothing shared. Internal notes are never shared automatically.
            </li>
          )}
        </ul>
        {mine && signed && (
          <div className="flex flex-col gap-2">
            <Select
              aria-label="Recipient"
              value={s.recipient}
              onChange={(e) => setS({ ...s, recipient: e.target.value })}
            >
              {shareRecipients.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
            <textarea
              aria-label="Summary to share"
              placeholder="A plain-language summary for the recipient"
              className={textArea}
              value={s.summary}
              onChange={(e) => setS({ ...s, summary: e.target.value })}
            />
            <label className="flex items-center gap-2 text-small">
              <input
                type="checkbox"
                checked={s.authorityChecked}
                onChange={(e) => setS({ ...s, authorityChecked: e.target.checked })}
              />
              I checked this recipient is authorised to receive it
            </label>
          </div>
        )}
      </FCard>
    </div>
  );
}
