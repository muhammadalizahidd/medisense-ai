"use client";

import { useState, type ReactNode } from "react";
import { CalendarX2, Film, Phone, PhoneOff, ShieldOff, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { HubAct } from "./call-panel";

/* Two things that go wrong in a call, each with a short list of choices and what happens next.
   Both save to the visit's record so the history shows what was said and done. */

function Choice<T extends string>({
  id,
  value,
  onPick,
  icon,
  title,
  children,
}: {
  id: T;
  value: T;
  onPick: (v: T) => void;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  const on = value === id;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => onPick(id)}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-card border p-4 text-left transition-colors",
        on
          ? "border-2 border-accent-fill bg-healthy-bg/40"
          : "border-border bg-surface hover:bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 grid size-5 flex-none place-items-center rounded-full border-2",
          on ? "border-accent-fill" : "border-border-strong",
        )}
      >
        {on && <i className="size-2.5 rounded-full bg-accent-fill" />}
      </span>
      <span className="mt-0.5 flex-none text-ink-700">{icon}</span>
      <span className="min-w-0">
        <span className="block text-body font-semibold text-ink-900">{title}</span>
        <span className="block text-small text-ink-500">{children}</span>
      </span>
    </button>
  );
}

const hhmm = () =>
  new Date().toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true });

export function ConnectionDialog({
  first,
  phone,
  drops,
  act,
  onClose,
  onRebook,
}: {
  first: string;
  phone: string | null;
  drops: number;
  /** Host actions on the call: connection kinds. */
  act: (body: Record<string, unknown>) => Promise<unknown>;
  onClose: () => void;
  onRebook: () => void;
}) {
  const [pick, setPick] = useState<"audio" | "phone" | "rebook">("phone");
  const [busy, setBusy] = useState(false);
  const label = {
    audio: "Turn video off",
    phone: phone ? "Call now" : "Switch to phone",
    rebook: "Stop and rebook",
  }[pick];
  async function go() {
    setBusy(true);
    const ok = Boolean(await act({ action: "connection", kind: pick }));
    setBusy(false);
    if (!ok) return;
    if (pick === "phone" && phone) window.location.href = `tel:${phone.replace(/\s+/g, "")}`;
    onClose();
    if (pick === "rebook") onRebook();
  }
  return (
    <Sheet
      title="Connection problem"
      description={`${first}’s video is unreliable · the visit time keeps running`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Keep trying</Button>
          <Button variant="primary" loading={busy} onClick={() => void go()} className="ml-auto">
            {pick === "phone" && <Phone className="size-4" aria-hidden="true" />}
            {label}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="label-caps text-ink-500">What would you like to do?</p>
        <div
          role="radiogroup"
          aria-label="What would you like to do?"
          className="flex flex-col gap-3"
        >
          <Choice
            id="audio"
            value={pick}
            onPick={setPick}
            icon={<VideoOff className="size-5" aria-hidden="true" />}
            title="Turn off video, keep talking"
          >
            Audio only uses much less internet. You can turn video back on later.
          </Choice>
          <Choice
            id="phone"
            value={pick}
            onPick={setPick}
            icon={<Phone className="size-5" aria-hidden="true" />}
            title="Switch to a phone call"
          >
            Medisense calls {phone ? `${phone} ` : `${first}’s phone `}from the Medisense number.
            Your notes and goal ticks stay open on this screen.
          </Choice>
          <Choice
            id="rebook"
            value={pick}
            onPick={setPick}
            icon={<CalendarX2 className="size-5" aria-hidden="true" />}
            title="Stop and rebook"
          >
            Ends the call and opens Close off as Cancelled · reason: connection. Admin rebooks.
          </Choice>
        </div>
        <p className="rounded-control bg-sunken px-3 py-2 text-small text-ink-700">
          {drops > 0 ? `Dropped ${drops} time${drops > 1 ? "s" : ""} today. ` : ""}
          Saved to the visit: “Connection problems ·{" "}
          {pick === "phone"
            ? `switched to phone at ${hhmm()}`
            : pick === "audio"
              ? "video turned off"
              : "visit stopped"}
          ”.
          {pick === "phone" ? " No clip can be recorded on a phone call." : ""}
        </p>
      </div>
    </Sheet>
  );
}

export function ConsentWithdrawnDialog({
  first,
  recording,
  hub,
  onClose,
  onEnded,
}: {
  first: string;
  recording: boolean;
  hub: HubAct;
  onClose: () => void;
  onEnded: () => void;
}) {
  const [what, setWhat] = useState<"clip" | "video" | "call">("video");
  const [said, setSaid] = useState("");
  const [tell, setTell] = useState(true);
  const [home, setHome] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = {
    clip: "Stop clips and save",
    video: "Turn video off and save",
    call: "End call and save",
  }[what];
  async function go() {
    setBusy(true);
    const ok = await hub({
      action: "withdrawn",
      what,
      said,
      tellAdmin: tell,
      homeVisits: home && what !== "clip",
    });
    setBusy(false);
    if (!ok) return;
    onClose();
    if (what === "call") onEnded();
  }
  return (
    <Sheet
      title="Consent withdrawn"
      description={`Record what ${first} said. The call changes straight away.`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Back to call</Button>
          <Button variant="primary" loading={busy} onClick={() => void go()} className="ml-auto">
            {save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="label-caps text-ink-500">What does {first} no longer agree to?</p>
        <div role="radiogroup" aria-label="What was withdrawn" className="flex flex-col gap-3">
          <Choice
            id="clip"
            value={what}
            onPick={setWhat}
            icon={<Film className="size-5" aria-hidden="true" />}
            title="Recording a clip"
          >
            Any clip being recorded stops and is deleted. The call continues.
            {recording ? " A clip is recording now." : ""}
          </Choice>
          <Choice
            id="video"
            value={what}
            onPick={setWhat}
            icon={<VideoOff className="size-5" aria-hidden="true" />}
            title="Being on video"
          >
            Both cameras turn off. You keep talking by audio, or switch to a phone call.
          </Choice>
          <Choice
            id="call"
            value={what}
            onPick={setWhat}
            icon={<PhoneOff className="size-5" aria-hidden="true" />}
            title="Telehealth at all"
          >
            The call ends politely. The visit is closed off as Cancelled · reason: consent
            withdrawn.
          </Choice>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="label-caps text-ink-500">Why, in {first}’s words (optional)</span>
          <input
            className={inputClass}
            value={said}
            onChange={(e) => setSaid(e.target.value)}
            placeholder="“I don’t like seeing myself on the screen.”"
          />
        </label>
        <p className="rounded-control bg-sunken px-3 py-2 text-small text-ink-700">
          <ShieldOff className="mr-1.5 inline size-4 align-text-bottom" aria-hidden="true" />
          Saved with who said it, when and why. Nothing is shared with the family.
        </p>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-accent-fill"
            checked={tell}
            onChange={(e) => setTell(e.target.checked)}
          />
          <span>
            <span className="block text-body text-ink-900">
              Tell admin and update {first}’s consent
            </span>
            <span className="block text-caption text-ink-500">Admin confirms it with {first}</span>
          </span>
        </label>
        {what !== "clip" && (
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-accent-fill"
              checked={home}
              onChange={(e) => setHome(e.target.checked)}
            />
            <span>
              <span className="block text-body text-ink-900">
                Ask admin to book home visits from now on
              </span>
              <span className="block text-caption text-ink-500">
                The rest of the sessions in this plan
              </span>
            </span>
          </label>
        )}
      </div>
    </Sheet>
  );
}
