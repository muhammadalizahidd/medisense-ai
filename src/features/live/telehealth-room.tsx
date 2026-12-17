"use client";

import { Check, Circle, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { toast } from "@/components/ui/toast";
import { api, useNow, useResource } from "@/lib/live/client";
import type { TelehealthDto } from "@/lib/live/telehealth";
import { slotLabel } from "@/lib/live/time";
import { cn } from "@/lib/cn";
import { ErrorNote, Skeleton } from "./bits";
import { TextArea, Tick } from "./form-bits";
import { CallScreen } from "./telehealth/call-screen";
import { NoteOpener } from "./telehealth/note-opener";
import { WaitingRoom } from "./telehealth-waiting";

/** The clinician's own camera, when the browser allows it. The far end is simulated. */
export function SelfView({ on, label }: { on: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((s) => {
        stream = s;
        if (ref.current) ref.current.srcObject = s;
      })
      .catch(() => setFailed(true));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [on]);
  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-card bg-ink-900">
      {on && !failed ? (
        <video
          ref={ref}
          autoPlay
          muted
          playsInline
          className="size-full -scale-x-100 object-cover"
        />
      ) : (
        <Avatar name={label} size={56} />
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-ink-900/70 px-2 py-0.5 text-caption text-surface">
        {label}
      </span>
    </div>
  );
}

export function RecordingBadge({ status }: { status: string }) {
  if (status !== "Recording" && status !== "Paused") return null;
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-bold text-white",
        status === "Recording" ? "bg-over-dot" : "bg-watch-dot",
      )}
    >
      <Circle
        className={cn("size-2.5 fill-white", status === "Recording" && "motion-safe:animate-pulse")}
        aria-hidden="true"
      />
      {status === "Recording" ? "Recording" : "Recording paused"}
    </span>
  );
}

/** Suitability and the one-time link: what has to happen before anyone can wait. */
function JoinSetup({
  c,
  busy,
  link,
  act,
}: {
  c: TelehealthDto;
  busy: boolean;
  link: string | null;
  act: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [suitable, setSuitable] = useState(true);
  const [notes, setNotes] = useState("");
  const now = useNow();
  const closed = now !== null && now > Date.parse(c.end) + 60 * 60_000;
  return (
    <section
      aria-label="Join link"
      className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5"
    >
      <h2 className="text-section font-semibold text-ink-900">Join link</h2>
      {c.suitability ? (
        <p className="flex items-center gap-2 text-small">
          <Check className="size-4 text-healthy" aria-hidden="true" />
          {c.suitability.ok
            ? "Suitable for telehealth"
            : `Not suitable: ${c.suitability.notes}`} · {c.suitability.byName}
        </p>
      ) : (
        <>
          <Tick checked={suitable} onChange={setSuitable}>
            This session can be safely delivered by telehealth
          </Tick>
          <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} />
          <Button
            size="sm"
            disabled={busy}
            onClick={() => act({ action: "suitability", ok: suitable, notes })}
          >
            Record suitability
          </Button>
        </>
      )}
      {link && (
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-control bg-sunken px-2 py-1.5 text-caption">
            {link}
          </code>
          <Button
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(link);
              toast("Link copied");
            }}
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Copy
          </Button>
        </div>
      )}
      {closed ? (
        <p className="rounded-control bg-watch-bg px-3 py-2 text-small text-watch">
          This visit was {slotLabel(c.start)} and its video window has closed. Move the visit to a
          new time to run the call.
        </p>
      ) : (
        <Button
          size="sm"
          disabled={busy || !c.suitability?.ok}
          onClick={() => act({ action: "send-link" })}
        >
          {c.linkSent ? "Create a new link" : "Create and send link"}
        </Button>
      )}
    </section>
  );
}

/** Section 12: the clinician hosts. Waiting room, call with short clips, wrap-up. */
export function TelehealthRoom({ visitId }: { visitId: string }) {
  const { data, error, reload } = useResource<{ call: TelehealthDto }>(
    `/api/telehealth/${visitId}`,
    (e) => e.type === "care" && (!e.payload.visitId || e.payload.visitId === visitId),
  );
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [noting, setNoting] = useState(false);
  // A guest in the waiting room has no live connection of their own: check every few seconds too.
  useEffect(() => {
    const t = setInterval(reload, 4000);
    return () => clearInterval(t);
  }, [reload]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await api<{ link?: string; minutes?: number }>(`/api/telehealth/${visitId}`, {
        body,
      });
      if (r.link) setLink(`${window.location.origin}${r.link}`);
      reload();
      return r;
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", { tone: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-150" />;
  const c = data.call;
  return (
    <>
      {c.state === "Not started" || c.state === "Waiting" ? (
        <WaitingRoom
          c={c}
          visitId={visitId}
          busy={busy}
          act={act}
          setup={<JoinSetup c={c} busy={busy} link={link} act={act} />}
        />
      ) : (
        <CallScreen
          c={c}
          visitId={visitId}
          busy={busy}
          act={act}
          onWriteNote={() => setNoting(true)}
        />
      )}
      {noting && (
        <NoteOpener
          clientId={c.clientId}
          visitId={visitId}
          onClose={() => setNoting(false)}
          onSaved={reload}
        />
      )}
    </>
  );
}
