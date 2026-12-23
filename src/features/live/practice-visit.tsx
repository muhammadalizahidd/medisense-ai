"use client";

import { ArrowRight, CalendarClock, MapPin, UserRound, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { act, useFlow } from "@/features/admin-flow/use-flow";
import { Button } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { inputClass, Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { PRACTICE } from "@/lib/admin-flow/live-visits";
import { clockRange, dayLong } from "@/lib/admin-flow/time";
import { api } from "@/lib/live/client";
import { ErrorNote, Skeleton } from "./bits";

type Opened = { appointmentId: string; clientId: string };
const open = (id: string) =>
  api<Opened>("/api/visits/practice", { body: { visitId: id.slice(PRACTICE.length) } });

/** Opens a Calendar visit's record, then moves on to the visit or the patient. */
export function OpenPracticeVisit({ id, to }: { id: string; to: "visit" | "patient" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    open(id)
      .then((o) => {
        if (!live) return;
        router.replace(
          to === "visit"
            ? `/therapist/sessions/${o.appointmentId}`
            : `/therapist/patients/${o.clientId}`,
        );
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : "This visit couldn't be opened.");
      });
    return () => {
      live = false;
    };
  }, [id, to, tries, router]);
  if (error)
    return (
      <ErrorNote
        message={error}
        onRetry={() => {
          setError(null);
          setTries((n) => n + 1);
        }}
      />
    );
  return <Skeleton className="h-96" />;
}

/** The details of a visit that is only in the Calendar so far. */
export function PracticeVisitSheet({
  visitId,
  onClose,
  onChanged,
}: {
  visitId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const router = useRouter();
  const { state, error, reload } = useFlow();
  const [asking, setAsking] = useState(false);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const v = state?.visits.find((x) => x.id === visitId.slice(PRACTICE.length));
  if (!state || !v)
    return (
      <Sheet title="Visit" size="drawer" onClose={onClose}>
        {error || state ? (
          <ErrorNote
            message={error ?? "This visit has changed. Close and reopen it."}
            onRetry={reload}
          />
        ) : (
          <Skeleton className="h-72" />
        )}
      </Sheet>
    );
  const upcoming = v.status === "booked";
  const where =
    v.place === "Telehealth" ? "Video visit" : [v.place, v.suburb].filter(Boolean).join(" · ");
  const ask = async () => {
    setBusy(true);
    const sent = await act({ type: "change.create", kind: "time", visitId: v.id, words });
    setBusy(false);
    if (!sent) return;
    onChanged();
    onClose();
  };
  return (
    <Sheet
      title={v.patient}
      size="drawer"
      onClose={onClose}
      footer={
        upcoming && !asking ? (
          <>
            <Button onClick={() => setAsking(true)}>
              <CalendarClock className="size-4" aria-hidden="true" />
              Ask for a change
            </Button>
            <Button onClick={() => router.push(`/therapist/patients/${visitId}`)}>
              <UserRound className="size-4" aria-hidden="true" />
              Open patient
            </Button>
            {v.d === 0 && (
              <Button
                variant="primary"
                onClick={() => router.push(`/therapist/sessions/${visitId}`)}
              >
                Start visit
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </>
        ) : asking ? (
          <>
            <Button onClick={() => setAsking(false)}>Back</Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={words.trim().length < 5}
              onClick={() => void ask()}
            >
              Send to admin
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          {v.program && <ProgramTag program={v.program} />}
          <span className="inline-flex h-6 items-center rounded-tag bg-sunken px-2.5 text-caption font-semibold text-ink-700">
            {v.status === "held"
              ? "Held for the family"
              : v.status === "done"
                ? "Finished"
                : "Booked"}
          </span>
        </div>
        <dl className="divide-y divide-border rounded-card border border-border text-small">
          {[
            ["When", `${dayLong(v.d)}, ${clockRange(v.start, v.length)}`],
            ["Visit", [v.type, v.label].filter(Boolean).join(" · ")],
            ["Where", where],
            ["Reference", v.ref],
            ...(v.note ? [["Note", v.note]] : []),
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-3">
              <dt className="flex items-center gap-2 text-ink-500">
                {label === "Where" &&
                  (v.place === "Telehealth" ? (
                    <Video className="size-4" aria-hidden="true" />
                  ) : (
                    <MapPin className="size-4" aria-hidden="true" />
                  ))}
                {label}
              </dt>
              <dd
                className={cn(
                  "text-right font-semibold text-ink-900",
                  label === "Reference" && "font-mono",
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {asking && (
          <label className="block text-small font-semibold text-ink-900">
            What needs to change, and why?
            <textarea
              rows={4}
              value={words}
              onChange={(e) => setWords(e.target.value)}
              className={cn(inputClass, "mt-1.5 h-auto py-2.5 font-normal")}
              placeholder="For example: can this move to the afternoon? I have a case conference at 10."
            />
            <span className="mt-1.5 block font-normal text-ink-500">
              Admin contacts the family. Nothing moves until they agree.
            </span>
          </label>
        )}
        {upcoming && !asking && (
          <p className="text-small text-ink-500">
            Notes, documents and close-off open with the patient record.
          </p>
        )}
      </div>
    </Sheet>
  );
}
