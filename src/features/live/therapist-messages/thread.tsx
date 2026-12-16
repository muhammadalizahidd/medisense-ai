"use client";

import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCheck,
  FileText,
  Info,
  Mic,
  Paperclip,
  Phone,
  SendHorizontal,
  Target,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { AiMark } from "@/components/ai/marks";
import { Button } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/premium";
import { toast } from "@/components/ui/toast";
import { useDictation } from "@/features/case-notes/use-dictation";
import { cn } from "@/lib/cn";
import { api, useLiveEvents } from "@/lib/live/client";
import {
  FILE_TYPES,
  MAX_FILE_BYTES,
  quickReplies,
  type QuickReply,
  type SuggestionDto,
  type ThreadContextDto,
  type ThreadDto,
} from "@/lib/live/messages";
import { shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { MessageDto } from "@/lib/live/types";
import { aiEnabledNow } from "@/state/ai-switch";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { ErrorNote, Skeleton } from "../bits";
import { useTypingIndicator } from "../chat-thread";

/** One draft per incoming message, so switching chats doesn't ask for it again. */
const drafts = new Map<string, SuggestionDto | "dismissed">();

const first = (name: string) => name.split(" ")[0] ?? name;

export function Thread({
  thread,
  context,
  myId,
  myName,
  onBack,
  onDetails,
  onChanged,
}: {
  thread: ThreadDto;
  context: ThreadContextDto | null;
  myId: string;
  myName: string;
  onBack: () => void;
  onDetails: () => void;
  onChanged: () => void;
}) {
  const router = useRouter();
  const base = `/api/conversations/${thread.id}`;
  const [messages, setMessages] = useState<MessageDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [toTelehealth, setToTelehealth] = useState(false);
  const typing = useTypingIndicator(thread.id);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);
  const dictation = useDictation((phrase) => setDraft((d) => (d ? `${d} ${phrase}` : phrase)));
  const visit = context?.visit ?? null;
  const patient = context?.patient ?? null;

  const load = useCallback(async () => {
    try {
      const data = await api<{ messages: MessageDto[] }>(`${base}/messages`);
      setMessages(data.messages);
      setError(null);
      await api(`${base}/read`, { method: "POST" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load messages.");
    }
  }, [base]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request
    void load();
  }, [load]);
  useLiveEvents((event) => {
    if (event.type === "connected") void load();
    if (event.type === "message" && event.payload.message.conversationId === thread.id) void load();
    if (event.type === "read" && event.payload.conversationId === thread.id) {
      if (event.payload.readerId !== myId)
        setMessages((l) => l?.map((m) => ({ ...m, seen: true })) ?? l);
    }
  });
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, typing, visit?.request?.index]);

  /* The AI draft, asked for only when the other person is waiting on a reply. */
  const last = messages?.at(-1);
  const waitingOn = last && last.senderId !== myId ? last.id : null;
  const aiOn = useAiEnabled();
  const [suggestion, setSuggestion] = useState<{
    id: string;
    value: SuggestionDto | "loading" | "dismissed" | { error: string };
  } | null>(null);
  const suggest = useCallback(
    async (id: string) => {
      if (!aiEnabledNow()) return;
      setSuggestion({ id, value: drafts.get(id) ?? "loading" });
      if (drafts.has(id)) return;
      try {
        const value = await api<SuggestionDto>(
          `/api/care/therapist/messages/${thread.id}/suggest`,
          {
            method: "POST",
          },
        );
        drafts.set(id, value);
        setSuggestion({ id, value });
      } catch (e) {
        const text = e instanceof Error ? e.message : "Couldn't write a draft.";
        setSuggestion({ id, value: { error: text } });
      }
    },
    [thread.id],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the calm "writing" state
    if (waitingOn && aiOn) void suggest(waitingOn);
  }, [waitingOn, aiOn, suggest]);
  const current = suggestion?.id === waitingOn ? suggestion?.value : undefined;
  const dismiss = () => {
    if (!waitingOn) return;
    drafts.set(waitingOn, "dismissed");
    setSuggestion({ id: waitingOn, value: "dismissed" });
  };

  /* Sending. Nothing leaves without one of these being pressed. */
  async function send(body = draft.trim(), attached = file) {
    if ((!body && !attached) || busy) return false;
    setBusy(true);
    try {
      if (attached) {
        const form = new FormData();
        form.set("file", attached);
        form.set("body", body);
        const res = await fetch(`/api/care/therapist/messages/${thread.id}/files`, {
          method: "POST",
          body: form,
        });
        if (!res.ok)
          throw new Error(((await res.json()) as { error?: string }).error ?? "Couldn't send.");
      } else {
        await api(`${base}/messages`, { body: { body } });
      }
      setDraft("");
      setFile(null);
      await load();
      onChanged();
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Not sent. Try again.", { tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function setModality(modality: "Telehealth" | "In person") {
    if (!visit) return;
    await api(`/api/visits/${visit.id}/modality`, { body: { modality } });
  }

  /** "Use + change visit": the reply and the change, on the therapist's one press. */
  async function replyAndChange(value: SuggestionDto) {
    if (!visit || !value.change) return;
    setBusy(true);
    try {
      if (visit.request) {
        await api("/api/me/requests", {
          body: {
            appointmentId: visit.id,
            index: visit.request.index,
            decision: "accept",
            note: "",
          },
        });
      } else {
        await setModality(value.change === "telehealth" ? "Telehealth" : "In person");
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "The visit couldn't change.", { tone: "error" });
      setBusy(false);
      return;
    }
    setBusy(false);
    if (await send(value.reply, null)) toast("Visit changed and reply sent");
    onChanged();
  }

  async function answer(decision: "accept" | "decline") {
    if (!visit?.request) return;
    // The patient hears a refusal in the therapist's own words, taken from the message box.
    if (decision === "decline" && draft.trim().length < 3) {
      toast("Write the reason in the message box, then press Decline.", { tone: "error" });
      input.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await api("/api/me/requests", {
        body: {
          appointmentId: visit.id,
          index: visit.request.index,
          decision,
          note: decision === "decline" ? draft.trim() : "",
        },
      });
      if (decision === "decline") setDraft("");
      toast(decision === "accept" ? "Visit changed. The patient has been told." : "Declined");
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't answer the request.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  function quick(kind: QuickReply) {
    const to = first(thread.name);
    const next = visit ? slotLabel(visit.at) : "our next visit";
    const text: Record<QuickReply, string> = {
      "Running late": `Hi ${to}, I'm running about 10 minutes late. Sorry for the wait.`,
      "Telehealth link": visit
        ? `Hi ${to}, to join the video visit on ${next}, open the appointment in the Medisense app, or use ${window.location.origin}/telehealth/room/${visit.id}`
        : `Hi ${to}, I'll send the video link once the visit is booked.`,
      "Confirm visit": `Hi ${to}, just confirming ${next}${visit ? ` (${visit.setting})` : ""}. Does that still suit?`,
      "Send home program": `Hi ${to}, here's the home program. A little each day is plenty.`,
      "Ask for a photo": `Hi ${to}, could you send a photo when you get a chance? It helps me plan the next visit.`,
    };
    setDraft(text[kind]);
    if (kind === "Send home program") picker.current?.click();
    input.current?.focus();
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    if (!FILE_TYPES.includes(chosen.type) || chosen.size > MAX_FILE_BYTES)
      return toast("Attach a PDF or picture up to 5 MB.", { tone: "error" });
    setFile(chosen);
  }

  function type(value: string) {
    setDraft(value);
    const now = Date.now();
    if (thread.onApp && value.trim() && now - lastTyping.current > 2_500) {
      lastTyping.current = now;
      void api(`${base}/typing`, { method: "POST" }).catch(() => undefined);
    }
  }

  const room = visit ? `/telehealth/room/${visit.id}` : null;
  const subtitle = [
    patient?.therapy,
    visit && `${visit.setting} visits`,
    !thread.onApp ? "Not on the app" : context?.contactMode && `Prefers ${context.contactMode}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <button
          type="button"
          aria-label="Back to conversations"
          onClick={onBack}
          className="flex size-8 cursor-pointer items-center justify-center rounded-control hover:bg-sunken md:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <Avatar name={thread.name} size={40} kind={thread.kind === "team" ? "staff" : "patient"} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h2 className="text-section font-semibold">{thread.name}</h2>
            <span className="text-small text-ink-500">· {thread.link}</span>
            {patient && <ProgramTag program={patient.program} />}
          </div>
          <p className="text-caption text-ink-500">{subtitle}</p>
        </div>
        {visit && (
          <Button
            variant="primary"
            onClick={() =>
              visit.setting === "Telehealth" ? router.push(room!) : setToTelehealth(true)
            }
          >
            <Video className="size-4" aria-hidden="true" />
            Start telehealth
          </Button>
        )}
        {thread.phone ? (
          <a
            href={`tel:${thread.phone.replace(/\s/g, "")}`}
            aria-label={`Call ${thread.name} on ${thread.phone}`}
            className="flex size-10 items-center justify-center rounded-control border border-border-strong hover:bg-sunken"
          >
            <Phone className="size-4" aria-hidden="true" />
          </a>
        ) : (
          <Button
            size="icon"
            aria-label="No phone number recorded"
            title="No phone number"
            disabled
          >
            <Phone className="size-4" aria-hidden="true" />
          </Button>
        )}
        <Button size="icon" aria-label="Patient details" className="xl:hidden" onClick={onDetails}>
          <Info className="size-4" aria-hidden="true" />
        </Button>
      </header>

      {patient && (visit || context?.plan) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-sunken px-4 py-2 text-caption">
          <span className="font-semibold">Linked to</span>
          {visit && (
            <Link
              href={`/therapist/patients/${patient.id}`}
              className="flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 hover:border-accent"
            >
              <CalendarDays className="size-3.5 text-accent" aria-hidden="true" />
              {visit.index ? `Session ${visit.index}` : "Next visit"} · {slotLabel(visit.at)} ·{" "}
              {visit.setting}
            </Link>
          )}
          {context?.plan && (
            <Link
              href={`/therapist/plans`}
              className="flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 hover:border-accent"
            >
              <Target className="size-3.5 text-accent" aria-hidden="true" />
              {context.plan.label}
            </Link>
          )}
        </div>
      )}

      <div
        role="log"
        aria-live="polite"
        aria-label={`Messages with ${thread.name}`}
        className="min-h-0 flex-1 overflow-y-auto bg-canvas px-4 py-3"
      >
        {error && !messages ? (
          <ErrorNote message={error} onRetry={() => void load()} />
        ) : !messages ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="ml-auto h-12 w-1/2" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-small text-ink-500">
            No messages yet. Write the first one below.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {messages.map((m, i) => (
              <Bubble
                key={m.id}
                message={m}
                mine={m.senderId === myId}
                who={m.senderId === myId ? first(myName) : first(thread.name)}
                newDay={i === 0 || shortDate(messages[i - 1]!.createdAt) !== shortDate(m.createdAt)}
                onApp={thread.onApp}
              />
            ))}
          </ol>
        )}
        {typing && <p className="mt-2 text-caption text-ink-500">{typing} is typing…</p>}
        {visit?.request && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-card border border-available bg-available-bg px-3 py-2 text-small">
            <CalendarDays className="size-4 text-available" aria-hidden="true" />
            <span className="font-semibold text-available">
              Change request from {visit.request.by}:{" "}
              {visit.index ? `Session ${visit.index} · ` : ""}
              {visit.request.summary} · needs your OK
            </span>
            {visit.request.target && (
              <Button size="sm" variant="primary" disabled={busy} onClick={() => answer("accept")}>
                Accept
              </Button>
            )}
            <Button size="sm" disabled={busy} onClick={() => answer("decline")}>
              Decline
            </Button>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <div className="flex flex-col gap-2 border-t border-border p-3">
        {current === "loading" && (
          <div data-ai-only role="status" className="rounded-card p-3 surface-draft">
            <AiMark>AI is writing a suggested reply…</AiMark>
            <Skeleton className="mt-2 h-4 w-4/5" />
          </div>
        )}
        {typeof current === "object" && "error" in current && (
          <p data-ai-only className="text-caption text-ink-500">
            {current.error}{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent"
              onClick={() => waitingOn && void suggest(waitingOn)}
            >
              Try again
            </button>
          </p>
        )}
        {aiOn && typeof current === "object" && "reply" in current && (
          <div data-ai-only className="rounded-card p-3 surface-draft">
            <AiMark source="you edit and send">AI suggested reply · AI draft</AiMark>
            <p className="mt-1 text-small">{current.reply}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => {
                  if (current.change) return void replyAndChange(current);
                  setDraft(current.reply);
                  dismiss();
                  input.current?.focus();
                }}
              >
                <Check className="size-4" aria-hidden="true" />
                {current.change
                  ? `Use + change visit to ${current.change === "home" ? "home" : "telehealth"}`
                  : "Use"}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setDraft(current.reply);
                  dismiss();
                  input.current?.focus();
                }}
              >
                Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {quickReplies.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => quick(q)}
              className="h-8 cursor-pointer rounded-full border border-border-strong px-3 text-caption font-semibold text-ink-700 hover:bg-sunken"
            >
              {q}
            </button>
          ))}
        </div>

        {file && (
          <p className="flex items-center gap-2 text-caption">
            <FileText className="size-4 text-accent" aria-hidden="true" />
            <span className="min-w-0 truncate font-semibold">{file.name}</span>
            <button
              type="button"
              aria-label="Remove attachment"
              onClick={() => setFile(null)}
              className="cursor-pointer text-ink-500 hover:text-ink-900"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </p>
        )}
        <form
          className="flex items-end gap-2 rounded-card border border-border p-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input
            ref={picker}
            type="file"
            accept={FILE_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={pick}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Attach a file"
            onClick={() => picker.current?.click()}
          >
            <Paperclip className="size-4" aria-hidden="true" />
          </Button>
          <textarea
            ref={input}
            value={draft}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={draft.length > 90 ? 3 : 1}
            maxLength={2000}
            aria-label={`Write a message to ${first(thread.name)}`}
            placeholder={
              dictation.listening
                ? dictation.interim || "Listening…"
                : `Write a message to ${first(thread.name)}…`
            }
            className="min-h-10 flex-1 resize-none rounded-control border border-border-strong bg-surface px-3 py-2 text-small outline-none focus:border-accent focus:shadow-focus"
          />
          {dictation.supported && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={dictation.listening ? "Stop dictation" : "Dictate"}
              aria-pressed={dictation.listening}
              onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
            >
              <Mic
                className={cn("size-4", dictation.listening && "text-over")}
                aria-hidden="true"
              />
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={busy || (!draft.trim() && !file)}>
            <SendHorizontal className="size-4" aria-hidden="true" />
            Send
          </Button>
        </form>
        {dictation.error && <p className="text-caption text-over">{dictation.error}</p>}
        {!thread.onApp && (
          <p className="text-caption text-ink-500">
            {first(thread.name)} isn&apos;t on the app: messages are saved to the record and nothing
            is sent outside Medisense.
          </p>
        )}
      </div>

      {toTelehealth && (
        <ConfirmDialog
          title="Change this visit to telehealth?"
          confirmLabel="Change and open room"
          busy={busy}
          onClose={() => setToTelehealth(false)}
          onConfirm={() => {
            setBusy(true);
            setModality("Telehealth")
              .then(() => router.push(room!))
              .catch((e: unknown) => {
                toast(e instanceof Error ? e.message : "Couldn't change the visit.", {
                  tone: "error",
                });
                setToTelehealth(false);
              })
              .finally(() => setBusy(false));
          }}
        >
          The next visit is booked as {visit?.setting}. The patient is told when it changes.
        </ConfirmDialog>
      )}
    </>
  );
}

function Bubble({
  message: m,
  mine,
  who,
  newDay,
  onApp,
}: {
  message: MessageDto;
  mine: boolean;
  who: string;
  newDay: boolean;
  onApp: boolean;
}) {
  const a = m.attachment;
  const status = !onApp ? "Saved" : m.seen ? "Read" : "Sent";
  const Tick = m.seen && onApp ? CheckCheck : Check;
  return (
    <li className="flex flex-col">
      {newDay && (
        <span className="my-1 self-center rounded-full border border-border bg-sunken px-3 py-0.5 text-caption font-semibold text-ink-500">
          {shortDate(m.createdAt)}
        </span>
      )}
      <div
        className={cn(
          "max-w-4/5 rounded-card px-3.5 py-2 text-small",
          mine
            ? "self-end bg-accent-fill text-on-accent"
            : "self-start border border-border bg-surface",
        )}
      >
        {!mine && <p className="text-caption font-semibold text-ink-500">{who}</p>}
        {a && (
          <a
            href={a.url}
            target="_blank"
            rel="noreferrer"
            className="mb-1 flex items-center gap-2.5 rounded-control border border-border bg-surface px-3 py-2 text-ink-900 hover:border-accent"
          >
            <FileText className="size-5 flex-none text-over" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{a.name}</span>
              <span className="block text-caption text-ink-500">
                {a.kind === "image" ? "Picture" : "Document"} ·{" "}
                {Math.max(1, Math.round(a.size / 1000))} KB · open
              </span>
            </span>
          </a>
        )}
        {m.body && <p className="break-words whitespace-pre-wrap">{m.body}</p>}
        <p
          className={cn(
            "mt-0.5 flex items-center gap-1 text-caption",
            mine ? "justify-end text-on-accent/80" : "text-ink-500",
          )}
        >
          {mine ? `${who} · ${timeOfDay(m.createdAt)} · ${status}` : timeOfDay(m.createdAt)}
          {mine && <Tick className="size-3.5" aria-hidden="true" />}
        </p>
      </div>
    </li>
  );
}
