"use client";

import { Inbox } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import type { ScheduleRequestDto } from "@/lib/live/schedule-view";
import { clock12, dayMonth } from "./format";

const fitText = {
  free: "You're free then.",
  clash: "That time clashes with another visit.",
  closed: "You're away or it's a public holiday then.",
  "outside-hours": "That time is outside your working hours.",
} as const;

/**
 * A patient's request to change this visit. Nothing moves until the clinician answers: accept (only
 * when the time is free), decline with a reason, or send it to scheduling.
 */
export function RequestSection({
  requests,
  onDone,
}: {
  requests: ScheduleRequestDto[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState<number | null>(null);
  const [note, setNote] = useState("");
  if (requests.length === 0) return null;

  async function decide(r: ScheduleRequestDto, decision: "accept" | "decline" | "to-scheduling") {
    setBusy(true);
    try {
      await api("/api/me/requests", {
        body: { appointmentId: r.appointmentId, index: r.index, decision, note },
      });
      toast(
        decision === "accept"
          ? "Request accepted. The visit moved."
          : decision === "decline"
            ? "Request declined. The patient was told."
            : "Sent to scheduling.",
        { tone: "success" },
      );
      setDeclining(null);
      setNote("");
      onDone();
    } catch (e) {
      toast("Couldn't answer that request", {
        tone: "error",
        detail: e instanceof Error ? e.message : "",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Request">
      <h3 className="mb-2 flex items-center gap-1.5 text-label font-bold text-ink-500 uppercase">
        <Inbox className="size-3.5" aria-hidden="true" />
        Request
      </h3>
      <ul className="flex flex-col gap-4">
        {requests.map((r) => (
          <li key={r.index} className="rounded-card border border-watch/40 bg-watch-bg/40 p-4">
            <p className="text-small font-semibold text-ink-900">
              {r.by} asks to change the {r.kind === "setting" ? "setting" : "time"}
            </p>
            <p className="mt-1 text-small text-ink-700">
              {r.kind === "setting" && r.to.setting
                ? `${r.from.setting} → ${r.to.setting}`
                : r.to.start
                  ? `${dayMonth(r.from.start.slice(0, 10))} ${clock12(r.from.start)} → ${clock12(r.to.start)}`
                  : "No new time asked for"}
            </p>
            {r.reason && <p className="mt-1 text-small text-ink-700">“{r.reason}”</p>}
            {r.fit && (
              <p className="mt-2">
                <Tag tone={r.fit === "free" ? "healthy" : "over"}>
                  {fitText[r.fit]}
                  {r.clashWith ? ` ${r.clashWith}` : ""}
                </Tag>
              </p>
            )}
            {declining === r.index ? (
              <div className="mt-3 flex flex-col gap-2">
                <label
                  className="text-caption font-semibold text-ink-700"
                  htmlFor={`decline-${r.index}`}
                >
                  Why can&apos;t you do it? The patient will see this.
                </label>
                <input
                  id={`decline-${r.index}`}
                  className={inputClass}
                  value={note}
                  maxLength={400}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy || !note.trim()}
                    onClick={() => decide(r, "decline")}
                  >
                    Send decline
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeclining(null)}>
                    Back
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy || r.fit !== "free" || r.to.start === null}
                  onClick={() => decide(r, "accept")}
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setDeclining(r.index)}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => decide(r, "to-scheduling")}
                >
                  Send to scheduling
                </Button>
                {r.fit !== "free" && r.to.start !== null && (
                  <span className="text-caption text-ink-500">
                    Can&apos;t accept: the time isn&apos;t free.
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
